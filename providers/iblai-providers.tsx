"use client";

/**
 * ibl.ai provider chain for a MULTI-PLATFORM app (the os.ibl.ai model).
 *
 *   ReduxProvider > AuthProvider > TenantProvider > {children}
 *
 * - AuthProvider: is there a non-expired session? If not, sign in through
 *   `lib/iblai/sign-in.ts`, the one round trip every caller shares (D-49).
 *   `PUBLIC_ROUTES` marks the routes that need no sign-in.
 * - Before the TenantProvider renders, the person's memberships are read fresh
 *   (D-50): a platform in the URL they don't hold is previewed outside it, so the
 *   SDK never joins anyone from a link, and a failed read is a load error —
 *   never "no access", never a sign-out.
 * - TenantProvider: the platform requested by the URL versus the one the
 *   session is scoped to. When they differ it hands the switch to the Auth SPA,
 *   which mints the requested platform's tokens and returns the user here.
 */

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Provider as ReduxProvider, useDispatch } from "react-redux";
import { useParams, usePathname, useRouter } from "next/navigation";
import { initializeDataLayer, useUserPlatformsQuery } from "@iblai/iblai-js/data-layer";
import {
  AuthProvider,
  TenantProvider,
  useTenantSwitchSync,
  refreshTenantSwitchLock,
  isTenantSwitchInProgress,
  clearCurrentTenantCookie,
  deleteCookieOnAllDomains,
  updateRbacPermissions,
  type Tenant,
} from "@iblai/iblai-js/web-utils";
import { Toaster } from "sonner";
import { RadixPointerEventsGuard } from "@/components/radix-pointer-events-guard";
import { LoadingScreen } from "@/components/loading-screen";
import { LoadError } from "@/components/sis/load-error";
import { OrganizationPreview } from "@/components/house/organization-preview";

import { iblaiStore } from "@/store/iblai-store";
import { LocalStorageService } from "@/lib/iblai/storage-service";
import config from "@/lib/iblai/config";
import {
  membershipView,
  readStoredTenantKey,
  readTenants,
  readUsername,
  tenantHref,
} from "@/lib/iblai/tenant";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { signInIfSessionEnded } from "@/lib/iblai/session-check";
import { signIn, switchPlatform } from "@/lib/iblai/sign-in";
import { errorStatus } from "@/lib/sis/errors";

// The SDK logs the session tokens with console.log; production keeps warnings and errors only.
if (process.env.NODE_ENV === "production" && typeof window !== "undefined") {
  console.log = console.info = console.debug = () => {};
}

const storageService = LocalStorageService.getInstance();

/** Routes that do NOT require authentication (`false` = public). */
const PUBLIC_ROUTES = new Map<RegExp, () => Promise<boolean>>([
  [new RegExp("^/sso-login"), async () => false],
  [new RegExp("^/error/"), async () => false],
]);

/** One retry of the sign-in without a platform, when a remembered one refused the user. */
const REAUTH_WITHOUT_PLATFORM = "sis_reauth_without_platform";

function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const params = useParams<{ tenantKey?: string }>();
  const dispatch = useDispatch();
  const routeTenant = params?.tenantKey ? decodeURIComponent(params.tenantKey) : "";

  // initializeDataLayer MUST run synchronously before any child renders so
  // the SDK's RTK Query hooks know the service URLs on their first call.
  // The SDK never derives the Studio URL (its default does not respond).
  const [isInitialized] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      initializeDataLayer(
        config.dmUrl(),
        config.lmsUrl(),
        config.legacyLmsUrl(),
        storageService,
        // The DM answers a dead token 403 too: a refusal first asks whether the session ended (D-157).
        { 401: () => signIn(), 403: () => void signInIfSessionEnded() },
        config.studioUrl(),
        undefined,
        // The SDK's LMS and Studio calls (the Profile save) go through the DM's edX proxy too.
        { edxProxy: true },
      );
    } catch (e) {
      console.error("[ibl.ai] initializeDataLayer failed:", e);
    }
    return true;
  });

  // Server and first client render both show LOADING; the tree appears on the
  // next commit — avoids a hydration mismatch on every route.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Landing from a platform switch: clear the switching cookie, extend the
  // shared lock so a stale tab cannot revert the switch, and keep this tab in
  // sync with switches made in other tabs.
  useEffect(() => {
    deleteCookieOnAllDomains("ibl_tenant_switching", window.location.hostname);
    refreshTenantSwitchLock();
  }, []);
  useTenantSwitchSync();

  const username = useMemo(() => (mounted ? readUsername() : ""), [mounted]);
  const storedTenant = useMemo(() => (mounted ? readStoredTenantKey() : ""), [mounted]);
  const isPublicRoute = pathname.startsWith("/sso-login") || pathname.startsWith("/error/");

  // The memberships, read fresh before the SDK's provider can act on the URL (D-50).
  const memberships = useUserPlatformsQuery(
    { username },
    { skip: !mounted || !username || isPublicRoute },
  );
  const fresh = memberships.data;
  useEffect(() => {
    if (!fresh) return;
    localStorage.setItem(
      LOCAL_STORAGE_KEYS.TENANTS,
      JSON.stringify(fresh.map((p) => ({ ...p, name: p.platform_name || p.org }))),
    );
  }, [fresh]);
  // The SDK's provider gave up on the platform (a failed join, or no access): the same error.
  const [refused, setRefused] = useState(false);
  // A refused membership read may be a dead session (D-157): no error card until the check says it holds.
  const refusal = errorStatus(memberships.error) === 403 ? memberships.error : null;
  const [heldAfter, setHeldAfter] = useState<unknown>(null);
  useEffect(() => {
    if (!refusal) return;
    let current = true;
    void signInIfSessionEnded().then((ended) => {
      if (current && !ended) setHeldAfter(refusal);
    });
    return () => {
      current = false;
    };
  }, [refusal]);
  const checking = refusal !== null && heldAfter !== refusal;
  const view = membershipView({
    status:
      !username || isPublicRoute
        ? "ok"
        : checking
          ? "loading"
          : refused || (memberships.isError && !memberships.isFetching)
            ? "error"
            : fresh
              ? "ok"
              : "loading",
    routeTenant,
    held: fresh ?? (mounted ? readTenants() : []),
    stored: storedTenant,
  });

  // Cross-SPA cookie sync mirrors the session into `ibl_*` cookies on the
  // parent domain so sibling apps (os.ibl.ai, lms.ibl.ai, sis.ibl.ai) notice a
  // sign-in or sign-out. On localhost cookies are shared by every dev server on
  // the machine regardless of port, so another app's session would be read as
  // "logged out elsewhere" and force a logout loop — keep the sync for real
  // hosts only, and off on the shared vibe zone (*.iblai.me), where the parent
  // domain's cookies belong to unrelated apps.
  const enableStorageSync =
    typeof window !== "undefined" &&
    !/^(localhost|127\.0\.0\.1|\[::1\])$|\.iblai\.me$/.test(window.location.hostname);

  // Someone holding another platform leaves the community one for theirs, on the same page.
  const redirectTo = view.show === "redirect" ? view.to : "";
  useEffect(() => {
    if (!redirectTo) return;
    const rest = pathname.replace(/^\/platform\/[^/]+/, "");
    router.replace(
      `${tenantHref(redirectTo, rest)}${window.location.search}${window.location.hash}`,
    );
  }, [redirectTo, pathname, router]);

  const LOADING = <LoadingScreen />;
  if (!isInitialized || !mounted || view.show === "loading" || view.show === "redirect")
    return LOADING;
  if (view.show === "error") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--sidebar-bg,#fafbfc)] p-8">
        <LoadError
          error={memberships.error}
          retry={() => {
            setRefused(false);
            void memberships.refetch();
          }}
          className="w-full max-w-md flex-none"
        />
      </div>
    );
  }
  const requestedTenant = view.show === "platform" ? view.requested : "";

  return (
    <>
      <RadixPointerEventsGuard />
      <Toaster position="bottom-right" richColors closeButton />
      <AuthProvider
        skip={isPublicRoute}
        redirectToAuthSpa={(redirectTo, platformKey) => signIn({ redirectTo, platformKey })}
        username={username}
        pathname={pathname}
        storageService={storageService}
        middleware={PUBLIC_ROUTES}
        enableStorageSync={enableStorageSync}
        fallback={LOADING}
      >
        {view.show === "preview" ? (
          <OrganizationPreview org={view.preview} app={config.iblPlatform()} />
        ) : (
          <TenantProvider
            skip={isPublicRoute}
            skipCustomDomainCheck
            currentTenant={storedTenant}
            requestedTenant={requestedTenant}
            username={username}
            saveCurrentTenant={(t: Tenant) => {
              localStorage.setItem(LOCAL_STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(t));
              localStorage.setItem(LOCAL_STORAGE_KEYS.TENANT, t.key);
            }}
            saveUserTenants={(t: Tenant[]) =>
              localStorage.setItem(LOCAL_STORAGE_KEYS.TENANTS, JSON.stringify(t))
            }
            saveVisitingTenant={(t: Tenant) =>
              localStorage.setItem(LOCAL_STORAGE_KEYS.VISITING_TENANT, JSON.stringify(t))
            }
            removeVisitingTenant={() => localStorage.removeItem(LOCAL_STORAGE_KEYS.VISITING_TENANT)}
            saveTenant={(t: string) => localStorage.setItem(LOCAL_STORAGE_KEYS.TENANT, t)}
            handleTenantSwitch={async (tenant: string, saveRedirect: boolean) =>
              switchPlatform(tenant, saveRedirect)
            }
            // A failed join ends in a sign-out: the membership error instead (D-50).
            redirectToAuthSpa={(redirectTo, platformKey, logout) =>
              logout ? setRefused(true) : signIn({ redirectTo, platformKey })
            }
            onAuthFailure={(reason: string) => {
              console.error("[TenantProvider] Auth failure:", reason);
              // A sibling app's cookie remembered the community platform: sign in
              // again with no platform and let the Auth SPA pick the user's own. Once.
              if (
                !routeTenant &&
                requestedTenant === config.mainTenantKey() &&
                !sessionStorage.getItem(REAUTH_WITHOUT_PLATFORM)
              ) {
                sessionStorage.setItem(REAUTH_WITHOUT_PLATFORM, "1");
                localStorage.removeItem(LOCAL_STORAGE_KEYS.TENANT);
                localStorage.removeItem(LOCAL_STORAGE_KEYS.CURRENT_TENANT);
                clearCurrentTenantCookie();
                signIn({ logout: true });
                return;
              }
              setRefused(true);
            }}
            onLoadPlatformPermissions={(permissions) => {
              dispatch(
                updateRbacPermissions(
                  (permissions ?? {}) as Parameters<typeof updateRbacPermissions>[0],
                ),
              );
            }}
            onTenantMismatch={() => {
              // A stale tab legitimately sees its old route != the new session
              // platform during a switch window; do not ping-pong.
              if (isTenantSwitchInProgress()) return;
              window.location.href = "/";
            }}
            fallback={LOADING}
          >
            {children}
          </TenantProvider>
        )}
      </AuthProvider>
    </>
  );
}

export function IblaiProviders({ children }: { children: ReactNode }) {
  return (
    <ReduxProvider store={iblaiStore}>
      <Providers>{children}</Providers>
    </ReduxProvider>
  );
}
