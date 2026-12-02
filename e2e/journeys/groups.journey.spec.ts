import { test, expect } from "@playwright/test";
import { ADMIN, STUDENT, open, pickUser, platformOf, seeded, skipUnless, toast } from "../helpers";

/**
 * Groups journey — DM user groups on the throwaway platform: one group is
 * created, renamed, filled and emptied, announced from, and deleted, in that
 * order (serial: a failed step skips the rest).
 */
const stamp = Date.now().toString(36);
const NAME = `Homeroom ${stamp}`;
let groupId = "";

test.describe("groups journey", () => {
  test("G1 · search finds the seeded cohort group and a nonsense query finds nothing", async ({
    page,
  }) => {
    await open(page, "/groups", /^Groups\b/);
    const search = page.getByRole("searchbox").or(page.getByLabel("Search", { exact: true }));
    await search.fill("E2E Grade cohort");
    await expect(page.getByRole("link", { name: "E2E Grade cohort" })).toBeVisible({
      timeout: 15_000,
    });
    await search.fill(`zz-nobody-${stamp}`);
    await expect(page.getByText("No group matches")).toBeVisible({ timeout: 15_000 });
  });

  test("G7 · the New Group dialog refuses an empty name and Cancel returns to the list", async ({
    page,
  }) => {
    await open(page, "/groups?new=1", { dialog: "New Group" });
    const dialog = page.getByRole("dialog", { name: "New Group" });
    await expect(dialog.getByRole("button", { name: "Create", exact: true })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.waitForURL((url) => !url.searchParams.has("new"), { timeout: 15_000 });
  });

  test.describe.configure({ mode: "serial" });

  test("C6 · a group is created and the app lands on it", async ({ page }) => {
    await open(page, "/groups?new=1", { dialog: "New Group" });
    await page.getByLabel("Name", { exact: true }).fill(NAME);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await page.waitForURL((url) => /\/groups\/\d+/.test(url.pathname), { timeout: 30_000 });
    await expect(
      page.getByRole("heading", { level: 1, name: new RegExp(`^${NAME}\\b`) }),
    ).toBeVisible({ timeout: 15_000 });
    groupId = page.url().match(/\/groups\/(\d+)/)![1];
  });

  test("G2 · Edit renames the group", async ({ page }) => {
    test.skip(!groupId, "C6 did not create the group");
    await open(page, `/groups/${groupId}`, new RegExp(`^${NAME}\\b`));
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Group" });
    await dialog.locator("#group-name").fill(`${NAME} v2`);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Group updated");
    await expect(
      page.getByRole("heading", { level: 1, name: new RegExp(`^${NAME} v2\\b`) }),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("G3 · a member is added from the picker and removed again", async ({ page }) => {
    test.skip(!groupId, "C6 did not create the group");
    test.skip(!STUDENT, "no student account in e2e/.env.development");
    await open(page, `/groups/${groupId}`);
    const panel = page.locator("section").filter({ hasText: "Add a Member" });
    await pickUser(page, panel.getByRole("button", { name: "Pick a member" }), STUDENT);
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(page, /added/);
    const member = page.getByRole("link", { name: new RegExp(STUDENT) });
    await expect(member).toBeVisible({ timeout: 15_000 });
    await page
      .getByRole("listitem")
      .filter({ has: member })
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await toast(page, "Member removed");
    await expect(member).toHaveCount(0);
  });

  test("G4 · Add Many adds the usernames it knows and names the ones it does not", async ({
    page,
  }) => {
    test.skip(!groupId, "C6 did not create the group");
    test.skip(!STUDENT, "no student account in e2e/.env.development");
    await open(page, `/groups/${groupId}`);
    const panel = page.locator("section").filter({ hasText: "Add Many" });
    await panel.getByRole("textbox").fill(`${STUDENT}\nzz-nobody-${stamp}`);
    await panel.getByRole("button", { name: "Add All" }).click();
    await toast(page, "1 member added");
    await toast(page, `Not found: zz-nobody-${stamp}`);
    const member = page.getByRole("link", { name: new RegExp(STUDENT) });
    await expect(member).toBeVisible({ timeout: 15_000 });
    await page
      .getByRole("listitem")
      .filter({ has: member })
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await toast(page, "Member removed");
  });

  test("G5 · Announce opens Messages with the group preselected", async ({ page }) => {
    test.skip(!groupId, "C6 did not create the group");
    await open(page, `/groups/${groupId}`);
    await page.getByRole("button", { name: "Announce" }).click();
    await page.waitForURL((url) => url.searchParams.get("group") === groupId, { timeout: 15_000 });
    await expect(page.locator("#announce-audience")).toContainText("A Group");
    await expect(page.locator("#announce-group")).toContainText(NAME);
  });

  test("G6 · Delete removes the group and the list no longer finds it", async ({ page }) => {
    test.skip(!groupId, "C6 did not create the group");
    await open(page, `/groups/${groupId}`);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await toast(page, "Group deleted");
    await page.waitForURL((url) => /\/groups\/?$/.test(url.pathname), { timeout: 15_000 });
    await page.getByLabel("Search", { exact: true }).fill(NAME);
    await expect(page.getByText("No group matches")).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("groups journey — touch pass", () => {
  const LONG = "W".repeat(255);
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("G8 · with the member read failed, the group page offers no Add, Add All or Remove", async ({
    page,
  }) => {
    const seed = seeded();
    test.skip(!seed, "run the setup project first");
    const id = seed!.cohortGroupId;
    await page.route(new RegExp(`/api/core/user-groups/${id}/\\?include_users=true`), (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { detail: "E2E outage" } })
        : route.abort(),
    );
    await open(page, `/groups/${id}`);
    await expect(page.getByText("E2E outage")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Add a Member" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add All" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);
  });

  test("G9 · a 255-character group name keeps the Delete confirmation's buttons on screen", async ({
    page,
  }) => {
    const id = 987_654_321;
    await page.route(new RegExp(`/api/core/user-groups/${id}/`), (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { id, name: LONG, platform: 1, platform_key: "e2e", description: "", users: [] },
          })
        : route.abort(),
    );
    await open(page, `/groups/${id}`);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    const width = page.viewportSize()!.width;
    for (const name of ["Delete", "Cancel"]) {
      const box = await confirm.getByRole("button", { name, exact: true }).boundingBox();
      expect((box?.x ?? width) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    }
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toHaveCount(0);
  });

  test("G10 · a group's name stops at the platform's 255 characters", async ({ page }) => {
    await open(page, "/groups?new=1", { dialog: "New Group" });
    await expect(page.locator("#group-name")).toHaveAttribute("maxlength", "255");
    await page.keyboard.press("Escape");
  });

  test("G11 · a long group name ends in an ellipsis instead of widening the Groups table", async ({
    page,
  }) => {
    await page.route(/\/api\/core\/user-groups\/\?/, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: {
              count: 1,
              next: null,
              previous: null,
              results: [
                { id: 987_654_321, name: LONG, platform: 1, platform_key: "e2e", description: "" },
              ],
            },
          })
        : route.abort(),
    );
    await open(page, "/groups", /^Groups\b/);
    const table = page.locator("table");
    await expect(table.getByRole("link")).toBeVisible({ timeout: 30_000 });
    expect((await table.boundingBox())?.width ?? Infinity).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
  });
});

test.describe("a group holding someone who has left the platform", () => {
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("GRP-26 · a group holding someone who has left the platform names them when the admin adds a member", async ({
    page,
  }) => {
    const seed = seeded();
    skipUnless(seed, "the seed (the setup project)");
    const id = seed!.cohortGroupId;
    // The DM refuses every change while a member has left: answered here, so nothing is written.
    const writes: string[] = [];
    await page.route(new RegExp(`/api/core/user-groups/${id}/(\\?|$)`), async (route) => {
      if (route.request().method() === "GET") return route.fallback();
      writes.push(route.request().method());
      const left = (route.request().postDataJSON() as { users_to_set: number[] }).users_to_set[0];
      await route.fulfill({
        status: 400,
        json: {
          non_field_errors: [
            `User with ID ${left} does not exist or does not belong to platform ${platformOf(page)}.`,
          ],
        },
      });
    });
    const read = page.waitForResponse(
      (r) =>
        r.request().method() === "GET" &&
        new RegExp(`/api/core/user-groups/${id}/\\?`).test(r.url()),
    );
    await open(page, `/groups/${id}`);
    const users = ((await (await read).json()) as { users?: GroupMember[] }).users ?? [];
    skipUnless(users.length, "a member in the seed's cohort group");
    const first = users[0];
    const name = [first.first_name, first.last_name].filter(Boolean).join(" ") || first.username;
    const panel = page.locator("section").filter({ hasText: "Add a Member" });
    await pickUser(page, panel.getByRole("button", { name: "Pick a member" }), ADMIN);
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await toast(
      page,
      `${name} is no longer on this platform. Remove them from the group, then try again.`,
    );
    expect(writes).toHaveLength(1);
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  });
});

type GroupMember = { id: number; username: string; first_name?: string; last_name?: string };
