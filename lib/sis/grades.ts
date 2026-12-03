import type { Section, Term } from "./metadata";

/**
 * The letter for a 0–1 ratio under edX cutoffs (`{A: 0.9, B: 0.8, …}`): the
 * highest cutoff the ratio reaches, else the lowest letter when the policy has
 * one, else null. Only for class rollups — a student's own letter comes from
 * the LMS (`course_grade.letter_grade`).
 */
export function letterGrade(percent: number, cutoffs: Record<string, number>): string | null {
  const entries = Object.entries(cutoffs).filter(([, v]) => Number.isFinite(v));
  if (!entries.length || !Number.isFinite(percent)) return null;
  const reached = entries.filter(([, cut]) => percent >= cut).sort((a, b) => b[1] - a[1]);
  if (reached.length) return reached[0][0];
  return null;
}

export interface GpaEntry {
  /** The course's name, to say what was left out. */
  name?: string;
  letter: string | null | undefined;
  /** The course grade as a 0–1 ratio; none or 0 reads as no grade yet. */
  percent?: number | null;
  credits?: number;
}

export type LeftOutReason = "noCredits" | "noGrade" | "noLetter" | "noScaleLetter";

export interface GpaResult {
  /** Null when nothing counted. */
  gpa: number | null;
  credits: number;
  /** Each course left out, and why (D-102). */
  leftOut: { name: string; reason: LeftOutReason; letter?: string }[];
  /** How many were left out. */
  excluded: number;
}

/** Why a course doesn't count, or null when it does. */
function leftOutReason(e: GpaEntry, scale: Record<string, number>): LeftOutReason | null {
  if (!e.credits || e.credits <= 0) return "noCredits";
  // ponytail: a learner who scored 0 everywhere reads as no grade yet; the progress API has no "graded" flag.
  if (!e.letter) return e.percent ? "noLetter" : "noGrade";
  return letterPoints(e.letter, scale) === undefined ? "noScaleLetter" : null;
}

/** A letter's points on the scale, its case ignored (STU-44). */
function letterPoints(letter: string, scale: Record<string, number>): number | undefined {
  const key = Object.keys(scale).find((k) => k.toUpperCase() === letter.trim().toUpperCase());
  return key === undefined ? undefined : scale[key];
}

/** Σ(points × credits) / Σ credits over the sections with a letter on the scale and credits. */
export function gpa(entries: readonly GpaEntry[], scale: Record<string, number>): GpaResult {
  let points = 0;
  let credits = 0;
  const leftOut: GpaResult["leftOut"] = [];
  for (const e of entries) {
    const reason = leftOutReason(e, scale);
    if (reason) {
      leftOut.push({ name: e.name ?? "", reason, ...(e.letter ? { letter: e.letter } : {}) });
      continue;
    }
    points += letterPoints(e.letter as string, scale)! * e.credits!;
    credits += e.credits!;
  }
  return {
    gpa: credits ? Math.round((points / credits) * 100) / 100 : null,
    credits,
    leftOut,
    excluded: leftOut.length,
  };
}

/** The GPA of one term from the student's letters per course. */
export function termGpa(
  term: Pick<Term, "id">,
  sections: readonly Section[],
  letters: Readonly<Record<string, string | null | undefined>>,
  scale: Record<string, number>,
): GpaResult {
  return gpa(
    sections
      .filter((s) => s.termId === term.id)
      .map((s) => ({ letter: letters[s.courseId], credits: s.credits })),
    scale,
  );
}

/** Mean of the finite ratios, null when none. */
export function average(values: readonly (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export type PolicyError =
  | "type"
  | "count"
  | "drop"
  | "weight"
  | "total"
  | "duplicate"
  | "cutoff"
  | "order";

/**
 * What would make Studio's grading policy wrong, or null: every assignment
 * type named, counted (≥ 1), dropping fewer than it counts and weighted 0–100,
 * the weights adding up to 100; each cutoff letter once, 0–100 and lower than
 * the one listed before it. A blank letter is a cutoff the save drops.
 */
export function gradingPolicyError(
  graders: readonly { type: string; min_count: number; drop_count: number; weight: number }[],
  cutoffs: readonly { letter: string; cut: string }[],
): PolicyError | null {
  return gradingPolicyProblems(graders, cutoffs)[0]?.error ?? null;
}

/** The weights' total to two decimals, so 33.3, 33.3 and 33.4 make 100 (D-45). */
export const weightsTotal = (graders: readonly { weight: number }[]) =>
  Math.round(graders.reduce((s, g) => s + (Number(g.weight) || 0), 0) * 100) / 100;

/** Every broken rule with the row it concerns, for showing beside that row (CRS-47, D-66). */
export type PolicyProblem =
  | { row: "grader" | "cutoff"; index: number; error: PolicyError }
  | { row: "total"; error: "total" };

export function gradingPolicyProblems(
  graders: readonly { type: string; min_count: number; drop_count: number; weight: number }[],
  cutoffs: readonly { letter: string; cut: string }[],
): PolicyProblem[] {
  const out: PolicyProblem[] = [];
  graders.forEach((g, index) => {
    const add = (error: PolicyError) => out.push({ row: "grader", index, error });
    if (!g.type.trim()) add("type");
    if (!Number.isInteger(g.min_count) || g.min_count < 1) add("count");
    else if (!Number.isInteger(g.drop_count) || g.drop_count < 0 || g.drop_count >= g.min_count)
      add("drop");
    if (!(g.weight >= 0 && g.weight <= 100)) add("weight");
  });
  if (graders.length && weightsTotal(graders) !== 100) out.push({ row: "total", error: "total" });
  const seen = new Set<string>();
  let previous = Infinity;
  cutoffs.forEach((c, index) => {
    const letter = c.letter.trim();
    if (!letter) return;
    const add = (error: PolicyError) => out.push({ row: "cutoff", index, error });
    if (seen.has(letter)) add("duplicate");
    seen.add(letter);
    const cut = c.cut.trim() === "" ? NaN : Number(c.cut);
    if (!(cut >= 0 && cut <= 100)) return add("cutoff");
    if (cut >= previous) add("order");
    previous = cut;
  });
  return out;
}
