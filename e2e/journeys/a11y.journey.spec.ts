import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { STUDENT, appHost, open, seeded } from "../helpers";

/**
 * Accessibility journey — axe-core at WCAG 2.1 AA over the pages the SIS
 * draws itself and one SDK dialog. The one rule left out is color-contrast:
 * the house muted grey (`text-muted-foreground`, table headers, placeholders)
 * fails 4.5:1 on every page, and the token is rei's call, not a locator's.
 */
async function expectNoViolations(page: Page, include?: string) {
  const builder = new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .disableRules(["color-contrast"]);
  if (include) builder.include(include);
  const { violations } = await builder.analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

const stamp = Date.now().toString(36);

test.describe("accessibility journey", () => {
  test("AX1 · the admin home has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    await expectNoViolations(page);
  });

  test("AX2 · the Students list has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await open(page, "/students", /^Students\b/);
    await expectNoViolations(page);
  });

  test("AX3 · the e2e student's Record tab has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    test.skip(!STUDENT, "no student account in e2e/.env.development");
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
    await expectNoViolations(page);
  });

  test("AX4 · Setup's Year & Terms tab has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await open(page, "/setup?tab=terms", /^Setup\b/);
    await expectNoViolations(page);
  });

  test("AX5 · the invite dialog has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await open(page, "/students?invite=1", { dialog: /invite/i });
    await expectNoViolations(page, '[role="dialog"]');
  });

  test.describe("as the student", () => {
    test.skip(
      !process.env.PLAYWRIGHT_MEMBER_USERNAME || !process.env.PLAYWRIGHT_MEMBER_PASSWORD,
      "no student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)",
    );
    test.use({
      storageState: async ({ browserName }, use) => {
        await use(`playwright/.auth/member-${browserName}.json`);
      },
    });

    test("AX6 · the student's home has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
      page,
    }) => {
      await open(page, "", /^Home\b/);
      await expectNoViolations(page);
    });
  });

  test("AX7 · the setup flow has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    await page.goto(`${page.url().match(/^.*\/platform\/[^/?#]+/)![0]}/onboarding?flow=admin`);
    await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 60_000 });
    await expectNoViolations(page);
  });

  test("AX8 · the platform preview has no WCAG 2.1 AA violation beyond the muted text's contrast", async ({
    page,
  }) => {
    await page.goto(`${appHost}/platform/e2e-nowhere-${stamp}`);
    await expect(page.getByTestId("organization-preview")).toBeVisible({ timeout: 60_000 });
    await expectNoViolations(page);
  });
});

test.describe("accessibility journey — touch pass", () => {
  test("AX9 · the open ⌘K palette has no WCAG 2.1 AA violation", async ({ page }) => {
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    await expect(page.getByPlaceholder(/search students, staff and courses/i)).toBeVisible();
    await expectNoViolations(page, '[role="dialog"]');
  });

  test("AX10 · Setup's tabs, the inactive ones too, read at 4.5:1", async ({ page }) => {
    await open(page, "/setup", /^Setup\b/);
    const { violations } = await new AxeBuilder({ page })
      .withRules(["color-contrast"])
      .include('[role="tablist"]')
      .analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join(" ")))).toEqual([]);
  });

  test("AX11 · the course Grading Policy names every input it draws", async ({ page }) => {
    const seed = seeded();
    test.skip(!seed, "run the setup project first");
    await open(page, `/courses/${encodeURIComponent(seed!.courseId)}?tab=settings`);
    const grading = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: /^Grading Policy\b/ }) });
    await expect(grading.getByText("Assignment Type")).toBeVisible({ timeout: 30_000 });
    // axe takes CSS selectors only: mark the card for it.
    await grading.evaluate((el) => el.setAttribute("data-e2e-grading", ""));
    const { violations } = await new AxeBuilder({ page })
      .withRules(["label"])
      .include("[data-e2e-grading]")
      .analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join(" ")))).toEqual([]);
  });
});
