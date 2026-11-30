import { test, expect, type Route } from "@playwright/test";
import { open } from "../helpers";

/**
 * Errors journey — what a refused or throttled platform read looks like: the
 * load error with the platform's own words, never an empty state (E1); a 429
 * retried by lib/sis/base-query.ts until the page paints (E2). The answers
 * are served by page.route on the home's most-active-courses read — one the
 * SDK's own bootstrap never makes; nothing is written.
 */
const MOST_ACTIVE = /\/api\/overview\/orgs\/[^/]+\/most-active-courses(\?|$)/;

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("errors journey", () => {
  test("E1 · a platform read answered 500 shows the load error with its reason, never an empty state", async ({
    page,
  }) => {
    await page.route(MOST_ACTIVE, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.continue(),
    );
    await open(page, "", /^Home\b/);
    await expect(page.getByText("Couldn’t load this").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("E2E outage").first()).toBeVisible();
  });

  test("E2 · a throttled platform read is retried until the page paints", async ({ page }) => {
    let reads = 0;
    await page.route(MOST_ACTIVE, (route) => {
      if (route.request().method() !== "GET" || reads++ > 0) return route.continue();
      return route.fulfill({
        status: 429,
        headers: { "Retry-After": "1" },
        json: { detail: "Request was throttled. Expected available in 1 seconds." },
      });
    });
    await open(page, "", /^Home\b/);
    expect(reads).toBeGreaterThanOrEqual(2);
    await expect(page.getByText("Couldn’t load this")).toHaveCount(0);
  });
});

test.describe("errors journey — touch pass", () => {
  test("E3 · a failed courses or members read says so on the home's stat card instead of a count", async ({
    page,
  }) => {
    const fail = (route: Route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.continue();
    await page.route(/\/api\/contentstore\/v1\/home\/courses(\?|$)/, fail);
    await page.route(/\/api\/core\/platform\/users\/(\?|$)/, fail);
    await open(page, "", /^Home\b/);
    for (const label of ["Members", "Courses"]) {
      const card = page
        .locator("div.rounded-xl")
        .filter({ has: page.getByText(label, { exact: true }) })
        .first();
      await expect(card.getByText("Couldn’t load this")).toBeVisible({ timeout: 30_000 });
      await expect(card.getByText("—", { exact: true })).toBeVisible();
    }
  });

  test("E4 · an unknown student, staff member, group or course is a not-found state with none of the page's tools", async ({
    page,
  }) => {
    const stamp = Date.now().toString(36);
    const cases = [
      [`/students/no-such-user-${stamp}`, "Student Not Found", "Students", "Deactivate"],
      [`/staff/no-such-user-${stamp}`, "Staff Member Not Found", "Staff", "Make Admin"],
      ["/groups/abc", "Group Not Found", "Groups", "Add All"],
      ["/groups/999999999", "Group Not Found", "Groups", "Add All"],
      [`/courses/not-a-course-${stamp}`, "Course Not Found", "Courses", "Roster"],
    ] as const;
    for (const [path, title, list, tool] of cases) {
      await open(page, path);
      await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("link", { name: `Back to ${list}` })).toBeVisible();
      await expect(page.getByRole("button", { name: tool, exact: true })).toHaveCount(0);
      await expect(page.getByRole("tab", { name: tool, exact: true })).toHaveCount(0);
      await expect(page.getByText(/UserPlatformLinkView|No UserGroup matches/)).toHaveCount(0);
    }
  });
});
