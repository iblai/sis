import { test, expect, type Browser, type Locator, type Page, type Route } from "@playwright/test";
import {
  SCHOOL_DATA,
  STUDENT,
  appHost,
  changedMeanwhile,
  editSchoolData,
  goOffline,
  holdBack,
  newerSchoolData,
  open,
  platformOf,
  ready,
  seeded,
  serverError,
  setAdminMode,
  toast,
} from "../helpers";

/**
 * User Story 6 — set up the school: SET-01 to SET-36, as the test admin. A row or field a test adds
 * is named with `stamp` and removed again in a `finally`; School and the GPA scale get back what they
 * held; the seed's rows ("E2E Year", "E2E Term", "E2E Grade") and default fields are never written.
 * What the platform can't produce on demand — a failed read, a newer format, another admin's change,
 * no network, courses placed in a row, names the first SIS stored — is simulated (FR-053), and so are
 * the cohort groups and the field import and export, so none of them is left on the platform.
 */
const stamp = Date.now().toString(36);
const seed = seeded();
const MEMBER_STATE = "playwright/.auth/member-chromium.json";
const NO_STUDENT = "the student account in e2e/.env.development (PLAYWRIGHT_MEMBER_*)";
const cmdK = process.platform === "darwin" ? "Meta+k" : "Control+k";
const FIELDS = /\/demographics\/fields\/(\?|$)/;
const GROUPS = /\/api\/core\/user-groups\//;
const CONFLICT = "Someone else changed this list meanwhile — reload and try again.";
const EMPTY = "Nothing here yet — add a row.";
const NEWER = "The school data on this platform is in a newer format than this app understands.";
const DEFAULTS = [
  "Student ID",
  "Grade Level",
  "Enrollment Status",
  "Homeroom",
  "Guardian Name",
  "Guardian Relationship",
  "Guardian Phone",
  "Guardian Email",
  "Emergency Contact Name",
  "Emergency Contact Phone",
  "Medical Notes",
  "Country of Residence",
];

type Sis = Parameters<Parameters<typeof editSchoolData>[1]>[0];

/**
 * The school data simulated: reads answer the platform's with `edit` applied (`undefined` is a
 * platform without any) and this page's saves on top, a list replacing a list as the platform's
 * merge does; a save is kept here and never sent. Returns the saves.
 */
async function simulate(page: Page, edit: (sis: Sis) => Sis | undefined = (sis) => sis) {
  const saves: Sis[] = [];
  await editSchoolData(
    page,
    (sis) => (saves.length ? Object.assign({ ...edit(sis) }, ...saves) : edit(sis)) as Sis,
  );
  await page.route(SCHOOL_DATA, (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    saves.push(route.request().postDataJSON().metadata.sis);
    return route.fulfill({ json: {} });
  });
  return saves;
}

/** A Setup card or list, by its heading. */
const section = (page: Page, heading: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: heading, exact: true }) });
/** An open tab's panel. */
const panel = (page: Page, tab: string) => page.getByRole("tabpanel", { name: tab });
/** A list row by its name, which its Remove button carries. */
const rowNamed = (page: Page, name: string) =>
  page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: `Remove ${name}`, exact: true }) });
/** What a list says under a row: the row after it. */
const saidUnder = (cell: Locator) => cell.locator("xpath=ancestor::tr[1]/following-sibling::tr[1]");
/** A GPA-scale row, with what is said beside it. */
const letterRow = (page: Page, n: number) =>
  page.getByLabel(`Letter ${n}`, { exact: true }).locator("xpath=../..");
const schoolSave = (page: Page) =>
  panel(page, "School").getByRole("button", { name: "Save", exact: true });
/** The values of a list's `column`, in the order shown. */
const cellValues = (list: Locator, column: string) =>
  list
    .getByLabel(new RegExp(`^${column} \\d+$`))
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));

/** Adds a row to a list and returns its number, which names its cells ("Start 3"). */
async function addRow(list: Locator) {
  // A tab just chosen may still be hidden, and a hidden row's button doesn't count.
  await expect(list).toBeVisible();
  const removes = list.getByRole("button", { name: /^Remove / });
  const n = (await removes.count()) + 1;
  await list.getByRole("button", { name: "Add Row" }).click();
  await expect(removes).toHaveCount(n);
  return n;
}

/** Opens `tab` afresh, removes the rows named `names` still in `list` and saves it (FR-052). */
async function removeRows(page: Page, tab: string, list: Locator, names: string[]) {
  await page.goto(`${appHost}/setup?tab=${tab}`);
  await ready(page, /^Setup\b/);
  let removed = false;
  for (const name of names) {
    const remove = list.getByRole("button", { name: `Remove ${name}`, exact: true });
    if (!(await remove.count())) continue;
    await remove.click();
    removed = true;
  }
  if (!removed) return;
  await list.getByRole("button", { name: "Save", exact: true }).click();
  await toast(page, "Saved");
}

/** The options a select offers, in order. */
async function options(page: Page, trigger: Locator) {
  await trigger.click();
  const listed = page.getByRole("listbox").getByRole("option");
  await expect(listed.first()).toBeVisible();
  const texts = (await listed.allTextContents()).map((text) => text.trim());
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  return texts;
}

/** Each name is listed, in this order. */
function expectOrder(list: string[], ...names: string[]) {
  const at = names.map((name) => list.indexOf(name));
  expect(
    at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1])),
    `${names.join(" < ")} in ${list.join(", ")}`,
  ).toBe(true);
}

/** A page signed in as the test student, closed afterwards. */
async function asStudent(browser: Browser, use: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: MEMBER_STATE });
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

const fieldsTab = (page: Page) => panel(page, "Student Fields");
const addForm = (page: Page) => fieldsTab(page).locator("form");
const fieldRow = (page: Page, name: string) =>
  fieldsTab(page).getByRole("row").filter({ hasText: name });

/** Adds a text field through the Add form. */
async function addField(page: Page, name: string) {
  await addForm(page).getByLabel("Name", { exact: true }).fill(name);
  await addForm(page).getByRole("button", { name: "Add Field" }).click();
  await toast(page, `Field “${name}” added`);
}

/** Deletes the field listed as `name`, if it still is (FR-052). */
async function deleteField(page: Page, name: string) {
  // A test's held route would hold the delete too.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto(`${appHost}/setup?tab=fields`);
  await ready(page, /^Setup\b/);
  const row = fieldRow(page, name);
  if (!(await row.count())) return;
  await row.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await toast(page, "Field deleted");
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("set up the school — the page and its tabs", () => {
  test("SET-01 · Setup opens on School under the platform from its sidebar row below a divider, the palette and home's Set Up the School", async ({
    page,
  }) => {
    const landed = async () => {
      const home = `/platform/${encodeURIComponent(platformOf(page))}`;
      await page.waitForURL((url) => url.pathname === `${home}/setup` && !url.search, {
        timeout: 15_000,
      });
      await ready(page, /^Setup\b/);
      await expect(page.getByRole("tab", { name: "School", selected: true })).toBeVisible();
      const trail = page.getByRole("navigation", { name: "Breadcrumb" });
      await expect(trail.getByRole("link").first()).toHaveAttribute(
        "href",
        new RegExp(`${home}/?$`),
      );
      await expect(trail.locator("[aria-current='page']")).toHaveText("Setup");
    };
    await open(page, "/groups", /^Groups\b/);
    const bar = page.locator('[data-slot="sidebar"]').first();
    const setup = bar.getByRole("link", { name: "Setup", exact: true });
    const above = (await bar.getByRole("link", { name: "Messages", exact: true }).boundingBox())!.y;
    const below = (await setup.boundingBox())!.y;
    const dividers = await bar
      .locator('[role="separator"]')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    expect(
      dividers.some((y) => y > above && y < below),
      "a divider above Setup",
    ).toBe(true);
    await setup.click();
    await landed();
    await open(page, "/groups", /^Groups\b/);
    await page.keyboard.press(cmdK);
    await page
      .getByRole("dialog")
      .filter({ has: page.locator("[cmdk-input]") })
      .getByRole("option", { name: "Setup", exact: true })
      .click();
    await landed();
    // Home offers it while the platform has no school data.
    await simulate(page, () => undefined);
    await open(page, "", /^Home\b/);
    await page.getByRole("link", { name: "Set Up the School", exact: true }).first().click();
    await landed();
  });

  test("SET-02 · ?tab= opens each tab and an unknown one School; a chosen tab writes the address without a reload, offline too, a reload keeps it, and the tab list never widens the page", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    for (const [key, label] of [
      ["school", "School"],
      ["terms", "Year & Terms"],
      ["levels", "Grade Levels"],
      ["periods", "Periods"],
      ["rooms", "Rooms"],
      ["subjects", "Subjects"],
      ["fields", "Student Fields"],
      ["nonsense", "School"],
    ] as const) {
      await open(page, `/setup?tab=${key}`, /^Setup\b/);
      await expect(page.getByRole("tab", { name: label, selected: true })).toBeVisible();
      const [scroll, client] = await page
        .getByRole("tablist")
        .evaluate((el) => [el.scrollWidth, document.documentElement.clientWidth]);
      expect(scroll, `${label}: the tab list is wider than the page`).toBeLessThanOrEqual(client);
    }
    // School holds both cards under one Save; Year & Terms puts School Years above Terms.
    await open(page, "/setup", /^Setup\b/);
    const school = panel(page, "School");
    for (const heading of ["School", "GPA Scale"])
      await expect(school.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(school.getByRole("button", { name: "Save", exact: true })).toHaveCount(1);
    await page.evaluate(() => ((window as unknown as { e2eSamePage: boolean }).e2eSamePage = true));
    await page.getByRole("tab", { name: "Year & Terms" }).click();
    await expect(page).toHaveURL(/[?&]tab=terms(&|$)/);
    const years = (await section(page, "School Years").boundingBox())!.y;
    expect(years).toBeLessThan((await section(page, "Terms").boundingBox())!.y);
    const reconnect = await goOffline(page);
    try {
      await page.getByRole("tab", { name: "Rooms" }).click();
      await expect(page.getByRole("tab", { name: "Rooms", selected: true })).toBeVisible();
      await expect(page).toHaveURL(/[?&]tab=rooms(&|$)/);
    } finally {
      await reconnect();
    }
    expect(
      await page.evaluate(() => (window as unknown as { e2eSamePage?: boolean }).e2eSamePage),
    ).toBe(true);
    await page.reload();
    await expect(page.getByRole("tab", { name: "Rooms", selected: true })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("SET-03 · unsaved changes survive a tab switch and the save of the other list on the tab", async ({
    page,
  }) => {
    const saves = await simulate(page);
    let reads = 0;
    page.on("response", (res) => {
      if (SCHOOL_DATA.test(res.url()) && res.request().method() === "GET") reads += 1;
    });
    await open(page, "/setup?tab=terms", /^Setup\b/);
    const years = section(page, "School Years");
    const terms = section(page, "Terms");
    const unsaved = `E2E Unsaved Year ${stamp}`;
    const cell = years.getByLabel(`Year ${await addRow(years)}`, { exact: true });
    await cell.fill(unsaved);
    await page.getByRole("tab", { name: "Rooms" }).click();
    await page.getByRole("tab", { name: "Year & Terms" }).click();
    await expect(cell).toHaveValue(unsaved);
    const t = await addRow(terms);
    await terms.getByLabel(`Term ${t}`, { exact: true }).fill(`E2E Term ${stamp}`);
    await terms.getByLabel(`Start ${t}`, { exact: true }).fill("2099-03-01");
    await terms.getByLabel(`End ${t}`, { exact: true }).fill("2099-04-30");
    const before = reads;
    await terms.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    // The save read the school data again and refetched it after: the unsaved year outlives both.
    await expect.poll(() => reads).toBeGreaterThanOrEqual(before + 2);
    await page.waitForTimeout(500);
    await expect(cell).toHaveValue(unsaved);
    expect(saves.map((sis) => Object.keys(sis).sort())).toEqual([["terms", "version"]]);
  });

  test("SET-04 · an admin in User mode, or a member, lands on home from Setup and finds it in neither the sidebar nor the palette", async ({
    page,
    browser,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    const shut = async (p: Page) => {
      const bar = p.locator('[data-slot="sidebar"]').first();
      await expect(bar.getByRole("link", { name: "Courses", exact: true })).toBeVisible();
      await expect(bar.getByRole("link", { name: "Setup", exact: true })).toHaveCount(0);
      await p.keyboard.press(cmdK);
      const palette = p.getByRole("dialog").filter({ has: p.locator("[cmdk-input]") });
      await expect(palette.getByRole("option", { name: "Courses", exact: true })).toBeVisible();
      await expect(palette.getByRole("option", { name: "Setup", exact: true })).toHaveCount(0);
      await p.keyboard.press("Escape");
      // Its address sends them home too.
      const home = `/platform/${encodeURIComponent(platformOf(p))}`;
      await p.goto(`${appHost}${home}/setup`);
      await p.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, { timeout: 30_000 });
    };
    await open(page, "/setup", /^Setup\b/);
    try {
      await setAdminMode(page, false);
      const home = `/platform/${encodeURIComponent(platformOf(page))}`;
      await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === home, {
        timeout: 15_000,
      });
      await shut(page);
    } finally {
      await page.keyboard.press("Escape");
      await setAdminMode(page, true);
    }
    await asStudent(browser, async (student) => {
      await open(student, "", /^Home\b/);
      await shut(student);
    });
  });

  test("SET-05 · the loading indicator shows until the school data answers, then Setup, its where-tip and its description", async ({
    page,
  }) => {
    let release!: () => void;
    const answered = new Promise<void>((resolve) => (release = resolve));
    await page.route(SCHOOL_DATA, async (route) => {
      await answered;
      await route.fallback().catch(() => {});
    });
    await page.goto(`${appHost}/setup`);
    await expect(page.getByRole("status", { name: "Loading…" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Setup\b/ })).toHaveCount(0);
    release();
    await ready(page, /^Setup\b/);
    await expect(
      page.getByRole("button", { name: "Where does this come from?" }).first(),
    ).toHaveAccessibleDescription(
      "Everything here is typed in: years and terms, grade levels, periods, rooms, subjects and the record fields. Nothing comes from another app.",
    );
    await expect(
      page.getByText(
        "The school’s own data: years and terms, grade levels, periods, rooms, subjects, and the student record",
      ),
    ).toBeVisible();
  });

  test("SET-06 · unreadable school data says why with Try Again, and a newer format says so on Setup and home, with no tabs and nothing written", async ({
    page,
  }) => {
    await serverError(page, SCHOOL_DATA, "E2E school data outage");
    await open(page, "/setup", /^Setup\b/);
    await expect(page.getByText("Couldn’t load this")).toBeVisible();
    await expect(page.getByText("E2E school data outage")).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Try Again" }).click();
    await expect(page.getByRole("tab", { name: "School", selected: true })).toBeVisible({
      timeout: 60_000,
    });
    const writes: string[] = [];
    page.on("request", (req) => {
      if (SCHOOL_DATA.test(req.url()) && req.method() !== "GET") writes.push(req.method());
    });
    await newerSchoolData(page);
    await open(page, "/setup", /^Setup\b/);
    await expect(page.getByText(NEWER)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try Again" })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    await open(page, "", /^Home\b/);
    await expect(page.getByText(NEWER)).toBeVisible();
    expect(writes).toEqual([]);
  });

  test("SET-07 · a new platform shows every list empty across its width, School empty and the default GPA scale, which the first School save stores", async ({
    page,
  }) => {
    const saves = await simulate(page, () => undefined);
    await open(page, "/setup", /^Setup\b/);
    for (const id of ["address", "phone", "timezone"])
      await expect(page.locator(`#school-${id}`)).toHaveValue("");
    for (const [i, [letter, points]] of [
      ["A", "4"],
      ["B", "3"],
      ["C", "2"],
      ["D", "1"],
      ["F", "0"],
    ].entries()) {
      await expect(page.getByLabel(`Letter ${i + 1}`, { exact: true })).toHaveValue(letter);
      await expect(page.getByLabel(`Points ${i + 1}`, { exact: true })).toHaveValue(points);
    }
    await expect(page.getByLabel("Letter 6", { exact: true })).toHaveCount(0);
    // Years, Terms, Grade Levels, Periods, Rooms and Subjects, each across every column.
    const empty = page.getByText(EMPTY, { exact: true });
    await expect(empty).toHaveCount(6);
    expect(
      await empty.evaluateAll((cells) =>
        cells.every(
          (td) =>
            (td as HTMLTableCellElement).colSpan ===
            td.closest("table")!.querySelectorAll("thead th").length,
        ),
      ),
    ).toBe(true);
    await page.getByRole("tab", { name: "Rooms" }).click();
    await expect(panel(page, "Rooms").getByText(EMPTY, { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "School" }).click();
    await page.locator("#school-address").fill(`E2E address ${stamp}`);
    await schoolSave(page).click();
    await toast(page, "Saved");
    expect(saves.at(-1)).toMatchObject({
      school: { address: `E2E address ${stamp}` },
      gpaScale: { A: 4, B: 3, C: 2, D: 1, F: 0 },
    });
  });
});

test.describe("set up the school — School and the GPA scale", () => {
  test("SET-08 · School holds Address, Phone and Time Zone as free text under a hint that promises no more", async ({
    page,
  }) => {
    await open(page, "/setup", /^Setup\b/);
    const school = section(page, "School");
    await expect(
      school.getByText("The school’s address, phone and time zone, kept with the school data.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(school.getByRole("textbox")).toHaveCount(3);
    // Free text: anything typed stays as typed and asks for nothing more (nothing is saved).
    for (const [label, text] of [
      ["Address", "Building B, 2nd floor — east door"],
      ["Phone", "ext. 12 (front desk)"],
      ["Time Zone", "Europe/Paris, CET"],
    ] as const) {
      const field = school.getByLabel(label, { exact: true });
      await field.fill(text);
      await expect(field).toHaveValue(text);
    }
    await expect(schoolSave(page)).toBeEnabled();
  });

  test("SET-09 · a School or GPA change enables Save; a save survives a reload and a cleared value stays cleared; another admin's change meanwhile is refused, nothing saved, the changes kept", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, "/setup", /^Setup\b/);
    const field = (id: string) => page.locator(`#school-${id}`);
    const ids = ["address", "phone", "timezone"];
    const save = schoolSave(page);
    const before: Record<string, string> = {};
    for (const id of ids) before[id] = await field(id).inputValue();
    await expect(save).toBeDisabled();
    const points = page.getByLabel("Points 1", { exact: true });
    const stored = await points.inputValue();
    await points.fill(stored === "1" ? "2" : "1");
    await expect(save).toBeEnabled();
    await points.fill(stored);
    await expect(save).toBeDisabled();
    try {
      for (const id of ids) await field(id).fill(`E2E ${id} ${stamp}`);
      await expect(save).toBeEnabled();
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      for (const id of ids) await expect(field(id)).toHaveValue(`E2E ${id} ${stamp}`);
      await field("phone").fill("");
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      await expect(field("phone")).toHaveValue("");
    } finally {
      for (const id of ids) await field(id).fill(before[id]);
      if (await save.isEnabled()) {
        await save.click();
        await toast(page, "Saved");
      }
    }
    // Another admin saved School meanwhile (simulated): nothing is sent, and Reload shows theirs.
    const theirs = `E2E other admin ${stamp}`;
    const saves = await simulate(page);
    const other = await changedMeanwhile(page, SCHOOL_DATA, (json) => {
      const metadata = json.metadata as { sis: Sis };
      const school = { ...(metadata.sis.school as object), address: theirs };
      return { ...json, metadata: { ...metadata, sis: { ...metadata.sis, school } } };
    });
    await field("address").fill(`E2E mine ${stamp}`);
    other.arm();
    await save.click();
    await toast(page, "Someone else changed the school details meanwhile — reload and try again.");
    expect(saves).toEqual([]);
    await expect(field("address")).toHaveValue(`E2E mine ${stamp}`);
    await page.getByRole("button", { name: "Reload", exact: true }).click();
    await expect(field("address")).toHaveValue(theirs);
  });

  test("SET-10 · the GPA scale lists each letter with its points and Remove, and Add Letter takes points to two decimals up to 100", async ({
    page,
  }) => {
    await open(page, "/setup", /^Setup\b/);
    const gpa = section(page, "GPA Scale");
    await expect(
      gpa.getByText("Points per letter grade, used for the term GPA.", { exact: true }),
    ).toBeVisible();
    const letters = gpa.getByLabel(/^Letter \d+$/);
    const n = await letters.count();
    expect(n).toBeGreaterThan(0);
    await expect(gpa.getByLabel(/^Points \d+$/)).toHaveCount(n);
    await expect(gpa.getByRole("button", { name: /^Remove / })).toHaveCount(n);
    await gpa.getByRole("button", { name: "Add Letter" }).click();
    await expect(gpa.getByLabel(`Points ${n + 1}`, { exact: true })).toHaveValue("0");
    await expect(
      gpa.getByRole("button", { name: `Remove Letter ${n + 1}`, exact: true }),
    ).toBeVisible();
    const letter = `Q${stamp}`.toUpperCase();
    await gpa.getByLabel(`Letter ${n + 1}`, { exact: true }).fill(letter);
    for (const value of ["100", "87.25"]) {
      await gpa.getByLabel(`Points ${n + 1}`, { exact: true }).fill(value);
      await expect(letterRow(page, n + 1).getByText(/^GPA points/)).toHaveCount(0);
      await expect(schoolSave(page)).toBeEnabled();
    }
    await gpa.getByRole("button", { name: `Remove ${letter}`, exact: true }).click();
    await expect(letters).toHaveCount(n);
    await expect(schoolSave(page)).toBeDisabled();
  });

  test("SET-11 · an invalid GPA scale keeps Save unavailable and names each problem beside its row", async ({
    page,
  }) => {
    const saves = await simulate(page);
    await open(page, "/setup", /^Setup\b/);
    const gpa = section(page, "GPA Scale");
    const n = await gpa.getByLabel(/^Letter \d+$/).count();
    const first = await gpa.getByLabel("Letter 1", { exact: true }).inputValue();
    const rows = [
      ["", "1", "Every row on the GPA scale needs a letter."],
      [first.toLowerCase(), "1", "Each letter can appear only once on the GPA scale."],
      [`X${stamp}`, "101", "GPA points run from 0 to 100."],
      [`Y${stamp}`, "1.255", "GPA points take at most two decimals."],
    ];
    for (const [i, [letter, points]] of rows.entries()) {
      await gpa.getByRole("button", { name: "Add Letter" }).click();
      await gpa.getByLabel(`Letter ${n + i + 1}`, { exact: true }).fill(letter);
      await gpa.getByLabel(`Points ${n + i + 1}`, { exact: true }).fill(points);
    }
    for (const [i, [, , problem]] of rows.entries())
      await expect(letterRow(page, n + i + 1)).toContainText(problem);
    await expect(schoolSave(page)).toBeDisabled();
    // With every letter gone the scale itself is the problem.
    const removes = gpa.getByRole("button", { name: /^Remove / });
    while (await removes.count()) await removes.first().click();
    await expect(
      gpa.getByText("Keep at least one letter on the GPA scale.", { exact: true }),
    ).toBeVisible();
    await expect(schoolSave(page)).toBeDisabled();
    expect(saves).toEqual([]);
  });

  test("SET-12 · a saved scale keeps its letters trimmed and in capitals, and a removed letter stays gone after a reload", async ({
    page,
  }) => {
    const letter = `Z${stamp}`.toUpperCase();
    const remove = page.getByRole("button", { name: `Remove ${letter}`, exact: true });
    const save = schoolSave(page);
    await open(page, "/setup", /^Setup\b/);
    try {
      const gpa = section(page, "GPA Scale");
      const n = (await gpa.getByLabel(/^Letter \d+$/).count()) + 1;
      await gpa.getByRole("button", { name: "Add Letter" }).click();
      await gpa.getByLabel(`Letter ${n}`, { exact: true }).fill(`  ${letter.toLowerCase()}  `);
      await gpa.getByLabel(`Points ${n}`, { exact: true }).fill("0.5");
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      // Found by its Remove button: the platform keeps no order among the letters.
      const mine = remove.locator("xpath=..");
      await expect(mine.getByLabel(/^Letter \d+$/)).toHaveValue(letter);
      await expect(mine.getByLabel(/^Points \d+$/)).toHaveValue("0.5");
      await remove.click();
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      await expect(gpa.getByLabel(/^Letter \d+$/)).toHaveCount(n - 1);
      await expect(remove).toHaveCount(0);
    } finally {
      await page.reload();
      await ready(page, /^Setup\b/);
      if (await remove.count()) {
        await remove.click();
        await save.click();
        await toast(page, "Saved");
      }
    }
  });
});

test.describe("set up the school — years, terms, levels, periods, rooms and subjects", () => {
  test("SET-13 · a school year with its dates saves, survives a reload and is removed, and every list keeps the order it was added in, in Setup and its selects", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const name = `E2E Year ${stamp}`;
    await open(page, "/setup?tab=terms", /^Setup\b/);
    const years = section(page, "School Years");
    const terms = section(page, "Terms");
    await expect(years.getByText("A school year holds its terms.", { exact: true })).toBeVisible();
    try {
      const n = await addRow(years);
      await years.getByLabel(`Year ${n}`, { exact: true }).fill(name);
      await years.getByLabel(`Start ${n}`, { exact: true }).fill("2098-09-01");
      await years.getByLabel(`End ${n}`, { exact: true }).fill("2099-06-30");
      await years.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      // Added last, listed last: here and in a term's Year.
      expect((await cellValues(years, "Year")).at(-1)).toBe(name);
      await expect(years.getByLabel(`Start ${n}`, { exact: true })).toHaveValue("2098-09-01");
      await expect(years.getByLabel(`End ${n}`, { exact: true })).toHaveValue("2099-06-30");
      expect((await options(page, terms.getByLabel("Year 1", { exact: true }))).at(-1)).toBe(name);
      await years.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
      await years.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
    } finally {
      await removeRows(page, "terms", years, [name]);
    }
    // Stored Zulu before Alpha (simulated), every list and select keeps that order, not the alphabet's.
    const zulu = (kind: string) => `E2E Zulu ${kind} ${stamp}`;
    const alpha = (kind: string) => `E2E Alpha ${kind} ${stamp}`;
    await simulate(page, (sis) => {
      const add = (list: string, row: (name: (kind: string) => string, i: number) => object) => [
        ...((sis[list] as object[] | undefined) ?? []),
        ...[zulu, alpha].map(row),
      ];
      return {
        ...sis,
        years: add("years", (named, i) => ({
          id: `e2e-year-${i}-${stamp}`,
          name: named("Year"),
          start: "2099-01-01",
          end: "2099-12-31",
        })),
        terms: add("terms", (named, i) => ({
          id: `e2e-term-${i}-${stamp}`,
          yearId: `e2e-year-0-${stamp}`,
          name: named("Term"),
          start: "2099-02-01",
          end: "2099-03-01",
        })),
        periods: add("periods", (named, i) => ({
          id: `e2e-period-${i}-${stamp}`,
          name: named("Period"),
          startTime: "08:00",
          endTime: "09:00",
        })),
        rooms: add("rooms", (named, i) => ({ id: `e2e-room-${i}-${stamp}`, name: named("Room") })),
        subjects: add("subjects", (named, i) => ({
          id: `e2e-subject-${i}-${stamp}`,
          name: named("Subject"),
        })),
      };
    });
    await open(page, "/setup?tab=terms", /^Setup\b/);
    expectOrder(await cellValues(years, "Year"), zulu("Year"), alpha("Year"));
    expectOrder(await cellValues(terms, "Term"), zulu("Term"), alpha("Term"));
    expectOrder(
      await options(page, terms.getByLabel("Year 1", { exact: true })),
      zulu("Year"),
      alpha("Year"),
    );
    for (const [tab, column] of [
      ["Periods", "Period"],
      ["Rooms", "Room"],
      ["Subjects", "Subject"],
    ] as const) {
      await page.getByRole("tab", { name: tab }).click();
      await expect(panel(page, tab)).toBeVisible();
      expectOrder(await cellValues(panel(page, tab), column), zulu(column), alpha(column));
    }
    await open(page, "/courses", /^Courses\b/);
    for (const column of ["Term", "Subject"])
      expectOrder(
        await options(page, page.getByRole("combobox", { name: column, exact: true })),
        zulu(column),
        alpha(column),
      );
  });

  test("SET-14 · a year that terms belong to, saved or not, can't be removed and says why", async ({
    page,
  }) => {
    const lone = `E2E Lone Year ${stamp}`;
    const saves = await simulate(page, (sis) => ({
      ...sis,
      years: [
        ...((sis.years as object[] | undefined) ?? []),
        { id: `e2e-lone-${stamp}`, name: lone, start: "2099-01-01", end: "2099-12-31" },
      ],
    }));
    await open(page, "/setup?tab=terms", /^Setup\b/);
    const years = section(page, "School Years");
    const terms = section(page, "Terms");
    const refused = (name: string) =>
      `Terms still belong to “${name}”: move them to another year or remove them first.`;
    // The seed's term belongs to E2E Year.
    await years.getByRole("button", { name: "Remove E2E Year", exact: true }).click();
    await toast(page, refused("E2E Year"));
    await expect(rowNamed(page, "E2E Year")).toBeVisible();
    // A term not saved yet holds its year as well.
    const n = await addRow(terms);
    await terms.getByLabel(`Year ${n}`, { exact: true }).click();
    await page.getByRole("listbox").getByRole("option", { name: lone, exact: true }).click();
    await years.getByRole("button", { name: `Remove ${lone}`, exact: true }).click();
    await toast(page, refused(lone));
    await expect(rowNamed(page, lone)).toBeVisible();
    await expect(years.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    expect(saves).toEqual([]);
  });

  test("SET-15 · a term picks a saved year, the first by default and never None, may fall outside it and overlap another, and saves, survives a reload and is removed", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const name = `E2E Term ${stamp}`;
    const unsaved = `E2E Unsaved Year ${stamp}`;
    await open(page, "/setup?tab=terms", /^Setup\b/);
    const years = section(page, "School Years");
    const terms = section(page, "Terms");
    await expect(
      terms.getByText("Terms belong to a year; a course is one run for one term.", { exact: true }),
    ).toBeVisible();
    try {
      const y = await addRow(years);
      await years.getByLabel(`Year ${y}`, { exact: true }).fill(unsaved);
      const n = await addRow(terms);
      const year = terms.getByLabel(`Year ${n}`, { exact: true });
      await expect(year).toContainText(
        await years.getByLabel("Year 1", { exact: true }).inputValue(),
      );
      const offered = await options(page, year);
      expect(offered).toContain("E2E Year");
      expect(offered).not.toContain(unsaved);
      expect(offered).not.toContain("None");
      await year.click();
      await page
        .getByRole("listbox")
        .getByRole("option", { name: "E2E Year", exact: true })
        .click();
      await years.getByRole("button", { name: `Remove ${unsaved}`, exact: true }).click();
      // Before E2E Year starts and across E2E Term: neither is a problem.
      await terms.getByLabel(`Term ${n}`, { exact: true }).fill(name);
      await terms.getByLabel(`Start ${n}`, { exact: true }).fill("2098-12-01");
      await terms.getByLabel(`End ${n}`, { exact: true }).fill("2099-03-31");
      await terms.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      await expect(rowNamed(page, name).getByRole("combobox")).toContainText("E2E Year");
      await expect(rowNamed(page, name).getByLabel(/^Start \d+$/)).toHaveValue("2098-12-01");
      await terms.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
      await terms.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
    } finally {
      await removeRows(page, "terms", terms, [name]);
    }
  });

  test("SET-16 · a year, term or period that ends before it starts says so and keeps Save unavailable; the same day or time is fine", async ({
    page,
  }) => {
    const saves = await simulate(page);
    await open(page, "/setup?tab=terms", /^Setup\b/);
    for (const [tab, list, column, from, to, later, earlier] of [
      [
        "Year & Terms",
        section(page, "School Years"),
        "Year",
        "Start",
        "End",
        "2099-06-30",
        "2099-01-01",
      ],
      ["Year & Terms", section(page, "Terms"), "Term", "Start", "End", "2099-06-30", "2099-01-01"],
      ["Periods", panel(page, "Periods"), "Period", "Starts", "Ends", "14:00", "09:00"],
    ] as const) {
      await page.getByRole("tab", { name: tab }).click();
      const name = `E2E Backwards ${column} ${stamp}`;
      const n = await addRow(list);
      const said = list.getByText(`“${name}” ends before it starts.`, { exact: true });
      const save = list.getByRole("button", { name: "Save", exact: true });
      await list.getByLabel(`${column} ${n}`, { exact: true }).fill(name);
      await list.getByLabel(`${from} ${n}`, { exact: true }).fill(later);
      await list.getByLabel(`${to} ${n}`, { exact: true }).fill(earlier);
      await expect(said).toBeVisible();
      await expect(save).toBeDisabled();
      await list.getByLabel(`${to} ${n}`, { exact: true }).fill(later);
      await expect(said).toHaveCount(0);
      await expect(save).toBeEnabled();
    }
    expect(saves).toEqual([]);
  });

  test("SET-17 · removing a term, period, room or subject that courses use names them under the list at once, and once saved they stay listed with — for it", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    test.setTimeout(150_000);
    const course = seed!.courseId;
    const named = (kind: string) => `E2E Placed ${kind} ${stamp}`;
    const id = (kind: string) => `e2e-placed-${kind.toLowerCase()}-${stamp}`;
    // The seeded course placed in a row of each list, and four more courses under the subject.
    await simulate(page, (sis) => {
      const list = (key: string) => (sis[key] as { id: string }[] | undefined) ?? [];
      const sections = sis.sections ?? [];
      return {
        ...sis,
        terms: [
          ...list("terms"),
          {
            id: id("Term"),
            yearId: list("years")[0]?.id,
            name: named("Term"),
            start: "2099-02-01",
            end: "2099-03-01",
          },
        ],
        periods: [
          ...list("periods"),
          { id: id("Period"), name: named("Period"), startTime: "08:00", endTime: "08:45" },
        ],
        rooms: [...list("rooms"), { id: id("Room"), name: named("Room") }],
        subjects: [...list("subjects"), { id: id("Subject"), name: named("Subject") }],
        sections: [
          ...sections.filter((s) => s.courseId !== course),
          {
            ...sections.find((s) => s.courseId === course),
            courseId: course,
            termId: id("Term"),
            periodId: id("Period"),
            roomId: id("Room"),
            subjectId: id("Subject"),
          },
          ...["Biology", "Chemistry", "Drama", "Economics"].map((number) => ({
            courseId: `course-v1:E2E+${number}+2099`,
            subjectId: id("Subject"),
          })),
        ],
      };
    });
    await open(page, "/setup?tab=terms", /^Setup\b/);
    for (const [tab, kind] of [
      ["Year & Terms", "Term"],
      ["Periods", "Period"],
      ["Rooms", "Room"],
    ] as const) {
      await page.getByRole("tab", { name: tab }).click();
      await panel(page, tab)
        .getByRole("button", { name: `Remove ${named(kind)}`, exact: true })
        .click();
      await expect(
        panel(page, tab).getByText(`${seed!.courseName} uses “${named(kind)}”.`, { exact: true }),
      ).toBeVisible();
    }
    await page.getByRole("tab", { name: "Subjects" }).click();
    const subjects = panel(page, "Subjects");
    await subjects.getByRole("button", { name: `Remove ${named("Subject")}`, exact: true }).click();
    await expect(
      subjects.getByText(
        `${seed!.courseName}, Biology and 3 more courses use “${named("Subject")}”.`,
        { exact: true },
      ),
    ).toBeVisible();
    // Said at once: nothing to confirm first.
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await subjects.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    await open(page, "/courses", /^Courses\b/);
    const row = page.getByRole("row").filter({ hasText: seed!.courseName }).first();
    await expect(row.getByRole("cell").nth(1)).toHaveText(named("Term"));
    await expect(row.getByRole("cell").nth(2)).toHaveText("—");
  });

  test("SET-18 · a grade level has Level, Order and its cohort group's link or Create Cohort Group, one header per column", async ({
    page,
  }) => {
    test.skip(!seed, "run the setup project first");
    await open(page, "/setup?tab=levels", /^Setup\b/);
    const levels = panel(page, "Grade Levels");
    await expect(
      levels.getByText(
        "Each level can have a cohort group; a student’s record moves them between groups.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(levels.getByRole("columnheader")).toHaveText([/^Level\b/, "Order", ""]);
    const grade = rowNamed(page, "E2E Grade");
    await expect(grade.getByLabel(/^Level \d+$/)).toHaveValue("E2E Grade");
    await expect(grade.getByLabel(/^Order \d+$/)).toHaveValue("999");
    await expect(grade.getByRole("link")).toHaveAttribute(
      "href",
      new RegExp(`/groups/${seed!.cohortGroupId}$`),
    );
    await expect(grade.getByRole("link")).toHaveText(/\S/);
    const n = await addRow(levels);
    await expect(levels.getByLabel(`Order ${n}`, { exact: true })).toBeVisible();
    await expect(
      rowNamed(page, String(n)).getByRole("button", { name: "Create Cohort Group" }),
    ).toBeVisible();
  });

  test("SET-19 · Create Cohort Group makes and links “<level> cohort” in one step, refuses a taken name or other unsaved changes before sending, and undoes a failed link", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const level = `E2E Level ${stamp}`;
    const taken = `E2E Taken ${stamp}`;
    const cohort = `${level} cohort`;
    const saves = await simulate(page, (sis) => ({
      ...sis,
      gradeLevels: [
        ...((sis.gradeLevels as object[] | undefined) ?? []),
        { id: `e2e-level-${stamp}`, name: level, order: 990 },
        { id: `e2e-taken-${stamp}`, name: taken, order: 991 },
      ],
    }));
    // The platform's groups, simulated: one holding the taken name, the new one, its removal.
    const sent: string[] = [];
    let deleteFails = false;
    await page.route(GROUPS, (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const name = url.searchParams.get("name");
      if (req.method() === "GET" && name !== null) {
        const results = name.startsWith(taken) ? [{ id: 990002, name: name.toLowerCase() }] : [];
        return route.fulfill({
          json: { count: results.length, next: null, previous: null, results },
        });
      }
      if (req.method() === "GET" && url.pathname.endsWith("/990001/"))
        return route.fulfill({ json: { id: 990001, name: cohort } });
      if (req.method() === "POST") {
        sent.push("POST");
        return route.fulfill({ status: 201, json: { id: 990001, name: cohort } });
      }
      if (req.method() === "DELETE") {
        sent.push(`DELETE ${url.pathname.split("/").at(-2)}`);
        return deleteFails
          ? route.fulfill({ status: 500, json: { detail: "E2E group outage" } })
          : route.fulfill({ status: 204, body: "" });
      }
      return route.fallback();
    });
    await open(page, "/setup?tab=levels", /^Setup\b/);
    const create = (name: string) =>
      rowNamed(page, name).getByRole("button", { name: "Create Cohort Group" });
    // A name another group has, in any case, is refused before anything is sent (D-114).
    await create(taken).click();
    await toast(page, `A group named “${taken} cohort” already exists.`);
    // Another unsaved change in the list is to be saved first.
    const order = rowNamed(page, taken).getByLabel(/^Order \d+$/);
    await order.fill("992");
    await create(level).click();
    await toast(page, "Save the list’s other changes first.");
    await order.fill("991");
    expect(sent).toEqual([]);
    // A failed link deletes the new group again; when that fails too, it says the group is left.
    const failSave = (route: Route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.fallback();
    await page.route(SCHOOL_DATA, failSave);
    await create(level).click();
    await expect.poll(() => sent).toEqual(["POST", "DELETE 990001"]);
    await expect(create(level)).toBeVisible();
    deleteFails = true;
    await create(level).click();
    await toast(page, new RegExp(`“${cohort}”.*Groups.*unlinked`));
    await expect(create(level)).toBeVisible();
    await page.unroute(SCHOOL_DATA, failSave);
    sent.length = 0;
    // Made and linked in one click, with no Save of its own.
    await create(level).click();
    await toast(page, `Group “${cohort}” created and linked to ${level}.`);
    expect(sent).toEqual(["POST"]);
    expect(saves.at(-1)?.gradeLevels).toContainEqual(
      expect.objectContaining({ name: level, groupId: 990001 }),
    );
    await expect(rowNamed(page, level).getByRole("link", { name: cohort })).toHaveAttribute(
      "href",
      /\/groups\/990001$/,
    );
  });

  test("SET-20 · removing a level with a cohort group says the group stays, and removing or renaming a level says students' records keep it", async ({
    page,
  }) => {
    const saves = await simulate(page);
    const keep = "Students holding “E2E Grade” keep it on their records until it is changed there.";
    await open(page, "/setup?tab=levels", /^Setup\b/);
    const levels = panel(page, "Grade Levels");
    await levels.getByRole("button", { name: "Remove E2E Grade", exact: true }).click();
    await expect(
      levels.getByText(
        "The cohort group of “E2E Grade” stays on the platform: delete it under Groups if nobody needs it.",
      ),
    ).toBeVisible();
    await expect(levels.getByText(keep)).toBeVisible();
    await page.reload();
    await ready(page, /^Setup\b/);
    await rowNamed(page, "E2E Grade")
      .getByLabel(/^Level \d+$/)
      .fill(`E2E Grade ${stamp}`);
    await expect(levels.getByText(keep)).toBeVisible();
    expect(saves).toEqual([]);
  });

  test("SET-21 · levels list by order, a blank one first and equal ones as added, keep saving after a reload, and the other grade-level choices follow", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const [a, b, c] = ["A", "B", "C"].map((x) => `E2E Level ${x} ${stamp}`);
    const renamed = `${c} renamed`;
    const levels = panel(page, "Grade Levels");
    const save = levels.getByRole("button", { name: "Save", exact: true });
    await open(page, "/setup?tab=levels", /^Setup\b/);
    try {
      for (const [name, order] of [
        [a, "902"],
        [b, ""],
        [c, "902"],
      ]) {
        const n = await addRow(levels);
        await levels.getByLabel(`Level ${n}`, { exact: true }).fill(name);
        await levels.getByLabel(`Order ${n}`, { exact: true }).fill(order);
      }
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      expectOrder(await cellValues(levels, "Level"), b, a, c, "E2E Grade");
      // A moves after C, so the list is stored out of its order, and it keeps saving.
      await rowNamed(page, a)
        .getByLabel(/^Order \d+$/)
        .fill("904");
      await save.click();
      await toast(page, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      expectOrder(await cellValues(levels, "Level"), b, c, a);
      await rowNamed(page, c)
        .getByLabel(/^Level \d+$/)
        .fill(renamed);
      await save.click();
      await toast(page, "Saved");
      await open(page, "/courses", /^Courses\b/);
      expectOrder(
        await options(page, page.getByRole("combobox", { name: "Grade Level", exact: true })),
        b,
        renamed,
        a,
      );
    } finally {
      await removeRows(page, "levels", levels, [a, b, c, renamed]);
    }
  });

  test("SET-22 · a period, a room and a subject each save, survive a reload and are removed, and a room's capacity is a whole number from 1 to 100,000", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const lists = [
      [
        "periods",
        "Periods",
        "The bell schedule: a course meets in one period.",
        { Period: `E2E Period ${stamp}`, Starts: "08:00", Ends: "08:45" },
      ],
      ["rooms", "Rooms", "Where courses meet.", { Room: `E2E Room ${stamp}`, Capacity: "30" }],
      [
        "subjects",
        "Subjects",
        "Subjects a course is filed under.",
        { Subject: `E2E Subject ${stamp}` },
      ],
    ] as const;
    await open(page, "/setup?tab=periods", /^Setup\b/);
    try {
      for (const [, tab, hint, cells] of lists) {
        await page.getByRole("tab", { name: tab }).click();
        const list = panel(page, tab);
        await expect(list.getByText(hint, { exact: true })).toBeVisible();
        const n = await addRow(list);
        for (const [column, value] of Object.entries(cells))
          await list.getByLabel(`${column} ${n}`, { exact: true }).fill(value);
        if (tab === "Rooms") {
          const capacity = list.getByLabel(`Capacity ${n}`, { exact: true });
          const said = saidUnder(capacity);
          for (const wrong of ["0", "-5", "2.5", "100001"]) {
            await capacity.fill(wrong);
            await expect(said).toHaveText("Capacity takes a whole number from 1 to 100,000.");
            await expect(list.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
          }
          await capacity.fill("100000");
          await expect(list.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
          await capacity.fill("30");
        }
        await list.getByRole("button", { name: "Save", exact: true }).click();
        await toast(page, "Saved");
      }
      await page.reload();
      await ready(page, /^Setup\b/);
      for (const [, tab, , cells] of lists) {
        await page.getByRole("tab", { name: tab }).click();
        const [name, ...rest] = Object.values(cells);
        for (const [i, value] of rest.entries())
          await expect(
            rowNamed(page, name)
              .getByRole("cell")
              .nth(i + 1)
              .locator("input"),
          ).toHaveValue(value);
        await panel(page, tab)
          .getByRole("button", { name: `Remove ${name}`, exact: true })
          .click();
        await panel(page, tab).getByRole("button", { name: "Save", exact: true }).click();
        await toast(page, "Saved");
      }
    } finally {
      for (const [key, tab, , cells] of lists)
        await removeRows(page, key, panel(page, tab), [Object.values(cells)[0]]);
    }
  });

  test("SET-23 · Save is available only for a changed list with its required cells filled and no problem; a blank row added and removed, or a Remove not saved, changes nothing", async ({
    page,
  }) => {
    const kept = `E2E Kept Subject ${stamp}`;
    const saves = await simulate(page, (sis) => ({
      ...sis,
      subjects: [
        ...((sis.subjects as object[] | undefined) ?? []),
        { id: `e2e-kept-${stamp}`, name: kept },
      ],
    }));
    await open(page, "/setup?tab=subjects", /^Setup\b/);
    const subjects = panel(page, "Subjects");
    const save = subjects.getByRole("button", { name: "Save", exact: true });
    await expect(save).toBeDisabled();
    const n = await addRow(subjects);
    const cell = subjects.getByLabel(`Subject ${n}`, { exact: true });
    await expect(saidUnder(cell)).toHaveText("Subject is required.");
    await expect(save).toBeDisabled();
    await cell.fill(`E2E Subject ${stamp}`);
    await expect(save).toBeEnabled();
    await cell.fill("");
    await expect(save).toBeDisabled();
    await subjects.getByRole("button", { name: `Remove ${n}`, exact: true }).click();
    await expect(save).toBeDisabled();
    await subjects.getByRole("button", { name: `Remove ${kept}`, exact: true }).click();
    await expect(rowNamed(page, kept)).toHaveCount(0);
    await expect(save).toBeEnabled();
    await page.reload();
    await ready(page, /^Setup\b/);
    await expect(rowNamed(page, kept)).toBeVisible();
    expect(saves).toEqual([]);
  });

  test("SET-24 · each problem is named under its row — blank, repeated in any case or year, over 100 characters — cells are sent trimmed, and stored problems show as the list opens", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const long = `E2E ${"x".repeat(97)}`;
    const elsewhere = `E2E Other Year ${stamp}`;
    const stored = {
      first: `E2E Mathematics ${stamp}`,
      again: `e2e mathematics ${stamp}`,
      long: `E2E ${"m".repeat(97)}`,
    };
    const saves = await simulate(page, (sis) => ({
      ...sis,
      years: [
        ...((sis.years as object[] | undefined) ?? []),
        { id: `e2e-elsewhere-${stamp}`, name: elsewhere, start: "2099-01-01", end: "2099-12-31" },
      ],
      subjects: [
        ...((sis.subjects as object[] | undefined) ?? []),
        ...Object.values(stored).map((name, i) => ({ id: `e2e-stored-${i}-${stamp}`, name })),
      ],
    }));
    // Stored that way by the first SIS: the problems show as the list opens, Save waits for fixes.
    await open(page, "/setup?tab=subjects", /^Setup\b/);
    const subjects = panel(page, "Subjects");
    const subjectSave = subjects.getByRole("button", { name: "Save", exact: true });
    await expect(
      subjects.getByText(`“${stored.again}” is already in this list.`, { exact: true }),
    ).toBeVisible();
    await expect(
      subjects.getByText(`“${stored.long}” is longer than 100 characters.`, { exact: true }),
    ).toBeVisible();
    await expect(subjectSave).toBeDisabled();
    await rowNamed(page, stored.again)
      .getByLabel(/^Subject \d+$/)
      .fill(`E2E Physics ${stamp}`);
    await expect(subjectSave).toBeDisabled();
    await rowNamed(page, stored.long)
      .getByLabel(/^Subject \d+$/)
      .fill(`E2E Chemistry ${stamp}`);
    await expect(subjectSave).toBeEnabled();
    // Several problems at once, each under its row; what is saved goes out trimmed.
    await page.getByRole("tab", { name: "Rooms" }).click();
    const rooms = panel(page, "Rooms");
    const typed: [string, string | null][] = [
      ["", "Room is required."],
      [`  E2E Hall ${stamp}  `, null],
      [`e2e hall ${stamp}`, `“e2e hall ${stamp}” is already in this list.`],
      [long, `“${long}” is longer than 100 characters.`],
    ];
    const at: number[] = [];
    for (const [name] of typed) {
      const n = await addRow(rooms);
      at.push(n);
      await rooms.getByLabel(`Room ${n}`, { exact: true }).fill(name);
    }
    for (const [i, [, problem]] of typed.entries())
      if (problem)
        await expect(saidUnder(rooms.getByLabel(`Room ${at[i]}`, { exact: true }))).toHaveText(
          problem,
        );
    await expect(rooms.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    for (const name of [String(at[0]), `e2e hall ${stamp}`, long])
      await rooms.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
    await rooms.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Saved");
    expect(saves.at(-1)?.rooms).toContainEqual(
      expect.objectContaining({ name: `E2E Hall ${stamp}` }),
    );
    // A term's name counts across every year.
    await page.getByRole("tab", { name: "Year & Terms" }).click();
    const terms = section(page, "Terms");
    const n = await addRow(terms);
    await terms.getByLabel(`Year ${n}`, { exact: true }).click();
    await page.getByRole("listbox").getByRole("option", { name: elsewhere, exact: true }).click();
    await terms.getByLabel(`Term ${n}`, { exact: true }).fill("e2e term");
    await expect(saidUnder(terms.getByLabel(`Term ${n}`, { exact: true }))).toContainText(
      "“e2e term” is already in this list.",
    );
  });

  test("SET-25 · a list another admin changed meanwhile refuses the save, sends nothing, keeps the changes, and Reload shows theirs", async ({
    page,
  }) => {
    const mine = `E2E My Room ${stamp}`;
    const theirs = `E2E Their Room ${stamp}`;
    const saves = await simulate(page);
    const other = await changedMeanwhile(page, SCHOOL_DATA, (json) => {
      const metadata = json.metadata as { sis: Sis };
      const rooms = [
        ...((metadata.sis.rooms as object[] | undefined) ?? []),
        { id: `e2e-theirs-${stamp}`, name: theirs },
      ];
      return { ...json, metadata: { ...metadata, sis: { ...metadata.sis, rooms } } };
    });
    await open(page, "/setup?tab=rooms", /^Setup\b/);
    const rooms = panel(page, "Rooms");
    const cell = rooms.getByLabel(`Room ${await addRow(rooms)}`, { exact: true });
    await cell.fill(mine);
    other.arm();
    await rooms.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, CONFLICT);
    expect(saves).toEqual([]);
    await expect(cell).toHaveValue(mine);
    await rooms.getByRole("button", { name: "Reload", exact: true }).click();
    // Reload drops unsaved changes, so it asks first (SHELL-38).
    await page
      .getByRole("alertdialog", { name: "Leave without saving?" })
      .getByRole("button", { name: "Leave", exact: true })
      .click();
    await expect(rowNamed(page, theirs)).toBeVisible();
    await expect(rowNamed(page, mine)).toHaveCount(0);
  });

  test("SET-26 · two admins saving different lists both keep their saves", async ({
    page,
    context,
  }) => {
    test.setTimeout(150_000);
    const room = `E2E Room ${stamp}`;
    const subject = `E2E Subject ${stamp}`;
    const other = await context.newPage();
    try {
      await open(page, "/setup?tab=rooms", /^Setup\b/);
      await open(other, "/setup?tab=subjects", /^Setup\b/);
      const rooms = panel(page, "Rooms");
      const subjects = panel(other, "Subjects");
      await rooms.getByLabel(`Room ${await addRow(rooms)}`, { exact: true }).fill(room);
      await subjects.getByLabel(`Subject ${await addRow(subjects)}`, { exact: true }).fill(subject);
      await rooms.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Saved");
      await subjects.getByRole("button", { name: "Save", exact: true }).click();
      await toast(other, "Saved");
      await page.reload();
      await ready(page, /^Setup\b/);
      await expect(rowNamed(page, room)).toBeVisible();
      await page.getByRole("tab", { name: "Subjects" }).click();
      await expect(rowNamed(page, subject)).toBeVisible();
    } finally {
      await other.close();
      await removeRows(page, "rooms", panel(page, "Rooms"), [room]);
      await removeRows(page, "subjects", panel(page, "Subjects"), [subject]);
    }
  });

  test("SET-27 · with no network a save says No connection to the server. and keeps the changes for another try", async ({
    page,
  }) => {
    await open(page, "/setup?tab=subjects", /^Setup\b/);
    const subjects = panel(page, "Subjects");
    const cell = subjects.getByLabel(`Subject ${await addRow(subjects)}`, { exact: true });
    await cell.fill(`E2E Offline Subject ${stamp}`);
    const reconnect = await goOffline(page);
    try {
      await subjects.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "No connection to the server.");
      await expect(cell).toHaveValue(`E2E Offline Subject ${stamp}`);
      await expect(subjects.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    } finally {
      await reconnect();
    }
  });
});

test.describe("set up the school — Student Fields", () => {
  test("SET-28 · Student Fields heads a table of Name, Key, Type, Choices, Required, Active and Delete in display order, the types in words, No fields yet when empty, the reason when unreadable", async ({
    page,
  }) => {
    const field = (slug: string, name: string, display_order: number) => ({
      slug,
      name,
      field_type: "text",
      required: false,
      active: true,
      display_order,
    });
    let answer: unknown = [
      field("e2e_third", "E2E Third", 3),
      field("e2e_first", "E2E First", 1),
      field("e2e_second", "E2E Second", 2),
    ];
    await page.route(FIELDS, (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: answer }) : route.fallback(),
    );
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const fields = fieldsTab(page);
    await expect(
      fields.getByText("The fields of the student record. Seed the defaults, or add your own.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(fields.getByRole("columnheader")).toHaveText([
      "Name",
      "Key",
      "Type",
      "Choices",
      "Required",
      "Active",
      "",
    ]);
    await expect(fields.locator("tbody tr td:first-child")).toHaveText([
      "E2E First",
      "E2E Second",
      "E2E Third",
    ]);
    await expect(fields.getByRole("button", { name: "Delete" })).toHaveCount(3);
    await expect(fieldRow(page, "E2E First")).toContainText("Text");
    expect(await options(page, addForm(page).getByRole("combobox", { name: "Type" }))).toEqual([
      "Text",
      "Number",
      "Date",
      "Choice List",
      "Checkbox",
    ]);
    answer = [];
    await page.reload();
    await ready(page, /^Setup\b/);
    await expect(fields.getByText("No fields yet.", { exact: true })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await serverError(page, FIELDS, "E2E fields outage");
    await page.reload();
    await ready(page, /^Setup\b/);
    await expect(fields.getByText("Couldn’t load this")).toBeVisible();
    await expect(fields.getByText("E2E fields outage")).toBeVisible();
  });

  test("SET-29 · Required and Active save at once, wait while in flight, stay as they were when refused, hold after a reload, and reach the student record", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    test.setTimeout(180_000);
    const name = `E2E Toggle ${stamp}`;
    const slug = `e2e_toggle_${stamp}`;
    const url = new RegExp(`/demographics/fields/${slug}/$`);
    const record = `/students/${encodeURIComponent(STUDENT)}?tab=record`;
    const required = fieldsTab(page).getByRole("checkbox", { name: `Required · ${name}` });
    const active = fieldsTab(page).getByRole("checkbox", { name: `Active · ${name}` });
    await open(page, "/setup?tab=fields", /^Setup\b/);
    try {
      await addField(page, name);
      // In flight the box waits, so a second click sends nothing (FR-063).
      const patches: string[] = [];
      page.on("request", (req) => {
        if (req.method() === "PATCH" && url.test(req.url())) patches.push(req.url());
      });
      const release = await holdBack(page, url);
      await required.click();
      await expect(required).toBeDisabled();
      release();
      await expect(required).toBeChecked();
      await expect(required).toBeEnabled();
      expect(patches).toHaveLength(1);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      // A refusal leaves the box as it was, with the reason.
      await page.route(url, (route) =>
        route.fulfill({ status: 400, json: { detail: "E2E refused the change" } }),
      );
      await active.click();
      await toast(page, "E2E refused the change");
      await expect(active).toBeChecked();
      await page.unrouteAll({ behavior: "ignoreErrors" });
      // Required marks the field on the record, and the record's Save names it, sending nothing.
      await open(page, record);
      await expect(page.locator(`label[for="custom-${slug}"]`)).toContainText("*");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, `${name} is required.`);
      // Active off takes it off the record; both hold after a reload.
      await open(page, "/setup?tab=fields", /^Setup\b/);
      await active.click();
      await expect(active).not.toBeChecked();
      await page.reload();
      await ready(page, /^Setup\b/);
      await expect(required).toBeChecked();
      await expect(active).not.toBeChecked();
      await open(page, record);
      await expect(page.locator("#custom-homeroom")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(`#custom-${slug}`)).toHaveCount(0);
    } finally {
      await deleteField(page, name);
    }
  });

  test("SET-30 · Delete asks “Delete <name>?” saying stored values go with it, keeps the dialog open on a failure, and deletes a default field too", async ({
    page,
  }) => {
    const name = `E2E Delete ${stamp}`;
    const ONE_FIELD = /\/demographics\/fields\/[^/]+\/$/;
    await open(page, "/setup?tab=fields", /^Setup\b/);
    try {
      await addField(page, name);
      await fieldRow(page, name).getByRole("button", { name: "Delete" }).click();
      const dialog = page.getByRole("alertdialog", { name: `Delete “${name}”?` });
      await expect(dialog).toContainText(
        "Every student’s value for this field is deleted with it, and adding the field again doesn’t bring them back.",
      );
      const failing = (route: Route) =>
        route.request().method() === "DELETE"
          ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
          : route.fallback();
      await page.route(ONE_FIELD, failing);
      await dialog.getByRole("button", { name: "Delete" }).click();
      await toast(page, "E2E outage");
      await expect(dialog).toBeVisible();
      await page.unroute(ONE_FIELD, failing);
      await dialog.getByRole("button", { name: "Delete" }).click();
      await toast(page, "Field deleted");
      await expect(dialog).toHaveCount(0);
      await expect(fieldRow(page, name)).toHaveCount(0);
      // A default field may go too (simulated: Homeroom stays on the platform).
      const deleted: string[] = [];
      await page.route(/\/demographics\/fields\/homeroom\/$/, (route) => {
        deleted.push(route.request().method());
        return route.fulfill({ status: 204, body: "" });
      });
      await fieldRow(page, "Homeroom").getByRole("button", { name: "Delete" }).click();
      await page
        .getByRole("alertdialog", { name: "Delete “Homeroom”?" })
        .getByRole("button", { name: "Delete" })
        .click();
      await toast(page, "Field deleted");
      expect(deleted).toEqual(["DELETE"]);
    } finally {
      await deleteField(page, name);
    }
  });

  test("SET-31 · the Key follows the Name without accents, a typed Key keeps one underscore between words, and Add Field adds a choice list with its choices", async ({
    page,
  }) => {
    const name = `E2E Préférence ${stamp}`;
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const form = addForm(page);
    const key = form.getByLabel("Key", { exact: true });
    await form.getByLabel("Name", { exact: true }).fill("Préférence");
    await expect(key).toHaveAttribute("placeholder", "preference");
    await key.pressSequentially("__my__key");
    await expect(key).toHaveValue("my_key");
    await key.fill("");
    try {
      await form.getByLabel("Name", { exact: true }).fill(name);
      await expect(key).toHaveAttribute("placeholder", `e2e_preference_${stamp}`);
      await expect(form.getByPlaceholder("Comma-separated choices")).toHaveCount(0);
      await form.getByRole("combobox", { name: "Type" }).click();
      await page
        .getByRole("listbox")
        .getByRole("option", { name: "Choice List", exact: true })
        .click();
      await form.getByPlaceholder("Comma-separated choices").fill("North, South");
      await form.getByRole("checkbox", { name: "Required" }).click();
      await form.getByRole("button", { name: "Add Field" }).click();
      await toast(page, `Field “${name}” added`);
      const row = fieldRow(page, name);
      await expect(row).toContainText(`e2e_preference_${stamp}`);
      await expect(row).toContainText("Choice List");
      await expect(row).toContainText("North, South");
      await expect(row.getByRole("checkbox", { name: `Required · ${name}` })).toBeChecked();
    } finally {
      await deleteField(page, name);
    }
  });

  test("SET-32 · a name that gives no key asks for one, and a taken key or name is refused before anything is sent", async ({
    page,
  }) => {
    const posts: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && FIELDS.test(req.url())) posts.push(req.url());
    });
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const form = addForm(page);
    const add = form.getByRole("button", { name: "Add Field" });
    await form.getByLabel("Name", { exact: true }).fill("学生编号");
    await expect(
      form.getByText("Type a key: this name gives none.", { exact: true }),
    ).toBeVisible();
    await expect(add).toBeDisabled();
    await form.getByLabel("Key", { exact: true }).fill("student_id");
    await expect(
      form.getByText("A field with the key “student_id” already exists.", { exact: true }),
    ).toBeVisible();
    await expect(add).toBeDisabled();
    await form.getByLabel("Key", { exact: true }).fill(`e2e_unique_${stamp}`);
    await form.getByLabel("Name", { exact: true }).fill("homeroom");
    await expect(
      form.getByText("A field named “homeroom” already exists.", { exact: true }),
    ).toBeVisible();
    await expect(add).toBeDisabled();
    await form.getByLabel("Name", { exact: true }).press("Enter");
    expect(posts).toEqual([]);
  });

  test("SET-33 · after creation only Required and Active change, and a field deleted and added again starts empty, its values gone with it", async ({
    page,
  }) => {
    test.skip(!STUDENT, NO_STUDENT);
    test.setTimeout(180_000);
    const name = `E2E Keep ${stamp}`;
    const input = page.locator(`#custom-e2e_keep_${stamp}`);
    const record = `/students/${encodeURIComponent(STUDENT)}?tab=record`;
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const id = fieldRow(page, "Student ID");
    await expect(id.getByRole("checkbox")).toHaveCount(2);
    await expect(id.getByRole("button")).toHaveCount(1);
    const table = fieldsTab(page).getByRole("table");
    await expect(table.getByRole("textbox")).toHaveCount(0);
    await expect(table.getByRole("combobox")).toHaveCount(0);
    try {
      await addField(page, name);
      await open(page, record);
      await input.fill(`kept ${stamp}`);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await toast(page, "Record saved");
      await open(page, "/setup?tab=fields", /^Setup\b/);
      await fieldRow(page, name).getByRole("button", { name: "Delete" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await toast(page, "Field deleted");
      await addField(page, name);
      await open(page, record);
      // The platform deleted the stored value with the field, as the dialog says (D-129).
      await expect(input).toHaveValue("");
    } finally {
      try {
        // The record's value goes first, while the field still shows it.
        await page.goto(`${appHost}${record}`);
        await expect(page.locator("#custom-homeroom")).toBeVisible({ timeout: 60_000 });
        if ((await input.count()) && (await input.inputValue())) {
          await input.fill("");
          await page.getByRole("button", { name: "Save", exact: true }).click();
          await toast(page, "Record saved");
        }
      } finally {
        await deleteField(page, name);
      }
    }
  });

  test("SET-34 · Seed Defaults adds the missing defaults in order, Grade Level with Setup's levels or none, or says every default exists", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const fields = fieldsTab(page);
    const seedDefaults = fields.getByRole("button", { name: "Seed Defaults" });
    await seedDefaults.click();
    await toast(page, "Every default field already exists");
    expectOrder(
      (await fields.locator("tbody tr td:first-child").allTextContents()).map((s) => s.trim()),
      ...DEFAULTS,
    );
    for (const [i, name] of DEFAULTS.entries()) {
      const required = fieldRow(page, name).getByRole("checkbox").first();
      if (i < 3) await expect(required).toBeChecked();
      else {
        await expect(required).not.toBeChecked();
        await expect(fieldRow(page, name)).toContainText("Text");
      }
    }
    await expect(fieldRow(page, "Student ID")).toContainText("Text");
    await expect(fieldRow(page, "Grade Level")).toContainText("Choice List");
    await expect(fieldRow(page, "Enrollment Status")).toContainText(
      /active, withdrawn, graduated, transferred/i,
    );
    // Missing ones are added in order, Grade Level offering Setup's levels (simulated).
    let levels = [
      { id: "e2e-level-1", name: "E2E Alpha Level", order: 1 },
      { id: "e2e-level-2", name: "E2E Beta Level", order: 2 },
    ];
    await simulate(page, (sis) => ({ ...sis, gradeLevels: levels }));
    const created: { slug: string; choices?: string[] }[] = [];
    await page.route(FIELDS, async (route) => {
      const req = route.request();
      if (req.method() === "POST") {
        created.push(req.postDataJSON());
        return route.fulfill({ status: 201, json: req.postDataJSON() });
      }
      const res = await route.fetch();
      const body = await res.json();
      const list: { slug: string }[] = Array.isArray(body) ? body : (body.results ?? []);
      return route.fulfill({
        response: res,
        json: list.filter((f) => !["grade_level", "homeroom"].includes(f.slug)),
      });
    });
    await page.reload();
    await ready(page, /^Setup\b/);
    await seedDefaults.click();
    await toast(page, "2 fields added");
    expect(created.map((f) => f.slug)).toEqual(["grade_level", "homeroom"]);
    expect(created[0].choices).toEqual(["E2E Alpha Level", "E2E Beta Level"]);
    // With no grade level yet, Grade Level starts with no choices.
    levels = [];
    await page.reload();
    await ready(page, /^Setup\b/);
    await seedDefaults.click();
    await toast(page, "2 fields added");
    expect(created[2]).toMatchObject({ slug: "grade_level", choices: [] });
  });

  test("SET-35 · Export downloads student-fields.csv, and Import adds a CSV or JSON file's fields, the same file again too, or says why it was refused", async ({
    page,
  }) => {
    await page.route(/\/demographics\/fields\/export\//, (route) =>
      route.fulfill({ contentType: "text/csv", body: "slug,name,field_type\n" }),
    );
    const imports: string[] = [];
    let refusal = "";
    let refusedRows: { index: number; slug?: string; error: string }[] = [];
    await page.route(/\/demographics\/fields\/import\//, (route) => {
      imports.push(route.request().method());
      if (refusal) return route.fulfill({ status: 400, json: { detail: refusal } });
      // The platform answers 207 when it refused some rows, 201 when it took them all.
      return route.fulfill({
        status: refusedRows.length ? 207 : 201,
        json: { created: 1, updated: 0, errors: refusedRows },
      });
    });
    await open(page, "/setup?tab=fields", /^Setup\b/);
    const download = page.waitForEvent("download");
    await fieldsTab(page).getByRole("button", { name: "Export", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("student-fields.csv");
    const file = fieldsTab(page).getByLabel("Import", { exact: true });
    const csv = {
      name: "fields.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(`slug,name,field_type\ne2e_import_${stamp},E2E Import ${stamp},text\n`),
    };
    const json = {
      name: "fields.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify([
          { slug: `e2e_import_${stamp}`, name: `E2E Import ${stamp}`, field_type: "text" },
        ]),
      ),
    };
    for (const chosen of [csv, csv, json]) {
      await file.setInputFiles(chosen);
      await toast(page, "Fields imported");
    }
    expect(imports).toEqual(["POST", "POST", "POST"]);
    refusal = "E2E unknown field type";
    await file.setInputFiles(csv);
    await toast(page, "E2E unknown field type");
    // Rows the platform refuses are named beside Import, rows counted from 1 without the header,
    // with what it added and updated, and no "Fields imported" (D-145).
    refusal = "";
    refusedRows = [
      { index: 1, slug: `e2e_colour_${stamp}`, error: "Invalid field_type: colour" },
      { index: 2, error: "slug is required" },
    ];
    await file.setInputFiles(csv);
    const result = fieldsTab(page)
      .getByRole("status")
      .filter({ hasText: "Row 2: “colour” isn’t a field type." });
    await expect(result).toBeVisible();
    await expect(result).toContainText("1 field added, 0 updated.");
    await expect(result).toContainText("Row 3: a field needs a key.");
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "Fields imported" }),
    ).toHaveCount(0);
    // The next import starts over.
    refusedRows = [];
    await file.setInputFiles(csv);
    await toast(page, "Fields imported");
    await expect(result).toHaveCount(0);
  });

  test(
    "SET-36 · on a phone the tabs wrap, a list scrolls inside its frame and the Add form stacks",
    { tag: "@phone" },
    async ({ page }) => {
      await open(page, "/setup?tab=terms", /^Setup\b/);
      const tabs = page.getByRole("tablist").getByRole("tab");
      expect((await tabs.last().boundingBox())!.y, "the tabs wrap").toBeGreaterThan(
        (await tabs.first().boundingBox())!.y,
      );
      // Terms is wider than a phone: its frame scrolls, the page doesn't (open() checks that).
      const frame = section(page, "Terms").getByRole("table").locator("xpath=..");
      const { scroll, width } = await frame.evaluate((el) => ({
        scroll: el.scrollWidth,
        width: el.clientWidth,
      }));
      expect(scroll).toBeGreaterThan(width);
      await open(page, "/setup?tab=fields", /^Setup\b/);
      const form = addForm(page);
      const name = (await form.getByLabel("Name", { exact: true }).boundingBox())!;
      const key = (await form.getByLabel("Key", { exact: true }).boundingBox())!;
      expect(key.y, "the Key sits under the Name").toBeGreaterThanOrEqual(name.y + name.height);
      expect(Math.round(key.x)).toBe(Math.round(name.x));
    },
  );
});
