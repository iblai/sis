import fs from "fs";
import path from "path";
import { test, expect, devices, type Browser, type Page, type Request } from "@playwright/test";
import {
  COMMUNITY,
  appHost,
  expectNoSidewaysScroll,
  memberships,
  open,
  pickCourse,
  setAdminMode,
  toast,
} from "../helpers";

/**
 * User Story 15 — try the SIS, start a school, visit another: HOUSE-01 to HOUSE-12 and ONB-01 to
 * ONB-10. The sample school runs as the real community-only account (research R5) and writes
 * nothing; a return from the $0 checkout, the platform a visitor doesn't hold, the admin's
 * onboarding record and the member form are simulated (R4), every write among them answered here.
 */
const AUTH_DIR = path.resolve(__dirname, "../../playwright/.auth");
const COMMUNITY_STATE = path.join(AUTH_DIR, "community-chromium.json");
const MEMBER_STATE = path.join(AUTH_DIR, "member-chromium.json");
const VISITOR_EMAIL = (process.env.PLAYWRIGHT_COMMUNITY_USERNAME || "").toLowerCase();
const MAIN = COMMUNITY.key;
const stamp = Date.now().toString(36);
// Answers a navigation the test only inspects; a 204 never commits, and a click waits for it.
const stub = { contentType: "text/html", body: "<title>stub</title>" };
const NO_MEMBER =
  "no student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const home = (org: string) => new RegExp(`/platform/${esc(org)}/?(\\?|#|$)`);
const onboarding = (org: string) => new RegExp(`/platform/${esc(org)}/onboarding(/|\\?|#|$)`);
const ORG_METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/;
const USER_RECORD = /\/api\/core\/users\/platform-metadata\//;

/** The plan list every entry opens (D-21), found by its name while its plans still load. */
const planChoice = (page: Page) =>
  page.getByRole("dialog", { name: "Choose Your Plan", exact: true });

/** A list's rows, its header left out. */
const rows = (page: Page) => page.getByRole("main").locator("tbody tr");

/** The SIS's own writes; on the sample school none may leave (HOUSE-03). */
const SIS_WRITE =
  /\/(api\/core\/(user-groups|platforms\/[^/]+\/[^/]+\/demographics|platform\/users)|api\/catalog\/invitations|api\/credentials|api\/reports|api\/notification|courses\/.+\/instructor\/api)/;
function watchWrites(page: Page): Request[] {
  const sent: Request[] = [];
  page.on("request", (req) => {
    if (
      req.method() !== "GET" &&
      SIS_WRITE.test(req.url()) &&
      !/get_students_features|list_course_role_members/.test(req.url())
    )
      sent.push(req);
  });
  return sent;
}

/** The platform the session lands on: the segment after /platform/. */
async function landedOrg(page: Page): Promise<string> {
  await page.goto(`${appHost}/`);
  await page.waitForURL(/\/platform\/[^/?#]+/, { timeout: 60_000 });
  return decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
}

/** The SDK reads a platform's metadata from the membership list: serve `edit` there too. */
async function editListedMetadata(
  page: Page,
  edit: (metadata: Record<string, unknown>) => Record<string, unknown>,
) {
  await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
    const res = await route.fetch();
    const all = (await res.json()) as { key: string; metadata?: Record<string, unknown> }[];
    await route.fulfill({
      response: res,
      json: all.map((p) => (p.key === MAIN ? p : { ...p, metadata: edit(p.metadata ?? {}) })),
    });
  });
}

/**
 * The platform's metadata with `extra` on every read, from the platform and from the membership
 * list; a write is kept here and never reaches the platform. Returns the writes.
 */
async function platformMetadata(page: Page, extra: () => Record<string, unknown>) {
  const writes: Record<string, unknown>[] = [];
  let written: Record<string, unknown> = {};
  await page.route(ORG_METADATA, async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: Record<string, unknown> };
      return route.fulfill({
        response: res,
        json: { ...body, metadata: { ...body.metadata, ...written, ...extra() } },
      });
    }
    const sent = req.postDataJSON() as { metadata?: Record<string, unknown> } | null;
    written = sent?.metadata ?? {};
    writes.push(written);
    return route.fulfill({ json: { metadata: written } });
  });
  await editListedMetadata(page, (metadata) => ({ ...metadata, ...written, ...extra() }));
  return writes;
}

/** The admin's onboarding record, `completed` on read; every write is kept here. */
async function adminRecord(page: Page, completed: boolean) {
  const records: Record<string, unknown>[] = [];
  await page.route(USER_RECORD, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        json: {
          username: "",
          platform_key: "",
          metadata: completed ? { onboarding: { completed } } : {},
        },
      });
    }
    const sent = route.request().postDataJSON() as { metadata?: Record<string, unknown> };
    records.push(sent.metadata ?? {});
    return route.fulfill({
      json: { username: "", platform_key: "", metadata: sent.metadata ?? {} },
    });
  });
  return records;
}

/** Renames of the platform, answered here. */
async function renames(page: Page) {
  const sent: unknown[] = [];
  await page.route(/\/api\/core\/platform\/$/, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  return sent;
}

/** A page in a context of its own with `state`, sized like `like`; closed afterwards. */
async function asAccount(
  browser: Browser,
  state: string,
  use: (page: Page) => Promise<void>,
  like?: Page,
) {
  const phone = (like?.viewportSize()?.width ?? 1280) < 768;
  const context = await browser.newContext({
    ...(phone ? devices["Pixel 7"] : devices["Desktop Chrome"]),
    storageState: state,
  });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

const memberForm = (agents: Record<string, unknown>[] = [], fields = true) => ({
  version: 1,
  enabled: true,
  title: "Welcome",
  sections: fields
    ? [
        {
          key: "about",
          title: "About you",
          fields: [{ key: "role", type: "text", label: "Your role", required: true }],
        },
      ]
    : [],
  agents,
});

test.afterEach(async ({ page }) => {
  // A platform answer still in flight when a test ends must not fail the next one.
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("try the SIS on the sample school", () => {
  test.use({ storageState: COMMUNITY_STATE });
  test.beforeAll(() => {
    expect(
      fs.existsSync(COMMUNITY_STATE),
      "the community-only account's sign-in (e2e/auth.setup.ts, research R5)",
    ).toBe(true);
  });

  test("HOUSE-01 · a community-only person lands on the sample school in the full shell as its admin, under the notice whose Create Your Platform opens the upgrade", async ({
    page,
  }) => {
    await page.goto(`${appHost}/`);
    await expect(page).toHaveURL(home(MAIN), { timeout: 60_000 });
    await open(page, `/platform/${MAIN}`, /^Home\b/);
    const notice = page.getByTestId("sample-notice");
    await expect(notice).toContainText(
      "You’re looking at Northbridge Academy, a sample school. Your own platform starts empty and is yours to run.",
    );
    for (const row of ["Students", "Staff", "Courses", "Groups", "Grades", "Reports", "Setup"])
      await expect(page.getByRole("link", { name: row, exact: true })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Admin Mode" })).toBeChecked();
    await notice.getByRole("button", { name: "Create Your Platform" }).click();
    await expect(planChoice(page)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
  });

  test("HOUSE-02 · every page reads from the sample school: its staff, students, courses, groups, invitations, reports, credentials, scheduled email, Setup and Grades", async ({
    page,
  }) => {
    const sent = watchWrites(page);
    await open(page, `/platform/${MAIN}/staff`, /^Staff\b/);
    await expect(rows(page)).toHaveCount(6);
    await open(page, `/platform/${MAIN}/students`, /^Students\b/);
    // The directory pages every member; the students are counted across its pages.
    await expect(rows(page).first()).toBeVisible();
    let students = await rows(page).count();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText(/^Page 2 of 2$/)).toBeVisible();
    await expect(rows(page).first()).toBeVisible();
    students += await rows(page).count();
    expect(students).toBe(24);
    await expect(page.getByRole("button", { name: /^2 pending invitations/ })).toBeVisible();
    await open(page, `/platform/${MAIN}/courses`, /^Courses\b/);
    // The current term's courses; a past term's runs list beside them.
    await expect(rows(page).filter({ hasText: "Fall 2026" })).toHaveCount(8);
    await open(page, `/platform/${MAIN}/groups`, /^Groups\b/);
    await expect(rows(page)).toHaveCount(4);
    await open(page, `/platform/${MAIN}/reports`, /^Reports\b/);
    await expect(page.getByRole("main").getByText("Completed", { exact: true })).toHaveCount(3);
    await open(page, `/platform/${MAIN}/credentials`, /^Credentials\b/);
    await expect(page.getByRole("main").getByText("1–2 of 2 credentials")).toBeVisible();
    await open(page, `/platform/${MAIN}/messages`, /^Messages\b/);
    await pickCourse(page, page.getByRole("button", { name: "Course", exact: true }), "Algebra I");
    await expect(page.getByText("Parent–teacher conferences next week")).toBeVisible({
      timeout: 30_000,
    });
    await open(page, `/platform/${MAIN}/grades`, /^Grades\b/);
    await expect(page.getByRole("combobox", { name: "Term" })).toContainText("Fall 2026");
    await expect(rows(page).first()).toContainText("%");
    // A term report for grades 9 and 10: a second table, its students linked.
    for (const level of ["Grade 9", "Grade 10"]) {
      await page.getByRole("combobox", { name: "Grade Level" }).click();
      await page.getByRole("option", { name: level, exact: true }).click();
      const report = page.getByRole("main").getByRole("table").nth(1);
      await expect(report.getByRole("link").first()).toBeVisible({ timeout: 30_000 });
    }
    // Home's Average Grade lies between the lowest and the highest course average under All
    // Terms: both are read from 0 to 100.
    await page.getByRole("combobox", { name: "Term" }).click();
    await page.getByRole("option", { name: "All Terms", exact: true }).click();
    const averages = page.getByRole("main").getByRole("table").first().locator("tbody tr");
    await expect(averages.first()).toContainText("%", { timeout: 30_000 });
    const percent = (text: string) => Number(/(\d+(?:\.\d+)?)%/.exec(text)?.[1]);
    const courses = (await averages.allInnerTexts()).map(percent).filter(Number.isFinite);
    expect(courses.length, "course averages under All Terms").toBeGreaterThan(1);
    await open(page, `/platform/${MAIN}`, /^Home\b/);
    const grade = page
      .getByText("Average Grade", { exact: true })
      .locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
      .first();
    await expect(grade).toContainText("%", { timeout: 60_000 });
    const home = percent(await grade.innerText());
    expect(home).toBeGreaterThanOrEqual(Math.min(...courses));
    expect(home).toBeLessThanOrEqual(Math.max(...courses));
    await open(page, `/platform/${MAIN}/setup`, /^Setup\b/);
    expect(sent.map((r) => r.url())).toEqual([]);
  });

  test("HOUSE-03 · a save, an invitation or the pending list opens only the upgrade dialog: no other dialog, nothing sent, no error, the changes kept", async ({
    page,
  }) => {
    const sent = watchWrites(page);
    const errors = page.locator('[data-sonner-toast][data-type="error"]');
    // A write keeps what was typed under the upgrade.
    await open(page, `/platform/${MAIN}/groups?new=1`, { dialog: "New Group" });
    await page.getByLabel("Name", { exact: true }).fill(`Chess Club ${stamp}`);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(planChoice(page)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(planChoice(page)).toHaveCount(0);
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(`Chess Club ${stamp}`);
    await expect(errors).toHaveCount(0);
    // Invite Student, the address flag and the pending list.
    await open(page, `/platform/${MAIN}/students`, /^Students\b/);
    for (const entry of [
      page.getByRole("button", { name: "Invite Student" }),
      page.getByRole("button", { name: /^2 pending invitations/ }),
    ]) {
      await entry.click();
      await expect(planChoice(page)).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(planChoice(page)).toHaveCount(0);
    }
    for (const where of ["students", "staff"]) {
      await page.goto(`${appHost}/platform/${MAIN}/${where}?invite=1`);
      await expect(planChoice(page)).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(page).not.toHaveURL(/invite=1/);
      await page.keyboard.press("Escape");
    }
    await open(page, `/platform/${MAIN}/staff`, /^Staff\b/);
    await page.getByRole("button", { name: "Invite Staff" }).click();
    await expect(planChoice(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(errors).toHaveCount(0);
    expect(sent.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  });

  test("HOUSE-04 · a link to a sample record that doesn't exist shows its not-found state, never the upgrade", async ({
    page,
  }) => {
    for (const [where, title] of [
      [`students/nobody-${stamp}`, "Student Not Found"],
      [`staff/nobody-${stamp}`, "Staff Member Not Found"],
      ["groups/99999", "Group Not Found"],
      [`courses/${encodeURIComponent("course-v1:Nowhere+N1+2099")}`, "Course Not Found"],
    ]) {
      await page.goto(`${appHost}/platform/${MAIN}/${where}`);
      await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 60_000 });
      await expect(planChoice(page)).toHaveCount(0);
    }
  });

  test("HOUSE-05 · the footer's Notifications opens the visitor's inbox, Support the documentation, and every other row the upgrade", async ({
    page,
  }) => {
    await open(page, `/platform/${MAIN}`, /^Home\b/);
    const sidebar = page.locator('[data-sidebar="sidebar"]').first();
    await expect(sidebar.getByRole("link", { name: "Support" })).toHaveAttribute(
      "href",
      /^https:\/\//,
    );
    const rows = ["Invites", "Management", "API", "Secrets", "Monetization", "Advanced"];
    let seen = 0;
    for (const name of rows) {
      const row = sidebar.getByRole("button", { name, exact: true });
      if (!(await row.count())) continue;
      seen++;
      await row.click();
      await expect(planChoice(page), `${name} opens the upgrade`).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press("Escape");
      await expect(planChoice(page)).toHaveCount(0);
    }
    expect(seen, "the trial's admin rows show").toBeGreaterThanOrEqual(5);
    const inbox = page.waitForResponse(
      (r) =>
        /\/notification\/v1\/orgs\/[^/]+\/users\/[^/]+\/notifications\/?(\?|$)/.test(r.url()) &&
        r.request().method() === "GET",
      { timeout: 60_000 },
    );
    await sidebar.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/platform/${MAIN}/notifications`), {
      timeout: 30_000,
    });
    await expect(planChoice(page)).toHaveCount(0);
    // The visitor's inbox alone, in Admin mode too: no Alerts, no New Notification, no error.
    await inbox;
    await page.waitForTimeout(2_000);
    await expect(page.getByRole("tab", { name: /inbox/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
    await expect(page.getByText("New Notification", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Error loading templates", { exact: true })).toHaveCount(0);
  });

  test("HOUSE-06 · the notice, the footer, a write and the credit badge open the same list of every plan; Choose Free opens the $0 checkout with the visitor's email, and Escape closes it", async ({
    page,
  }) => {
    let checkout = "";
    await page.route(/^https:\/\/buy\.stripe\.com\//, (route) => {
      checkout = route.request().url();
      return route.fulfill(stub);
    });
    await open(page, `/platform/${MAIN}/groups?new=1`, { dialog: "New Group" });
    const lists: string[] = [];
    const read = async () => {
      const choose = planChoice(page).getByRole("button", { name: /^Choose / });
      await expect(choose.first()).toBeVisible({ timeout: 30_000 });
      // Every plan the platform offers, never a lone Free card (D-21).
      expect(await choose.count(), "more than one plan").toBeGreaterThan(1);
      await expect(planChoice(page).getByRole("button", { name: "Choose Free" })).toHaveCount(1);
      lists.push(await planChoice(page).innerText());
    };
    await page.getByLabel("Name", { exact: true }).fill("Robotics");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await read();
    await page.keyboard.press("Escape");
    await expect(planChoice(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page
      .getByTestId("sample-notice")
      .getByRole("button", { name: "Create Your Platform" })
      .click();
    await read();
    await page.keyboard.press("Escape");
    await page.getByTestId("credit-balance-trigger").click();
    await page
      .getByRole("menu", { name: /credits remaining/ })
      .getByRole("button", { name: "Upgrade", exact: true })
      .click();
    await read();
    await page.keyboard.press("Escape");
    await expect(planChoice(page)).toHaveCount(0);
    await page
      .locator('[data-sidebar="sidebar"]')
      .first()
      .getByRole("button", { name: "Management", exact: true })
      .click();
    await read();
    expect(new Set(lists).size, "one plan list from every entry").toBe(1);
    await planChoice(page).getByRole("button", { name: "Choose Free" }).click();
    await expect.poll(() => checkout).not.toBe("");
    expect(new URL(checkout).searchParams.get("locked_prefilled_email")?.toLowerCase()).toBe(
      VISITOR_EMAIL,
    );
  });

  test("HOUSE-07 · in User mode the sample school shows the member's view of a sample student", async ({
    page,
  }) => {
    await open(page, `/platform/${MAIN}`, /^Home\b/);
    try {
      await setAdminMode(page, false);
      await page.getByRole("link", { name: "Details", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/platform/${MAIN}/students/`), { timeout: 30_000 });
      await expect(page.getByRole("tab", { name: "Record" })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("heading", { name: /Not Found$/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
    } finally {
      await setAdminMode(page, true);
    }
  });

  test("HOUSE-08 · Seed Defaults on the sample school says every default field already exists, with no dialog", async ({
    page,
  }) => {
    await open(page, `/platform/${MAIN}/setup?tab=fields`, /^Setup\b/);
    await page.getByRole("button", { name: "Seed Defaults" }).click();
    await toast(page, "Every default field already exists");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("HOUSE-09 · back from the $0 checkout the visitor lands on their new platform in one hop; one who cancelled is back on the sample school", async ({
    page,
    browser,
  }) => {
    const created = `e2e-new-${stamp}`;
    const hops: string[] = [];
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) hops.push(f.url());
    });
    await page.route(/\/login\/complete\?/, (route) => route.fulfill(stub));
    await memberships(page, [
      COMMUNITY,
      { key: created, org: created, platform_name: created, is_admin: true },
    ]);
    await page.addInitScript((main: string) => {
      localStorage.setItem("tenant", main);
      localStorage.setItem("app_tenant", main);
    }, MAIN);
    await page.goto(`${appHost}/`);
    await page.waitForURL(
      (u) =>
        u.searchParams.get("tenant") === created || u.pathname.startsWith(`/platform/${created}`),
      { timeout: 60_000 },
    );
    const away = hops.filter((u) => !u.startsWith(appHost));
    expect(away.length, `one hop to the new platform: ${hops.join(" → ")}`).toBeLessThanOrEqual(1);
    // Cancelled: still only the community platform.
    await asAccount(browser, COMMUNITY_STATE, async (back) => {
      await back.goto(`${appHost}/`);
      await expect(back).toHaveURL(home(MAIN), { timeout: 60_000 });
      await expect(back.getByTestId("sample-notice")).toBeVisible({ timeout: 60_000 });
    });
  });
});

test.describe("visit a platform one doesn't hold", () => {
  const stranger = `e2e-nowhere-${stamp}`;
  const named = `e2e-named-${stamp}`;

  test("HOUSE-10 · a platform one doesn't hold shows a full-screen preview, named by its public name or else its key, its logo hidden when it can't load", async ({
    page,
  }) => {
    await page.route(new RegExp(`/api/core/orgs/${named}/metadata/`), (route) =>
      route.fulfill({
        json: { platform_key: named, platform_name: "Lakeside Prep", metadata: {} },
      }),
    );
    await page.route(new RegExp(`/api/core/orgs/(${named}|${stranger})/logo/`), (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    await page.goto(`${appHost}/platform/${named}`);
    const preview = page.getByTestId("organization-preview");
    await expect(preview).toBeVisible({ timeout: 60_000 });
    await expect(preview.getByRole("heading", { name: "Lakeside Prep" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(preview).toContainText(
      "You’re not a member of Lakeside Prep yet. Join it, or create a platform of your own.",
    );
    await expect(preview.getByRole("button", { name: "Join Lakeside Prep" })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Create Your Own Platform" })).toBeVisible();
    await expect(preview.getByRole("link", { name: "Back to My Platform" })).toBeVisible();
    await expect(preview.locator("img")).toHaveCount(0);
    await expect(page.locator('[data-sidebar="sidebar"]')).toHaveCount(0);
    // A platform whose name never answers is named by its key.
    await page.goto(`${appHost}/platform/${stranger}`);
    await expect(preview.getByRole("heading", { name: stranger })).toBeVisible({ timeout: 60_000 });
    await expect(preview.getByRole("button", { name: `Join ${stranger}` })).toBeVisible();
  });

  test("HOUSE-11 · Join opens the sign-in app's join for that platform back to the same address, Create Your Own Platform the $0 checkout, Back to My Platform one's own home", async ({
    page,
  }) => {
    let joinUrl = "";
    let checkout = "";
    await page.route(/\/join\?/, (route) => {
      joinUrl = route.request().url();
      return route.fulfill(stub);
    });
    await page.route(/credits-free-plan/, (route) => {
      checkout = route.request().url();
      return route.fulfill(stub);
    });
    const address = `${appHost}/platform/${stranger}`;
    const preview = page.getByTestId("organization-preview");
    await page.goto(address);
    await preview.getByRole("button", { name: `Join ${stranger}` }).click({ timeout: 60_000 });
    await expect.poll(() => joinUrl).toContain(`tenant=${stranger}`);
    expect(new URL(joinUrl).searchParams.get("redirect-to")).toBe(address);
    await page.goto(address);
    await preview
      .getByRole("button", { name: "Create Your Own Platform" })
      .click({ timeout: 60_000 });
    await expect
      .poll(() => checkout)
      .toContain("/api/service/stripe/checkout/redirect/credits-free-plan/");
    await page.goto(address);
    await preview.getByRole("link", { name: "Back to My Platform" }).click({ timeout: 60_000 });
    await page.waitForURL(
      (url) => /\/platform\/[^/?#]+/.test(url.pathname) && !url.pathname.includes(stranger),
      { timeout: 60_000 },
    );
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("HOUSE-12 · on a phone the preview, the sample notice and the setup flow fit without sideways scrolling @phone", async ({
    page,
    browser,
  }) => {
    await page.goto(`${appHost}/platform/${stranger}`);
    await expect(page.getByTestId("organization-preview")).toBeVisible({ timeout: 60_000 });
    await expectNoSidewaysScroll(page);
    await asAccount(
      browser,
      COMMUNITY_STATE,
      async (community) => {
        await community.goto(`${appHost}/platform/${MAIN}`);
        await expect(community.getByTestId("sample-notice")).toBeVisible({ timeout: 60_000 });
        await expect(community.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
        await expectNoSidewaysScroll(community);
      },
      page,
    );
    await adminRecord(page, false);
    const org = await landedOrg(page);
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding?flow=admin`);
    await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 60_000 });
    await expectNoSidewaysScroll(page);
  });
});

test.describe("an admin's first setup", () => {
  test("ONB-01 · an admin whose setup isn't completed is sent to the setup flow once per tab; never on the community platform", async ({
    page,
    browser,
  }) => {
    await adminRecord(page, false);
    await renames(page);
    const org = await landedOrg(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("flow")).toBe("admin");
    // Once in this tab: home holds after leaving the flow.
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/students`);
    await expect(page.getByRole("heading", { level: 1, name: /^Students\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page).not.toHaveURL(onboarding(org));
    // A new tab is sent again, until completed.
    const tab = await page.context().newPage();
    await adminRecord(tab, false);
    await tab.goto(`${appHost}/platform/${encodeURIComponent(org)}`);
    await expect(tab).toHaveURL(onboarding(org), { timeout: 60_000 });
    await tab.close();
    await asAccount(browser, COMMUNITY_STATE, async (community) => {
      await community.goto(`${appHost}/platform/${MAIN}`);
      await expect(community.getByTestId("sample-notice")).toBeVisible({ timeout: 60_000 });
      await community.waitForTimeout(3_000);
      await expect(community).not.toHaveURL(onboarding(MAIN));
    });
  });

  test("ONB-02 · the setup flow asks only what's missing — the sector of eight, then the team — then You’re All Set with Complete and Back, under Step n of N", async ({
    page,
  }) => {
    await adminRecord(page, false);
    await renames(page);
    await platformMetadata(page, () => ({ sector: undefined }));
    const org = await landedOrg(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 60_000 });
    // A readable key: the name is known and never asked.
    await expect(page.getByRole("radio")).toHaveCount(8, { timeout: 60_000 });
    await expect(page.getByLabel("Organization name")).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 1 of 3");
    await page.getByRole("radio", { name: "Higher Education" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Invite your team")).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 2 of 3");
    await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
    await page.getByRole("button", { name: "Skip for now" }).click();
    const final = page.getByTestId("onboarding-final-step");
    await expect(final).toContainText("You’re All Set", { timeout: 15_000 });
    await expect(final).toContainText(/ is ready\. Head in\./);
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 3 of 3");
    await expect(final.getByRole("button", { name: "Complete" })).toBeVisible();
    await expect(final.getByRole("button", { name: "Back" })).toBeVisible();
  });

  test("ONB-03 · after the team step the sector and the admin's completion are saved; a failure says so and the step stays", async ({
    page,
  }) => {
    const records = await adminRecord(page, false);
    const sent = await renames(page);
    const writes = await platformMetadata(page, () => ({ sector: undefined }));
    let refuse = true;
    await page.route(USER_RECORD, (route) =>
      route.request().method() !== "GET" && refuse
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.fallback(),
    );
    const org = await landedOrg(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 60_000 });
    await page.getByRole("radio", { name: "Higher Education" }).click({ timeout: 60_000 });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await toast(page, "Could not save your setup. Please try again.");
    await expect(page.getByText("Invite your team")).toBeVisible();
    refuse = false;
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.getByTestId("onboarding-final-step")).toBeVisible({ timeout: 15_000 });
    expect(writes.at(-1)).toMatchObject({ sector: "higher_education" });
    expect(records.at(-1)).toMatchObject({
      onboarding: { completed: true, sector: "higher_education" },
    });
    expect(sent).toEqual([]);
  });

  test("ONB-04 · Complete opens home and the flow never returns; a reload mid-flow restarts at the first open step", async ({
    page,
  }) => {
    await adminRecord(page, false);
    await renames(page);
    await platformMetadata(page, () => ({ sector: undefined }));
    const org = await landedOrg(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 60_000 });
    await page.getByRole("radio", { name: "Higher Education" }).click({ timeout: 60_000 });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Invite your team")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("radio")).toHaveCount(8, { timeout: 60_000 });
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 1 of 3");
    await page.getByRole("radio", { name: "Higher Education" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page
      .getByTestId("onboarding-final-step")
      .getByRole("button", { name: "Complete" })
      .click({ timeout: 15_000 });
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    // The record read still says "not completed": home holds anyway.
    await page.waitForTimeout(5_000);
    await expect(page).toHaveURL(home(org));
  });

  test("ONB-05 · an admin who completed it walks ?flow=admin again without overwriting the sector or the name", async ({
    page,
  }) => {
    const records = await adminRecord(page, true);
    const sent = await renames(page);
    const writes = await platformMetadata(page, () => ({ sector: "k12" }));
    const org = await landedOrg(page);
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding?flow=admin`);
    await expect(page.getByText("Invite your team")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-label", "Step 1 of 2");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page
      .getByTestId("onboarding-final-step")
      .getByRole("button", { name: "Complete" })
      .click({ timeout: 15_000 });
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
    expect(writes.filter((w) => w.sector !== "k12")).toEqual([]);
    expect(sent).toEqual([]);
    expect(records.at(-1)).toMatchObject({ onboarding: { completed: true, sector: "k12" } });
  });

  test("ONB-10 · Management › Onboarding lists each agent with its Heading and Sub-Heading, Move Up, Move Down, Default and Copy Link to this app's route; Save says so", async ({
    page,
  }) => {
    const agents = [
      {
        mentor_unique_id: `e2e-agent-a-${stamp}`,
        name: "Ada",
        title: "Meet Ada",
        description: "Ask Ada.",
      },
      { mentor_unique_id: `e2e-agent-b-${stamp}`, name: "Bo" },
    ];
    let listed = agents;
    const writes = await platformMetadata(page, () => ({
      user_onboarding_form: memberForm(listed, false),
    }));
    await adminRecord(page, true);
    const org = await landedOrg(page);
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await page
      .locator('[data-sidebar="sidebar"]')
      .first()
      .getByRole("button", { name: "Management", exact: true })
      .click();
    const management = page.getByRole("dialog").first();
    await management
      .getByRole("tab", { name: "Onboarding" })
      .or(management.getByRole("button", { name: "Onboarding", exact: true }))
      .first()
      .click();
    await expect(management.getByRole("heading", { name: "Onboarding", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    const link = management.getByTestId(`onboarding-agent-link-${agents[0].mentor_unique_id}`);
    await expect(link).toHaveText(
      `${appHost}/platform/${encodeURIComponent(org)}/onboarding/${agents[0].mentor_unique_id}`,
    );
    await expect(management.getByText("Default", { exact: true })).toHaveCount(1);
    await expect(management.getByRole("button", { name: "Move Down" }).first()).toBeVisible();
    await expect(management.getByRole("button", { name: "Move Up" }).first()).toBeVisible();
    await expect(
      management.getByTestId(`onboarding-agent-copy-${agents[0].mentor_unique_id}`),
    ).toHaveText(/Copy Link/);
    await management.getByRole("button", { name: "Move Down" }).first().click();
    await management.getByRole("button", { name: "Save", exact: true }).click();
    // The SDK reads the metadata again before it writes, through its own retries when throttled.
    await toast(page, "Onboarding agents saved", 60_000);
    const form = writes.at(-1)?.user_onboarding_form as { agents: { mentor_unique_id: string }[] };
    expect(form.agents.map((a) => a.mentor_unique_id)).toEqual([
      agents[1].mentor_unique_id,
      agents[0].mentor_unique_id,
    ]);
    // With no agent the tab says so.
    listed = [];
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await page
      .locator('[data-sidebar="sidebar"]')
      .first()
      .getByRole("button", { name: "Management", exact: true })
      .click();
    await management
      .getByRole("tab", { name: "Onboarding" })
      .or(management.getByRole("button", { name: "Onboarding", exact: true }))
      .first()
      .click();
    await expect(management.getByText("No onboarding agent yet")).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
  });
});

test.describe("a member's onboarding", () => {
  test.skip(!process.env.PLAYWRIGHT_MEMBER_USERNAME, NO_MEMBER);
  test.use({ storageState: MEMBER_STATE });

  test("ONB-06 · a member with unanswered questions is sent to the form, saves at the end — a failure says so — and meets You’re All Set or the agent before home", async ({
    page,
  }) => {
    let refuse = true;
    let agents: Record<string, unknown>[] = [];
    let fresh = false;
    const writes = await platformMetadata(page, () => ({
      user_onboarding_form: memberForm(agents),
      // A fresh member: the answers kept so far are dropped.
      ...(fresh ? { user_onboarding_submission: {} } : {}),
    }));
    await page.route(ORG_METADATA, (route) =>
      route.request().method() !== "GET" && refuse
        ? route.fulfill({ status: 400, json: { detail: "E2E outage" } })
        : route.fallback(),
    );
    const org = await landedOrg(page);
    await expect(page).toHaveURL(onboarding(org), { timeout: 60_000 });
    await page.getByLabel("Your role").fill("Student");
    await page.getByRole("button", { name: /^(Submit|Continue)$/ }).click();
    await toast(page, "Could not save your answers. Please try again.");
    await expect(page.getByLabel("Your role")).toHaveValue("Student");
    refuse = false;
    await page.getByRole("button", { name: /^(Submit|Continue)$/ }).click();
    const final = page.getByTestId("onboarding-final-step");
    await expect(final).toContainText("You’re All Set", { timeout: 15_000 });
    expect(JSON.stringify(writes.at(-1))).toContain("Student");
    await final.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
    // With an agent the last step is Meet {agent}.
    agents = [{ mentor_unique_id: `e2e-agent-${stamp}`, name: "Ada" }];
    fresh = true;
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding`);
    await page.getByLabel("Your role").fill("Student", { timeout: 60_000 });
    await page.getByRole("button", { name: /^(Submit|Continue)$/ }).click();
    await expect(final).toContainText("Meet Ada", { timeout: 15_000 });
    await final.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
  });

  test("ONB-07 · with agents and no questions a member sees the agent step once, lands home and is never sent back", async ({
    page,
  }) => {
    await platformMetadata(page, () => ({
      user_onboarding_form: memberForm(
        [{ mentor_unique_id: `e2e-agent-${stamp}`, name: "Ada" }],
        false,
      ),
    }));
    const org = await landedOrg(page);
    // Agents alone ask nothing: the first load stays home.
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page).toHaveURL(home(org));
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding`);
    const final = page.getByTestId("onboarding-final-step");
    await expect(final).toContainText("Meet Ada", { timeout: 60_000 });
    await final.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await page.waitForTimeout(3_000);
    await expect(page).toHaveURL(home(org));
  });

  test("ONB-08 · with nothing configured Nothing to set up yet says nothing is required, and Continue opens home", async ({
    page,
  }) => {
    await platformMetadata(page, () => ({
      user_onboarding_form: { version: 1, enabled: false, sections: [], agents: [] },
    }));
    const org = await landedOrg(page);
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding`);
    const empty = page.getByTestId("user-onboarding-empty");
    await expect(empty).toContainText("Nothing to set up yet", { timeout: 60_000 });
    await expect(empty).toContainText("Nothing is required from you");
    await empty.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(home(org), { timeout: 60_000 });
  });

  test("ONB-09 · a member opening ?flow=admin gets the member flow; an admin following a member link walks it without storing answers", async ({
    page,
    browser,
  }) => {
    await platformMetadata(page, () => ({ user_onboarding_form: memberForm() }));
    const org = await landedOrg(page);
    await page.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding?flow=admin`);
    await expect(page.getByLabel("Your role")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("radio", { name: "Higher Education" })).toHaveCount(0);
    await asAccount(browser, path.join(AUTH_DIR, "user-setup-chromium.json"), async (admin) => {
      const writes = await platformMetadata(admin, () => ({ user_onboarding_form: memberForm() }));
      await adminRecord(admin, true);
      await admin.goto(`${appHost}/platform/${encodeURIComponent(org)}/onboarding?flow=user`);
      await admin.getByLabel("Your role").fill("Looking");
      await admin.getByRole("button", { name: /^(Submit|Continue)$/ }).click({ timeout: 60_000 });
      await expect(admin.getByTestId("onboarding-final-step")).toBeVisible({ timeout: 15_000 });
      expect(writes).toEqual([]);
    });
  });
});
