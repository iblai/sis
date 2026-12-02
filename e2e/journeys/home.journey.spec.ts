import { test, expect, type Locator, type Page } from "@playwright/test";
import { SCHOOL_DATA, appHost, holdBack, open, refuse, serverError } from "../helpers";

/**
 * User Story 3 — see the school at a glance: HOME-01 to HOME-07, HOME-09 and HOME-10, as the test
 * admin in Admin mode. Each failing read is simulated (FR-053); so are the series and lists the
 * throwaway platform's analytics can't fill.
 */
const overview = (name: string) => new RegExp(`/api/overview/orgs/[^/]+/${name}(\\?|$)`);
const USERS_COUNT = /\/api\/platform\/orgs\/[^/]+\/users\/count/;
const ENROLLMENTS = /\/api\/audience\/orgs\/[^/]+\/enrollments\/over-time/;

/** The card whose label reads `label` (a stat card is the bordered box around it). */
const card = (page: Page, label: string): Locator =>
  page
    .getByText(label, { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
    .first();
/** The dashboard panel headed `title`. */
const panel = (page: Page, title: string): Locator =>
  page
    .locator("section")
    // The heading's name also carries its help tip's ("Learners About Learners").
    .filter({ has: page.getByRole("heading", { level: 2, name: new RegExp(`^${title}(\\s|$)`) }) })
    .first();

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Every school-data read answers as the platform would with no school data yet. */
async function noSchoolData(page: Page) {
  await page.route(SCHOOL_DATA, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const body = (await res.json()) as { metadata?: Record<string, unknown> | null };
    const metadata = { ...body.metadata };
    delete metadata.sis;
    await route.fulfill({ response: res, json: { ...body, metadata } });
  });
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("see the school at a glance", () => {
  test("HOME-01 · home shows once the school data, courses and members count answer, each analytics place holding its own loading indicator at its final size until its read answers", async ({
    page,
  }) => {
    const releaseLearners = await holdBack(page, overview("learners"));
    const releaseActive = await holdBack(page, overview("active-users"));
    await page.goto(appHost);
    await page.waitForURL(/\/platform\/[^/]+\/?$/, { timeout: 30_000 });
    // The page shows without the slow analytics (D-84).
    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      page.getByText(/^(Welcome back, .+\. )?Here is how your school is doing\.$/),
    ).toBeVisible();
    await expect(card(page, "Members")).toContainText(/\d/);
    const learners = panel(page, "Learners");
    const active = card(page, "Active Learners");
    await expect(learners.getByRole("status", { name: "Loading…" })).toBeVisible();
    await expect(active.getByRole("status", { name: "Loading…" })).toBeVisible();
    const before = {
      learners: (await learners.boundingBox())!.height,
      active: (await active.boundingBox())!.height,
    };
    releaseLearners();
    releaseActive();
    await expect(learners.getByRole("status")).toHaveCount(0, { timeout: 60_000 });
    await expect(active.getByRole("status")).toHaveCount(0, { timeout: 60_000 });
    // Each place had its final size: nothing moves when it fills.
    expect((await learners.boundingBox())!.height).toBeCloseTo(before.learners, 0);
    expect((await active.boundingBox())!.height).toBeCloseTo(before.active, 0);
    // The page's own loading indicator never comes back: open() fails the test if it does.
    await open(page, "", /^Home\b/);
    await page.waitForTimeout(2_000);
  });

  test("HOME-02 · with no school data yet a setup card leads home, whose steps say courses come from Studio", async ({
    page,
  }) => {
    await noSchoolData(page);
    await open(page, "", /^Home\b/);
    const setup = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Set Up Your School" }) });
    await expect(setup).toBeVisible();
    await expect(setup.getByRole("link", { name: "Set Up the School" })).toHaveAttribute(
      "href",
      /\/setup$/,
    );
    for (const step of ["Set Up the School", "Bring In Students", "Create Courses"])
      await expect(setup.getByText(step, { exact: true }).last()).toBeVisible();
    const create = setup.getByRole("listitem").filter({ hasText: "Create Courses" });
    await expect(create).toContainText("Studio");
    await expect(create).not.toContainText(/rerun/i);
    await setup.getByRole("link", { name: "Invite a Student" }).click();
    await page.waitForURL(
      (url) => url.pathname.endsWith("/students") && url.search === "?invite=1",
      {
        timeout: 15_000,
      },
    );
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
  });

  test("HOME-03 · the toolbar holds Overview, the period select on 30 days and Invite Student", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    await expect(page.getByRole("heading", { level: 2, name: "Overview" })).toBeVisible();
    const period = page.getByRole("combobox", { name: "Period" });
    await expect(period).toHaveText(/Last 30 Days/);
    await period.click();
    for (const days of [7, 30, 90])
      await expect(page.getByRole("option", { name: `Last ${days} Days` })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Invite Student" }).click();
    await page.waitForURL((url) => url.search === "?invite=1", { timeout: 15_000 });
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
  });

  test("HOME-04 · four cards show members, courses with their terms, active learners with who joined, and the average grade in the platform's percent, each with its tip", async ({
    page,
  }) => {
    // The platform answers a percent from 0 to 100: 1 is 1%, never 100% (D-103).
    await page.route(overview("average-grade"), (route) => route.fulfill({ json: { data: 1 } }));
    await page.route(overview("active-users"), (route) =>
      route.fulfill({ json: { data: { [day(0)]: 1 }, total: 1 } }),
    );
    await open(page, "", /^Home\b/);
    await expect(card(page, "Members")).toContainText(/\d/);
    await expect(card(page, "Courses")).toContainText(/\d+ terms?/);
    await expect(card(page, "Active Learners")).toContainText(/\d+ joined this period/);
    await expect(card(page, "Average Grade")).toContainText("Across every course run");
    await expect(card(page, "Average Grade")).toContainText("1%");
    await expect(card(page, "Average Grade")).not.toContainText("100%");
    for (const label of ["Members", "Courses", "Active Learners", "Average Grade"])
      await expect(card(page, label).getByRole("button", { name: /^About / })).toBeVisible();
    // 0 is how the platform answers when nothing is graded: "—".
    await page.unroute(overview("average-grade"));
    await page.route(overview("average-grade"), (route) => route.fulfill({ json: { data: 0 } }));
    await page.reload();
    await expect(card(page, "Average Grade")).toContainText("—", { timeout: 60_000 });
    await expect(card(page, "Average Grade")).not.toContainText("0%");
  });

  test("HOME-05 · the charts plot each day with a tooltip, and the top courses and recent learners link on, each with View All", async ({
    page,
  }) => {
    await page.route(overview("active-users"), (route) =>
      route.fulfill({ json: { data: { [day(-1)]: 3, [day(0)]: 2 }, total: 4 } }),
    );
    await page.route(overview("most-active-courses"), (route) =>
      route.fulfill({
        json: {
          data: Array.from({ length: 6 }, (_, i) => ({
            course_id: `course-v1:E2E+C${i}+2099`,
            course_name: `E2E Busy Course ${i}`,
            time_spent: 3600 - i * 60,
          })),
        },
      }),
    );
    await page.route(overview("learners"), (route) =>
      route.fulfill({
        json: {
          data: Array.from({ length: 8 }, (_, i) => ({
            username: `e2e-learner-${i}`,
            full_name: `E2E Learner ${i}`,
            email: `e2e-learner-${i}@example.com`,
          })),
        },
      }),
    );
    await page.route(ENROLLMENTS, (route) => route.fulfill({ json: { data: [] } }));
    await open(page, "", /^Home\b/);
    const active = panel(page, "Active Learners");
    await expect(active).toContainText("Analytics refresh within an hour");
    await active.locator(".recharts-bar-rectangle").first().hover();
    await expect(active.getByText("Active Learners: 3")).toBeVisible();
    // The keyboard reaches each bar, and the tooltip is a status a screen reader reads (D-115).
    const chart = active.getByRole("application", { name: "Active Learners" });
    await chart.focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowRight");
    await expect(active.getByRole("status")).toContainText("Active Learners: 2");
    await page.keyboard.press("ArrowLeft");
    await expect(active.getByRole("status")).toContainText("Active Learners: 3");
    // An empty series says so.
    await expect(panel(page, "Enrollments")).toContainText("Nothing in this period yet.");
    const courses = panel(page, "Most Active Courses");
    await expect(courses.getByRole("listitem")).toHaveCount(6);
    await expect(courses.getByRole("link", { name: "E2E Busy Course 0" })).toHaveAttribute(
      "href",
      /\/courses\/course-v1%3AE2E%2BC0%2B2099$/,
    );
    await expect(courses.getByRole("link", { name: "View All" })).toHaveAttribute(
      "href",
      /\/courses$/,
    );
    const learners = panel(page, "Learners");
    await expect(learners.getByRole("listitem")).toHaveCount(8);
    await expect(learners.getByRole("link", { name: "E2E Learner 0" })).toHaveAttribute(
      "href",
      /\/students\/e2e-learner-0$/,
    );
    await expect(learners.getByRole("link", { name: "View All" })).toHaveAttribute(
      "href",
      /\/students$/,
    );
  });

  test("HOME-06 · another period reloads the period's reads with a spinner and dimmed numbers, leaves the rest, and a reload returns to 30 days", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    const asked: string[] = [];
    page.on("request", (req) => asked.push(req.url()));
    await page.route(overview("active-users"), async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      await route.fallback();
    });
    const period = page.getByRole("combobox", { name: "Period" });
    // The spinner is one more icon beside the select while the period's reads are out.
    const controls = period.locator("xpath=ancestor::div[contains(@class,'gap-2')][1]");
    const icons = await controls.locator("svg").count();
    await period.click();
    await page.getByRole("option", { name: "Last 7 Days" }).click();
    const busy = page
      .locator('[aria-busy="true"]')
      .filter({ has: page.getByText("Members", { exact: true }) });
    await expect(busy).toBeVisible({ timeout: 3_000 });
    await expect(controls.locator("svg")).toHaveCount(icons + 1);
    await expect(busy).toHaveCount(0, { timeout: 60_000 });
    await expect(controls.locator("svg")).toHaveCount(icons);
    const start = day(-6);
    for (const read of [/\/active-users\?/, USERS_COUNT, ENROLLMENTS, /\/most-active-courses\?/])
      expect(asked.some((u) => read.test(u) && u.includes(`start_date=${start}`))).toBe(true);
    for (const kept of [/\/average-grade/, /\/learners\?/, /\/core\/platform\/users\//])
      expect(asked.filter((u) => kept.test(u))).toEqual([]);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Period" })).toHaveText(/Last 30 Days/, {
      timeout: 60_000,
    });
  });

  test("HOME-07 · a failed read fails on its own card or panel, in the platform's words, a refusal or a lost connection, and the registrations and school data say so", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await serverError(page, overview("most-active-courses"), "E2E outage on most active");
    await refuse(page, overview("learners"));
    await page.route(ENROLLMENTS, (route) => route.abort("internetdisconnected"));
    await refuse(page, USERS_COUNT);
    await page.route(overview("average-grade"), (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await open(page, "", /^Home\b/);
    await expect(panel(page, "Most Active Courses")).toContainText("E2E outage on most active");
    await expect(panel(page, "Learners")).toContainText("You don’t have permission to do that");
    await expect(panel(page, "Enrollments")).toContainText("No connection to the server.");
    for (const p of ["Most Active Courses", "Learners", "Enrollments"])
      await expect(panel(page, p).getByRole("button", { name: "Try Again" })).toBeVisible();
    const grade = card(page, "Average Grade");
    await expect(grade).toContainText("—");
    await expect(grade).toContainText("Couldn’t load this");
    // The other cards keep their numbers; the registrations say they failed (D-09).
    await expect(card(page, "Members")).toContainText(/\d/);
    await expect(card(page, "Active Learners")).toContainText("Couldn’t load who joined");
    await expect(card(page, "Active Learners")).not.toContainText("0 joined this period");
    // The school data can't be read: the rest of the dashboard stays (D-10).
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await serverError(page, SCHOOL_DATA, "E2E school data outage");
    await page.goto(page.url());
    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText("Couldn’t load the school data")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("E2E school data outage")).toBeVisible();
    await expect(page.getByRole("button", { name: "Try Again" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Set Up Your School" })).toHaveCount(0);
    await expect(card(page, "Members")).toContainText(/\d/);
    await expect(card(page, "Courses")).toContainText("—");
  });

  test('HOME-09 · an empty Learners panel reads "No learners yet.", naming no period', async ({
    page,
  }) => {
    await page.route(overview("learners"), (route) => route.fulfill({ json: { data: [] } }));
    await open(page, "", /^Home\b/);
    const learners = panel(page, "Learners");
    await expect(learners).toContainText("No learners yet.");
    await expect(learners).not.toContainText(/period/i);
  });

  test(
    "HOME-10 · on a phone the cards and panels stack, the toolbar wraps, Learners hides emails, and nothing scrolls sideways",
    { tag: "@phone" },
    async ({ page }) => {
      await page.route(overview("learners"), (route) =>
        route.fulfill({
          json: {
            data: [
              { username: "e2e-phone", full_name: "E2E Phone", email: "e2e-phone@example.com" },
            ],
          },
        }),
      );
      await open(page, "", /^Home\b/);
      const xs = await Promise.all(
        ["Members", "Courses", "Active Learners", "Average Grade"].map(
          async (label) => (await card(page, label).boundingBox())!.x,
        ),
      );
      expect(new Set(xs.map(Math.round)).size).toBe(1);
      await expect(panel(page, "Learners").getByText("e2e-phone@example.com")).toBeHidden();
      await expect(page.getByRole("combobox", { name: "Period" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
    },
  );
});
