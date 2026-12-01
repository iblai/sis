import { afterAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { check, main, MIN_PER_KLOC, SPEC, THRESHOLD } from "../e2e/gate.mjs";

/**
 * e2e/gate.mjs (`pnpm e2e:gate`) is the journey gate: every journey ID in the spec has exactly one
 * test titled "<ID> · …" (or one NAT check in the shell scripts), nothing else is titled, every
 * page and route is visited, and the journeys reach the threshold. Each case is a fixture tree.
 */
const roots: string[] = [];
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

function tree(files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "journey-gate-"));
  roots.push(root);
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

const journeys = (...ids: string[]) =>
  ids.map((id, i) => `${i + 1}. **${id}** — Given someone, then something happens.\n`).join("");

// Two journeys, both tested; a dynamic platform page under a layout, reached through an index file.
const passing = {
  [SPEC]: journeys("HOME-01", "NAT-01"),
  "app/page.tsx": 'import { Home } from "@/components/home";\nexport default Home;\n',
  "components/home.tsx": "export const Home = () => null;\n",
  "app/platform/[tenantKey]/layout.tsx": "export default function L() { return null; }\n",
  "app/platform/[tenantKey]/students/[username]/page.tsx":
    'import { name } from "../shared";\nexport default () => name;\n',
  "app/platform/[tenantKey]/students/shared/index.ts": 'export const name = "x";\n',
  "e2e/journeys/home.journey.spec.ts": [
    'test("HOME-01 · home renders", async ({ page }) => {',
    '  await open(page, "");',
    "  await open(page, `/students/${username}`);",
    "});",
    "",
  ].join("\n"),
  // The same check in the Linux and the Windows script is one test.
  "scripts/shell-test.sh": 'echo "NAT-01 · the shell launches"\n',
  "scripts/shell-test.ps1": 'Write-Host "NAT-01 · the shell launches"\n',
};

describe("pnpm e2e:gate", () => {
  it("passes a tree where every journey has one test and every route is visited", () => {
    const r = check(tree(passing));
    expect(r.errors).toEqual([]);
    expect(r.tested).toBe(2);
    expect(r.pagesVisited).toBe(r.pages);
    expect(r.percent).toBe(100);
  });

  it("names a journey with no test", () => {
    const r = check(tree({ ...passing, [SPEC]: journeys("HOME-01", "NAT-01", "HOME-02") }));
    expect(r.errors).toEqual(["HOME-02 has no test"]);
  });

  it("refuses a journey with two tests", () => {
    const r = check(
      tree({
        ...passing,
        "e2e/journeys/more.journey.spec.ts": "test('HOME-01 · again', () => {});\n",
      }),
    );
    expect(r.errors).toEqual([
      expect.stringMatching(/^HOME-01 has 2 tests \(e2e\/journeys\/\w+\.journey\.spec\.ts, /),
    ]);
  });

  it("refuses a test or a check that names no journey of the spec", () => {
    const r = check(
      tree({
        ...passing,
        "e2e/journeys/more.journey.spec.ts":
          "test('HOME-09 · not in the spec', () => {});\ntest(`home renders`, () => {});\n",
        "scripts/shell-test-ios.sh": 'echo "NAT-99 · not in the spec"\n',
      }),
    );
    expect(r.errors.sort()).toEqual([
      `HOME-09 (e2e/journeys/more.journey.spec.ts) is not a journey in ${SPEC}`,
      `NAT-99 (scripts/shell-test-ios.sh) is not a journey in ${SPEC}`,
      'e2e/journeys/more.journey.spec.ts: test "home renders" names no journey ("<ID> · …")',
    ]);
  });

  it("names the route no journey visits and the file only it reaches", () => {
    const r = check(
      tree({
        ...passing,
        "app/b/page.tsx": 'import { B } from "@/components/b";\nexport default B;\n',
        "components/b.tsx": Array(40).fill("export const B = () => null;").join("\n"),
      }),
    );
    expect(r.errors).toEqual([
      "app/b/page.tsx (/b) is visited by no journey",
      expect.stringMatching(/^line reach \d+\.\d% is under 95%/),
    ]);
    expect(r.unreached.map((u) => u.file).sort()).toEqual(["app/b/page.tsx", "components/b.tsx"]);
    expect(r.unreached.find((u) => u.file === "components/b.tsx")?.why).toBe(
      "imported by app/b/page.tsx — no journey visits /b",
    );
  });

  it(`refuses line reach under ${THRESHOLD}% even when every route is visited`, () => {
    const r = check(tree({ ...passing, "components/orphan.tsx": "// unused\n".repeat(200) }));
    expect(r.errors).toEqual([expect.stringMatching(/^line reach 5\.6% is under 95%/)]);
    expect(r.unreached).toEqual([
      { file: "components/orphan.tsx", lines: 201, why: "imported by nothing" },
    ]);
  });

  it(`refuses a thin suite: under ${MIN_PER_KLOC} journey tests per 1,000 app lines`, () => {
    const r = check(
      tree({
        ...passing,
        "components/home.tsx": "export const Home = () => null;\n" + "// filler\n".repeat(999),
      }),
    );
    expect(r.errors).toEqual([
      expect.stringMatching(
        /^journey tests per 1,000 app lines: 2\.0 \(2 for 10\d\d lines; floor 6\)/,
      ),
    ]);
  });

  it("fails loudly when the spec is missing", () => {
    const { [SPEC]: _spec, ...rest } = passing;
    expect(check(tree(rest)).errors).toContain(`${SPEC} names no journey`);
  });

  it("prints the result and exits 1 on any error, 0 otherwise", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(main(tree(passing))).toBe(0);
    expect(log.mock.calls[0][0]).toMatch(/^journey gate · 2\/2 journeys tested/);
    expect(main(tree({ ...passing, "components/orphan.tsx": "// unused\n".repeat(200) }))).toBe(1);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/^error: line reach/));
    expect(log).toHaveBeenCalledWith(
      "  unreached: components/orphan.tsx (201 lines) — imported by nothing",
    );
    log.mockRestore();
    error.mockRestore();
  });
});
