import { parseISO } from "date-fns";
import type { MemberRole } from "./types";

export function toDate(value?: string | null): Date | null {
  if (!value) return null;
  try {
    const d = parseISO(value);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/** `locale` is the active UI locale; `undefined` falls back to the browser's. */
export function formatDate(
  value?: string | null,
  locale?: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  const d = toDate(value);
  return d ? new Intl.DateTimeFormat(locale, options).format(d) : "—";
}

export function formatDateTime(value?: string | null, locale?: string) {
  return formatDate(value, locale, { dateStyle: "medium", timeStyle: "short" });
}

/** A `YYYY-MM-DD` day, formatted in the locale without a timezone shift. */
export function formatDay(day?: string | null, locale?: string) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

/** "3 days ago", "in 2 hours", "now" — in the active locale. */
export function formatRelative(value?: string | null, locale?: string, now: Date = new Date()) {
  const d = toDate(value);
  if (!d) return "—";
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.trunc(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

/** A 0–1 ratio (the LMS's `percent`) as "87%"; an em dash for nothing. */
export function formatPercent(ratio?: number | null, locale?: string, digits = 0) {
  if (ratio === undefined || ratio === null || !Number.isFinite(ratio)) return "—";
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: digits,
  }).format(ratio);
}

/** Seconds as "2h 05m" / "12m" / "45s". */
export function formatDuration(seconds?: number | null) {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** A string's whole characters, so an emoji or an accented letter is never split (D-90). */
function characters(s: string): string[] {
  return Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s),
    (g) => g.segment,
  );
}

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return characters(parts[0]).slice(0, 2).join("").toUpperCase();
  return (characters(parts[0])[0] + characters(parts[parts.length - 1])[0]).toUpperCase();
}

/** The learning platform's enrollment modes the SIS names in words (FR-066); any other reads "Other". */
const ENROLLMENT_MODES = [
  "audit",
  "verified",
  "honor",
  "professional",
  "no-id-professional",
  "credit",
  "masters",
  "executive-education",
  "paid-executive-education",
  "unpaid-executive-education",
] as const;

export type EnrollmentModeKey = (typeof ENROLLMENT_MODES)[number] | "other";

/** The message key under `codes.mode` for an enrollment mode (D-100). */
export function enrollmentModeKey(mode?: string | null): EnrollmentModeKey {
  const m = (mode ?? "").toLowerCase();
  return (ENROLLMENT_MODES as readonly string[]).includes(m) ? (m as EnrollmentModeKey) : "other";
}

/** The report states the SIS names in words (RPT-02, D-100); the running family reads Running. */
const REPORT_STATES: Record<string, ReportStateKey> = {
  completed: "completed",
  error: "failed",
  failed: "failed",
  pending: "pending",
  running: "running",
  accumulating: "running",
  processing: "running",
  storing: "running",
  cancelled: "cancelled",
  canceled: "cancelled",
  expired: "expired",
};

export type ReportStateKey =
  | "completed"
  | "failed"
  | "pending"
  | "running"
  | "cancelled"
  | "expired"
  | "other";

/** The message key under `reports.state` for a report's state (FR-066). */
export function reportStateKey(state?: string | null): ReportStateKey {
  return REPORT_STATES[(state ?? "").toLowerCase()] ?? "other";
}

/** The learning platform's certificate statuses the SIS names in words (MEM-05, D-100). */
const CERTIFICATE_STATUSES = [
  "downloadable",
  "generating",
  "regenerating",
  "notpassing",
  "audit_passing",
  "audit_notpassing",
  "honor_passing",
  "unverified",
  "restricted",
  "unavailable",
  "invalidated",
  "error",
] as const;

export type CertificateStatusKey = (typeof CERTIFICATE_STATUSES)[number] | "other";

/** The message key under `codes.certificate` for a certificate status (FR-066). */
export function certificateStatusKey(status?: string | null): CertificateStatusKey {
  const s = (status ?? "").toLowerCase();
  return (CERTIFICATE_STATUSES as readonly string[]).includes(s)
    ? (s as CertificateStatusKey)
    : "other";
}

/** The learning platform's course task states the SIS names in words (RPT-07, D-100). */
const TASK_STATES: Record<string, TaskStateKey> = {
  pending: "pending",
  queuing: "pending",
  progress: "running",
  started: "running",
  retry: "running",
  success: "completed",
  failure: "failed",
  revoked: "cancelled",
};

export type TaskStateKey = "pending" | "running" | "completed" | "failed" | "cancelled" | "other";

/** The message key under `codes.task` for a course task's state (FR-066). */
export function taskStateKey(state?: string | null): TaskStateKey {
  return TASK_STATES[(state ?? "").toLowerCase()] ?? "other";
}

/** Each holds white initials at 4.5:1 or more (WCAG 2.1 AA). */
const AVATAR_PALETTE = [
  "#0058cc",
  "#007bb7",
  "#7c3aed",
  "#db2777",
  "#d34200",
  "#00865a",
  "#007fa0",
  "#4f46e5",
];

/** Stable brand-palette color for an entity, from its id or name. */
export function avatarColor(seed?: string | number | null) {
  const s = String(seed ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

export function truncate(s: string | undefined | null, max = 60) {
  if (!s) return "";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** A user's display name from whatever the backend sent. */
export function displayName(u: {
  full_name?: string | null;
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  email?: string | null;
}) {
  const joined = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return u.full_name || u.name || joined || u.username || u.email || "";
}

/** What a member is to the school, from the platform link's flags: neither flag is a student. */
/** A label the DM sends either as a string or as `{ name }` (a credential's course or program). */
export function nameOf(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  const name = value && typeof value === "object" ? (value as { name?: unknown }).name : null;
  return typeof name === "string" && name ? name : null;
}

export function roleOf(u: { is_admin?: boolean; is_staff?: boolean }): MemberRole {
  return u.is_admin ? "admin" : u.is_staff ? "teacher" : "student";
}

export type CredentialStatus = "valid" | "revoked" | "expired";

/** An issued credential's state: revoked stays revoked; otherwise expired once `expires` has passed (D-13). */
export function credentialStatus(
  a: { revoked?: boolean | null; expires?: string | null },
  now: Date = new Date(),
): CredentialStatus {
  if (a.revoked) return "revoked";
  const expires = toDate(a.expires);
  return expires && expires.getTime() <= now.getTime() ? "expired" : "valid";
}
