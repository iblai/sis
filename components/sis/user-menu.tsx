"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserProfileDropdown } from "@iblai/iblai-js/web-containers/next";
import { useTenantMetadata, type Tenant } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/sis/admin-mode";
import { useLeaveGuard } from "@/components/sis/unsaved-changes";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { handleLogout } from "@/lib/iblai/auth-utils";
import { isUnnamedTenant, shortTenantKey, type TenantEntry } from "@/lib/iblai/tenant";

/**
 * The SDK’s profile dropdown — avatar, profile & account modal, platform
 * switcher, help, logout — wired to this app’s multi-platform session.
 */
export function UserMenu() {
  const ts = useTranslations("shell");
  const {
    tenantKey,
    username,
    email,
    isAdmin,
    tenants: rawTenants,
    currentTenant: rawCurrent,
    href,
  } = useSession();
  const { adminMode } = useAdminMode();
  const router = useRouter();
  const guard = useLeaveGuard();
  // The SDK dropdown prints `platform_name`; give unnamed platforms a readable one.
  const friendly = (t: TenantEntry) =>
    isUnnamedTenant(t) ? { ...t, platform_name: `${ts("platform")} ${shortTenantKey(t.key)}` } : t;
  const tenants = rawTenants.map(friendly);
  const currentTenant = rawCurrent ? friendly(rawCurrent) : undefined;
  const { metadata, metadataLoaded } = useTenantMetadata({ org: tenantKey });

  const onTenantUpdate = useCallback(
    (tenant: Tenant) => {
      try {
        const all = JSON.parse(localStorage.getItem("tenants") ?? "[]") as Tenant[];
        localStorage.setItem(
          "tenants",
          JSON.stringify(all.map((t) => (t.key === tenant.key ? { ...t, ...tenant } : t))),
        );
        if (tenant.key === tenantKey) {
          localStorage.setItem("current_tenant", JSON.stringify(tenant));
        }
      } catch {
        /* ignore */
      }
      router.refresh();
    },
    [router, tenantKey],
  );

  return (
    <UserProfileDropdown
      email={email}
      mainPlatformKey={config.mainTenantKey()}
      username={username || undefined}
      userIsAdmin={isAdmin}
      userIsStudent={false}
      tenantKey={tenantKey}
      currentTenant={(currentTenant as unknown as Tenant) ?? undefined}
      userTenants={tenants as unknown as Tenant[]}
      showProfileTab
      // User mode is a member's view: no Account (D-04).
      showAccountTab={isAdmin && adminMode}
      showTenantSwitcher={tenants.length > 1}
      showHelpLink
      showLogoutButton
      showLearnerModeSwitch={false}
      showPlatformName
      helpCenterUrl={config.helpCenterUrl()}
      enableGravatarOnProfilePic={config.enableGravatarOnProfilePic()}
      currentSPA="sis"
      currentPlan=""
      metadata={
        metadata as
          | { support_url?: string; help_center_url?: string; show_help?: boolean }
          | undefined
      }
      metadataLoaded={metadataLoaded}
      authURL={config.authUrl()}
      currentPlatformBaseDomain={config.platformBaseDomain()}
      onLogout={() => guard(() => handleLogout())}
      onTenantUpdate={onTenantUpdate}
      onHelpClick={(url: string) => {
        if (/^https?:\/\//.test(url)) window.open(url, "_blank", "noopener");
      }}
      onAccountDeleted={() => handleLogout()}
      enableMemoryTab={false}
      // The same per-agent onboarding links as the footer's account window (D-07).
      onboardingBasePath={`${window.location.origin}${href()}`}
    />
  );
}
