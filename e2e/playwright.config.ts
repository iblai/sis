import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import path from "path";

dotenv.config({
  path: path.resolve(__dirname, ".env.development"),
});

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";

/**
 * Playwright configuration (contracts/journey-tests.md). The setup project signs in and seeds the
 * school once; `chromium` runs every journey not tagged @phone on Desktop Chrome, `mobile` the
 * @phone ones on a Pixel 7. Run against the build that would ship on a developer's machine, never
 * in CI (FR-057). Traces, screenshots and saved sign-ins stay in the gitignored test-results/ and
 * playwright/ (FR-059).
 *
 *   pnpm test:e2e              # chromium and mobile
 *   pnpm test:e2e:ui           # interactive UI
 *   pnpm test:e2e:headed       # headed browser
 *
 * Edit e2e/.env.development to configure APP_HOST and credentials.
 */
export default defineConfig({
  testDir: ".",
  // The admin home waits ~25 s for the DM overview reads on a busy platform.
  timeout: 90_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // One worker always: the journeys share one platform and seed it in auth.setup.ts.
  workers: 1,
  reporter: [["list"], ["./run-report.ts"]],
  use: {
    baseURL: APP_HOST,
    // A stuck click names itself instead of eating the test's budget.
    actionTimeout: 30_000,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    // Signs in once and seeds the school; the journeys reuse its storage state.
    { name: "setup-chromium", testMatch: /auth\.setup\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.auth/user-setup-chromium.json",
      },
      dependencies: ["setup-chromium"],
      testMatch: ["journeys/**/*.spec.ts"],
      grepInvert: /@phone/,
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        storageState: "playwright/.auth/user-setup-chromium.json",
      },
      dependencies: ["setup-chromium"],
      testMatch: ["journeys/**/*.spec.ts"],
      grep: /@phone/,
    },
  ],
});
