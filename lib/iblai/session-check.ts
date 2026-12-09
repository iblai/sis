import config from "@/lib/iblai/config";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { signIn, signInWorked } from "@/lib/iblai/sign-in";
import { readCurrentTenantKey, readUsername } from "@/lib/iblai/tenant";

/** How long the check may take before the refusal stands as it came. */
const CHECK_TIMEOUT_MS = 10_000;

let asking: Promise<boolean> | null = null;

/**
 * After a refusal: whether the session has ended, asked of a DM read that answers a dead token 401
 * where the DM's other views answer it 403 (D-157). An ended session starts the sign-in; refusals
 * that arrive together share one ask.
 */
export function signInIfSessionEnded(): Promise<boolean> {
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

async function ask(): Promise<boolean> {
  const platform = readCurrentTenantKey();
  const username = readUsername();
  if (!platform || !username) return false;
  const token = window.localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN);
  const status = await fetch(
    `${config.dmUrl()}/api/ai-mentor/orgs/${encodeURIComponent(platform)}/users/${encodeURIComponent(username)}/recently-accessed-mentors/`,
    {
      credentials: "omit",
      headers: token ? { Authorization: `Token ${token}` } : {},
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    },
  ).then(
    (response) => response.status,
    () => 0,
  );
  if (status === 401) {
    signIn();
    return true;
  }
  if (status >= 200 && status < 300) signInWorked();
  return false;
}
