import config from "@/lib/iblai/config";

/** The Auth SPA's pages the hop may open: sign-in (sign-out is its `logout=1`), sign-out and join. */
const HOP_PAGES = new Set(["/login", "/logout", "/join"]);

/** Only the Auth SPA's sign-in, sign-out and join pages are a valid `?to=` for the same-origin hop (D-55). */
export function isAuthSpaUrl(target: string, authUrl: string = config.authUrl()): boolean {
  try {
    const url = new URL(target);
    return url.origin === new URL(authUrl).origin && HOP_PAGES.has(url.pathname.replace(/\/$/, ""));
  } catch {
    return false;
  }
}

/** The Auth SPA's sign-in URL that lands, already signed in, on `redirectTo` in another ibl.ai app. */
export function authSpaLoginUrl(
  app: string,
  redirectTo: string,
  tenant: string,
  authUrl: string = config.authUrl(),
): string {
  return `${authUrl}/login?${new URLSearchParams({ app, "redirect-to": redirectTo, tenant })}`;
}
