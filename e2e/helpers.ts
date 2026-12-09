import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import fs from "fs";
import path from "path";

/** The app under test. Paths are opened without a platform: TenantRedirect prefixes it. */
export const appHost = process.env.APP_HOST || "http://localhost:3000";

/** `E2E_PAGE_CHECKS=off` skips the accessibility and alignment checks, for the run against the first SIS's build (T127). */
const PAGE_CHECKS = process.env.E2E_PAGE_CHECKS !== "off";

/** The routes outside a platform; every other path gets one from TenantRedirect. */
const OUTSIDE_PLATFORM = /^\/(error|sso-login-complete|api)(\/|\?|$)/;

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
export function seeded(): {
  courseId: string;
  courseName: string;
  cohortGroupId: number;
  /** A course with graded work the student is enrolled in; null when the platform has none. */
  gradedCourseId?: string | null;
} | null {
  const file = path.resolve(__dirname, "../playwright/.auth/seed.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/** Responses ≥ 400 seen on a page since `open()`, for the error a missing toast throws. */
const refused = new WeakMap<Page, string[]>();
/** 429s each page has met, simulated or the platform's own: a load that met one waited on ERR-03's retries. */
const throttled = new WeakMap<Page, number>();
function watchRefused(page: Page) {
  if (refused.has(page)) return;
  const list: string[] = [];
  refused.set(page, list);
  page.on("response", (res) => {
    if (res.status() < 400) return;
    if (res.status() === 429) throttled.set(page, (throttled.get(page) ?? 0) + 1);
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
  await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("status", { name: "Loading…" })).toHaveCount(0, {
    timeout: 60_000,
  });
}

/** Pages a journey slows on purpose (FR-053, ERR-03's waits): SC-009's report leaves their loads out. */
const slowed = new WeakSet<Page>();

/**
 * Open a platform path and wait for the page to be painted — or, for a path
 * that opens a dialog (`/groups?new=1`), for that dialog: a modal hides the
 * page's heading from the accessibility tree. Records the route and the time
 * to the first complete view (R16), fails the test if the page gate shows again
 * afterwards (SC-008), then checks accessibility and alignment (R20) and, at
 * phone width, that nothing scrolls sideways. The setup project skips the checks.
 */
export async function open(
  page: Page,
  path = "",
  waitFor: RegExp | string | { dialog: RegExp | string } = /./,
  /** A known gap the paired SDK release fixes: alignment isn't checked meanwhile, and the run says so (FR-002). */
  { sdkGap, axeExclude }: { sdkGap?: string; axeExclude?: string } = {},
) {
  watchRefused(page);
  const throttledBefore = throttled.get(page) ?? 0;
  const started = Date.now();
  await page.goto(`${appHost}${path}`);
  if (!OUTSIDE_PLATFORM.test(path))
    await page.waitForURL((url) => /\/platform\/[^/]+/.test(url.pathname), {
      timeout: 30_000,
    });
  const dialog = !(waitFor instanceof RegExp || typeof waitFor === "string");
  if (!dialog) await ready(page, waitFor);
  else {
    await expect(page.getByRole("dialog", { name: waitFor.dialog })).toBeVisible({
      timeout: 60_000,
    });
    const loading = page.locator('[data-page-gate="loading"]:not([data-inline])');
    expect(await loading.count(), "the dialog showed before its page (FR-020)").toBe(0);
  }
  const info = test.info();
  // "<path landed on> <ms> <path asked for>[ slowed]", read by e2e/run-report.ts.
  info.annotations.push({
    type: "page-load",
    description: `${new URL(page.url()).pathname} ${Date.now() - started} ${path.split(/[?#]/)[0] || "/"}${slowed.has(page) || (throttled.get(page) ?? 0) > throttledBefore ? " slowed" : ""}`,
  });
  await watchGate(page);
  if (info.project.name.startsWith("setup")) return;
  if (PAGE_CHECKS) {
    await expectAccessible(page, axeExclude);
    if (sdkGap) test.info().annotations.push({ type: "sdk-gap", description: sdkGap });
    else if (!dialog) expect(await alignmentMisses(page), "off the content line (R20)").toEqual([]);
  }
  if ((page.viewportSize()?.width ?? 1280) < 768) await expectNoSidewaysScroll(page);
}

/** No WCAG 2.1 AA violation on the page as it stands, an open dialog included; `exclude` only for a named SDK gap. */
export async function expectAccessible(page: Page, exclude?: string) {
  // A dialog still fading in is measured against its half-drawn overlay: let it finish first.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  const axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  const { violations } = await (exclude ? axe.exclude(exclude) : axe).analyze();
  expect(
    violations.flatMap((v) =>
      v.nodes.map(
        (n) =>
          `${v.id}: ${n.target.join(" ")} — ${(n.failureSummary ?? "").split("\n").slice(1, 2).join("").trim()}`,
      ),
    ),
    "WCAG 2.1 AA violations",
  ).toEqual([]);
}

/** The page is no wider than the viewport (FR-023); a table may still scroll inside its own box. */
export async function expectNoSidewaysScroll(page: Page) {
  const { scroll, view } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    view: window.innerWidth,
  }));
  expect(scroll, `the page scrolls sideways at ${view} px`).toBeLessThanOrEqual(view);
}

/** Skip with the precondition the platform lacks, named (FR-054); a skip never counts as a pass. */
export function skipUnless(condition: unknown, precondition: string) {
  test.skip(!condition, `precondition missing: ${precondition}`);
}

/**
 * After a page's first complete view, its page gate showing its loading
 * indicator again fails the test (SC-008). A new path is a new page.
 */
const gateWatched = new WeakSet<Page>();
async function watchGate(page: Page) {
  if (!gateWatched.has(page)) {
    gateWatched.add(page);
    await page.exposeFunction("__sisGateShownAgain", (where: string) =>
      expect
        .soft(where, "the page gate showed its loading indicator again after the first view")
        .toBe("a page that never loads twice"),
    );
  }
  await page.evaluate(() => {
    const w = window as unknown as {
      __sisGateObserver?: MutationObserver;
      __sisGateShownAgain: (where: string) => void;
    };
    w.__sisGateObserver?.disconnect();
    const where = location.pathname;
    const observer = new MutationObserver(() => {
      if (location.pathname !== where) return observer.disconnect();
      if (!document.querySelector('[data-page-gate="loading"]:not([data-inline])')) return;
      observer.disconnect();
      w.__sisGateShownAgain(where);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-page-gate"],
    });
    w.__sisGateObserver = observer;
  });
}

/**
 * What starts off the content line (research R20), measured on what is painted —
 * text, `svg`/`img`, a border or a background — from `main#main-content`, the
 * page title's row setting the line: the top bar's first item and each row of
 * the page start on it, and the top bar's right cluster ends as far in. Boxes of
 * 1 px or less (`sr-only`) and anything as wide as the content (full-bleed bars)
 * don't count; a `justify-end` row only has a right edge to keep. Empty outside
 * the app shell or on a page without a title.
 */
export async function alignmentMisses(page: Page): Promise<string[]> {
  // Let slide-ins finish; infinite animations (spinners) never do.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  return page.evaluate(() => {
    const main = document.querySelector("main#main-content");
    const bar = main?.parentElement?.querySelector(":scope > header");
    if (!main || !bar || !main.querySelector("h1")) return [];
    const area = main.getBoundingClientRect();
    const transparent = (c: string) => c === "transparent" || /^rgba\(.*,\s*0\)$/.test(c);
    const edges = (root: Element) => {
      let left = Infinity;
      let right = -Infinity;
      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      );
      for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
        let rect: DOMRect;
        if (node.nodeType === Node.TEXT_NODE) {
          const parent = node.parentElement;
          if (!node.textContent?.trim() || !parent) continue;
          if (getComputedStyle(parent).visibility === "hidden") continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          rect = range.getBoundingClientRect();
        } else {
          const el = node as Element;
          const s = getComputedStyle(el);
          const painted =
            el.tagName.toLowerCase() === "svg" ||
            el.tagName === "IMG" ||
            (parseFloat(s.borderLeftWidth) > 0 && !transparent(s.borderLeftColor)) ||
            !transparent(s.backgroundColor) ||
            s.backgroundImage !== "none";
          if (!painted || s.visibility === "hidden") continue;
          rect = el.getBoundingClientRect();
        }
        // What an `overflow` ancestor clips away isn't painted.
        let { left: l, right: r } = rect;
        for (let a = node.parentElement; a && a !== root.parentElement; a = a.parentElement) {
          if (getComputedStyle(a).overflowX === "visible") continue;
          const c = a.getBoundingClientRect();
          l = Math.max(l, c.left);
          r = Math.min(r, c.right);
        }
        if (r - l <= 1 || rect.height <= 1 || rect.width >= area.width - 1) continue;
        left = Math.min(left, l);
        right = Math.max(right, r);
      }
      return left === Infinity
        ? null
        : {
            left: Math.round(left - area.left),
            right: Math.round(area.right - right),
          };
    };
    const label = (el: Element) =>
      `${el.tagName.toLowerCase()}.${String(el.getAttribute("class")).split(" ").slice(0, 3).join(".")}`;
    const near = (a: number, b: number) => Math.abs(a - b) <= 1;

    let root: Element = main;
    while (root.children.length === 1) root = root.children[0];
    const blocks = [...root.children].map((el) => ({
      el,
      edges: edges(el),
      endOnly: getComputedStyle(el).justifyContent === "flex-end",
    }));
    const title = blocks.find((b) => b.el.matches("h1") || b.el.querySelector("h1"));
    const line = title?.edges?.left;
    if (line === undefined) return [];
    const off: string[] = [];
    const top = edges(bar);
    if (top && !near(top.left, line))
      off.push(`the top bar starts at ${top.left}, the title at ${line}`);
    if (top && !near(top.right, line))
      off.push(`the top bar ends ${top.right} in, the content ${line}`);
    for (const b of blocks) {
      if (!b.edges || b === title) continue;
      if (b.endOnly ? !near(b.edges.right, line) : !near(b.edges.left, line))
        off.push(
          `${label(b.el)} ${b.endOnly ? `ends ${b.edges.right} in` : `starts at ${b.edges.left}`}, the title at ${line}`,
        );
    }
    return off;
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

/** The Auth SPA's password sign-in, from `from` (the app's root by default) back to the app with a token stored. */
export async function passwordSignIn(page: Page, email: string, password: string, from = appHost) {
  await page.goto(from, { waitUntil: "domcontentloaded", timeout: 30_000 });
  // AuthProvider sends a signed-out visitor to the login page.
  await page.waitForURL((url) => !url.href.startsWith(appHost), {
    timeout: 60_000,
  });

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
    await page.waitForURL((url) => url.href.startsWith(appHost), {
      timeout: 60_000,
    });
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
  // SsoLogin navigates on its own just after storing the token; a goto before it lands is aborted.
  await page.waitForURL((url) => !url.pathname.startsWith("/sso-login-complete"), {
    timeout: 30_000,
  });
}

// ------------------------------------------------- platform states on demand (research R4, FR-053)

type Match = RegExp | string;

/** Every platform call: the DM, and the learning platform and Studio through its edX proxy. */
export const PLATFORM_CALL = /\/dm\/(api|v1\/(lms|studio))\//;
/** The school data: the platform metadata, whose `sis` block holds the years, terms and placements. */
export const SCHOOL_DATA = /\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/;

/** Answers the next `times` matching requests with `answer`, then lets them through. */
async function answerTimes(
  page: Page,
  match: Match,
  times: number,
  answer: (route: Route) => Promise<void>,
) {
  let left = times;
  await page.route(match, async (route) => {
    if (left <= 0) return route.fallback();
    left--;
    await answer(route);
  });
}

/** The read the SIS asks after a refusal: a DM view that answers a dead token 401 (D-157). */
export const SESSION_CHECK =
  /\/dm\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/recently-accessed-mentors\//;

/** An expiry mid-page, as the DM answers it: the next `times` platform calls 403 "Invalid token.", the session check 401 until sign-in (AUTH-16, D-157). */
export const expireSession = async (page: Page, match: Match = PLATFORM_CALL, times = 1) => {
  let ended = true;
  page.on("request", (r) => {
    if (r.isNavigationRequest() && /\/api\/auth-redirect\b/.test(r.url())) ended = false;
  });
  await answerTimes(page, match, times, (route) =>
    route.fulfill({ status: 403, json: { detail: "Invalid token." } }),
  );
  // Registered last, so it answers the check before the route above sees it.
  await page.route(SESSION_CHECK, (route) =>
    ended
      ? route.fulfill({
          status: 401,
          headers: { "WWW-Authenticate": "Token" },
          json: { detail: "Invalid Token" },
        })
      : route.continue(),
  );
};

/** A refusal with the platform's reason (ERR-02). */
export const refuse = (
  page: Page,
  match: Match,
  detail = "You do not have permission to perform this action.",
) => page.route(match, (route) => route.fulfill({ status: 403, json: { detail } }));

/** Throttling: `times` answers of 429 naming their wait (ERR-03), then through. */
export const throttle = (page: Page, match: Match, waitSeconds = 2, times = 1) => {
  slowed.add(page);
  return answerTimes(page, match, times, (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": String(waitSeconds) },
      json: {
        detail: `Request was throttled. Expected available in ${waitSeconds} seconds.`,
      },
    }),
  );
};

/** A server error with the platform's reason (ERR-01). */
export const serverError = (page: Page, match: Match, detail = "E2E outage") =>
  page.route(match, (route) => route.fulfill({ status: 500, json: { detail } }));

/** No connection (ERR-04); returns the reconnect. */
export async function goOffline(page: Page) {
  await page.context().setOffline(true);
  return () => page.context().setOffline(false);
}

/** An id the platform doesn't know (ERR-05). */
export const notFound = (page: Page, match: Match) =>
  page.route(match, (route) => route.fulfill({ status: 404, json: { detail: "Not found." } }));

/** An answer with nothing in it (MEM-05). */
export const emptyAnswer = (page: Page, match: Match, json: unknown = {}) =>
  page.route(match, (route) => route.fulfill({ json }));

/** The first matching read held back until the returned release (D-81's loading indicator). */
export async function holdBack(page: Page, match: Match) {
  slowed.add(page);
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let held = false;
  await page.route(match, async (route) => {
    if (held) return route.fallback();
    held = true;
    await released;
    await route.fallback().catch(() => {});
  });
  return release;
}

/** Another admin's change: once armed, matching reads answer `edit` of the real data (SET-25, CRS-41). */
export async function changedMeanwhile(
  page: Page,
  match: Match,
  edit: (json: Record<string, unknown>) => unknown,
) {
  let armed = false;
  await page.route(match, async (route) => {
    if (!armed || route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    // A refusal (the platform's throttle) passes as is: the app's retry meets the edited read.
    if (!res.ok()) return route.fulfill({ response: res });
    await route.fulfill({ response: res, json: edit(await res.json()) });
  });
  return {
    arm: () => {
      armed = true;
    },
  };
}

type Sis = Record<string, unknown> & { sections?: { courseId: string }[] };

/** Every read of the school data answers with its `sis` block as `edit` leaves it. */
export async function editSchoolData(page: Page, edit: (sis: Sis) => Sis) {
  await page.route(SCHOOL_DATA, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    if (!res.ok()) return route.fulfill({ response: res });
    const body = (await res.json()) as {
      metadata?: Record<string, unknown> | null;
    };
    const metadata = body.metadata ?? {};
    await route.fulfill({
      response: res,
      json: {
        ...body,
        metadata: { ...metadata, sis: edit((metadata.sis as Sis) ?? {}) },
      },
    });
  });
}

/** School data written by a newer SIS (D-68). */
export const newerSchoolData = (page: Page, version = 2) =>
  editSchoolData(page, (sis) => ({ ...sis, version }));

/**
 * A current and a past term beside the seed's 2099 one, the seeded course placed in `placeIn`
 * (GRD-02, GRD-05, STU-44, STU-45); returns the two terms.
 */
export async function termsAroundToday(
  page: Page,
  courseId: string,
  placeIn: "current" | "past" = "past",
) {
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const year = {
    id: "e2e-year-now",
    name: "E2E Year Now",
    start: day(-400),
    end: day(400),
  };
  const terms = {
    past: {
      id: "e2e-term-past",
      yearId: year.id,
      name: "E2E Past Term",
      start: day(-200),
      end: day(-30),
    },
    current: {
      id: "e2e-term-current",
      yearId: year.id,
      name: "E2E Current Term",
      start: day(-29),
      end: day(90),
    },
  };
  await editSchoolData(page, (sis) => {
    const sections = sis.sections ?? [];
    const placed = sections.find((s) => s.courseId === courseId) ?? {
      courseId,
    };
    return {
      ...sis,
      years: [...((sis.years as unknown[]) ?? []), year],
      terms: [...((sis.terms as unknown[]) ?? []), terms.past, terms.current],
      sections: [
        ...sections.filter((s) => s.courseId !== courseId),
        { ...placed, termId: terms[placeIn].id },
      ],
    };
  });
  return terms;
}

/** Operator settings turned off, answered as the platform answers them. */
const OPERATOR_OFF = {
  // edx-platform's `feature_not_enabled` refusal; unconfirmed live, since the test platform has the flag on.
  gradebook: {
    match: /\/api\/grades\/v1\/gradebook\//,
    status: 403,
    json: {
      developer_message: "The writable gradebook feature is not enabled for this course.",
      error_code: "feature_not_enabled",
    },
  },
  courseEmail: {
    match: /\/instructor\/api\/send_email/,
    status: 403,
    body: "Email is not enabled for this course.",
  },
  announcementText: {
    match: /\/notification-builder\/(preview|send)\//,
    status: 403,
    json: {
      detail: "Notification template editing is not enabled for this platform.",
    },
  },
  automatedSignups: {
    match: /\/instructor\/api\/register_and_enroll_students/,
    status: 403,
    body: "",
  },
};

/** An operator setting turned off (CRS-28, MSG-09, MSG-16, STU-18). */
export function operatorOff(page: Page, setting: keyof typeof OPERATOR_OFF) {
  const { match, ...answer } = OPERATOR_OFF[setting];
  return page.route(match, (route) => route.fulfill(answer));
}

/** A membership, as sign-in stores it and the platform lists it. */
export type Membership = {
  key: string;
  org: string;
  platform_name: string;
  is_admin: boolean;
  show_paywall?: boolean;
};

/** The community platform's membership (constitution II's one exception). */
export const COMMUNITY: Membership = {
  key: "main",
  org: "main",
  platform_name: "ibl.ai",
  is_admin: false,
  show_paywall: true,
};

/**
 * The person holds exactly `entries`: in what sign-in stored and in the lists the SDK and the SIS
 * read (AUTH-10, AUTH-11, AUTH-12, HOUSE-01). One entry is also the platform signed into.
 */
export async function memberships(page: Page, entries: Membership[]) {
  await page.route(/\/api\/core\/users\/platforms\//, (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: entries }) : route.fallback(),
  );
  await page.route(/\/api\/ibl\/users\/manage\/platform\//, (route) =>
    route.fulfill({ json: entries }),
  );
  await page.addInitScript((list: Membership[]) => {
    localStorage.setItem("tenants", JSON.stringify(list));
    if (list.length !== 1) return;
    localStorage.setItem("tenant", list[0].key);
    localStorage.setItem("current_tenant", JSON.stringify(list[0]));
    localStorage.setItem("app_tenant", list[0].key);
  }, entries);
}
