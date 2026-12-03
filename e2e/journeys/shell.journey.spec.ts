import fs from "fs";
import path from "path";
import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import {
  ADMIN,
  SCHOOL_DATA,
  STUDENT,
  appHost,
  expectAccessible,
  memberships,
  open,
  openProfileMenu,
  platformOf,
  ready,
  seeded,
  setAdminMode,
  setLanguage,
  type Membership,
} from "../helpers";

/**
 * User Story 2 — find your way around: SHELL-01 to SHELL-37. The sidebar, top bar, breadcrumbs,
 * ⌘K palette, the avatar menu and help tips, for an admin in both modes and for the test student.
 * Platform settings the throwaway platform doesn't have are simulated (FR-053).
 */
const seed = seeded();
const AUTH_DIR = path.resolve(__dirname, "../../playwright/.auth");
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";
const cmdB = process.platform === "darwin" ? "Meta+b" : "Control+b";
const PHONE = { width: 412, height: 915 };

/** A localStorage item of the admin's saved session: the app's, else the sign-in app's (which keeps the membership list). */
function storedItem(name: string): string | undefined {
  const state = JSON.parse(
    fs.readFileSync(path.join(AUTH_DIR, "user-setup-chromium.json"), "utf8"),
  ) as { origins: { origin: string; localStorage: { name: string; value: string }[] }[] };
  const app = new URL(appHost).origin;
  const origins = [...state.origins].sort((a) => (a.origin === app ? -1 : 1));
  for (const o of origins) {
    const item = o.localStorage.find((i) => i.name === name);
    if (item) return item.value;
  }
  return undefined;
}

/** The admin's own platform entry as sign-in stored it, to simulate a setting on it. */
const adminEntry = (): Membership & { metadata?: Record<string, unknown> } => {
  const all: Membership[] = JSON.parse(storedItem("tenants") ?? "[]");
  const key = JSON.parse(storedItem("current_tenant") ?? "{}").key;
  return all.find((t) => t.key === key) ?? all[0];
};

/** What the sidebar and the trail call a platform (lib/iblai/tenant.ts): its first name that isn't generated. */
const displayName = (t: Record<string, unknown>) =>
  ([t.platform_name, t.name, t.org, t.key] as unknown[]).find(
    (c): c is string => typeof c === "string" && !!c && !/^[0-9a-f]{20,}$/i.test(c),
  ) ?? "Platform";

/** Back to Admin mode after a test, past any menu or dialog the failure left open. */
async function restoreAdmin(page: Page) {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await setAdminMode(page, true);
}

/** A page signed in as the test student, closed afterwards. */
async function asStudent(browser: Browser, use: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: MEMBER_STATE });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]').first();
/** A sidebar row, a link or (before D-02) a button. */
const row = (scope: Page | Locator, name: string) =>
  scope
    .getByRole("link", { name, exact: true })
    .or(scope.getByRole("button", { name, exact: true }))
    .first();
const header = (page: Page) => page.locator("header").first();
const crumbs = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });
const palette = (page: Page) =>
  page.getByRole("dialog").filter({ has: page.locator("[cmdk-input]") });
const paletteInput = (page: Page) => page.locator("[cmdk-input]");
const home = (page: Page) => `/platform/${encodeURIComponent(platformOf(page))}`;

/** The platform metadata read (help, the school data) answered with `edit` applied. */
async function editMetadata(page: Page, edit: (m: Record<string, unknown>) => void) {
  await page.route(SCHOOL_DATA, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const body = (await res.json()) as { metadata?: Record<string, unknown> | null };
    const metadata = { ...body.metadata };
    edit(metadata);
    await route.fulfill({ response: res, json: { ...body, metadata } });
  });
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("find your way around — the sidebar and the top bar", () => {
  test("SHELL-01 · an admin's sidebar holds the logo, Search, every row, Setup and the footer, and names the platform when the logo can't load", async ({
    page,
  }) => {
    const entry = adminEntry();
    await memberships(page, [{ ...entry, enable_monetization: true } as Membership]);
    await page.route(/\/api\/core\/orgs\/[^/]+\/logo\//, (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    await open(page, "/groups", /^Groups\b/);
    const bar = sidebar(page);
    await expect(bar.getByRole("link", { name: "Home" }).first()).toBeVisible();
    await expect(row(bar, "Search")).toBeVisible();
    for (const name of [
      "Home",
      "Students",
      "Staff",
      "Courses",
      "Groups",
      "Grades",
      "Credentials",
      "Reports",
      "Messages",
      "Setup",
    ]) {
      await expect(row(bar, name)).toBeVisible();
    }
    for (const name of [
      "Notifications",
      "Invites",
      "Management",
      "API",
      "Secrets",
      "Monetization",
      "Advanced",
      "Support",
    ]) {
      await expect(row(bar, name)).toBeVisible();
    }
    // The logo didn't load: its place names the platform in text (D-01).
    await expect(bar.getByText(displayName(entry), { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("SHELL-02 · in User mode and for a member the sidebar holds Home, Courses and Details, and the footer Notifications and Support", async ({
    page,
    browser,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const check = async (p: Page) => {
      const bar = sidebar(p);
      for (const name of ["Home", "Courses", "Details", "Notifications", "Support"]) {
        await expect(row(bar, name)).toBeVisible();
      }
      for (const name of ["Students", "Staff", "Setup", "Invites", "Management", "Secrets"]) {
        await expect(row(bar, name)).toHaveCount(0);
      }
    };
    try {
      await setAdminMode(page, false);
      await check(page);
    } finally {
      await restoreAdmin(page);
    }
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await check(student);
    });
  });

  test("SHELL-03 · a sidebar row is a link to its page, marked current there, Details on one's own record", async ({
    page,
    browser,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const bar = sidebar(page);
    for (const [name, to] of [
      ["Students", "students"],
      ["Courses", "courses"],
      ["Setup", "setup"],
    ] as const) {
      const link = bar.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", `${home(page)}/${to}`);
      await link.click();
      await page.waitForURL((url) => url.pathname === `${home(page)}/${to}`, { timeout: 15_000 });
      await expect(link).toHaveAttribute("aria-current", "page");
    }
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const details = sidebar(student).getByRole("link", { name: "Details", exact: true });
      await details.click();
      await student.waitForURL(/\/students\//, { timeout: 15_000 });
      await expect(details).toHaveAttribute("aria-current", "page");
    });
  });

  test("SHELL-04 · the logo opens the platform's home", async ({ page }) => {
    await open(page, "/groups", /^Groups\b/);
    await sidebar(page).getByRole("link", { name: "Home" }).first().click();
    await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === home(page), {
      timeout: 15_000,
    });
  });

  test("SHELL-05 · the footer opens the inbox, the invitation, the docs and the account window on each tab, where Management opens a member's profile", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, "/groups", /^Groups\b/);
    const bar = sidebar(page);
    const docs = page.waitForEvent("popup", { timeout: 15_000 });
    await row(bar, "Support").click();
    const support = await docs;
    // The documentation's final address, not one that redirects (D-108).
    await support.waitForURL(/^https:\/\/ibl\.ai\/docs\/os\/overview/, { timeout: 15_000 });
    await support.close();
    await row(bar, "Invites").click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    for (const tab of ["Management", "API", "Secrets", "Advanced"]) {
      await row(bar, tab).click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog
          .getByRole("tab", { name: tab, selected: true })
          .or(dialog.getByRole("heading", { name: tab, exact: true }))
          .first(),
      ).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    }
    if (STUDENT) {
      await row(bar, "Management").click();
      const management = page.getByRole("dialog").filter({ hasText: "Management" }).first();
      await management.getByRole("textbox", { name: /search users/i }).fill(STUDENT);
      const view = page.getByRole("button", { name: /^View profile for / }).first();
      await expect(view).toBeVisible({ timeout: 30_000 });
      await view.click();
      await expect(page.getByRole("dialog", { name: /user profile/i })).toBeVisible({
        timeout: 15_000,
      });
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
    }
    await row(bar, "Notifications").click();
    await page.waitForURL((url) => url.pathname.endsWith("/notifications"), { timeout: 15_000 });
  });

  test("SHELL-06 · ⌘B collapses the sidebar to a rail that names its icons, for a week of reloads, and ⌘B expands it", async ({
    page,
    context,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    await expect(sidebar(page)).toHaveAttribute("data-state", "expanded");
    await page.keyboard.press(cmdB);
    await expect(sidebar(page)).toHaveAttribute("data-state", "collapsed");
    const cookie = (await context.cookies()).find((c) => c.name === "sidebar_state");
    expect(cookie?.value).toBe("false");
    const week = Date.now() / 1000 + 7 * 86_400;
    expect(Math.abs((cookie?.expires ?? 0) - week)).toBeLessThan(120);
    await page.reload();
    await expect(sidebar(page)).toHaveAttribute("data-state", "collapsed", { timeout: 30_000 });
    await row(sidebar(page), "Students").hover();
    await expect(page.getByText("Students", { exact: true }).last()).toBeVisible();
    await page.keyboard.press(cmdB);
    await expect(sidebar(page)).toHaveAttribute("data-state", "expanded");
  });

  test(
    "SHELL-07 · on a phone the menu button opens the sidebar as a sheet that every way out closes, and Search hands over to the palette",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/groups", /^Groups\b/);
      const menu = header(page).getByRole("button", { name: "Toggle Sidebar" });
      const sheet = page
        .getByRole("dialog")
        .filter({ has: page.getByRole("link", { name: "Home" }) });
      // A sheet navigation is followed by a reload: the tap after one is SHELL-08's.
      const closes: [() => Promise<void>, boolean][] = [
        [() => page.keyboard.press("Escape"), false],
        [() => page.mouse.click(page.viewportSize()!.width - 10, 400), false],
        [() => sheet.getByRole("link", { name: "Home" }).first().click(), true],
        [() => row(sheet, "Courses").click(), true],
      ];
      for (const [close, navigates] of closes) {
        await menu.click();
        await expect(sheet).toBeVisible({ timeout: 10_000 });
        await close();
        await expect(sheet).toHaveCount(0);
        if (navigates) {
          await page.waitForLoadState();
          await page.reload();
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
        }
      }
      await menu.click();
      await expect(sheet).toBeVisible();
      await row(sheet, "Search").click();
      await expect(sheet).toHaveCount(0);
      await expect(paletteInput(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(paletteInput(page)).toHaveCount(0);
      // The sheet's state is not remembered: an open sheet is closed after a reload.
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
      await menu.click();
      await expect(sheet).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
      await expect(sheet).toHaveCount(0);
    },
  );

  test(
    "SHELL-08 · on a phone the first tap on the menu button after a sheet row navigated opens the sheet",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/groups", /^Groups\b/);
      const menu = header(page).getByRole("button", { name: "Toggle Sidebar" });
      const sheet = page
        .getByRole("dialog")
        .filter({ has: page.getByRole("link", { name: "Home" }) });
      await menu.click();
      await row(sheet, "Students").click();
      await page.waitForURL(/\/students$/, { timeout: 15_000 });
      await expect(sheet).toHaveCount(0);
      await menu.click();
      await expect(sheet).toBeVisible({ timeout: 5_000 });
    },
  );

  test(
    "SHELL-09 · on a phone an admin's switch sits in the sheet below the rows, never in the top bar",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/groups", /^Groups\b/);
      await expect(header(page).getByRole("switch", { name: "Admin Mode" })).toBeHidden();
      await header(page).getByRole("button", { name: "Toggle Sidebar" }).click();
      const sheet = page
        .getByRole("dialog")
        .filter({ has: page.getByRole("link", { name: "Home" }) });
      const sw = sheet.getByRole("switch", { name: "Admin Mode" });
      await expect(sw).toBeVisible({ timeout: 10_000 });
      const lastRow = await row(sheet, "Setup").boundingBox();
      expect((await sw.boundingBox())!.y).toBeGreaterThan(lastRow!.y);
      await page.keyboard.press("Escape");
    },
  );

  test("SHELL-10 · an admin's 64 px top bar holds the toggle and the trail on the left, and the switch, bell and avatar on the right, without overflowing", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const bar = header(page);
    const toggle = bar.getByRole("button", { name: "Toggle Sidebar" });
    await toggle.hover();
    await expect(page.getByText("Collapse or expand the sidebar (⌘B)")).toBeVisible();
    const order = [
      toggle,
      crumbs(page),
      bar.getByRole("switch", { name: "Admin Mode" }),
      bar.getByRole("button", { name: /notification/i }),
      bar.getByRole("button", { name: "More options" }),
    ];
    const lefts: number[] = [];
    for (const control of order) {
      await expect(control).toBeVisible();
      lefts.push((await control.boundingBox())!.x);
    }
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    await expect(bar.getByRole("combobox")).toHaveCount(0);
    const [height, scroll, client] = await bar.evaluate((el) => [
      el.getBoundingClientRect().height,
      el.scrollWidth,
      el.clientWidth,
    ]);
    expect(height).toBe(64);
    expect(scroll).toBeLessThanOrEqual(client);
  });

  test("SHELL-11 · a member's top bar holds the toggle, the trail, the bell and the avatar, with no switch and no credit badge", async ({
    browser,
  }) => {
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const bar = header(student);
      await expect(bar.getByRole("button", { name: "Toggle Sidebar" })).toBeVisible();
      await expect(crumbs(student)).toBeVisible();
      await expect(bar.getByRole("button", { name: /notification/i })).toBeVisible();
      await expect(bar.getByRole("button", { name: "More options" })).toBeVisible();
      await expect(bar.getByRole("switch")).toHaveCount(0);
      await expect(student.getByTestId("credit-balance-trigger")).toHaveCount(0);
    });
  });

  test(
    "SHELL-12 · on a phone the top bar stays put while the page scrolls, holds the menu, the bell and the avatar, and nothing scrolls sideways",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/students", /^Students\b/);
      const bar = header(page);
      for (const control of [
        bar.getByRole("button", { name: "Toggle Sidebar" }),
        bar.getByRole("button", { name: /notification/i }),
        bar.getByRole("button", { name: "More options" }),
      ]) {
        await expect(control).toBeVisible();
      }
      await expect(bar.getByRole("switch", { name: "Admin Mode" })).toBeHidden();
      await expect(page.getByTestId("credit-balance-trigger")).toBeHidden();
      const before = (await bar.boundingBox())!.y;
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(300);
      expect((await bar.boundingBox())!.y).toBe(before);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        PHONE.width,
      );
    },
  );

  test("SHELL-13 · behind the paywall an admin's credit badge shows the credits and plan with Change Plan and Add Credits, and a checkout returns through sign-in", async ({
    page,
  }) => {
    let session = "";
    await memberships(page, [{ ...adminEntry(), show_paywall: true }]);
    await page.route(/\/api\/billing\/account\//, (route) =>
      route.fulfill({
        json: {
          platform_key: new URL(route.request().url()).searchParams.get("platform_key"),
          available_credits: 100,
          has_credits: true,
          plan_key: "free",
          plan_name: "Free",
        },
      }),
    );
    // Answered as the platform answers a refused return, so nothing navigates.
    await page.route(/\/stripe\/pricing-page-session\//, (route) => {
      session = route.request().url();
      return route.fulfill({ status: 400, json: { redirect_url: "stubbed" } });
    });
    await open(page, "/groups", /^Groups\b/);
    const credits = page.getByTestId("credit-balance-trigger");
    await expect(credits).toBeVisible({ timeout: 30_000 });
    await credits.click();
    const menu = page.getByRole("menu", { name: /credits remaining/ });
    await expect(menu).toContainText("100");
    await expect(menu).toContainText("Free");
    await expect(menu.getByRole("button", { name: "Add Credits" })).toBeVisible();
    await menu.getByRole("button", { name: "Change Plan" }).click();
    await expect
      .poll(() => session, { timeout: 15_000 })
      .toContain("/stripe/pricing-page-session/");
    const back = new URL(new URL(session).searchParams.get("redirect_url") ?? "");
    expect(back.searchParams.get("redirect-to")).toBeTruthy();
  });

  test('SHELL-14 · the trail starts at the platform\'s name, ends on the page, links what it can, and names a platform with no name "Platform"', async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const entry = adminEntry();
    const trail = crumbs(page);
    const first = trail.getByRole("link").first();
    await expect(first).toHaveAttribute("href", new RegExp(`${home(page)}/?$`));
    if (entry.platform_name) await expect(first).toHaveText(entry.platform_name);
    await expect(trail.locator("[aria-current='page']")).toHaveText("Groups");
    await expect(trail.getByRole("link", { name: "Groups" })).toHaveCount(0);
    // The inbox's own alignment is NOTIF's to prove: its two-pane list waits on T129.
    await page.goto(`${appHost}${home(page)}/notifications`);
    await ready(page, /^Notifications\b/);
    await expect(trail.locator("[aria-current='page']")).toHaveText("Notifications");
    // A long name ends in an ellipsis instead of widening the bar.
    const crumb = trail.locator("[aria-current='page']");
    expect(await crumb.evaluate((el) => getComputedStyle(el).textOverflow)).toBe("ellipsis");
    // A platform whose name and key are generated reads "Platform".
    await memberships(page, [
      {
        ...entry,
        platform_name: "0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c",
        org: "0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c",
      },
    ]);
    await page.reload();
    await expect(trail.getByRole("link").first()).toBeVisible({ timeout: 30_000 });
    if (/^[0-9a-f]{24,}$/i.test(entry.key))
      await expect(trail.getByRole("link").first()).toHaveText("Platform");
  });

  test(
    "SHELL-15 · under 640 px only the current crumb shows, and from 640 to 767 px the whole trail shows beside the menu button",
    { tag: "@phone" },
    async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 900 });
      await open(page, "/groups", /^Groups\b/);
      const trail = crumbs(page);
      await expect(trail.getByRole("link").first()).toBeHidden();
      await expect(trail.locator("[aria-current='page']")).toBeVisible();
      await page.setViewportSize({ width: 700, height: 900 });
      await expect(trail.getByRole("link").first()).toBeVisible();
      await expect(trail.locator("[aria-current='page']")).toBeVisible();
      const menu = (await header(page)
        .getByRole("button", { name: "Toggle Sidebar" })
        .boundingBox())!;
      expect((await trail.boundingBox())!.x).toBeGreaterThan(menu.x);
    },
  );
});

test.describe("find your way around — the mode switch", () => {
  test("SHELL-16 · the switch reads User, Admin Mode, Admin, highlights the active side, explains itself and starts on Admin", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      for (const k of Object.keys(localStorage))
        if (k.startsWith("sis:user-mode:")) localStorage.removeItem(k);
    });
    await open(page, "/groups", /^Groups\b/);
    const sw = header(page).getByRole("switch", { name: "Admin Mode" });
    await expect(sw).toBeChecked();
    const box = sw.locator("xpath=..");
    await expect(box).toContainText("User");
    // The active side is the highlighted one.
    await expect(box.getByText("Admin", { exact: true })).toHaveClass(/0058cc/);
    await expect(box.getByText("User", { exact: true })).not.toHaveClass(/0058cc/);
    await sw.hover();
    await expect(
      page.getByText(
        "Admin Mode shows Setup, Management and every write; User Mode is what a member sees",
      ),
    ).toBeVisible();
  });

  test("SHELL-17 · User mode gives an admin a member's shell, read-only admin pages and home for Setup and Messages, and Admin brings everything back", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, "/setup", /^Setup\b/);
    try {
      await setAdminMode(page, false);
      await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === home(page), {
        timeout: 15_000,
      });
      await expect(row(sidebar(page), "Students")).toHaveCount(0);
      await open(page, "/students", /^Students\b/);
      await expect(page.getByRole("button", { name: /Invite Student/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Where does this come from?" })).toHaveCount(0);
      // The inbox's own alignment is NOTIF's to prove: its two-pane list waits on T129.
      await page.goto(`${appHost}${home(page)}/notifications`);
      await ready(page, /^Notifications\b/);
      await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "New Notification" })).toHaveCount(0);
      await page.goto(`${appHost}${home(page)}/messages`);
      await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === home(page), {
        timeout: 15_000,
      });
    } finally {
      await restoreAdmin(page);
    }
    await expect(row(sidebar(page), "Students")).toBeVisible();
    await expect(row(sidebar(page), "Setup")).toBeVisible();
  });

  test("SHELL-18 · User mode holds through a reload and in a new tab on that platform, and only there", async ({
    page,
    context,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const key = platformOf(page);
    try {
      await setAdminMode(page, false);
      await page.reload();
      await expect(header(page).getByRole("switch", { name: "Admin Mode" })).not.toBeChecked({
        timeout: 30_000,
      });
      const tab = await context.newPage();
      await open(tab, "/groups", /^Groups\b/);
      await expect(header(tab).getByRole("switch", { name: "Admin Mode" })).not.toBeChecked();
      await tab.close();
      expect(await page.evaluate((k) => localStorage.getItem(`sis:user-mode:${k}`), key)).toBe("1");
      expect(
        await page.evaluate(() =>
          Object.keys(localStorage).filter((k) => k.startsWith("sis:user-mode:")),
        ),
      ).toEqual([`sis:user-mode:${key}`]);
    } finally {
      await restoreAdmin(page);
    }
  });

  test("SHELL-19 · in User mode an admin's menu has no Account and the palette finds only their own courses", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/groups", /^Groups\b/);
    // In Admin mode the palette finds the seeded course: the search itself works.
    await page.keyboard.press(cmdK);
    await paletteInput(page).fill(seed!.courseName);
    await expect(palette(page).getByRole("option", { name: seed!.courseName }).first()).toBeVisible(
      { timeout: 15_000 },
    );
    await page.keyboard.press("Escape");
    // The test admin is enrolled in the seeded course on the throwaway platform: their enrollments
    // are simulated as none, so a member's palette has nothing of theirs to find (FR-053).
    await page.route(/\/api\/enrollment\/v1\/enrollment\?/, (route) =>
      new URL(route.request().url()).searchParams.get("user") === ADMIN
        ? route.fulfill({ json: [] })
        : route.fallback(),
    );
    try {
      await setAdminMode(page, false);
      const menu = await openProfileMenu(page);
      await expect(menu.getByRole("menuitem", { name: "Profile" })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: "Account" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      // A closing menu still takes the next keystroke.
      await expect(page.getByRole("menu")).toHaveCount(0);
      // Not among their own enrollments: a member's palette, listing its pages, doesn't find it.
      await page.keyboard.press(cmdK);
      await expect(
        palette(page).getByRole("option", { name: "Courses", exact: true }),
      ).toBeVisible();
      await paletteInput(page).fill(seed!.courseName);
      await page.waitForTimeout(1_500);
      await expect(palette(page).getByRole("option", { name: seed!.courseName })).toHaveCount(0);
      await page.keyboard.press("Escape");
    } finally {
      await restoreAdmin(page);
    }
  });

  test("SHELL-20 · a member sees no switch anywhere", async ({ browser }) => {
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await expect(student.getByRole("switch", { name: /admin mode/i })).toHaveCount(0);
      await open(student, "/courses", /^Courses\b/);
      await expect(student.getByRole("switch", { name: /admin mode/i })).toHaveCount(0);
    });
  });
});

test.describe("find your way around — the palette", () => {
  test("SHELL-21 · ⌘K, even in a text field, or Search opens the palette focused with its placeholder, placed for the width, with the key hints; a member's names what it searches", async ({
    page,
    browser,
  }) => {
    await open(page, "/students", /^Students\b/);
    await page.getByRole("textbox", { name: "Search" }).first().click();
    await page.keyboard.press(cmdK);
    await expect(paletteInput(page)).toBeFocused();
    await expect(paletteInput(page)).toHaveAttribute(
      "placeholder",
      "Search students, staff and courses…",
    );
    const view = page.viewportSize()!;
    const top = (await palette(page).boundingBox())!.y;
    expect(Math.abs(top - view.height / 3)).toBeLessThan(view.height / 6);
    await expect(palette(page).getByText("to navigate")).toBeVisible();
    await page.keyboard.press("Escape");
    await row(sidebar(page), "Search").click();
    await expect(paletteInput(page)).toBeFocused();
    await page.keyboard.press("Escape");
    // On a phone it opens near the top.
    await page.setViewportSize(PHONE);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press(cmdK);
    await expect(paletteInput(page)).toBeFocused();
    await page.waitForTimeout(300);
    expect((await palette(page).boundingBox())!.y).toBeLessThan(40);
    await page.keyboard.press("Escape");
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await student.keyboard.press(cmdK);
      await expect(paletteInput(student)).toHaveAttribute(
        "placeholder",
        "Search your courses and pages…",
      );
    });
  });

  test("SHELL-22 · an empty admin palette lists the five Create actions and the ten Go To pages", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    const dialog = palette(page);
    for (const name of [
      "Invite Student",
      "Invite Staff",
      "Import Students",
      "New Group",
      "New Email",
    ])
      await expect(dialog.getByRole("option", { name })).toBeVisible();
    for (const name of [
      "Home",
      "Students",
      "Staff",
      "Courses",
      "Groups",
      "Grades",
      "Credentials",
      "Reports",
      "Messages",
      "Setup",
    ])
      await expect(dialog.getByRole("option", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("SHELL-23 · typing narrows Create and Go To at once, then finds members and courses, says No results only when done, and shows a failed search's reason", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "run the setup project first, with the student account");
    await open(page, "/staff", /^Staff\b/);
    await page.keyboard.press(cmdK);
    const dialog = palette(page);
    await paletteInput(page).fill("grou");
    await expect(dialog.getByRole("option", { name: "Groups", exact: true })).toBeVisible();
    await expect(dialog.getByRole("option", { name: "New Group" })).toBeVisible();
    await expect(dialog.getByRole("option", { name: "Invite Student" })).toHaveCount(0);
    await paletteInput(page).fill(STUDENT);
    const member = dialog.getByRole("option", { name: new RegExp(STUDENT) }).first();
    await expect(member).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByText("Students", { exact: true })).toBeVisible();
    await paletteInput(page).fill(seed!.courseName);
    await expect(dialog.getByRole("option", { name: seed!.courseName }).first()).toBeVisible({
      timeout: 15_000,
    });
    await paletteInput(page).fill(`zz-no-such-${Date.now()}`);
    await expect(dialog.getByText("No results.")).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await page.route(/\/api\/core\/platform\/users\/.*query=/, (route) =>
      route.fulfill({ status: 500, json: { detail: "E2E search outage" } }),
    );
    await page.keyboard.press(cmdK);
    await paletteInput(page).fill("someone");
    await expect(dialog.getByRole("alert")).toContainText("E2E search outage", { timeout: 15_000 });
    await page.keyboard.press("Escape");
  });

  test("SHELL-24 · arrows and Enter, or a click, open the chosen item, close the palette and clear its text", async ({
    page,
  }) => {
    await open(page, "/staff", /^Staff\b/);
    await page.keyboard.press(cmdK);
    await paletteInput(page).fill("Report");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/reports$/, { timeout: 15_000 });
    await expect(palette(page)).toHaveCount(0);
    await page.keyboard.press(cmdK);
    await expect(paletteInput(page)).toHaveValue("");
    await palette(page).getByRole("option", { name: "Groups", exact: true }).click();
    await page.waitForURL(/\/groups$/, { timeout: 15_000 });
    await expect(palette(page)).toHaveCount(0);
  });

  test("SHELL-25 · typing a page's name or its start and pressing Enter opens that page, not a Create action", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    for (const [typed, to] of [
      ["staff", "/staff"],
      ["stu", "/students"],
    ] as const) {
      await page.keyboard.press(cmdK);
      await paletteInput(page).fill(typed);
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname === `${home(page)}${to}` && !url.search, {
        timeout: 15_000,
      });
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });

  test("SHELL-26 · Escape, a click outside or ⌘K closes the palette, focus goes back to what had it, and its text clears", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const search = row(sidebar(page), "Search");
    for (const close of [
      () => page.keyboard.press("Escape"),
      () => page.mouse.click(5, 5),
      () => page.keyboard.press(cmdK),
    ]) {
      await search.click();
      await expect(paletteInput(page)).toBeVisible();
      await close();
      await expect(paletteInput(page)).toHaveCount(0);
      await expect(search).toBeFocused();
    }
    // Every close clears the text, so the palette opens empty (D-86).
    for (const close of [() => page.keyboard.press("Escape"), () => page.keyboard.press(cmdK)]) {
      await page.keyboard.press(cmdK);
      await paletteInput(page).fill("Repo");
      await close();
      await expect(paletteInput(page)).toHaveCount(0);
      await page.keyboard.press(cmdK);
      await expect(paletteInput(page)).toHaveValue("");
      await page.keyboard.press("Escape");
    }
    // On a phone, Search closed the sheet that held it: focus goes to the menu button (D-83).
    await page.setViewportSize(PHONE);
    const menu = header(page).getByRole("button", { name: "Toggle Sidebar" });
    await menu.click();
    const sheet = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("link", { name: "Home" }) });
    await row(sheet, "Search").click();
    await expect(paletteInput(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(paletteInput(page)).toHaveCount(0);
    await expect(menu).toBeFocused();
  });

  test("SHELL-27 · a member's palette offers Home, Courses and Details and finds their own courses", async ({
    browser,
  }) => {
    test.skip(!seed, "run the setup project first");
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await student.keyboard.press(cmdK);
      const dialog = palette(student);
      for (const name of ["Home", "Courses", "Details"])
        await expect(dialog.getByRole("option", { name, exact: true })).toBeVisible();
      await expect(dialog.getByRole("option", { name: "New Group" })).toHaveCount(0);
      await expect(dialog.getByRole("option", { name: "Students", exact: true })).toHaveCount(0);
      await paletteInput(student).fill(seed!.courseName);
      await expect(dialog.getByRole("option", { name: seed!.courseName }).first()).toBeVisible({
        timeout: 15_000,
      });
    });
  });

  test(
    "SHELL-28 · on a phone the palette's list takes at most half the screen",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/groups", /^Groups\b/);
      await page.keyboard.press(cmdK);
      const list = palette(page).locator("[cmdk-list]");
      await expect(list).toBeVisible();
      expect((await list.boundingBox())!.height).toBeLessThanOrEqual(
        page.viewportSize()!.height / 2 + 1,
      );
      await page.keyboard.press("Escape");
    },
  );
});

test.describe("find your way around — the avatar menu and help", () => {
  test("SHELL-29 · an admin's avatar menu lists Profile, Account, the platform with several, Organizations, Help unless turned off, and Log Out", async ({
    page,
  }) => {
    const entry = adminEntry();
    const second: Membership = {
      key: "e2e-second-school",
      org: "e2e-second-school",
      platform_name: "E2E Second School",
      is_admin: false,
    };
    await memberships(page, [entry, second]);
    await open(page, "/groups", /^Groups\b/);
    let menu = await openProfileMenu(page);
    for (const item of ["Profile", "Account", "Organizations", "Help", "Log Out"])
      await expect(menu.getByRole("menuitem", { name: item, exact: true })).toBeVisible();
    await expect(menu.getByText(entry.platform_name || entry.key).first()).toBeVisible();
    await page.keyboard.press("Escape");
    // The platform turned help off (the SDK reads it from the stored membership).
    await memberships(page, [
      { ...entry, metadata: { ...entry.metadata, show_help: false } } as Membership,
      second,
    ]);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Groups\b/ })).toBeVisible({
      timeout: 60_000,
    });
    menu = await openProfileMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Profile", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Help", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
  });

  test("SHELL-30 · a member's avatar menu lists Profile, Organizations, Help and Log Out", async ({
    browser,
  }) => {
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const menu = await openProfileMenu(student);
      for (const item of ["Profile", "Organizations", "Help", "Log Out"])
        await expect(menu.getByRole("menuitem", { name: item, exact: true })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: "Account" })).toHaveCount(0);
      await student.keyboard.press("Escape");
    });
  });

  test("SHELL-31 · Profile opens on Basic with the person's identity and sections, and a saved Spanish leaves the SIS in English", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      const stored = JSON.parse(localStorage.getItem("user_metadata") ?? "{}");
      delete stored.social_links;
      localStorage.setItem("user_metadata", JSON.stringify(stored));
    });
    await open(page, "/groups", /^Groups\b/);
    const menu = await openProfileMenu(page);
    await menu.getByRole("menuitem", { name: "Profile", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: /profile/i });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    for (const tab of [/basic/i, /overview/i, /social/i, /education/i, /experience/i, /security/i])
      await expect(dialog.getByRole("tab", { name: tab }).first()).toBeVisible();
    for (const absent of [/gradebook/i, /memory/i])
      await expect(dialog.getByRole("tab", { name: absent })).toHaveCount(0);
    await expect(dialog.getByLabel(/email/i).first()).toHaveValue(/@/);
    await expectAccessible(page);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    try {
      await setLanguage(page, "es");
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: /^Groups\b/ })).toBeVisible({
        timeout: 60_000,
      });
      await expect(row(sidebar(page), "Students")).toBeVisible();
      await expect(header(page).getByRole("button", { name: "More options" })).toBeVisible();
    } finally {
      await setLanguage(page, "en");
    }
  });

  test("SHELL-32 · Account opens the account window on Organization, whose Onboarding tab copies the footer's per-agent links", async ({
    page,
  }) => {
    // One onboarding agent picked on the platform (data-model.md Member onboarding form).
    await editMetadata(page, (m) => {
      m.user_onboarding_form = {
        version: 1,
        enabled: true,
        sections: [],
        agents: [{ mentor_unique_id: "e2e-agent", name: "E2E Agent" }],
      };
    });
    await open(page, "/groups", /^Groups\b/);
    const expected = `${appHost}${home(page)}/onboarding/e2e-agent`;
    const linkIn = async (dialog: Locator) => {
      await dialog
        .getByRole("tab", { name: "Onboarding" })
        .or(dialog.getByRole("button", { name: "Onboarding", exact: true }))
        .first()
        .click();
      const link = dialog.locator("code").filter({ hasText: "/onboarding/" }).first();
      await expect(link).toBeVisible({ timeout: 30_000 });
      return (await link.textContent())?.trim();
    };
    // The footer's account window, then the avatar menu's.
    await row(sidebar(page), "Management").click();
    expect(await linkIn(page.getByRole("dialog").first())).toBe(expected);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const menu = await openProfileMenu(page);
    await menu.getByRole("menuitem", { name: "Account", exact: true }).click();
    const account = page.getByRole("dialog", { name: "User Profile" });
    // It opens on Organization, whose section heads the window.
    await expect(account.getByRole("heading", { level: 3, name: "Organization" })).toBeVisible({
      timeout: 15_000,
    });
    expect(await linkIn(account)).toBe(expected);
    await page.keyboard.press("Escape");
  });

  test("SHELL-33 · Organizations opens the sign-in chooser in its own window and this tab stays put", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const before = page.url();
    const menu = await openProfileMenu(page);
    const [chooser] = await Promise.all([
      page.context().waitForEvent("page", { timeout: 20_000 }),
      menu.getByRole("menuitem", { name: "Organizations", exact: true }).click(),
    ]);
    await chooser.waitForURL((url) => url.pathname === "/me", {
      waitUntil: "commit",
      timeout: 20_000,
    });
    const asked = new URL(chooser.url()).searchParams;
    expect(asked.get("action")).toBe("switch-tenant");
    expect(asked.get("tenant")).toBe(platformOf(page));
    await chooser.close();
    expect(page.url()).toBe(before);
  });

  test("SHELL-34 · Help opens the platform's support page in a new tab", async ({ page }) => {
    await open(page, "/groups", /^Groups\b/);
    const menu = await openProfileMenu(page);
    const popup = page.waitForEvent("popup");
    await menu.getByRole("menuitem", { name: "Help", exact: true }).click();
    const help = await popup;
    expect(help.url()).toMatch(/^https?:\/\//);
    await help.close();
  });

  test("SHELL-35 · a help tip shows its sentence on a click or hover, describes its button with it, closes on Escape, and is a 24 px target", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    const tip = page.getByRole("button", { name: /^About / }).first();
    await expect(tip).toBeVisible({ timeout: 30_000 });
    const box = (await tip.boundingBox())!;
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(24);
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(24);
    const description = await tip.evaluate((el) =>
      document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent?.trim(),
    );
    expect(description).toBeTruthy();
    const shown = page.getByText(description!, { exact: true }).filter({ visible: true });
    await tip.click();
    await expect(shown).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(shown).toHaveCount(0);
    await page.mouse.move(0, 0);
    await tip.hover();
    await expect(shown).toBeVisible();
  });

  test("SHELL-36 · help tips are named for their subject and a page's where-tip sits beside its heading", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    for (const name of ["About Members", "About Most Active Courses"])
      await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    expect(await page.getByRole("button", { name: "What is this?" }).count()).toBe(0);
    // The heading's name is the page's alone.
    await expect(page.getByRole("heading", { level: 1, name: "Home", exact: true })).toBeVisible();
    const where = page.getByRole("button", { name: "Where does this come from?" }).first();
    expect(await where.evaluate((el) => !!el.closest("h1"))).toBe(false);
  });

  test("SHELL-37 · every SIS page shows its where-tip in Admin mode and none in User mode", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const pages = [
      ["", "Home"],
      ["/students", "Students"],
      ["/staff", "Staff"],
      ["/courses", "Courses"],
      ["/groups", "Groups"],
      ["/grades", "Grades"],
      ["/credentials", "Credentials"],
      ["/reports", "Reports"],
      ["/messages", "Messages"],
      ["/setup", "Setup"],
    ] as const;
    for (const [to, heading] of pages) {
      await open(page, to, new RegExp(`^${heading}\\b`));
      await expect(
        page.getByRole("button", { name: "Where does this come from?" }).first(),
      ).toBeVisible();
    }
    try {
      await setAdminMode(page, false);
      for (const [to, heading] of pages.filter(([to]) => !["/messages", "/setup"].includes(to))) {
        await open(page, to, new RegExp(`^${heading}\\b`));
        await expect(page.getByRole("button", { name: "Where does this come from?" })).toHaveCount(
          0,
        );
      }
    } finally {
      await restoreAdmin(page);
    }
  });
});

test.describe("find your way around — leaving with unsaved changes", () => {
  test("SHELL-38 · leaving or reloading with unsaved changes asks first: Stay keeps them, Leave drops them, and a tab switch keeps them without asking", async ({
    page,
  }) => {
    test.skip(!STUDENT, "needs the student account");
    const record = `/students/${encodeURIComponent(STUDENT!)}?tab=record`;
    await open(page, record);
    const homeroom = page.locator("#custom-homeroom");
    const stored = await homeroom.inputValue();
    const typed = `${stored} E2E unsaved`;
    await homeroom.fill(typed);
    const leave = page.getByRole("alertdialog", { name: "Leave without saving?" });
    // A sidebar row asks first; Stay keeps the changes (D-85).
    await row(sidebar(page), "Students").click();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "Stay" }).click();
    await expect(leave).toHaveCount(0);
    await expect(page).toHaveURL(/\/students\/[^/?]+\?tab=record$/);
    await expect(homeroom).toHaveValue(typed);
    // A tab switch keeps them and asks nothing (D-38).
    await page.getByRole("tab", { name: "Overview" }).click();
    await page.getByRole("tab", { name: "Record" }).click();
    await expect(leave).toHaveCount(0);
    await expect(page.locator("#custom-homeroom")).toHaveValue(typed);
    // The switch asks too; Stay keeps Admin mode, and the changes with it.
    const adminMode = page.getByRole("switch", { name: "Admin Mode" });
    await adminMode.click();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "Stay" }).click();
    await expect(adminMode).toBeChecked();
    await expect(page.locator("#custom-homeroom")).toHaveValue(typed);
    // The bell's View All asks too; Stay keeps the page and the changes.
    await page.getByRole("button", { name: /^\d+ Notifications$/ }).click();
    await page.getByRole("button", { name: /view all/i }).click();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "Stay" }).click();
    await expect(page.locator("#custom-homeroom")).toHaveValue(typed);
    await page.keyboard.press("Escape");
    // Back asks too, as often as it is pressed; Stay keeps the page and the changes.
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => window.history.back());
      await expect(leave).toBeVisible();
      await leave.getByRole("button", { name: "Stay" }).click();
      await expect(page).toHaveURL(/\/students\/[^/?]+\?tab=record$/);
      await expect(page.locator("#custom-homeroom")).toHaveValue(typed);
    }
    // A reload gets the browser's own prompt; dismissing it keeps the page.
    const prompted = new Promise<string>((resolve) =>
      page.once("dialog", (dialog) => {
        resolve(dialog.type());
        void dialog.dismiss();
      }),
    );
    void page.evaluate(() => window.location.reload()).catch(() => undefined);
    expect(await prompted).toBe("beforeunload");
    await expect(page.locator("#custom-homeroom")).toHaveValue(typed);
    // Leave drops them: the list opens, and nothing was saved.
    await row(sidebar(page), "Students").click();
    await leave.getByRole("button", { name: "Leave" }).click();
    await page.waitForURL((url) => url.pathname.endsWith("/students"), { timeout: 15_000 });
    await open(page, record);
    await expect(page.locator("#custom-homeroom")).toHaveValue(stored);
  });
});
