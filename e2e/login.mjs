// pnpm test:e2e:login <email> [password] — sign in through the real login page, headless, and save the
// session to playwright/.auth/login-<email>.json for the e2e and the headless touch test. Without a
// password, the login page emails a 6-digit code: type it here when it arrives.
import { chromium } from "@playwright/test";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, ".env.development"), quiet: true });
const APP_HOST = (process.env.APP_HOST || "http://localhost:3000").replace(/\/+$/, "");

// The login page by structure, as in auth.setup.ts.
const EMAIL_FIELD = 'input[type="email"], input[name="email"], input[name="username"]';
const PASSWORD_FIELD = 'input[type="password"]';
const CODE_DIGIT = 'input[inputmode="numeric"]';

const [email, password, extra] = process.argv.slice(2);
if (!email?.includes("@") || extra !== undefined) {
  console.error(
    "usage: pnpm test:e2e:login <email> [password]\n" +
      "  with a password: signs in with it (it stays in your shell history)\n" +
      "  without: the login page emails you a code; type it here",
  );
  process.exit(2);
}
const out = path.resolve(
  here,
  "../playwright/.auth",
  `login-${email.toLowerCase().replace(/[^a-z0-9.-]+/g, "_")}.json`,
);

/** One line from the terminal; a closed input fails instead of waiting forever. */
let input, lines;
async function ask(question) {
  process.stdout.write(question);
  if (!lines) {
    input = readline.createInterface({ input: process.stdin });
    lines = input[Symbol.asyncIterator]();
  }
  const { value, done } = await lines.next();
  if (done) throw new Error("No code typed (the input closed): run it in a terminal.");
  return value;
}

async function launch() {
  try {
    return await chromium.launch({ headless: true });
  } catch (e) {
    if (!/Executable doesn't exist/.test(String(e?.message))) throw e;
    return chromium.launch({ headless: true, channel: "chrome" }); // no Playwright Chromium: the installed Chrome
  }
}

async function withPassword(page) {
  const box = page.locator(PASSWORD_FIELD).first();
  if (!(await box.isVisible()))
    await page
      .getByRole("button", { name: /password/i })
      .first()
      .click();
  await box.waitFor({ timeout: 15_000 });
  await page.locator(EMAIL_FIELD).first().fill(email);
  await box.fill(password);
  await box.press("Enter");
  // A form that ignores Enter still has a submit button.
  if (
    await box.waitFor({ state: "hidden", timeout: 3_000 }).then(
      () => false,
      () => true,
    )
  )
    await page
      .getByRole("button", { name: /^(continue|sign in|log in)$/i })
      .first()
      .click()
      .catch(() => {});
  const back = await page
    .waitForURL((u) => u.href.startsWith(APP_HOST), { timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  if (!back && (await box.isVisible().catch(() => false)))
    throw new Error(`Sign-in refused for ${email}: check the password.`);
}

async function withCode(page) {
  await page.locator(EMAIL_FIELD).first().fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const digits = page.locator(CODE_DIGIT);
  await digits
    .first()
    .waitFor({ timeout: 30_000 })
    .catch(async () => {
      const said = (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).replace(/\s+/g, " ");
      throw new Error(`No code page for ${email}. The login page says: ${said.slice(0, 200)}`);
    });
  for (let refused = 0; ;) {
    const code = (await ask(`The code emailed to ${email}: `)).replace(/\D/g, "");
    if (code.length !== (await digits.count())) {
      console.log(`That is ${code.length} digits; the page wants ${await digits.count()}.`);
      continue;
    }
    for (let i = 0; i < code.length; i++) await digits.nth(i).fill(code[i]);
    await page.getByRole("button", { name: /^verify$/i }).click();
    const back = await page
      .waitForURL((u) => u.href.startsWith(APP_HOST), { timeout: 30_000 })
      .then(() => true)
      .catch(() => false);
    if (back) return;
    const said = await page
      .getByText(/failed|invalid|expired|incorrect/i)
      .first()
      .innerText()
      .catch(() => "no answer");
    if (++refused === 3) throw new Error(`Code refused three times (${said}).`);
    console.log(`Code refused (${said}). Try again, or Ctrl-C.`);
  }
}

const browser = await launch();
try {
  const page = await browser.newPage();
  await page.goto(APP_HOST, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {
    throw new Error(`Nothing answers at ${APP_HOST}: start the app, or set APP_HOST.`);
  });
  // AuthProvider sends a signed-out visitor to the login page; its Continue reads "Please wait…" until it is ready.
  await page.waitForURL((u) => !u.href.startsWith(APP_HOST), { timeout: 60_000 });
  await page.getByRole("button", { name: "Continue", exact: true }).waitFor({ timeout: 30_000 });
  await (password ? withPassword(page) : withCode(page));
  await page
    .waitForURL(
      (u) => u.href.startsWith(APP_HOST) && !u.pathname.startsWith("/sso-login-complete"),
      {
        timeout: 60_000,
      },
    )
    .catch(() => {
      const { origin, pathname } = new URL(page.url());
      throw new Error(
        `Sign-in did not return to ${APP_HOST} (stopped at ${origin}${pathname}): is it an allowed redirect origin?`,
      );
    });
  await page.waitForFunction(
    () => !!(localStorage.getItem("dm_token") || localStorage.getItem("axd_token")),
    null,
    {
      timeout: 30_000,
    },
  );
  // The app stores `tenants` (each org's `is_admin`) only after its first platforms call.
  await page
    .waitForFunction(() => (localStorage.getItem("tenants") || "[]").length > 2, null, {
      timeout: 20_000,
    })
    .catch(() => {});
  const who = await page.evaluate(() => {
    const read = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || "null");
      } catch {
        return null;
      }
    };
    const current = read("current_tenant");
    const org =
      (typeof current === "string" ? current : current?.key) ||
      localStorage.getItem("tenant") ||
      location.pathname.match(/^\/platform\/([^/]+)/)?.[1] ||
      "";
    const tenant = (read("tenants") || []).find((t) => t.key === org);
    const role = !tenant ? "role unknown" : tenant.is_admin ? "admin" : "member";
    return { user: read("userData")?.user_nicename ?? "?", org, role };
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });
  fs.writeFileSync(out, JSON.stringify(await page.context().storageState(), null, 2), {
    mode: 0o600,
  });
  console.log(
    `Signed in as ${who.user}${who.org ? ` on ${who.org} (${who.role})` : ""} — saved ${path.relative(process.cwd(), out)}`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  input?.close();
  await browser.close();
}
