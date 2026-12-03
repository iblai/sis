import { test, expect } from "@playwright/test";
import { STUDENT, appHost, open } from "../helpers";

/**
 * User Story 8 — use the SIS on a phone and with assistive technology, as the test admin. The
 * story's other journeys join this file with their tasks.
 */
test.describe("use the SIS on a phone and with assistive technology", () => {
  test("A11Y-05 · each page's browser tab reads '{page} · ibl.ai/sis' from its heading, a record's name, a not-found heading and an error page included", async ({
    page,
  }) => {
    for (const [path, heading] of [
      ["", "Home"],
      ["/students", "Students"],
      ["/staff", "Staff"],
      ["/courses", "Courses"],
      ["/groups", "Groups"],
      ["/grades", "Grades"],
      ["/credentials", "Credentials"],
      ["/reports", "Reports"],
      ["/messages", "Messages"],
      ["/setup", "Setup"],
      ["/notifications", "Notifications"],
    ] as const) {
      // The inbox's two panes start off the content line until the paired SDK release (T129).
      const sdkGap =
        path === "/notifications" ? "T129: the inbox starts off the content line" : undefined;
      await open(page, path, new RegExp(`^${heading}\\b`), { sdkGap });
      await expect(page).toHaveTitle(`${heading} · ibl.ai/sis`);
    }
    if (STUDENT) {
      await open(page, `/students/${encodeURIComponent(STUDENT)}`);
      const name = (await page.getByRole("heading", { level: 1 }).first().textContent())!.trim();
      await expect(page).toHaveTitle(`${name} · ibl.ai/sis`);
    }
    await open(page, `/students/zz-nobody-${Date.now().toString(36)}`, /Student Not Found/);
    await expect(page).toHaveTitle("Student Not Found · ibl.ai/sis");
    await page.goto(`${appHost}/error/404`);
    await expect(page).toHaveTitle("Error 404 · ibl.ai/sis", { timeout: 30_000 });
  });

  test("A11Y-06 · the SIS's own avatars cut initials in whole characters, an emoji or a combined letter included", async ({
    page,
  }) => {
    // Names the throwaway platform doesn't hold, simulated in the directory (FR-053).
    const people = [
      { name: "🎓 Club", username: "e2e-emoji", initials: "🎓C" },
      { name: "Ñandú Rivera", username: "e2e-accent", initials: "ÑR" },
    ];
    await page.route(/\/api\/core\/platform\/users\//, (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== "GET" || url.searchParams.get("query"))
        return route.fallback();
      return route.fulfill({
        json: {
          count: people.length,
          next_page: null,
          previous_page: null,
          results: people.map((p, i) => ({
            user_id: 990_000 + i,
            username: p.username,
            email: `${p.username}@example.com`,
            name: p.name,
            is_admin: false,
            is_staff: false,
            added_on: null,
          })),
        },
      });
    });
    await open(page, "/students", /^Students\b/);
    for (const p of people) {
      const row = page.getByRole("row").filter({ hasText: p.name });
      await expect(row).toContainText(p.initials);
      expect(await row.textContent()).not.toContain("�");
    }
  });
});
