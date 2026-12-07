import { describe, expect, it } from "vitest";

import {
  SCHOOL_REPORTS,
  courseTaskKey,
  datesReversed,
  reportActive,
  reportStarted,
  reportState,
  schoolReports,
  stillCurrent,
} from "../lib/sis/reports";
import type { ReportInfo } from "../lib/sis/types";

const info = (report_name: string): ReportInfo => ({ report_name, display_name: report_name });

describe("schoolReports", () => {
  it("keeps the twelve school reports in their order and leaves the rest out", () => {
    const catalog = [
      "mentor-list",
      "course-grade-report",
      "pathway-report",
      "user-report",
      "video-engagement-report",
      "learner-metrics-report",
    ].map(info);
    expect(schoolReports(catalog).map((r) => r.report_name)).toEqual([
      "user-report",
      "learner-metrics-report",
      "course-grade-report",
    ]);
    expect(SCHOOL_REPORTS).toHaveLength(12);
    expect(schoolReports([])).toEqual([]);
  });
});

describe("reportState", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  it("reads a completed report past its expiry as expired", () => {
    expect(reportState({ state: "completed", expires: "2026-12-04T11:00:00Z" }, now)).toBe(
      "expired",
    );
    expect(reportState({ state: "completed", expires: "2026-12-05T11:00:00Z" }, now)).toBe(
      "completed",
    );
    expect(reportState({ state: "completed" }, now)).toBe("completed");
  });
  it("names the platform's other states", () => {
    expect(reportState({ state: "storing" }, now)).toBe("running");
    expect(reportState({ state: "error", expires: "2020-01-01T00:00:00Z" }, now)).toBe("failed");
    expect(reportState(undefined, now)).toBe("other");
  });
  it("follows only pending and running reports", () => {
    expect(reportActive("pending")).toBe(true);
    expect(reportActive("running")).toBe(true);
    expect(reportActive("completed")).toBe(false);
    expect(reportActive("expired")).toBe(false);
  });
});

describe("report details", () => {
  it("starts a run at started_on, else created_at", () => {
    expect(reportStarted({ started_on: "a", created_at: "b" })).toBe("a");
    expect(reportStarted({ created_at: "b" })).toBe("b");
    expect(reportStarted(undefined)).toBeUndefined();
  });
  it("refuses only a From after its To", () => {
    expect(datesReversed("2026-02-01", "2026-01-01")).toBe(true);
    expect(datesReversed("2026-01-01", "2026-01-01")).toBe(false);
    expect(datesReversed("2026-01-01", "")).toBe(false);
    expect(datesReversed("", "2026-01-01")).toBe(false);
  });
  it("names course tasks, Other for a type it lacks", () => {
    expect(courseTaskKey("profile_info_csv")).toBe("roster");
    expect(courseTaskKey("GRADE_COURSE")).toBe("grades");
    expect(courseTaskKey("export_ora2_summary")).toBe("openResponses");
    expect(courseTaskKey("something_new")).toBe("other");
    expect(courseTaskKey(null)).toBe("other");
  });
});

describe("stillCurrent", () => {
  it("reads Run's answer as a handed-back run only when it is completed and unexpired (D-145)", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    const expires = "2026-12-09T12:00:00Z";
    expect(stillCurrent({ state: "completed", expires }, now)).toBe(true);
    expect(stillCurrent({ state: "completed", expires: "2026-12-08T11:00:00Z" }, now)).toBe(false);
    expect(stillCurrent({ state: "pending" }, now)).toBe(false);
    expect(stillCurrent(undefined, now)).toBe(false);
  });
});
