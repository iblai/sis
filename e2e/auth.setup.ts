import { test as setup, expect, type Page } from "@playwright/test";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { STUDENT, open, passwordSignIn, pickUser, toast } from "./helpers";

dotenv.config({ path: path.resolve(__dirname, ".env.development") });

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const AUTH_DIR = path.resolve(__dirname, "../playwright/.auth");

setup.setTimeout(120_000);

export async function signIn(page: Page, email: string, password: string, file: string) {
  await passwordSignIn(page, email, password);
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  await page.context().storageState({ path: path.join(AUTH_DIR, file) });
}

setup("authenticate", async ({ page }) => {
  const email = process.env.PLAYWRIGHT_USERNAME || "";
  const password = process.env.PLAYWRIGHT_PASSWORD || "";
  if (!email || !password) {
    throw new Error(
      "PLAYWRIGHT_USERNAME and PLAYWRIGHT_PASSWORD must be set in e2e/.env.development: run pnpm e2e:accounts",
    );
  }
  // Keyed by project name (setup-chromium, …): the journeys, scripts/screenshots.mjs and scripts/probe-lms.mjs read it.
  await signIn(page, email, password, `user-${setup.info().project.name}.json`);
});

setup("authenticate the member", async ({ page, browserName }) => {
  const email = process.env.PLAYWRIGHT_MEMBER_USERNAME || "";
  const password = process.env.PLAYWRIGHT_MEMBER_PASSWORD || "";
  setup.skip(
    !email || !password,
    "no student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*): pnpm e2e:accounts creates one",
  );
  await signIn(page, email, password, `member-${browserName}.json`);
});

setup("authenticate the community-only account", async ({ page, browserName }) => {
  const email = process.env.PLAYWRIGHT_COMMUNITY_USERNAME || "";
  const password = process.env.PLAYWRIGHT_COMMUNITY_PASSWORD || "";
  // A test account the journeys need, not an operator setting: missing, the run fails (FR-051).
  if (!email || !password)
    throw new Error(
      "no community-only account in e2e/.env.development (PLAYWRIGHT_COMMUNITY_*): made once by signing up (research R5)",
    );
  await signIn(page, email, password, `community-${browserName}.json`);
});

/** A list editor section of Setup, by its heading. */
const section = (page: Page, heading: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: heading, exact: true }) });

/** Moves a course's Studio start to a fixed past day when it lies in the future; other dates stay as stored. */
async function startCourse(page: Page, courseId: string) {
  const read = page.waitForResponse(
    (r) =>
      /\/api\/contentstore\/v1\/course_details\//.test(r.url()) && r.request().method() === "GET",
    { timeout: 60_000 },
  );
  await open(page, `/courses/${encodeURIComponent(courseId)}?tab=settings`);
  const res = await read;
  const body = (await res.json()) as { start_date?: string | null };
  if (body.start_date && Date.parse(body.start_date) <= Date.now()) return;
  const put = await page.request.put(res.url(), {
    headers: { authorization: (await res.request().allHeaders()).authorization },
    data: { ...body, start_date: "2020-01-01T00:00:00Z" },
  });
  expect(put.ok(), `the seeded course's start moved to the past (${put.status()})`).toBe(true);
}

/** How many listed courses the seed opens looking for graded work. */
const GRADED_SCAN = 15;

/** Whether the course's gradebook lists a graded subsection: false when it has none, null when the gradebook is off. */
async function hasGradedWork(page: Page, courseId: string): Promise<boolean | null> {
  const info = page.waitForResponse(
    (r) => /\/api\/grades\/v1\/gradebook\/[^/]+\/grading-info/.test(r.url()),
    { timeout: 60_000 },
  );
  await page.goto(`${APP_HOST}/courses/${encodeURIComponent(courseId)}?tab=gradebook`);
  const res = await info;
  if (!res.ok()) return null;
  const body = (await res.json()) as { subsections?: { graded?: boolean }[] };
  return (body.subsections ?? []).some((s) => s.graded);
}

/**
 * The seeded course when it has graded work, else the first listed course that has, with the
 * student enrolled in it through the roster; null when the platform has none or the gradebook is off.
 */
async function seedGradedCourse(page: Page, seededId: string): Promise<string | null> {
  if (seededId) {
    const own = await hasGradedWork(page, seededId);
    if (own) return seededId;
    if (own === null) return null;
  }
  await open(page, "/courses", /^Courses\b/);
  const links = page.locator('tbody a[href*="/courses/"]');
  const ids = (await links.evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? "")))
    .map((h) => decodeURIComponent(h.split("/courses/")[1] ?? ""))
    .filter((id) => id && id !== seededId)
    .slice(0, GRADED_SCAN);
  for (const id of ids) {
    const graded = await hasGradedWork(page, id);
    if (graded === null) return null;
    if (!graded) continue;
    if (STUDENT) {
      await open(page, `/courses/${encodeURIComponent(id)}`);
      const roster = page.getByRole("tabpanel", { name: "Roster" });
      await expect(
        roster.locator("table").or(roster.getByText("No learners enrolled yet.")).first(),
      ).toBeVisible({ timeout: 60_000 });
      if ((await roster.getByRole("row").filter({ hasText: STUDENT }).count()) === 0) {
        await pickUser(
          page,
          page.getByRole("button", { name: "Pick a member to enroll", exact: true }),
          STUDENT,
        );
        await page.getByRole("button", { name: "Enroll", exact: true }).click();
        await toast(page, `${STUDENT} enrolled`, 60_000);
      }
    }
    return id;
  }
  return null;
}

/**
 * The school baseline every journey relies on, created once and never removed:
 * a 2099 year and term (never "current", so the Grades pages keep their
 * default), a grade level with its cohort group, the default student fields,
 * the e2e student's required record values and their enrollment in one course;
 * before that, the admin's own first run (the SDK setup flow) walked once.
 * Idempotent: a second run changes nothing. Writes playwright/.auth/seed.json.
 */
setup("seed the school", async ({ browser }) => {
  setup.setTimeout(300_000);
  const context = await browser.newContext({
    storageState: path.join(AUTH_DIR, `user-${setup.info().project.name}.json`),
  });
  const page = await context.newPage();
  // A write that never answers is the usual failure here: name it.
  const failures: string[] = [];
  page.on("response", (res) => {
    if (res.status() < 400) return;
    void res
      .text()
      .catch(() => "")
      .then((body) =>
        failures.push(
          `${res.status()} ${res.request().method()} ${res.url()}\n  ${body.slice(0, 400)}`,
        ),
      );
  });
  page.on("requestfailed", (req) => failures.push(`failed ${req.method()} ${req.url()}`));
  try {
    // 0. The admin's first run is the SDK setup flow (/iblai-vibe-house-journeys):
    // walk it once, so Setup opens instead of the wizard from here on.
    await page.goto(`${APP_HOST}/`);
    await page.waitForURL(/\/platform\/[^/?#]+/, { timeout: 60_000 });
    // The flow asks only what is missing: each step is taken when it shows.
    const orgName = page.getByLabel("Organization name");
    const sector = page.getByRole("radio", { name: "Higher Education" });
    const invite = page.getByRole("heading", { name: "Invite your team" });
    const homeH1 = page.getByRole("heading", { level: 1, name: /^Home\b/ });
    await expect(orgName.or(sector).or(invite).or(homeH1).first()).toBeVisible({ timeout: 60_000 });
    if (!(await homeH1.isVisible())) {
      if (await orgName.isVisible()) {
        await orgName.fill("E2E School");
        await page.getByRole("button", { name: "Continue" }).click();
      }
      await expect(sector.or(invite).first()).toBeVisible({ timeout: 30_000 });
      if (await sector.isVisible()) {
        await sector.click();
        await page.getByRole("button", { name: "Continue" }).click();
      }
      await expect(invite).toBeVisible({ timeout: 30_000 });
      await page.getByRole("button", { name: /^(Continue|Skip for now)$/ }).click();
      await page.getByRole("button", { name: "Complete" }).click();
      await page.waitForURL((u) => !u.pathname.includes("/onboarding"), { timeout: 60_000 });
    }

    // 1. Year and term.
    await open(page, "/setup?tab=terms", /^Setup\b/);
    const years = section(page, "School Years");
    if ((await years.locator('input[value="E2E Year"]').count()) === 0) {
      await years.getByRole("button", { name: "Add Row" }).click();
      await years.getByLabel("Year").last().fill("E2E Year");
      await years.getByLabel("Start", { exact: true }).last().fill("2099-01-01");
      await years.getByLabel("End", { exact: true }).last().fill("2099-12-31");
      await years.getByRole("button", { name: "Save" }).click();
      await toast(page, "Saved");
      await page.reload();
      await expect(years.locator('input[value="E2E Year"]')).toBeVisible({ timeout: 30_000 });
    }
    const terms = section(page, "Terms");
    if ((await terms.locator('input[value="E2E Term"]').count()) === 0) {
      await terms.getByRole("button", { name: "Add Row" }).click();
      await terms.getByLabel("Term").last().fill("E2E Term");
      await terms.getByRole("combobox", { name: "Year" }).last().click();
      await page
        .getByRole("listbox")
        .getByRole("option", { name: "E2E Year", exact: true })
        .click();
      await terms.getByLabel("Start", { exact: true }).last().fill("2099-02-01");
      await terms.getByLabel("End", { exact: true }).last().fill("2099-06-30");
      await terms.getByRole("button", { name: "Save" }).click();
      await toast(page, "Saved");
    }

    // 2. A grade level with a cohort group.
    await open(page, "/setup?tab=levels", /^Setup\b/);
    const level = page.getByRole("row").filter({ has: page.locator('input[value="E2E Grade"]') });
    if ((await level.count()) === 0) {
      await page.getByRole("button", { name: "Add Row" }).click();
      await page.getByLabel("Level").last().fill("E2E Grade");
      await page.getByLabel("Order").last().fill("999");
      await level.getByRole("button", { name: "Create Cohort Group" }).click();
      await toast(page, /created/);
      await page.getByRole("button", { name: "Save" }).click();
      await toast(page, "Saved");
      await page.reload();
    }
    // The level's cohort group: its link (/groups/<id>) once D-69 lands, its "Group #id" until then.
    const link = level.locator('a[href*="/groups/"]');
    // The group's name loads after the row: wait for either form before reading it.
    await expect(link.or(level.getByText(/Group #\d+/)).first()).toBeVisible({ timeout: 30_000 });
    const cohortGroupId = Number(
      (await link.count())
        ? (await link.first().getAttribute("href"))!.match(/\/groups\/(\d+)/)![1]
        : (await level.getByText(/Group #\d+/).textContent({ timeout: 30_000 }))!.match(
            /#(\d+)/,
          )![1],
    );

    // 3. The default student fields.
    await open(page, "/setup?tab=fields", /^Setup\b/);
    await page.getByRole("button", { name: "Seed Defaults" }).click();
    await toast(page, /field(s)? added|already exists/);

    // 3b. The second admin holds the admin flag, as STF-09 and STF-10 expect (FR-051).
    const admin2 = (process.env.PLAYWRIGHT_ADMIN2_USERNAME || "").split("@")[0];
    if (admin2) {
      await open(page, `/staff/${encodeURIComponent(admin2)}`);
      const make = page.getByRole("button", { name: "Make Admin", exact: true });
      const remove = page.getByRole("button", { name: "Remove Admin", exact: true });
      await expect(make.or(remove).first()).toBeVisible({ timeout: 30_000 });
      if (await make.isVisible()) {
        await make.click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Make Admin" }).click();
        await toast(page, "Made a platform admin", 60_000);
      }
      await expect(remove).toBeVisible({ timeout: 30_000 });
    }

    let courseId = "";
    let courseName = "";
    if (STUDENT) {
      // 4. The student's membership and required record values.
      await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
      const reactivate = page.getByRole("button", { name: "Reactivate", exact: true });
      if (await reactivate.isVisible()) {
        await reactivate.click();
        await toast(page, "Membership reactivated", 60_000);
        await page.reload();
        await expect(page.getByRole("tab", { name: "Record" })).toBeVisible({ timeout: 30_000 });
      }
      let dirty = false;
      const studentId = page.locator("#custom-student_id");
      if ((await studentId.inputValue()) === "") {
        await studentId.fill(`E2E-${STUDENT}`);
        dirty = true;
      }
      for (const [id, option] of [
        ["#custom-grade_level", "E2E Grade"],
        ["#custom-enrollment_status", "Active"],
      ] as const) {
        const trigger = page.locator(id);
        if ((await trigger.innerText()).includes("Select…")) {
          await trigger.click();
          await page
            .getByRole("listbox")
            .getByRole("option", { name: option, exact: true })
            .click();
          dirty = true;
        }
      }
      if (dirty) {
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await toast(page, "Record saved", 60_000);
      }

      // 5. One enrollment, through a course invitation.
      await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=enrollment`);
      const enrolled = page
        .getByRole("row")
        .filter({ has: page.getByText("Enrolled", { exact: true }) });
      const pending = page.getByText(/invitations? pending/);
      if ((await enrolled.count()) === 0 && (await pending.count()) === 0) {
        await page.getByRole("button", { name: "Enroll", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "Enroll in a Course" });
        await dialog.locator("#enroll-section").click();
        await expect(page.getByRole("listbox").getByRole("option").first()).toBeVisible({
          timeout: 30_000,
        });
        await page.getByPlaceholder("Search courses…").press("Enter");
        await expect(dialog.locator("#enroll-section")).not.toContainText("Pick a course");
        await dialog.getByRole("button", { name: "Enroll", exact: true }).click();
        await toast(page, "Enrolled", 60_000);
      }
      // The enrollment list is an LMS read the invitation does not refetch.
      await expect(async () => {
        await page.reload();
        await expect(enrolled.first()).toBeVisible({ timeout: 20_000 });
      }).toPass({ timeout: 120_000, intervals: [5_000] });
      const link = enrolled.first().getByRole("link").first();
      courseName = (await link.textContent())!.trim();
      courseId = decodeURIComponent((await link.getAttribute("href"))!.split("/courses/")[1]);
    } else {
      await open(page, "/courses", /^Courses\b/);
      const link = page.getByRole("row").nth(1).getByRole("link").first();
      courseName = (await link.textContent())!.trim();
      courseId = decodeURIComponent((await link.getAttribute("href"))!.split("/courses/")[1]);
    }

    // 5b. The seeded course has started: before its start the LMS refuses a learner's progress (MEM-01).
    await startCourse(page, courseId);

    // 6. A course with graded work, the student enrolled in it, when the platform has one (FR-054).
    const gradedCourseId = await seedGradedCourse(page, courseId);

    fs.writeFileSync(
      path.join(AUTH_DIR, "seed.json"),
      JSON.stringify({ courseId, courseName, cohortGroupId, gradedCourseId }, null, 2),
    );
  } catch (err) {
    if (failures.length) console.log(`seed: requests that failed:\n${failures.join("\n")}`);
    throw err;
  } finally {
    await context.close();
  }
});
