import fs from "fs";
import path from "path";
import { test, expect, type Browser, type Page, type Route } from "@playwright/test";
import {
  COMMUNITY,
  PLATFORM_CALL,
  STUDENT,
  appHost,
  expireSession,
  goOffline,
  holdBack,
  memberships,
  open,
  openProfileMenu,
  passwordSignIn,
  platformOf,
  refuse,
  seeded,
  serverError,
  skipUnless,
  throttle,
  toast,
} from "../helpers";

/**
 * User Story 1 — sign in and land in the right school: AUTH-01 to AUTH-23 and ERR-01 to ERR-06.
 * Signed-out cases run in a fresh context; states the throwaway platform can't produce are
 * simulated (research R4); AUTH-22 and AUTH-23 run up to the email (e2e/hand-checks.md).
 */
const stamp = Date.now().toString(36);
const ADMIN_EMAIL = process.env.PLAYWRIGHT_USERNAME || "";
const ADMIN_PASSWORD = process.env.PLAYWRIGHT_PASSWORD || "";
const AUTH_HOST = process.env.AUTH_HOST || "https://login.iblai.app";
const AUTH_DIR = path.resolve(__dirname, "../../playwright/.auth");
const NO_ADMIN =
  "the admin account in e2e/.env.development (PLAYWRIGHT_USERNAME, PLAYWRIGHT_PASSWORD)";

/** The admin's platform, as the setup project saved the session. */
function adminPlatform(): string {
  const state = JSON.parse(
    fs.readFileSync(path.join(AUTH_DIR, "user-setup-chromium.json"), "utf8"),
  );
  const items: { name: string; value: string }[] =
    state.origins.find((o: { origin: string }) => o.origin === new URL(appHost).origin)
      ?.localStorage ?? [];
  const item = (name: string) => items.find((i) => i.name === name)?.value;
  return item("tenant") ?? JSON.parse(item("current_tenant") ?? "{}").key ?? "";
}

/** A page in a signed-out browser, closed afterwards (a context otherwise inherits the project's sign-in). */
async function signedOut(browser: Browser, use: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

/** The sign-in app's login request. */
const isLogin = (url: string) => /\/login\?/.test(url) && url.includes("redirect-to=");

/** Counts each time the page leaves the app for another origin. */
function tripsAway(page: Page) {
  let away = 0;
  let onApp = true;
  page.on("framenavigated", (frame) => {
    if (frame !== page.mainFrame()) return;
    const app = frame.url().startsWith(appHost);
    if (onApp && !app) away++;
    onApp = app;
  });
  return () => away;
}

/** The sidebar's Students entry, a button or a link. */
const studentsEntry = (page: Page) =>
  page
    .getByRole("link", { name: "Students", exact: true })
    .or(page.getByRole("button", { name: "Students", exact: true }))
    .first();

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("sign in and land in the right school", () => {
  test("AUTH-01 · a signed-out visitor sees the loading indicator alone, signs in asked for no platform, and lands on their own home", async ({
    browser,
  }) => {
    skipUnless(ADMIN_EMAIL && ADMIN_PASSWORD, NO_ADMIN);
    await signedOut(browser, async (page) => {
      // What the sign-in landing paints: its status, named "Completing sign-in…", and that name as text.
      await page.addInitScript(() => {
        const note = () => {
          if (location.pathname !== "/sso-login-complete") return;
          const seen = JSON.parse(sessionStorage.getItem("e2e-landing") ?? "{}");
          if (document.querySelector('output[aria-label="Completing sign-in…"]'))
            seen.status = true;
          const caption = [...document.querySelectorAll("body *")].some(
            (el) =>
              el.childElementCount === 0 &&
              el.textContent?.trim() === "Completing sign-in…" &&
              el.getClientRects().length > 0,
          );
          if (caption) seen.caption = true;
          sessionStorage.setItem("e2e-landing", JSON.stringify(seen));
        };
        new MutationObserver(note).observe(document, { subtree: true, childList: true });
      });
      const login = page.waitForRequest((r) => isLogin(r.url()), { timeout: 60_000 });
      await passwordSignIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
      expect(new URL((await login).url()).searchParams.get("tenant")).toBeNull();
      await page.waitForURL((u) => /^\/platform\/[^/]+\/?$/.test(u.pathname), { timeout: 60_000 });
      expect(platformOf(page)).not.toBe("main");
      const landing = await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem("e2e-landing") ?? "{}"),
      );
      expect(landing).toEqual({ status: true });
    });
  });

  test("AUTH-02 · a signed-out visitor following a link to a platform page lands on that page after sign-in", async ({
    browser,
  }) => {
    skipUnless(ADMIN_EMAIL && ADMIN_PASSWORD, NO_ADMIN);
    const key = encodeURIComponent(adminPlatform());
    await signedOut(browser, async (page) => {
      await passwordSignIn(page, ADMIN_EMAIL, ADMIN_PASSWORD, `${appHost}/platform/${key}/groups`);
      await page.waitForURL((u) => u.pathname === `/platform/${key}/groups`, { timeout: 60_000 });
    });
  });

  test("AUTH-03 · a signed-in person opening / lands on the platform they last used, with no extra history entry", async ({
    page,
  }) => {
    const key = encodeURIComponent(adminPlatform());
    await page.goto(`${appHost}/error/404`);
    const before = await page.evaluate(() => history.length);
    await page.goto(appHost);
    await page.waitForURL((u) => u.pathname.replace(/\/$/, "") === `/platform/${key}`, {
      timeout: 60_000,
    });
    // The visit to / is one entry; the move to the platform replaces it.
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
  });

  test("AUTH-04 · a link without a platform opens on the person's platform with its query and fragment, after sign-in too", async ({
    page,
    browser,
  }) => {
    skipUnless(ADMIN_EMAIL && ADMIN_PASSWORD, NO_ADMIN);
    const key = encodeURIComponent(adminPlatform());
    const landed = (p: Page) =>
      p.waitForURL(
        (u) =>
          u.pathname === `/platform/${key}/students` &&
          u.searchParams.get("invite") === "1" &&
          u.hash === "#row",
        { timeout: 60_000 },
      );
    await page.goto(`${appHost}/students?invite=1#row`);
    await landed(page);
    await signedOut(browser, async (fresh) => {
      await passwordSignIn(fresh, ADMIN_EMAIL, ADMIN_PASSWORD, `${appHost}/students?invite=1#row`);
      await landed(fresh);
    });
  });

  test("AUTH-05 · an address no page matches, or a broken encoding, shows the 404 page", async ({
    page,
  }) => {
    const key = encodeURIComponent(adminPlatform());
    for (const address of [
      `/platform/${key}/nope-${stamp}`,
      `/platform/${key}/students/%E0%A4%A`,
    ]) {
      await page.goto(`${appHost}${address}`);
      await page.waitForURL((u) => u.pathname === "/error/404", { timeout: 30_000 });
      await expect(page.getByText("Error 404", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
      await expect(page.getByText("We could not find what you were looking for.")).toBeVisible();
    }
    await open(page, "/error/404", "Not found");
  });

  test("AUTH-06 · the sign-in landing with no session, or a malformed one, shows the 400 page and stores nothing", async ({
    browser,
  }) => {
    await signedOut(browser, async (page) => {
      for (const query of ["", "?data=", "?data=not-json", "?data=null", "?data=%5B%5D"]) {
        await page.goto(`${appHost}/sso-login-complete${query}`);
        await page.waitForURL((u) => u.pathname === "/error/400", { timeout: 15_000 });
        await expect(page.getByText("Error 400", { exact: true })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Bad request" })).toBeVisible();
        await expect(page.getByText("Something in that link was not right.")).toBeVisible();
      }
      const stored = await page.evaluate(() =>
        ["axd_token", "dm_token", "tenants", "current_tenant"].filter((k) =>
          localStorage.getItem(k),
        ),
      );
      expect(stored).toEqual([]);
    });
  });

  test("AUTH-07 · the session holds across reloads and new tabs, and the platform in the address is the session's", async ({
    page,
    context,
  }) => {
    await open(page, "", /^Home\b/);
    const key = platformOf(page);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
    const tab = await context.newPage();
    await tab.goto(appHost);
    await tab.waitForURL((u) => u.pathname.startsWith(`/platform/${encodeURIComponent(key)}`), {
      timeout: 30_000,
    });
    const session = await tab.evaluate(() => {
      const raw = localStorage.getItem("current_tenant") ?? "";
      try {
        const parsed = JSON.parse(raw);
        return typeof parsed === "string" ? parsed : parsed?.key;
      } catch {
        return raw || localStorage.getItem("tenant");
      }
    });
    expect(session).toBe(key);
    await tab.close();
  });

  test("AUTH-08 · a fresh password sign-in stays signed in, and the course list, a roster and a gradebook load", async ({
    browser,
  }) => {
    const seed = seeded();
    skipUnless(ADMIN_EMAIL && ADMIN_PASSWORD && seed && STUDENT, "both accounts and the seed");
    test.setTimeout(240_000);
    await signedOut(browser, async (page) => {
      // A sign-out is answered locally and recorded: a fresh session must never be sent to one.
      const signOuts: string[] = [];
      const stubSignOut = async (route: Route) => {
        if (!/logout/i.test(route.request().url())) return route.continue();
        signOuts.push(new URL(route.request().url()).pathname);
        return route.fulfill({ status: 200, contentType: "text/plain", body: "signed out" });
      };
      await page.route(`${AUTH_HOST}/**`, stubSignOut);
      await passwordSignIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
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
    });
  });

  test("AUTH-09 · the hop to the sign-in app opens only its sign-in, sign-out and join pages and refuses anything else with a readable page", async ({
    page,
    request,
  }) => {
    for (const to of [
      `${AUTH_HOST}/login?app=mentor&redirect-to=${appHost}`,
      `${AUTH_HOST}/logout?redirect-to=${appHost}`,
      `${AUTH_HOST}/join?tenant=acme`,
    ]) {
      const res = await request.get(`${appHost}/api/auth-redirect?to=${encodeURIComponent(to)}`, {
        maxRedirects: 0,
      });
      expect(res.status()).toBe(307);
      expect(new URL(res.headers().location).href).toBe(new URL(to).href);
    }
    for (const to of [
      "https://evil.example.com/login",
      `${AUTH_HOST}/login/complete?tenant=acme`,
      `${AUTH_HOST}/connect`,
    ]) {
      await page.goto(`${appHost}/api/auth-redirect?to=${encodeURIComponent(to)}`);
      await page.waitForURL((u) => u.pathname === "/error/400", { timeout: 15_000 });
      await expect(page.getByRole("heading", { name: "Bad request" })).toBeVisible();
    }
  });

  test("AUTH-10 · a platform the person doesn't hold shows its preview and joins them to nothing", async ({
    page,
  }) => {
    const key = `zz-no-such-platform-${stamp}`;
    const joins: string[] = [];
    page.on("request", (r) => {
      const url = r.url();
      if (
        (isLogin(url) && url.includes(`tenant=${key}`)) ||
        /\/join\?/.test(url) ||
        (r.method() !== "GET" && /\/api\/core\/users\/platforms\//.test(url))
      )
        joins.push(`${r.method()} ${url}`);
    });
    await page.goto(`${appHost}/platform/${key}`);
    await expect(page.getByTestId("organization-preview")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#main-content")).toHaveCount(0);
    expect(joins).toEqual([]);
  });

  test("AUTH-11 · someone holding the community platform and one other, signed into the community one, is moved to the other in one hop", async ({
    page,
  }) => {
    const key = adminPlatform();
    await memberships(page, [COMMUNITY, { key, org: key, platform_name: key, is_admin: true }]);
    // Signed into the community platform: once, so the hop's return isn't undone.
    await page.addInitScript((main) => {
      if (sessionStorage.getItem("e2e-signed-into-main")) return;
      sessionStorage.setItem("e2e-signed-into-main", "1");
      localStorage.setItem("tenant", main.key);
      localStorage.setItem("current_tenant", JSON.stringify(main));
    }, COMMUNITY);
    const away = tripsAway(page);
    await page.goto(appHost);
    await page.waitForURL(
      (u) =>
        u.href.startsWith(appHost) && u.pathname.startsWith(`/platform/${encodeURIComponent(key)}`),
      { timeout: 90_000 },
    );
    expect(away()).toBeLessThanOrEqual(1);
  });

  test("AUTH-12 · /platform/main sends someone holding other platforms to their own and shows a community-only person the sample school", async ({
    page,
  }) => {
    const key = encodeURIComponent(adminPlatform());
    await page.goto(`${appHost}/platform/main`);
    await page.waitForURL((u) => u.pathname.startsWith(`/platform/${key}`), { timeout: 60_000 });
    // A community-only person, simulated: the memberships read holds the community platform alone
    // (FR-053), and the sample school answers without the platform.
    const community = await page.context().newPage();
    await memberships(community, [COMMUNITY]);
    await community.goto(`${appHost}/platform/main`);
    await expect(community.getByTestId("sample-notice")).toContainText("Northbridge Academy", {
      timeout: 60_000,
    });
    await community.close();
  });

  test("AUTH-13 · signed into one of several platforms, a link to another switches the session there and opens that page", async ({
    page,
  }) => {
    await open(page, "", /^Home\b/);
    const key = platformOf(page);
    const others = await page.evaluate(
      (current) =>
        (JSON.parse(localStorage.getItem("tenants") ?? "[]") as { key: string }[])
          .map((t) => t.key)
          .filter((k) => k !== current && k !== "main"),
      key,
    );
    skipUnless(others.length, "a second platform the admin holds");
    const other = encodeURIComponent(others[0]);
    await page.goto(`${appHost}/platform/${other}/groups`);
    await page.waitForURL(
      (u) => u.href.startsWith(appHost) && u.pathname === `/platform/${other}/groups`,
      { timeout: 90_000 },
    );
  });

  test("AUTH-14 · the 403 page names the refusing platform and offers Organizations, Go Home and Sign In Again", async ({
    browser,
  }) => {
    await signedOut(browser, async (page) => {
      await open(page, "/error/403?tenant=acme-school", "No access to this platform");
      await expect(page.getByText("Error 403", { exact: true })).toBeVisible();
      await expect(page.getByText(/acme-school/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Go Home" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign In Again" })).toBeVisible();
      await page.route(/\/me\?/, (route) => route.fulfill({ status: 200, body: "organizations" }));
      const chooser = page.waitForRequest(
        (r) => /\/me\?/.test(r.url()) && r.url().includes("action=switch-tenant"),
        { timeout: 30_000 },
      );
      await page.getByRole("button", { name: "Organizations" }).click();
      await chooser;
    });
  });

  test("AUTH-15 · an outage while checking memberships shows a load error with Try Again, and neither signs out nor denies access", async ({
    page,
  }) => {
    await serverError(page, /\/api\/core\/users\/platforms\//);
    // Nothing stored, so the list must be read.
    await page.addInitScript(() => localStorage.removeItem("tenants"));
    const signOuts: string[] = [];
    page.on("request", (r) => {
      if (/\/logout|logout=1/.test(r.url())) signOuts.push(r.url());
    });
    await page.goto(`${appHost}/platform/${encodeURIComponent(adminPlatform())}`);
    await expect(page.getByText("Couldn’t load this")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Try Again" })).toBeVisible();
    await expect(page.getByText("No access to this platform")).toHaveCount(0);
    expect(new URL(page.url()).pathname).not.toBe("/error/403");
    expect(signOuts).toEqual([]);
  });

  test("AUTH-16 · reads answered 'not signed in' lead to exactly one trip through sign-in and back to the same page", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const back = page.url();
    const away = tripsAway(page);
    await expireSession(page, PLATFORM_CALL, 3);
    await page.reload();
    await page.waitForURL((u) => u.href === back, { timeout: 90_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Groups\b/ })).toBeVisible({
      timeout: 60_000,
    });
    expect(away()).toBe(1);
    if (!STUDENT) return;
    // With unsaved changes a bar says first that they will be lost and waits, the page
    // read-only so what was typed can be copied (D-85).
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
    const record = page.url();
    const homeroom = page.getByRole("textbox", { name: "Homeroom", exact: true });
    await homeroom.fill(`${await homeroom.inputValue()} E2E unsaved`);
    const trips = tripsAway(page);
    await expireSession(page, PLATFORM_CALL, 3);
    // The connection coming back refetches the page's reads, which meet the expiry.
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    const bar = page
      .getByRole("alert")
      .filter({ hasText: "Your session ended. Unsaved changes on this page will be lost." });
    await expect(bar).toBeVisible({ timeout: 30_000 });
    await expect(homeroom).toHaveJSProperty("readOnly", true);
    expect(trips()).toBe(0);
    await bar.getByRole("button", { name: "Sign In Again" }).click();
    // One trip through sign-in, then back to the same page.
    await expect.poll(trips, { timeout: 90_000 }).toBe(1);
    await page.waitForURL((u) => u.href === record, { timeout: 90_000 });
    expect(trips()).toBe(1);
  });

  test("AUTH-18 · a tab left on one platform after a switch in another tab leaves before sending anything", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const a = platformOf(page);
    const sent: string[] = [];
    page.on("request", (r) => {
      if (/\/dm\//.test(r.url()) && r.url().includes(encodeURIComponent(a))) sent.push(r.url());
    });
    // Another tab switched the shared session to another platform.
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key }));
    }, `zz-other-${stamp}`);
    await studentsEntry(page).click();
    await page.waitForURL((u) => !u.pathname.startsWith(`/platform/${encodeURIComponent(a)}`), {
      timeout: 30_000,
    });
    expect(sent).toEqual([]);
    if (!STUDENT) return;
    // With unsaved changes the same bar says so first and waits with "Go to {platform}" (D-85).
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key }));
    }, a);
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
    const homeroom = page.getByRole("textbox", { name: "Homeroom", exact: true });
    await homeroom.fill(`${await homeroom.inputValue()} E2E unsaved`);
    const other = `zz-other-${stamp}`;
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key }));
    }, other);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    const bar = page.getByRole("alert").filter({
      hasText: `You switched to ${other} in another tab. Unsaved changes on this page will be lost.`,
    });
    await expect(bar).toBeVisible({ timeout: 30_000 });
    await expect(homeroom).toHaveJSProperty("readOnly", true);
    await bar.getByRole("button", { name: `Go to ${other}` }).click();
    await page.waitForURL((u) => !u.pathname.startsWith(`/platform/${encodeURIComponent(a)}`), {
      timeout: 30_000,
    });
    // Over an open dialog the bar sits on top and takes focus; the dialog stays open, taking no input.
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key }));
    }, a);
    await open(page, "/students?import=1", { dialog: "Import Students" });
    const dialog = page.getByRole("dialog", { name: "Import Students" });
    const rows = dialog.getByLabel("CSV Rows");
    await rows.fill("x@example.com,x,X,US");
    await page.evaluate((key) => {
      localStorage.setItem("tenant", key);
      localStorage.setItem("current_tenant", JSON.stringify({ key }));
    }, other);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    const overDialog = page.getByRole("alert").filter({ hasText: `You switched to ${other}` });
    await expect(overDialog).toBeVisible({ timeout: 30_000 });
    const goTo = overDialog.getByRole("button", { name: `Go to ${other}` });
    await expect(goTo).toBeFocused();
    await expect(rows).toHaveJSProperty("readOnly", true);
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeVisible();
    await expect(rows).toHaveValue("x@example.com,x,X,US");
    await goTo.click();
    await page.waitForURL((u) => !u.pathname.startsWith(`/platform/${encodeURIComponent(a)}`), {
      timeout: 30_000,
    });
  });

  test("AUTH-19 · every error page opens signed out as the card with its code, title, one line, Go Home and Sign In Again", async ({
    browser,
  }) => {
    await signedOut(browser, async (page) => {
      const logins: string[] = [];
      page.on("request", (r) => {
        if (isLogin(r.url())) logins.push(r.url());
      });
      for (const [code, title, line] of [
        ["400", "Bad request", "Something in that link was not right."],
        ["401", "Still not signed in", "The platform didn’t accept the sign-in."],
        ["404", "Not found", "We could not find what you were looking for."],
        ["418", "Something went wrong", "Please try again."],
        ["500", "Something went wrong", "Please try again."],
      ] as const) {
        await open(page, `/error/${code}`, title);
        await expect(page.getByText(`Error ${code}`, { exact: true })).toBeVisible();
        await expect(page.getByText(line)).toBeVisible();
        await expect(page.getByRole("img", { name: "ibl.ai" })).toBeVisible();
        await expect(page.getByRole("link", { name: "Go Home" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign In Again" })).toBeVisible();
      }
      await open(page, "/error/not-a-code", "Something went wrong");
      expect(logins).toEqual([]);
    });
  });

  test("AUTH-20 · a page that crashes shows the SIS's own error card with Go Home and Sign In Again", async ({
    page,
  }) => {
    // A home read answered in a shape the page can't draw.
    await page.route(/\/most-active-courses(\?|$)/, (route) =>
      route.fulfill({ json: { data: "not a list" } }),
    );
    await page.goto(`${appHost}/platform/${encodeURIComponent(adminPlatform())}`);
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText("Please try again.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go Home" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign In Again" })).toBeVisible();
  });

  test("AUTH-21 · under a platform, the loading indicator alone holds the screen until the session and the platform settle", async ({
    page,
  }) => {
    const release = await holdBack(page, /\/api\/core\/users\/platforms\//);
    await page.goto(`${appHost}/platform/${encodeURIComponent(adminPlatform())}`);
    await expect(page.getByRole("status", { name: "Loading…" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("header")).toHaveCount(0);
    release();
    await expect(page.getByRole("heading", { level: 1, name: /^Home\b/ })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("AUTH-22 · an admin invites someone new to the platform: the invitation goes out (the rest is a hand check)", async ({
    page,
  }) => {
    await open(page, "/students?invite=1", { dialog: /invite/i });
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").first().fill(`e2e-invite-${stamp}@example.com`);
    await dialog.getByRole("button", { name: /^(Send|Invite)/ }).click();
    await toast(page, /invit/i, 30_000);
  });

  test("AUTH-23 · someone who forgot their password asks the sign-in app for a reset (the rest is a hand check)", async ({
    browser,
  }) => {
    skipUnless(ADMIN_EMAIL, NO_ADMIN);
    await signedOut(browser, async (page) => {
      await page.goto(appHost);
      await page.waitForURL((u) => !u.href.startsWith(appHost), { timeout: 60_000 });
      // The sign-in app offers the reset once its password form is open.
      await page.getByRole("button", { name: "Continue with Password" }).click({ timeout: 30_000 });
      await page.getByRole("button", { name: "Forgot password?" }).click();
      await expect(page.getByRole("heading", { name: "Forgot Your Password" })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole("textbox", { name: "Email address" }).fill(ADMIN_EMAIL);
      await page.getByRole("button", { name: "Continue" }).click();
      // The reset is requested: the form gives way (a refusal would keep it on screen).
      await expect(page.getByRole("textbox", { name: "Email address" })).toHaveCount(0, {
        timeout: 30_000,
      });
    });
  });

  test("AUTH-17 · Log Out clears the session and takes the sign-in app's sign-out with the platform and a way back; the next visit asks to sign in to it", async ({
    browser,
  }) => {
    skipUnless(ADMIN_EMAIL && ADMIN_PASSWORD, NO_ADMIN);
    test.setTimeout(180_000);
    // Its own sign-in, so the saved sessions the other journeys use are never the one signed out.
    await signedOut(browser, async (page) => {
      await passwordSignIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
      await open(page, "/groups", /^Groups\b/);
      const key = platformOf(page);
      const out = page.waitForRequest((r) => /\/logout|logout=1/.test(r.url()), {
        timeout: 30_000,
      });
      const back = page.waitForRequest((r) => isLogin(r.url()) && !r.url().includes("logout=1"), {
        timeout: 90_000,
      });
      const menu = await openProfileMenu(page);
      await menu.getByRole("menuitem", { name: "Log Out", exact: true }).click();
      const signOut = new URL((await out).url());
      expect(signOut.searchParams.get("tenant")).toBe(key);
      expect(signOut.searchParams.get("redirect-to") ?? "").toContain(appHost);
      expect(new URL((await back).url()).searchParams.get("tenant")).toBe(key);
      const tokens = await page.context().storageState();
      const app = tokens.origins.find((o) => o.origin === new URL(appHost).origin);
      expect(app?.localStorage.filter((i) => i.name.endsWith("_token")) ?? []).toEqual([]);
    });
  });
});

test.describe("failures say what happened and offer a way on", () => {
  const MOST_ACTIVE = /\/api\/overview\/orgs\/[^/]+\/most-active-courses(\?|$)/;
  const NEW_GROUP = /\/api\/core\/user-groups\/(\?|$)/;

  test("ERR-01 · a read answered with a server error shows 'Couldn’t load this', the reason and Try Again, never an empty state", async ({
    page,
  }) => {
    await serverError(page, MOST_ACTIVE, "E2E outage");
    await open(page, "", /^Home\b/);
    const failed = page
      .locator("div")
      .filter({ hasText: /^Couldn’t load this/ })
      .last();
    await expect(page.getByText("Couldn’t load this").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("E2E outage").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Try Again" }).first()).toBeVisible();
    await expect(failed).toBeVisible();
  });

  test("ERR-02 · a refused read says 'You don’t have permission to do that' in its place, and a refused write says the same", async ({
    page,
  }) => {
    await refuse(page, MOST_ACTIVE);
    await open(page, "", /^Home\b/);
    await expect(page.getByText("You don’t have permission to do that").first()).toBeVisible({
      timeout: 30_000,
    });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route(NEW_GROUP, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 403, json: { detail: "Refused by the platform." } })
        : route.fallback(),
    );
    await open(page, "/groups?new=1", { dialog: "New Group" });
    await page.getByLabel("Name", { exact: true }).fill(`E2E refused ${stamp}`);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await toast(page, "You don’t have permission to do that");
  });

  test("ERR-03 · a throttled read is retried after the platform's wait, and fails with its words only when the retries run out", async ({
    page,
  }) => {
    let reads = 0;
    page.on("request", (r) => {
      if (MOST_ACTIVE.test(r.url())) reads++;
    });
    await throttle(page, MOST_ACTIVE, 1, 1);
    await open(page, "", /^Home\b/);
    expect(reads).toBeGreaterThanOrEqual(2);
    await expect(page.getByText("Couldn’t load this")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await throttle(page, MOST_ACTIVE, 1, 10);
    await open(page, "", /^Home\b/);
    await expect(page.getByText(/Request was throttled/).first()).toBeVisible({ timeout: 30_000 });
  });

  test("ERR-04 · with no connection a read and a write say 'No connection to the server.', and reads refresh when it returns", async ({
    page,
  }) => {
    await open(page, "/groups?new=1", { dialog: "New Group" });
    const reconnect = await goOffline(page);
    await page.getByLabel("Name", { exact: true }).fill(`E2E offline ${stamp}`);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    // A new group doesn't show on the page yet, so the person is told it may have gone out.
    await toast(
      page,
      "No connection to the server. It may have been sent: check before sending again.",
    );
    await reconnect();
    await open(page, "/students", /^Students\b/);
    const back = await goOffline(page);
    await page
      .getByRole("searchbox")
      .or(page.getByPlaceholder(/search/i))
      .first()
      .fill(stamp);
    await expect(page.getByText("No connection to the server.").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("button", { name: "Try Again" }).first()).toBeVisible();
    await back();
    await expect(page.getByText("No connection to the server.")).toHaveCount(0, {
      timeout: 30_000,
    });
  });

  test("ERR-05 · a link to a student, staff member, group or course the platform doesn't know shows its not-found state without the page's tools", async ({
    page,
  }) => {
    const cases = [
      [`/students/no-such-user-${stamp}`, "Student Not Found", "Students", "Deactivate"],
      [`/staff/no-such-user-${stamp}`, "Staff Member Not Found", "Staff", "Make Admin"],
      ["/groups/999999999", "Group Not Found", "Groups", "Add All"],
      [`/courses/not-a-course-${stamp}`, "Course Not Found", "Courses", "Roster"],
    ] as const;
    for (const [address, title, list, tool] of cases) {
      await open(page, address);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(
        page.getByText("Nothing on this platform matches this link. It may have been removed."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: `Back to ${list}` })).toBeVisible();
      await expect(page.getByRole("button", { name: tool, exact: true })).toHaveCount(0);
      await expect(page.getByRole("tab", { name: tool, exact: true })).toHaveCount(0);
    }
  });

  test("ERR-06 · a failed courses or members read on home shows 'Couldn’t load this' with '—' on that card", async ({
    page,
  }) => {
    await serverError(page, /\/api\/search\/global\/\?/);
    await serverError(page, /\/api\/core\/platform\/users\/(\?|$)/);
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

  test("ERR-07 · a refusal worded for programmers reads in the SIS's own words, a field by its label, never the raw text, and the control stays available", async ({
    page,
  }) => {
    test.skip(!STUDENT, "needs the student account");
    // Each shape the platform refuses in, simulated on Deactivate's write (FR-053).
    const shapes: [unknown, string][] = [
      [
        { name: ["Ensure this field has no more than 255 characters."] },
        "Name: up to 255 characters.",
      ],
      [{ non_field_errors: ["The membership is locked."] }, "The membership is locked."],
      [{ detail: "UserPlatformLinkView: Invalid user. {'user_id': 7}" }, "Something went wrong"],
      [{ detail: { code: "invalid", user: 7 } }, "Something went wrong"],
    ];
    await open(page, `/students/${encodeURIComponent(STUDENT)}`);
    for (const [body, words] of shapes) {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.route(/\/api\/core\/users\/platforms\/$/, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 400, json: body })
          : route.fallback(),
      );
      await page.getByRole("button", { name: "Deactivate", exact: true }).click();
      const confirm = page.getByRole("alertdialog", { name: "Deactivate this membership?" });
      await confirm.getByRole("button", { name: "Deactivate" }).click();
      await expect(confirm).toHaveCount(0);
      await toast(page, words);
      await expect(
        page
          .locator("[data-sonner-toast]")
          .filter({ hasText: /non_field_errors|UserPlatformLinkView|[{}]|\bname:/ }),
      ).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Deactivate", exact: true })).toBeEnabled();
    }
  });

  test("ERR-08 · a read the platform hasn't answered after 30 seconds fails where its content would be, saying so with Try Again", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    // A read that never answers (FR-053); the next one goes through.
    await holdBack(page, /\/api\/core\/user-groups\/\?/);
    await page.goto(`${appHost}/platform/${encodeURIComponent(adminPlatform())}/groups`);
    await expect(page.getByText("The platform didn’t answer in time.")).toBeVisible({
      timeout: 60_000,
    });
    await page.getByRole("button", { name: "Try Again" }).click();
    await expect(page.getByText("The platform didn’t answer in time.")).toHaveCount(0, {
      timeout: 60_000,
    });
    if (!STUDENT) return;
    // A write is never cut short: after 30 seconds it says it is still waiting (D-126).
    await page.route(/\/demographics\/$/, (route) =>
      route.request().method() === "PUT" ? undefined : route.fallback(),
    );
    await open(page, `/students/${encodeURIComponent(STUDENT)}?tab=record`);
    const homeroom = page.getByRole("textbox", { name: "Homeroom", exact: true });
    await homeroom.fill(`${await homeroom.inputValue()} E2E waiting`);
    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(
      page.getByText("Still waiting for the platform — this can take a while."),
    ).toBeVisible({
      timeout: 45_000,
    });
    await expect(save).toBeDisabled();
  });
});
