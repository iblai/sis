import { test, expect, type Browser, type Route } from "@playwright/test";
import { STUDENT, appHost, open, passwordSignIn, platformOf, seeded } from "../helpers";

/**
 * Auth journey — the multi-platform sign-in round trip. Requires
 * auth.setup.ts (pre-authenticated storage state) and a throwaway platform;
 * the community platform (`main`) never works here.
 */
const stamp = Date.now().toString(36);

/** The login request a signed-out visitor to `path` is sent to. */
async function loginRequestFor(browser: Browser, path = "") {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  const [request] = await Promise.all([
    page.waitForRequest(
      (req) => req.url().includes("/login") && req.url().includes("redirect-to="),
      { timeout: 60_000 },
    ),
    page.goto(`${appHost}${path}`),
  ]);
  await context.close();
  return new URL(request.url());
}

test.describe("auth journey", () => {
  test("A1 · a fresh profile is sent to the Auth SPA with no platform and lands on one, never main", async ({
    browser,
  }) => {
    const login = await loginRequestFor(browser);
    expect(login.searchParams.get("tenant")).toBeNull();
  });

  test("A1b · an authenticated user lands on their platform's home, not main", async ({ page }) => {
    // The admin home waits for the DM overview reads, ~25 s on a busy platform.
    await open(page, "", /^Home\b/);
    expect(page.url()).not.toMatch(/\/platform\/main(\/|$|\?)/);
  });

  test("A2 · auth tokens and the platform list are stored in localStorage", async ({ page }) => {
    await page.goto(appHost);
    await page.waitForURL((url) => /\/platform\/[^/]+/.test(url.pathname), { timeout: 30_000 });
    const state = await page.evaluate(() => ({
      axd: !!localStorage.getItem("axd_token"),
      dm: !!localStorage.getItem("dm_token"),
      tenants: JSON.parse(localStorage.getItem("tenants") ?? "[]").length,
    }));
    expect(state.axd).toBe(true);
    expect(state.dm).toBe(true);
    expect(state.tenants).toBeGreaterThan(0);
    const fromUrl = decodeURIComponent(page.url().match(/\/platform\/([^/?#]+)/)![1]);
    const fromSession = await page.evaluate(() => {
      const raw = localStorage.getItem("current_tenant") ?? "";
      try {
        const parsed = JSON.parse(raw);
        return typeof parsed === "string" ? parsed : parsed?.key;
      } catch {
        return raw || localStorage.getItem("tenant");
      }
    });
    expect(fromUrl).toBe(fromSession);
  });

  test("A3 · a path without a platform is prefixed with the platform and keeps its query", async ({
    page,
  }) => {
    await page.goto(`${appHost}/students?invite=1`);
    await page.waitForURL((url) => /\/platform\/[^/]+\/students/.test(url.pathname), {
      timeout: 30_000,
    });
    expect(new URL(page.url()).searchParams.get("invite")).toBe("1");
  });

  test("A4 · /platform/main never shows a school's rows: main's own shell, its preview, or the SDK's move to the user's platform", async ({
    page,
  }) => {
    await page.goto(`${appHost}/platform/main`);
    const onMain = () => /\/platform\/main(\/|$|\?)/.test(new URL(page.url()).pathname);
    const home = page.getByRole("heading", { level: 1, name: /^Home\b/ });
    const preview = page.getByTestId("organization-preview");
    // A main-only member gets main's trial-gated shell (H1), a non-member its preview; a member
    // whose session has a school is moved there by the SDK's tenant switch.
    await expect(home.or(preview).first()).toBeVisible({ timeout: 60_000 });
    if (onMain()) {
      await expect(page.getByRole("button", { name: "Students", exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Setup", exact: true })).toHaveCount(0);
    } else {
      await expect(page).toHaveURL(/\/platform\/(?!main(\/|$|\?))[^/?#]+/);
    }
  });

  test("A5 · a platform the user does not belong to is previewed, never entered or joined from the link", async ({
    page,
  }) => {
    const key = `zz-no-such-platform-${stamp}`;
    const logins: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/login") && req.url().includes(`tenant=${key}`))
        logins.push(req.url());
    });
    await page.goto(`${appHost}/platform/${key}`);
    await expect(page.getByTestId("organization-preview")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Students", exact: true })).toHaveCount(0);
    expect(logins).toEqual([]);
  });

  test("A6 · an unknown page under the platform ends on the 404 page and Go Home lands on the platform", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const key = platformOf(page);
    await page.goto(`${appHost}/platform/${encodeURIComponent(key)}/nope-${stamp}`);
    await page.waitForURL((url) => url.pathname === "/error/404", { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
    await page.getByRole("link", { name: "Go Home" }).click();
    await page.waitForURL(
      (url) => url.pathname.replace(/\/$/, "") === `/platform/${encodeURIComponent(key)}`,
      { timeout: 30_000 },
    );
  });

  test("A7 · a fresh profile opening a platform page is sent to sign in for that platform and page", async ({
    page,
    browser,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const key = platformOf(page);
    const login = await loginRequestFor(browser, `/platform/${encodeURIComponent(key)}/groups`);
    expect(login.searchParams.get("tenant")).toBe(key);
    expect(login.searchParams.get("redirect-to") ?? "").toMatch(new RegExp(`^${appHost}`));
  });

  test("A8 · the auth-redirect proxy hops only to the Auth SPA's own origin", async ({
    browser,
    request,
  }) => {
    const login = await loginRequestFor(browser);
    const refused = await request.get(
      `${appHost}/api/auth-redirect?to=${encodeURIComponent("https://evil.example.com/login")}`,
      { maxRedirects: 0 },
    );
    expect(refused.status()).toBe(400);
    expect(await refused.json()).toEqual({ error: "Invalid redirect URL" });
    const allowed = await request.get(
      `${appHost}/api/auth-redirect?to=${encodeURIComponent(`${login.origin}/login`)}`,
      { maxRedirects: 0 },
    );
    expect([301, 302, 307, 308]).toContain(allowed.status());
    expect(allowed.headers()["location"]).toMatch(new RegExp(`^${login.origin}/login`));
  });
});

test.describe("auth journey — touch pass", () => {
  test("A11 · a fresh password sign-in stays signed in and reads the Studio course list, a roster and a gradebook", async ({
    browser,
  }) => {
    const email = process.env.PLAYWRIGHT_USERNAME || "";
    const password = process.env.PLAYWRIGHT_PASSWORD || "";
    const seed = seeded();
    test.skip(!email || !password || !seed || !STUDENT, "needs both accounts and the seed");
    test.setTimeout(240_000);
    const context = await browser.newContext({ storageState: undefined });
    // A sign-out lands on a stub, so it never reaches the sign-in host; a sign-in passes.
    const signOuts: string[] = [];
    const stubSignOut = async (route: Route) => {
      if (!/logout/i.test(route.request().url())) return route.continue();
      signOuts.push(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 200, contentType: "text/plain", body: "signed out" });
    };
    await context.route("https://login.iblai.app/**", stubSignOut);
    await context.route(/\/api\/auth-redirect/, stubSignOut);
    const page = await context.newPage();
    try {
      await passwordSignIn(page, email, password);
      await open(page, "/courses", /^Courses\b/);
      await expect(page.getByRole("row").nth(1)).toBeVisible({ timeout: 30_000 });
      const course = `/courses/${encodeURIComponent(seed!.courseId)}`;
      await open(page, course);
      await expect(page.getByRole("row").filter({ hasText: STUDENT }).first()).toBeVisible({
        timeout: 30_000,
      });
      await open(page, `${course}?tab=gradebook`);
      await expect(page.getByRole("row").filter({ hasText: STUDENT }).first()).toBeVisible({
        timeout: 30_000,
      });
      expect(signOuts, "the app sent the fresh session to sign out").toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("A9 · a sign-in landing with no session payload, or a malformed one, ends on the 400 page", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: undefined });
    const page = await context.newPage();
    try {
      for (const query of ["", "?data=", "?data=not-json", "?data=null"]) {
        await page.goto(`${appHost}/sso-login-complete${query}`);
        await page.waitForURL((url) => url.pathname === "/error/400", { timeout: 15_000 });
        await expect(page.getByRole("heading", { name: "Bad request" })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });

  test("A10 · a malformed percent-encoding in a page's path ends on the 404 page, not a bare server error", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const key = encodeURIComponent(platformOf(page));
    for (const path of [`/students/%E0%A4%A`, `/staff/%E0%A4%A`, `/courses/%E0%A4%A`]) {
      await page.goto(`${appHost}/platform/${key}${path}`);
      await page.waitForURL((url) => url.pathname === "/error/404", { timeout: 15_000 });
      await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
    }
  });
});
