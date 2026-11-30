import { expect, type Locator, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";

/** The app under test. Paths are opened without a platform: TenantRedirect prefixes it. */
export const appHost = process.env.APP_HOST || "http://localhost:3000";

/** The two test accounts' usernames (create-accounts.mjs saves the email as `<username>@example.com`). */
export const ADMIN = (process.env.PLAYWRIGHT_USERNAME || "").split("@")[0];
export const STUDENT = (process.env.PLAYWRIGHT_MEMBER_USERNAME || "").split("@")[0];

/** cmdk's search input, the one place a picker's query goes (the pages reuse its placeholder). */
const cmdkInput = (page: Page) => page.locator("[cmdk-input]");

/**
 * Pick a directory member in a UserPicker by username: cmdk selects the
 * highlighted row on Enter (a mouse click on the row does not fire its
 * select); the popover closing is the proof it selected.
 */
export async function pickUser(page: Page, trigger: Locator, username: string) {
  await trigger.click();
  await cmdkInput(page).fill(username);
  await expect(
    page
      .getByRole("listbox")
      .getByRole("option", { name: new RegExp(`${username}@`) })
      .first(),
  ).toBeVisible({ timeout: 15_000 });
  await cmdkInput(page).press("Enter");
  await expect(cmdkInput(page)).toHaveCount(0);
}

/** Pick a course in a SectionPicker by its name, the same way. */
export async function pickCourse(page: Page, trigger: Locator, name: string) {
  await trigger.click();
  await cmdkInput(page).fill(name);
  await expect(page.getByRole("listbox").getByRole("option", { name }).first()).toBeVisible({
    timeout: 15_000,
  });
  await cmdkInput(page).press("Enter");
  await expect(cmdkInput(page)).toHaveCount(0);
}

/** Whether the installed web-containers build mentions `symbol` in `file` (its types by default; pnpm hoists one copy of every @iblai package to the root). */
export function sdkHas(symbol: string, file = "dist/index.d.ts"): boolean {
  const target = path.resolve(__dirname, "../node_modules/@iblai/web-containers", file);
  return fs.existsSync(target) && fs.readFileSync(target, "utf8").includes(symbol);
}

/** What auth.setup.ts seeded on the platform; `null` until the setup project has run. */
export function seeded(): { courseId: string; courseName: string; cohortGroupId: number } | null {
  const file = path.resolve(__dirname, "../playwright/.auth/seed.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/** Responses ≥ 400 seen on a page since `open()`, for the error a missing toast throws. */
const refused = new WeakMap<Page, string[]>();
function watchRefused(page: Page) {
  if (refused.has(page)) return;
  const list: string[] = [];
  refused.set(page, list);
  page.on("response", (res) => {
    if (res.status() < 400) return;
    void res
      .text()
      .catch(() => "")
      .then((body) =>
        list.push(`${res.status()} ${res.request().method()} ${res.url()} ${body.slice(0, 300)}`),
      );
  });
}

/** The platform key in the page's URL. */
export function platformOf(page: Page) {
  return decodeURIComponent(page.url().match(/\/platform\/([^/?#]+)/)![1]);
}

/** The page is painted: the h1 is visible and every PageGate has settled. */
export async function ready(page: Page, h1: RegExp | string = /./) {
  await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("status", { name: "Loading…" })).toHaveCount(0, { timeout: 60_000 });
}

/**
 * Open a platform path and wait for the page to be painted — or, for a path
 * that opens a dialog (`/groups?new=1`), for that dialog: a modal hides the
 * page's heading from the accessibility tree.
 */
export async function open(
  page: Page,
  path = "",
  waitFor: RegExp | string | { dialog: RegExp | string } = /./,
) {
  watchRefused(page);
  await page.goto(`${appHost}${path}`);
  await page.waitForURL((url) => /\/platform\/[^/]+/.test(url.pathname), { timeout: 30_000 });
  if (waitFor instanceof RegExp || typeof waitFor === "string") await ready(page, waitFor);
  else
    await expect(page.getByRole("dialog", { name: waitFor.dialog })).toBeVisible({
      timeout: 60_000,
    });
}

/**
 * A sonner toast with that text, closed afterwards so a stale one never
 * satisfies the next wait. When it never comes, the error names every refused
 * request the page saw, which is usually the reason.
 */
export async function toast(page: Page, text: string | RegExp, timeout = 15_000) {
  const el = page.locator("[data-sonner-toast]").filter({ hasText: text }).first();
  try {
    await expect(el).toBeVisible({ timeout });
  } catch (err) {
    const seen = refused.get(page) ?? [];
    if (seen.length)
      (err as Error).message += `\nRefused requests on this page:\n${seen.join("\n")}`;
    throw err;
  }
  await el
    .getByRole("button", { name: /close/i })
    .click({ timeout: 2_000 })
    .catch(() => {});
}

/** Open the SDK profile dropdown. */
export async function openProfileMenu(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "More options" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible({ timeout: 10_000 });
  return menu;
}

/** The SDK profile menu and dialog in the languages its Language field lists: a restore runs translated. */
const LANGUAGE = {
  menu: /^(More options|Más opciones|Plus d['’]options)$/,
  profile: /^(Profile|Perfil|Profil)$/,
  save: /^(Save Changes|Guardar cambios|Enregistrer les modifications)$/,
  option: {
    en: /^(English|Inglés|Anglais)$/,
    es: /^(Spanish|Español|Espagnol)$/,
    fr: /^(French|Francés|Français)$/,
  },
} as const;

/** Choose the language as a user does: profile menu → Profile → Language → Save Changes. */
export async function setLanguage(page: Page, code: keyof typeof LANGUAGE.option) {
  await page.getByRole("button", { name: LANGUAGE.menu }).click();
  await page.getByRole("menuitem", { name: LANGUAGE.profile }).click();
  const profile = page.getByRole("dialog").filter({ has: page.locator("#language") });
  const language = profile.locator("#language");
  await expect(language).toBeEnabled({ timeout: 30_000 });
  await language.click();
  await page.getByRole("listbox").getByRole("option", { name: LANGUAGE.option[code] }).click();
  await profile.getByRole("button", { name: LANGUAGE.save }).click();
  // The save refreshes the stored profile, which the app's language sync follows.
  await page.waitForFunction(
    (saved) =>
      JSON.parse(localStorage.getItem("user_metadata") ?? "{}")?.public_metadata?.language ===
      saved,
    code,
    { timeout: 30_000 },
  );
  await page.keyboard.press("Escape");
  await expect(profile).toHaveCount(0);
}

/** Flip the Admin Mode switch only when it differs from `on`. */
export async function setAdminMode(page: Page, on: boolean) {
  const sw = page.getByRole("switch", { name: "Admin Mode" });
  await expect(sw).toBeVisible({ timeout: 10_000 });
  if ((await sw.isChecked()) !== on) await sw.click();
  if (on) await expect(sw).toBeChecked();
  else await expect(sw).not.toBeChecked();
}

// The login page is found by structure, not by its copy: a password field, a
// button named like "password" that reveals it, an email field, a submit
// button. When the page changes, these four rules are what to update.
const PASSWORD_FIELD = 'input[type="password"]';
const PASSWORD_BUTTON = /password/i;
const EMAIL_FIELD = 'input[type="email"], input[name="email"], input[name="username"]';
const SUBMIT_BUTTON = /^(continue|sign in|log in)$/i;

const visible = (locator: Locator, timeout: number) =>
  locator.waitFor({ state: "visible", timeout }).then(
    () => true,
    () => false,
  );

/** The page's controls, for the error that says the login page changed. */
async function controls(page: Page) {
  const tree = await page
    .locator("body")
    .ariaSnapshot()
    .catch(() => "");
  return tree.split("\n").slice(0, 60).join("\n");
}

/** The Auth SPA's password sign-in, from the app's root back to the app with a token stored. */
export async function passwordSignIn(page: Page, email: string, password: string) {
  await page.goto(appHost, { waitUntil: "domcontentloaded", timeout: 30_000 });
  // AuthProvider sends a signed-out visitor to the login page.
  await page.waitForURL((url) => !url.href.startsWith(appHost), { timeout: 60_000 });

  const passwordBox = page.locator(PASSWORD_FIELD).first();
  if (!(await visible(passwordBox, 5_000))) {
    const reveal = page.getByRole("button", { name: PASSWORD_BUTTON }).first();
    if (await visible(reveal, 30_000)) await reveal.click();
  }
  if (!(await visible(passwordBox, 15_000))) {
    throw new Error(
      `The login page offers no password sign-in I recognise. Its controls:\n${await controls(page)}\n` +
        "— update the four resolver rules above passwordSignIn in e2e/helpers.ts, or ask your ibl.ai " +
        "operator if the page now needs a code or CAPTCHA.",
    );
  }
  const emailBox = page
    .locator(EMAIL_FIELD)
    .or(page.getByRole("textbox", { name: /email|username/i }))
    .first();
  await emailBox.fill(email);
  await passwordBox.fill(password);
  await passwordBox.press("Enter");
  // A form that ignores Enter still has a submit button.
  const submitted = await passwordBox.waitFor({ state: "hidden", timeout: 3_000 }).then(
    () => true,
    () => false,
  );
  if (!submitted) {
    await page
      .getByRole("button", { name: SUBMIT_BUTTON })
      .first()
      .click({ timeout: 5_000 })
      .catch(() => {});
  }

  try {
    await page.waitForURL((url) => url.href.startsWith(appHost), { timeout: 60_000 });
  } catch {
    const refused =
      (await passwordBox.isVisible().catch(() => false)) ||
      (await page
        .getByText(/invalid|incorrect|wrong|not match/i)
        .first()
        .isVisible()
        .catch(() => false));
    if (refused) {
      throw new Error(
        `Sign-in refused for ${email}. If pnpm e2e:accounts just created this account, the platform ` +
          "did not store its password: ask your ibl.ai operator to let the user API set passwords.",
      );
    }
    const { origin, pathname } = new URL(page.url());
    throw new Error(
      `Sign-in did not return to ${appHost} (stopped at ${origin}${pathname}). Add ${appHost} to the ` +
        "platform's allowed redirect origins, or ask your ibl.ai operator.",
    );
  }
  await page.waitForFunction(
    () => !!(localStorage.getItem("axd_token") || localStorage.getItem("dm_token")),
    { timeout: 30_000 },
  );
}
