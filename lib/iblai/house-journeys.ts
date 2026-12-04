/**
 * The three first-run journeys of an ibl.ai official app
 * (/iblai-vibe-house-journeys): the pure rules behind the platform preview,
 * the trial-gated shell, the credit badge and the first-run gate. Only
 * `config` and the session `./tenant` reads, so the unit test runs in node.
 *
 * Relative imports (not @/): vitest resolves no alias for lib files.
 */
import config from "./config";
import { readTenants, readUserEmail, readUsername, type TenantEntry } from "./tenant";

/** One platform of the signed-in user, as the sign-in stores them (`tenants`). */
export type OrgEntry = TenantEntry;
export { readTenants, readUserEmail, readUsername };

/** The community platform every account belongs to. */
export const mainOrg = (): string => config.mainTenantKey() || "main";

/** The OS's free-trial rule: on the community platform, not its admin, and in no other. */
export function isTrialUser(
  org: string,
  tenants: ReadonlyArray<OrgEntry>,
  main = mainOrg(),
): boolean {
  return org === main && tenants.length === 1 && tenants[0]?.key === main && !tenants[0]?.is_admin;
}

/** The community platform runs on the app's sample: reads answer from it, writes upgrade. */
export function isSampleOrg(org: string | null | undefined, main = mainOrg()): boolean {
  return !!org && org === main;
}

/** The login page with this app nested inside — where the platform returns a user after a checkout. */
export function loginReturnUrl(origin: string, app = "mentor"): string {
  return `${config.authUrl()}/login?app=${encodeURIComponent(app)}&redirect-to=${encodeURIComponent(origin)}`;
}

/**
 * ibl.ai's own $0 sign-up — the checkout `ibl.ai/join` resolves to — told to
 * come back here. The platform merges its return parameters into
 * `redirect_url` without disturbing the nested address, the login page signs
 * the new platform's admin in and hands back to the app; a cancelled checkout
 * returns the same way to where they were. The email prefills and locks the
 * checkout, so the new platform attaches to this account.
 */
export function createOrganizationUrl(origin: string, email = "", app = "mentor"): string {
  const back = loginReturnUrl(origin, app);
  const params = new URLSearchParams({ redirect_url: back, cancel_url: back });
  if (email) params.set("email", email);
  return `${config.dmUrl()}/api/service/stripe/checkout/redirect/credits-free-plan/?${params}`;
}

export type OnboardingFlow = "admin" | "user";

/**
 * Which flow /onboarding runs — the LMS's rule. Members get the member flow;
 * admins get it too by default (it is what their platform shows people) and
 * the setup flow when none is configured or `?flow=admin` says so. An agent
 * link is a member link.
 */
export function onboardingFlow({
  isAdmin,
  flowParam,
  agentId,
  formReady,
}: {
  isAdmin: boolean;
  flowParam?: string | null;
  agentId?: string | null;
  /** The platform's form is switched on and has a question or an agent. */
  formReady: boolean;
}): OnboardingFlow {
  if (!isAdmin) return "user";
  if (flowParam === "admin" || flowParam === "user") return flowParam;
  if (agentId) return "user";
  return formReady ? "user" : "admin";
}

/** The platform's member form is on and asks at least one question: agents alone ask nothing. */
export function formAsks(form: {
  enabled: boolean;
  sections: ReadonlyArray<{ fields?: ReadonlyArray<unknown> | null }>;
}): boolean {
  return form.enabled && form.sections.some((section) => (section.fields?.length ?? 0) > 0);
}

/**
 * Who is sent to /onboarding on first run: an admin until the setup flow is
 * completed, a member while the platform's form has questions they haven't
 * answered. Agent-only onboarding saves no answers, so it never sends (D-71).
 */
export function firstRunTarget({
  isAdmin,
  completed,
  asks,
  submitted,
}: {
  isAdmin: boolean;
  /** `onboarding.completed` in the admin's own platform metadata for the platform. */
  completed: boolean;
  /** {@link formAsks} for the platform's form. */
  asks: boolean;
  /** The member's answers are already in the platform's metadata. */
  submitted: boolean;
}): OnboardingFlow | null {
  if (isAdmin) return completed ? null : "admin";
  return asks && !submitted ? "user" : null;
}
