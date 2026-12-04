import { test, expect, type Browser, type Page } from "@playwright/test";
import {
  ADMIN,
  STUDENT,
  appHost,
  open,
  pickUser,
  platformOf,
  ready,
  seeded,
  serverError,
  skipUnless,
  toast,
} from "../helpers";

/**
 * User Story 11 — organize groups: GRP-01 to GRP-26 as the test admin. Each group a test makes is
 * deleted after it; the seed's cohort group is only read. Long lists, unreadable members, a member
 * who has left the platform and another admin's change are simulated (FR-053).
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const NO_SEED = "the seed (the setup project)";
const STUDENT_EMAIL = process.env.PLAYWRIGHT_MEMBER_USERNAME || "";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";
const COHORT = "E2E Grade cohort";
const LONG = "W".repeat(255);

const LIST = /\/api\/core\/user-groups\/\?/;
const groupRead = (id: number | string) => new RegExp(`/api/core/user-groups/${id}/\\?`);
const groupWrite = (id: number | string) => new RegExp(`/api/core/user-groups/${id}/$`);

const WHERE_GROUPS = "Groups are created and filled here, from the platform’s members.";
const WHERE_GROUP = "Members are added here, from the platform directory.";

/** The DM as the page calls it: its address and the admin's authorization, from a list read. */
type Dm = { base: string; platform: string; headers: Record<string, string> };
let dm: Dm | null = null;
const made: number[] = [];

async function dmOf(page: Page): Promise<Dm> {
  if (dm) return dm;
  const read = page.waitForResponse((r) => LIST.test(r.url()) && r.request().method() === "GET");
  await open(page, "/groups", /^Groups\b/);
  const res = await read;
  const url = new URL(res.url());
  dm = {
    base: url.href.slice(0, url.href.indexOf("/api/core/")),
    platform: platformOf(page),
    headers: { authorization: (await res.request().allHeaders()).authorization },
  };
  return dm;
}

/** A throwaway group made straight on the platform, deleted after the test. */
async function makeGroup(page: Page, name: string, users: number[] = [], description = "") {
  const { base, platform, headers } = await dmOf(page);
  const res = await page.request.post(`${base}/api/core/user-groups/`, {
    headers,
    data: { platform_key: platform, name, description, users_to_set: users },
  });
  expect(res.ok(), `group made (${res.status()})`).toBe(true);
  const { id } = (await res.json()) as { id: number };
  made.push(id);
  return id;
}

/** The student's user id, from the directory. */
async function studentId(page: Page): Promise<number> {
  const { base, platform, headers } = await dmOf(page);
  const res = await page.request.get(
    `${base}/api/core/platform/users/?platform_key=${encodeURIComponent(platform)}&query=${encodeURIComponent(STUDENT)}&page_size=100`,
    { headers },
  );
  const rows = ((await res.json()) as { results: { user_id: number; username: string }[] }).results;
  const row = rows.find((r) => r.username === STUDENT);
  expect(row, "the student in the directory").toBeTruthy();
  return row!.user_id;
}

/** The group's member ids as stored. */
async function storedMembers(page: Page, id: number): Promise<number[]> {
  const { base, headers } = await dmOf(page);
  const res = await page.request.get(`${base}/api/core/user-groups/${id}/?include_users=true`, {
    headers,
  });
  return ((await res.json()) as { users: { id: number }[] }).users.map((u) => u.id);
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

/** Flips Admin mode from a page with no dialog flag in its address. */
async function adminMode(page: Page, on: boolean) {
  const sw = page.getByRole("switch", { name: "Admin Mode" });
  await expect(sw).toBeVisible({ timeout: 10_000 });
  if ((await sw.isChecked()) !== on) await sw.click();
  if (on) await expect(sw).toBeChecked();
  else await expect(sw).not.toBeChecked();
}

/** The list answered with `count` groups, `rows` on every page. */
async function listOf(page: Page, count: number, rows: object[]) {
  await page.route(LIST, (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const url = new URL(route.request().url());
    if (url.searchParams.get("name")) return route.fallback();
    const n = Number(url.searchParams.get("page") ?? 1);
    return route.fulfill({
      json: {
        count,
        next: n * 25 < count ? `${url.origin}${url.pathname}?page=${n + 1}` : null,
        previous: n > 1 ? `${url.origin}${url.pathname}?page=${n - 1}` : null,
        results: rows,
      },
    });
  });
}

const fake = (i: number, name = `E2E Fake ${i}`) => ({
  id: 980_000 + i,
  name,
  platform: 1,
  platform_key: "e2e",
  description: "",
});

const crumbs = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });
const addPanel = (page: Page) => page.locator("section").filter({ hasText: "Add a Member" });
const manyPanel = (page: Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: "Add Many" }) });
/** A member's row, found by the link to their record. */
const memberLink = (page: Page, username: string) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href$="/students/${encodeURIComponent(username)}"]`) });
const groupPath = (id: number | string) => `/groups/${id}`;
const heading = (name: string) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  if (!made.length || !dm) return;
  for (const id of made.splice(0))
    await page.request.delete(`${dm.base}/api/core/user-groups/${id}/`, { headers: dm.headers });
});

test.describe("organize groups — the list", () => {
  test("GRP-01 · Groups shows its count, description, where-tip, New Group and the table, from the sidebar, the palette, a group's breadcrumb or Back to Groups", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    await expect(page.getByText("Homerooms, cohorts and any other set of students")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_GROUPS);
    await expect(page.getByRole("button", { name: "New Group" })).toBeVisible();
    for (const name of ["Name", "Description"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("row").nth(1).getByRole("link")).toBeVisible();

    await open(page, "/staff", /^Staff\b/);
    await page
      .locator('[data-slot="sidebar"]')
      .first()
      .getByRole("link", { name: "Groups" })
      .click();
    await ready(page, /^Groups\b/);
    await open(page, "/staff", /^Staff\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("Groups");
    await page.getByRole("option", { name: "Groups", exact: true }).click();
    await ready(page, /^Groups\b/);
    await open(page, groupPath(987_654_329), /^Group Not Found\b/);
    await page.getByRole("link", { name: "Back to Groups" }).click();
    await ready(page, /^Groups\b/);
    if (seed) {
      await open(page, groupPath(seed.cohortGroupId), heading(COHORT));
      await crumbs(page).getByRole("link", { name: "Groups" }).click();
      await ready(page, /^Groups\b/);
    }
  });

  test("GRP-02 · the search returns the platform's matches with their count, says when none match, and a reload clears it", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const search = page.getByLabel("Search", { exact: true });
    await search.fill(COHORT);
    await expect(page.getByRole("link", { name: COHORT })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/of 1 group$/)).toBeVisible();
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No group matches")).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await ready(page, /^Groups\b/);
    await expect(page.getByLabel("Search", { exact: true })).toHaveValue("");
  });

  test("GRP-03 · more than 25 groups page by 25, and one reads 1 group", async ({ page }) => {
    await listOf(
      page,
      30,
      Array.from({ length: 25 }, (_, i) => fake(i)),
    );
    await open(page, "/groups", /^Groups\b/);
    await expect(page.getByText("1–25 of 30 groups")).toBeVisible();
    await expect(page.getByText("Page 1 of 2")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("26–30 of 30 groups")).toBeVisible();
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(page.getByText("Page 1 of 2")).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await listOf(page, 1, [fake(1)]);
    await open(page, "/groups", /^Groups\b/);
    await expect(page.getByText("1–1 of 1 group", { exact: true })).toBeVisible();
  });

  test("GRP-04 · with no groups the list says so", async ({ page }) => {
    await listOf(page, 0, []);
    await open(page, "/groups", /^Groups\b/);
    await expect(page.getByText("No groups yet")).toBeVisible();
    await expect(
      page.getByText("Create a homeroom or a cohort, then add its students."),
    ).toBeVisible();
  });

  test("GRP-05 · an unreadable list says so with the reason and the pager claims nothing", async ({
    page,
  }) => {
    await serverError(page, LIST, "E2E groups outage");
    await open(page, "/groups", /^Groups\b/);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E groups outage")).toBeVisible();
    await expect(page.getByText("No groups")).toHaveCount(0);
  });

  test("GRP-06 · a 255-character name ends in an ellipsis and the table never widens", async ({
    page,
  }) => {
    await listOf(page, 1, [fake(1, LONG)]);
    await open(page, "/groups", /^Groups\b/);
    const link = page.locator("table").getByRole("link");
    await expect(link).toBeVisible();
    expect(
      await link.locator("span.truncate").evaluate((el) => getComputedStyle(el).textOverflow),
    ).toBe("ellipsis");
    expect((await page.locator("table").boundingBox())?.width ?? Infinity).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
  });

  test("GRP-07 · a grade level's cohort group lists like any other, named {level} cohort", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, "/groups", /^Groups\b/);
    await page.getByLabel("Search", { exact: true }).fill(COHORT);
    await expect(page.getByRole("link", { name: COHORT })).toHaveAttribute(
      "href",
      new RegExp(`/groups/${seed!.cohortGroupId}$`),
    );
  });
});

test.describe("organize groups — New Group", () => {
  test("GRP-08 · New Group opens from the button, the palette and ?new=1, focuses Name, stops at 255, and refuses blanks and a taken name before sending", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    await page.getByRole("button", { name: "New Group" }).click();
    const dialog = page.getByRole("dialog", { name: "New Group" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText("A group of platform users — a homeroom, a cohort, a club."),
    ).toBeVisible();
    await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute("maxlength", "255");
    await expect(dialog.getByLabel("Description", { exact: true })).toBeVisible();
    const create = dialog.getByRole("button", { name: "Create", exact: true });
    await expect(create).toBeDisabled();
    await dialog.getByLabel("Name", { exact: true }).fill("   ");
    await expect(create).toBeDisabled();
    await dialog.getByLabel("Name", { exact: true }).fill(LONG + "XYZ");
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue(LONG);
    await dialog.getByRole("button", { name: "Cancel" }).click();

    // A name another group has, in another case, is refused before anything is sent.
    skipUnless(seed, NO_SEED);
    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/core/user-groups/")) posts.push(r.url());
    });
    await open(page, "/groups?new=1", { dialog: "New Group" });
    await dialog.getByLabel("Name", { exact: true }).fill(COHORT.toLowerCase());
    await create.click();
    await toast(page, `A group named “${COHORT.toLowerCase()}” already exists.`);
    await expect(dialog).toBeVisible();
    expect(posts).toEqual([]);
    await dialog.getByLabel("Name", { exact: true }).fill("");
    await page.keyboard.press("Escape");

    await open(page, "/staff", /^Staff\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("New Group");
    await page.getByRole("option", { name: /New Group/ }).click();
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
  });

  test("GRP-09 · Cancel, Escape and a click outside close it back to /groups, keeping the text for next time", async ({
    page,
  }) => {
    const dialog = page.getByRole("dialog", { name: "New Group" });
    const name = dialog.getByLabel("Name", { exact: true });
    const leave = page.getByRole("alertdialog");
    await open(page, "/groups?new=1", { dialog: "New Group" });
    await name.fill(`Draft ${stamp}`);
    for (const close of ["cancel", "escape", "outside"] as const) {
      if (close === "cancel") await dialog.getByRole("button", { name: "Cancel" }).click();
      else if (close === "escape") await page.keyboard.press("Escape");
      else await page.mouse.click(5, page.viewportSize()!.height - 5);
      // A typed name is an unsaved change: leaving it asks first.
      if (await leave.isVisible().catch(() => false))
        await leave.getByRole("button", { name: /Leave|Discard/ }).click();
      await expect(dialog).toHaveCount(0);
      await page.waitForURL((url) => !url.searchParams.has("new"), { timeout: 15_000 });
      await page.getByRole("button", { name: "New Group" }).click();
      await expect(name).toHaveValue(`Draft ${stamp}`);
    }
    await name.fill("");
    await page.keyboard.press("Escape");
  });

  test("GRP-10 · Create lands on the new group in place of ?new=1, once however often it's clicked, and a refusal keeps the dialog", async ({
    page,
  }) => {
    const name = `E2E Group ${stamp}`;
    const dialog = page.getByRole("dialog", { name: "New Group" });
    await open(page, "/groups", /^Groups\b/);
    await open(page, "/groups?new=1", { dialog: "New Group" });

    // A refusal says why in the SIS's words and keeps the dialog.
    let refuse = true;
    await page.route(/\/api\/core\/user-groups\/$/, (route) =>
      route.request().method() === "POST" && refuse
        ? route.fulfill({ status: 400, json: { name: ["E2E name refused."] } })
        : route.fallback(),
    );
    await dialog.getByLabel("Name", { exact: true }).fill(name);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toBeVisible();
    refuse = false;

    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/core/user-groups/")) posts.push(r.url());
    });
    await dialog.getByRole("button", { name: "Create", exact: true }).dblclick();
    await toast(page, `Group “${name}” created`, 30_000);
    await page.waitForURL((url) => /\/groups\/\d+$/.test(url.pathname), { timeout: 30_000 });
    made.push(Number(page.url().match(/\/groups\/(\d+)/)![1]));
    await ready(page, heading(name));
    await expect(page.getByText("No members yet.")).toBeVisible();
    expect(posts).toHaveLength(1);
    await page.goBack();
    await page.waitForURL(
      (url) => /\/groups\/?$/.test(url.pathname) && !url.searchParams.has("new"),
    );
    await ready(page, /^Groups\b/);
    await expect(dialog).toHaveCount(0);
  });

  test("GRP-11 · in User mode the list is read-only and ?new=1 opens nothing", async ({ page }) => {
    await open(page, "/groups", /^Groups\b/);
    try {
      await adminMode(page, false);
      await open(page, "/groups", /^Groups\b/);
      await expect(page.getByRole("button", { name: "New Group" })).toHaveCount(0);
      await open(page, "/groups?new=1", /^Groups\b/);
      await page.waitForTimeout(1_000);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get("new")).toBe("1");
    } finally {
      await open(page, "/groups", /^Groups\b/);
      await adminMode(page, true);
    }
  });

  test("GRP-12 · a member opening any groups address lands on home", async ({ browser }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const home = `/platform/${encodeURIComponent(platformOf(student))}`;
      for (const path of ["/groups", "/groups?new=1", `/groups/${seed?.cohortGroupId ?? 1}`]) {
        await student.goto(`${appHost}${home}${path}`);
        await student.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
          timeout: 30_000,
        });
      }
    });
  });
});

test.describe("organize groups — a group", () => {
  test("GRP-13 · a group's page heads its name, count, description, where-tip and tools under Groups › name over its members; a phone hides their emails", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await dmOf(page);
    const name = `E2E Members ${stamp}`;
    const id = await makeGroup(page, name, [await studentId(page)]);
    await open(page, groupPath(id), heading(name));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("1");
    await expect(page.getByText("Members of this group")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_GROUP);
    for (const tool of ["Announce", "Edit", "Delete"])
      await expect(
        page
          .getByRole("main")
          .getByRole(tool === "Announce" ? "link" : "button", { name: tool, exact: true }),
      ).toBeVisible();
    await expect(crumbs(page).getByRole("link", { name: "Groups" })).toBeVisible();
    await expect(crumbs(page)).toContainText(name);
    const row = memberLink(page, STUDENT);
    await expect(row.getByRole("link")).toHaveAttribute(
      "href",
      new RegExp(`/students/${encodeURIComponent(STUDENT)}$`),
    );
    await expect(row.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
    if (STUDENT_EMAIL.includes("@")) await expect(row.getByText(STUDENT_EMAIL)).toBeVisible();
    await page.setViewportSize({ width: 412, height: 900 });
    if (STUDENT_EMAIL.includes("@")) await expect(row.getByText(STUDENT_EMAIL)).toBeHidden();
  });

  test("GRP-14 · a group with no members says so", async ({ page }) => {
    const name = `E2E Empty ${stamp}`;
    const id = await makeGroup(page, name);
    await open(page, groupPath(id), heading(name));
    await expect(page.getByText("No members yet.")).toBeVisible();
  });

  test("GRP-15 · an address naming no group, or one the platform doesn't know, shows Group Not Found with no tools", async ({
    page,
  }) => {
    for (const id of ["abc", "987654329"]) {
      await open(page, groupPath(id), /^Group Not Found\b/);
      await expect(
        page.getByText("Nothing on this platform matches this link. It may have been removed."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to Groups" })).toBeVisible();
      for (const tool of ["Edit", "Delete", "Announce"])
        await expect(page.getByRole("button", { name: tool, exact: true })).toHaveCount(0);
    }
  });

  test("GRP-16 · a group that can't be read for another reason says why, with no tools", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await serverError(page, groupRead(seed!.cohortGroupId), "E2E group outage");
    await open(page, groupPath(seed!.cohortGroupId));
    await expect(page.getByText("Couldn’t load this")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("E2E group outage")).toBeVisible();
    for (const tool of ["Edit", "Delete", "Add", "Add All", "Remove"])
      await expect(page.getByRole("button", { name: tool, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Announce" })).toHaveCount(0);
  });

  test("GRP-17 · members that can't be read never show as none and offer no Add or Add All", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await page.route(groupRead(seed!.cohortGroupId), async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const { users: _users, ...rest } = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ response: res, json: rest });
    });
    await open(page, groupPath(seed!.cohortGroupId), heading(COHORT));
    await expect(page.getByText("Couldn’t load the members")).toBeVisible();
    await expect(page.getByText("No members yet.")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Add a Member" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add All" })).toHaveCount(0);
  });

  test("GRP-18 · Pick a member searches with the indicator alone, Add says who was added or already in, and a failed Add keeps the pick", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const name = `E2E Pick ${stamp}`;
    const id = await makeGroup(page, name);
    await open(page, groupPath(id), heading(name));
    const panel = addPanel(page);
    const trigger = panel.getByRole("button", { name: "Pick a member" });
    await trigger.click();
    await expect(page.getByText("Type to search the directory")).toBeVisible();
    // A search held back shows the indicator alone, then its answer; a failed one says why.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/api\/core\/platform\/users\/\?.*query=zz-/, async (route) => {
      const query = new URL(route.request().url()).searchParams.get("query") ?? "";
      if (query.startsWith("zz-fail"))
        return route.fulfill({ status: 500, json: { detail: "E2E search outage" } });
      await held;
      await route.fulfill({
        json: { count: 0, next_page: null, previous_page: null, results: [] },
      });
    });
    const input = page.locator("[cmdk-input]");
    await input.fill(`zz-held-${stamp}`);
    await expect(page.getByRole("status", { name: "Searching…" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Searching…", { exact: true })).toHaveCount(0);
    release();
    await expect(page.getByText("No one matches.")).toBeVisible({ timeout: 15_000 });
    await input.fill(`zz-fail-${stamp}`);
    await expect(page.getByText("E2E search outage")).toBeVisible({ timeout: 15_000 });
    await input.fill(STUDENT);
    await expect(page.getByRole("option", { name: new RegExp(STUDENT) }).first()).toBeVisible({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");

    await pickUser(page, trigger, STUDENT);
    // Named by purpose after the pick too.
    await expect(trigger).toBeVisible();
    await page.route(groupWrite(id), (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { detail: "E2E add outage" } })
        : route.fallback(),
    );
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(page, /E2E add outage|Something went wrong/);
    await expect(trigger).not.toContainText("Pick a member");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(page, / added$/);
    await expect(memberLink(page, STUDENT)).toBeVisible({ timeout: 15_000 });
    await pickUser(page, trigger, STUDENT);
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(page, / is already a member$/);
  });

  test("GRP-19 · ✕ removes only that member, reading the members again first; changes wait for the one in flight", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const name = `E2E Remove ${stamp}`;
    await dmOf(page);
    const sid = await studentId(page);
    const id = await makeGroup(page, name, [sid]);
    await open(page, groupPath(id), heading(name));
    // Another admin adds someone after this page read the members.
    const OTHER = {
      id: 999_999_902,
      username: "e2e-other",
      first_name: "Other",
      last_name: "Admin",
    };
    let armed = false;
    await page.route(groupRead(id), async (route) => {
      if (!armed || route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const json = (await res.json()) as { users: object[] };
      await route.fulfill({ response: res, json: { ...json, users: [...json.users, OTHER] } });
    });
    let written: number[] | null = null;
    let finish = () => {};
    const held = new Promise<void>((resolve) => (finish = resolve));
    await page.route(groupWrite(id), async (route) => {
      if (route.request().method() !== "PATCH") return route.fallback();
      written = (route.request().postDataJSON() as { users_to_set: number[] }).users_to_set;
      await held;
      await route.fulfill({
        json: { id, name, platform: 1, platform_key: platformOf(page), users: [] },
      });
    });
    armed = true;
    await memberLink(page, STUDENT).getByRole("button", { name: "Remove", exact: true }).click();
    await expect.poll(() => written).toEqual([OTHER.id]);
    // In flight: no other change starts.
    await expect(manyPanel(page).getByRole("button", { name: "Add All" })).toBeDisabled();
    await expect(addPanel(page).getByRole("button", { name: "Add", exact: true })).toBeDisabled();
    finish();
    await toast(page, "Member removed");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    // For real: the student leaves.
    await open(page, groupPath(id), heading(name));
    await memberLink(page, STUDENT).getByRole("button", { name: "Remove", exact: true }).click();
    await toast(page, "Member removed");
    await expect(memberLink(page, STUDENT)).toHaveCount(0);
    expect(await storedMembers(page, id)).toEqual([]);
  });

  test("GRP-20 · Add Many matches usernames and emails exactly, adds everyone found in one change, names who was in or not found, and keeps only those", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const name = `E2E Many ${stamp}`;
    const id = await makeGroup(page, name);
    await open(page, groupPath(id), heading(name));
    const panel = manyPanel(page);
    const box = panel.getByRole("textbox", { name: "Add Many" });
    await expect(panel.getByText("Usernames or emails, one per line.")).toBeVisible();
    const missing = `zz-nobody-${stamp}`;
    const patches: number[][] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && groupWrite(id).test(r.url()))
        patches.push((r.postDataJSON() as { users_to_set: number[] }).users_to_set);
    });

    // The list stays when the change fails.
    await page.route(groupWrite(id), (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { detail: "E2E many outage" } })
        : route.fallback(),
    );
    const typed = `${STUDENT}, ${missing};`;
    await box.fill(typed);
    await panel.getByRole("button", { name: "Add All" }).click();
    await toast(page, /E2E many outage|Something went wrong/);
    await expect(box).toHaveValue(typed);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    patches.length = 0;

    const first = STUDENT_EMAIL.includes("@") ? STUDENT_EMAIL.toUpperCase() : STUDENT;
    await box.fill(`${first}\n${missing}`);
    await panel.getByRole("button", { name: "Add All" }).click();
    await toast(page, "1 member added");
    await toast(page, `Not found: ${missing}`);
    await expect(box).toHaveValue(missing);
    await expect(memberLink(page, STUDENT)).toBeVisible({ timeout: 15_000 });
    expect(patches).toHaveLength(1);

    // Nobody new: nothing is saved.
    await box.fill(STUDENT);
    await panel.getByRole("button", { name: "Add All" }).click();
    await toast(page, /^Already in: /);
    expect(patches).toHaveLength(1);
    await expect(box).toHaveValue("");
  });

  test("GRP-21 · Edit opens on the stored values, refuses a taken name, and Save renames the page, kept by a reload with a cleared description", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    const name = `E2E Edit ${stamp}`;
    const id = await makeGroup(page, name, [], "E2E description");
    await open(page, groupPath(id), heading(name));
    const dialog = page.getByRole("dialog", { name: "Edit Group" });
    const nameBox = dialog.getByLabel("Name", { exact: true });
    const description = dialog.getByLabel("Description", { exact: true });
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(nameBox).toHaveValue(name);
    await expect(description).toHaveValue("E2E description");
    // An abandoned edit isn't what opens next.
    await nameBox.fill(`${name} abandoned`);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    const leave = page.getByRole("alertdialog");
    if (await leave.isVisible().catch(() => false))
      await leave.getByRole("button", { name: /Leave|Discard/ }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(nameBox).toHaveValue(name);
    // Its own name in another case is fine; another group's is not.
    await nameBox.fill(COHORT.toUpperCase());
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, `A group named “${COHORT.toUpperCase()}” already exists.`);
    await nameBox.fill(`${name} v2`);
    await description.fill("");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Group updated");
    await expect(
      page.getByRole("heading", { level: 1, name: heading(`${name} v2`) }),
    ).toBeVisible();
    await expect(crumbs(page)).toContainText(`${name} v2`);
    await page.reload();
    await ready(page, heading(`${name} v2`));
    await expect(page.getByText("Members of this group")).toBeVisible();
    await expect(page.getByText("E2E description")).toHaveCount(0);
  });

  test("GRP-22 · Announce opens Messages on A Group with this group picked", async ({ page }) => {
    const name = `E2E Announce ${stamp}`;
    const id = await makeGroup(page, name);
    await open(page, groupPath(id), heading(name));
    await page.getByRole("link", { name: "Announce" }).click();
    await page.waitForURL((url) => url.searchParams.get("group") === String(id), {
      timeout: 15_000,
    });
    await expect(page.locator("#announce-audience")).toContainText("A Group");
    await expect(page.locator("#announce-group")).toContainText(name);
  });

  test("GRP-23 · Delete asks, removes the group back to the list, keeps the dialog on a failure, warns for a cohort group and fits a long name", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    const confirm = page.getByRole("alertdialog");
    // A grade level's cohort group warns; nothing is deleted here.
    await open(page, groupPath(seed!.cohortGroupId), heading(COHORT));
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(confirm).toContainText("E2E Grade loses its cohort group.");
    await confirm.getByRole("button", { name: "Cancel" }).click();

    // A 255-character name keeps the buttons on screen.
    const longId = 987_654_321;
    await page.route(new RegExp(`/api/core/user-groups/${longId}/`), (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: {
              id: longId,
              name: LONG,
              platform: 1,
              platform_key: "e2e",
              description: "",
              users: [],
            },
          })
        : route.abort(),
    );
    await open(page, groupPath(longId));
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const width = page.viewportSize()!.width;
    for (const name of ["Delete", "Cancel"]) {
      const box = await confirm.getByRole("button", { name, exact: true }).boundingBox();
      expect((box?.x ?? width) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    }
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await page.unrouteAll({ behavior: "ignoreErrors" });

    const name = `E2E Delete ${stamp}`;
    const id = await makeGroup(page, name);
    await open(page, groupPath(id), heading(name));
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(confirm).toContainText(`Delete “${name}”?`);
    await expect(confirm).toContainText("Members keep their accounts; only the group goes.");
    await page.route(groupWrite(id), (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 500, json: { detail: "E2E delete outage" } })
        : route.fallback(),
    );
    await confirm.getByRole("button", { name: "Delete" }).click();
    await toast(page, /E2E delete outage|Something went wrong/);
    await expect(confirm).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await confirm.getByRole("button", { name: "Delete" }).click();
    await toast(page, "Group deleted");
    made.splice(made.indexOf(id), 1);
    await page.waitForURL((url) => /\/groups\/?$/.test(url.pathname), { timeout: 15_000 });
    await page.getByLabel("Search", { exact: true }).fill(name);
    await expect(page.getByText("No group matches")).toBeVisible({ timeout: 15_000 });
  });

  test("GRP-24 · in User mode a group's page shows its members, read-only", async ({ page }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await dmOf(page);
    const name = `E2E Read ${stamp}`;
    const id = await makeGroup(page, name, [await studentId(page)]);
    await open(page, groupPath(id), heading(name));
    try {
      await adminMode(page, false);
      await expect(memberLink(page, STUDENT)).toBeVisible();
      for (const tool of ["Edit", "Delete", "Remove", "Add All"])
        await expect(page.getByRole("button", { name: tool, exact: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Add a Member" })).toHaveCount(0);
    } finally {
      await adminMode(page, true);
    }
  });

  test(
    "GRP-25 · on a phone the members come first, then Add a Member and Add Many, with emails hidden and only the last crumb",
    { tag: "@phone" },
    async ({ page }) => {
      test.skip(!STUDENT, NO_STUDENT);
      await dmOf(page);
      const name = `E2E Phone ${stamp}`;
      const id = await makeGroup(page, name, [await studentId(page)]);
      await open(page, groupPath(id), heading(name));
      const member = memberLink(page, STUDENT);
      await expect(member).toBeVisible();
      const y = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!.y;
      const members = await y(member);
      const add = await y(page.getByRole("heading", { name: "Add a Member" }));
      const many = await y(page.getByRole("heading", { name: "Add Many" }));
      expect(members).toBeLessThan(add);
      expect(add).toBeLessThan(many);
      if (STUDENT_EMAIL.includes("@")) await expect(member.getByText(STUDENT_EMAIL)).toBeHidden();
      await expect(crumbs(page).getByRole("link", { name: "Groups" })).toBeHidden();
      await expect(crumbs(page).locator("[aria-current='page']")).toContainText(name);
    },
  );

  test("GRP-26 · a group holding someone who has left the platform names them when the admin adds a member, and the members stay", async ({
    page,
  }) => {
    test.skip(!ADMIN, "the admin account in e2e/.env.development");
    const name = `E2E Left ${stamp}`;
    const id = await makeGroup(page, name);
    const GONE = { id: 999_999_901, username: "e2e-gone", first_name: "Gone", last_name: "Member" };
    await page.route(groupRead(id), async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const json = (await res.json()) as { users: object[] };
      await route.fulfill({ response: res, json: { ...json, users: [...json.users, GONE] } });
    });
    // The DM refuses every change while a member has left: answered here, so nothing is written.
    const writes: string[] = [];
    await page.route(groupWrite(id), async (route) => {
      if (route.request().method() !== "PATCH") return route.fallback();
      writes.push(route.request().method());
      await route.fulfill({
        status: 400,
        json: {
          non_field_errors: [
            `User with ID ${GONE.id} does not exist or does not belong to platform ${platformOf(page)}.`,
          ],
        },
      });
    });
    await open(page, groupPath(id), heading(name));
    const panel = addPanel(page);
    await pickUser(page, panel.getByRole("button", { name: "Pick a member" }), ADMIN);
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(
      page,
      "Gone Member is no longer on this platform. Remove them from the group, then try again.",
    );
    expect(writes).toHaveLength(1);
    await expect(memberLink(page, GONE.username)).toBeVisible();
    await expect(memberLink(page, ADMIN)).toHaveCount(0);
  });
});
