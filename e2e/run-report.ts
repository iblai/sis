import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestResult,
} from "@playwright/test/reporter";

/**
 * The run report (contracts/journey-tests.md): the build, the browsers, journeys passed, skipped
 * with each reason and failed, the duration, the page-load summary from open()'s `page-load`
 * annotations (SC-009, R16), and per project the routes of contracts/routes.md no test opened
 * (SC-003). The hand-over names this run.
 */

/** contracts/routes.md's routes as patterns: `<key>` is one segment, `[/<id>]` an optional one; first match wins. */
export function routePatterns(markdown: string) {
  return [...markdown.matchAll(/^\| `(\/[^`]*)`/gm)].map(([, route]) => ({
    route,
    re: new RegExp(
      `^${route
        .split(/(\[\/<[^>]+>\]|<[^>]+>)/)
        .map((part) =>
          part.startsWith("[")
            ? "(?:/[^/]+)?"
            : part.startsWith("<")
              ? "[^/]+"
              : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        )
        .join("")}/?$`,
    ),
  }));
}

/** `open()`'s annotation: the path landed on, the ms to the first complete view, the path asked for, whether the journey slowed it. */
export function parsePageLoad(description = "") {
  const [landed, ms, asked, slowed] = description.split(" ");
  return { landed, ms: Number(ms), asked: asked ?? landed, slowed: slowed === "slowed" };
}

/** SC-009's measure: the share complete within 10 s, the slowest, any over 30 s; pages slowed on purpose or held by a throttle left out. */
export function pageLoadSummary(all: { landed: string; ms: number; slowed?: boolean }[]) {
  const loads = all.filter((l) => !l.slowed);
  if (!loads.length) return "page loads: none recorded";
  const within = loads.filter((l) => l.ms <= 10_000).length;
  const slowest = loads.reduce((a, b) => (b.ms > a.ms ? b : a));
  const over = loads
    .filter((l) => l.ms > 30_000)
    .map((l) => `${l.landed} ${(l.ms / 1000).toFixed(1)} s`);
  return [
    `page loads: ${Math.floor((100 * within) / loads.length)}% of ${loads.length} complete within 10 s`,
    `slowest ${slowest.landed} ${(slowest.ms / 1000).toFixed(1)} s`,
    `over 30 s: ${over.length ? over.join(", ") : "none"}`,
  ].join(" · ");
}

function build() {
  try {
    const dirty = execSync("git status --porcelain", { encoding: "utf8" }).trim();
    return dirty ? "snapshot" : execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

export default class RunReport implements Reporter {
  private config?: FullConfig;
  private suite?: Suite;

  onBegin(config: FullConfig, suite: Suite) {
    this.config = config;
    this.suite = suite;
  }

  printsToStdio() {
    return true;
  }

  onEnd(result: FullResult) {
    const tests = this.suite?.allTests() ?? [];
    // `--list` runs nothing: no run to report.
    if (!tests.some((t) => t.results.length)) return;
    const last = (results: TestResult[]) => results[results.length - 1];
    const count = (outcome: string) => tests.filter((t) => t.outcome() === outcome).length;
    const lines = [
      `Run · build ${build()} · ${(this.config?.projects ?? [])
        .map((p) => `${p.name} (${p.use.defaultBrowserType ?? p.use.browserName ?? "chromium"})`)
        .join(", ")}`,
      `  passed ${count("expected") + count("flaky")} (flaky ${count("flaky")}) · skipped ${count("skipped")} · failed ${count("unexpected")} · ${result.status} in ${Math.round(result.duration / 1000)} s`,
    ];
    for (const t of tests.filter((t) => t.outcome() === "skipped")) {
      const reason = (last(t.results)?.annotations ?? t.annotations).find((a) => a.type === "skip");
      lines.push(`  skipped: ${t.title} — ${reason?.description ?? "no reason given"}`);
    }
    const loads = tests.flatMap((t) =>
      t.results.flatMap((r) =>
        r.annotations
          .filter((a) => a.type === "page-load")
          .map((a) => ({ ...parsePageLoad(a.description), project: t.parent.project()?.name })),
      ),
    );
    lines.push(`  ${pageLoadSummary(loads)}`);
    const contract = path.resolve(__dirname, "../specs/001-port-existing-sis/contracts/routes.md");
    const routes = fs.existsSync(contract) ? routePatterns(fs.readFileSync(contract, "utf8")) : [];
    const ran = new Set(tests.filter((t) => t.results.length).map((t) => t.parent.project()?.name));
    for (const project of [...ran].filter((p) => p && !p.startsWith("setup"))) {
      const opened = new Set(
        loads
          .filter((l) => l.project === project)
          .flatMap((l) => [l.landed, l.asked])
          .map((p) => routes.find((r) => r.re.test(p))?.route),
      );
      const missed = routes.map((r) => r.route).filter((r) => !opened.has(r));
      lines.push(
        `  routes no test opened (${project}): ${missed.length ? missed.join(", ") : "none"}`,
      );
    }
    console.log(`\n${lines.join("\n")}`);
  }
}
