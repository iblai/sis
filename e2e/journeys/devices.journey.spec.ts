import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";
import {
  ADMIN,
  STUDENT,
  appHost,
  expectAccessible,
  expectNoSidewaysScroll,
  holdBack,
  open,
  platformOf,
  ready,
  SCHOOL_DATA,
  seeded,
  setAdminMode,
  setLanguage,
  skipUnless,
} from "../helpers";

/**
 * User Story 8 — use the SIS on a phone and with assistive technology, as the test admin unless
 * a test says otherwise. Routes are written out from contracts/routes.md.
 */
const seed = seeded();
const stamp = Date.now().toString(36);
const AUTH_DIR = path.resolve(__dirname, "../../playwright/.auth");
const SHEET = '[data-sidebar="sidebar"][data-mobile="true"]';
/** The inbox's two panes start off the content line until the paired SDK release (T129). */
const INBOX_GAP = "T129: the inbox starts off the content line";
/** Sentences the SIS doesn't write, each with the annotation that says so while it is on the page. */
const FOREIGN: [string, { type: string; description: string }][] = [
  [
    "View and manage your notifications. Browse through your inbox, mark notifications as read, and send new notifications if you're an administrator.",
    { type: "sdk-gap", description: "T190: the inbox's description" },
  ],
  [
    "Notifies platform admins when a tenant's LLM spend approaches its configured cap.",
    {
      type: "platform-gap",
      description: "the DM's spend-cap alert description",
    },
  ],
];

/** Every page an admin opens, with its heading; a record, a course and a group from the seed. */
function adminRoutes(): [string, RegExp][] {
  const routes: [string, RegExp][] = [
    ["", /^Home\b/],
    ["/students", /^Students\b/],
    ["/staff", /^Staff\b/],
    ["/courses", /^Courses\b/],
    ["/grades", /^Grades\b/],
    ["/groups", /^Groups\b/],
    ["/messages", /^Messages\b/],
    ["/notifications", /^Notifications\b/],
    ["/credentials", /^Credentials\b/],
    ["/reports", /^Reports\b/],
  ];
  for (const tab of ["school", "terms", "levels", "periods", "rooms", "subjects", "fields"])
    routes.push([`/setup?tab=${tab}`, /^Setup\b/]);
  if (STUDENT)
    for (const tab of ["overview", "record", "enrollment", "grades", "credentials", "guardians"])
      routes.push([`/students/${encodeURIComponent(STUDENT)}?tab=${tab}`, /./]);
  if (ADMIN) routes.push([`/staff/${encodeURIComponent(ADMIN)}`, /./]);
  if (seed) {
    for (const tab of ["roster", "gradebook", "settings"])
      routes.push([`/courses/${encodeURIComponent(seed.courseId)}?tab=${tab}`, /./]);
    routes.push([`/groups/${seed.cohortGroupId}`, /./]);
  }
  return routes;
}

/** The dialogs an address opens without a write, and the page each sits on. */
const ADDRESS_DIALOGS: [string, RegExp][] = [
  ["/students?invite=1", /invite/i],
  ["/students?import=1", /import/i],
  ["/staff?invite=1", /invite/i],
  ["/groups?new=1", /new group/i],
];

const sdkGapOf = (route: string) => (route === "/notifications" ? INBOX_GAP : undefined);
/** The SDK's invitations table scrolls sideways at phone width in a frame nothing in it can focus (T191). */
const INVITES_GAP = {
  sdkGap: "T191: the invitations table's frame takes no focus",
  axeExclude: '[role="dialog"] .rounded-lg.overflow-x-auto.dark\\:bg-gray-800',
};

/** The ⌘K palette, open, and its accessibility checked. */
async function checkPalette(page: Page) {
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog").filter({ has: page.getByPlaceholder(/^Search/) });
  await expect(palette).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
}

/** A page outside the app shell — an error page, a platform the person doesn't hold. */
async function openBare(page: Page, url: string, shows: Locator) {
  await page.goto(url);
  await expect(shows).toBeVisible({ timeout: 60_000 });
  await expectAccessible(page);
  if ((page.viewportSize()?.width ?? 1280) < 768) await expectNoSidewaysScroll(page);
}

/** The sidebar sheet, open once its animation settles (a toggle right after a row navigated can be swallowed). */
async function openSheet(page: Page) {
  const toggle = page.getByRole("button", {
    name: "Toggle Sidebar",
    exact: true,
  });
  const settled = (sel: string) => {
    const el = document.querySelector(sel);
    return !!el && el.getAttribute("data-state") === "open" && el.getAnimations().length === 0;
  };
  await toggle.click();
  const opened = await page.waitForFunction(settled, SHEET, { timeout: 3_000 }).then(
    () => true,
    () => false,
  );
  if (opened) return;
  await toggle.click();
  await page.waitForFunction(settled, SHEET, { timeout: 10_000 });
}

/** What the SIS itself says on the page breaks none of LANG-08's wording rules. */
async function expectSisWording(page: Page, where: string) {
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const sentences = FOREIGN.map(([sentence]) => sentence);
  const banned = await page.evaluate((foreign) => {
    const text = foreign.reduce((t, s) => t.split(s).join(""), document.body.innerText);
    return text.match(/\b(tenants?|pupils?|sections?|class periods?|skills ai)\b/gi) ?? [];
  }, sentences);
  expect(banned, `${where}: a banned word`).toEqual([]);
  const ascii = await page
    .locator("main")
    .first()
    .evaluate((el, foreign) => {
      const text = (el as HTMLElement).innerText;
      const found = foreign.reduce((t, s) => t.split(s).join(""), text).match(/\w'\w/g) ?? [];
      return { found, shown: foreign.filter((s) => text.includes(s)) };
    }, sentences);
  for (const [sentence, note] of FOREIGN)
    if (ascii.shown.includes(sentence)) test.info().annotations.push(note);
  expect(ascii.found, `${where}: an ASCII apostrophe`).toEqual([]);
  // Labels the SIS writes: tabs and card headings, each word capitalised but for short joining words;
  // an empty state's sentence ("No guardians yet.") is not a label.
  const labels = await page
    .locator("main [role='tab'], main h2")
    .evaluateAll((els) =>
      els.map((e) => (e as HTMLElement).innerText.trim()).filter((t) => t && !/[.!?]$/.test(t)),
    );
  const small = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "by", "at"]);
  const notTitle = labels.filter((label) =>
    label
      .split(/\s+/)
      .slice(1)
      .some((w) => /^[a-z]/.test(w) && !small.has(w)),
  );
  expect(notTitle, `${where}: a label not in Title Case`).toEqual([]);
}

/** The middle of the visible part of `box` below the top bar, and where the loading indicator in it sits. */
async function indicatorOffset(page: Page, box: string) {
  return page.evaluate((sel) => {
    const gate = document.querySelector(sel);
    const spinner = gate?.querySelector('output[aria-label="Loading…"] svg, output svg');
    if (!gate || !spinner) return null;
    const r = gate.getBoundingClientRect();
    const s = spinner.getBoundingClientRect();
    const bar = document.querySelector("[data-top-bar]")?.getBoundingClientRect().bottom ?? 0;
    const top = Math.max(r.top, bar, 0);
    const bottom = Math.min(r.bottom, window.innerHeight);
    const left = Math.max(r.left, 0);
    const right = Math.min(r.right, window.innerWidth);
    const centre =
      bottom > top && right > left
        ? { x: (left + right) / 2, y: (top + bottom) / 2 }
        : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return {
      dx: Math.abs(s.left + s.width / 2 - centre.x),
      dy: Math.abs(s.top + s.height / 2 - centre.y),
      belowBar: s.top >= bar - 0.5,
      inView: s.bottom <= window.innerHeight + 0.5,
    };
  }, box);
}

/** Presses Tab until `target` holds focus, failing when it never does. */
async function tabTo(page: Page, target: Locator, max = 80) {
  await expect(target, "on the page").toBeAttached({ timeout: 30_000 });
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target, "reached by Tab alone").toBeFocused();
}

const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el ? (el.getAttribute("aria-label") ?? el.innerText ?? "").trim() : "";
  });

/** A browser context in `locale` with the shared language cookie, signed in as `state`. */
async function contextIn(browser: Browser, locale: string, cookie: string, state: string) {
  const context = await browser.newContext({
    locale,
    storageState: path.join(AUTH_DIR, state),
  });
  await context.addCookies([{ name: "openedx-language-preference", value: cookie, url: appHost }]);
  return context;
}

test.describe("use the SIS on a phone and with assistive technology", () => {
  test("X-01 · at 412 and 320 px no page and no dialog an address opens scrolls sideways; wide tables scroll inside their own frame @phone", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    for (const width of [412, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const [route, heading] of adminRoutes())
        await open(page, route, heading, { sdkGap: sdkGapOf(route) });
      for (const [route, dialog] of ADDRESS_DIALOGS)
        await open(page, route, { dialog }, route.endsWith("?invite=1") ? INVITES_GAP : {});
      await open(page, "/groups", /^Groups\b/);
      await checkPalette(page);
      await openBare(
        page,
        `${appHost}/error/404`,
        page.getByRole("heading", { name: "Not found", exact: true }),
      );
      await openBare(
        page,
        `${appHost}/platform/e2e-nowhere-${stamp}`,
        page.getByTestId("organization-preview"),
      );
      // A wide table keeps to its frame: the document doesn't widen.
      await open(page, "/students", /^Students\b/);
      const table = page.getByRole("table").first();
      await expect(table).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
  });

  test("X-02 · on a phone the sidebar is a sheet holding the User/Admin switch, and no language select shows anywhere @phone", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const header = page.locator("header");
    await expect(header.getByRole("switch", { name: "Admin Mode" })).toBeHidden();
    await expect(page.locator(SHEET)).toHaveCount(0);
    await openSheet(page);
    const sheet = page.locator(SHEET);
    await expect(sheet.getByRole("switch", { name: "Admin Mode" })).toBeVisible();
    for (const where of [header, sheet])
      await expect(where.getByRole("combobox", { name: /language/i })).toHaveCount(0);
    await expect(page.locator("select")).toHaveCount(0);
  });

  test("X-03 · the loading indicator sits in the middle of the visible part of what loads, below the top bar, at 320 px, 412 px and a desktop; a home place below the fold centres its own", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const PAGE_GATE = '[data-page-gate="loading"]:not([data-inline])';
    for (const [width, height] of [
      [320, 640],
      [412, 800],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      const release = await holdBack(page, /\/api\/core\/platform\/users\//);
      await page.goto(`${appHost}/students`);
      await page.waitForURL(/\/platform\/[^/]+\/students/, { timeout: 30_000 });
      await expect(page.locator(PAGE_GATE)).toBeVisible({ timeout: 60_000 });
      const at = await indicatorOffset(page, PAGE_GATE);
      expect(at, `${width} px: a loading indicator in the page gate`).not.toBeNull();
      expect(at!.dx, `${width} px: across`).toBeLessThanOrEqual(1);
      expect(at!.dy, `${width} px: down`).toBeLessThanOrEqual(1);
      expect(at!.belowBar && at!.inView, `${width} px: on screen, below the top bar`).toBe(true);
      release();
      await ready(page, /^Students\b/);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
    // Home on a phone with every analytics read held: a place wholly below the fold centres its own.
    await page.setViewportSize({ width: 320, height: 640 });
    await page.route(/\/api\/(overview|audience|engagement)\/orgs\/[^/]+\//, () => {});
    await page.goto(appHost);
    // Not `ready`: it waits out the held reads, which give up after 30 seconds (ERR-08).
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator('output[aria-label="Loading…"]').first()).toBeVisible();
    const below = await page.evaluate(() =>
      Array.from(document.querySelectorAll('output[aria-label="Loading…"]'))
        .filter((o) => o.getBoundingClientRect().top >= window.innerHeight)
        .map((o) => {
          const r = o.getBoundingClientRect();
          const s = o.querySelector("svg")!.getBoundingClientRect();
          return {
            dx: Math.abs(s.left + s.width / 2 - (r.left + r.width / 2)),
            dy: Math.abs(s.top + s.height / 2 - (r.top + r.height / 2)),
          };
        }),
    );
    skipUnless(below.length, "an analytics place below the fold at 320 px");
    for (const b of below) expect(Math.max(b.dx, b.dy)).toBeLessThanOrEqual(1);
  });

  test("LANG-08 · whatever language the browser, the shared cookie or the profile names, every page is in English with the SIS's own wording rules", async ({
    browser,
  }) => {
    test.setTimeout(1_500_000);
    for (const [locale, cookie] of [
      ["es-ES", "es"],
      ["fr-FR", "fr"],
      ["zh-CN", "zh-cn"],
    ]) {
      const context = await contextIn(browser, locale, cookie, "user-setup-chromium.json");
      const page = await context.newPage();
      try {
        for (const [route, heading] of adminRoutes()) {
          await open(page, route, heading, { sdkGap: sdkGapOf(route) });
          await expectSisWording(page, `${locale} ${route || "/"}`);
        }
      } finally {
        await context.close();
      }
    }
    skipUnless(STUDENT && seed, "the student account and the seed");
    // The student's profile, in each language its Language list offers; English put back after.
    const context = await contextIn(browser, "en-US", "en", "member-chromium.json");
    const page = await context.newPage();
    const studentRoutes: [string, RegExp][] = [
      ["", /^Home\b/],
      ["/courses", /^Courses\b/],
      [`/courses/${encodeURIComponent(seed!.courseId)}`, /./],
      [`/students/${encodeURIComponent(STUDENT)}`, /./],
      ["/notifications", /^Notifications\b/],
    ];
    try {
      for (const code of ["es", "fr"] as const) {
        await open(page, "", /^Home\b/);
        await setLanguage(page, code);
        for (const [route, heading] of studentRoutes) {
          await open(page, route, heading, { sdkGap: sdkGapOf(route) });
          await expectSisWording(page, `profile ${code} ${route || "/"}`);
        }
      }
    } finally {
      await open(page, "", /./).catch(() => {});
      await setLanguage(page, "en").catch(() => {});
      await context.close();
    }
  });

  test("A11Y-01 · every page, every tab, every dialog an address opens and the palette pass the WCAG 2.1 AA check, muted text included", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    // `open()` runs the check on every page it opens, nothing excluded.
    for (const [route, heading] of adminRoutes())
      await open(page, route, heading, { sdkGap: sdkGapOf(route) });
    for (const [route, dialog] of ADDRESS_DIALOGS) await open(page, route, { dialog });
    await open(page, "/groups", /^Groups\b/);
    await checkPalette(page);
    await openBare(
      page,
      `${appHost}/platform/e2e-nowhere-${stamp}`,
      page.getByTestId("organization-preview"),
    );
    await openBare(
      page,
      `${appHost}/error/404`,
      page.getByRole("heading", { name: "Not found", exact: true }),
    );
  });

  test("A11Y-02 · every control has a name, help tips are named for what they explain, and inputs in repeated rows are named by row", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    const tips = page.getByRole("button", { name: /^About / });
    await expect(tips.first()).toBeVisible();
    for (const tip of await tips.all())
      expect(await tip.getAttribute("aria-label")).not.toMatch(/^About\s*$/);
    // A Setup list: each row's inputs carry the row's number, so no two are named alike.
    await open(page, "/setup?tab=rooms", /^Setup\b/);
    const rooms = page.getByRole("tabpanel", { name: "Rooms" });
    await rooms.getByRole("button", { name: "Add Row" }).click();
    await rooms.getByRole("button", { name: "Add Row" }).click();
    const names = await rooms
      .getByRole("textbox")
      .evaluateAll((els) =>
        els.map(
          (e) =>
            e.getAttribute("aria-label") ?? (e as HTMLInputElement).labels?.[0]?.innerText ?? "",
        ),
      );
    expect(names.every(Boolean), "every row input named").toBe(true);
    expect(new Set(names).size, "row inputs named apart").toBe(names.length);
    // The course's Grading Policy names every input it draws, row by row.
    skipUnless(seed, "the seed (e2e/auth.setup.ts)");
    await open(page, `/courses/${encodeURIComponent(seed!.courseId)}?tab=settings`);
    const grading = page.locator("section").filter({
      has: page.getByRole("heading", { name: /^Grading Policy\b/ }),
    });
    await expect(
      grading.getByRole("textbox").or(grading.getByRole("spinbutton")).first(),
    ).toBeVisible({
      timeout: 30_000,
    });
    const policy = await grading
      .locator("input")
      .evaluateAll((els) =>
        els.map(
          (e) =>
            e.getAttribute("aria-label") ?? (e as HTMLInputElement).labels?.[0]?.innerText ?? "",
        ),
      );
    expect(policy.every(Boolean), "every policy input named").toBe(true);
    expect(new Set(policy).size, "policy inputs named apart").toBe(policy.length);
  });

  test("A11Y-03 · a dialog hides the page and gives focus back; an action that left the page sends it to the heading; a removed row's control hands it to the next row's", async ({
    page,
    playwright,
  }) => {
    test.setTimeout(240_000);
    // A dialog: the page behind is out of the accessibility tree; Escape returns focus to the opener.
    const first = page.waitForRequest((r) => /\/dm\/api\//.test(r.url()));
    await open(page, "/groups", /^Groups\b/);
    const callUrl = (await first).url();
    const dm = callUrl.slice(0, callUrl.indexOf("/dm/") + 3);
    const key = platformOf(page);
    const opener = page.getByRole("button", { name: "New Group" });
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: /new group/i });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: /^Groups\b/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // A row's own Remove, no dialog: the next row's Remove, else the previous row's.
    await open(page, "/setup?tab=rooms", /^Setup\b/);
    const rooms = page.getByRole("tabpanel", { name: "Rooms" });
    const removes = rooms.getByRole("button", { name: /^Remove / });
    const before = await removes.count();
    const mine = ["A", "B", "C"].map((x) => `E2E Focus ${x} ${stamp}`);
    for (const name of mine) {
      await rooms.getByRole("button", { name: "Add Row" }).click();
      await rooms.getByLabel(`Room ${await removes.count()}`, { exact: true }).fill(name);
    }
    await rooms.getByRole("button", { name: `Remove ${mine[1]}`, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(
      rooms.getByRole("button", { name: `Remove ${mine[2]}`, exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      rooms.getByRole("button", { name: `Remove ${mine[0]}`, exact: true }),
    ).toBeFocused();
    expect(await removes.count()).toBe(before + 1);

    // A dialog whose action left the page: focus lands on the new page's heading once it shows.
    const tokenOf = (file: string) => {
      const state = JSON.parse(fs.readFileSync(path.join(AUTH_DIR, file), "utf8"));
      return (
        state.origins.find((o: { origin: string }) => o.origin === new URL(appHost).origin)
          ?.localStorage ?? []
      ).find((i: { name: string }) => i.name === "dm_token")?.value as string;
    };
    const admin = await playwright.request.newContext({
      extraHTTPHeaders: {
        Authorization: `Token ${tokenOf("user-setup-chromium.json")}`,
      },
    });
    const made = await admin.post(`${dm}/api/core/user-groups/`, {
      data: {
        platform_key: key,
        name: `E2E A11Y-03 ${stamp}`,
        description: "",
      },
    });
    expect(made.ok(), `${made.status()} the group to delete`).toBe(true);
    const group = (await made.json()) as { id: number };
    try {
      // The rows added above are unsaved: the browser asks before leaving, and Leave goes on.
      page.once("dialog", (d) => void d.accept());
      await open(page, `/groups/${group.id}`, `E2E A11Y-03 ${stamp}`);
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      const confirm = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      await confirm.getByRole("button", { name: "Delete", exact: true }).click();
      await page.waitForURL(/\/groups$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: /^Groups\b/ })).toBeFocused({
        timeout: 30_000,
      });
    } finally {
      await admin.delete(`${dm}/api/core/user-groups/${group.id}/`).catch(() => {});
      await admin.dispose();
    }
  });

  test("A11Y-04 · by keyboard alone a person finds a student and walks their record, moves through a course's tabs and the palette, and opens and closes a dialog", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    skipUnless(STUDENT && seed, "the student account and the seed");
    await open(page, "", /^Home\b/);
    // The sidebar's Students row, by Tab and Enter.
    await tabTo(page, page.getByRole("link", { name: "Students", exact: true }).first());
    await page.keyboard.press("Enter");
    await ready(page, /^Students\b/);
    // The directory's search, then the student's row link.
    const search = page
      .getByRole("searchbox")
      .or(page.getByPlaceholder(/search/i))
      .first();
    await tabTo(page, search);
    await page.keyboard.type(STUDENT);
    const row = page.locator(`main a[href*="/students/${encodeURIComponent(STUDENT)}"]`).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await tabTo(page, row);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/students/${STUDENT}`), {
      timeout: 30_000,
    });
    await ready(page);
    // The record's tabs by arrow keys.
    const tabs = page.getByRole("tab");
    await tabTo(page, tabs.first());
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    // The palette opens a course; its tabs by arrow keys.
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type(seed!.courseName);
    const option = page.getByRole("option", { name: new RegExp(seed!.courseName) }).first();
    await expect(option).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/courses\//, { timeout: 30_000 });
    await ready(page);
    const courseTabs = page.getByRole("tab");
    await tabTo(page, courseTabs.first());
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(courseTabs.nth(1)).toHaveAttribute("aria-selected", "true");
    // A dialog: Invite opened by keyboard, closed by Escape, focus back on its opener.
    await open(page, "/students", /^Students\b/);
    await setAdminMode(page, true);
    const invite = page.getByRole("button", { name: /^Invite/ }).first();
    await tabTo(page, invite);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(await focusedName(page)).toMatch(/^Invite/);
  });

  test("A11Y-05 · each page's browser tab reads '{page} · ibl.ai/sis' from its heading, a record's name, a not-found heading and an error page included", async ({
    page,
  }) => {
    for (const [route, heading] of [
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
      ["/notifications", "Notifications"],
    ] as const) {
      await open(page, route, new RegExp(`^${heading}\\b`), {
        sdkGap: sdkGapOf(route),
      });
      await expect(page).toHaveTitle(`${heading} · ibl.ai/sis`);
    }
    if (STUDENT) {
      await open(page, `/students/${encodeURIComponent(STUDENT)}`);
      const name = (await page.getByRole("heading", { level: 1 }).first().textContent())!.trim();
      await expect(page).toHaveTitle(`${name} · ibl.ai/sis`);
    }
    if (seed) {
      // While the course's name loads, the tab reads its section.
      const release = await holdBack(page, SCHOOL_DATA);
      await page.goto(`${appHost}/courses/${encodeURIComponent(seed.courseId)}`);
      await expect(page).toHaveTitle("Courses · ibl.ai/sis", {
        timeout: 30_000,
      });
      release();
      await ready(page);
      const name = (await page.getByRole("heading", { level: 1 }).first().textContent())!.trim();
      await expect(page).toHaveTitle(`${name} · ibl.ai/sis`);
    }
    // The SIS's own moves keep the title: a dialog's address flag added and dropped, and an
    // admin's own record opening their staff page.
    await open(page, "/groups", /^Groups\b/);
    await page.getByRole("button", { name: "New Group", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "New Group" })).toBeVisible();
    await expect(page).toHaveURL(/[?&]new=1/);
    await page.waitForTimeout(1_000);
    expect(await page.title(), "the address flag added").toBe("Groups · ibl.ai/sis");
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/[?&]new=1/);
    await page.waitForTimeout(1_000);
    expect(await page.title(), "the address flag dropped").toBe("Groups · ibl.ai/sis");
    if (ADMIN) {
      await page.goto(`${appHost}/students/${encodeURIComponent(ADMIN)}`);
      await page.waitForURL((u) => u.pathname.endsWith(`/staff/${encodeURIComponent(ADMIN)}`), {
        timeout: 60_000,
      });
      await ready(page);
      await page.waitForTimeout(1_000);
      const name = (await page.getByRole("heading", { level: 1 }).first().textContent())!.trim();
      expect(await page.title(), "Details opening a staff page").toBe(`${name} · ibl.ai/sis`);
    }
    await open(page, `/students/zz-nobody-${stamp}`, /Student Not Found/);
    await expect(page).toHaveTitle("Student Not Found · ibl.ai/sis");
    await page.goto(`${appHost}/platform/e2e-nowhere-${stamp}`);
    await expect(page.getByTestId("organization-preview")).toBeVisible({
      timeout: 60_000,
    });
    await expect(page).toHaveTitle(`e2e-nowhere-${stamp} · ibl.ai/sis`);
    await page.goto(`${appHost}/error/404`);
    await expect(page).toHaveTitle("Error 404 · ibl.ai/sis", {
      timeout: 30_000,
    });
  });

  test("A11Y-06 · the SIS's own avatars cut initials in whole characters, an emoji or a combined letter included", async ({
    page,
  }) => {
    // Names the throwaway platform doesn't hold, simulated in the directory (FR-053).
    const people = [
      { name: "🎓 Club", username: "e2e-emoji", initials: "🎓C" },
      { name: "Ñandú Rivera", username: "e2e-accent", initials: "ÑR" },
    ];
    await page.route(/\/api\/core\/platform\/users\//, (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== "GET" || url.searchParams.get("query"))
        return route.fallback();
      return route.fulfill({
        json: {
          count: people.length,
          next_page: null,
          previous_page: null,
          results: people.map((p, i) => ({
            user_id: 990_000 + i,
            username: p.username,
            email: `${p.username}@example.com`,
            name: p.name,
            is_admin: false,
            is_staff: false,
            added_on: null,
          })),
        },
      });
    });
    await open(page, "/students", /^Students\b/);
    for (const p of people) {
      const row = page.getByRole("row").filter({ hasText: p.name });
      await expect(row).toContainText(p.initials);
      expect(await row.textContent()).not.toContain("�");
    }
  });
});

/** User Story 16 — install the SIS from the browser. */
test.describe("install the SIS from the browser", () => {
  test("NAT-16 · the installable web app is named SIS, starts at / and opens standalone, and / lands on the person's platform", async ({
    page,
  }) => {
    await page.goto(appHost);
    // The admin holds platforms of their own, so / never lands on the community one (AUTH-12).
    await page.waitForURL((u) => /^\/platform\/[^/]+\/?$/.test(u.pathname), { timeout: 60_000 });
    expect(platformOf(page)).not.toBe("main");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const res = await page.request.get(new URL(href!, appHost).href);
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest).toMatchObject({ short_name: "SIS", start_url: "/", display: "standalone" });
    for (const icon of manifest.icons as { src: string }[])
      expect((await page.request.get(new URL(icon.src, appHost).href)).ok(), icon.src).toBe(true);
  });
});
