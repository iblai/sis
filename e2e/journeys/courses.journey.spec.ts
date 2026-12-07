import fs from "fs";
import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import {
  SCHOOL_DATA,
  STUDENT,
  appHost,
  changedMeanwhile,
  editSchoolData,
  holdBack,
  newerSchoolData,
  notFound,
  open,
  operatorOff,
  pickUser,
  platformOf,
  ready,
  refuse,
  seeded,
  serverError,
  setAdminMode,
  skipUnless,
  toast,
} from "../helpers";

/**
 * User Story 5 — run the school's courses: CRS-01 to CRS-50, as the test admin on the seeded
 * course. Every Settings save is put back exactly as it was stored; Enroll, the roster's Import and
 * the teachers' roles are simulated, since the SIS can't drop an enrollment (FR-052); graded work
 * and the states the throwaway platform can't produce are simulated (FR-053).
 */
const stamp = Date.now().toString(36);
const seed = seeded();
/** The platform's org, read off the seeded course: a simulated course is this platform's. */
const ORG = seed?.courseId.match(/^course-v1:([^+]+)\+/)?.[1] ?? "";
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";

const COURSE_SEARCH = /\/api\/search\/global\//;
const COURSE_METADATA = /\/api\/course_home\/v1\/course_metadata\//;
const DIRECTORY = /\/api\/core\/platform\/users\//;
const ROSTER = /\/instructor\/api\/get_students_features$/;
const IMPORT = /\/instructor\/api\/register_and_enroll_students/;
const COURSE_INVITATIONS = /\/api\/catalog\/invitations\/course\//;
const ROLE_MEMBERS = /\/instructor\/api\/list_course_role_members/;
const MODIFY_ACCESS = /\/instructor\/api\/modify_access/;
const GRADEBOOK = /\/api\/grades\/v1\/gradebook\/[^/]+\/(\?|$)/;
const GRADING_INFO = /\/api\/grades\/v1\/gradebook\/[^/]+\/grading-info/;
const BULK_UPDATE = /\/api\/grades\/v1\/gradebook\/[^/]+\/bulk-update/;
const HISTORY = /\/api\/grades\/v1\/subsection\//;
const COURSE_DETAILS = /\/api\/contentstore\/v1\/course_details\//;
const COURSE_GRADING = /\/api\/contentstore\/v1\/course_grading\//;

const WHERE_COURSES =
  "Courses are created in Studio for this platform’s organization and placed in terms here, with their subject, room and period.";
const WHERE_COURSE =
  "Content and graded assignments are authored in Studio; the roster and the scores come from the learning platform; the course’s term, subject and room are set here.";
const CONFLICT = "Someone else changed this course meanwhile — reload and try again.";
const RULE = "Earned runs from 0 to Possible, and Possible is above 0.";
const HINT =
  "Click a score to override it with a reason; totals and letters are the learning platform’s.";
const SENT = "Override sent: it shows once the learning platform applies it.";
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Json = Record<string, unknown>;
type Placement = {
  courseId: string;
  termId?: string;
  subjectId?: string;
  gradeLevelId?: string;
  roomId?: string;
  periodId?: string;
  days?: string[];
  credits?: number;
  seats?: number;
};

// ------------------------------------------------------------------ the school data and the list

const TERM = {
  id: "e2e-term-placed",
  yearId: "e2e-year-placed",
  name: "E2E Placed Term",
  start: "2099-08-01",
  end: "2099-12-15",
};
const OLD_TERM = {
  id: "e2e-term-old",
  yearId: "e2e-year-placed",
  name: "E2E Old Term",
  start: "2001-01-01",
  end: "2001-06-30",
};
const SUBJECT = { id: "e2e-subject", name: "E2E Subject" };
const LEVEL = { id: "e2e-level", name: "E2E Level", order: 998 };
const PERIOD = { id: "e2e-period", name: "E2E Period", startTime: "08:00", endTime: "08:50" };
const ROOM = { id: "e2e-room", name: "E2E Room", capacity: 10 };

const listOf = (sis: Json, key: string) => (sis[key] as unknown[] | undefined) ?? [];

/** The school data with the test's term, subject, level, period and room beside the seed's, and exactly `sections` placed (simulated, FR-053). */
const school = (page: Page, sections: Placement[], extra: Json = {}) =>
  editSchoolData(page, (sis) => ({
    ...sis,
    terms: [...listOf(sis, "terms"), TERM, OLD_TERM],
    subjects: [...listOf(sis, "subjects"), SUBJECT],
    gradeLevels: [...listOf(sis, "gradeLevels"), LEVEL],
    periods: [...listOf(sis, "periods"), PERIOD],
    rooms: [...listOf(sis, "rooms"), ROOM],
    sections,
    ...extra,
  }));

/** A school-data answer with `next` as its course's placement. */
function withPlacement(body: Json, next: Placement) {
  const metadata = (body.metadata ?? {}) as Json;
  const sis = (metadata.sis ?? {}) as { sections?: Placement[] };
  const sections = [...(sis.sections ?? []).filter((s) => s.courseId !== next.courseId), next];
  return { ...body, metadata: { ...metadata, sis: { ...sis, sections } } };
}

type Run = { course_id: string; name: string; edx_data: Json };
/** A course run as the catalog search lists it, of this platform's organization. */
const run = (key: string, name: string, edx: Json = {}): Run => ({
  course_id: `course-v1:${ORG}+${key}`,
  name,
  edx_data: {
    start_date: "2099-02-01T12:00:00Z",
    end_date: "2099-06-30T12:00:00Z",
    self_paced: false,
    ...edx,
  },
});

/** The catalog search answered with `pages`, one per offset of 100 (simulated). */
const catalog = (page: Page, ...pages: Run[][]) =>
  page.route(COURSE_SEARCH, (route) => {
    const at = Number(new URL(route.request().url()).searchParams.get("offset") ?? 0) / 100;
    return route.fulfill({
      json: {
        results: (pages[at] ?? []).map((data) => ({ type: "course", data })),
        next: at + 1 < pages.length ? "more" : null,
      },
    });
  });

/** The catalog search answered without the seeded course, as for an ended run (simulated). */
const unlist = (page: Page) =>
  page.route(COURSE_SEARCH, async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { results?: { data?: { course_id?: string } }[] };
    const results = (body.results ?? []).filter((r) => r.data?.course_id !== seed!.courseId);
    await route.fulfill({ response: res, json: { ...body, results } });
  });

/** The seeded course's page, on `tab` when given. */
const course = (tab = "") =>
  `/courses/${encodeURIComponent(seed!.courseId)}${tab ? `?tab=${tab}` : ""}`;
/** The seeded course with graded work, on its Gradebook tab. */
const gradebookPage = () =>
  `/courses/${encodeURIComponent(seed!.gradedCourseId ?? seed!.courseId)}?tab=gradebook`;
/** The seeded course's link, wherever a list shows it. */
const courseLink = (scope: Page | Locator) =>
  scope.locator(`a[href$="/courses/${encodeURIComponent(seed!.courseId)}"]`).first();
/** The seeded course's own header read from the learning platform. */
const ownMetadata = (r: { url: () => string }) =>
  COURSE_METADATA.test(r.url()) && r.url().includes(seed!.courseId);

const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]').first();
const palette = (page: Page) =>
  page.getByRole("dialog").filter({ has: page.locator("[cmdk-input]") });
const panel = (page: Page, tab: string) => page.getByRole("tabpanel", { name: tab });

/** Pick `option` in a select. */
async function choose(page: Page, select: Locator, option: string) {
  await select.click();
  await page.getByRole("listbox").getByRole("option", { name: option, exact: true }).click();
}

/** Reload with unsaved changes, choosing Leave at the browser's prompt (SHELL-38). */
async function reloadLeaving(page: Page) {
  page.once("dialog", (dialog) => void dialog.accept().catch(() => {}));
  await page.reload();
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

/** The first GET matching `match` while `go` runs: its address, body and authorization, to put it back exactly (FR-052). */
async function firstRead(page: Page, match: RegExp, go: () => Promise<unknown>) {
  const answer = page.waitForResponse((r) => match.test(r.url()) && r.request().method() === "GET");
  await go();
  const res = await answer;
  return {
    url: res.url(),
    body: (await res.json()) as Json,
    headers: { authorization: (await res.request().allHeaders()).authorization },
  };
}

/** The directory search answered with one member (simulated): a picker finds them by what is typed. */
async function member(page: Page, username: string, name: string) {
  const row = {
    user_id: 900_500,
    username,
    email: `${username}@example.com`,
    name,
    is_admin: false,
    is_staff: false,
    added_on: "2099-01-01T00:00:00Z",
  };
  await page.route(DIRECTORY, (route) =>
    new URL(route.request().url()).searchParams.get("query")
      ? route.fulfill({ json: { count: 1, next_page: null, previous_page: null, results: [row] } })
      : route.fallback(),
  );
  return row;
}

// ------------------------------------------------------------------------------------ the roster

type Learner = {
  id: number;
  username: string;
  name: string;
  email: string;
  enrollment_mode: string;
  last_login: string | null;
};
const learner = (i: number, over: Partial<Learner> = {}): Learner => ({
  id: 700_000 + i,
  username: `e2e-roster-${i}`,
  name: `E2E Roster ${i}`,
  email: `e2e-roster-${i}@example.com`,
  enrollment_mode: "audit",
  last_login: null,
  ...over,
});

/** The roster answered with `rows()` at each read (simulated); returns the number of reads so far. */
async function roster(page: Page, rows: () => Learner[]) {
  let reads = 0;
  await page.route(ROSTER, (route) => {
    reads++;
    const students = rows();
    return route.fulfill({
      json: {
        course_id: seed!.courseId,
        students,
        students_count: students.length,
        queried_features: [],
        feature_names: {},
      },
    });
  });
  return () => reads;
}

// --------------------------------------------------------------------------------- the gradebook

const block = (name: string) => `block-v1:${ORG}+E2E+2099+type@sequential+block@${name}`;
const HOMEWORK = block("homework");
const EXAM = block("exam");
/** Enough columns that the grid outgrows a narrow card. */
const QUIZZES = 10;

/** The graded work: a homework, an exam and the quizzes; the ungraded subsection gets no column. */
const gradingInfo = (frozen: boolean) => ({
  assignment_types: {},
  grades_frozen: frozen,
  subsections: [
    {
      display_name: "E2E Homework One",
      short_label: "HW 01",
      module_id: HOMEWORK,
      assignment_type: "Homework",
      graded: true,
    },
    {
      display_name: "E2E Final Exam",
      short_label: "Exam",
      module_id: EXAM,
      assignment_type: "Exam",
      graded: true,
    },
    ...Array.from({ length: QUIZZES }, (_, i) => ({
      display_name: `E2E Quiz ${i + 1}`,
      short_label: `Q${i + 1}`,
      module_id: block(`quiz${i + 1}`),
      assignment_type: "Quiz",
      graded: true,
    })),
    {
      display_name: "E2E Ungraded",
      short_label: "",
      module_id: block("ungraded"),
      assignment_type: null,
      graded: false,
    },
  ],
});

/** A learner's row: `hw` of 10 on the homework, the exam not attempted, nothing on the quizzes. */
const graded = (i: number, hw = 8, over: Json = {}) => ({
  user_id: 800_000 + i,
  username: `e2e-grade-${i}`,
  full_name: `E2E Learner ${i}`,
  percent: 0.85,
  letter_grade: "B",
  section_breakdown: [
    {
      label: "HW 01",
      subsection_name: "E2E Homework One",
      module_id: HOMEWORK,
      attempted: true,
      score_earned: hw,
      score_possible: 10,
      percent: hw / 10,
    },
    {
      label: "Exam",
      subsection_name: "E2E Final Exam",
      module_id: EXAM,
      attempted: false,
      score_earned: 0,
      score_possible: 0,
      percent: 0,
    },
  ],
  ...over,
});
type Graded = ReturnType<typeof graded>;

/** The gradebook answered from `rows()` at each read, 50 a page and searched by `user_contains` (simulated); returns the grid's reads. */
async function gradebook(page: Page, rows: () => Graded[], frozen = false) {
  const reads: URLSearchParams[] = [];
  await page.route(GRADING_INFO, (route) => route.fulfill({ json: gradingInfo(frozen) }));
  await page.route(GRADEBOOK, (route) => {
    const params = new URL(route.request().url()).searchParams;
    reads.push(params);
    const all = rows();
    const q = params.get("user_contains") ?? "";
    const matched = all.filter((r) => `${r.username} ${r.full_name}`.includes(q));
    const at = Number(params.get("cursor") ?? 0);
    const link = (n: number) => `https://lms.example/api/grades/v1/gradebook/x/?cursor=${n}`;
    return route.fulfill({
      json: {
        results: matched.slice(at, at + 50),
        next: at + 50 < matched.length ? link(at + 50) : null,
        previous: at > 0 ? link(at - 50) : null,
        total_users_count: all.length,
        filtered_users_count: matched.length,
      },
    });
  });
  return reads;
}

/** One override in a subsection's history. */
const override = (earned: number, reason: string) => ({
  created: "2026-10-28T12:00:00Z",
  history_date: "2026-11-28T12:00:00Z",
  comment: null,
  override_reason: reason,
  earned_all_override: earned,
  possible_all_override: 10,
  earned_graded_override: earned,
  possible_graded_override: 10,
  history_user: "e2e-admin",
});

/** The override history answered with `entries(url)` (simulated). */
const histories = (page: Page, entries: (url: string) => unknown[]) =>
  page.route(HISTORY, (route) =>
    route.fulfill({
      json: {
        subsection_id: "e2e",
        user_id: 800_000,
        course_id: seed!.courseId,
        history: entries(route.request().url()),
      },
    }),
  );

const editor = (page: Page) => page.locator('[data-slot="popover-content"]');
const score = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** The grid scrolls sideways inside its card while `name`'s cell stays where it is. */
async function expectLearnerFixed(page: Page, name: string) {
  const cell = panel(page, "Gradebook").getByRole("link", { name, exact: true });
  await expect(cell).toBeVisible();
  const x = (await cell.boundingBox())!.x;
  const scrolled = await panel(page, "Gradebook")
    .getByRole("table")
    .locator("xpath=..")
    .evaluate((el) => {
      el.scrollLeft = 200;
      return el.scrollLeft;
    });
  expect(scrolled, "the grid scrolls sideways inside its card").toBeGreaterThan(0);
  await expect.poll(async () => (await cell.boundingBox())!.x).toBeCloseTo(x, 0);
}

// ---------------------------------------------------------------------------------- the settings

/** A Settings card, by its heading. */
const card = (page: Page, title: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: new RegExp(`^${title}\\b`) }) });
const days = (page: Page) => page.getByRole("group", { name: "Meeting Days" });

/** Press exactly the `want` meeting days. */
async function pressDays(page: Page, want: string[]) {
  for (const d of WEEK) {
    const button = days(page).getByRole("button", { name: d, exact: true });
    if (((await button.getAttribute("aria-pressed")) === "true") !== want.includes(d))
      await button.click();
  }
}

/** The Course card shows these select texts by field, these numbers and these days pressed. */
async function courseCardShows(
  page: Page,
  selects: Record<string, string>,
  numbers: { credits: string; seats: string },
  pressed: string[],
) {
  // A select trigger's text ends with its chevron.
  for (const [id, text] of Object.entries(selects))
    await expect(page.locator(`#section-${id}`)).toContainText(text, { timeout: 60_000 });
  await expect(page.locator("#section-credits")).toHaveValue(numbers.credits);
  await expect(page.locator("#section-seats")).toHaveValue(numbers.seats);
  for (const d of WEEK)
    await expect(days(page).getByRole("button", { name: d, exact: true })).toHaveAttribute(
      "aria-pressed",
      String(pressed.includes(d)),
    );
}

type Teacher = { username: string; email: string; first_name: string; last_name: string };
const STAFF: Teacher = {
  username: "e2e-staff",
  email: "e2e-staff@example.com",
  first_name: "E2E",
  last_name: "Staff",
};
const QUIET: Teacher = { username: "e2e-quiet", email: "", first_name: "", last_name: "" };
const INSTRUCTOR: Teacher = {
  username: "e2e-inst",
  email: "e2e-inst@example.com",
  first_name: "E2E",
  last_name: "Instructor",
};

/** The course roles answered from `roles` as it stands at each read, `null` failing (simulated); returns the lists read. */
async function courseRoles(page: Page, roles: Record<string, Teacher[] | null>) {
  const reads: string[] = [];
  await page.route(ROLE_MEMBERS, (route) => {
    const rolename = new URLSearchParams(route.request().postData() ?? "").get("rolename") ?? "";
    reads.push(rolename);
    const users = roles[rolename];
    return users
      ? route.fulfill({ json: { course_id: seed!.courseId, [rolename]: users } })
      : route.fulfill({ status: 500, json: { detail: `E2E ${rolename} outage` } });
  });
  return reads;
}

const POLICY = {
  graders: [
    { type: "Homework", min_count: 3, drop_count: 1, short_label: "HW", weight: 40 },
    { type: "Exam", min_count: 1, drop_count: 0, short_label: "Ex", weight: 60 },
  ],
  grade_cutoffs: { A: 0.9, B: 0.8 },
  grace_period: null,
  minimum_grade_credit: 0.8,
};

/** The grading policy read answered with POLICY, nested as Studio answers it (simulated); returns what each save sent. */
async function grading(page: Page) {
  const sent: Json[] = [];
  await page.route(COURSE_GRADING, (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { course_details: POLICY, is_credit_course: false } });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: sent.at(-1) });
  });
  return sent;
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("run the school's courses — the list", () => {
  test.skip(!seed, "run the setup project first");

  test("CRS-01 · Courses waits for the courses and the school data, then shows its title with the whole list's count, its description and where-tip, from the sidebar, the palette or home", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const courses = await holdBack(page, COURSE_SEARCH);
    const schoolData = await holdBack(page, SCHOOL_DATA);
    const title = page.getByRole("heading", { level: 1, name: /^Courses\b/ });
    await page.goto(`${appHost}/courses`);
    await expect(page.getByRole("status", { name: "Loading…" }).first()).toBeVisible({
      timeout: 30_000,
    });
    courses();
    await page.waitForTimeout(1_000);
    await expect(title).toHaveCount(0);
    schoolData();
    await expect(title).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByText(
        "Each course is one run on the learning platform, with its term, subject, room and period set here",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_COURSES);
    // The count is the whole list's, whatever the search.
    const count = Number((await title.textContent())!.match(/(\d+)\s*$/)![1]);
    await expect(page.locator("tbody tr")).toHaveCount(count);
    await page.getByPlaceholder("Search courses…").fill(`zz-${stamp}`);
    await expect(page.getByText("No course matches")).toBeVisible();
    await expect(title).toHaveText(new RegExp(`${count}$`));
    // The sidebar, the palette and home's View All open it.
    await open(page, "/groups", /^Groups\b/);
    await sidebar(page).getByRole("link", { name: "Courses", exact: true }).click();
    await ready(page, /^Courses\b/);
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("Courses");
    await page.locator("[cmdk-input]").press("Enter");
    await page.waitForURL((url) => url.pathname.endsWith("/courses"), { timeout: 15_000 });
    await ready(page, /^Courses\b/);
    await open(page, "", /^Home\b/);
    await page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { level: 2, name: /^Most Active Courses(\s|$)/ }),
      })
      .first()
      .getByRole("link", { name: "View All" })
      .click();
    await page.waitForURL((url) => url.pathname.endsWith("/courses"), { timeout: 15_000 });
    await ready(page, /^Courses\b/);
  });

  test("CRS-02 · the list holds this platform's catalog courses and every course placed in a term, each once on one page, newest term first, then by name, unplaced last", async ({
    page,
  }) => {
    const alpha = run("ALP101+2099", "e2e alpha");
    const zeta = run("ZET101+2099", "E2E Zeta");
    const ended = run("END101+2001", "E2E Ended", {
      start_date: "2001-01-01T12:00:00Z",
      end_date: "2001-06-30T12:00:00Z",
    });
    const hidden = `course-v1:${ORG}+HID101+2001`;
    // Never another organization's: every read of the search names this platform.
    const tenants: (string | null)[] = [];
    page.on("request", (r) => {
      if (COURSE_SEARCH.test(r.url())) tenants.push(new URL(r.url()).searchParams.get("tenant"));
    });
    // The search repeats e2e alpha on its second page.
    await catalog(page, [zeta, alpha], [alpha, ended]);
    await school(page, [
      { courseId: zeta.course_id, termId: TERM.id },
      { courseId: alpha.course_id, termId: TERM.id },
      { courseId: hidden, termId: OLD_TERM.id },
    ]);
    // A placed course the search leaves out (a past term, closed enrollment, hidden) is named by the learning platform.
    await page.route(COURSE_METADATA, (route) =>
      route.request().url().includes("HID101")
        ? route.fulfill({
            json: {
              title: "E2E Hidden",
              number: "HID101",
              org: ORG,
              start: "2001-01-01T12:00:00Z",
              end: "2001-06-30T12:00:00Z",
            },
          })
        : route.fallback(),
    );
    await open(page, "/courses", /^Courses\b/);
    // The browser's alphabetical order puts "e2e alpha" before "E2E Zeta".
    await expect(page.locator("tbody").getByRole("link")).toHaveText([
      "e2e alpha",
      "E2E Zeta",
      "E2E Hidden",
      "E2E Ended",
    ]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/4$/);
    expect(tenants.length, "both pages of the search read").toBeGreaterThanOrEqual(2);
    expect(new Set(tenants)).toEqual(new Set([platformOf(page)]));
    await expect(
      page.getByText("A course shows here once the catalog lists it or it is placed in a term."),
    ).toBeVisible();
  });

  test('CRS-03 · each row shows the course over "NUMBER · run", its term, subject, level, schedule, credits and dates, "—" for anything unset', async ({
    page,
  }) => {
    const full = run("MTH301+2099", "E2E Full");
    const partial = run("ART101+2099", "E2E Partial", { end_date: null });
    const paced = run("SLF101+2099", "E2E Paced", { self_paced: true });
    // Days at either edge of UTC, which the browser's own zone would move.
    const edges = run("TZ101+2099", "E2E Zones", {
      start_date: "2099-01-01T00:00:00Z",
      end_date: "2099-12-31T23:59:00Z",
    });
    await catalog(page, [full, partial, paced, edges]);
    await school(page, [
      {
        courseId: full.course_id,
        termId: TERM.id,
        subjectId: SUBJECT.id,
        gradeLevelId: LEVEL.id,
        periodId: PERIOD.id,
        roomId: ROOM.id,
        days: ["mon", "wed", "fri"],
        credits: 3,
        seats: 30,
      },
      { courseId: partial.course_id, roomId: ROOM.id, days: ["mon", "wed"], seats: 1 },
    ]);
    await open(page, "/courses", /^Courses\b/);
    const cells = (name: string) =>
      page.getByRole("row").filter({ hasText: name }).getByRole("cell");
    await expect(cells("E2E Full")).toHaveText([
      /^E2E Full\s*MTH301 · 2099$/,
      TERM.name,
      SUBJECT.name,
      LEVEL.name,
      `${PERIOD.name} · ${ROOM.name} · Mon Wed Fri`,
      "3 · 30 seats",
      "Feb 1, 2099 – Jun 30, 2099",
    ]);
    await expect(
      page.locator("tbody").getByRole("link", { name: "E2E Full", exact: true }),
    ).toHaveAttribute("href", new RegExp(`/courses/${encodeURIComponent(full.course_id)}$`));
    await expect(cells("E2E Partial")).toHaveText([
      /^E2E Partial/,
      "—",
      "—",
      "—",
      `${ROOM.name} · Mon Wed`,
      "— · 1 seat",
      "Feb 1, 2099 – —",
    ]);
    await expect(cells("E2E Paced")).toHaveText([
      /^E2E Paced/,
      "—",
      "—",
      "—",
      "—",
      "—",
      "Self-paced",
    ]);
    // Dates reads the days Term and Dates shows, in any time zone (D-139).
    const cdp = await page.context().newCDPSession(page);
    for (const timezoneId of ["America/New_York", "Asia/Singapore"]) {
      await cdp.send("Emulation.setTimezoneOverride", { timezoneId });
      await page.reload();
      await expect(cells("E2E Zones").last(), timezoneId).toHaveText("Jan 1, 2099 – Dec 31, 2099", {
        timeout: 60_000,
      });
    }
  });

  test('CRS-04 · "Search courses…" narrows at once by name, course id or number, ignoring case, and says when nothing matches', async ({
    page,
  }) => {
    await catalog(page, [
      run("ALG101+Fall2099", "E2E Algebra"),
      run("BIO101+Spring2099", "E2E Botany"),
    ]);
    await school(page, []);
    await open(page, "/courses", /^Courses\b/);
    const search = page.getByPlaceholder("Search courses…");
    const names = page.locator("tbody").getByRole("link");
    for (const [query, found] of [
      ["e2e ALGEBRA", "E2E Algebra"],
      ["bio101", "E2E Botany"],
      ["SPRING2099", "E2E Botany"],
    ]) {
      await search.fill(query);
      await expect(names).toHaveText([found]);
    }
    await search.fill(`zz-${stamp}`);
    await expect(page.getByText("No course matches")).toBeVisible();
  });

  test("CRS-05 · each filter keeps only the courses placed in its value, shows only when the school has such values, and lists a value just saved in Setup without a reload", async ({
    page,
  }) => {
    const math = run("MTH101+2099", "E2E Math");
    const art = run("ART101+2099", "E2E Art");
    const free = run("FRE101+2099", "E2E Free");
    await catalog(page, [math, art, free]);
    await school(page, [
      {
        courseId: math.course_id,
        termId: TERM.id,
        subjectId: SUBJECT.id,
        gradeLevelId: LEVEL.id,
      },
      { courseId: art.course_id, termId: TERM.id },
    ]);
    await open(page, "/courses", /^Courses\b/);
    const names = page.locator("tbody").getByRole("link");
    const filter = (name: string) => page.getByRole("combobox", { name, exact: true });
    await choose(page, filter("Term"), TERM.name);
    await expect(names).toHaveText(["E2E Art", "E2E Math"]);
    await choose(page, filter("Term"), "All Terms");
    await expect(names).toHaveCount(3);
    await choose(page, filter("Subject"), SUBJECT.name);
    await expect(names).toHaveText(["E2E Math"]);
    await choose(page, filter("Subject"), "All Subjects");
    await choose(page, filter("Grade Level"), LEVEL.name);
    await expect(names).toHaveText(["E2E Math"]);
    // No subjects, no Subject filter.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await catalog(page, [math, art, free]);
    await school(page, [], { subjects: [] });
    await page.reload();
    await expect(filter("Term")).toBeVisible({ timeout: 60_000 });
    await expect(filter("Subject")).toHaveCount(0);
    // A subject saved in Setup shows in the filter without a reload (FR-064); the save is simulated.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    let subjects: unknown[] | null = null;
    await page.route(SCHOOL_DATA, async (route) => {
      const req = route.request();
      if (req.method() === "PATCH") {
        subjects = (req.postDataJSON() as { metadata: { sis: { subjects: unknown[] } } }).metadata
          .sis.subjects;
        return route.fulfill({ json: {} });
      }
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: { sis?: Json } };
      const sis = body.metadata?.sis ?? {};
      return route.fulfill({
        response: res,
        json: {
          ...body,
          metadata: {
            ...body.metadata,
            sis: { ...sis, subjects: subjects ?? listOf(sis, "subjects") },
          },
        },
      });
    });
    const subject = `E2E Subject ${stamp}`;
    await open(page, "/setup?tab=subjects", /^Setup\b/);
    await page.getByRole("button", { name: "Add Row" }).click();
    await page.getByLabel("Subject").last().fill(subject);
    await page.getByRole("button", { name: "Save" }).click();
    await toast(page, "Saved");
    await sidebar(page).getByRole("link", { name: "Courses", exact: true }).click();
    await ready(page, /^Courses\b/);
    await filter("Subject").click();
    await expect(
      page.getByRole("listbox").getByRole("option", { name: subject, exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test('CRS-06 · with no current course "No courses yet" says courses are created in Studio, and a search or filter with no match reads "No course matches"', async ({
    page,
  }) => {
    await catalog(page);
    await school(page, []);
    await open(page, "/courses", /^Courses\b/);
    await expect(page.getByText("No courses yet")).toBeVisible();
    await expect(
      page.getByText("Courses are created in Studio and show here once the platform lists them."),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await catalog(page, [run("ALG101+2099", "E2E Algebra")]);
    await school(page, []);
    await page.reload();
    const search = page.getByPlaceholder("Search courses…");
    await expect(search).toBeVisible({ timeout: 60_000 });
    await search.fill(`zz-${stamp}`);
    await expect(page.getByText("No course matches")).toBeVisible();
    await expect(page.getByText("No courses yet")).toHaveCount(0);
    await search.fill("");
    await choose(page, page.getByRole("combobox", { name: "Term", exact: true }), TERM.name);
    await expect(page.getByText("No course matches")).toBeVisible();
  });

  test("CRS-07 · courses or school data that can't be read say so with the reason", async ({
    page,
  }) => {
    await serverError(page, COURSE_SEARCH, "E2E catalog outage");
    await open(page, "/courses", /^Courses\b/);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E catalog outage")).toBeVisible();
    await expect(page.getByText("No courses yet")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(SCHOOL_DATA, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E school data outage" } })
        : route.fallback(),
    );
    await page.reload();
    await expect(page.getByText("E2E school data outage")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
  });

  test("CRS-08 · Courses offers no way to create a course, and /courses?new=1 shows the list", async ({
    page,
  }) => {
    await open(page, "/courses", /^Courses\b/);
    await expect(page.getByRole("button", { name: /new course/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /new course/i })).toHaveCount(0);
    await open(page, "/courses?new=1", /^Courses\b/);
    await page.waitForTimeout(1_000);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("tbody tr").first()).toBeVisible();
  });

  test("CRS-09 · a reload resets the search and the filters", async ({ page }) => {
    await open(page, "/courses", /^Courses\b/);
    const search = page.getByPlaceholder("Search courses…");
    const term = page.getByRole("combobox", { name: "Term", exact: true });
    await search.fill(`zz-${stamp}`);
    await choose(page, term, "E2E Term");
    await page.reload();
    await expect(search).toHaveValue("", { timeout: 60_000 });
    await expect(term).toContainText("All Terms");
  });

  test(
    "CRS-10 · on a phone the list shows Course and Term only, the filters sit two to a row, and nothing scrolls sideways",
    { tag: "@phone" },
    async ({ page }) => {
      await school(page, []);
      await open(page, "/courses", /^Courses\b/);
      for (const name of ["Course", "Term"])
        await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
      for (const name of ["Subject", "Grade Level", "Schedule", "Credits", "Dates"])
        await expect(page.getByRole("columnheader", { name, exact: true })).toBeHidden();
      const [term, subject, level] = await Promise.all(
        ["Term", "Subject", "Grade Level"].map((name) =>
          page.getByRole("combobox", { name, exact: true }).boundingBox(),
        ),
      );
      expect(Math.abs(term!.y - subject!.y), "Term and Subject share a row").toBeLessThan(1);
      expect(level!.y, "Grade Level starts the next row").toBeGreaterThan(
        term!.y + term!.height - 1,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    },
  );
});

test.describe("run the school's courses — a course", () => {
  test.skip(!seed, "run the setup project first");

  test("CRS-11 · a course opens from the list, the palette or a student's record, headed by its name, number, run, term and where-tip; an ended course no longer listed opens by its learning-platform name", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    test.setTimeout(150_000);
    const [, number, runKey] = seed!.courseId.match(/^course-v1:[^+]+\+([^+]+)\+([^+]+)$/)!;
    await school(page, [{ courseId: seed!.courseId, termId: TERM.id }]);
    await open(page, "/courses", /^Courses\b/);
    const name = (await courseLink(page).textContent())!.trim();
    const header = async () => {
      await page.waitForURL((url) => url.pathname.endsWith(course()), { timeout: 30_000 });
      await ready(page, name);
      await expect(
        page.getByText(`${number} · ${runKey} · ${TERM.name}`, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Where does this come from?" }).first(),
      ).toHaveAccessibleDescription(WHERE_COURSE);
    };
    await courseLink(page).click();
    await header();
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill(seed!.courseId);
    await expect(palette(page).getByRole("option").first()).toContainText(name, {
      timeout: 15_000,
    });
    await page.locator("[cmdk-input]").press("Enter");
    await header();
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=enrollment`);
    await courseLink(panel(page, "Enrollment")).click();
    await header();
    // Ended and no longer listed: out of the catalog's answer, placed nowhere.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await unlist(page);
    await school(page, []);
    const meta = page.waitForResponse(ownMetadata);
    await open(page, course());
    const { title } = (await (await meta).json()) as { title: string };
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });

  test("CRS-12 · Open in the Learning Platform opens the course in a new tab through the sign-in app, on this platform, for anyone", async ({
    page,
    browser,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const expectLink = async (p: Page) => {
      const link = p.getByRole("link", { name: "Open in the Learning Platform" });
      await expect(link).toHaveAttribute("target", "_blank");
      const to = new URL((await link.getAttribute("href"))!);
      expect(to.pathname).toMatch(/\/login$/);
      expect(to.searchParams.get("app")).toBe("skills");
      expect(to.searchParams.get("tenant")).toBe(platformOf(p));
      expect(to.searchParams.get("redirect-to")).toMatch(
        new RegExp(`/courses/${seed!.courseId.replace(/[+.]/g, "\\$&")}$`),
      );
    };
    await open(page, course());
    await expectLink(page);
    await asStudent(browser, async (student) => {
      await open(student, course());
      await expectLink(student);
    });
  });

  test("CRS-13 · Instructor Dashboard opens the course's instructor dashboard in a new tab for an admin in Admin mode, and nobody else sees it", async ({
    page,
    browser,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    await open(page, course());
    const dashboard = page.getByRole("link", { name: "Instructor Dashboard" });
    await expect(dashboard).toHaveAttribute("target", "_blank");
    expect(await dashboard.getAttribute("href")).toMatch(
      new RegExp(`/courses/${seed!.courseId.replace(/[+.]/g, "\\$&")}/instructor$`),
    );
    try {
      await setAdminMode(page, false);
      await open(page, course());
      await expect(page.getByRole("link", { name: "Instructor Dashboard" })).toHaveCount(0);
    } finally {
      await setAdminMode(page, true);
    }
    await asStudent(browser, async (student) => {
      await open(student, course());
      await expect(student.getByRole("link", { name: "Instructor Dashboard" })).toHaveCount(0);
    });
  });

  test("CRS-14 · Roster, Gradebook and Settings follow the address without a reload, keep it through one, an unknown tab shows Roster, and unsaved Settings survive a tab switch", async ({
    page,
  }) => {
    await open(page, course());
    await expect(page.getByRole("tab")).toHaveText(["Roster", "Gradebook", "Settings"]);
    await expect(page.getByRole("tab", { name: "Roster", selected: true })).toBeVisible();
    await page.evaluate(() => ((window as unknown as { e2eStayed: boolean }).e2eStayed = true));
    await page.getByRole("tab", { name: "Gradebook" }).click();
    await page.waitForURL((url) => url.searchParams.get("tab") === "gradebook", {
      timeout: 15_000,
    });
    expect(
      await page.evaluate(() => (window as unknown as { e2eStayed?: boolean }).e2eStayed),
      "the tab switch reloaded nothing",
    ).toBe(true);
    await page.reload();
    await expect(page.getByRole("tab", { name: "Gradebook", selected: true })).toBeVisible({
      timeout: 60_000,
    });
    await open(page, course("nope"));
    await expect(page.getByRole("tab", { name: "Roster", selected: true })).toBeVisible();
    await page.getByRole("tab", { name: "Settings" }).click();
    const credits = page.locator("#section-credits");
    await credits.fill("4.5");
    await page.getByRole("tab", { name: "Roster" }).click();
    await page.getByRole("tab", { name: "Settings" }).click();
    await expect(credits).toHaveValue("4.5");
  });

  test('CRS-15 · a course the learning platform doesn\'t know, by a 404 or a 400, is "Course Not Found" with Back to Courses and no tools', async ({
    page,
  }) => {
    const expectNotFound = async () => {
      await expect(
        page.getByText("Nothing on this platform matches this link. It may have been removed."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to Courses" })).toHaveAttribute(
        "href",
        /\/courses$/,
      );
      await expect(page.getByRole("tab")).toHaveCount(0);
      await expect(page.getByText("Open in the Learning Platform")).toHaveCount(0);
      await expect(page.getByText("Instructor Dashboard")).toHaveCount(0);
    };
    await notFound(page, COURSE_METADATA);
    await open(
      page,
      `/courses/${encodeURIComponent(`course-v1:${ORG}+E2E-Nobody+${stamp}`)}`,
      /^Course Not Found$/,
    );
    await expectNotFound();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(COURSE_METADATA, (route) =>
      route.fulfill({ status: 400, json: { detail: "Invalid course key." } }),
    );
    await open(page, `/courses/not-a-course-${stamp}`, /^Course Not Found$/);
    await expectNotFound();
  });

  test("CRS-16 · a course that can't be read for another reason shows its id with the reason", async ({
    page,
  }) => {
    const id = `course-v1:${ORG}+E2E-Broken+${stamp}`;
    await serverError(page, COURSE_METADATA, "E2E course outage");
    await open(page, `/courses/${encodeURIComponent(id)}`, id);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E course outage")).toBeVisible();
  });

  test("CRS-17 · a course's breadcrumbs read Courses › its name", async ({ page }) => {
    await open(page, course());
    const name = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Courses", exact: true })).toHaveAttribute(
      "href",
      /\/courses$/,
    );
    await expect(trail.locator("[aria-current='page']")).toHaveText(name);
    expect((await trail.textContent())!.endsWith(`Courses${name}`)).toBe(true);
  });
});

test.describe("run the school's courses — Roster", () => {
  test.skip(!seed, "run the setup project first");

  test("CRS-18 · the roster shows each learner's avatar and name linking to the record, email, mode in words and last login, on one page under the whole roster's count", async ({
    page,
  }) => {
    const rows = [
      learner(1, {
        name: "Ada Audit",
        enrollment_mode: "audit",
        last_login: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      }),
      learner(2, { name: "Vera Verified", enrollment_mode: "verified" }),
      learner(3, { name: "Otto Other", enrollment_mode: "e2e-unknown" }),
      ...Array.from({ length: 27 }, (_, i) => learner(i + 4)),
    ];
    await roster(page, () => rows);
    await open(page, course());
    const list = panel(page, "Roster");
    await expect(list.getByText("30 learners enrolled")).toBeVisible();
    await expect(list.locator("tbody tr")).toHaveCount(30);
    await expect(list.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
    const ada = list.getByRole("row").filter({ hasText: "Ada Audit" });
    const link = ada.getByRole("link", { name: /Ada Audit$/ });
    await expect(link).toHaveAttribute("href", /\/students\/e2e-roster-1$/);
    await expect(link.locator('[data-slot="avatar"]')).toBeVisible();
    await expect(ada.getByRole("cell")).toHaveText([
      /Ada Audit$/,
      "e2e-roster-1@example.com",
      "Audit",
      "3 days ago",
    ]);
    await expect(
      list.getByRole("row").filter({ hasText: "Vera Verified" }).getByRole("cell"),
    ).toHaveText([/Vera Verified$/, "e2e-roster-2@example.com", "Verified", "—"]);
    await expect(
      list.getByRole("row").filter({ hasText: "Otto Other" }).getByRole("cell").nth(2),
    ).toHaveText("Other");
    // The count is the whole roster's, whatever the search; one learner reads in the singular.
    await list.getByPlaceholder("Search the roster…").fill("Ada");
    await expect(list.locator("tbody tr")).toHaveCount(1);
    await expect(list.getByText("30 learners enrolled")).toBeVisible();
    rows.splice(1);
    await page.reload();
    await expect(panel(page, "Roster").getByText("1 learner enrolled")).toBeVisible({
      timeout: 60_000,
    });
  });

  test('CRS-19 · "Search the roster…" narrows by username, name or email, says when none match, and an empty roster says so', async ({
    page,
  }) => {
    const rows = [
      learner(1),
      learner(2, { username: "ghopper", name: "Grace Hopper", email: "grace@navy.example" }),
    ];
    await roster(page, () => rows);
    await open(page, course());
    const list = panel(page, "Roster");
    const search = list.getByPlaceholder("Search the roster…");
    for (const query of ["ghopper", "grace hopper", "grace@navy"]) {
      await search.fill(query);
      await expect(list.locator("tbody tr")).toHaveCount(1);
      await expect(list.locator("tbody tr")).toContainText("Grace Hopper");
    }
    await search.fill(`zz-${stamp}`);
    await expect(list.getByText("No learner matches")).toBeVisible();
    rows.length = 0;
    await page.reload();
    await expect(panel(page, "Roster").getByText("No learners enrolled yet.")).toBeVisible({
      timeout: 60_000,
    });
  });

  test("CRS-20 · Export CSV downloads the whole roster with the mode's code and the learning platform's own times, whatever the search, formulas kept as text", async ({
    page,
  }) => {
    await roster(page, () => [
      learner(1, { enrollment_mode: "verified", last_login: "2099-01-02T03:04:05Z" }),
      learner(2, { username: "@e2e-roster-2", name: "=SUM(1+1)", email: "-e2e@example.com" }),
    ]);
    await open(page, course());
    await panel(page, "Roster").getByPlaceholder("Search the roster…").fill("e2e-roster-1");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const csv = fs.readFileSync(await (await download).path(), "utf8");
    expect(csv.split("\r\n")).toEqual([
      "username,name,email,mode,last_login",
      "e2e-roster-1,E2E Roster 1,e2e-roster-1@example.com,verified,2099-01-02T03:04:05Z",
      "'@e2e-roster-2,'=SUM(1+1),'-e2e@example.com,audit,",
      "",
    ]);
  });

  test("CRS-21 · Email the Roster opens Messages with this course picked", async ({ page }) => {
    await open(page, course());
    const name = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
    await page.getByRole("link", { name: "Email the Roster" }).click();
    await page.waitForURL(
      (url) =>
        url.pathname.endsWith("/messages") && url.searchParams.get("course") === seed!.courseId,
      { timeout: 15_000 },
    );
    await ready(page, /^Messages\b/);
    await expect(page.locator("#email-section")).toContainText(name);
  });

  test("CRS-22 · Enroll invites the picked member into the course, says so, clears the picker and shows them on the roster at once; a refusal says why", async ({
    page,
  }) => {
    // Simulated: the SIS can't drop an enrollment (FR-052).
    const newcomer = await member(page, `e2e-enroll-${stamp}`, "E2E Newcomer");
    const rows = [learner(1)];
    await roster(page, () => rows);
    let sent: unknown = null;
    let refusal = false;
    await page.route(COURSE_INVITATIONS, (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      if (refusal)
        return route.fulfill({ status: 400, json: { detail: "E2E refused enrollment" } });
      sent = route.request().postDataJSON();
      rows.push(learner(2, { username: newcomer.username, name: newcomer.name }));
      return route.fulfill({ status: 201, json: { id: 7 } });
    });
    await open(page, course());
    const picker = page.getByRole("button", { name: "Pick a member to enroll", exact: true });
    await pickUser(page, picker, newcomer.username);
    await page.getByRole("button", { name: "Enroll", exact: true }).click();
    await toast(page, `${newcomer.username} enrolled`);
    // In the course's default mode: the invitation names no mode.
    expect(sent).toEqual({ course_id: seed!.courseId, username: newcomer.username });
    await expect(picker).toBeVisible();
    await expect(
      panel(page, "Roster").getByRole("row").filter({ hasText: "E2E Newcomer" }),
    ).toBeVisible();
    refusal = true;
    await pickUser(page, picker, newcomer.username);
    await page.getByRole("button", { name: "Enroll", exact: true }).click();
    await toast(page, "E2E refused enrollment");
  });

  test("CRS-23 · a roster that can't be read says so", async ({ page }) => {
    await serverError(page, ROSTER, "E2E roster outage");
    await open(page, course());
    await expect(panel(page, "Roster").getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("No learners enrolled yet.")).toHaveCount(0);
  });

  test("CRS-24 · Import CSV opens Import Students for this course, saying everyone needs an account, and previews pasted or chosen lines with the first five bad ones and why", async ({
    page,
  }) => {
    await open(page, course());
    await page.getByRole("button", { name: "Import CSV" }).click();
    const dialog = page.getByRole("dialog", { name: "Import Students" });
    await expect(dialog).toContainText(
      "Everyone in the file needs an account on the platform already: invite new students first.",
    );
    // Opened for this course: there is no course to pick.
    await expect(dialog.getByText("Into Course")).toHaveCount(0);
    const csv = dialog.getByLabel("CSV Rows");
    await csv.fill(
      [
        ...Array.from({ length: 7 }, (_, i) => `bad-${i},,,`),
        `ada-${stamp}@example.com,ada,Ada,GB`,
      ].join("\n"),
    );
    await expect(dialog.getByText("1 row ready, 7 with errors")).toBeVisible();
    const bad = dialog.getByText(/^1: bad-0 — not an email address/);
    await expect(bad).toContainText("5: bad-4 — not an email address");
    await expect(bad).not.toContainText("bad-5");
    await dialog.getByLabel("Or Pick a CSV File").setInputFiles({
      name: "students.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        `email,username,name,country\na-${stamp}@example.com,a,A,US\nb-${stamp}@example.com,b,B,US`,
      ),
    });
    await expect(dialog.getByText("2 rows ready, 0 with errors")).toBeVisible();
  });

  test("CRS-25 · Import lists what the learning platform said, counts what went in, refreshes the roster and keeps only the refused rows; one unknown email refuses the whole file", async ({
    page,
  }) => {
    // Simulated: an import enrolls, and the SIS can't drop an enrollment (FR-052).
    const reads = await roster(page, () => [learner(1)]);
    const imported: string[] = [];
    let answer: Json = {
      general_errors: [],
      row_errors: [
        { username: "e2e-bad", email: "e2e-bad@example.com", response: "E2E refused row" },
      ],
      warnings: [{ response: "E2E warning" }],
    };
    await page.route(IMPORT, (route) => {
      imported.push(route.request().url());
      return route.fulfill({ json: answer });
    });
    await open(page, course());
    await page.getByRole("button", { name: "Import CSV" }).click();
    const dialog = page.getByRole("dialog", { name: "Import Students" });
    const csv = dialog.getByLabel("CSV Rows");
    const refused = "e2e-bad@example.com,e2e-bad,E2E Bad,US";
    await csv.fill(`e2e-ok@example.com,e2e-ok,E2E Ok,US\n${refused}`);
    const before = reads();
    await dialog.getByRole("button", { name: "Import 2 Students" }).click();
    await toast(page, "1 student imported, 1 refused");
    expect(imported[0]).toContain(
      `/courses/${seed!.courseId}/instructor/api/register_and_enroll_students`,
    );
    await expect(dialog.getByText("What the Learning Platform Said")).toBeVisible();
    await expect(dialog).toContainText("e2e-bad@example.com: E2E refused row");
    await expect(dialog).toContainText("E2E warning");
    await expect.poll(reads).toBeGreaterThan(before);
    await expect(csv).toHaveValue(refused);
    // One unknown email refuses the whole file, which stays as it was.
    answer = { general_errors: [{ response: "E2E file refused" }], row_errors: [], warnings: [] };
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await toast(page, "0 students imported, 1 refused");
    await expect(dialog).toContainText("E2E file refused");
    await expect(csv).toHaveValue(refused);
    answer = { general_errors: [], row_errors: [], warnings: [] };
    await dialog.getByRole("button", { name: "Import 1 Student" }).click();
    await toast(page, "1 student imported, 0 refused");
    await expect(dialog.getByText("Every row was accepted.")).toBeVisible();
  });
});

test.describe("run the school's courses — Gradebook", () => {
  test.skip(!seed, "run the setup project first");
  // An operator's precondition, named when the platform lacks it (FR-054, T175).
  test.skip(!seed?.gradedCourseId, "a course with graded work");

  test("CRS-26 · the grid shows 50 learners at a time, each named and linked with the total and a score per graded assignment, every score a named button in the tab order; the learner stays put sideways", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const rows = [
      graded(0, 8, { full_name: "" }),
      ...Array.from({ length: 59 }, (_, i) => graded(i + 1)),
    ];
    const reads = await gradebook(page, () => rows);
    await open(page, gradebookPage());
    const grid = panel(page, "Gradebook");
    await expect(grid.locator("tbody tr")).toHaveCount(50);
    expect(reads[0].get("page_size")).toBe("50");
    await expect(grid.getByRole("columnheader")).toHaveText([
      "Learner",
      "Total",
      "HW 01",
      "Exam",
      ...Array.from({ length: QUIZZES }, (_, i) => `Q${i + 1}`),
    ]);
    await expect(grid.getByRole("columnheader", { name: "HW 01" })).toHaveAttribute(
      "title",
      "E2E Homework One",
    );
    const one = grid.getByRole("link", { name: "E2E Learner 1", exact: true });
    await expect(one).toHaveAttribute("href", /\/students\/e2e-grade-1$/);
    // A `has` locator is searched inside each row, so it starts from the page, not the panel.
    const row = grid
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: "E2E Learner 1", exact: true }) });
    await expect(row.getByText("e2e-grade-1", { exact: true })).toBeVisible();
    await expect(row.getByRole("cell").nth(1)).toHaveText(/^85%\s*B$/);
    // A learner without a name shows the username once.
    const nameless = grid.getByRole("row").filter({
      has: page.getByRole("link", { name: "e2e-grade-0", exact: true }),
    });
    await expect(nameless.getByText("e2e-grade-0")).toHaveCount(1);
    const homework = score(page, "E2E Learner 1 · E2E Homework One · 8/10");
    await expect(homework).toHaveText(/^8\/10\s*80%$/);
    await expect(score(page, "E2E Learner 1 · E2E Final Exam · —")).toHaveText("—");
    await one.focus();
    await page.keyboard.press("Tab");
    await expect(homework).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(editor(page)).toContainText("E2E Homework One");
    await page.keyboard.press("Escape");
    await expect(editor(page)).toHaveCount(0);
    // Narrow enough that the grid outgrows its card.
    await page.setViewportSize({ width: 480, height: 800 });
    await expectLearnerFixed(page, "E2E Learner 1");
    // The learning platform's own gradebook lists the test student.
    test.skip(!STUDENT, NO_STUDENT);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.reload();
    const off = page.getByText("Gradebook API not enabled");
    const student = panel(page, "Gradebook").getByRole("row").filter({ hasText: STUDENT });
    await expect(off.or(student).first()).toBeVisible({ timeout: 60_000 });
    skipUnless(!(await off.isVisible()), "the gradebook on");
    await expect(student.getByRole("link").first()).toHaveAttribute(
      "href",
      new RegExp(`/students/${STUDENT}$`),
    );
  });

  test('CRS-27 · "Find a learner…" reloads the grid from its first page with the matches over their count of all learners, Previous and Next moving 50 at a time', async ({
    page,
  }) => {
    const rows = Array.from({ length: 60 }, (_, i) => graded(i));
    const reads = await gradebook(page, () => rows);
    await open(page, gradebookPage());
    const grid = panel(page, "Gradebook");
    const count = grid.getByText(/^\d+ of \d+ learners?$/);
    const next = grid.getByRole("button", { name: "Next", exact: true });
    await expect(count).toHaveText("60 of 60 learners");
    await expect(grid.locator("tbody tr")).toHaveCount(50);
    await next.click();
    await expect(grid.getByRole("link", { name: "E2E Learner 50", exact: true })).toBeVisible();
    await expect(grid.locator("tbody tr")).toHaveCount(10);
    expect(reads.at(-1)!.get("cursor")).toBe("50");
    await grid.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(grid.getByRole("link", { name: "E2E Learner 0", exact: true })).toBeVisible();
    await next.click();
    await expect(grid.locator("tbody tr")).toHaveCount(10);
    const search = grid.getByPlaceholder("Find a learner…");
    await search.fill("E2E Learner 5");
    await expect(count).toHaveText("11 of 60 learners");
    await expect(grid.locator("tbody tr")).toHaveCount(11);
    expect(reads.at(-1)!.get("user_contains")).toBe("E2E Learner 5");
    expect(reads.at(-1)!.has("cursor"), "a search starts from the first page").toBe(false);
    await search.fill(`zz-${stamp}`);
    await expect(grid.getByText("No learner matches")).toBeVisible();
    // An empty gradebook; a reload, since the unsearched first page is the one read already.
    rows.length = 0;
    await page.reload();
    await expect(
      panel(page, "Gradebook").getByText("No learners in the gradebook yet."),
    ).toBeVisible({ timeout: 60_000 });
  });

  test("CRS-28 · without the gradebook it says the API isn't enabled with nothing to fall back on; another refusal names its reason, any other failure reads Couldn't load this", async ({
    page,
  }) => {
    await operatorOff(page, "gradebook");
    await open(page, gradebookPage());
    const grid = panel(page, "Gradebook");
    await expect(grid.getByText("Gradebook API not enabled")).toBeVisible();
    await expect(
      grid.getByText(
        "This platform does not expose the gradebook API, so grades can’t be shown or changed here.",
      ),
    ).toBeVisible();
    await expect(grid.getByRole("link")).toHaveCount(0);
    await expect(grid.getByRole("button", { name: /gradebook/i })).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await gradebook(page, () => [graded(0)]);
    await refuse(page, GRADEBOOK, "E2E gradebook refused");
    await page.reload();
    await expect(panel(page, "Gradebook").getByText("E2E gradebook refused")).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText("Gradebook API not enabled")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await gradebook(page, () => [graded(0)]);
    await serverError(page, GRADEBOOK, "E2E gradebook outage");
    await page.reload();
    await expect(panel(page, "Gradebook").getByText("Couldn’t load this")).toBeVisible({
      timeout: 60_000,
    });
  });

  test("CRS-29 · frozen grades show the Grades Frozen label with why, and no score opens", async ({
    page,
  }) => {
    await gradebook(page, () => [graded(0)], true);
    await open(page, gradebookPage());
    const grid = panel(page, "Gradebook");
    await expect(grid.getByText("Grades Frozen", { exact: true })).toBeVisible();
    await expect(
      grid.getByText(
        "The learning platform has frozen this course’s grades, so they can’t change here.",
      ),
    ).toBeVisible();
    await expect(grid.getByRole("row").filter({ hasText: "E2E Learner 0" })).toContainText("8/10");
    await expect(grid.getByRole("button", { name: /^E2E Learner 0 · / })).toHaveCount(0);
  });

  test("CRS-30 · the override hint shows where a score can change and hides when grades can't", async ({
    page,
  }) => {
    await gradebook(page, () => [graded(0)]);
    await open(page, gradebookPage());
    await expect(panel(page, "Gradebook").getByText(HINT)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await gradebook(page, () => [graded(0)], true);
    await page.reload();
    await expect(panel(page, "Gradebook").getByText("Grades Frozen", { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText(HINT)).toHaveCount(0);
  });

  test("CRS-31 · a score opens an editor with the learner, the assignment, Earned and Possible from the cell, Reason, History, Cancel and Save; an unattempted one opens empty and takes decimals", async ({
    page,
  }) => {
    await gradebook(page, () => [graded(0)]);
    await open(page, gradebookPage());
    const box = editor(page);
    const earned = box.getByLabel("Earned", { exact: true });
    const possible = box.getByLabel("Possible", { exact: true });
    await score(page, "E2E Learner 0 · E2E Homework One · 8/10").click();
    await expect(box).toContainText("E2E Learner 0");
    await expect(box).toContainText("E2E Homework One");
    await expect(earned).toHaveValue("8");
    await expect(possible).toHaveValue("10");
    await expect(box.getByLabel("Reason", { exact: true })).toHaveAttribute(
      "placeholder",
      "Why this grade changes",
    );
    for (const name of ["History", "Cancel", "Save"])
      await expect(box.getByRole("button", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    // 0 of 0 to the learning platform: empty, with no rule until something is typed.
    await score(page, "E2E Learner 0 · E2E Final Exam · —").click();
    await expect(earned).toHaveValue("");
    await expect(possible).toHaveValue("");
    await expect(box.getByText(RULE)).toHaveCount(0);
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    await earned.fill("7.5");
    await expect(box.getByText(RULE)).toBeVisible();
    await possible.fill("10.5");
    await expect(box.getByText(RULE)).toHaveCount(0);
    await expect(box.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
  });

  test("CRS-32 · an empty value, a Possible not above 0 or an Earned outside 0 to Possible states the rule, keeps Save unavailable and sends nothing", async ({
    page,
  }) => {
    const sends: string[] = [];
    await page.route(BULK_UPDATE, (route) => {
      sends.push(route.request().url());
      return route.fulfill({ status: 202, json: [{ success: true }] });
    });
    await gradebook(page, () => [graded(0)]);
    await open(page, gradebookPage());
    await score(page, "E2E Learner 0 · E2E Homework One · 8/10").click();
    const box = editor(page);
    const earned = box.getByLabel("Earned", { exact: true });
    const possible = box.getByLabel("Possible", { exact: true });
    const save = box.getByRole("button", { name: "Save", exact: true });
    for (const [e, p] of [
      ["", "10"],
      ["5", ""],
      ["5", "0"],
      ["11", "10"],
      ["-1", "10"],
    ]) {
      await earned.fill(e);
      await possible.fill(p);
      await expect(box.getByText(RULE)).toBeVisible();
      await expect(save).toBeDisabled();
    }
    await earned.fill("5");
    await possible.fill("10");
    await expect(box.getByText(RULE)).toHaveCount(0);
    await expect(save).toBeEnabled();
    expect(sends).toEqual([]);
  });

  test("CRS-33 · a valid override goes to the learning platform with its reason or the SIS's, says it was sent, closes, and the grid and History show what the platform then holds", async ({
    page,
  }) => {
    // Simulated: override history stays on the platform (FR-052); the platform applies each one here.
    let hw = 8;
    let history: unknown[] = [];
    const sent: { user_id: number; usage_id: string; grade: Json }[] = [];
    const reads = await gradebook(page, () => [graded(0, hw)]);
    await histories(page, () => history);
    await page.route(BULK_UPDATE, (route) => {
      const [item] = route.request().postDataJSON() as typeof sent;
      sent.push(item);
      hw = Number(item.grade.earned_graded_override);
      history = [override(hw, String(item.grade.comment))];
      return route.fulfill({ status: 202, json: [{ success: true }] });
    });
    await open(page, gradebookPage());
    await score(page, "E2E Learner 0 · E2E Homework One · 8/10").click();
    await editor(page).getByLabel("Earned", { exact: true }).fill("9");
    await editor(page).getByLabel("Reason", { exact: true }).fill(`E2E reason ${stamp}`);
    const before = reads.length;
    await editor(page).getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, SENT);
    await expect(editor(page)).toHaveCount(0);
    expect(sent[0]).toEqual({
      user_id: 800_000,
      usage_id: HOMEWORK,
      grade: {
        earned_graded_override: 9,
        possible_graded_override: 10,
        earned_all_override: 9,
        possible_all_override: 10,
        comment: `E2E reason ${stamp}`,
      },
    });
    const now = score(page, "E2E Learner 0 · E2E Homework One · 9/10");
    await expect(now).toBeVisible();
    expect(reads.length).toBeGreaterThan(before);
    await now.click();
    await editor(page).getByRole("button", { name: "History", exact: true }).click();
    await expect(editor(page).getByRole("listitem").filter({ hasText: "9/10" })).toContainText(
      `E2E reason ${stamp}`,
    );
    // Without a reason, the override says where it came from.
    await editor(page).getByLabel("Earned", { exact: true }).fill("10");
    await editor(page).getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, SENT);
    expect(sent[1].grade.comment).toBe("Changed in ibl.ai/sis");
  });

  test("CRS-34 · an override the learning platform refuses shows its reason or the SIS's, no success, and keeps the editor open; any other failure names its reason", async ({
    page,
  }) => {
    let answer: { status: number; json: unknown } = {
      status: 202,
      json: [{ success: false, reason: "E2E refused grade" }],
    };
    await gradebook(page, () => [graded(0)]);
    await page.route(BULK_UPDATE, (route) => route.fulfill(answer));
    await open(page, gradebookPage());
    await score(page, "E2E Learner 0 · E2E Homework One · 8/10").click();
    const earned = editor(page).getByLabel("Earned", { exact: true });
    const save = editor(page).getByRole("button", { name: "Save", exact: true });
    // Seen without closing: a click on a toast is outside the editor, which would close it.
    const said = (text: string) =>
      expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible({
        timeout: 15_000,
      });
    await earned.fill("9");
    await save.click();
    await said("E2E refused grade");
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: SENT })).toHaveCount(0);
    await expect(earned).toHaveValue("9");
    answer = { status: 202, json: [{ success: false }] };
    await save.click();
    await said("The learning platform refused this grade.");
    answer = { status: 500, json: { detail: "E2E grades outage" } };
    await save.click();
    await said("E2E grades outage");
    await expect(earned).toHaveValue("9");
  });

  test("CRS-35 · History shows each override's score, its own date and time, who made it and why, the loading indicator alone meanwhile, and says when there are none", async ({
    page,
  }) => {
    await histories(page, (url) => (url.includes(HOMEWORK) ? [override(2, "E2E reason")] : []));
    const release = await holdBack(page, HISTORY);
    await gradebook(page, () => [graded(0)]);
    await open(page, gradebookPage());
    const box = editor(page);
    await score(page, "E2E Learner 0 · E2E Homework One · 8/10").click();
    await box.getByRole("button", { name: "History", exact: true }).click();
    await expect(box.getByRole("status", { name: "Loading…" })).toBeVisible();
    await expect(box.getByRole("listitem")).toHaveCount(0);
    await expect(box.locator('[data-slot="skeleton"]')).toHaveCount(0);
    release();
    const entry = box.getByRole("listitem").filter({ hasText: "2/10" });
    await expect(entry).toContainText("Nov 28, 2026");
    await expect(entry).not.toContainText("Oct 28, 2026");
    await expect(entry).toContainText("e2e-admin");
    await expect(entry).toContainText("E2E reason");
    await page.keyboard.press("Escape");
    // The first editor finishes closing before the next opens.
    await expect(box).toHaveCount(0);
    await score(page, "E2E Learner 0 · E2E Final Exam · —").click();
    await box.getByRole("button", { name: "History", exact: true }).click();
    await expect(box.getByText("No overrides yet.")).toBeVisible();
  });

  test("CRS-36 · Cancel or a click outside closes the editor and drops what was typed", async ({
    page,
  }) => {
    await gradebook(page, () => [graded(0)]);
    await open(page, gradebookPage());
    const homework = score(page, "E2E Learner 0 · E2E Homework One · 8/10");
    const earned = editor(page).getByLabel("Earned", { exact: true });
    await homework.click();
    await earned.fill("3");
    await editor(page).getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(editor(page)).toHaveCount(0);
    await homework.click();
    await expect(earned).toHaveValue("8");
    await earned.fill("3");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(editor(page)).toHaveCount(0);
    await homework.click();
    await expect(earned).toHaveValue("8");
  });
});

test.describe("run the school's courses — Settings", () => {
  test.skip(!seed, "run the setup project first");

  test("CRS-37 · Settings shows Term and Dates, Course, Teachers and Grading Policy over where each lives, each saving on its own and keeping the others' unsaved changes", async ({
    page,
  }) => {
    await open(page, course("settings"));
    for (const title of ["Term and Dates", "Course", "Teachers", "Grading Policy"])
      await expect(card(page, title)).toBeVisible();
    await expect(
      page.getByText(
        "Dates and the grading policy live on the course run in Studio; teachers are course roles on the learning platform; the rest is the school’s own data.",
      ),
    ).toBeVisible();
    // The saves are simulated; each card keeps what the others hold unsaved.
    await page.route(SCHOOL_DATA, (route) =>
      route.request().method() === "PATCH" ? route.fulfill({ json: {} }) : route.fallback(),
    );
    await page.route(COURSE_DETAILS, (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ json: route.request().postDataJSON() })
        : route.fallback(),
    );
    const end = card(page, "Term and Dates").getByLabel("End", { exact: true });
    const credits = page.locator("#section-credits");
    const policy = card(page, "Grading Policy");
    const types = policy.getByRole("textbox", { name: /^Assignment Type \d+$/ });
    await expect(policy.getByText(/^Weights total/)).toBeVisible();
    const n = await types.count();
    await end.fill("2099-12-30");
    await policy.getByRole("button", { name: "Add Type" }).click();
    await credits.fill("2.5");
    await card(page, "Course").getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    await expect(end).toHaveValue("2099-12-30");
    await expect(types).toHaveCount(n + 1);
    await credits.fill("3");
    await card(page, "Term and Dates").getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    await expect(credits).toHaveValue("3");
    await expect(types).toHaveCount(n + 1);
  });

  test("CRS-38 · Term and Dates shows the stored days with Self-Paced and Save; a term's dates fill Start and End unsaved, a reload once Leave is chosen drops them, and Self-Paced saves with the days as stored", async ({
    page,
  }) => {
    const stored = {
      course_id: seed!.courseId,
      start_date: "2030-01-02T16:16:01.753000Z",
      end_date: "2030-06-30T20:00:00Z",
      enrollment_start: "2029-12-01T08:30:00Z",
      enrollment_end: null,
      self_paced: false,
    };
    const sent: Json[] = [];
    await page.route(COURSE_DETAILS, (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: stored });
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: sent.at(-1) });
    });
    await open(page, course("settings"));
    const dates = card(page, "Term and Dates");
    const field = (label: string) => dates.getByLabel(label, { exact: true });
    const selfPaced = dates.getByRole("checkbox", { name: "Self-Paced" });
    const showsStored = async () => {
      await expect(field("Start")).toHaveValue("2030-01-02", { timeout: 60_000 });
      await expect(field("End")).toHaveValue("2030-06-30");
      await expect(field("Enrollment Start")).toHaveValue("2029-12-01");
      await expect(field("Enrollment End")).toHaveValue("");
    };
    await showsStored();
    await expect(selfPaced).not.toBeChecked();
    await expect(dates.getByRole("button", { name: "Save", exact: true })).toBeVisible();
    await choose(page, dates.getByRole("combobox", { name: "Use a term’s dates…" }), "E2E Term");
    await expect(field("Start")).toHaveValue("2099-02-01");
    await expect(field("End")).toHaveValue("2099-06-30");
    expect(sent).toEqual([]);
    await reloadLeaving(page);
    await showsStored();
    await selfPaced.click();
    await dates.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    expect(sent[0]).toMatchObject({ ...stored, self_paced: true });
  });

  test("CRS-39 · a dates save sends unchanged days as stored, a changed start at its day's start and end at its day's end, an emptied date cleared, holds through a reload, and refuses or relays what's wrong", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const stored = await firstRead(page, COURSE_DETAILS, () => open(page, course("settings")));
    const dates = card(page, "Term and Dates");
    const field = (label: string) => dates.getByLabel(label, { exact: true });
    const save = dates.getByRole("button", { name: "Save", exact: true });
    // Simulated first: Studio's days with their times, its refusal, and what each save sends.
    const days = {
      start_date: "2099-02-01T09:30:00Z",
      end_date: "2099-06-30T17:00:00Z",
      enrollment_start: "2099-01-05T08:15:00Z",
      enrollment_end: "2099-01-31T20:00:00Z",
    };
    const studioRule = "The enrollment end date cannot be after the course end date.";
    const sent: Json[] = [];
    let refusing = true;
    await page.route(COURSE_DETAILS, (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { ...stored.body, ...days } });
      sent.push(route.request().postDataJSON());
      return refusing
        ? route.fulfill({ status: 400, json: { detail: studioRule } })
        : route.fulfill({ json: sent.at(-1) });
    });
    await page.reload();
    await expect(field("Start")).toHaveValue("2099-02-01", { timeout: 60_000 });
    for (const [label, value, why] of [
      ["Start", "", "A course needs a start date."],
      ["End", "2099-01-01", "The course ends before it starts."],
      ["Enrollment End", "2099-01-01", "Enrollment ends before it starts."],
    ] as const) {
      const was = await field(label).inputValue();
      await field(label).fill(value);
      await expect(dates.getByText(why)).toBeVisible();
      await expect(save).toBeDisabled();
      await field(label).fill(was);
    }
    expect(sent).toEqual([]);
    await save.click();
    await toast(page, studioRule);
    expect(sent[0], "unchanged days go back exactly as stored").toMatchObject(days);
    refusing = false;
    await field("Start").fill("2099-02-02");
    await field("End").fill("2099-07-01");
    await field("Enrollment Start").fill("");
    await save.click();
    await toast(page, "Saved");
    expect(sent[1]).toMatchObject({
      start_date: "2099-02-02T00:00:00Z",
      end_date: "2099-07-01T23:59:59Z",
      enrollment_start: null,
      enrollment_end: days.enrollment_end,
    });
    // Saved for real, a changed end holds through a reload; the stored dates go back exactly afterwards.
    await page.unroute(COURSE_DETAILS);
    await reloadLeaving(page);
    try {
      await expect(field("End")).toHaveValue(String(stored.body.end_date ?? "").slice(0, 10), {
        timeout: 60_000,
      });
      await field("End").fill("2099-12-30");
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await expect(field("End")).toHaveValue("2099-12-30", { timeout: 60_000 });
    } finally {
      const res = await page.request.put(stored.url, {
        headers: stored.headers,
        data: stored.body,
      });
      expect(res.ok(), "the stored dates put back").toBe(true);
    }
  });

  test("CRS-40 · the Course card shows the stored term, subject, level, period and room (each offering None), credits in halves, seats and meeting days, after a reload and for a course no longer listed", async ({
    page,
  }) => {
    await school(page, [
      {
        courseId: seed!.courseId,
        termId: TERM.id,
        subjectId: SUBJECT.id,
        gradeLevelId: LEVEL.id,
        periodId: PERIOD.id,
        roomId: ROOM.id,
        days: ["mon", "wed"],
        credits: 1.5,
        seats: 30,
      },
    ]);
    await open(page, course("settings"));
    const selects = {
      termId: TERM.name,
      subjectId: SUBJECT.name,
      gradeLevelId: LEVEL.name,
      periodId: PERIOD.name,
      roomId: ROOM.name,
    };
    await courseCardShows(page, selects, { credits: "1.5", seats: "30" }, ["Mon", "Wed"]);
    await expect(days(page).getByRole("button")).toHaveText(WEEK);
    await expect(page.locator("#section-credits")).toHaveAttribute("step", "0.5");
    // 30 seats in a room of 10: nothing checks them.
    await expect(card(page, "Course").locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(
      card(page, "Course").getByRole("button", { name: "Save", exact: true }),
    ).toBeEnabled();
    for (const id of Object.keys(selects)) {
      await page.locator(`#section-${id}`).click();
      await expect(
        page.getByRole("listbox").getByRole("option", { name: "None", exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.reload();
    await courseCardShows(page, selects, { credits: "1.5", seats: "30" }, ["Mon", "Wed"]);
    // No longer listed and placed in no term: the stored placement still opens.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await unlist(page);
    await school(page, [
      { courseId: seed!.courseId, subjectId: SUBJECT.id, credits: 2, days: ["fri"] },
    ]);
    await page.reload();
    await courseCardShows(
      page,
      { termId: "None", subjectId: SUBJECT.name },
      { credits: "2", seats: "" },
      ["Fri"],
    );
  });

  test("CRS-41 · a Course save re-reads the school data and writes only this course's placement: refused when another admin changed it, kept beside another course's change, shown by the list and a reload, 0 kept and bad numbers refused", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const stored = await firstRead(page, SCHOOL_DATA, () => open(page, course("settings")));
    const sis = (stored.body.metadata as Json | undefined)?.sis as
      | { sections?: Placement[] }
      | undefined;
    const mine = (sis?.sections ?? []).find((s) => s.courseId === seed!.courseId);
    const courseCard = card(page, "Course");
    const save = courseCard.getByRole("button", { name: "Save", exact: true });
    const credits = page.locator("#section-credits");
    const seats = page.locator("#section-seats");
    for (const [box, value, why] of [
      [credits, "-1", "Credits run in halves from 0, such as 1.5."],
      [credits, "1.25", "Credits run in halves from 0, such as 1.5."],
      [seats, "-1", "Seats are a whole number from 0."],
      [seats, "2.5", "Seats are a whole number from 0."],
    ] as const) {
      await box.fill(value);
      await expect(courseCard.getByText(why)).toBeVisible();
      await expect(save).toBeDisabled();
    }
    await reloadLeaving(page);
    // Another admin changed this course's placement meanwhile (simulated): refused, nothing
    // saved, the typed value kept, and Reload shows theirs.
    const patches: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && SCHOOL_DATA.test(r.url())) patches.push(r.url());
    });
    const theirs = await changedMeanwhile(page, SCHOOL_DATA, (body) =>
      withPlacement(body, { courseId: seed!.courseId, seats: 77 }),
    );
    await expect(credits).toBeVisible({ timeout: 60_000 });
    theirs.arm();
    await credits.fill("2");
    await save.click();
    await toast(page, CONFLICT);
    expect(patches).toEqual([]);
    await expect(credits).toHaveValue("2");
    await courseCard.getByRole("button", { name: "Reload", exact: true }).click();
    // Reload drops unsaved changes, so it asks first (SHELL-38).
    await page
      .getByRole("alertdialog", { name: "Leave without saving?" })
      .getByRole("button", { name: "Leave", exact: true })
      .click();
    await expect(seats).toHaveValue("77");
    // Another course's placement changed meanwhile (simulated): not refused, and written back beside this one.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await reloadLeaving(page);
    await ready(page);
    const other: Placement = { courseId: `course-v1:${ORG}+E2E-Other+2099`, seats: 12 };
    const meanwhile = await changedMeanwhile(page, SCHOOL_DATA, (body) =>
      withPlacement(body, other),
    );
    let written: Placement[] = [];
    await page.route(SCHOOL_DATA, (route) => {
      if (route.request().method() !== "PATCH") return route.fallback();
      written = (route.request().postDataJSON() as { metadata: { sis: { sections: Placement[] } } })
        .metadata.sis.sections;
      return route.fulfill({ json: {} });
    });
    meanwhile.arm();
    await credits.fill("2");
    await save.click();
    await toast(page, "Saved");
    expect(written).toContainEqual(other);
    expect(written.find((s) => s.courseId === seed!.courseId)?.credits).toBe(2);
    // Saved for real: the list shows it at once and a reload keeps it, 0, a None and an unticked
    // day included; this course's placement goes back exactly afterwards.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await reloadLeaving(page);
    await ready(page);
    try {
      await choose(page, page.locator("#section-termId"), "E2E Term");
      await credits.fill("0");
      await seats.fill("0");
      await pressDays(page, ["Mon", "Wed"]);
      await save.click();
      await toast(page, "Saved");
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Courses", exact: true })
        .click();
      await ready(page, /^Courses\b/);
      const row = page.getByRole("row").filter({ has: courseLink(page) });
      await expect(row.getByRole("cell").nth(1)).toHaveText("E2E Term");
      await expect(row.getByRole("cell").nth(4)).toHaveText(/Mon Wed$/);
      await expect(row.getByRole("cell").nth(5)).toHaveText(/^0\b/);
      await open(page, course("settings"));
      await courseCardShows(page, { termId: "E2E Term" }, { credits: "0", seats: "0" }, [
        "Mon",
        "Wed",
      ]);
      await choose(page, page.locator("#section-termId"), "None");
      await pressDays(page, ["Wed"]);
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await courseCardShows(page, { termId: "None" }, { credits: "0", seats: "0" }, ["Wed"]);
    } finally {
      const now = (await (
        await page.request.get(stored.url, { headers: stored.headers })
      ).json()) as { metadata?: { sis?: { sections?: Placement[] } } };
      const others = (now.metadata?.sis?.sections ?? []).filter(
        (s) => s.courseId !== seed!.courseId,
      );
      const res = await page.request.patch(stored.url, {
        headers: stored.headers,
        data: { metadata: { sis: { version: 1, sections: mine ? [...others, mine] : others } } },
      });
      expect(res.ok(), "the stored placement put back").toBe(true);
    }
  });

  test("CRS-42 · with school data unreadable or newer the Course card says so with no Save; with none it links to Setup, with no fields", async ({
    page,
  }) => {
    const courseCard = card(page, "Course");
    const save = courseCard.getByRole("button", { name: "Save", exact: true });
    await page.route(SCHOOL_DATA, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E school data outage" } })
        : route.fallback(),
    );
    await open(page, course("settings"));
    await expect(courseCard.getByText("Couldn’t load this")).toBeVisible();
    await expect(courseCard.getByText("E2E school data outage")).toBeVisible();
    await expect(save).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await newerSchoolData(page);
    await page.reload();
    await expect(
      courseCard.getByText(
        "The school data on this platform is in a newer format than this app understands.",
      ),
    ).toBeVisible({ timeout: 60_000 });
    await expect(save).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(SCHOOL_DATA, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: Json };
      const metadata = { ...body.metadata };
      delete metadata.sis;
      return route.fulfill({ response: res, json: { ...body, metadata } });
    });
    await page.reload();
    await expect(
      courseCard.getByText("Set up the school first to place this course in a term."),
    ).toBeVisible({ timeout: 60_000 });
    await expect(courseCard.getByRole("link", { name: "Go to Setup" })).toHaveAttribute(
      "href",
      /\/setup$/,
    );
    await expect(courseCard.locator("#section-termId")).toHaveCount(0);
    await expect(save).toHaveCount(0);
  });

  test("CRS-43 · Teachers lists Course Staff and Course Instructors by name and email under its hint, each list failing on its own", async ({
    page,
  }) => {
    const roles: Record<string, Teacher[] | null> = {
      staff: [STAFF, QUIET],
      instructor: [INSTRUCTOR],
    };
    await courseRoles(page, roles);
    await open(page, course("settings"));
    const teachers = card(page, "Teachers");
    await expect(teachers).toContainText(
      "Course staff on the learning platform. Adding a teacher also enrolls them.",
    );
    for (const list of ["Course Staff", "Course Instructors"])
      await expect(teachers.getByText(list, { exact: true })).toBeVisible();
    await expect(teachers.getByRole("listitem").filter({ hasText: "E2E Staff" })).toContainText(
      "e2e-staff@example.com",
    );
    await expect(teachers.getByRole("listitem").filter({ hasText: "e2e-quiet" })).toContainText(
      "—",
    );
    await expect(
      teachers.getByRole("listitem").filter({ hasText: "E2E Instructor" }),
    ).toContainText("e2e-inst@example.com");
    roles.staff = null;
    await page.reload();
    await expect(teachers.getByText("E2E staff outage")).toBeVisible({ timeout: 60_000 });
    await expect(teachers.getByText("Couldn’t load this")).toHaveCount(1);
    await expect(
      teachers.getByRole("listitem").filter({ hasText: "E2E Instructor" }),
    ).toBeVisible();
  });

  test('CRS-44 · Add Teacher gives the member picked in "Pick a member" the course staff role, says so, clears the picker and refreshes both lists and the roster; a refusal says the role change was refused', async ({
    page,
  }) => {
    // Simulated: the role enrolls them, and the SIS can't drop an enrollment (FR-052).
    const roles: Record<string, Teacher[] | null> = { staff: [], instructor: [] };
    const reads = await courseRoles(page, roles);
    const rows = [learner(1)];
    await roster(page, () => rows);
    const newcomer = await member(page, `e2e-teacher-${stamp}`, "E2E Newcomer");
    const sent: Json[] = [];
    let refusal = false;
    await page.route(MODIFY_ACCESS, (route) => {
      const form = Object.fromEntries(new URLSearchParams(route.request().postData() ?? ""));
      sent.push(form);
      if (refusal) return route.fulfill({ json: { ...form, success: "no" } });
      roles.staff = [
        {
          username: newcomer.username,
          email: newcomer.email,
          first_name: "E2E",
          last_name: "Newcomer",
        },
      ];
      rows.push(learner(2, { username: newcomer.username, name: newcomer.name }));
      return route.fulfill({ json: { ...form, success: "yes" } });
    });
    // The roster is read first, so it shows the newcomer only once it is read again.
    await open(page, course());
    await expect(panel(page, "Roster").locator("tbody tr")).toHaveCount(1);
    await page.getByRole("tab", { name: "Settings" }).click();
    const teachers = card(page, "Teachers");
    const picker = teachers.getByRole("button", { name: "Pick a member", exact: true });
    await pickUser(page, picker, newcomer.username);
    const before = reads.length;
    await teachers.getByRole("button", { name: "Add Teacher", exact: true }).click();
    await toast(page, "Teacher added");
    expect(sent[0]).toMatchObject({
      unique_student_identifier: newcomer.email,
      rolename: "staff",
      action: "allow",
    });
    await expect(picker).toBeVisible();
    await expect(teachers.getByRole("listitem").filter({ hasText: "E2E Newcomer" })).toBeVisible();
    await expect
      .poll(() => [...new Set(reads.slice(before))].sort(), { message: "both lists read again" })
      .toEqual(["instructor", "staff"]);
    await page.getByRole("tab", { name: "Roster" }).click();
    await expect(
      panel(page, "Roster").getByRole("row").filter({ hasText: "E2E Newcomer" }),
    ).toBeVisible();
    refusal = true;
    await page.getByRole("tab", { name: "Settings" }).click();
    await pickUser(page, picker, newcomer.username);
    await teachers.getByRole("button", { name: "Add Teacher", exact: true }).click();
    await toast(page, "The learning platform refused the role change");
  });

  test("CRS-45 · Remove Teacher asks first, Cancel sends nothing, a failure keeps the dialog with its reason, and confirming removes only the role of their list, one without an email by username", async ({
    page,
  }) => {
    // Simulated: the role is the platform's to keep or drop; nothing leaves the throwaway platform changed.
    const roles: Record<string, Teacher[] | null> = {
      staff: [STAFF, QUIET],
      instructor: [INSTRUCTOR],
    };
    await courseRoles(page, roles);
    const sent: Record<string, string>[] = [];
    let failing = true;
    await page.route(MODIFY_ACCESS, (route) => {
      const form = Object.fromEntries(new URLSearchParams(route.request().postData() ?? ""));
      sent.push(form);
      if (failing) return route.fulfill({ status: 500, json: { detail: "E2E role outage" } });
      roles[form.rolename] = (roles[form.rolename] ?? []).filter(
        (u) => (u.email || u.username) !== form.unique_student_identifier,
      );
      return route.fulfill({ json: { ...form, success: "yes" } });
    });
    // Every write to the learning platform's instructor and enrollment APIs, reads aside.
    const writes: string[] = [];
    page.on("request", (r) => {
      const url = r.url();
      if (
        /\/instructor\/api\/(?!list_course_role_members|get_students_features)/.test(url) ||
        (r.method() !== "GET" && /\/api\/enrollment\//.test(url))
      )
        writes.push(url);
    });
    await open(page, course("settings"));
    const teachers = card(page, "Teachers");
    const instructor = teachers.getByRole("listitem").filter({ hasText: "E2E Instructor" });
    const confirm = page.getByRole("alertdialog", {
      name: "Remove E2E Instructor from this course?",
    });
    await instructor.getByRole("button", { name: "Remove Teacher" }).click();
    await expect(confirm).toContainText(
      "They lose their course role here; their account and their other courses stay.",
    );
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toHaveCount(0);
    expect(sent).toEqual([]);
    await instructor.getByRole("button", { name: "Remove Teacher" }).click();
    await confirm.getByRole("button", { name: "Remove Teacher" }).click();
    await toast(page, "E2E role outage");
    await expect(confirm).toBeVisible();
    failing = false;
    await confirm.getByRole("button", { name: "Remove Teacher" }).click();
    await toast(page, "Teacher removed");
    await expect(instructor).toHaveCount(0);
    expect(sent.at(-1)).toMatchObject({
      unique_student_identifier: "e2e-inst@example.com",
      rolename: "instructor",
      action: "revoke",
    });
    await teachers
      .getByRole("listitem")
      .filter({ hasText: "e2e-quiet" })
      .getByRole("button", { name: "Remove Teacher" })
      .click();
    await page
      .getByRole("alertdialog", { name: "Remove e2e-quiet from this course?" })
      .getByRole("button", { name: "Remove Teacher" })
      .click();
    await toast(page, "Teacher removed");
    expect(sent.at(-1)).toMatchObject({
      unique_student_identifier: "e2e-quiet",
      rolename: "staff",
      action: "revoke",
    });
    // Only the role changes: no unenrollment went out beside them.
    expect(writes.length).toBe(sent.length);
    expect(writes.every((url) => MODIFY_ACCESS.test(url))).toBe(true);
  });

  test("CRS-46 · the Grading Policy shows each type's name, Count, Drop, Weight % and Remove, the weights' total, Add Type, the cutoffs with Add Letter and a Remove each, and Save, every input named", async ({
    page,
  }) => {
    await grading(page);
    await open(page, course("settings"));
    const policy = card(page, "Grading Policy");
    for (const [i, g] of POLICY.graders.entries()) {
      const n = i + 1;
      await expect(
        policy.getByRole("textbox", { name: `Assignment Type ${n}`, exact: true }),
      ).toHaveValue(g.type);
      for (const [label, value] of [
        ["Count", g.min_count],
        ["Drop", g.drop_count],
        ["Weight %", g.weight],
      ] as const)
        await expect(
          policy.getByRole("spinbutton", { name: `${label} ${n}`, exact: true }),
        ).toHaveValue(String(value));
      await expect(
        policy.getByRole("button", { name: `Remove Assignment Type ${n}`, exact: true }),
      ).toBeVisible();
    }
    await expect(policy.getByText("Letter Cutoffs")).toBeVisible();
    for (const [i, [letter, cut]] of Object.entries(POLICY.grade_cutoffs).entries()) {
      await expect(
        policy.getByRole("textbox", { name: `Letter ${i + 1}`, exact: true }),
      ).toHaveValue(letter);
      await expect(
        policy.getByRole("spinbutton", { name: `Cutoff ${i + 1}`, exact: true }),
      ).toHaveValue(String(Math.round(cut * 100)));
      await expect(
        policy.getByRole("button", { name: `Remove Cutoff ${i + 1}`, exact: true }),
      ).toBeVisible();
    }
    for (const name of ["Add Type", "Add Letter", "Save"])
      await expect(policy.getByRole("button", { name, exact: true })).toBeVisible();
    // Quiet at 100, red otherwise.
    const total = policy.getByText(/^Weights total \d+%$/);
    await expect(total).toHaveText("Weights total 100%");
    const quiet = await total.evaluate((el) => getComputedStyle(el).color);
    await policy.getByRole("spinbutton", { name: "Weight % 1", exact: true }).fill("30");
    await expect(total).toHaveText("Weights total 90%");
    expect(await total.evaluate((el) => getComputedStyle(el).color)).not.toBe(quiet);
  });

  test("CRS-47 · a broken policy keeps Save unavailable and names each broken rule, the total red when the weights miss 100; weights making 100 when rounded pass", async ({
    page,
  }) => {
    const sent = await grading(page);
    await open(page, course("settings"));
    const policy = card(page, "Grading Policy");
    const save = policy.getByRole("button", { name: "Save", exact: true });
    const input = (name: string) =>
      policy.getByRole(/^(Assignment Type|Letter) /.test(name) ? "textbox" : "spinbutton", {
        name,
        exact: true,
      });
    for (const [name, value, why] of [
      ["Assignment Type 1", "", "Every assignment type needs a name."],
      ["Count 1", "0", "Count is a whole number of at least 1."],
      ["Drop 1", "3", "Drop is a whole number below Count."],
      ["Weight % 1", "150", "Each weight runs from 0 to 100."],
      ["Letter 2", "A", "Each letter appears once among the cutoffs."],
      ["Cutoff 1", "120", "Each cutoff runs from 0 to 100."],
      ["Cutoff 2", "95", "Each cutoff is lower than the one before it."],
    ] as const) {
      const box = input(name);
      const was = await box.inputValue();
      await box.fill(value);
      await expect(policy.getByText(why)).toBeVisible();
      await expect(save).toBeDisabled();
      await box.fill(was);
      await expect(policy.getByText(why)).toHaveCount(0);
    }
    await input("Weight % 2").fill("50");
    await expect(policy.getByText("Weights total 90%")).toBeVisible();
    await expect(save).toBeDisabled();
    // 33.3, 33.3 and 33.4 make 100.
    await policy.getByRole("button", { name: "Add Type", exact: true }).click();
    await input("Assignment Type 3").fill("Quiz");
    for (const [i, weight] of [
      [1, "33.3"],
      [2, "33.3"],
      [3, "33.4"],
    ] as const)
      await input(`Weight % ${i}`).fill(weight);
    await expect(policy.getByText("Weights total 100%")).toBeVisible();
    await expect(save).toBeEnabled();
    expect(sent).toEqual([]);
  });

  test("CRS-48 · a type or cutoff added and dropped by a reload changes nothing; saved, it holds through a reload, a removed type gone", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const stored = await firstRead(page, COURSE_GRADING, () => open(page, course("settings")));
    const policy = card(page, "Grading Policy");
    const types = policy.getByRole("textbox", { name: /^Assignment Type \d+$/ });
    const letters = policy.getByRole("textbox", { name: /^Letter \d+$/ });
    const loaded = policy.getByText(/^Weights total/);
    await expect(loaded).toBeVisible();
    const n = await types.count();
    const cuts = await letters.count();
    await policy.getByRole("button", { name: "Add Type", exact: true }).click();
    await policy.getByRole("button", { name: "Add Letter", exact: true }).click();
    await expect(types).toHaveCount(n + 1);
    await expect(letters).toHaveCount(cuts + 1);
    await reloadLeaving(page);
    await expect(loaded).toBeVisible({ timeout: 60_000 });
    await expect(types).toHaveCount(n);
    await expect(letters).toHaveCount(cuts);
    // Saved for real: a type added, then removed, each held through a reload; the stored policy
    // goes back exactly afterwards.
    const added = policy.getByRole("textbox", { name: `Assignment Type ${n + 1}`, exact: true });
    try {
      await policy.getByRole("button", { name: "Add Type", exact: true }).click();
      await added.fill(`E2E Type ${stamp}`);
      await policy.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await page.reload();
      await expect(added).toHaveValue(`E2E Type ${stamp}`, { timeout: 60_000 });
      await policy
        .getByRole("button", { name: `Remove Assignment Type ${n + 1}`, exact: true })
        .click();
      await policy.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await page.reload();
      await expect(loaded).toBeVisible({ timeout: 60_000 });
      await expect(types).toHaveCount(n);
    } finally {
      const nested = stored.body.course_details as Json | undefined;
      const res = await page.request.post(stored.url, {
        headers: stored.headers,
        data: nested ? { ...nested, is_credit_course: stored.body.is_credit_course } : stored.body,
      });
      expect(res.ok(), "the stored grading policy put back").toBe(true);
    }
  });

  test(
    "CRS-49 · on a phone the tabs wrap, the roster hides emails, the gradebook scrolls sideways inside its card with the learner fixed, and the Settings cards stack",
    { tag: "@phone" },
    async ({ page }) => {
      await roster(page, () => [learner(1)]);
      await gradebook(page, () => [graded(0)]);
      await open(page, course());
      await expect(page.getByRole("tablist")).toHaveCSS("flex-wrap", "wrap");
      for (const name of ["Roster", "Gradebook", "Settings"])
        await expect(page.getByRole("tab", { name })).toBeInViewport();
      await expect(
        panel(page, "Roster").getByRole("link", { name: /E2E Roster 1$/ }),
      ).toBeVisible();
      await expect(panel(page, "Roster").getByText("e2e-roster-1@example.com")).toBeHidden();
      await page.getByRole("tab", { name: "Gradebook" }).click();
      await expectLearnerFixed(page, "E2E Learner 0");
      await page.getByRole("tab", { name: "Settings" }).click();
      const boxes: { x: number; y: number; height: number }[] = [];
      for (const title of ["Term and Dates", "Course", "Teachers", "Grading Policy"]) {
        await expect(card(page, title)).toBeVisible();
        boxes.push((await card(page, title).boundingBox())!);
      }
      for (let i = 1; i < boxes.length; i++) {
        expect(Math.abs(boxes[i].x - boxes[0].x), "the cards share one column").toBeLessThan(1);
        expect(boxes[i].y, "each card sits below the one before").toBeGreaterThanOrEqual(
          boxes[i - 1].y + boxes[i - 1].height,
        );
      }
    },
  );

  test("CRS-50 · a course neither listed nor placed opens from a link by its learning-platform name with an empty Course card, and once placed joins the list", async ({
    page,
  }) => {
    // Simulated: the catalog leaves the seeded course out, the school data places it nowhere, and
    // the placement is kept by the page instead of the platform.
    await unlist(page);
    let written: Placement[] | null = null;
    await page.route(SCHOOL_DATA, async (route) => {
      const req = route.request();
      if (req.method() === "PATCH") {
        written = (req.postDataJSON() as { metadata: { sis: { sections: Placement[] } } }).metadata
          .sis.sections;
        return route.fulfill({ json: {} });
      }
      const res = await route.fetch();
      const body = (await res.json()) as { metadata?: { sis?: { sections?: Placement[] } } };
      const sis = body.metadata?.sis ?? {};
      const sections = written ?? (sis.sections ?? []).filter((s) => s.courseId !== seed!.courseId);
      return route.fulfill({
        response: res,
        json: { ...body, metadata: { ...body.metadata, sis: { ...sis, sections } } },
      });
    });
    const meta = page.waitForResponse(ownMetadata);
    await open(page, course("settings"));
    const { title } = (await (await meta).json()) as { title: string };
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await courseCardShows(
      page,
      { termId: "None", subjectId: "None", gradeLevelId: "None", periodId: "None", roomId: "None" },
      { credits: "", seats: "" },
      [],
    );
    await choose(page, page.locator("#section-termId"), "E2E Term");
    await card(page, "Course").getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    await open(page, "/courses", /^Courses\b/);
    await expect(courseLink(page)).toHaveText(title);
    await expect(
      page
        .getByRole("row")
        .filter({ has: courseLink(page) })
        .getByRole("cell")
        .nth(1),
    ).toHaveText("E2E Term");
  });
});
