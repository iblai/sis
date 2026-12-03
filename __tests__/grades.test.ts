import { describe, expect, it } from "vitest";

import {
  average,
  gpa,
  gradingPolicyError,
  gradingPolicyProblems,
  letterGrade,
  termGpa,
  weightsTotal,
} from "../lib/sis/grades";

const cutoffs = { A: 0.9, B: 0.8, C: 0.7, D: 0.6 };

describe("letterGrade", () => {
  it("picks the highest cutoff the ratio reaches", () => {
    expect(letterGrade(0.95, cutoffs)).toBe("A");
    expect(letterGrade(0.9, cutoffs)).toBe("A");
    expect(letterGrade(0.85, cutoffs)).toBe("B");
    expect(letterGrade(0.61, cutoffs)).toBe("D");
  });
  it("is null below every cutoff, with no cutoffs, or for a bad number", () => {
    expect(letterGrade(0.2, cutoffs)).toBeNull();
    expect(letterGrade(0.9, {})).toBeNull();
    expect(letterGrade(Number.NaN, cutoffs)).toBeNull();
    expect(letterGrade(0.9, { A: Number.NaN })).toBeNull();
  });
});

describe("gpa", () => {
  const scale = { A: 4, B: 3, C: 2, D: 1, F: 0 };
  it("weights letters by credits and rounds to two places", () => {
    const r = gpa(
      [
        { letter: "A", credits: 1 },
        { letter: "b", credits: 0.5 },
        { letter: "C", credits: 2 },
      ],
      scale,
    );
    expect(r.credits).toBe(3.5);
    expect(r.gpa).toBe(Math.round(((4 + 1.5 + 4) / 3.5) * 100) / 100);
    expect(r.excluded).toBe(0);
  });
  it("names each course it leaves out, and why (D-102)", () => {
    const r = gpa(
      [
        { name: "Art", letter: null, credits: 1 },
        { name: "Bio", letter: null, percent: 0.42, credits: 1 },
        { name: "Chem", letter: "A" },
        { name: "Drama", letter: "A", credits: 0 },
        { name: "Econ", letter: "Z", credits: 1 },
        { name: "French", letter: "B", credits: 1 },
      ],
      scale,
    );
    expect(r.leftOut).toEqual([
      { name: "Art", reason: "noGrade" },
      { name: "Bio", reason: "noLetter" },
      { name: "Chem", reason: "noCredits", letter: "A" },
      { name: "Drama", reason: "noCredits", letter: "A" },
      { name: "Econ", reason: "noScaleLetter", letter: "Z" },
    ]);
    expect(r.excluded).toBe(5);
    expect(r.gpa).toBe(3);
  });
  it("matches letters to the scale ignoring case either way", () => {
    expect(gpa([{ letter: "a", credits: 1 }], { a: 4 }).gpa).toBe(4);
    expect(gpa([{ letter: "A", credits: 1 }], { a: 4 }).gpa).toBe(4);
  });
  it("is null when nothing counted", () => {
    expect(gpa([], scale)).toEqual({ gpa: null, credits: 0, leftOut: [], excluded: 0 });
  });
});

describe("termGpa", () => {
  it("takes only the term's sections", () => {
    const sections = [
      { courseId: "c1", termId: "t1", credits: 1 },
      { courseId: "c2", termId: "t2", credits: 1 },
      { courseId: "c3", termId: "t1", credits: 1 },
    ];
    const r = termGpa({ id: "t1" }, sections, { c1: "A", c2: "F", c3: "B" }, { A: 4, B: 3, F: 0 });
    expect(r.gpa).toBe(3.5);
    expect(r.credits).toBe(2);
  });
});

describe("average", () => {
  it("averages the finite numbers and ignores the rest", () => {
    expect(average([0.5, null, undefined, Number.NaN, 1])).toBe(0.75);
    expect(average([])).toBeNull();
  });
});

describe("gradingPolicyProblems", () => {
  const cuts = (...pairs: [string, string][]) => pairs.map(([letter, cut]) => ({ letter, cut }));

  it("names every broken rule with its row, not only the first (CRS-47)", () => {
    const graders = [
      { type: "", min_count: 0, drop_count: 0, weight: 120 },
      { type: "Exam", min_count: 2, drop_count: 2, weight: -1 },
    ];
    expect(gradingPolicyProblems(graders, cuts(["A", "90"], ["A", "95"], ["B", "x"]))).toEqual([
      { row: "grader", index: 0, error: "type" },
      { row: "grader", index: 0, error: "count" },
      { row: "grader", index: 0, error: "weight" },
      { row: "grader", index: 1, error: "drop" },
      { row: "grader", index: 1, error: "weight" },
      { row: "total", error: "total" },
      { row: "cutoff", index: 1, error: "duplicate" },
      { row: "cutoff", index: 1, error: "order" },
      { row: "cutoff", index: 2, error: "cutoff" },
    ]);
  });

  it("passes weights that make 100 at two decimals, and skips a blank letter (D-45)", () => {
    const thirds = [33.3, 33.3, 33.4].map((weight, i) => ({
      type: `T${i}`,
      min_count: 1,
      drop_count: 0,
      weight,
    }));
    expect(weightsTotal(thirds)).toBe(100);
    expect(gradingPolicyProblems(thirds, cuts(["", "x"], ["A", "90"], ["B", "80"]))).toEqual([]);
  });
});

describe("gradingPolicyError", () => {
  const hw = { type: "Homework", min_count: 3, drop_count: 1, weight: 40 };
  const exam = { type: "Exam", min_count: 1, drop_count: 0, weight: 60 };
  const cuts = (...pairs: [string, string][]) => pairs.map(([letter, cut]) => ({ letter, cut }));

  it("passes a policy Studio takes, with a blank letter dropped", () => {
    expect(gradingPolicyError([hw, exam], cuts(["A", "90"], ["", "85"], ["B", "80"]))).toBeNull();
    expect(gradingPolicyError([], cuts())).toBeNull();
  });
  it("names the first grader that is wrong", () => {
    expect(gradingPolicyError([{ ...hw, type: " " }, exam], [])).toBe("type");
    expect(gradingPolicyError([{ ...hw, min_count: 0 }, exam], [])).toBe("count");
    expect(gradingPolicyError([{ ...hw, min_count: 2.5 }, exam], [])).toBe("count");
    expect(gradingPolicyError([{ ...hw, drop_count: 3 }, exam], [])).toBe("drop");
    expect(gradingPolicyError([{ ...hw, drop_count: -1 }, exam], [])).toBe("drop");
    expect(gradingPolicyError([{ ...hw, weight: 150 }, exam], [])).toBe("weight");
    expect(gradingPolicyError([{ ...hw, weight: -10 }, exam], [])).toBe("weight");
    expect(gradingPolicyError([hw, { ...exam, weight: 50 }], [])).toBe("total");
  });
  it("refuses a letter twice, a cutoff outside 0–100 and cutoffs out of order", () => {
    expect(gradingPolicyError([], cuts(["A", "90"], ["A", "80"]))).toBe("duplicate");
    expect(gradingPolicyError([], cuts(["A", "190"]))).toBe("cutoff");
    expect(gradingPolicyError([], cuts(["A", ""]))).toBe("cutoff");
    expect(gradingPolicyError([], cuts(["A", "90"], ["C", "95"]))).toBe("order");
  });
});
