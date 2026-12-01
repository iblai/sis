/**
 * Decide the post-SSO landing path (D-48, research R9): the page saved before
 * sign-in (`redirect-to`) first, then an explicit `?redirect-path=` other than
 * `/` (the sign-in app's default), then `/`. Each must be a plain same-origin
 * path (one leading slash, no `//` or `/\` authority, no control characters) —
 * both reach this page from the browser, so either could be an open redirect.
 * Finally, a path scoped to `/platform/<org>` for an org other than the one just
 * authenticated is stale — reset to `/`, which resolves the session's org.
 */
const PLAIN_PATH = /^\/(?![/\\])/;
const plain = (p?: string | null): p is string => !!p && PLAIN_PATH.test(p) && !/\p{Cc}/u.test(p);

export function resolveSsoRedirectPath(
  saved: string | null,
  explicit: string | null,
  parsedData: Record<string, string>,
): string {
  let redirectPath = plain(saved) ? saved : plain(explicit) && explicit !== "/" ? explicit : "/";

  const match = redirectPath.match(/^\/platform\/([^/]+)/);
  if (match) {
    const pathTenant = decodeURIComponent(match[1]);
    const authenticated = parsedData?.tenant;
    if (authenticated && pathTenant !== authenticated) {
      redirectPath = "/";
    }
  }

  return redirectPath;
}

/** The session payload in `?data=`, or null when it is missing, malformed or not an object. */
export function parseSsoData(raw: string | null): Record<string, string> | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? "");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : null;
  } catch {
    return null;
  }
}
