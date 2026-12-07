/**
 * The school's reports (D-87): the twelve the SIS keeps from the platform's catalog, a report's
 * state as the card shows it, and the learning platform's course tasks in words (D-34).
 */
import { reportStateKey, type ReportStateKey } from "./format";
import type { ReportInfo, ReportStatus } from "./types";

/** The school's reports by platform identifier, in the order the page lists them (RPT-01). */
export const SCHOOL_REPORTS = [
  "user-report",
  "user-metadata-report",
  "learner-metrics-report",
  "user-group-member-list-report",
  "user-group-metrics-report",
  "course-report",
  "course-summary-report",
  "course-engagement-report",
  "course-assignment-report",
  "course-enrollment-report",
  "monthly-course-access-report",
  "course-grade-report",
] as const;

/** The platform's reports the school keeps, in `SCHOOL_REPORTS` order; any other is left out. */
export function schoolReports(reports: ReportInfo[]): ReportInfo[] {
  const order = SCHOOL_REPORTS as readonly string[];
  return reports
    .filter((r) => order.includes(r.report_name))
    .sort((a, b) => order.indexOf(a.report_name) - order.indexOf(b.report_name));
}

/** The state a card shows: a completed report past its expiry reads Expired (D-32). */
export function reportState(status: ReportStatus | undefined, now = Date.now()): ReportStateKey {
  const key = reportStateKey(status?.state);
  const expires = status?.expires ? Date.parse(status.expires) : NaN;
  return key === "completed" && expires <= now ? "expired" : key;
}

/** Run's answer is the platform's completed run, still valid, handed back instead of a new one (D-145). */
export const stillCurrent = (status: ReportStatus | undefined, now = Date.now()) =>
  reportState(status, now) === "completed";

/** Whether a report is still on its way: the card follows it and Run waits (D-31). */
export const reportActive = (key: ReportStateKey) => key === "pending" || key === "running";

/** When a run started: the platform sends `started_on`, or only `created_at`. */
export const reportStarted = (status?: ReportStatus) => status?.started_on || status?.created_at;

/** A From after its To (D-33); either one blank is no range to refuse. */
export const datesReversed = (from: string, to: string) => !!from && !!to && from > to;

/** The learning platform's course task types the SIS names in words (D-34). */
const TASK_TYPES: Record<string, CourseTaskKey> = {
  profile_info_csv: "roster",
  may_enroll_info_csv: "mayEnroll",
  grade_course: "grades",
  problem_grade_report: "problemGrades",
  detailed_enrollment_report: "enrollments",
  exec_summary_report: "summary",
  course_survey_report: "survey",
  proctored_exam_results_report: "proctoring",
  export_ora2_data: "openResponses",
  export_ora2_summary: "openResponses",
  export_ora2_submission_files: "openResponses",
  generate_certificates_all_student: "certificates",
  generate_certificates_student_set: "certificates",
  generate_certificates_certain_student: "certificates",
  regenerate_certificates_all_student: "certificates",
  bulk_course_email: "email",
  rescore_problem: "rescore",
  rescore_problem_if_higher: "rescore",
  override_problem_score: "rescore",
  reset_problem_attempts: "resetAttempts",
  delete_problem_state: "resetAttempts",
  cohort_students: "cohorts",
  generate_anonymous_ids_for_course: "anonymousIds",
};

export type CourseTaskKey =
  | "roster"
  | "mayEnroll"
  | "grades"
  | "problemGrades"
  | "enrollments"
  | "summary"
  | "survey"
  | "proctoring"
  | "openResponses"
  | "certificates"
  | "email"
  | "rescore"
  | "resetAttempts"
  | "cohorts"
  | "anonymousIds"
  | "other";

/** The message key under `codes.taskType` for a course task's type (D-34, FR-066). */
export function courseTaskKey(type?: string | null): CourseTaskKey {
  return TASK_TYPES[(type ?? "").toLowerCase()] ?? "other";
}
