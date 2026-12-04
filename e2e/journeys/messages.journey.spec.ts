import { test, expect, type Browser, type Page } from "@playwright/test";
import {
  STUDENT,
  appHost,
  emptyAnswer,
  open,
  operatorOff,
  pickCourse,
  platformOf,
  ready,
  seeded,
  serverError,
  setAdminMode,
  skipUnless,
  toast,
} from "../helpers";

/**
 * User Story 12 — message the school and read notifications: MSG-01 to MSG-20 and NOTIF-01 to
 * NOTIF-07 as the test admin. Course email goes to Myself only. Course email and custom
 * announcement text turned off, unreadable lists, a long group list and every inbox state are
 * simulated (FR-053); a real announcement needs the platform to allow custom text.
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_SEED = "the seed (the setup project)";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";
/**
 * The inbox's known SDK gaps: its list starts off the content line (T129), and a selected item's
 * time reads 4.44:1 on its blue (an SDK defect), so axe leaves that time out.
 */
const INBOX_GAP = {
  sdkGap: "T129: the inbox starts off the content line",
  axeExclude: '[data-testid^="notification-button-"][aria-pressed="true"] time',
};

const WHERE_MESSAGES =
  "Announcements are written here; course email is sent by the learning platform.";
const COURSES = /\/api\/search\/global\/\?(?=.*content=courses)/;
const SEND_EMAIL = /\/instructor\/api\/send_email/;
const SCHEDULES = (courseId: string) => new RegExp(`/schedules/${escape(courseId)}/bulk_email/`);
const GROUPS = /\/api\/core\/user-groups\/\?/;
const CONTEXT = /\/notification-builder\/context\/(\?|$)/;
const PREVIEW = /\/notification-builder\/preview\/$/;
const SEND = /\/notification-builder\/send\/$/;
const INBOX = /\/notification\/v1\/orgs\/[^/]+\/users\/[^/]+\/notifications\/(\?|$)/;
const COUNT = /\/notification\/v1\/orgs\/[^/]+\/users\/[^/]+\/notifications-count\//;
const MARK_READ = /\/notification\/v1\/orgs\/[^/]+\/mark-all-as-read/;

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const card = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title }) });
const emailCard = (page: Page) => card(page, "Course Email");
const announceCard = (page: Page) => card(page, "Announcement");
const messagesOf = (courseId: string) => `/messages?course=${encodeURIComponent(courseId)}`;

async function asStudent(browser: Browser, use: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: MEMBER_STATE });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

/** Fills a course email to Myself only. */
async function draftToMyself(page: Page, subject: string, message = "Sent by the SIS e2e suite.") {
  const email = emailCard(page);
  await email.getByRole("checkbox", { name: "Learners" }).click();
  await email.getByRole("checkbox", { name: "Myself" }).click();
  await email.locator("#email-subject").fill(subject);
  await email.locator("#email-message").fill(message);
}

/**
 * Sends the course email and skips, named, when the learning platform has course email off for
 * the course (an operator setting, FR-054); MSG-09 covers that refusal with its own words.
 */
async function sendOrSkip(page: Page, button: string) {
  const answered = page.waitForResponse(
    (r) => SEND_EMAIL.test(r.url()) && r.request().method() === "POST",
  );
  await emailCard(page).getByRole("button", { name: button, exact: true }).click();
  const res = await answered;
  skipUnless(
    res.ok(),
    `course email on for the seeded course (send_email answered ${res.status()})`,
  );
}

/** Picks an Announcement audience from its select. */
async function audience(page: Page, name: "Everyone on the Platform" | "A Group" | "Named Users") {
  await announceCard(page).locator("#announce-audience").click();
  await page.getByRole("listbox").getByRole("option", { name }).click();
}

/** The preview answered as the platform answers it, for the form's own behaviour. */
const answerPreview = (page: Page, count: number, warning: string | null = null) =>
  page.route(PREVIEW, (route) =>
    route.fulfill({ json: { status: "ok", build_id: `e2e-${stamp}`, count, warning } }),
  );

/** A complete announcement to the named student. */
async function draftAnnouncement(page: Page, title = `E2E notice ${stamp}`) {
  const a = announceCard(page);
  await audience(page, "Named Users");
  await a.getByRole("textbox", { name: "Named Users" }).fill(STUDENT || "e2e-nobody");
  await a.locator("#announce-title").fill(title);
  await a.locator("#announce-body").fill("An announcement from the SIS e2e suite.");
  return a;
}

/** A notification as the notifications service lists it. */
type Item = { id: string; title: string; body: string; hoursAgo: number; read?: boolean };

/**
 * The person's inbox, simulated (FR-053): the list, the unread count and marking read, which the
 * simulated inbox remembers. Returns the ids marked read.
 */
async function fakeInbox(page: Page, items: Item[]) {
  const read = new Set(items.filter((i) => i.read).map((i) => i.id));
  const rows = () =>
    items.map((i) => {
      const at = new Date(Date.now() - i.hoursAgo * 3_600_000).toISOString();
      return {
        id: i.id,
        username: "e2e",
        title: i.title,
        body: i.body,
        status: read.has(i.id) ? "READ" : "UNREAD",
        channel: "push_notification",
        short_message: "",
        created_at: at,
        updated_at: at,
      };
    });
  await page.route(INBOX, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: { count: items.length, next: null, previous: null, results: rows() },
        })
      : route.fallback(),
  );
  await page.route(COUNT, (route) =>
    route.fulfill({ json: { count: rows().filter((r) => r.status === "UNREAD").length } }),
  );
  await page.route(MARK_READ, (route) => {
    const ids = (route.request().postDataJSON() as { notification_ids?: string[] } | null)
      ?.notification_ids;
    for (const id of ids ?? []) read.add(id);
    return route.fulfill({ json: { status: "ok" } });
  });
  return read;
}

const ITEMS: Item[] = [
  { id: "e2e-1", title: `E2E first ${stamp}`, body: "<p>Line one of the first.</p>", hoursAgo: 0 },
  { id: "e2e-2", title: `E2E second ${stamp}`, body: "Second body.", hoursAgo: 3 },
  { id: "e2e-3", title: `E2E third ${stamp}`, body: "Third body.", hoursAgo: 30, read: true },
];

const bell = (page: Page) =>
  page.locator("[data-top-bar]").getByRole("button", { name: /^\d+\+? Notifications?$/ });
const bellMenu = (page: Page) => page.getByRole("menu", { name: /Notifications?$/ });
const inboxList = (page: Page) => page.getByRole("navigation", { name: "Notifications list" });
const details = (page: Page) => page.getByRole("region", { name: "Notification details" });
const itemButton = (page: Page, title: string) =>
  inboxList(page).getByRole("button", { name: new RegExp(escape(title)) });

test.describe("message the school — Course Email", () => {
  test("MSG-01 · Messages heads its title, description and where-tip over Course Email and Announcement side by side, from the sidebar or the palette", async ({
    page,
  }) => {
    await open(page, "/messages", /^Messages\b/);
    await expect(
      page.getByText("Email a course through the learning platform, or announce to the platform"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(WHERE_MESSAGES);
    const email = (await emailCard(page).boundingBox())!;
    const announce = (await announceCard(page).boundingBox())!;
    expect(Math.abs(email.y - announce.y)).toBeLessThanOrEqual(1);
    expect(email.x).toBeLessThan(announce.x);

    await open(page, "/groups", /^Groups\b/);
    await page
      .locator('[data-slot="sidebar"]')
      .first()
      .getByRole("link", { name: "Messages" })
      .click();
    await ready(page, /^Messages\b/);
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page.locator("[cmdk-input]").fill("New Email");
    await page.getByRole("option", { name: "New Email" }).click();
    await ready(page, /^Messages\b/);
  });

  test("MSG-02 · in User mode, from the page or its address, and for a member, Messages lands on home", async ({
    page,
    browser,
  }) => {
    await open(page, "/messages", /^Messages\b/);
    const home = `/platform/${encodeURIComponent(platformOf(page))}`;
    const atHome = (url: URL) => url.pathname.replace(/\/$/, "") === home;
    try {
      await setAdminMode(page, false);
      await page.waitForURL(atHome, { timeout: 15_000 });
      await page.goto(`${appHost}${home}/messages`);
      await page.waitForURL(atHome, { timeout: 15_000 });
    } finally {
      await setAdminMode(page, true);
    }
    if (!STUDENT) return;
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await student.goto(`${appHost}${home}/messages`);
      await student.waitForURL(atHome, { timeout: 30_000 });
    });
  });

  test("MSG-03 · Pick a course lists and searches the platform's courses, the address's course arrives picked, an unknown one shows its id, and an unreadable list says so", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, "/messages", /^Messages\b/);
    const picker = emailCard(page).locator("#email-section");
    await expect(picker).toHaveText("Pick a course");
    await pickCourse(page, picker, seed!.courseName);
    await expect(picker).toContainText(seed!.courseName);
    await picker.click();
    await page.locator("[cmdk-input]").fill(`zzz-${stamp}`);
    await expect(page.getByText("No course matches")).toBeVisible();
    await page.keyboard.press("Escape");

    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    await expect(picker).toContainText(seed!.courseName);
    const unknown = "course-v1:e2e+Nope+X";
    await open(page, messagesOf(unknown), /^Messages\b/);
    await expect(picker).toHaveText(unknown);

    await serverError(page, COURSES, "E2E courses outage");
    await open(page, "/messages", /^Messages\b/);
    await expect(emailCard(page).getByText("Couldn’t load the courses.")).toBeVisible();
    await expect(picker).toBeDisabled();
  });

  test("MSG-04 · Learners, Staff and Myself choose the audience, and with none ticked a hint says so and Send waits", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    const email = emailCard(page);
    await expect(email.getByRole("checkbox", { name: "Learners" })).toBeChecked();
    await expect(email.getByRole("checkbox", { name: "Staff" })).not.toBeChecked();
    await expect(email.getByRole("checkbox", { name: "Myself" })).not.toBeChecked();
    const hint = email.getByText("Tick Learners, Staff or Myself to send.");
    await expect(hint).toHaveCount(0);
    await email.locator("#email-subject").fill(`E2E ${stamp}`);
    await email.locator("#email-message").fill("Body.");
    const send = email.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeEnabled();
    await email.getByRole("checkbox", { name: "Learners" }).click();
    await expect(hint).toBeVisible();
    await expect(send).toBeDisabled();
    await email.getByRole("checkbox", { name: "Staff" }).click();
    await expect(hint).toHaveCount(0);
    await expect(send).toBeEnabled();
  });

  test("MSG-05 · Subject stops at 128 characters, Message has no limit, and Send needs both", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    const email = emailCard(page);
    const subject = email.locator("#email-subject");
    const message = email.locator("#email-message");
    await subject.fill("S".repeat(140));
    await expect(subject).toHaveValue("S".repeat(128));
    await expect(message).not.toHaveAttribute("maxlength");
    await message.fill("M".repeat(5_000));
    await expect(message).toHaveValue("M".repeat(5_000));
    const send = email.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeEnabled();
    await subject.fill("   ");
    await expect(send).toBeDisabled();
    await subject.fill("Subject");
    await message.fill("");
    await expect(send).toBeDisabled();
  });

  test("MSG-06 · Send emails Myself, says Email sent, and clears Subject, Message and Schedule while the course and audience stay", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    await draftToMyself(page, `E2E email ${stamp}`);
    const email = emailCard(page);
    await sendOrSkip(page, "Send");
    await toast(page, "Email sent", 60_000);
    await expect(email.locator("#email-subject")).toHaveValue("");
    await expect(email.locator("#email-message")).toHaveValue("");
    await expect(email.locator("#email-schedule")).toHaveValue("");
    await expect(email.locator("#email-section")).toContainText(seed!.courseName);
    await expect(email.getByRole("checkbox", { name: "Myself" })).toBeChecked();
    await expect(email.getByRole("checkbox", { name: "Learners" })).not.toBeChecked();
  });

  test("MSG-07 · Schedule For turns Send into Schedule, Email scheduled lists it, and a refused time shows its reason", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    const email = emailCard(page);
    await draftToMyself(page, `E2E refused ${stamp}`);
    await email.locator("#email-schedule").fill("2020-01-01T09:00");
    const schedule = email.getByRole("button", { name: "Schedule", exact: true });
    await expect(schedule).toBeVisible();
    await expect(email.getByRole("button", { name: "Send", exact: true })).toHaveCount(0);
    await page.route(SEND_EMAIL, (route) =>
      route.fulfill({ status: 400, json: { error: "The send time has already passed." } }),
    );
    await schedule.click();
    await toast(page, "The send time has already passed.");
    await expect(email.locator("#email-subject")).toHaveValue(`E2E refused ${stamp}`);
    await page.unroute(SEND_EMAIL);

    const subject = `E2E scheduled ${stamp}`;
    await email.locator("#email-subject").fill(subject);
    await email.locator("#email-schedule").fill("2099-01-01T09:00");
    await sendOrSkip(page, "Schedule");
    await toast(page, "Email scheduled", 60_000);
    await expect(email.getByRole("listitem").filter({ hasText: subject })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("MSG-08 · a course's Scheduled list shows subject and time for that course only, — when none, Couldn’t load this on failure, and the indicator while a newly picked course loads", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    const other = "course-v1:e2e+Other+X";
    await page.route(SCHEDULES(other), (route) =>
      route.fulfill({
        json: {
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 1,
              course_email: { subject: `E2E other ${stamp}` },
              task_due: "2099-01-01T09:00:00Z",
            },
          ],
        },
      }),
    );
    await open(page, messagesOf(other), /^Messages\b/);
    const email = emailCard(page);
    const row = email.getByRole("listitem").filter({ hasText: `E2E other ${stamp}` });
    await expect(row).toBeVisible();
    await expect(row).toContainText("2099");
    await expect(email.getByRole("button", { name: /edit|cancel/i })).toHaveCount(0);

    // The picked course's list is held, then answered: no row of the last course meanwhile.
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route(SCHEDULES(seed!.courseId), async (route) => {
      await answered;
      await route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } });
    });
    await pickCourse(page, email.locator("#email-section"), seed!.courseName);
    await expect(row).toHaveCount(0);
    await expect(email.getByRole("status", { name: "Loading…" })).toBeVisible();
    answer();
    await expect(email.getByRole("status", { name: "Loading…" })).toHaveCount(0);
    await expect(email.getByText("—", { exact: true })).toBeVisible();

    await page.unroute(SCHEDULES(seed!.courseId));
    await serverError(page, SCHEDULES(seed!.courseId), "E2E schedules outage");
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    await expect(email.getByText("Couldn’t load this")).toBeVisible();
    await expect(email.getByText("E2E schedules outage")).toBeVisible();
  });

  test("MSG-09 · a refusal shows its reason, and course email turned off says so instead of a permission error", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await page.route(SEND_EMAIL, (route) =>
      route.fulfill({ status: 400, json: { error: "E2E: the learning platform refused this." } }),
    );
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    const email = emailCard(page);
    await draftToMyself(page, `E2E refused ${stamp}`);
    await email.getByRole("button", { name: "Send", exact: true }).click();
    await toast(page, "the learning platform refused this.");
    await page.unroute(SEND_EMAIL);
    await operatorOff(page, "courseEmail");
    await email.getByRole("button", { name: "Send", exact: true }).click();
    await toast(page, "Course email isn’t enabled for this course on the learning platform.");
    await expect(page.getByText("You don’t have permission to do that")).toHaveCount(0);
  });

  test("MSG-10 · the email goes out as typed, line breaks included", async ({ page }) => {
    skipUnless(seed, NO_SEED);
    await open(page, messagesOf(seed!.courseId), /^Messages\b/);
    const message = "Line one\nLine two";
    await draftToMyself(page, `E2E lines ${stamp}`, message);
    const sent = page.waitForRequest((r) => SEND_EMAIL.test(r.url()));
    await sendOrSkip(page, "Send");
    const body = new URLSearchParams((await sent).postData() ?? "");
    expect(body.get("message")).toBe(message);
    expect(JSON.parse(body.get("send_to") ?? "[]")).toEqual(["myself"]);
    await toast(page, "Email sent", 60_000);
  });
});

test.describe("message the school — Announcement", () => {
  test("MSG-11 · channels that can't be read show Couldn’t load this atop the card, the form stays editable and Preview waits", async ({
    page,
  }) => {
    await serverError(page, CONTEXT, "E2E context outage");
    await open(page, "/messages", /^Messages\b/);
    const a = announceCard(page);
    await expect(a.getByText("Couldn’t load this")).toBeVisible();
    await expect(a.getByText("E2E context outage")).toBeVisible();
    await a.locator("#announce-title").fill("Still editable");
    await a.locator("#announce-body").fill("Yes.");
    await expect(a.locator("#announce-title")).toHaveValue("Still editable");
    await expect(a.getByRole("button", { name: "Preview" })).toBeDisabled();
  });

  test("MSG-12 · Audience offers everyone (the default), a group and named users, and the address's group starts it on that group", async ({
    page,
  }) => {
    skipUnless(seed, NO_SEED);
    await open(page, "/messages", /^Messages\b/);
    const a = announceCard(page);
    await expect(a.locator("#announce-audience")).toContainText("Everyone on the Platform");
    await a.locator("#announce-audience").click();
    await expect(page.getByRole("listbox").getByRole("option")).toHaveText([
      "Everyone on the Platform",
      "A Group",
      "Named Users",
    ]);
    await page.keyboard.press("Escape");
    await open(page, `/messages?group=${seed!.cohortGroupId}`, /^Messages\b/);
    await expect(a.locator("#announce-audience")).toContainText("A Group");
    await expect(a.locator("#announce-group")).toContainText("E2E Grade cohort");
  });

  test("MSG-13 · Pick a group offers every group, read to the last page, searchable; none, or a failed read, say so", async ({
    page,
  }) => {
    const late = `E2E page two ${stamp}`;
    await page.route(GROUPS, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const page2 = new URL(route.request().url()).searchParams.get("page") === "2";
      if (!page2) {
        const res = await route.fetch();
        const body = (await res.json()) as { results: unknown[] };
        return route.fulfill({ response: res, json: { ...body, next: "page=2" } });
      }
      return route.fulfill({
        json: {
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 999_999, name: late, description: "", users: [] }],
        },
      });
    });
    await open(page, "/messages", /^Messages\b/);
    await audience(page, "A Group");
    const picker = announceCard(page).locator("#announce-group");
    await picker.click();
    await page.locator("[cmdk-input]").fill(late);
    await expect(page.getByRole("option", { name: late })).toBeVisible();
    await page.locator("[cmdk-input]").fill(`zzz-${stamp}`);
    await expect(page.getByText("No group matches")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.unroute(GROUPS);
    await emptyAnswer(page, GROUPS, { count: 0, next: null, previous: null, results: [] });
    await open(page, "/messages", /^Messages\b/);
    await audience(page, "A Group");
    await expect(announceCard(page).getByText("No groups on this platform.")).toBeVisible();

    await page.unroute(GROUPS);
    await serverError(page, GROUPS, "E2E groups outage");
    await open(page, "/messages", /^Messages\b/);
    await audience(page, "A Group");
    await expect(announceCard(page).getByText("E2E groups outage")).toBeVisible();
  });

  test("MSG-14 · Named Users takes usernames separated by lines, spaces, commas or semicolons", async ({
    page,
  }) => {
    await answerPreview(page, 4);
    await open(page, "/messages", /^Messages\b/);
    const a = announceCard(page);
    await audience(page, "Named Users");
    await a.getByRole("textbox", { name: "Named Users" }).fill("ada\ngrace linus,ken;dennis");
    await a.locator("#announce-title").fill(`E2E ${stamp}`);
    await a.locator("#announce-body").fill("Body.");
    const sent = page.waitForRequest((r) => PREVIEW.test(r.url()));
    await a.getByRole("button", { name: "Preview" }).click();
    const body = (await sent).postDataJSON() as { sources: { type: string; data: string[] }[] };
    expect(body.sources).toEqual([
      { type: "username", data: ["ada", "grace", "linus", "ken", "dennis"] },
    ]);
  });

  test("MSG-15 · Channels offers Email and In-App ticked, only those the platform offers, and none ticked leaves Preview unavailable", async ({
    page,
  }) => {
    await open(page, "/messages", /^Messages\b/);
    const a = announceCard(page);
    const channels = a.getByRole("group", { name: "Channels" });
    const email = channels.getByRole("checkbox", { name: "Email" });
    const inApp = channels.getByRole("checkbox", { name: "In-App" });
    await expect(email).toBeChecked();
    await expect(inApp).toBeChecked();
    await a.locator("#announce-title").fill(`E2E ${stamp}`);
    await a.locator("#announce-body").fill("Body.");
    const preview = a.getByRole("button", { name: "Preview" });
    await expect(preview).toBeEnabled();
    await email.click();
    await inApp.click();
    await expect(preview).toBeDisabled();

    await page.route(CONTEXT, (route) =>
      route.fulfill({ json: { data: { channels: [{ id: 1, name: "email" }] } } }),
    );
    await open(page, "/messages", /^Messages\b/);
    await expect(channels.getByRole("checkbox", { name: "Email" })).toBeChecked();
    await expect(channels.getByRole("checkbox", { name: "In-App" })).toHaveCount(0);
  });

  test("MSG-16 · Preview counts the recipients with the platform's warning before Send is offered; a refusal shows its reason, and custom text turned off says so", async ({
    page,
  }) => {
    await answerPreview(page, 3, "Two of them have no email address.");
    await open(page, "/messages", /^Messages\b/);
    const a = await draftAnnouncement(page);
    const send = a.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeDisabled();
    await a.getByRole("button", { name: "Preview" }).click();
    await expect(a.getByText("3 recipients · Two of them have no email address.")).toBeVisible();
    await expect(send).toBeEnabled();

    await page.unroute(PREVIEW);
    await page.route(PREVIEW, (route) =>
      route.fulfill({ status: 400, json: { detail: "E2E: that user is not on this platform." } }),
    );
    await a.locator("#announce-title").fill(`E2E refused ${stamp}`);
    await a.getByRole("button", { name: "Preview" }).click();
    await toast(page, "that user is not on this platform.");
    await expect(send).toBeDisabled();

    await page.unroute(PREVIEW);
    await operatorOff(page, "announcementText");
    await a.getByRole("button", { name: "Preview" }).click();
    await toast(page, "This platform doesn’t allow custom announcement text.");
    await expect(page.getByText("You don’t have permission to do that")).toHaveCount(0);
  });

  test("MSG-17 · any change after a preview takes the count away and Send waits for a new preview", async ({
    page,
  }) => {
    await answerPreview(page, 1);
    await open(page, "/messages", /^Messages\b/);
    const a = await draftAnnouncement(page);
    const preview = a.getByRole("button", { name: "Preview" });
    const send = a.getByRole("button", { name: "Send", exact: true });
    for (const change of [
      () => a.locator("#announce-body").fill("Edited body."),
      () => a.locator("#announce-title").fill(`E2E edited ${stamp}`),
      () => a.getByRole("checkbox", { name: "Email" }).click(),
      () => a.getByRole("textbox", { name: "Named Users" }).fill(`${STUDENT || "e2e"} other`),
    ]) {
      await preview.click();
      await expect(a.getByText("1 recipient")).toBeVisible();
      await expect(send).toBeEnabled();
      await change();
      await expect(a.getByText("1 recipient")).toHaveCount(0);
      await expect(send).toBeDisabled();
    }
  });

  test("MSG-18 · Send says how many were sent and clears the title, message and preview while audience and channels stay; a preview reaching nobody can't be sent", async ({
    page,
  }) => {
    await answerPreview(page, 0);
    await open(page, "/messages", /^Messages\b/);
    const a = await draftAnnouncement(page);
    const send = a.getByRole("button", { name: "Send", exact: true });
    await a.getByRole("button", { name: "Preview" }).click();
    await expect(a.getByText("No one would receive this, so it can’t be sent.")).toBeVisible();
    await expect(send).toBeDisabled();

    await page.unroute(PREVIEW);
    await answerPreview(page, 2);
    await page.route(SEND, (route) =>
      route.fulfill({
        json: { status: "ok", notifications_sent: 2, build_id: `e2e-${stamp}`, message: "" },
      }),
    );
    await a.locator("#announce-title").fill(`E2E send ${stamp}`);
    await a.getByRole("button", { name: "Preview" }).click();
    await expect(a.getByText("2 recipients")).toBeVisible();
    await send.click();
    await toast(page, "2 notifications sent");
    await expect(a.locator("#announce-title")).toHaveValue("");
    await expect(a.locator("#announce-body")).toHaveValue("");
    await expect(a.getByText("2 recipients")).toHaveCount(0);
    await expect(a.locator("#announce-audience")).toContainText("Named Users");
    await expect(a.getByRole("textbox", { name: "Named Users" })).not.toHaveValue("");
    await expect(a.getByRole("checkbox", { name: "Email" })).toBeChecked();
    await expect(a.getByRole("checkbox", { name: "In-App" })).toBeChecked();
  });

  test("MSG-19 · an announcement over both channels reaches the student's bell and inbox as two unread items", async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
    skipUnless(STUDENT, NO_STUDENT);
    await open(page, "/messages", /^Messages\b/);
    const a = await draftAnnouncement(page, `E2E delivered ${stamp}`);
    const refused = page.waitForResponse((r) => PREVIEW.test(r.url()));
    await a.getByRole("button", { name: "Preview" }).click();
    const res = await refused;
    skipUnless(
      res.ok(),
      `custom announcement text allowed on the platform (preview answered ${res.status()})`,
    );
    await expect(a.getByText("1 recipient")).toBeVisible();
    let before = 0;
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      before = Number((await bell(student).getAttribute("aria-label"))?.match(/\d+/)?.[0] ?? 0);
    });
    await a.getByRole("button", { name: "Send", exact: true }).click();
    await toast(page, /notifications? sent/);
    await asStudent(browser, async (student) => {
      await expect(async () => {
        await open(student, "/notifications", /^Notifications\b/, {
          ...INBOX_GAP,
        });
        await expect(itemButton(student, `E2E delivered ${stamp}`).first()).toBeVisible();
      }).toPass({ timeout: 120_000, intervals: [5_000] });
      await expect(bell(student)).toHaveAccessibleName(
        new RegExp(`^${Math.min(before + 2, 99)}\\+? Notifications$`),
      );
    });
  });

  test(
    "MSG-20 · on a phone Course Email and Announcement stack, Course Email first",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/messages", /^Messages\b/);
      const email = (await emailCard(page).boundingBox())!;
      const announce = (await announceCard(page).boundingBox())!;
      expect(email.y + email.height).toBeLessThanOrEqual(announce.y);
      expect(Math.abs(email.x - announce.x)).toBeLessThanOrEqual(1);
    },
  );
});

test.describe("read notifications", () => {
  test("NOTIF-01 · the bell names and shows the unread count up to 99+, lists items with their age, Mark all as read while any is unread, and No new notifications when empty", async ({
    page,
  }) => {
    await fakeInbox(page, ITEMS);
    await open(page, "/groups", /^Groups\b/);
    await expect(bell(page)).toHaveAccessibleName("2 Notifications");
    await bell(page).click();
    const menu = bellMenu(page);
    await expect(menu.getByText("Notifications", { exact: true })).toBeVisible();
    await expect(menu.getByRole("button", { name: "View all" })).toBeVisible();
    await expect(menu.getByText(`E2E first ${stamp}`)).toBeVisible();
    await expect(menu.getByText(`E2E third ${stamp}`)).toBeVisible();
    await menu.getByRole("button", { name: "Mark all as read" }).click();
    await expect(menu.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
    // The open list hides the page, the bell with it.
    await page.keyboard.press("Escape");
    await expect(bell(page)).toHaveAccessibleName("0 Notifications");

    await page.route(COUNT, (route) => route.fulfill({ json: { count: 150 } }));
    await page.reload();
    await ready(page, /^Groups\b/);
    await expect(bell(page)).toHaveAccessibleName("150 Notifications");
    await expect(bell(page).getByText("99+")).toBeVisible();

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await fakeInbox(page, []);
    await page.reload();
    await ready(page, /^Groups\b/);
    await bell(page).click();
    await expect(bellMenu(page).getByText("No new notifications.")).toBeVisible();
    await page.keyboard.press("Escape");

    // A failed read reads as empty until the SDK release that carries D-123 (T165).
    test.info().annotations.push({ type: "sdk-gap", description: "T165: a failed bell read" });
    await serverError(page, INBOX, "E2E inbox outage");
    await page.reload();
    await ready(page, /^Groups\b/);
    await bell(page).click();
    // The SDK retries a failed read, captioned "Loading notifications...", before it gives up.
    await expect(bellMenu(page).getByText("No new notifications.")).toBeVisible({
      timeout: 60_000,
    });
  });

  test("NOTIF-02 · choosing a bell item opens its page, closes the list and marks it read; View all opens the inbox", async ({
    page,
  }) => {
    const read = await fakeInbox(page, ITEMS);
    await open(page, "/groups", /^Groups\b/);
    await bell(page).click();
    await bellMenu(page).getByText(`E2E second ${stamp}`).click();
    await page.waitForURL((url) => url.pathname.endsWith("/notifications/e2e-2"), {
      timeout: 15_000,
    });
    await expect(bellMenu(page)).toHaveCount(0);
    await expect.poll(() => read.has("e2e-2")).toBe(true);
    await open(page, "/groups", /^Groups\b/);
    await bell(page).click();
    await bellMenu(page).getByRole("button", { name: "View all" }).click();
    await page.waitForURL((url) => /\/notifications\/?$/.test(url.pathname), { timeout: 15_000 });
  });

  test("NOTIF-03 · the inbox heads its title and description over each notification's title, preview, age and unread mark, or No notifications found", async ({
    page,
  }) => {
    await fakeInbox(page, ITEMS);
    await open(page, "/notifications", /^Notifications\b/, {
      ...INBOX_GAP,
    });
    await expect(page.getByText("School events and platform alerts for you")).toBeVisible();
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    const list = inboxList(page);
    await expect(itemButton(page, `E2E first ${stamp}`)).toHaveAccessibleName(
      `Unread: E2E first ${stamp}, Just now`,
    );
    await expect(list.getByText("Line one of the first.")).toBeVisible();
    await expect(itemButton(page, `E2E second ${stamp}`)).toHaveAccessibleName(
      `Unread: E2E second ${stamp}, 3 hours ago`,
    );
    await expect(itemButton(page, `E2E third ${stamp}`)).toHaveAccessibleName(
      `E2E third ${stamp}, Yesterday`,
    );

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await fakeInbox(page, []);
    await setAdminMode(page, false);
    try {
      await expect(list.getByText("No notifications found")).toBeVisible({ timeout: 30_000 });
    } finally {
      await setAdminMode(page, true);
    }

    // A failed read in the SDK's words until the release that carries D-123 (T165).
    test.info().annotations.push({ type: "sdk-gap", description: "T165: the inbox's captions" });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await serverError(page, INBOX, "E2E inbox outage");
    await page.reload();
    await ready(page, /^Notifications\b/);
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    // The SDK retries a failed read before it says so.
    await expect(list.getByText("Error loading notifications")).toBeVisible({ timeout: 60_000 });
    await expect(list.getByText("No notifications found")).toHaveCount(0);
  });

  test("NOTIF-04 · on a desktop the first notification shows in the detail pane unread and choosing one shows it with its date and marks it read; on a phone it opens over the list", async ({
    page,
  }) => {
    const read = await fakeInbox(page, ITEMS);
    await open(page, "/notifications", /^Notifications\b/, {
      ...INBOX_GAP,
    });
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    const pane = details(page);
    await expect(pane.getByRole("heading", { name: `E2E first ${stamp}` })).toBeVisible();
    await expect(pane.getByText("Line one of the first.")).toBeVisible();
    await expect(pane.locator("time")).toHaveText(
      /^[A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d{2} [AP]M$/,
    );
    expect(read.has("e2e-1")).toBe(false);
    await itemButton(page, `E2E second ${stamp}`).click();
    await expect(pane.getByRole("heading", { name: `E2E second ${stamp}` })).toBeVisible();
    await expect.poll(() => read.has("e2e-2")).toBe(true);

    // The phone step, at a phone's width.
    await page.setViewportSize({ width: 412, height: 915 });
    await itemButton(page, `E2E third ${stamp}`).click();
    const over = page.getByRole("dialog", { name: `E2E third ${stamp}` });
    await expect(over).toBeVisible();
    await expect(over.getByText("Third body.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(over).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await fakeInbox(page, []);
    await setAdminMode(page, false);
    try {
      await expect(pane.getByText("Select a notification to view details")).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await setAdminMode(page, true);
    }
  });

  test("NOTIF-05 · an admin in Admin mode has Alerts and New Notification, an empty inbox opens on Alerts, and Escape closes Send New Notification unsent", async ({
    page,
  }) => {
    await fakeInbox(page, []);
    await open(page, "/notifications", /^Notifications\b/, {
      ...INBOX_GAP,
    });
    await expect(page.getByRole("tab", { name: "Alerts tab" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    await expect(page.getByRole("tab", { name: "Inbox tab" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const sent: string[] = [];
    page.on("request", (r) => {
      if (SEND.test(r.url())) sent.push(r.url());
    });
    await page.getByRole("button", { name: "Create new notification" }).click();
    const dialog = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("heading", { name: "Send New Notification" }) });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(sent).toEqual([]);
  });

  test("NOTIF-06 · in User mode, and for a member, only the Inbox shows, and switching mode on the page refreshes it", async ({
    page,
    browser,
  }) => {
    await fakeInbox(page, ITEMS);
    await open(page, "/notifications", /^Notifications\b/, {
      ...INBOX_GAP,
    });
    await expect(page.getByRole("tab", { name: "Alerts tab" })).toBeVisible();
    try {
      await setAdminMode(page, false);
      await expect(page.getByRole("tab", { name: "Inbox tab" })).toBeVisible();
      await expect(page.getByRole("tab", { name: "Alerts tab" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Create new notification" })).toHaveCount(0);
    } finally {
      await setAdminMode(page, true);
    }
    await expect(page.getByRole("tab", { name: "Alerts tab" })).toBeVisible();
    if (!STUDENT) return;
    await asStudent(browser, async (student) => {
      await open(student, "/notifications", /^Notifications\b/, {
        ...INBOX_GAP,
      });
      await expect(student.getByRole("tab", { name: "Inbox tab" })).toBeVisible();
      await expect(student.getByRole("tab", { name: "Alerts tab" })).toHaveCount(0);
    });
  });

  test("NOTIF-07 · /notifications/<id> chooses, shows and marks that one read; an unknown id chooses none, and anything after the id is ignored", async ({
    page,
  }) => {
    const read = await fakeInbox(page, ITEMS);
    const gap = INBOX_GAP;
    await open(page, "/notifications/e2e-2", /^Notifications\b/, gap);
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    await expect(itemButton(page, `E2E second ${stamp}`)).toHaveAttribute("aria-pressed", "true");
    await expect(details(page).getByRole("heading", { name: `E2E second ${stamp}` })).toBeVisible();
    await expect.poll(() => read.has("e2e-2")).toBe(true);

    await open(page, "/notifications/e2e-3/anything/else", /^Notifications\b/, gap);
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    await expect(itemButton(page, `E2E third ${stamp}`)).toHaveAttribute("aria-pressed", "true");

    await open(page, "/notifications/e2e-unknown", /^Notifications\b/, gap);
    await page.getByRole("tab", { name: "Inbox tab" }).click();
    await expect(details(page).getByText("Select a notification to view details")).toBeVisible();
    await expect(inboxList(page).locator('[aria-pressed="true"]')).toHaveCount(0);
    expect(read.has("e2e-1")).toBe(false);
  });
});
