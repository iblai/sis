import { test, expect, type Browser, type Page } from "@playwright/test";
import {
  ADMIN,
  STUDENT,
  appHost,
  holdBack,
  open,
  platformOf,
  ready,
  seeded,
  serverError,
  setAdminMode,
  termsAroundToday,
  toast,
} from "../helpers";

/**
 * User Story 9 — manage staff: STF-01 to STF-16, as the test admin. Make Admin and Remove Admin act
 * on the second admin only and put its admin flag back after each test (data-model.md
 * Membership.is_admin); course roles, a deactivated member and the lists the throwaway platform
 * can't produce are simulated (FR-053).
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const ADMIN2 = (process.env.PLAYWRIGHT_ADMIN2_USERNAME || "").split("@")[0];
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const NO_ADMIN2 = "the second admin in e2e/.env.development (PLAYWRIGHT_ADMIN2_*)";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";

const DIRECTORY = /\/api\/core\/platform\/users\//;
const LINKS = /\/api\/core\/users\/platforms\/(\?|$)/;
const ROLE_MEMBERS = /\/instructor\/api\/list_course_role_members/;
const COURSE_METADATA = /\/api\/course_home\/v1\/course_metadata\//;

const WHERE_STAFF =
  "Staff are members of the platform with the admin flag. Invite them here, then make them an admin from their staff page.";
const WHERE_MEMBER =
  "The admin flag is set here or on the platform; the teacher role can’t be changed here. Courses taught are course roles on the learning platform.";
const V1_NOTE =
  "In this version teachers are platform admins; the Teacher role prepares the next one.";
const TEACHER_FIXED = "The teacher role can’t be changed here yet.";
const INVITE_NOTE =
  "They join as a member; once they have, make them an admin from their staff page.";

/** A directory row as the DM lists it. */
const row = (i: number, admin: boolean) => ({
  user_id: 910_000 + i,
  username: `e2e-staff-${i}`,
  email: `e2e-staff-${i}@example.com`,
  name: `E2E Staff ${i}`,
  is_admin: admin,
  is_staff: false,
  added_on: "2099-01-01T00:00:00Z",
});

/** Directory reads without a search answer one page of `count` members. */
async function directoryPage(page: Page, count: number, rows: ReturnType<typeof row>[]) {
  await page.route(DIRECTORY, (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET" || url.searchParams.get("query"))
      return route.fallback();
    const n = Number(url.searchParams.get("page") ?? 1);
    return route.fulfill({
      json: {
        count,
        next_page: n * 25 < count ? n + 1 : null,
        previous_page: n > 1 ? n - 1 : null,
        results: rows,
      },
    });
  });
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

const staffPage = (username: string) => `/staff/${encodeURIComponent(username)}`;
const card = (page: Page, heading: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: heading }) });
const roleValue = (page: Page, label: string) =>
  card(page, "Roles")
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) });

/** Each course's teacher lists answered as `roles` says, by course id; other courses list nobody. */
async function courseRoles(
  page: Page,
  username: string,
  roles: Record<string, "instructor" | "staff">,
) {
  await page.route(ROLE_MEMBERS, (route) => {
    const url = decodeURIComponent(route.request().url());
    const rolename = new URLSearchParams(route.request().postData() ?? "").get("rolename")!;
    const course = Object.keys(roles).find((id) => url.includes(`/courses/${id}/`));
    const users =
      course && roles[course] === rolename ? [{ username, email: `${username}@example.com` }] : [];
    return route.fulfill({ json: { course_id: course ?? "", [rolename]: users } });
  });
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("manage staff — the list", () => {
  test("STF-01 · Staff shows its title, where-tip, description, Invite Staff and a search, from the sidebar, the palette or a staff page's breadcrumb", async ({
    page,
  }) => {
    test.skip(!ADMIN2, NO_ADMIN2);
    await open(page, "/staff", /^Staff\b/);
    await expect(page.getByText("Teachers and administrators of the platform")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_STAFF);
    await expect(page.getByRole("button", { name: "Invite Staff", exact: true })).toBeVisible();
    await expect(page.getByLabel("Search", { exact: true })).toBeVisible();
    await open(page, "/groups", /^Groups\b/);
    await page
      .locator('[data-slot="sidebar"]')
      .first()
      .getByRole("link", { name: "Staff" })
      .click();
    await ready(page, /^Staff\b/);
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("Staff");
    await page.getByRole("option", { name: "Staff", exact: true }).click();
    await ready(page, /^Staff\b/);
    await open(page, staffPage(ADMIN2));
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Staff" })
      .click();
    await page.waitForURL(/\/staff$/, { timeout: 15_000 });
    await ready(page, /^Staff\b/);
  });

  test("STF-02 · the search finds admins and staff by username or email, lists no student, and says when none match", async ({
    page,
  }) => {
    test.skip(!ADMIN || !STUDENT, NO_STUDENT);
    await open(page, "/staff", /^Staff\b/);
    const search = page.getByLabel("Search", { exact: true });
    await search.fill(ADMIN);
    await expect(page.getByRole("row").filter({ hasText: ADMIN }).first()).toBeVisible({
      timeout: 15_000,
    });
    await search.fill(`${ADMIN}@`);
    await expect(page.getByRole("row").filter({ hasText: ADMIN }).first()).toBeVisible({
      timeout: 15_000,
    });
    await search.fill(STUDENT);
    await expect(page.getByText("No staff member matches")).toBeVisible({ timeout: 15_000 });
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No staff member matches")).toBeVisible({ timeout: 15_000 });
  });

  test("STF-03 · each row shows Name linking to the staff page, Email, Role and Joined; none yet and none on this page say so", async ({
    page,
  }) => {
    await directoryPage(page, 3, [
      row(1, true),
      row(2, false),
      { ...row(3, false), is_staff: true },
    ]);
    await open(page, "/staff", /^Staff\b/);
    for (const name of ["Name", "Email", "Role", "Joined"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
    const admin = page.getByRole("row").filter({ hasText: "E2E Staff 1" });
    await expect(admin.getByRole("link", { name: /E2E Staff 1/ })).toHaveAttribute(
      "href",
      /\/staff\/e2e-staff-1$/,
    );
    await expect(admin).toContainText("e2e-staff-1@example.com");
    await expect(admin).toContainText("Admin");
    await expect(page.getByRole("row").filter({ hasText: "E2E Staff 3" })).toContainText("Teacher");
    await expect(page.getByRole("row").filter({ hasText: "E2E Staff 2" })).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await directoryPage(page, 1, [row(4, false)]);
    await page.reload();
    await expect(page.getByText("No staff yet")).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByText(
        "Invite a staff member to the platform; teachers are platform admins in this version.",
      ),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await directoryPage(page, 60, [row(5, false)]);
    await page.reload();
    await expect(page.getByText("No staff on this page")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("No staff yet")).toHaveCount(0);
  });

  test("STF-04 · staff that can't be read say so with the reason", async ({ page }) => {
    await serverError(page, DIRECTORY, "E2E staff outage");
    await open(page, "/staff", /^Staff\b/);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E staff outage")).toBeVisible();
  });

  test("STF-05 · in User mode there is no Invite Staff and ?invite=1 opens nothing; a member lands on home", async ({
    page,
    browser,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await open(page, "/staff", /^Staff\b/);
    try {
      await setAdminMode(page, false);
      await open(page, "/staff", /^Staff\b/);
      await expect(page.getByRole("button", { name: "Invite Staff" })).toHaveCount(0);
      await open(page, "/staff?invite=1", /^Staff\b/);
      await page.waitForTimeout(1_000);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } finally {
      // Admin mode opens the flag's dialog, which hides the switch: leave the flag first.
      await open(page, "/staff", /^Staff\b/);
      await setAdminMode(page, true);
    }
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const home = `/platform/${encodeURIComponent(platformOf(student))}`;
      await student.goto(`${appHost}${home}/staff`);
      await student.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
        timeout: 30_000,
      });
    });
  });

  test("STF-06 · on a phone only Name and Role show", { tag: "@phone" }, async ({ page }) => {
    await directoryPage(page, 1, [row(1, true)]);
    await open(page, "/staff", /^Staff\b/);
    for (const name of ["Name", "Role"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
    for (const name of ["Email", "Joined"])
      await expect(page.getByRole("columnheader", { name, exact: true })).toBeHidden();
  });

  test("STF-07 · Invite Staff, the palette's Create and ?invite=1 open the invitation, saying the invitee joins as a member; closing returns to /staff", async ({
    page,
  }) => {
    const dialog = page.getByRole("dialog");
    const closed = async () => {
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await page.waitForURL(
        (url) => !url.searchParams.has("invite") && url.pathname.endsWith("/staff"),
        {
          timeout: 15_000,
        },
      );
    };
    await open(page, "/staff", /^Staff\b/);
    await page.getByRole("button", { name: "Invite Staff", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("invite") === "1", { timeout: 15_000 });
    await expect(dialog).toContainText(INVITE_NOTE, { timeout: 15_000 });
    await closed();
    await open(page, "/staff?invite=1", { dialog: /./ });
    await expect(dialog).toContainText(INVITE_NOTE);
    await closed();
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("Invite Staff");
    await page.getByRole("option", { name: "Invite Staff" }).click();
    await expect(dialog).toContainText(INVITE_NOTE, { timeout: 30_000 });
    await closed();
  });
});

test.describe("manage staff — a staff member", () => {
  test("STF-08 · a staff member's page shows name, email, the where-tip, breadcrumbs, the admin button and the roles with the teacher notes", async ({
    page,
  }) => {
    test.skip(!ADMIN2, NO_ADMIN2);
    await open(page, staffPage(ADMIN2));
    await expect(page.getByText(new RegExp(`${ADMIN2}@`)).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_MEMBER);
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Staff" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Make|Remove) Admin$/ })).toBeVisible();
    for (const label of ["Platform Admin", "Teacher", "Active", "Joined"])
      await expect(card(page, "Roles").getByText(label, { exact: true })).toBeVisible();
    await expect(page.getByText(V1_NOTE)).toBeVisible();
    await expect(page.getByText(TEACHER_FIXED)).toBeVisible();
    // Not on their own page.
    await open(page, staffPage(ADMIN));
    await expect(page.getByRole("button", { name: /^(Make|Remove) Admin$/ })).toHaveCount(0);
  });

  test.describe("the second admin's flag", () => {
    test.skip(!ADMIN2, NO_ADMIN2);
    test.afterEach(async ({ page }) => {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await open(page, staffPage(ADMIN2));
      const make = page.getByRole("button", { name: "Make Admin", exact: true });
      if (await make.isVisible()) {
        await make.click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Make Admin" }).click();
        await toast(page, "Made a platform admin");
      }
      await expect(page.getByRole("button", { name: "Remove Admin", exact: true })).toBeVisible();
    });

    test("STF-10 · Remove Admin asks, then says No longer a platform admin, and someone without the teacher role lists under Students", async ({
      page,
    }) => {
      await open(page, staffPage(ADMIN2));
      await page.getByRole("button", { name: "Remove Admin", exact: true }).click();
      const confirm = page.getByRole("alertdialog");
      await expect(
        confirm.getByRole("heading", { name: /^Remove .+ as a platform admin\?$/ }),
      ).toBeVisible();
      await expect(confirm).toContainText("They keep their account; only the role goes.");
      await confirm.getByRole("button", { name: "Remove Admin" }).click();
      await toast(page, "No longer a platform admin");
      await expect(roleValue(page, "Platform Admin")).toContainText("No");
      await open(page, "/students", /^Students\b/);
      await page.getByLabel("Search", { exact: true }).fill(ADMIN2);
      await expect(page.getByRole("row").filter({ hasText: ADMIN2 }).first()).toBeVisible({
        timeout: 30_000,
      });
    });

    test("STF-09 · Make Admin asks first, Cancel sends nothing, a refusal says why, and confirming makes them a platform admin", async ({
      page,
    }) => {
      // From a member: the flag comes off first, as STF-10 proves.
      await open(page, staffPage(ADMIN2));
      await page.getByRole("button", { name: "Remove Admin", exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Remove Admin" }).click();
      await toast(page, "No longer a platform admin");
      const make = page.getByRole("button", { name: "Make Admin", exact: true });
      const confirm = page.getByRole("alertdialog");
      const writes: string[] = [];
      page.on("request", (r) => {
        if (LINKS.test(r.url()) && r.method() === "POST") writes.push(r.url());
      });
      await make.click();
      await expect(
        confirm.getByRole("heading", { name: /^Make .+ a platform admin\?$/ }),
      ).toBeVisible();
      await expect(confirm).toContainText("Admins manage the whole school and teach every course");
      await confirm.getByRole("button", { name: "Cancel" }).click();
      await expect(confirm).toHaveCount(0);
      expect(writes).toEqual([]);
      await page.route(LINKS, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 400, json: { detail: "E2E refused the admin flag" } })
          : route.fallback(),
      );
      await make.click();
      await confirm.getByRole("button", { name: "Make Admin" }).click();
      await toast(page, /E2E refused the admin flag/);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await make.click();
      await confirm.getByRole("button", { name: "Make Admin" }).click();
      await toast(page, "Made a platform admin");
      await expect(roleValue(page, "Platform Admin")).toContainText("Yes");
    });
  });

  test("STF-11 · Check Courses shows the loading indicator alone, then each course with a role, current or placed in a past term, as Instructor or Staff; none and a failure say so", async ({
    page,
  }) => {
    test.skip(!ADMIN2 || !seed, NO_ADMIN2);
    test.setTimeout(180_000);
    const ghost = seed!.courseId.replace(/\+[^+]+$/, `+e2e_past_${stamp}`);
    await termsAroundToday(page, ghost, "past");
    await page.route(COURSE_METADATA, (route) =>
      decodeURIComponent(route.request().url()).includes(ghost)
        ? route.fulfill({ json: { title: "E2E Past Course", course_id: ghost } })
        : route.fallback(),
    );
    await courseRoles(page, ADMIN2, { [seed!.courseId]: "instructor", [ghost]: "staff" });
    const release = await holdBack(page, ROLE_MEMBERS);
    await open(page, staffPage(ADMIN2));
    const taught = card(page, "Courses Taught");
    await taught.getByRole("button", { name: "Check Courses" }).click();
    await expect(taught.getByRole("status", { name: "Loading…" })).toBeVisible({ timeout: 30_000 });
    await expect(taught.getByRole("link")).toHaveCount(0);
    release();
    const current = taught.getByRole("listitem").filter({ hasText: seed!.courseName });
    await expect(current).toContainText("Instructor", { timeout: 120_000 });
    await expect(current.getByRole("link")).toHaveAttribute("href", /\/courses\//);
    await expect(taught.getByRole("listitem").filter({ hasText: "E2E Past Course" })).toContainText(
      "Staff",
    );
    // Nobody: no course.
    await page.unroute(ROLE_MEMBERS);
    await courseRoles(page, ADMIN2, {});
    await page.reload();
    await ready(page);
    await card(page, "Courses Taught").getByRole("button", { name: "Check Courses" }).click();
    await expect(card(page, "Courses Taught")).toContainText("Teaches no course", {
      timeout: 120_000,
    });
    // A failed read.
    await page.unroute(ROLE_MEMBERS);
    await serverError(page, ROLE_MEMBERS, "E2E roles outage");
    await page.reload();
    await ready(page);
    await card(page, "Courses Taught").getByRole("button", { name: "Check Courses" }).click();
    await expect(card(page, "Courses Taught")).toContainText("E2E roles outage", {
      timeout: 120_000,
    });
  });

  test("STF-12 · a student's staff page shows Admin No, Teacher No and Make Admin", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await open(page, staffPage(STUDENT));
    await expect(roleValue(page, "Platform Admin")).toContainText("No");
    await expect(roleValue(page, "Teacher")).toContainText("No");
    await expect(page.getByRole("button", { name: "Make Admin", exact: true })).toBeVisible();
  });

  test("STF-13 · an unknown username shows Staff Member Not Found with Back to Staff", async ({
    page,
  }) => {
    await open(page, staffPage(`zz-nobody-${stamp}`), /Staff Member Not Found/);
    await page.getByRole("link", { name: "Back to Staff" }).click();
    await page.waitForURL(/\/staff$/, { timeout: 15_000 });
  });

  test("STF-14 · in User mode a staff page has no role buttons or teacher notes, and Check Courses works", async ({
    page,
  }) => {
    test.skip(!ADMIN2, NO_ADMIN2);
    await courseRoles(page, ADMIN2, {});
    await open(page, staffPage(ADMIN2));
    try {
      await setAdminMode(page, false);
      await open(page, staffPage(ADMIN2));
      await expect(page.getByRole("button", { name: /^(Make|Remove) Admin$/ })).toHaveCount(0);
      await expect(page.getByText(V1_NOTE)).toHaveCount(0);
      await expect(page.getByText(TEACHER_FIXED)).toHaveCount(0);
      await card(page, "Courses Taught").getByRole("button", { name: "Check Courses" }).click();
      await expect(card(page, "Courses Taught")).toContainText("Teaches no course", {
        timeout: 120_000,
      });
    } finally {
      await setAdminMode(page, true);
    }
  });

  test("STF-15 · a deactivated staff member's page opens from a link and shows Active No", async ({
    page,
  }) => {
    test.skip(!ADMIN2, NO_ADMIN2);
    await page.route(LINKS, async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== "GET" || url.searchParams.get("username") !== ADMIN2)
        return route.fallback();
      const res = await route.fetch();
      const links = (await res.json()) as Record<string, unknown>[];
      await route.fulfill({ response: res, json: links.map((l) => ({ ...l, active: false })) });
    });
    await open(page, staffPage(ADMIN2));
    await expect(roleValue(page, "Active")).toContainText("No");
  });

  test("STF-16 · on a phone the two cards stack", { tag: "@phone" }, async ({ page }) => {
    test.skip(!ADMIN2, NO_ADMIN2);
    await open(page, staffPage(ADMIN2));
    const roles = await card(page, "Roles").boundingBox();
    const taught = await card(page, "Courses Taught").boundingBox();
    expect(Math.abs(roles!.x - taught!.x), "the cards start on one line").toBeLessThan(1);
    expect(taught!.y, "Courses Taught sits below Roles").toBeGreaterThanOrEqual(
      roles!.y + roles!.height,
    );
  });
});
