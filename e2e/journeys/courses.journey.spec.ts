import { test, expect, type Page } from "@playwright/test";
import { ADMIN, STUDENT, open, pickCourse, pickUser, ready, seeded, toast } from "../helpers";

/**
 * Courses journey — the platform's course runs and the seeded course's
 * Roster, Gradebook and Settings tabs. CO11 reruns the course in Studio and
 * leaves that run behind on the throwaway platform (allowed by rei).
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const coursePath = (tab?: string) =>
  `/courses/${encodeURIComponent(seed!.courseId)}${tab ? `?tab=${tab}` : ""}`;
/** A Settings card, by its heading. */
const card = (page: Page, title: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^${title}\\b`) }) });

test.describe("courses journey", () => {
  test("C3 · the Courses list shows the platform's runs", async ({ page }) => {
    await open(page, "/courses", /^Courses\b/);
    await expect(page.getByRole("row").nth(1)).toBeVisible({ timeout: 30_000 });
  });

  test("CO1 · search narrows the list to the seeded course and nonsense finds nothing", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses", /^Courses\b/);
    const search = page.getByLabel("Search", { exact: true });
    await search.fill(seed!.courseName);
    await expect(page.getByRole("row").filter({ hasText: seed!.courseName }).first()).toBeVisible();
    await search.fill(`zz-nothing-${stamp}`);
    await expect(page.getByText("No course matches")).toBeVisible();
  });

  test("CO2 · the term and grade-level filters narrow the list and All Platforms toggles", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses", /^Courses\b/);
    await page.getByRole("combobox", { name: "Term" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Term", exact: true }).click();
    // Only the runs filed under the seeded term stay (CO11's reruns), or the empty state.
    const rows = page.locator("tbody tr");
    await expect(page.getByText("No course matches").or(rows.first())).toBeVisible();
    for (const row of await rows.all())
      await expect(row.getByRole("cell").nth(1)).toHaveText("E2E Term");
    await page.getByRole("combobox", { name: "Term" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "All Terms" }).click();
    await expect(page.getByRole("row").nth(1)).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Grade Level" })).toBeVisible();
    const all = page.getByRole("switch", { name: "All Platforms" });
    await all.click();
    await expect(all).toBeChecked();
    await expect(page.getByRole("row").nth(1)).toBeVisible({ timeout: 30_000 });
  });

  test("C4 · the course page opens on the roster and Settings names the teachers", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath());
    await expect(page.getByRole("tab", { name: "Roster", selected: true })).toBeVisible();
    await page.getByRole("tab", { name: "Settings" }).click();
    await expect(page.getByRole("tab", { name: "Settings", selected: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Teachers\b/ })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("CO3 · the header links to the learning platform signed in and to the instructor dashboard", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath());
    const lms = page.getByRole("button", { name: "Open in the Learning Platform" });
    const href = (await lms.getAttribute("href"))!;
    expect(href).toContain("app=skills");
    expect(href).toContain("redirect-to=");
    expect(href).toContain("tenant=");
    await expect(page.getByRole("link", { name: "Instructor Dashboard" })).toHaveAttribute(
      "href",
      /\/instructor$/,
    );
  });

  test("CO4 · the roster lists the e2e student, searches, exports a CSV and links to the course email", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    await open(page, coursePath());
    const row = page.getByRole("row").filter({ hasText: STUDENT });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.getByRole("link").first()).toHaveAttribute(
      "href",
      new RegExp(`/students/${STUDENT}$`),
    );
    const search = page.getByLabel("Search", { exact: true });
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No learner matches")).toBeVisible();
    await search.fill("");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    expect((await download).suggestedFilename()).toMatch(/^roster-.*\.csv$/);
    await expect(page.getByRole("button", { name: "Email the Roster" })).toHaveAttribute(
      "href",
      new RegExp(`/messages\\?course=${encodeURIComponent(seed!.courseId)}`),
    );
  });

  test("CO5 · the gradebook grid lists the learner and filters, with no embedded gradebook to fall back on", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    await open(page, coursePath("gradebook"));
    test.skip(
      await page.getByText("Gradebook API not enabled").isVisible(),
      "the gradebook API flag is off on this platform",
    );
    const row = page.getByRole("row").filter({ hasText: STUDENT });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const search = page.getByPlaceholder("Find a learner…");
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No learner matches")).toBeVisible({ timeout: 15_000 });
    await search.fill("");
    // The gradebook MFE took the edX JWT, which the browser no longer holds.
    await expect(page.getByRole("button", { name: "Open in Gradebook" })).toHaveCount(0);
  });

  test("C5 · a score is overridden with a reason, History gains the entry, and the score is set back", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    test.setTimeout(240_000);
    await open(page, coursePath("gradebook"));
    test.skip(
      await page.getByText("Gradebook API not enabled").isVisible(),
      "the gradebook API flag is off on this platform",
    );
    const row = page.getByRole("row").filter({ hasText: STUDENT });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const cell = () => row.getByRole("button", { name: / · / }).first();
    test.skip((await cell().count()) === 0, "the seeded course has no graded subsection");
    const entries = () => page.getByRole("list").last().getByRole("listitem");
    // The history before, so the new entry is counted, not guessed: the list shows score, time and user.
    await cell().click();
    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByText("No overrides yet.").or(entries().first())).toBeVisible({
      timeout: 15_000,
    });
    const before = await entries().count();
    const earned = page.locator("#grade-earned");
    const possible = page.locator("#grade-possible");
    const earnedBefore = await earned.inputValue();
    // An unattempted cell reads 0 of 0 and the editor refuses a possible of 0.
    if (!(Number(await possible.inputValue()) > 0)) await possible.fill("10");
    const next = earnedBefore === "1" ? "2" : "1";
    await earned.fill(next);
    await page.locator("#grade-comment").fill(`e2e override ${stamp}`);
    // The bulk update answers per item whether the override was applied; a refusal is toasted as such.
    const accepted = page.waitForResponse(
      (res) => res.url().includes("/gradebook/") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const items = (await (await accepted).json().catch(() => [])) as {
      success?: boolean;
      reason?: string;
    }[];
    const item = Array.isArray(items) ? items[0] : undefined;
    test.skip(
      item?.success === false,
      `the learning platform did not apply the override: ${item?.reason ?? "no reason given"}`,
    );
    await toast(page, "Grade saved");
    // The learning platform applies the override asynchronously: a fresh page reads the history.
    await expect(async () => {
      await page.reload();
      await ready(page);
      await cell().click();
      await page.getByRole("button", { name: "History" }).click();
      await expect(entries()).not.toHaveCount(before, { timeout: 10_000 });
      await expect(
        entries()
          .filter({ hasText: `${next}/` })
          .first(),
      ).toBeVisible();
    }).toPass({ timeout: 120_000, intervals: [5_000] });
    await earned.fill(earnedBefore || "0");
    await page.locator("#grade-comment").fill(`e2e restore ${stamp}`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Grade saved");
  });

  test("CO6 · Term and Dates fills the dates from a term and a reload discards the unsaved change", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath("settings"));
    const dates = card(page, "Term and Dates");
    for (const id of ["start", "end", "enrollStart", "enrollEnd"]) {
      await expect(dates.locator(`#dates-${id}`)).toBeVisible();
    }
    await expect(dates.locator("#dates-self-paced")).toBeVisible();
    const before = await dates.locator("#dates-start").inputValue();
    await dates.getByRole("combobox", { name: "Use a term’s dates…" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Term", exact: true }).click();
    await expect(dates.locator("#dates-start")).toHaveValue("2099-02-01");
    await page.reload();
    await expect(card(page, "Term and Dates").locator("#dates-start")).toHaveValue(before, {
      timeout: 30_000,
    });
  });

  test("CO7 · the Course card saves credits, the list shows them, and they are set back", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath("settings"));
    const course = card(page, "Course");
    const credits = course.locator("#section-credits");
    const before = await credits.inputValue();
    try {
      await credits.fill("3");
      await course.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await open(page, "/courses", /^Courses\b/);
      const row = page.getByRole("row").filter({ hasText: seed!.courseName }).first();
      await expect(row.getByRole("cell").nth(5)).toContainText("3");
    } finally {
      await open(page, coursePath("settings"));
      await card(page, "Course").locator("#section-credits").fill(before);
      await card(page, "Course").getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
    }
  });

  test("CO8 · a teacher is added from the directory and removed again", async ({ page }) => {
    test.skip(!seed || !ADMIN, "needs the seed and the admin account");
    test.setTimeout(180_000);
    await open(page, coursePath("settings"));
    const teachers = card(page, "Teachers");
    const entry = teachers.getByRole("listitem").filter({ hasText: ADMIN });
    const remove = async () => {
      await entry.first().getByRole("button", { name: "Remove Teacher" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Remove Teacher" }).click();
      await toast(page, "Teacher removed");
    };
    if (await entry.count()) await remove();
    await pickUser(page, teachers.getByRole("button", { name: "Pick a staff member" }), ADMIN);
    await teachers.getByRole("button", { name: "Add Teacher" }).click();
    await toast(page, "Teacher added");
    await expect(entry.first()).toBeVisible({ timeout: 30_000 });
    await remove();
    await expect(entry).toHaveCount(0, { timeout: 30_000 });
  });

  test("CO9 · the Grading Policy card renders the types, the weight total and the cutoffs; Add Type is undone by a reload", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath("settings"));
    const grading = card(page, "Grading Policy");
    await expect(grading.getByText("Assignment Type")).toBeVisible();
    await expect(grading.getByText(/Weights total \d+%/)).toBeVisible();
    await expect(grading.getByText("Letter Cutoffs")).toBeVisible();
    const rows = await grading.getByRole("row").count();
    await grading.getByRole("button", { name: "Add Type" }).click();
    await expect(grading.getByRole("row")).toHaveCount(rows + 1);
    await page.reload();
    await expect(card(page, "Grading Policy").getByRole("row")).toHaveCount(rows, {
      timeout: 30_000,
    });
  });

  test("CO10 · New Course says it cannot create yet, and still derives the run id and the name from the source and the term", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses?new=1", { dialog: "New Course" });
    const dialog = page.getByRole("dialog", { name: "New Course" });
    const create = dialog.getByRole("button", { name: "Create Course" });
    await expect(create).toBeDisabled();
    await pickCourse(page, dialog.locator("#section-source"), seed!.courseName);
    test.info().annotations.push({
      type: "after the source pick",
      description: `term=${await dialog.locator("#section-term").innerText()} run=${await dialog.locator("#section-run").inputValue()} name=${await dialog.locator("#section-name").inputValue()}`,
    });
    await dialog.locator("#section-term").click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Term", exact: true }).click();
    await expect(dialog.locator("#section-run")).toHaveValue("E2E_Term");
    await expect(dialog.locator("#section-name")).toHaveValue(`${seed!.courseName} (E2E Term)`);
    // Studio's rerun has no route through the DM's edX proxy (TODOS.md).
    await expect(
      dialog.getByText("This app can’t create the course yet: for now, rerun it in Studio."),
    ).toBeVisible();
    await expect(create).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.waitForURL((url) => !url.searchParams.has("new"), { timeout: 15_000 });
  });

  // Studio's rerun has no route through the DM's edX proxy yet (TODOS.md): back when it has one.
  test.fixme("CO11 · New Course reruns the seeded course into the seeded term and lands on the new run", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    test.setTimeout(300_000);
    await open(page, "/courses?new=1", { dialog: "New Course" });
    const dialog = page.getByRole("dialog", { name: "New Course" });
    await pickCourse(page, dialog.locator("#section-source"), seed!.courseName);
    await dialog.locator("#section-term").click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Term", exact: true }).click();
    await dialog.locator("#section-run").fill(`e2e_${stamp}`);
    await dialog.locator("#section-name").fill(`E2E ${stamp}`);
    await dialog.getByRole("button", { name: "Create Course" }).click();
    await toast(page, `Course “E2E ${stamp}” created`);
    await page.waitForURL((url) => url.pathname.includes(`e2e_${stamp}`), { timeout: 120_000 });
    await expect(
      page.getByRole("heading", { level: 1, name: new RegExp(`^E2E ${stamp}\\b`) }),
    ).toBeVisible({ timeout: 120_000 });
  });

  test("CO12 · the Course card opens on the stored values after a reload", async ({ page }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, coursePath("settings"));
    const credits = () => card(page, "Course").locator("#section-credits");
    const before = await credits().inputValue();
    try {
      await credits().fill("4.5");
      await card(page, "Course").getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      // The card used to start before the courses answered, so a reload showed it empty.
      await page.reload();
      await ready(page);
      await expect(credits()).toHaveValue("4.5");
    } finally {
      await credits().fill(before);
      await card(page, "Course").getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
    }
  });
});

test.describe("courses journey — touch pass", () => {
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  /** The gradebook's first editable cell of the e2e student, or a skip when the platform has none. */
  async function firstCell(page: Page) {
    await open(page, coursePath("gradebook"));
    test.skip(
      await page.getByText("Gradebook API not enabled").isVisible(),
      "the gradebook API flag is off on this platform",
    );
    const row = page.getByRole("row").filter({ hasText: STUDENT });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const cell = row.getByRole("button", { name: / · / }).first();
    test.skip((await cell.count()) === 0, "the seeded course has no graded subsection");
    return cell;
  }

  /** Counts the gradebook writes and answers them with `items`; nothing reaches the platform. */
  async function stubOverrides(page: Page, items: unknown[], status = 200) {
    const writes: string[] = [];
    await page.route(/\/api\/grades\/v1\/gradebook\/[^/]+\/bulk-update/, (route) => {
      writes.push(route.request().method());
      return route.fulfill({ status, json: items });
    });
    return writes;
  }

  test("CO13 · Remove Teacher asks before it revokes a course role, and Cancel sends nothing", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    const writes: string[] = [];
    await page.route(/\/instructor\/api\/list_course_role_members/, (route) =>
      route.fulfill({
        json: (route.request().postData() ?? "").includes("instructor")
          ? { course_id: seed!.courseId, instructor: [] }
          : {
              course_id: seed!.courseId,
              staff: [
                {
                  username: "e2e-fake-teacher",
                  email: "fake-teacher@example.com",
                  first_name: "Fake",
                  last_name: "Teacher",
                },
              ],
            },
      }),
    );
    await page.route(/\/instructor\/api\/modify_access/, (route) => {
      writes.push(route.request().method());
      return route.fulfill({ json: { success: "yes" } });
    });
    await open(page, coursePath("settings"));
    const entry = card(page, "Teachers").getByRole("listitem").filter({ hasText: "Fake Teacher" });
    await entry.getByRole("button", { name: "Remove Teacher" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm.getByRole("heading", { name: /Fake Teacher/ })).toBeVisible({
      timeout: 5_000,
    });
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test("CO14 · an emptied, negative or over-the-top score says why and sends nothing", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    const writes = await stubOverrides(page, [{ success: true }]);
    await (await firstCell(page)).click();
    const earned = page.locator("#grade-earned");
    const possible = page.locator("#grade-possible");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const why = page.getByText("Earned runs from 0 to Possible, and Possible is above 0.");
    await possible.fill("10");
    for (const [e, p] of [
      ["", "10"],
      ["-1", "10"],
      ["20", "10"],
      ["1000", "10"],
      ["1", "0"],
    ]) {
      await earned.fill(e);
      await possible.fill(p);
      await expect(why).toBeVisible();
      await expect(save).toBeDisabled();
    }
    expect(writes).toEqual([]);
  });

  test("CO15 · an override the learning platform refuses says so instead of Grade saved", async ({
    page,
  }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    await stubOverrides(page, [{ success: false, reason: "E2E refused" }], 202);
    await (await firstCell(page)).click();
    await page.locator("#grade-possible").fill("10");
    await page.locator("#grade-earned").fill("1");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "E2E refused");
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "Grade saved" }),
    ).toHaveCount(0);
  });

  test("CO16 · History shows each entry's own time and its reason", async ({ page }) => {
    test.skip(!seed || !STUDENT, "needs the seed and the student account");
    await page.route(/\/api\/grades\/v1\/subsection\//, (route) =>
      route.fulfill({
        json: {
          subsection_id: "e2e",
          user_id: 1,
          course_id: seed!.courseId,
          history: [
            {
              created: "2026-10-28T04:20:00Z",
              history_date: "2026-11-28T05:41:00Z",
              comment: null,
              override_reason: "E2E reason",
              earned_all_override: 2,
              possible_all_override: 10,
              earned_graded_override: 2,
              possible_graded_override: 10,
              history_user: "e2e",
            },
          ],
        },
      }),
    );
    await (await firstCell(page)).click();
    await page.getByRole("button", { name: "History" }).click();
    const entry = page.getByRole("listitem").filter({ hasText: "2/10" });
    await expect(entry).toContainText("E2E reason", { timeout: 15_000 });
    await expect(entry).toContainText("Nov 28, 2026");
    await expect(entry).not.toContainText("Oct 28, 2026");
  });

  test("CO17 · an unchanged Term and Dates save sends the stored dates back as they are", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    const stored = {
      start_date: "2030-01-02T16:16:01.753000Z",
      end_date: null,
      enrollment_start: "2029-12-01T08:30:00Z",
      enrollment_end: null,
      self_paced: false,
      course_id: seed!.courseId,
    };
    let sent: Record<string, unknown> | null = null;
    await page.route(/\/api\/contentstore\/v1\/course_details\//, (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: stored });
      sent = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ json: sent });
    });
    await open(page, coursePath("settings"));
    const dates = card(page, "Term and Dates");
    await expect(dates.locator("#dates-start")).toHaveValue("2030-01-02", { timeout: 30_000 });
    await dates.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    expect(sent).toMatchObject({
      start_date: stored.start_date,
      enrollment_start: stored.enrollment_start,
    });
  });

  test("CO18 · an invalid grading policy keeps Save disabled and says why", async ({ page }) => {
    test.skip(!seed, "run the setup project first");
    const writes: string[] = [];
    await page.route(/\/api\/contentstore\/v1\/course_grading\//, (route) => {
      if (route.request().method() === "GET") return route.continue();
      writes.push(route.request().method());
      return route.fulfill({ json: {} });
    });
    await open(page, coursePath("settings"));
    const grading = card(page, "Grading Policy");
    const first = grading.getByRole("row").nth(1);
    await expect(first).toBeVisible({ timeout: 30_000 });
    // Count, Drop, Weight: the row's three number boxes.
    await first.getByRole("spinbutton").nth(2).fill("150");
    await expect(grading.getByText("Each weight runs from 0 to 100.")).toBeVisible();
    await expect(grading.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await first.getByRole("spinbutton").nth(2).fill("10");
    await first.getByRole("textbox").fill(" ");
    await expect(grading.getByText("Every assignment type needs a name.")).toBeVisible();
    await expect(grading.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    expect(writes).toEqual([]);
  });

  test("CO19 · New Course refuses a run id with spaces or symbols and a blank name", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/courses?new=1", { dialog: "New Course" });
    const dialog = page.getByRole("dialog", { name: "New Course" });
    const create = dialog.getByRole("button", { name: "Create Course" });
    await pickCourse(page, dialog.locator("#section-source"), seed!.courseName);
    await dialog.locator("#section-term").click();
    await page.getByRole("listbox").getByRole("option", { name: "E2E Term", exact: true }).click();
    await dialog.locator("#section-run").fill("bad run!");
    await expect(
      dialog.getByText("Letters, digits and _ - . ~ only, without spaces."),
    ).toBeVisible();
    await expect(create).toBeDisabled();
    await dialog.locator("#section-run").fill("E2E_ok");
    await dialog.locator("#section-name").fill("   ");
    await expect(create).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
  });
});
