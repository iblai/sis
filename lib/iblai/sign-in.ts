import { handleTenantSwitch, redirectToAuthSpa } from "./auth-utils";
import { forcedLeave } from "./forced-leave";

/** When the sign-in app last handed this tab a session; a "not signed in" within `LOOP_WINDOW_MS` is a loop. */
export const SIGN_IN_RETURNED_KEY = "sis_sign_in_returned";
export const LOOP_WINDOW_MS = 60_000;

let underway = false;

/**
 * The SIS's one way into sign-in (D-49, research R10): every "not signed in" answer and the
 * providers' redirects come here. Concurrent callers share one round trip, forced past the SDK's
 * login guard and keeping the sign-in app's own session; the page asked for, fragment included,
 * is saved to come back to (AUTH-04). One straight after the sign-in app handed back a session
 * shows the error page instead of looping. Nothing here mints or refreshes a token.
 */
export function signIn(
  options: { redirectTo?: string; platformKey?: string; logout?: boolean } = {},
): void {
  if (typeof window === "undefined" || underway) return;
  underway = true;
  // A sign-out and in is asked for, never a loop.
  const returned = options.logout ? 0 : Number(sessionStorage.getItem(SIGN_IN_RETURNED_KEY));
  if (returned && Date.now() - returned < LOOP_WINDOW_MS) {
    sessionStorage.removeItem(SIGN_IN_RETURNED_KEY);
    window.location.assign("/error/401");
    return;
  }
  const { pathname, search, hash } = window.location;
  // With unsaved changes the page first says they will be lost, and waits (AUTH-16).
  forcedLeave({ kind: "session" }, () => {
    void redirectToAuthSpa(
      options.redirectTo ?? `${pathname}${search}${hash}`,
      options.platformKey,
      options.logout ?? false,
      true,
      true,
    );
  });
}

/** The sign-in landing got a session: a "not signed in" before any platform answers is a loop. */
export function signInReturned(): void {
  if (typeof window !== "undefined")
    sessionStorage.setItem(SIGN_IN_RETURNED_KEY, String(Date.now()));
}

/** A platform answered: the session works, so the next "not signed in" is an expiry, not a loop. */
export function signInWorked(): void {
  if (typeof window !== "undefined") sessionStorage.removeItem(SIGN_IN_RETURNED_KEY);
}

/** A switch to another platform, sharing the latch so it never races a sign-in. */
export function switchPlatform(tenantKey: string, saveRedirect = false): void {
  if (typeof window === "undefined" || underway) return;
  underway = true;
  void handleTenantSwitch(tenantKey, saveRedirect);
}
