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
  letter: string | null | undefined;
  credits?: number;
}

export interface GpaResult {
  /** Null when nothing counted. */
  gpa: number | null;
  credits: number;
  /** Sections skipped: no letter, no credits, or a letter outside the scale. */
  excluded: number;
}

/** Σ(points × credits) / Σ credits over the sections with a letter on the scale and credits. */
export function gpa(entries: readonly GpaEntry[], scale: Record<string, number>): GpaResult {
  let points = 0;
  let credits = 0;
  let excluded = 0;
  for (const e of entries) {
    const letter = e.letter?.toUpperCase();
    const value = letter ? scale[letter] : undefined;
    if (value === undefined || !e.credits || e.credits <= 0) {
      excluded++;
      continue;
    }
    points += value * e.credits;
    credits += e.credits;
  }
  return { gpa: credits ? Math.round((points / credits) * 100) / 100 : null, credits, excluded };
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
  for (const g of graders) {
    if (!g.type.trim()) return "type";
    if (!Number.isInteger(g.min_count) || g.min_count < 1) return "count";
    if (!Number.isInteger(g.drop_count) || g.drop_count < 0 || g.drop_count >= g.min_count)
      return "drop";
    if (!(g.weight >= 0 && g.weight <= 100)) return "weight";
  }
  if (graders.length && graders.reduce((s, g) => s + g.weight, 0) !== 100) return "total";
  const kept = cutoffs.filter((c) => c.letter.trim());
  if (new Set(kept.map((c) => c.letter.trim())).size !== kept.length) return "duplicate";
  const cuts = kept.map((c) => (c.cut.trim() === "" ? NaN : Number(c.cut)));
  if (cuts.some((c) => !(c >= 0 && c <= 100))) return "cutoff";
  if (cuts.some((c, i) => i > 0 && c >= cuts[i - 1])) return "order";
  return null;
}
