#!/usr/bin/env node
// pnpm e2e:gate — the journey gate (research R3): every journey in the spec has exactly one test,
// no test or native check names something else, every page and route is visited by a journey, every
// QA finding beside the spec is answered and tagged (/speckit-qa), and
// the journeys reach THRESHOLD % of the app's lines. Reach is approximate: an app file counts when
// a journey visits a page (or API route) that imports it. No browser, no instrumentation. The SIS's
// pages live under /platform/[tenantKey], which the journeys open without the platform (TenantRedirect
// prefixes it), so the path a test names is the one after it, and the platform home is opened as
// `open(page, "")`.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const THRESHOLD = 95;
// Journey tests per 1,000 app lines: the OS runs 8.9, sis and crm 6 to 7; under this the suite stopped early.
export const MIN_PER_KLOC = 6;
export const SPEC = "specs/001-port-existing-sis/spec.md";
const APP_DIRS = ["app", "components", "hooks", "lib", "providers", "store", "i18n"];
// Loaded on every request, so every visit reaches them.
const ALWAYS_ON = ["middleware.ts", "proxy.ts", "instrumentation.ts", "i18n/request.ts"];
// Rendered around a page by Next.
const WRAPPERS = ["layout.tsx", "template.tsx", "loading.tsx", "error.tsx", "not-found.tsx"];
const EXTS = [".ts", ".tsx", ".js", ".mjs", ".jsx"];
// A journey in the spec, its whole line: `12. **AUTH-12** — … _[was A4; Q1/SIS-8]_`.
const JOURNEY = /^\d+\. \*\*([A-Z][A-Z0-9]*-\d+)\*\* —.*$/gm;
// A QA pass beside the spec: `qa/Q1-2026-11-25.md`.
const QA_FILE = /^(Q\d+)-.+\.md$/;
// Where the spec answers a QA finding: `Q1/SIS-4`.
const QA_TAG = /\bQ\d+\/[A-Z][A-Z0-9]*-\d+\b/g;
// A finding's answer: journeys (`→ SET-21, SET-25`), or Waiting, Follow-up, Intended or Gone.
const ANSWER =
  /^→\s*(?:(?:Waiting|Follow-up|Intended|Gone):|([A-Z][A-Z0-9]*-\d+(?:,\s*[A-Z][A-Z0-9]*-\d+)*)(?![\w-]))/;
// A test's title, as test(), test.fixme(), test.skip() or test.only() write it.
const TEST = /\btest(?:\.fixme|\.skip|\.only)?\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
// A title starts with the journey it proves: "<ID> · …".
const NAMED = /^([A-Z][A-Z0-9]*-\d+) · /;
// A native check the shell scripts run or print: "NAT-03 · …".
const NAT = /\b(NAT-\d+) · /g;
// The Route Inventory's query parameters: the paragraph after its table.
const QUERY_PARAGRAPH = /^Query parameters are part of the routes:[\s\S]*?(?=\n\s*\n|(?![\s\S]))/m;
// A parameter it names, `?tab=` or `/courses?new=1`: the path, when given, and the name.
const PARAM = /`(\/[^`?]*)?\?([a-z][\w-]*)=[^`]*`/g;
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];
const lineCount = (file) => readFileSync(file, "utf8").split("\n").length;
const isSource = (f) => /\.tsx?$/.test(f) && !/\.d\.ts$|\.test\.|(^|\/)__tests__\//.test(f);
const isPage = (f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f) && f.startsWith("app/");

/** app/(app)/admin/users/page.tsx → /admin/users; a [x] or [[...x]] segment cuts the path to its static prefix. */
export function routeOf(page) {
  const parts = page
    .split("/")
    .slice(1, -1)
    .filter((p) => !/^\(.*\)$/.test(p));
  if (parts[0] === "platform" && parts[1] === "[tenantKey]") parts.splice(0, 2);
  const dyn = parts.findIndex((p) => p.startsWith("["));
  return { route: "/" + (dyn === -1 ? parts : parts.slice(0, dyn)).join("/"), dynamic: dyn !== -1 };
}

/** The test names the path: quoted, or at the end of a template string, followed by a quote, ? or # (a dynamic route may go on). */
export function namesPath(text, route, dynamic) {
  const escaped = route.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  if (new RegExp(`['"\`}]${escaped}(?=['"\`?#${dynamic ? "/" : ""}])`).test(text)) return true;
  return route === "/" && /\bopen\(\s*page,\s*""/.test(text);
}

/** The app files a file imports: @/ and relative specifiers only; packages are not the app. */
export function importsOf(root, file) {
  const text = readFileSync(join(root, file), "utf8");
  const out = [];
  for (const m of text.matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3];
    let p;
    if (spec.startsWith("@/")) p = join(root, spec.slice(2));
    else if (spec.startsWith(".")) p = resolve(dirname(join(root, file)), spec);
    else continue;
    for (const c of [p, ...EXTS.map((e) => p + e), ...EXTS.map((e) => join(p, "index" + e))]) {
      if (existsSync(c) && statSync(c).isFile()) {
        out.push(relative(root, c).split("\\").join("/"));
        break;
      }
    }
  }
  return out;
}

const tagsIn = (text) => new Set(text.match(QA_TAG));

/** The QA passes beside the spec: every finding answered once, and tagged `Q<n>/<ID>` where the spec answers it. */
function qaCheck(root, text, lineOf) {
  const dir = `${dirname(SPEC)}/qa`;
  const errors = [];
  const findings = new Set();
  // Answered by a list entry or a decision, so tagged somewhere in the spec.
  const loose = new Set();
  let passes = 0;
  for (const file of existsSync(join(root, dir)) ? readdirSync(join(root, dir)).sort() : []) {
    const pass = QA_FILE.exec(file)?.[1];
    if (!pass) {
      errors.push(`${dir}/${file} is not a QA pass (Q<n>-<date>.md)`);
      continue;
    }
    passes++;
    for (const row of readFileSync(join(root, dir, file), "utf8").split("\n")) {
      const cells = row.trim().startsWith("|")
        ? row
            .split("|")
            .slice(1, -1)
            .map((c) => c.trim())
        : [];
      if (!/^[A-Z][A-Z0-9]*-\d+$/.test(cells[0] ?? "")) continue;
      const tag = `${pass}/${cells[0]}`;
      if (findings.has(tag)) errors.push(`${tag} is listed twice`);
      findings.add(tag);
      const answer = ANSWER.exec(cells.at(-1));
      if (!answer)
        errors.push(`${tag} has no answer (→ journeys, Waiting:, Follow-up:, Intended: or Gone:)`);
      else if (!answer[1]) loose.add(tag);
      else
        for (const id of answer[1].split(/,\s*/)) {
          if (!lineOf.has(id))
            errors.push(`${tag} answers ${id}, which is not a journey in ${SPEC}`);
          else if (!tagsIn(lineOf.get(id)).has(tag))
            errors.push(`${id} answers ${tag} but doesn't carry the tag`);
        }
    }
  }
  const tagged = tagsIn(text);
  for (const tag of loose)
    if (!tagged.has(tag)) errors.push(`${tag} is answered, but ${SPEC} never tags it`);
  for (const tag of tagged)
    if (!findings.has(tag)) errors.push(`${tag} in ${SPEC} names no QA finding`);
  return { errors, passes, findings: findings.size };
}

/** Everything pnpm e2e:gate prints, as data: the errors, the counts, the unreached files. */
export function check(root) {
  const at = (f) => join(root, f);
  const rel = (f) => relative(root, f).split("\\").join("/");
  const errors = [];

  const text = existsSync(at(SPEC)) ? readFileSync(at(SPEC), "utf8") : "";
  const found = [...text.matchAll(JOURNEY)];
  const journeys = found.map((m) => m[1]);
  if (!journeys.length) errors.push(`${SPEC} names no journey`);
  const known = new Set(journeys);
  const qa = qaCheck(root, text, new Map(found.map((m) => [m[1], m[0]])));
  errors.push(...qa.errors);

  // Where each journey is tested: titled tests in the journey files, and the native checks the
  // shell scripts name (a check the .sh and the .ps1 both run is one test).
  const tests = new Map();
  const add = (id, where) => tests.set(id, [...(tests.get(id) ?? []), where]);
  const specs = walk(at("e2e/journeys"))
    .map(rel)
    .filter((f) => f.endsWith(".spec.ts"));
  const texts = specs.map((f) => readFileSync(at(f), "utf8"));
  specs.forEach((f, i) => {
    for (const m of texts[i].matchAll(TEST)) {
      const id = NAMED.exec(m[2])?.[1];
      if (id) add(id, f);
      else errors.push(`${f}: test "${m[2]}" names no journey ("<ID> · …")`);
    }
  });
  const nat = new Map();
  for (const f of walk(at("scripts"))
    .map(rel)
    .filter((f) => /^scripts\/shell-test[^/]*\.(sh|ps1)$/.test(f)))
    for (const m of readFileSync(at(f), "utf8").matchAll(NAT))
      nat.set(m[1], [...new Set([...(nat.get(m[1]) ?? []), f])]);
  for (const [id, files] of nat) add(id, files.join(" + "));
  for (const [id, where] of tests) {
    if (!known.has(id)) errors.push(`${id} (${where.join(", ")}) is not a journey in ${SPEC}`);
    else if (where.length > 1) errors.push(`${id} has ${where.length} tests (${where.join(", ")})`);
  }
  for (const id of journeys) if (!tests.has(id)) errors.push(`${id} has no test`);

  // Each query parameter the Route Inventory names is opened by a journey, on its path when given.
  for (const [, path, name] of (QUERY_PARAGRAPH.exec(text)?.[0] ?? "").matchAll(PARAM)) {
    const re = path
      ? new RegExp(`${path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\?([^'"\`]*&)?${name}=`)
      : new RegExp(`[?&]${name}=`);
    if (!texts.some((t) => re.test(t)))
      errors.push(`${path ?? ""}?${name}= (the Route Inventory) is named by no journey`);
  }

  // A journey visits a route when its file names the route's path.
  const pages = walk(at("app")).map(rel).filter(isPage);
  const visited = new Set(
    pages.filter((p) => {
      const { route, dynamic } = routeOf(p);
      return texts.some((t) => namesPath(t, route, dynamic));
    }),
  );
  for (const p of pages)
    if (!visited.has(p)) errors.push(`${p} (${routeOf(p).route}) is visited by no journey`);

  const universe = [
    ...new Set([...APP_DIRS.flatMap((d) => walk(at(d)).map(rel)), ...ALWAYS_ON]),
  ].filter((f) => existsSync(at(f)) && isSource(f) && !f.startsWith("components/ui/"));
  const seeds = ALWAYS_ON.filter((f) => existsSync(at(f)));
  for (const p of visited) {
    seeds.push(p);
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++)
      for (const w of WRAPPERS)
        if (existsSync(at(join(...parts.slice(0, i), w))))
          seeds.push([...parts.slice(0, i), w].join("/"));
  }
  const reached = new Set();
  const stack = [...seeds];
  while (stack.length) {
    const f = stack.pop();
    if (reached.has(f)) continue;
    reached.add(f);
    for (const i of importsOf(root, f)) if (!reached.has(i)) stack.push(i);
  }
  const importers = new Map();
  for (const f of universe)
    for (const i of importsOf(root, f)) importers.set(i, [...(importers.get(i) ?? []), f]);
  const total = universe.reduce((n, f) => n + lineCount(at(f)), 0);
  const covered = universe.filter((f) => reached.has(f)).reduce((n, f) => n + lineCount(at(f)), 0);
  const percent = total ? (100 * covered) / total : 100;
  if (percent < THRESHOLD)
    errors.push(
      `line reach ${percent.toFixed(1)}% is under ${THRESHOLD}% — see the unreached files`,
    );
  const tested = journeys.filter((id) => tests.has(id)).length;
  const perKloc = total ? (1000 * tested) / total : 0;
  if (perKloc < MIN_PER_KLOC)
    errors.push(
      `journey tests per 1,000 app lines: ${perKloc.toFixed(1)} (${tested} for ${total} lines; floor ${MIN_PER_KLOC}) — enumerate every page, control and state and give each a journey`,
    );
  const unreached = universe
    .filter((f) => !reached.has(f))
    .map((f) => {
      const by = (importers.get(f) ?? []).find(isPage) ?? importers.get(f)?.[0];
      const why = isPage(f)
        ? `no journey visits ${routeOf(f).route}`
        : WRAPPERS.includes(f.split("/").pop())
          ? `wraps the pages under ${f.slice(0, f.lastIndexOf("/"))}/, none visited`
          : by
            ? `imported by ${by}${isPage(by) ? ` — no journey visits ${routeOf(by).route}` : ""}`
            : "imported by nothing";
      return { file: f, lines: lineCount(at(f)), why };
    });
  return {
    errors,
    journeys: journeys.length,
    qaPasses: qa.passes,
    qaFindings: qa.findings,
    tested,
    pages: pages.length,
    pagesVisited: visited.size,
    files: universe.length,
    filesReached: universe.length - unreached.length,
    lines: total,
    linesReached: covered,
    percent,
    perKloc,
    unreached,
  };
}

/** Prints the gate's result for `root` and returns the exit code. */
export function main(root = process.cwd()) {
  const r = check(root);
  for (const e of r.errors) console.error(`error: ${e}`);
  console.log(
    `journey gate · ${r.tested}/${r.journeys} journeys tested (${r.perKloc.toFixed(1)} per 1,000 app lines, floor ${MIN_PER_KLOC}) · ${r.pagesVisited}/${r.pages} pages and routes visited`,
  );
  console.log(
    `  app files reached ${r.filesReached}/${r.files} · lines ${r.linesReached}/${r.lines} · ${r.percent.toFixed(1)}% (threshold ${THRESHOLD})`,
  );
  console.log(
    "  approximate: a file counts when a journey visits a page that imports it (components/ui/** not counted)",
  );
  if (r.qaPasses) console.log(`  QA passes ${r.qaPasses} · findings ${r.qaFindings}`);
  for (const u of r.unreached) console.log(`  unreached: ${u.file} (${u.lines} lines) — ${u.why}`);
  return r.errors.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exit(main());
