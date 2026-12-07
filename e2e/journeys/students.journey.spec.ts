import { test, expect, type Browser, type Page } from "@playwright/test";
import {
  ADMIN,
  STUDENT,
  appHost,
  holdBack,
  open,
  operatorOff,
  pickUser,
  platformOf,
  refuse,
  seeded,
  serverError,
  setAdminMode,
  termsAroundToday,
  toast,
} from "../helpers";

/**
 * User Story 4 — keep student records: STU-01 to STU-53, as the test admin on the test student.
 * Only the test student is written to, and every change is undone; states the throwaway platform
 * can't produce are simulated (FR-053). An invitation sent in STU-11 stays on the throwaway platform
 * (FR-052).
 */
const stamp = Date.now().toString(36);
const seed = seeded();
/** The platform's org, read off the seeded course: a simulated enrollment must be this platform's (D-46). */
const ORG = seed?.courseId.match(/^course-v1:([^+]+)\+/)?.[1] ?? "";
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const DIRECTORY = /\/api\/core\/platform\/users\//;
const INVITATIONS = /\/api\/catalog\/invitations\/platform\//;
const IMPORT = /\/instructor\/api\/register_and_enroll_students/;
const COURSE_SEARCH = /\/api\/search\/global\//;

/** A directory row as the DM lists it. */
const member = (i: number, staff = false) => ({
  user_id: 900_000 + i,
  username: `e2e-dir-${i}`,
  email: `e2e-dir-${i}@example.com`,
  name: `E2E Directory ${i}`,
  is_admin: staff,
  is_staff: false,
  added_on: "2099-01-01T00:00:00Z",
});

/** Directory reads without a search answer one page of `count` members. */
async function directoryPage(page: Page, count: number, rows: ReturnType<typeof member>[]) {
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

const importDialog = (page: Page) => page.getByRole("dialog", { name: "Import Students" });

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("keep student records — the directory", () => {
  test("STU-01 · Students waits for the directory and the invitations, then shows its title, tip, actions and search, from the sidebar or a record", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const release = await holdBack(page, INVITATIONS);
    await page.goto(`${appHost}/students`);
    await expect(page.getByRole("status", { name: "Loading…" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Students\b/ })).toHaveCount(0);
    release();
    await expect(page.getByRole("heading", { level: 1, name: /^Students\b/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      page.getByText("Every member of the platform the directory lists as a student"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Import CSV" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Invite Student" })).toBeVisible();
    await expect(page.getByLabel("Search", { exact: true })).toBeVisible();
    // A record's breadcrumb leads back.
    await open(page, `/students/${encodeURIComponent(STUDENT)}`);
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Students" })
      .click();
    await page.waitForURL(/\/students$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Students\b/ })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("STU-02 · the search finds students by username or email from page 1, and says when none match, staff included", async ({
    page,
  }) => {
    test.skip(!STUDENT || !ADMIN, NO_STUDENT);
    await open(page, "/students", /^Students\b/);
    const search = page.getByLabel("Search", { exact: true });
    await expect(search).toHaveAttribute("placeholder", "Search by username or email…");
    await search.fill(STUDENT);
    await expect(
      page.getByRole("row").getByRole("link").filter({ hasText: /\S/ }).first(),
    ).toHaveAttribute("href", new RegExp(`/students/${STUDENT}$`), { timeout: 15_000 });
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No student matches")).toBeVisible({ timeout: 15_000 });
    // The admin is staff, never a student.
    await search.fill(ADMIN);
    await expect(page.getByText("No student matches")).toBeVisible({ timeout: 15_000 });
  });

  test("STU-03 · with no students the empty state invites a student, or importing existing members into a course; a page other members fill says so", async ({
    page,
  }) => {
    await directoryPage(page, 0, []);
    await open(page, "/students", /^Students\b/);
    await expect(page.getByText("No students yet")).toBeVisible();
    await expect(page.getByText(/invite a student/i)).toBeVisible();
    await expect(page.getByText(/existing members into a course/i)).toBeVisible();
    // Later pages may hold students: never "yet" (D-104).
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await directoryPage(page, 30, [member(1, true), member(2, true)]);
    await page.reload();
    await expect(page.getByText("No students on this page")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("No students yet")).toHaveCount(0);
  });

  test('STU-04 · each row shows the name linking to the record, the email and the joined date, "—" when unknown', async ({
    page,
  }) => {
    await directoryPage(page, 2, [
      member(1),
      { ...member(2), added_on: null as unknown as string },
    ]);
    await open(page, "/students", /^Students\b/);
    const first = page.getByRole("row").filter({ hasText: "E2E Directory 1" });
    await expect(first.getByRole("link", { name: /E2E Directory 1/ })).toHaveAttribute(
      "href",
      /\/students\/e2e-dir-1$/,
    );
    await expect(first).toContainText("e2e-dir-1@example.com");
    await expect(first).toContainText(/2099|Jan/);
    await expect(page.getByRole("row").filter({ hasText: "E2E Directory 2" })).toContainText("—");
  });

  test("STU-05 · a directory longer than a page pages by its 25 members and counts members, a single page counts its students", async ({
    page,
  }) => {
    const rows = [
      ...Array.from({ length: 20 }, (_, i) => member(i)),
      ...[20, 21, 22, 23, 24].map((i) => member(i, true)),
    ];
    await directoryPage(page, 60, rows);
    await open(page, "/students", /^Students\b/);
    await expect(page.getByText("1–25 of 60 members")).toBeVisible();
    await expect(page.getByText("Page 1 of 3")).toBeVisible();
    await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeEnabled();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await directoryPage(page, 3, [member(1), member(2), member(3, true)]);
    await page.reload();
    await expect(page.getByText("1–2 of 2 students")).toBeVisible({ timeout: 60_000 });
  });

  test("STU-06 · an unreadable directory says so with its reason, and the pager doesn't claim no students", async ({
    page,
  }) => {
    await serverError(page, DIRECTORY, "E2E directory outage");
    await open(page, "/students", /^Students\b/);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E directory outage")).toBeVisible();
    await expect(page.getByRole("button", { name: "Try Again" })).toBeVisible();
    await expect(page.getByText(/No students/)).toHaveCount(0);
  });

  test("STU-07 · in User mode the list and search work with no write or tip, and the address flags wait for Admin mode", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await open(page, "/students", /^Students\b/);
    try {
      await setAdminMode(page, false);
      await open(page, "/students", /^Students\b/);
      await page.getByLabel("Search", { exact: true }).fill(STUDENT);
      await expect(page.getByRole("row").getByRole("link").first()).toBeVisible({
        timeout: 15_000,
      });
      for (const name of ["Import CSV", "Invite Student", "Where does this come from?"])
        await expect(page.getByRole("button", { name })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /pending invitation/ })).toHaveCount(0);
      for (const flag of ["invite", "import"]) {
        await open(page, `/students?${flag}=1`, /^Students\b/);
        await page.waitForTimeout(1_000);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(new URL(page.url()).searchParams.get(flag)).toBe("1");
      }
      // The dialog opens at once and hides the switch, so no check on the switch here.
      await page.getByRole("switch", { name: "Admin Mode" }).click();
      await expect(importDialog(page)).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press("Escape");
      await expect(importDialog(page)).toBeHidden();
    } finally {
      await page.keyboard.press("Escape");
      await setAdminMode(page, true);
    }
  });

  test("STU-08 · a member opening any students address but their own record lands home", async ({
    browser,
  }) => {
    test.skip(!STUDENT || !ADMIN, NO_STUDENT);
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const home = `/platform/${encodeURIComponent(platformOf(student))}`;
      for (const path of ["/students", `/students/${encodeURIComponent(ADMIN)}`]) {
        await student.goto(`${appHost}${home}${path}`);
        await student.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
          timeout: 30_000,
        });
      }
    });
  });

  test(
    "STU-09 · on a phone only names show, the actions wrap and the table scrolls inside its frame",
    { tag: "@phone" },
    async ({ page }) => {
      await directoryPage(page, 2, [member(1), member(2)]);
      await open(page, "/students", /^Students\b/);
      const first = page.getByRole("row").filter({ hasText: "E2E Directory 1" });
      await expect(first.getByRole("link", { name: /E2E Directory 1/ })).toBeVisible();
      await expect(first.getByText("e2e-dir-1@example.com")).toBeHidden();
      await expect(page.getByRole("button", { name: "Invite Student" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    },
  );

  test("STU-10 · a reload returns the list to page 1 with no search, and reopens a dialog its address names", async ({
    page,
  }) => {
    await open(page, "/students", /^Students\b/);
    await page.getByLabel("Search", { exact: true }).fill(`zz-${stamp}`);
    await page.reload();
    await expect(page.getByLabel("Search", { exact: true })).toHaveValue("", { timeout: 60_000 });
    await open(page, "/students?import=1", { dialog: "Import Students" });
    await page.reload();
    await expect(importDialog(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press("Escape");
    await open(page, "/students?invite=1", { dialog: /invite/i });
    await page.reload();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press("Escape");
  });
});

test.describe("keep student records — invitations", () => {
  test("STU-11 · Invite Student opens the invitation over the list, lists an invitation sent by email, and closing returns to the list", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, "/students", /^Students\b/);
    await page.getByRole("button", { name: "Invite Student", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("invite") === "1", { timeout: 15_000 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    const email = `e2e-inv-${stamp}@example.com`;
    await dialog.getByRole("textbox").first().fill(email);
    await dialog
      .getByRole("button", { name: /invite|send/i })
      .first()
      .click();
    await expect(dialog.getByText(email)).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await page.waitForURL((url) => !url.searchParams.has("invite"), { timeout: 15_000 });
    await expect(dialog).toHaveCount(0);
  });

  test("STU-12 · the pending banner shows the first three addresses, opens the read-only list, counts a new invitation at once and reads 50+ past 50", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const pending = Array.from({ length: 51 }, (_, i) => ({
      id: i + 1,
      email: `e2e-pending-${i}@example.com`,
      active: true,
      started: false,
    }));
    await page.route(INVITATIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { count: 51, next_page: 2, previous_page: null, results: pending.slice(0, 50) },
          })
        : route.fallback(),
    );
    await open(page, "/students", /^Students\b/);
    const banner = page.getByRole("button", { name: /pending invitation/ });
    await expect(banner).toContainText("50+ pending invitations");
    for (const i of [0, 1, 2]) await expect(banner).toContainText(`e2e-pending-${i}@example.com`);
    await expect(banner).not.toContainText("e2e-pending-3@example.com");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    // A new invitation counts without a reload.
    await page.route(INVITATIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { count: 2, next_page: null, previous_page: null, results: pending.slice(0, 2) },
          })
        : route.fallback(),
    );
    await page.reload();
    await expect(banner).toContainText("2 pending invitations", { timeout: 60_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(INVITATIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { count: 3, next_page: null, previous_page: null, results: pending.slice(0, 3) },
          })
        : route.fallback(),
    );
    await page.getByRole("button", { name: "Invite Student", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(banner).toContainText("3 pending invitations", { timeout: 15_000 });
    await banner.click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("dialog").getByRole("button", { name: /revoke/i })).toHaveCount(0);
    await page.keyboard.press("Escape");
  });

  test("STU-13 · unreadable invitations say so instead of disappearing", async ({ page }) => {
    await serverError(page, INVITATIONS, "E2E invitations outage");
    await open(page, "/students", /^Students\b/);
    await expect(page.getByText("Couldn’t load the pending invitations.")).toBeVisible();
  });

  test("STU-14 · the footer's Invites opens the same invitation dialog", async ({ page }) => {
    await open(page, "/students", /^Students\b/);
    await page.getByRole("button", { name: "Invite Student", exact: true }).click();
    const fromPage = await page.getByRole("dialog").getByRole("heading").first().textContent();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .locator('[data-slot="sidebar"]')
      .first()
      .getByRole("button", { name: "Invites", exact: true })
      .click();
    await expect(page.getByRole("dialog").getByRole("heading").first()).toHaveText(fromPage!, {
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");
  });
});

test.describe("keep student records — import", () => {
  test("STU-15 · Import CSV opens the import with its description, the course picker, the rows and a file, and an unreadable course list says so", async ({
    page,
  }) => {
    await open(page, "/students", /^Students\b/);
    await page.getByRole("button", { name: "Import CSV" }).click();
    const dialog = importDialog(page);
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toContainText(
      "One line per student: email, username, name, country. Everyone in the file needs an account on the platform already: invite new students first.",
    );
    await expect(dialog.getByText("Into Course")).toBeVisible();
    await expect(dialog.getByLabel("CSV Rows")).toBeVisible();
    await expect(dialog.getByLabel("Or Pick a CSV File")).toBeVisible();
    await page.keyboard.press("Escape");
    await serverError(page, COURSE_SEARCH, "E2E course search outage");
    await open(page, "/students?import=1", { dialog: "Import Students" });
    await expect(importDialog(page).getByText("Couldn’t load the courses.")).toBeVisible({
      timeout: 30_000,
    });
    await importDialog(page).getByLabel("CSV Rows").fill(`a@example.com,a,A,US`);
    await expect(importDialog(page).getByRole("button", { name: /^Import \d/ })).toBeDisabled();
  });

  test("STU-16 · the preview reads headers in any order, quotes and blank lines, fills a blank username and name, and names the first five bad lines", async ({
    page,
  }) => {
    await open(page, "/students?import=1", { dialog: "Import Students" });
    const csv = importDialog(page).getByLabel("CSV Rows");
    await csv.fill(
      `name,email,country,username\n"Lovelace, Ada",ada-${stamp}@example.com,GB,\n\n"Say ""hi""",hi-${stamp}@example.com,US,hi-${stamp}`,
    );
    await expect(importDialog(page).getByText("2 rows ready, 0 with errors")).toBeVisible();
    await csv.fill(Array.from({ length: 7 }, (_, i) => `bad-${i},,,`).join("\n"));
    await expect(importDialog(page).getByText("0 rows ready, 7 with errors")).toBeVisible();
    // The first five bad lines, each with its reason (D-111); the rows themselves sit in the box.
    const bad = importDialog(page).getByText(/^1: bad-0 — not an email address/);
    await expect(bad).toContainText("5: bad-4 — not an email address");
    await expect(bad).not.toContainText("bad-5");
    await csv.fill(",nobody,Nobody,");
    await expect(
      importDialog(page).getByText("1: no email address", { exact: true }),
    ).toBeVisible();
  });

  test("STU-17 · an import lists what the learning platform said and counts only the rows imported", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await page.route(IMPORT, (route) =>
      route.fulfill({
        json: {
          general_errors: [],
          row_errors: [
            { username: "e2e-bad", email: "e2e-bad@example.com", response: "E2E refused row" },
          ],
          warnings: [
            { username: "e2e-warn", email: "e2e-warn@example.com", response: "E2E warning" },
          ],
        },
      }),
    );
    await open(page, "/students?import=1", { dialog: "Import Students" });
    const dialog = importDialog(page);
    await dialog.locator("#import-section").click();
    await page.locator("[cmdk-input]").fill(seed!.courseName);
    await page.locator("[cmdk-input]").press("Enter");
    await dialog
      .getByLabel("CSV Rows")
      .fill("e2e-ok@example.com,e2e-ok,E2E Ok,US\ne2e-bad@example.com,e2e-bad,E2E Bad,US");
    await dialog.getByRole("button", { name: "Import 2 Students" }).click();
    await toast(page, "1 student imported, 1 refused");
    await expect(dialog.getByText("What the Learning Platform Said")).toBeVisible();
    await expect(dialog).toContainText("E2E refused row");
    await expect(dialog).toContainText("E2E warning");
    // Only the refused row stays, so Import resends just that (D-96).
    const refused = "e2e-bad@example.com,e2e-bad,E2E Bad,US";
    await expect(dialog.getByLabel("CSV Rows")).toHaveValue(refused);
    // A whole file refused imports nobody and keeps its rows.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(IMPORT, (route) =>
      route.fulfill({
        json: { general_errors: [{ response: "E2E file refused" }], row_errors: [], warnings: [] },
      }),
    );
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await expect(dialog).toContainText("E2E file refused");
    await toast(page, "0 students imported, 1 refused");
    await expect(dialog.getByLabel("CSV Rows")).toHaveValue(refused);
    // Once every row went in, nothing is left and Import is unavailable.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(IMPORT, (route) =>
      route.fulfill({ json: { general_errors: [], row_errors: [], warnings: [] } }),
    );
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await toast(page, "1 student imported, 0 refused");
    await expect(dialog.getByLabel("CSV Rows")).toHaveValue("");
    await expect(dialog.getByRole("button", { name: /^Import \d/ })).toBeDisabled();
  });

  test("STU-18 · a file refused for a non-member, or for automated sign-ups or course-staff rights off, says why", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await page.route(IMPORT, (route) =>
      route.fulfill({ status: 403, json: { detail: "User not on this platform." } }),
    );
    await open(page, "/students?import=1", { dialog: "Import Students" });
    const dialog = importDialog(page);
    await dialog.locator("#import-section").click();
    await page.locator("[cmdk-input]").fill(seed!.courseName);
    await page.locator("[cmdk-input]").press("Enter");
    await dialog.getByLabel("CSV Rows").fill("e2e-new@example.com,e2e-new,E2E New,US");
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await toast(page, /isn’t a member of the platform.*invite them first/i);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await operatorOff(page, "automatedSignups");
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await toast(page, /automated sign-ups or course-staff rights/i);
  });

  test("STU-19 · cancelling or Escape clears the text, the result and the course, and returns to the list", async ({
    page,
  }) => {
    await open(page, "/students?import=1", { dialog: "Import Students" });
    await importDialog(page).getByLabel("CSV Rows").fill("x@example.com,x,X,US");
    await importDialog(page).getByRole("button", { name: "Cancel" }).click();
    await page.waitForURL((url) => !url.searchParams.has("import"), { timeout: 15_000 });
    await page.getByRole("button", { name: "Import CSV" }).click();
    await expect(importDialog(page).getByLabel("CSV Rows")).toHaveValue("");
    await page.keyboard.press("Escape");
    await page.waitForURL((url) => !url.searchParams.has("import"), { timeout: 15_000 });
  });
});

const record = (tab = "") => `/students/${encodeURIComponent(STUDENT)}${tab ? `?tab=${tab}` : ""}`;
const DEMOGRAPHICS = /\/demographics\/$/;
/** The DM's record with one custom field set: it reads custom fields back as a `{slug, value}` list. */
const withField = (
  body: { custom_fields?: { slug: string; value?: unknown }[] },
  slug: string,
  value: unknown,
) => ({
  ...body,
  custom_fields: [...(body.custom_fields ?? []).filter((f) => f.slug !== slug), { slug, value }],
});
const FIELDS = /\/demographics\/fields\/(\?|$)/;
const ENROLLMENTS = /\/api\/enrollment\/v1\/enrollment/;
const COURSE_INVITATIONS = /\/api\/catalog\/invitations\/course\//;
const ASSERTIONS = /\/api\/credentials\/orgs\/[^/]+\/users\/[^/]+\/assertions\//;
const LAST_ACCESS = /\/api\/perlearner\/orgs\/[^/]+\/users\/[^/]+\/last-access/;

test.describe("keep student records — the record", () => {
  test.skip(!STUDENT, NO_STUDENT);

  test("STU-20 · a record heads with the name, email, tip and Deactivate over six tabs that follow the address and keep unsaved Record changes", async ({
    page,
  }) => {
    await open(page, record());
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Students" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Deactivate", exact: true })).toBeVisible();
    await expect(page.getByText(`${STUDENT}@example.com`).first()).toBeVisible();
    for (const tab of ["Overview", "Record", "Enrollment", "Grades", "Credentials", "Guardians"])
      await expect(page.getByRole("tab", { name: tab, exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Grades", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("tab") === "grades", { timeout: 15_000 });
    await page.reload();
    await expect(page.getByRole("tab", { name: "Grades", selected: true })).toBeVisible({
      timeout: 60_000,
    });
    // An unsaved Record change survives a tab switch (D-38), and a reload drops it.
    await page.getByRole("tab", { name: "Record", exact: true }).click();
    const homeroom = page.locator("#custom-homeroom");
    await expect(homeroom).toBeVisible({ timeout: 30_000 });
    const stored = await homeroom.inputValue();
    await homeroom.fill(`Unsaved ${stamp}`);
    await page.getByRole("tab", { name: "Overview", exact: true }).click();
    await page.getByRole("tab", { name: "Record", exact: true }).click();
    await expect(homeroom).toHaveValue(`Unsaved ${stamp}`);
    await page.reload();
    await expect(page.locator("#custom-homeroom")).toHaveValue(stored, { timeout: 60_000 });
  });

  test("STU-21 · in Admin mode an admin's or staff member's username opens their staff page; in User mode an admin's Details is their own record", async ({
    page,
  }) => {
    test.skip(!ADMIN, "the admin account in e2e/.env.development");
    await open(page, `/students/${encodeURIComponent(ADMIN)}`, /./);
    await page.waitForURL((url) => url.pathname.endsWith(`/staff/${encodeURIComponent(ADMIN)}`), {
      timeout: 30_000,
    });
    try {
      await setAdminMode(page, false);
      await page
        .locator('[data-slot="sidebar"]')
        .first()
        .getByRole("link", { name: "Details", exact: true })
        .or(
          page
            .locator('[data-slot="sidebar"]')
            .first()
            .getByRole("button", { name: "Details", exact: true }),
        )
        .first()
        .click();
      await page.waitForURL(
        (url) => url.pathname.endsWith(`/students/${encodeURIComponent(ADMIN)}`),
        {
          timeout: 30_000,
        },
      );
      await page.waitForTimeout(1_500);
      expect(new URL(page.url()).pathname).toMatch(
        new RegExp(`/students/${encodeURIComponent(ADMIN)}$`),
      );
    } finally {
      await setAdminMode(page, true);
    }
  });

  test('STU-22 · an unknown username is "Student Not Found" with Back to Students and nothing else asked', async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on("request", (r) => asked.push(r.url()));
    await open(page, `/students/zz-nobody-${stamp}`, /Student Not Found/);
    await expect(page.getByRole("link", { name: /Students/ }).last()).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    expect(
      asked.filter((u) => /progress|enrollment\/v1|assertions|watched-groups/.test(u)),
    ).toEqual([]);
  });

  test("STU-23 · a record that can't be read for another reason shows the username with the reason", async ({
    page,
  }) => {
    // Only the record's own read; the membership list the shell needs answers as usual.
    await page.route(/\/api\/core\/users\/platforms\/\?/, (route) =>
      new URL(route.request().url()).searchParams.get("platform_key")
        ? route.fulfill({ status: 500, json: { detail: "E2E membership outage" } })
        : route.fallback(),
    );
    await open(page, record(), new RegExp(STUDENT));
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E membership outage")).toBeVisible();
  });

  test("STU-24 · in User mode another student's record is read-only with five tabs, no Deactivate, under Students in the trail", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    try {
      await setAdminMode(page, false);
      await open(page, record());
      await expect(page.getByRole("tab")).toHaveCount(5);
      await expect(page.getByRole("tab", { name: "Guardians" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Deactivate", exact: true })).toHaveCount(0);
      const trail = page.getByRole("navigation", { name: "Breadcrumb" });
      await expect(trail.getByRole("link", { name: "Students" })).toHaveAttribute(
        "href",
        /\/students$/,
      );
      await expect(trail.locator("[aria-current='page']")).not.toHaveText("Details");
    } finally {
      await setAdminMode(page, true);
    }
  });

  test(
    "STU-25 · on a phone the record's actions and tabs wrap and nothing scrolls sideways",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, record());
      await expect(page.getByRole("tab", { name: "Guardians", exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    },
  );

  test("STU-26 · Deactivate explains itself, Cancel sends nothing, and confirming deactivates the membership", async ({
    page,
  }) => {
    await open(page, record());
    const posted: string[] = [];
    page.on(
      "request",
      (r) => r.method() === "POST" && /users\/platforms/.test(r.url()) && posted.push(r.url()),
    );
    await page.getByRole("button", { name: "Deactivate", exact: true }).click();
    const confirm = page.getByRole("alertdialog", { name: "Deactivate this membership?" });
    await expect(confirm).toContainText("cannot sign in");
    await expect(confirm).toContainText("Withdrawn");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toHaveCount(0);
    expect(posted).toEqual([]);
    try {
      await page.getByRole("button", { name: "Deactivate", exact: true }).click();
      await page
        .getByRole("alertdialog", { name: "Deactivate this membership?" })
        .getByRole("button", { name: "Deactivate" })
        .click();
      await toast(page, "Membership deactivated");
      await expect(page.getByRole("button", { name: "Reactivate", exact: true })).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText("Inactive", { exact: true }).first()).toBeVisible();
    } finally {
      const reactivate = page.getByRole("button", { name: "Reactivate", exact: true });
      if (await reactivate.isVisible().catch(() => false)) {
        await reactivate.click();
        await toast(page, "Membership reactivated");
      }
    }
  });

  test("STU-27 · Reactivate brings the membership back, and a refusal of either change says why", async ({
    page,
  }) => {
    await open(page, record());
    try {
      await page.getByRole("button", { name: "Deactivate", exact: true }).click();
      await page
        .getByRole("alertdialog", { name: "Deactivate this membership?" })
        .getByRole("button", { name: "Deactivate" })
        .click();
      await toast(page, "Membership deactivated");
      await refuse(page, /\/api\/core\/users\/platforms\/$/, "E2E refused the change");
      await page.getByRole("button", { name: "Reactivate", exact: true }).click();
      await toast(page, /permission|E2E refused the change/);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    } finally {
      const reactivate = page.getByRole("button", { name: "Reactivate", exact: true });
      if (await reactivate.isVisible().catch(() => false)) {
        await reactivate.click();
        await toast(page, "Membership reactivated");
      }
    }
  });

  test("STU-28 · a deactivated member leaves the directory, the pickers and the palette, and their record still opens from a link", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, record());
    try {
      await page.getByRole("button", { name: "Deactivate", exact: true }).click();
      await page
        .getByRole("alertdialog", { name: "Deactivate this membership?" })
        .getByRole("button", { name: "Deactivate" })
        .click();
      await toast(page, "Membership deactivated");
      await open(page, "/students", /^Students\b/);
      await page.getByLabel("Search", { exact: true }).fill(STUDENT);
      await expect(page.getByText("No student matches")).toBeVisible({ timeout: 15_000 });
      await open(page, record());
      await expect(page.getByText("Inactive", { exact: true }).first()).toBeVisible();
      await expect(page.getByRole("button", { name: "Reactivate", exact: true })).toBeVisible();
      // The platform refuses the record's values meanwhile, and the SIS says why, not "no permission" (D-128).
      const why = "Unreadable while this student is deactivated: reactivate them to read it.";
      await expect(page.getByRole("tabpanel", { name: "Overview" }).getByText(why)).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole("tab", { name: "Record", exact: true }).click();
      await expect(page.getByRole("tabpanel", { name: "Record" }).getByText(why)).toBeVisible();
      await expect(page.getByText("You don’t have permission to do that")).toHaveCount(0);
    } finally {
      const reactivate = page.getByRole("button", { name: "Reactivate", exact: true });
      if (await reactivate.isVisible().catch(() => false)) {
        await reactivate.click();
        await toast(page, "Membership reactivated");
      }
    }
  });

  test("STU-29 · Overview summarises the membership and the school record, and the courses and contacts", async ({
    page,
  }) => {
    await open(page, record());
    const summary = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Summary" }) });
    for (const label of [
      "Student ID",
      "Grade Level",
      "Enrollment Status",
      "Homeroom",
      "Date of Birth",
      "Joined",
      "Last Access",
    ])
      await expect(summary.getByText(label, { exact: true })).toBeVisible();
    await expect(summary.getByText("Active", { exact: true }).first()).toBeVisible();
    const contacts = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Courses and Contacts" }) });
    for (const label of [
      "Guardian Name",
      "Guardian Phone",
      "Emergency Contact Name",
      "Emergency Contact Phone",
    ])
      await expect(contacts.getByText(label, { exact: true })).toBeVisible();
  });

  test("STU-30 · a failed read behind Overview names its part instead of a dash or a zero", async ({
    page,
  }) => {
    await serverError(page, ENROLLMENTS, "E2E enrollments outage");
    await serverError(page, LAST_ACCESS, "E2E analytics outage");
    await open(page, record());
    await expect(page.getByText("Couldn’t load the courses")).toBeVisible();
    await expect(page.getByText("Couldn’t load the last access")).toBeVisible();
  });
});

/** The platform's field definitions answered with `edit` applied. */
async function editFields(page: Page, edit: (fields: Record<string, unknown>[]) => unknown) {
  await page.route(FIELDS, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const body = await res.json();
    const list = Array.isArray(body) ? body : (body.results ?? []);
    await route.fulfill({ response: res, json: edit(list) });
  });
}

test.describe("keep student records — Record", () => {
  test.skip(!STUDENT, NO_STUDENT);

  test("STU-31 · the Record tab says the student reads it too and shows Personal and School Record above Save, a required choice offering no None", async ({
    page,
  }) => {
    await open(page, record("record"));
    await expect(
      page.getByText("The student can read this record too — nothing here is hidden from them."),
    ).toBeVisible();
    for (const label of [
      "Date of Birth",
      "Sex",
      "Primary Language",
      "Nationality",
      "Country of Residence",
    ])
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    await expect(page.locator("#custom-grade_level")).toBeVisible();
    const status = page.locator("#custom-enrollment_status");
    await status.click();
    await expect(page.getByRole("listbox").getByRole("option").first()).toBeVisible();
    await expect(page.getByRole("listbox").getByRole("option", { name: "None" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  });

  test("STU-32 · a saved change survives a reload, and untouched fields keep their values, another admin's change to them included", async ({
    page,
  }) => {
    await open(page, record("record"));
    const homeroom = page.locator("#custom-homeroom");
    const id = page.locator("#custom-student_id");
    const before = { homeroom: await homeroom.inputValue(), id: await id.inputValue() };
    try {
      // Text is saved trimmed at both ends (D-93).
      await homeroom.fill(`   Room ${stamp}   `);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Record saved");
      await page.reload();
      await expect(page.locator("#custom-homeroom")).toHaveValue(`Room ${stamp}`, {
        timeout: 60_000,
      });
      await expect(page.locator("#custom-student_id")).toHaveValue(before.id);
    } finally {
      await page.locator("#custom-homeroom").fill(before.homeroom);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Record saved");
    }
    // Another admin changed Student ID after this page read the record: the save reads it again
    // and writes only this admin's change (D-119). Simulated; nothing reaches the platform.
    let sent = null as { custom_fields?: Record<string, unknown> } | null;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(DEMOGRAPHICS, async (route) => {
      const req = route.request();
      if (req.method() === "PUT") {
        sent = req.postDataJSON();
        return route.fulfill({ json: sent });
      }
      if (req.method() !== "GET") return route.fallback();
      await held;
      const res = await route.fetch();
      const body = await res.json();
      return route.fulfill({
        response: res,
        json: withField(body, "student_id", `E2E-${stamp}`),
      });
    });
    await page.locator("#custom-homeroom").fill(`Room ${stamp} 2`);
    const saveButton = page.getByRole("button", { name: "Save", exact: true });
    await saveButton.click();
    // Save waits through the fresh read too, so a second click sends nothing (FR-063).
    await expect(saveButton).toBeDisabled();
    release();
    await toast(page, "Record saved");
    expect(sent!.custom_fields?.student_id).toBe(`E2E-${stamp}`);
    expect(sent!.custom_fields?.homeroom).toBe(`Room ${stamp} 2`);
  });

  test("STU-33 · a required field left empty or a value the platform refuses is named, with the reason, and nothing is saved", async ({
    page,
  }) => {
    const puts: string[] = [];
    await page.route(DEMOGRAPHICS, (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      puts.push(route.request().url());
      return route.fulfill({
        status: 400,
        json: {
          error: "Validation failed",
          details: { enrollment_status: "Field ’enrollment_status’ is required." },
        },
      });
    });
    await open(page, record("record"));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Enrollment Status is required.");
    // A required field left empty is named before anything is sent.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await editFields(page, (fields) =>
      fields.map((f) => (f.slug === "homeroom" ? { ...f, required: true } : f)),
    );
    await page.route(DEMOGRAPHICS, (route) =>
      route.request().method() === "PUT" ? (puts.push("sent"), route.abort()) : route.fallback(),
    );
    await page.reload();
    // A field holding only spaces is empty too (D-93).
    for (const value of ["   ", ""]) {
      await page.locator("#custom-homeroom").fill(value);
      puts.length = 0;
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Homeroom is required.");
      expect(puts).toEqual([]);
    }
  });

  test("STU-34 · with no Student Fields the record links to Setup, and unreadable definitions leave Save unavailable", async ({
    page,
  }) => {
    await editFields(page, () => []);
    await open(page, record("record"));
    await expect(
      page.getByText("No school record fields yet — add them under Setup → Student Fields."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Setup → Student Fields" })).toHaveAttribute(
      "href",
      /\/setup\?tab=fields$/,
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await serverError(page, FIELDS, "E2E fields outage");
    await page.reload();
    await expect(page.getByText("E2E fields outage")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  });

  test("STU-35 · the first save of a Country of Residence on a platform without the field creates it, then saves the record", async ({
    page,
  }) => {
    const order: string[] = [];
    await editFields(page, (fields) => fields.filter((f) => f.slug !== "country_of_residence"));
    await page.route(FIELDS, (route) =>
      route.request().method() === "POST"
        ? (order.push("field"),
          route.fulfill({ status: 201, json: { slug: "country_of_residence" } }))
        : route.fallback(),
    );
    await page.route(DEMOGRAPHICS, async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      order.push("record");
      const res = await route.fetch({ method: "GET" });
      return route.fulfill({ response: res });
    });
    await open(page, record("record"));
    await page.locator("#custom-country_of_residence").click();
    await page.getByRole("listbox").getByRole("option", { name: "Canada" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Record saved");
    expect(order).toEqual(["field", "record"]);
  });

  test("STU-36 · a grade level missing from the Grade Level field's choices brings its choices in line with Setup before the save", async ({
    page,
  }) => {
    let patched: unknown = null;
    await editFields(page, (fields) =>
      fields.map((f) => (f.slug === "grade_level" ? { ...f, choices: ["E2E Old Level"] } : f)),
    );
    await page.route(/\/demographics\/fields\/grade_level\//, (route) => {
      patched = route.request().postDataJSON();
      return route.fulfill({ json: {} });
    });
    await page.route(DEMOGRAPHICS, async (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ response: await route.fetch({ method: "GET" }) })
        : route.fallback(),
    );
    await open(page, record("record"));
    const level = page.locator("#custom-grade_level");
    await level.click();
    await page.getByRole("listbox").getByRole("option").first().click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Record saved");
    expect((patched as { choices?: string[] } | null)?.choices?.length).toBeGreaterThan(0);
    // A record holding a level Setup no longer lists keeps it, and its other changes save: the
    // level stays among the choices the save writes (D-127). Simulated; nothing reaches the platform.
    patched = null;
    await editFields(page, (fields) =>
      fields.map((f) => (f.slug === "grade_level" ? { ...f, choices: ["E2E Grade"] } : f)),
    );
    await page.unroute(DEMOGRAPHICS);
    await page.route(DEMOGRAPHICS, async (route) => {
      const req = route.request();
      if (req.method() === "PUT") return route.fulfill({ json: req.postDataJSON() });
      const res = await route.fetch();
      const body = await res.json();
      return route.fulfill({
        response: res,
        json: withField(body, "grade_level", "E2E Old Level"),
      });
    });
    await page.reload();
    await expect(page.locator("#custom-grade_level")).toContainText("E2E Old Level", {
      timeout: 60_000,
    });
    await page.locator("#custom-homeroom").fill(`Room ${stamp} kept`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Record saved");
    expect((patched as { choices?: string[] } | null)?.choices).toContain("E2E Old Level");
  });

  test("STU-37 · a changed grade level moves the student between cohort groups by their own membership only, says when the move failed, and the next Save retries it", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    // The student's own link is written, never a group's whole member list (D-109); simulated.
    const moves: string[] = [];
    const wholeLists: string[] = [];
    let fail = true;
    page.on("request", (r) => {
      if (r.method() === "PATCH" && /\/api\/core\/user-groups\/\d+\/$/.test(r.url()))
        wholeLists.push(r.url());
    });
    await page.route(/\/api\/core\/user_groups\/link\//, (route) => {
      const method = route.request().method();
      if (method === "GET") return route.fallback();
      moves.push(`${method} ${route.request().url()}`);
      return fail
        ? route.fulfill({ status: 500, json: { detail: "E2E group outage" } })
        : route.fulfill({ status: 201, body: "" });
    });
    await page.route(DEMOGRAPHICS, async (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ response: await route.fetch({ method: "GET" }) })
        : route.fallback(),
    );
    await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const body = await res.json();
      const sis = body.metadata?.sis ?? {};
      const levels = [
        ...(sis.gradeLevels ?? []),
        { id: "e2e-level-two", name: "E2E Level Two", order: 99, groupId: seed!.cohortGroupId },
      ];
      return route.fulfill({
        response: res,
        json: { ...body, metadata: { ...body.metadata, sis: { ...sis, gradeLevels: levels } } },
      });
    });
    await open(page, record("record"));
    const level = page.locator("#custom-grade_level");
    await level.click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Level Two" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, /cohort|group/i);
    const first = moves.length;
    expect(first).toBeGreaterThan(0);
    fail = false;
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Record saved");
    expect(moves.length).toBeGreaterThan(first);
    expect(moves.some((m) => m.startsWith("POST "))).toBe(true);
    expect(wholeLists).toEqual([]);
  });

  test("STU-38 · in User mode the record shows read-only controls, without the note or Save", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    try {
      await setAdminMode(page, false);
      await open(page, record("record"));
      await expect(page.locator("fieldset[disabled]").first()).toBeVisible();
      await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
      await expect(page.getByText("The student can read this record too")).toHaveCount(0);
    } finally {
      await setAdminMode(page, true);
    }
  });

  test("STU-39 · a record that can't be read says so in the tab", async ({ page }) => {
    await page.route(DEMOGRAPHICS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E record outage" } })
        : route.fallback(),
    );
    await open(page, record("record"));
    await expect(page.getByRole("tabpanel").getByText("Couldn’t load this")).toBeVisible();
  });
});

test.describe("keep student records — Enrollment and Grades", () => {
  test.skip(!STUDENT || !seed, "needs the student account and the seed");

  /** The enrollment list answered with a dropped course of this platform, and an enrollment on another. */
  async function withDropped(page: Page) {
    await page.route(ENROLLMENTS, async (route) => {
      const res = await route.fetch();
      const rows = await res.json();
      return route.fulfill({
        response: res,
        json: [
          ...rows,
          {
            course_details: {
              course_id: `course-v1:${ORG}+Dropped+2099`,
              course_name: "E2E Dropped Course",
            },
            mode: "audit",
            is_active: false,
            created: "2099-01-02T00:00:00Z",
          },
          {
            course_details: {
              course_id: "course-v1:E2E-Elsewhere+Other+2099",
              course_name: "E2E Other Platform Course",
            },
            mode: "verified",
            is_active: true,
            created: "2099-01-02T00:00:00Z",
          },
        ],
      });
    });
  }

  test("STU-40 · Enrollment lists each course with its mode, term, since, status, grade and progress, and Drop only on enrolled rows", async ({
    page,
  }) => {
    await withDropped(page);
    await open(page, record("enrollment"));
    for (const column of ["Course", "Term", "Status", "Grade", "Progress"])
      await expect(page.getByRole("columnheader", { name: column })).toBeVisible();
    const enrolled = page.getByRole("row").filter({ hasText: seed!.courseName });
    await expect(enrolled.getByText("Enrolled", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(enrolled.getByRole("link", { name: "Drop" })).toHaveAttribute("target", "_blank");
    const dropped = page.getByRole("row").filter({ hasText: "E2E Dropped Course" });
    await expect(dropped.getByText("Dropped", { exact: true })).toBeVisible();
    await expect(dropped.getByRole("link", { name: "Drop", exact: true })).toHaveCount(0);
    // The mode in words (D-100), and only this platform's courses (D-46).
    await expect(dropped.getByText("Audit", { exact: true })).toBeVisible();
    await expect(page.getByText("E2E Other Platform Course")).toHaveCount(0);
  });

  test("STU-54 · a student whose id the platform doesn't give: Enrollment and Grades say their courses can't be read, never the admin's own", async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on("request", (r) => asked.push(r.url()));
    const withoutId = (rows: Record<string, unknown>[]) =>
      rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "user_id")));
    // The membership and directory rows come without it (simulated, FR-053).
    await page.route(/\/api\/core\/users\/platforms\/\?/, async (route) => {
      if (!new URL(route.request().url()).searchParams.get("platform_key")) return route.fallback();
      const res = await route.fetch();
      return route.fulfill({ response: res, json: withoutId(await res.json()) });
    });
    await page.route(DIRECTORY, async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      return route.fulfill({ response: res, json: { ...body, results: withoutId(body.results) } });
    });
    for (const tab of ["enrollment", "grades"]) {
      await open(page, record(tab));
      await expect(page.getByRole("tabpanel")).toContainText(
        "This student’s courses can’t be read: the platform doesn’t give their id.",
      );
    }
    expect(asked.filter((u) => /\/course_home\/v1\/progress\//.test(u))).toEqual([]);
  });

  test("STU-41 · pending course invitations are listed by course", async ({ page }) => {
    await page.route(COURSE_INVITATIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: {
              count: 1,
              next_page: null,
              previous_page: null,
              results: [
                {
                  id: 1,
                  course_id: seed!.courseId,
                  username: STUDENT,
                  active: true,
                  started: false,
                },
              ],
            },
          })
        : route.fallback(),
    );
    await open(page, record("enrollment"));
    await expect(page.getByText(/1 invitation pending:/)).toContainText(seed!.courseName);
  });

  test("STU-42 · Enroll offers the courses the student isn't in, shows the course at once, and a refusal keeps the dialog with its reason", async ({
    page,
  }) => {
    let enrolled = false;
    await page.route(COURSE_INVITATIONS, (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      enrolled = true;
      return route.fulfill({ status: 201, json: { id: 7 } });
    });
    await page.route(ENROLLMENTS, async (route) => {
      const res = await route.fetch();
      const rows = await res.json();
      return route.fulfill({
        response: res,
        json: enrolled
          ? [
              ...rows,
              {
                course_details: {
                  course_id: `course-v1:${ORG}+New+2099`,
                  course_name: "E2E New Course",
                },
                mode: "audit",
                is_active: true,
                created: new Date().toISOString(),
              },
            ]
          : rows,
      });
    });
    await open(page, record("enrollment"));
    await page.getByRole("button", { name: "Enroll", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Enroll in a Course" });
    await expect(dialog).toBeVisible();
    await dialog.locator("#enroll-section").click();
    await expect(
      page.getByRole("listbox").getByRole("option", { name: seed!.courseName }),
    ).toHaveCount(0);
    await page.getByRole("listbox").getByRole("option").first().click();
    await dialog.getByRole("button", { name: "Enroll", exact: true }).click();
    await toast(page, "Enrolled");
    await expect(page.getByRole("row").filter({ hasText: "E2E New Course" })).toBeVisible({
      timeout: 15_000,
    });
    // A refusal keeps the dialog open with its reason.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(COURSE_INVITATIONS, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 400, json: { detail: "E2E refused enrollment" } })
        : route.fallback(),
    );
    await page.getByRole("button", { name: "Enroll", exact: true }).click();
    await dialog.locator("#enroll-section").click();
    await page.getByRole("listbox").getByRole("option").first().click();
    await dialog.getByRole("button", { name: "Enroll", exact: true }).click();
    await toast(page, "E2E refused enrollment");
    await expect(dialog).toBeVisible();
  });

  test('STU-43 · no enrollments read "No courses yet.", and pending invitations that can\'t be read say so', async ({
    page,
  }) => {
    await page.route(ENROLLMENTS, (route) => route.fulfill({ json: [] }));
    await serverError(page, COURSE_INVITATIONS, "E2E invitations outage");
    await open(page, record("enrollment"));
    await expect(page.getByText("No courses yet.")).toBeVisible();
    await expect(page.getByText("Couldn’t load the pending course invitations.")).toBeVisible();
  });
});

test.describe("keep student records — Grades", () => {
  test.skip(!STUDENT || !seed, "needs the student account and the seed");

  test("STU-44 · Grades starts on the current term with its GPA card and one row per course, whose Details list the graded work", async ({
    page,
  }) => {
    const terms = await termsAroundToday(page, seed!.courseId, "current");
    await open(page, record("grades"));
    await expect(page.getByRole("combobox", { name: "Term" })).toHaveText(
      new RegExp(terms.current.name),
    );
    await expect(page.getByText("Term GPA")).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: seed!.courseName });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const details = row.getByRole("button", { name: "Details" });
    if (await details.count()) {
      await details.click();
      await expect(details).toHaveAttribute("aria-expanded", "true");
    }
    // All Terms lists every enrollment.
    await page.getByRole("combobox", { name: "Term" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "All Terms" }).click();
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("STU-45 · a course placed in a past term keeps it, an unplaced one shows under All Terms only, and with no Setup there is no Term select", async ({
    page,
  }) => {
    const terms = await termsAroundToday(page, seed!.courseId, "past");
    await open(page, record("grades"));
    const term = page.getByRole("combobox", { name: "Term" });
    await expect(term).toHaveText(new RegExp(terms.current.name));
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toHaveCount(0);
    await term.click();
    await page.getByRole("listbox").getByRole("option", { name: terms.past.name }).click();
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toBeVisible({
      timeout: 30_000,
    });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const body = await res.json();
      const metadata = { ...body.metadata };
      delete metadata.sis;
      return route.fulfill({ response: res, json: { ...body, metadata } });
    });
    await page.reload();
    await expect(page.getByText("Term GPA")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("combobox", { name: "Term" })).toHaveCount(0);
  });

  test("STU-46 · the rows wait behind the loading indicator for every course's progress, after a term change too, with no placeholder", async ({
    page,
  }) => {
    await termsAroundToday(page, seed!.courseId, "current");
    const release = await holdBack(page, /\/api\/course_home\/v1\/progress\//);
    await page.goto(`${appHost}${record("grades")}`);
    // The page's indicator or the tab's, whichever holds the first view: never a row placeholder.
    await expect(page.getByRole("status", { name: "Loading…" }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0);
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toHaveCount(0);
    release();
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toBeVisible({
      timeout: 60_000,
    });
    // A refused progress reads "Not Available".
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await termsAroundToday(page, seed!.courseId, "current");
    await refuse(page, /\/api\/course_home\/v1\/progress\//);
    await page.reload();
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName })).toContainText(
      "Not Available",
      { timeout: 60_000 },
    );
  });
});

test.describe("keep student records — Credentials", () => {
  test.skip(!STUDENT, NO_STUDENT);

  const assertion = (id: string, over: Record<string, unknown>) => ({
    entityId: id,
    issuedOn: "2099-01-01T00:00:00Z",
    expires: null,
    revoked: false,
    recipient: { identity: `${STUDENT}@example.com` },
    credentialDetails: { entityId: `cred-${id}`, name: `E2E Credential ${id}` },
    course: seed?.courseId ?? null,
    ...over,
  });

  test("STU-47 · Credentials lists every credential held as Valid, Revoked or Expired, with Revoke on valid ones", async ({
    page,
  }) => {
    await page.route(ASSERTIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: {
              count: 3,
              next: null,
              previous: null,
              data: [
                assertion("valid", {}),
                assertion("revoked", { revoked: true }),
                assertion("expired", { expires: "2000-01-01T00:00:00Z" }),
              ],
            },
          })
        : route.fallback(),
    );
    await open(page, record("credentials"));
    for (const [id, status, revocable] of [
      ["valid", "Valid", true],
      ["revoked", "Revoked", false],
      ["expired", "Expired", false],
    ] as const) {
      const row = page.getByRole("row").filter({ hasText: `E2E Credential ${id}` });
      await expect(row.getByText(status, { exact: true })).toBeVisible();
      await expect(row.getByRole("button", { name: "Revoke" })).toHaveCount(revocable ? 1 : 0);
    }
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(ASSERTIONS, (route) =>
      route.fulfill({ json: { count: 0, next: null, previous: null, data: [] } }),
    );
    await page.reload();
    await expect(page.getByText("No credentials issued yet.")).toBeVisible({ timeout: 60_000 });
  });

  test("STU-48 · Issue opens clean with every credential, issues once, and reports one the student holds valid without sending it", async ({
    page,
  }) => {
    const sent: string[] = [];
    await page.route(/\/api\/credentials\/orgs\/[^/]+\/users\/[^/]+\/(\?|$)/, (route) =>
      route.fulfill({
        json: {
          count: 2,
          next: null,
          previous: null,
          data: [
            { entityId: "cred-held", name: "E2E Held Credential" },
            { entityId: "cred-new", name: "E2E New Credential" },
          ],
        },
      }),
    );
    await page.route(ASSERTIONS, (route) => {
      if (route.request().method() === "POST") {
        sent.push(route.request().url());
        return route.fulfill({ status: 201, json: { entityId: "e2e-issued" } });
      }
      return route.fulfill({
        json: {
          count: 1,
          next: null,
          previous: null,
          data: [
            assertion("held", {
              credentialDetails: { entityId: "cred-held", name: "E2E Held Credential" },
            }),
          ],
        },
      });
    });
    await page.route(/\/assertions\/$/, (route) =>
      route.request().method() === "POST"
        ? (sent.push(route.request().url()),
          route.fulfill({ status: 201, json: { entityId: "e2e-issued" } }))
        : route.fallback(),
    );
    await open(page, record("credentials"));
    const dialog = page.getByRole("dialog", { name: "Issue a Credential" });
    const pick = async (name: string) => {
      await dialog.getByLabel("Credential").click();
      await page.getByRole("listbox").getByRole("option", { name }).click();
      await dialog.locator("#credential-course").click();
      await page.getByRole("listbox").getByRole("option").first().click();
    };
    await page.getByRole("button", { name: "Issue Credential" }).click();
    await dialog.locator("#issue-narrative").fill(`Note ${stamp}`);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Issue Credential" }).click();
    await expect(dialog.locator("#issue-narrative")).toHaveValue("");
    await pick("E2E Held Credential");
    await dialog.getByRole("button", { name: "Issue", exact: true }).click();
    await toast(page, /already holds this credential/);
    expect(sent).toEqual([]);
    await pick("E2E New Credential");
    await dialog.getByRole("button", { name: "Issue", exact: true }).click();
    await toast(page, "Credential issued");
    expect(sent.length).toBe(1);
  });

  test("STU-49 · Revoke asks for a reason, marks the row Revoked, keeps the dialog on a failure, and forgets a cancelled reason", async ({
    page,
  }) => {
    let revoked = false;
    await page.route(ASSERTIONS, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { count: 1, next: null, previous: null, data: [assertion("one", { revoked })] },
          })
        : route.fallback(),
    );
    let fail = true;
    await page.route(/\/assertions\/one/, (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      if (fail) return route.fulfill({ status: 500, json: { detail: "E2E revoke outage" } });
      revoked = true;
      return route.fulfill({ json: {} });
    });
    await open(page, record("credentials"));
    const row = page.getByRole("row").filter({ hasText: "E2E Credential one" });
    await row.getByRole("button", { name: "Revoke" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("E2E Credential one");
    await confirm.getByRole("textbox").fill(`Cancelled ${stamp}`);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await row.getByRole("button", { name: "Revoke" }).click();
    await expect(confirm.getByRole("textbox")).toHaveValue("");
    await confirm.getByRole("button", { name: "Revoke" }).click();
    await toast(page, "E2E revoke outage");
    await expect(confirm).toBeVisible();
    fail = false;
    await confirm.getByRole("button", { name: "Revoke" }).click();
    await toast(page, "Credential Revoked");
    await expect(row.getByText("Revoked", { exact: true })).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("keep student records — Guardians", () => {
  test.skip(!STUDENT || !ADMIN, "needs both test accounts");

  test("STU-50 · Add Guardian subscribes the guardian to every event, names what they receive, and leaves the student out of the picker", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const posted: { body?: { watchers?: { events?: string[] }[]; events?: string[] } } = {};
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/watched-groups\//.test(r.url()))
        posted.body = r.postDataJSON();
    });
    await open(page, record("guardians"));
    await expect(
      page.getByText(
        "A guardian is a platform user who receives copies of the student’s notifications. Invite them to the platform first.",
      ),
    ).toBeVisible();
    const trigger = page.getByRole("button", { name: "Pick the guardian’s account" });
    await trigger.click();
    await page.locator("[cmdk-input]").fill(STUDENT);
    await page.waitForTimeout(1_500);
    await expect(
      page.getByRole("listbox").getByRole("option", { name: new RegExp(`${STUDENT}@`) }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    const entry = page.getByRole("listitem").filter({ hasText: ADMIN });
    try {
      await pickUser(page, trigger, ADMIN);
      await page.getByRole("button", { name: "Add Guardian" }).click();
      await toast(page, "Guardian added");
      const sentEvents = posted.body?.watchers?.[0]?.events ?? posted.body?.events ?? [];
      expect(sentEvents.length).toBeGreaterThan(0);
      await expect(entry).toBeVisible({ timeout: 15_000 });
      await expect(entry).toContainText(/Course|Credentials|Progress/);
      await expect(entry).not.toContainText("Receives nothing");
    } finally {
      if (await entry.isVisible().catch(() => false)) {
        await entry.getByRole("button", { name: "Remove Guardian" }).click();
        await page
          .getByRole("alertdialog")
          .getByRole("button", { name: "Remove Guardian" })
          .click();
        await toast(page, "Guardian removed");
      }
    }
  });

  test("STU-51 · Remove Guardian asks first, then removes the guardian", async ({ page }) => {
    test.setTimeout(150_000);
    await open(page, record("guardians"));
    const entry = page.getByRole("listitem").filter({ hasText: ADMIN });
    await pickUser(page, page.getByRole("button", { name: "Pick the guardian’s account" }), ADMIN);
    await page.getByRole("button", { name: "Add Guardian" }).click();
    await toast(page, "Guardian added");
    await entry.getByRole("button", { name: "Remove Guardian" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("They stop receiving copies");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(entry).toBeVisible();
    await entry.getByRole("button", { name: "Remove Guardian" }).click();
    await confirm.getByRole("button", { name: "Remove Guardian" }).click();
    await toast(page, "Guardian removed");
    await expect(entry).toHaveCount(0, { timeout: 15_000 });
  });

  test("STU-52 · unreadable guardians show no picker, a guardian who receives nothing says so, and the group is found past the first page", async ({
    page,
  }) => {
    await page.route(/\/api\/core\/watched-groups\/\?/, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.fallback(),
    );
    await open(page, record("guardians"));
    await expect(page.getByText("E2E outage")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Add Guardian" })).toHaveCount(0);
    // The student's group on page 2, with a guardian subscribed to nothing.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const created: string[] = [];
    await page.route(/\/api\/core\/watched-groups\/\?/, (route) => {
      if (route.request().method() === "POST") {
        created.push(route.request().url());
        return route.fulfill({ status: 201, json: {} });
      }
      const offset = Number(new URL(route.request().url()).searchParams.get("offset") ?? 0);
      return route.fulfill({
        json:
          offset === 0
            ? {
                count: 101,
                next: "page-2",
                previous: null,
                results: Array.from({ length: 100 }, (_, i) => ({
                  id: 70_000 + i,
                  name: `Other ${i}`,
                  platform_key: "x",
                })),
              }
            : {
                count: 101,
                next: null,
                previous: "page-1",
                results: [{ id: 79_999, name: `Guardians of ${STUDENT}`, platform_key: "x" }],
              },
      });
    });
    await page.route(/\/api\/core\/watched-groups\/79999\//, (route) =>
      route.fulfill({
        json: {
          id: 79_999,
          name: `Guardians of ${STUDENT}`,
          watched_users: [{ id: 1, username: STUDENT, email: `${STUDENT}@example.com` }],
          watchers: [{ id: 2, username: "e2e-quiet", email: "e2e-quiet@example.com", events: [] }],
          watcher_count: 1,
          watched_user_count: 1,
        },
      }),
    );
    await page.reload();
    const quiet = page.getByRole("listitem").filter({ hasText: "e2e-quiet" });
    await expect(quiet).toContainText("Receives nothing", { timeout: 60_000 });
    expect(created).toEqual([]);
    // The first read missed the group (the list pages in no fixed order); Add looks again before
    // it makes one, and adds to the group found then (STU-52, D-60). Simulated.
    let reads = 0;
    await page.route(/\/api\/core\/watched-groups\/\?/, (route) => {
      if (route.request().method() === "POST") {
        created.push(route.request().url());
        return route.fulfill({ status: 201, json: {} });
      }
      reads += 1;
      return route.fulfill({
        json:
          reads === 1
            ? { count: 0, next: null, previous: null, results: [] }
            : {
                count: 1,
                next: null,
                previous: null,
                results: [{ id: 79_999, name: `Guardians of ${STUDENT}`, platform_key: "x" }],
              },
      });
    });
    const joined: string[] = [];
    await page.route(/\/api\/core\/watched-groups\/79999\/watchers\//, (route) => {
      joined.push(route.request().method());
      return route.fulfill({ status: 201, json: {} });
    });
    await page.reload();
    await expect(page.getByRole("button", { name: "Add Guardian" })).toBeVisible({
      timeout: 60_000,
    });
    await pickUser(page, page.getByRole("button", { name: "Pick the guardian’s account" }), ADMIN);
    await page.getByRole("button", { name: "Add Guardian" }).click();
    await toast(page, "Guardian added");
    expect(created).toEqual([]);
    expect(joined).toEqual(["POST"]);
  });

  test("STU-53 · in User mode and for the student there is no Guardians tab, and its address opens Overview", async ({
    page,
    browser,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    try {
      await setAdminMode(page, false);
      await open(page, record("guardians"));
      await expect(page.getByRole("tab", { name: "Guardians" })).toHaveCount(0);
      await expect(page.getByRole("tab", { name: "Overview", selected: true })).toBeVisible();
    } finally {
      await page.keyboard.press("Escape");
      await setAdminMode(page, true);
    }
    await asStudent(browser, async (student) => {
      await open(student, record("guardians"));
      await expect(student.getByRole("tab", { name: "Guardians" })).toHaveCount(0);
      await expect(student.getByRole("tab", { name: "Overview", selected: true })).toBeVisible();
    });
  });
});
