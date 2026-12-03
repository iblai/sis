import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  ADMIN,
  STUDENT,
  appHost,
  emptyAnswer,
  expectNoSidewaysScroll,
  goOffline,
  holdBack,
  open,
  openProfileMenu,
  platformOf,
  seeded,
  serverError,
} from "../helpers";

/**
 * User Story 7 — a student uses the SIS: MEM-01 to MEM-12, signed in as the test student
 * (auth.setup.ts, "authenticate the member"). What the throwaway platform can't hold — another
 * platform's enrollment, credentials of every state, a course the student isn't in, the member
 * form — is simulated (FR-053); nothing here writes to the platform.
 */
const seed = seeded();

test.skip(
  !process.env.PLAYWRIGHT_MEMBER_USERNAME || !process.env.PLAYWRIGHT_MEMBER_PASSWORD,
  "no student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one",
);
// The student's session, saved per browser by auth.setup.ts.
test.use({
  storageState: async ({ browserName }, use) => {
    await use(`playwright/.auth/member-${browserName}.json`);
  },
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const ENROLLMENTS = /\/api\/enrollment\/v1\/enrollment(\?|$)/;
const PROGRESS = /\/api\/course_home\/v1\/progress\//;
const ASSERTIONS = /\/api\/credentials\/orgs\/[^/]+\/users\/[^/]+\/assertions\//;
const DEMOGRAPHICS = /\/api\/core\/platforms\/[^/]+\/[^/]+\/demographics\/(\?|$)/;
const ORG_METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\//;

/** The home panel headed `title` (its heading also carries a help tip's name). */
const panel = (page: Page, title: string): Locator =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: new RegExp(`^${title}(\\s|$)`) }) })
    .first();

/** The student's enrollments as the platform answers them, with `edit` applied. */
async function editEnrollments(page: Page, edit: (rows: Enrollment[]) => Enrollment[]) {
  await page.route(ENROLLMENTS, async (route) => {
    const res = await route.fetch();
    const rows = (await res.json()) as Enrollment[];
    await route.fulfill({ response: res, json: edit(rows) });
  });
}
type Enrollment = {
  created: string;
  mode: string;
  is_active: boolean;
  user: string;
  course_details: { course_id: string; course_name: string };
};
const enrollment = (courseId: string, name: string, active = true): Enrollment => ({
  created: "2026-01-05T00:00:00Z",
  mode: "audit",
  is_active: active,
  user: STUDENT,
  course_details: { course_id: courseId, course_name: name },
});

/** The student's record read with `custom_fields` as the platform lists them. */
async function recordWith(page: Page, fields: { slug: string; name: string; value: unknown }[]) {
  await page.route(DEMOGRAPHICS, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ response: res, json: { ...body, custom_fields: fields } });
  });
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();

test.describe("a student uses the SIS", () => {
  test("MEM-01 · home waits for the courses, progress and credentials, then welcomes the student and lists this platform's active courses only", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    // Another platform's course and an inactive one: neither belongs on this home (D-46).
    await editEnrollments(page, (rows) => [
      ...rows,
      enrollment("course-v1:ElsewhereOrg+E2E101+2099", "E2E Elsewhere Course"),
      enrollment(seed!.courseId.replace(/\+[^+]+\+[^+]+$/, "+E2EOLD+2001"), "E2E Old", false),
    ]);
    const releaseProgress = await holdBack(page, PROGRESS);
    await page.goto(appHost);
    await page.waitForURL(/\/platform\/[^/]+\/?$/, { timeout: 30_000 });
    // The loading indicator alone until the progress answers.
    await expect(page.getByRole("status", { name: "Loading…" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeHidden();
    releaseProgress();
    await open(page, "", /^Home\b/);
    // A student's welcome, never "your school" (D-12).
    await expect(
      page.getByText(/^(Welcome back, .+\. )?Here are your courses and credentials\.$/),
    ).toBeVisible();
    await expect(page.getByText(/your school/i)).toHaveCount(0);
    const courses = panel(page, "My Courses");
    for (const column of ["Course", "Term", "Grade", "Progress"])
      await expect(courses.getByRole("columnheader", { name: column })).toBeVisible();
    const row = courses.getByRole("row").filter({ hasText: seed!.courseName });
    await expect(row.getByRole("link", { name: seed!.courseName })).toHaveAttribute(
      "href",
      new RegExp(`/courses/${encodeURIComponent(seed!.courseId).replace(/\+/g, "\\+")}$`),
    );
    await expect(row.getByRole("cell").nth(2)).toHaveText(/\d+(\.\d+)?\s?%/);
    await expect(courses.getByText("E2E Elsewhere Course")).toHaveCount(0);
    await expect(courses.getByText("E2E Old")).toHaveCount(0);
    await expect(panel(page, "My Credentials")).toBeVisible();
  });

  test("MEM-02 · a course whose progress fails says so in its row, no row shows a placeholder while progress loads, and unreadable or no enrollments say which", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await serverError(page, PROGRESS);
    await open(page, "", /^Home\b/);
    const courses = panel(page, "My Courses");
    await expect(courses.getByRole("row").filter({ hasText: seed!.courseName })).toContainText(
      "Couldn’t load the progress.",
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });

    // A course arriving after the first view (a refetch on reconnect): the loading indicator
    // stands in for the list until its progress answers, never a row placeholder (D-81).
    await open(page, "", /^Home\b/);
    const release = await holdBack(page, /\/api\/course_home\/v1\/progress\/[^?]*E2ELATER/);
    await editEnrollments(page, (rows) => [
      ...rows,
      enrollment(seed!.courseId.replace(/\+[^+]+$/, "+E2ELATER"), "E2E Later Course"),
    ]);
    const reconnect = await goOffline(page);
    await reconnect();
    const later = panel(page, "My Courses");
    await expect(later.getByRole("status", { name: "Loading…" })).toBeVisible({ timeout: 15_000 });
    await expect(later.locator(".animate-pulse")).toHaveCount(0);
    release();
    await expect(later.getByRole("status", { name: "Loading…" })).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(later.getByRole("row").filter({ hasText: "E2E Later Course" })).toBeVisible();
    await expect(later.getByRole("row").filter({ hasText: seed!.courseName })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });

    await serverError(page, ENROLLMENTS);
    await open(page, "", /^Home\b/);
    await expect(panel(page, "My Courses").getByText("Couldn’t load this")).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });

    await emptyAnswer(page, ENROLLMENTS, []);
    await open(page, "", /^Home\b/);
    await expect(panel(page, "My Courses").getByText("No courses yet.")).toBeVisible();
  });

  test("MEM-03 · My Credentials pages five at a time with Valid, Revoked or Expired, counts them, and opens the record's Credentials tab", async ({
    page,
  }) => {
    const states = ["Valid", "Revoked", "Expired", "Valid", "Valid", "Valid", "Valid"];
    const assertion = (i: number) => ({
      entityId: `e2e-assertion-${i}`,
      issuedOn: day(-30),
      expires: states[i] === "Expired" ? day(-1) : null,
      revoked: states[i] === "Revoked",
      recipient: {},
      credentialDetails: { name: `E2E Credential ${i + 1}` },
      course: { name: "E2E Course" },
    });
    await page.route(ASSERTIONS, (route) => {
      const url = new URL(route.request().url());
      const pageNo = Number(url.searchParams.get("page") ?? "1");
      const from = (pageNo - 1) * 5;
      const rows = states.slice(from, from + 5).map((_, i) => assertion(from + i));
      return route.fulfill({
        json: {
          data: rows,
          count: states.length,
          next: from + 5 < states.length ? "next" : null,
          previous: pageNo > 1 ? "previous" : null,
        },
      });
    });
    await open(page, "", /^Home\b/);
    const credentials = panel(page, "My Credentials");
    for (const column of ["Credential", "Course", "Issued", "Status"])
      await expect(credentials.getByRole("columnheader", { name: column })).toBeVisible();
    await expect(credentials.getByRole("row")).toHaveCount(6);
    for (const [i, state] of states.slice(0, 5).entries())
      await expect(
        credentials.getByRole("row").filter({ hasText: `E2E Credential ${i + 1}` }),
      ).toContainText(state);
    await expect(credentials.getByText("1–5 of 7 credentials")).toBeVisible();
    await credentials.getByRole("button", { name: "Next" }).click();
    await expect(credentials.getByText("6–7 of 7 credentials")).toBeVisible();
    await credentials.getByRole("button", { name: "Previous" }).click();
    await expect(credentials.getByText("1–5 of 7 credentials")).toBeVisible();
    await credentials.getByRole("link", { name: "Open My Credentials" }).click();
    await page.waitForURL(
      (url) =>
        url.pathname.endsWith(`/students/${encodeURIComponent(STUDENT)}`) &&
        url.searchParams.get("tab") === "credentials",
      { timeout: 15_000 },
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });

    await emptyAnswer(page, ASSERTIONS, { data: [], count: 0, next: null, previous: null });
    await open(page, "", /^Home\b/);
    await expect(
      panel(page, "My Credentials").getByText("No credentials issued yet."),
    ).toBeVisible();
  });

  test("MEM-04 · Courses lists the courses they are enrolled in in the same table, with no search, filters or count", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses", /^Courses\b/);
    await expect(page.getByText("The courses you are enrolled in")).toBeVisible();
    for (const column of ["Course", "Term", "Grade", "Progress"])
      await expect(page.getByRole("columnheader", { name: column })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: seed!.courseName }).first()).toBeVisible();
    await expect(main.getByRole("searchbox")).toHaveCount(0);
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(main.getByRole("combobox")).toHaveCount(0);
    await expect(main.getByText(/\d+–\d+ of \d+/)).toHaveCount(0);
  });

  test("MEM-05 · a course shows My Standing over Graded Work with the certificate in words, no tabs, and an empty answer reads Couldn’t load this", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    // A certificate the platform has made, in the learning platform's own code (D-100).
    await page.route(PROGRESS, async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as Record<string, unknown>;
      await route.fulfill({
        response: res,
        json: {
          ...body,
          certificate_data: {
            cert_status: "downloadable",
            download_url: "https://example.com/e2e-certificate.pdf",
          },
        },
      });
    });
    await open(page, `/courses/${encodeURIComponent(seed!.courseId)}`);
    const standing = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "My Standing" }) });
    for (const label of ["Grade", "Letter", "Status", "Completion", "Certificate"])
      await expect(standing.getByText(label, { exact: true })).toBeVisible();
    await expect(standing.getByText(/^(Passing|Not Passing)$/)).toBeVisible();
    await expect(standing.getByRole("link", { name: "Available" })).toHaveAttribute(
      "href",
      "https://example.com/e2e-certificate.pdf",
    );
    const graded = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Graded Work" }) });
    await expect(graded).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Open in the Learning Platform/ })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });

    // Progress that answers with nothing is no standing (D-22).
    await emptyAnswer(page, PROGRESS);
    await open(page, `/courses/${encodeURIComponent(seed!.courseId)}`);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByRole("heading", { name: "My Standing" })).toHaveCount(0);
  });

  test("MEM-06 · a course they aren't enrolled in says so", async ({ page }) => {
    test.skip(!seed, "run the setup project first");
    // The seeded course without the student's enrollment in it.
    await editEnrollments(page, (rows) =>
      rows.filter((e) => e.course_details.course_id !== seed!.courseId),
    );
    await open(page, `/courses/${encodeURIComponent(seed!.courseId)}`);
    await expect(page.getByText("You aren’t enrolled in this course.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "My Standing" })).toHaveCount(0);
  });

  test("MEM-07 · Details opens their own record read-only in five tabs, each field by its name and stored value, and nothing to act on", async ({
    page,
  }) => {
    await recordWith(page, [
      { slug: "enrollment_status", name: "Enrollment Status", value: "active" },
      { slug: "bus_route", name: "Bus Route", value: "Route 4" },
    ]);
    await open(page, "", /^Home\b/);
    await page.getByRole("link", { name: "Details", exact: true }).first().click();
    await page.waitForURL(
      (url) => url.pathname.endsWith(`/students/${encodeURIComponent(STUDENT)}`),
      { timeout: 15_000 },
    );
    const tabs = page.getByRole("tablist").getByRole("tab");
    await expect(tabs).toHaveText(["Overview", "Record", "Enrollment", "Grades", "Credentials"]);
    await expect(page.getByText("Last Access", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Guardians", { exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "Record" }).click();
    await expect(page.getByLabel("Enrollment Status")).toHaveValue("Active");
    await expect(page.getByLabel("Bus Route")).toHaveValue("Route 4");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    for (const tab of ["Enrollment", "Grades", "Credentials"]) {
      await page.getByRole("tab", { name: tab }).click();
      for (const action of ["Enroll", "Drop", "Issue", "Revoke"])
        await expect(
          page.getByRole("tabpanel").getByRole("button", { name: new RegExp(`^${action}`) }),
        ).toHaveCount(0);
    }
    await page.unrouteAll({ behavior: "ignoreErrors" });

    await recordWith(page, []);
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
    await expect(page.getByText("Nothing is stored in your school record yet.")).toBeVisible();
  });

  test("MEM-08 · every admin address and another member's record send them home", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    const home = `/platform/${encodeURIComponent(platformOf(page))}`;
    const paths = [
      "/students",
      "/staff",
      "/groups",
      "/grades",
      "/credentials",
      "/reports",
      "/messages",
      "/setup",
    ];
    if (ADMIN) paths.push(`/students/${encodeURIComponent(ADMIN)}`);
    for (const path of paths) {
      await page.goto(`${appHost}${home}${path}`);
      await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
        timeout: 15_000,
      });
    }
  });

  test("MEM-09 · the palette offers Home, Courses and Details and finds their own course; the profile menu has no Account", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses", /^Courses\b/);
    const menu = await openProfileMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Profile" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Account" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    const dialog = page.getByRole("dialog");
    for (const row of ["Home", "Courses", "Details"])
      await expect(dialog.getByRole("option", { name: row, exact: true })).toBeVisible();
    for (const row of ["Students", "Staff", "Setup", "New Group"])
      await expect(dialog.getByRole("option", { name: row, exact: true })).toHaveCount(0);
    await page.keyboard.type(seed!.courseName);
    const course = dialog.getByRole("option", { name: new RegExp(seed!.courseName) }).first();
    await expect(course).toBeVisible({ timeout: 15_000 });
    await course.click();
    await page.waitForURL((url) => url.pathname.includes("/courses/"), { timeout: 15_000 });
  });

  test("MEM-10 · the bell and the inbox show their own notifications, with no Alerts and no New Notification", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    await expect(page.getByRole("button", { name: /notification/i }).first()).toBeVisible();
    await open(page, "/notifications", /^Notifications\b/, {
      sdkGap: "T129: the inbox starts off the content line",
    });
    await expect(page.getByRole("tab", { name: /inbox/i }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("tab", { name: /alerts/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New Notification" })).toHaveCount(0);
  });

  test("MEM-11 · a platform that asks members onboarding questions they haven't answered puts the member form first", async ({
    page,
  }) => {
    const form = {
      version: 1,
      enabled: true,
      title: "Welcome",
      sections: [
        {
          key: "about",
          title: "About you",
          fields: [{ key: "role", type: "text", label: "Your role", required: true }],
        },
      ],
      agents: [],
    };
    // The platform's metadata with the form added on every read; nothing is written.
    await page.route(ORG_METADATA, async (route) => {
      if (route.request().method() !== "GET") return route.abort();
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: Record<string, unknown> };
      await route.fulfill({
        response: res,
        json: { ...body, metadata: { ...body.metadata, user_onboarding_form: form } },
      });
    });
    await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
      const res = await route.fetch();
      const all = (await res.json()) as { key: string; metadata?: Record<string, unknown> }[];
      await route.fulfill({
        response: res,
        json: all.map((p) =>
          p.key === "main" ? p : { ...p, metadata: { ...p.metadata, user_onboarding_form: form } },
        ),
      });
    });
    await page.goto(appHost);
    await expect(page).toHaveURL(/\/platform\/[^/]+\/onboarding(\/|\?|#|$)/, { timeout: 30_000 });
    await expect(page.getByLabel("Your role")).toBeVisible({ timeout: 30_000 });
  });

  test(
    "MEM-12 · on a phone home stacks and every page fits without sideways scrolling",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "", /^Home\b/);
      const courses = await panel(page, "My Courses").boundingBox();
      const credentials = await panel(page, "My Credentials").boundingBox();
      expect(credentials!.y).toBeGreaterThanOrEqual(courses!.y + courses!.height);
      await expect(
        panel(page, "My Courses").getByRole("columnheader", { name: "Term" }),
      ).toBeHidden();
      const paths: [string, RegExp | undefined][] = [
        ["/courses", /^Courses\b/],
        [`/students/${encodeURIComponent(STUDENT)}`, undefined],
      ];
      if (seed) paths.push([`/courses/${encodeURIComponent(seed.courseId)}`, undefined]);
      for (const [path, heading] of paths) {
        await open(page, path, heading);
        await expectNoSidewaysScroll(page);
      }
    },
  );
});
