import { test, expect, type Browser, type Page } from "@playwright/test";
import {
  SCHOOL_DATA,
  STUDENT,
  appHost,
  editSchoolData,
  holdBack,
  notFound,
  open,
  platformOf,
  ready,
  seeded,
  serverError,
  setAdminMode,
  skipUnless,
  toast,
} from "../helpers";

/**
 * User Story 10 — report grades: GRD-01 to GRD-13, as the test admin on the seeded course and the
 * seeded grade level's cohort group. The terms around today, the averages, the letters and the
 * cohort group's states are simulated (FR-053); Course Grade Report starts a real report.
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_SEED = "the setup project's seed (playwright/.auth/seed.json)";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";

const AVERAGE = /\/api\/performance\/orgs\/[^/]+\/courses\/[^/]+\/grading\/average/;
const COURSE_SEARCH = /\/api\/search\/global\//;
const COURSE_METADATA = /\/api\/course_home\/v1\/course_metadata\//;
const PROGRESS = /\/api\/course_home\/v1\/progress\//;
const GROUP = /\/api\/core\/user-groups\/\d+\/\?include_users=true/;
const NEW_REPORT = /\/api\/reports\/platforms\/[^/]+\/new/;

const WHERE_GRADES =
  "Grades come from graded work on the learning platform, or from overrides in a course’s Gradebook. Credits and terms are set per course; the GPA scale in Setup.";
const HINT =
  "Pick a term and a grade level with a cohort group to see every student’s letters and GPA.";

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const YEAR = { id: "e2e-year-now", name: "E2E Year Now", start: day(-400), end: day(400) };
const PAST = {
  id: "e2e-term-past",
  yearId: YEAR.id,
  name: "E2E Past Term",
  start: day(-200),
  end: day(-30),
};
const CURRENT = {
  id: "e2e-term-current",
  yearId: YEAR.id,
  name: "E2E Current Term",
  start: day(-29),
  end: day(90),
};
const LATER = {
  id: "e2e-term-later",
  yearId: YEAR.id,
  name: "E2E Later Term",
  start: day(100),
  end: day(200),
};
/** A course the search doesn't list, placed by the school (simulated). */
const ghost = () => seed!.courseId.replace(/\+[^+]+$/, `+e2e_ghost_${stamp}`);

type Sis = Parameters<Parameters<typeof editSchoolData>[1]>[0];
type Placement = { courseId: string; termId?: string; credits?: number };

/**
 * The school data with `terms` beside the stored ones, the seeded course (and `extra`) placed as
 * given, and `edit` applied last.
 */
async function school(
  page: Page,
  {
    terms = [PAST, CURRENT],
    place = { termId: CURRENT.id },
    extra = [],
    edit = (sis) => sis,
  }: {
    terms?: unknown[];
    place?: Omit<Placement, "courseId">;
    extra?: Placement[];
    edit?: (sis: Sis) => Sis;
  } = {},
) {
  await editSchoolData(page, (sis) => {
    const sections = (sis.sections ?? []) as Placement[];
    const placed = sections.find((s) => s.courseId === seed!.courseId) ?? {
      courseId: seed!.courseId,
    };
    const ids = new Set([seed!.courseId, ...extra.map((e) => e.courseId)]);
    return edit({
      ...sis,
      years: [...((sis.years as unknown[]) ?? []), YEAR],
      // Only these terms, so none stored decides which holds today.
      terms,
      sections: [
        ...sections.filter((s) => !ids.has(s.courseId)),
        { ...placed, ...place },
        ...extra,
      ],
    });
  });
}

/** The ghost course named by the learning platform (simulated). */
const nameGhost = (page: Page) =>
  page.route(COURSE_METADATA, (route) =>
    decodeURIComponent(route.request().url()).includes(ghost())
      ? route.fulfill({ json: { title: "E2E Ghost Course", number: "GHOST", course_id: ghost() } })
      : route.fallback(),
  );

/** The student's simulated id in the cohort group: their letters are simulated with it. */
const STUDENT_ID = 900_777;

/** The cohort group holds the test student (simulated: other journeys move them between levels). */
const cohort = (page: Page) =>
  page.route(GROUP, async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { users?: { username: string }[] };
    const users = (body.users ?? []).filter((u) => u.username !== STUDENT);
    await route.fulfill({
      response: res,
      json: { ...body, users: [...users, { id: STUDENT_ID, username: STUDENT }] },
    });
  });

/** Every letter answered as `grade` gives it, by course id. */
const letters = (page: Page, grade: (courseId: string) => unknown) =>
  page.route(PROGRESS, (route) => {
    const url = decodeURIComponent(route.request().url());
    const course = url.match(/progress\/([^/]+)/)![1];
    return route.fulfill(grade(course) as Parameters<typeof route.fulfill>[0]);
  });
const letter = (letter_grade: string, percent: number) => ({
  json: { course_grade: { letter_grade, percent } },
});

/** A page signed in as the test student, closed afterwards. */
async function asStudent(browser: Browser, use: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: MEMBER_STATE });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

const termSelect = (page: Page) => page.getByRole("combobox", { name: "Term", exact: true });
async function pick(page: Page, name: "Term" | "Grade Level", option: string) {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("listbox").getByRole("option", { name: option, exact: true }).click();
}
const coursesCard = (page: Page) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: /^Courses/ }) });
const courseRow = (page: Page, name = seed!.courseName) =>
  coursesCard(page).getByRole("row").filter({ hasText: name });
const report = (page: Page) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: /^Term Report · / }) });

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("report grades — the courses", () => {
  test("GRD-01 · Grades waits for the courses, the school data and every average, then shows its title, description and where-tip, from the sidebar, the palette or the address in User mode", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    test.setTimeout(180_000);
    await school(page);
    const schoolData = await holdBack(page, SCHOOL_DATA);
    const average = await holdBack(page, AVERAGE);
    const title = page.getByRole("heading", { level: 1, name: /^Grades\b/ });
    await page.goto(`${appHost}/grades`);
    await expect(page.getByRole("status", { name: "Loading…" }).first()).toBeVisible({
      timeout: 30_000,
    });
    schoolData();
    await page.waitForTimeout(1_000);
    await expect(title).toHaveCount(0);
    average();
    await ready(page, /^Grades\b/);
    await expect(
      page.getByText("Class averages per course, and a term report per grade level"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_GRADES);
    await open(page, "/groups", /^Groups\b/);
    await page
      .locator('[data-slot="sidebar"]')
      .first()
      .getByRole("link", { name: "Grades" })
      .click();
    await ready(page, /^Grades\b/);
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("Grades");
    await page.getByRole("option", { name: "Grades", exact: true }).click();
    await ready(page, /^Grades\b/);
    try {
      await setAdminMode(page, false);
      await open(page, "/grades", /^Grades\b/);
    } finally {
      await setAdminMode(page, true);
    }
  });

  test("GRD-02 · the Term select starts on today's term, else the latest started, else All Terms, and a term keeps its placed courses", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await school(page);
    await open(page, "/grades", /^Grades\b/);
    await expect(termSelect(page)).toContainText("E2E Current Term");
    await expect(courseRow(page)).toBeVisible();
    await pick(page, "Term", "E2E Past Term");
    await expect(courseRow(page)).toHaveCount(0);
    await expect(coursesCard(page)).toContainText("No courses in this term.");
    // No term holds today: the latest that has started.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await school(page, { terms: [PAST, LATER], place: { termId: PAST.id } });
    await page.reload();
    await ready(page, /^Grades\b/);
    await expect(termSelect(page)).toContainText("E2E Past Term");
    await expect(courseRow(page)).toBeVisible();
    // Nothing has started: All Terms.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await school(page, { terms: [LATER], place: { termId: LATER.id } });
    await page.reload();
    await ready(page, /^Grades\b/);
    await expect(termSelect(page)).toContainText("All Terms");
  });

  test("GRD-03 · each course links to its Gradebook with its term and average, under a column headed for when averages refresh", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await school(page);
    await open(page, "/grades", /^Grades\b/);
    for (const name of ["Course", "Term", "Average Grade", "Updated"])
      await expect(
        coursesCard(page).getByRole("columnheader", { name, exact: true }),
      ).toBeVisible();
    const row = courseRow(page);
    await expect(row.getByRole("link", { name: seed!.courseName })).toHaveAttribute(
      "href",
      /\/courses\/[^/]+\?tab=gradebook$/,
    );
    await expect(row).toContainText("E2E Current Term");
    await expect(row).toContainText("refreshes within an hour");
  });

  test("GRD-04 · an average reads as a percent, — with none, Couldn’t load this in red, and after a term change the loading indicator holds until every average answers", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    test.setTimeout(180_000);
    await school(page);
    await page.route(AVERAGE, (route) => route.fulfill({ json: { data: { average: 0.83 } } }));
    await open(page, "/grades", /^Grades\b/);
    await expect(courseRow(page)).toContainText("83%");
    await page.unroute(AVERAGE);
    await notFound(page, AVERAGE);
    await page.reload();
    await ready(page, /^Grades\b/);
    await expect(courseRow(page).getByRole("cell").nth(2)).toHaveText("—");
    await page.unroute(AVERAGE);
    await serverError(page, AVERAGE);
    await page.reload();
    await ready(page, /^Grades\b/);
    const failed = courseRow(page).getByText("Couldn’t load this");
    await expect(failed).toBeVisible();
    await expect(failed).toHaveClass(/text-destructive/);
    // A term change: the indicator alone until the new averages answer, no row meanwhile.
    await page.unroute(AVERAGE);
    await page.route(AVERAGE, (route) => route.fulfill({ json: { data: { average: 0.5 } } }));
    await school(page, { extra: [{ courseId: ghost(), termId: PAST.id }] });
    await nameGhost(page);
    await page.reload();
    await ready(page, /^Grades\b/);
    const release = await holdBack(page, AVERAGE);
    await pick(page, "Term", "E2E Past Term");
    await expect(coursesCard(page).getByRole("status", { name: "Loading…" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(courseRow(page, "E2E Ghost Course")).toBeHidden();
    release();
    await expect(courseRow(page, "E2E Ghost Course")).toContainText("50%", { timeout: 30_000 });
  });

  test("GRD-05 · a past term keeps its placed courses and their averages; no courses reads per term or All Terms; a failed read says so", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await school(page, { place: { termId: PAST.id } });
    await cohort(page);
    await letters(page, () => letter("B", 0.8));
    await page.route(AVERAGE, (route) => route.fulfill({ json: { data: { average: 0.71 } } }));
    await open(page, "/grades", /^Grades\b/);
    await expect(coursesCard(page)).toContainText("No courses in this term.");
    await pick(page, "Term", "E2E Past Term");
    await expect(courseRow(page)).toContainText("71%");
    await pick(page, "Grade Level", "E2E Grade");
    await expect(report(page).getByRole("columnheader").nth(1)).toHaveAttribute(
      "title",
      seed!.courseName,
      {
        timeout: 60_000,
      },
    );
    // No course at all.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(COURSE_SEARCH, (route) =>
      route.fulfill({ json: { results: [], next: null } }),
    );
    await editSchoolData(page, (sis) => ({ ...sis, sections: [] }));
    await page.reload();
    await ready(page, /^Grades\b/);
    await pick(page, "Term", "All Terms");
    await expect(coursesCard(page)).toContainText("No courses.");
    await expect(coursesCard(page)).not.toContainText("No courses in this term.");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await serverError(page, COURSE_SEARCH, "E2E catalog outage");
    await page.reload();
    await ready(page, /^Grades\b/);
    await expect(coursesCard(page)).toContainText("Couldn’t load this");
    await expect(coursesCard(page)).toContainText("E2E catalog outage");
  });

  test("GRD-06 · Course Grade Report says it is running, or that its completed run is still current, with a link to Reports, a refusal says why, and User mode has neither button nor where-tip", async ({
    page,
  }) => {
    await open(page, "/grades", /^Grades\b/);
    await page.route(NEW_REPORT, (route) =>
      route.fulfill({ status: 400, json: { detail: "E2E report refused" } }),
    );
    await page.getByRole("button", { name: "Course Grade Report" }).click();
    await toast(page, /E2E report refused/);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    // A completed run the platform hands back instead of a new one says so (D-145).
    const completed = {
      report_id: "e2e-completed",
      report_name: "course-grade-report",
      state: "completed",
      created_at: new Date(Date.now() - 3_600_000).toISOString(),
      expires: new Date(Date.now() + 86_400_000).toISOString(),
    };
    await page.route(NEW_REPORT, (route) =>
      route.fulfill({ status: 200, json: { data: completed } }),
    );
    await page.getByRole("button", { name: "Course Grade Report" }).click();
    await toast(
      page,
      /The course grade report from .+ is still current — find it under Reports/,
      30_000,
    );
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "is running" })).toHaveCount(
      0,
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Course Grade Report" }).click();
    // The toast helper closes the toast, so its link is clicked first: the platform starts a run
    // or hands back its still-current one.
    const answer = page.locator("[data-sonner-toast]").filter({
      hasText:
        /The course grade report (is running|from .+ is still current) — find it under Reports/,
    });
    await answer.getByRole("link", { name: "Reports" }).click({ timeout: 60_000 });
    await page.waitForURL(/\/reports$/, { timeout: 15_000 });
    try {
      await setAdminMode(page, false);
      await open(page, "/grades", /^Grades\b/);
      await expect(page.getByRole("button", { name: "Course Grade Report" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Where does this come from?" })).toHaveCount(0);
    } finally {
      await setAdminMode(page, true);
    }
  });
});

test.describe("report grades — the term report", () => {
  test("GRD-07 · a term and a level with a cohort group show the term report — names linking to Grades, a column per course, a GPA — behind the loading indicator alone until every cell answers", async ({
    page,
  }) => {
    skipUnless(seed && STUDENT, NO_STUDENT);
    test.setTimeout(180_000);
    await school(page);
    await cohort(page);
    await letters(page, () => letter("B", 0.8));
    await open(page, "/grades", /^Grades\b/);
    const release = await holdBack(page, PROGRESS);
    await pick(page, "Grade Level", "E2E Grade");
    await expect(page.getByRole("status", { name: "Loading…" }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("heading", { level: 2, name: /^Term Report · / })).toBeHidden();
    release();
    const heading = page.getByRole("heading", {
      level: 2,
      name: /^Term Report · .+ \(\d+ Students?\)/,
    });
    await expect(heading).toBeVisible({ timeout: 60_000 });
    const student = report(page).getByRole("row").filter({ hasText: STUDENT });
    await expect(student.getByRole("link").first()).toHaveAttribute(
      "href",
      new RegExp(`/students/${STUDENT}\\?tab=grades$`),
    );
    const header = report(page).getByRole("columnheader");
    await expect(header.first()).toHaveText("Student");
    await expect(header.nth(1)).toHaveAttribute("title", seed!.courseName);
    await expect(header.last()).toHaveText("GPA");
  });

  test("GRD-08 · a cell reads letter and percent or —, and the GPA weighs credits on the school's scale ignoring case, naming each course it leaves out", async ({
    page,
  }) => {
    skipUnless(seed && STUDENT, NO_STUDENT);
    test.setTimeout(180_000);
    await school(page, {
      place: { termId: CURRENT.id, credits: 3 },
      extra: [{ courseId: ghost(), termId: CURRENT.id, credits: 2 }],
      edit: (sis) => ({ ...sis, gpaScale: { A: 4, B: 3, C: 2 } }),
    });
    await nameGhost(page);
    await cohort(page);
    await page.route(PROGRESS, (route) =>
      route.fulfill({
        json: decodeURIComponent(route.request().url()).includes(ghost())
          ? { course_grade: { letter_grade: "Z", percent: 0.4 } }
          : { course_grade: { letter_grade: "a", percent: 0.92 } },
      }),
    );
    await open(page, "/grades", /^Grades\b/);
    await pick(page, "Grade Level", "E2E Grade");
    const student = report(page).getByRole("row").filter({ hasText: STUDENT });
    await expect(student).toBeVisible({ timeout: 60_000 });
    const titles = await report(page)
      .getByRole("columnheader")
      .evaluateAll((hs) => hs.map((h) => h.getAttribute("title")));
    const cell = (name: string) => student.getByRole("cell").nth(titles.indexOf(name));
    await expect(cell(seed!.courseName)).toHaveText("a 92%");
    await expect(cell("E2E Ghost Course")).toHaveText("Z 40%");
    const gpa = student.getByRole("cell").last();
    await expect(gpa).toContainText("4.00");
    await expect(gpa).toContainText("Left out: GHOST (“Z” isn’t on the GPA scale)");
    // A course the student doesn't take, or that can't be read.
    await page.unroute(PROGRESS);
    await page.route(PROGRESS, (route) =>
      decodeURIComponent(route.request().url()).includes(ghost())
        ? route.fulfill({ status: 404, json: { detail: "Not found." } })
        : route.fulfill({ json: { course_grade: { letter_grade: "B", percent: 0.81 } } }),
    );
    await page.reload();
    await ready(page, /^Grades\b/);
    await pick(page, "Grade Level", "E2E Grade");
    await expect(cell("E2E Ghost Course")).toHaveText("—", { timeout: 60_000 });
    await expect(gpa).toContainText("3.00");
    await expect(gpa).toContainText("Left out: GHOST (no grade yet)");
  });

  test("GRD-09 · no level, All Terms or a level without a cohort group each get a hint naming what is missing", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await school(page, {
      edit: (sis) => ({
        ...sis,
        gradeLevels: [
          ...((sis.gradeLevels as unknown[]) ?? []),
          { id: `e2e-level-${stamp}`, name: "E2E Lonely Level", order: 998 },
        ],
      }),
    });
    await open(page, "/grades", /^Grades\b/);
    await expect(page.getByText(HINT)).toBeVisible();
    await pick(page, "Grade Level", "E2E Grade");
    await pick(page, "Term", "All Terms");
    await expect(page.getByText(HINT)).toBeVisible();
    await pick(page, "Term", "E2E Current Term");
    await pick(page, "Grade Level", "E2E Lonely Level");
    await expect(
      page.getByText(/^E2E Lonely Level has no cohort group: create it under Setup › Grade Levels/),
    ).toBeVisible();
    await page.getByRole("link", { name: "Setup › Grade Levels" }).click();
    await page.waitForURL(
      (url) => url.pathname.endsWith("/setup") && url.searchParams.get("tab") === "levels",
      {
        timeout: 15_000,
      },
    );
  });

  test("GRD-10 · an empty, deleted or unreadable cohort group says which", async ({ page }) => {
    skipUnless(seed, NO_SEED);
    await school(page);
    const level = async () => {
      await page.reload();
      await ready(page, /^Grades\b/);
      await pick(page, "Grade Level", "E2E Grade");
    };
    await page.route(GROUP, (route) =>
      route.fulfill({
        json: {
          id: seed!.cohortGroupId,
          name: "E2E Grade cohort",
          platform: 1,
          platform_key: "x",
          users: [],
        },
      }),
    );
    await open(page, "/grades", /^Grades\b/);
    await pick(page, "Grade Level", "E2E Grade");
    await expect(page.getByText("The cohort group has no members.")).toBeVisible({
      timeout: 30_000,
    });
    await page.unroute(GROUP);
    await notFound(page, GROUP);
    await level();
    await expect(
      page.getByText("The cohort group no longer exists: pick another under Setup › Grade Levels."),
    ).toBeVisible({
      timeout: 30_000,
    });
    await page.unroute(GROUP);
    await serverError(page, GROUP, "E2E group outage");
    await level();
    await expect(page.getByText("E2E group outage")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Couldn’t load this").last()).toBeVisible();
  });

  test("GRD-11 · a reload returns the term to the current one and clears the grade level", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await school(page);
    await open(page, "/grades", /^Grades\b/);
    await pick(page, "Term", "E2E Past Term");
    await pick(page, "Grade Level", "E2E Grade");
    await page.reload();
    await ready(page, /^Grades\b/);
    await expect(termSelect(page)).toContainText("E2E Current Term");
    await expect(page.getByRole("combobox", { name: "Grade Level", exact: true })).toContainText(
      "Term report for…",
    );
  });

  test("GRD-12 · a member opening /grades lands on home", async ({ browser }) => {
    skipUnless(STUDENT, NO_STUDENT);
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      const home = `/platform/${encodeURIComponent(platformOf(student))}`;
      await student.goto(`${appHost}${home}/grades`);
      await student.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
        timeout: 30_000,
      });
    });
  });

  test(
    "GRD-13 · on a phone the table drops Term and the term report scrolls inside its card with the student fixed",
    { tag: "@phone" },
    async ({ page }) => {
      skipUnless(seed && STUDENT, NO_STUDENT);
      await school(page);
      await cohort(page);
      await letters(page, () => letter("B", 0.8));
      await open(page, "/grades", /^Grades\b/);
      await expect(
        coursesCard(page).getByRole("columnheader", { name: "Term", exact: true }),
      ).toBeHidden();
      await pick(page, "Grade Level", "E2E Grade");
      await expect(report(page)).toBeVisible({ timeout: 60_000 });
      expect(await report(page).evaluate((el) => getComputedStyle(el).overflowX)).toBe("auto");
      const student = report(page).getByRole("columnheader", { name: "Student" });
      expect(await student.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    },
  );
});
