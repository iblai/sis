#!/usr/bin/env node
/**
 * Validate the one catalog, messages/en.json (English only for now; `pnpm typecheck` fails on a
 * missing key, since the messages are typed from it). Fails on an empty value, on the words the
 * UI never shows ("tenant", "pupil", "section", "class period"), on an ASCII apostrophe and on a
 * label that is not Title Case (constitution V).
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const catalog = join(dirname(fileURLToPath(import.meta.url)), "..", "messages", "en.json");
if (!existsSync(catalog)) {
  console.error("MISSING catalog: messages/en.json");
  process.exit(1);
}

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const en = flatten(JSON.parse(readFileSync(catalog, "utf8")));
console.log(`messages/en.json: ${Object.keys(en).length} keys`);

let failed = false;
function report(title, entries) {
  if (!entries.length) return;
  failed = true;
  console.log(`\n${entries.length} ${title}:`);
  entries.slice(0, 40).forEach(([k, v]) => console.log(`  ✗ ${k}="${v}"`));
}

// 1. No empty value.
report(
  "entries are empty",
  Object.entries(en).filter(([, v]) => v === "" || v == null),
);

// 2. Vocabulary: the words we never show, and ASCII apostrophes.
const FORBIDDEN = [
  /\btenant/i,
  /\bpupils?\b/i,
  /\bsections?\b/i,
  /\bclass periods?\b/i,
  /\bskills ai\b/i,
];
report(
  "entries use forbidden wording or an ASCII apostrophe",
  Object.entries(en).filter(
    ([, v]) => typeof v === "string" && (FORBIDDEN.some((re) => re.test(v)) || v.includes("'")),
  ),
);

// 3. Labels are Title Case; short prose is named for what it is.
const MINOR = /^(a|an|the|of|and|or|nor|for|to|in|on|at|by|with|from|vs|per|as)$/;
const PROSE_KEY = [
  /^(where|auth)\./,
  /^errors\.(?!goHome$|signInAgain$|code$)/,
  /(^|\.)(description|body|bodyNamed|fallbackBody|info|hint|note|empty|noMatch|placeholder|cached|countLabel|previewCount|groupSize|searching|typeToSearch|clickToEdit|loading|showing|groupName|defaultComment|revokeDefaultReason|conflict|roleRefused|invalidVersion|errorGeneric|errorLoadTitle|mine|weightTotal|pendingInvitations)$/,
  /(Hint|Body|Note|Placeholder|Started|Requested|Granted|Added|Removed|Missing|Created|Updated|Scheduled|Failed)$/,
  /(^|\.)(pick|no)[A-Z]\w*$/,
  /\.empty\./,
  /^palette\.to[A-Z]/,
  /^fields\.pagination\./,
  /(^|\.)(saved|added|removed|deleted|created|updated|imported|seeded|sent|scheduled|invited|started|deactivated|reactivated|done)$/,
];
const PROSE_KEYS = new Set([
  "setup.editor.usedBy",
  "setup.editor.andMore",
  "courses.seats",
  "courses.selfPaced",
  "reports.expires",
  "students.importDialog.preview",
  "students.importDialog.lineInvalid",
  "common.pageTitle",
  "gradebook.flagOff.title",
  "students.pending",
  "students.pendingMany",
  "roster.count",
  "gradebook.count",
]);
// The words of a label once ICU syntax is a token: `{days}`, `{n, plural, one {# x} other {# y}}`.
const labelWords = (v) =>
  v
    .replace(/\b(zero|one|two|few|many|other|=\d+)\s*\{/g, " ")
    .replace(/\{\w+(,\s*\w+)*,?\s*/g, " ¤ ")
    .replace(/[{}#]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
const isLabel = (k, v) =>
  typeof v === "string" &&
  !/[.?!…:]$/.test(v) &&
  labelWords(v).filter((w) => /[a-z]/i.test(w)).length <= 6 &&
  !PROSE_KEYS.has(k) &&
  !PROSE_KEY.some((re) => re.test(k));
const lowerWords = (v) => {
  const w = labelWords(v);
  return w.filter((x, i) => /^[a-z]/.test(x) && !(MINOR.test(x) && i > 0 && i < w.length - 1));
};
report(
  "labels are not Title Case (labels Title Case, prose sentence case)",
  Object.entries(en).filter(([k, v]) => isLabel(k, v) && lowerWords(v).length),
);

// 4. A count before a plural noun needs its plural forms, so one reads "1 seat" (constitution V).
const COUNTED_NOUN = /\{(\w+)\}\s+(?!(?:is|was|has|does|this|its|as|us)\b)[a-z]+s\b/gi;
const NOT_A_COUNT = /^(label|name|field|platform|workspace|title|letter|key|reason)$/;
report(
  "counts without a plural form (use {n, plural, one {# …} other {# …}})",
  Object.entries(en).filter(
    ([, v]) =>
      typeof v === "string" &&
      !/,\s*plural\s*,/.test(v) &&
      [...v.matchAll(COUNTED_NOUN)].some((m) => !NOT_A_COUNT.test(m[1])),
  ),
);

console.log(failed ? "\nVALIDATION FAILED" : "\nVALIDATION PASSED");
process.exit(failed ? 1 : 0);
