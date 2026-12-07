/** Shape of an API error as normalized by the three slices (DM, LMS, Studio). */
export interface SisApiError {
  status: number | string;
  detail: string;
  data?: unknown;
}

/**
 * A backend's error body → one human line; "" when it says nothing usable
 * (HTML, empty). Covers DRF (`detail` string or list, field errors), the AXD
 * (`{error: true, message}`), the instructor API (`{error}` / `{message}`),
 * Studio (`developer_message`) and the DM's validation `details`.
 */
export function detailFromBody(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const d = data as Record<string, unknown>;
  if (typeof d.detail === "string") return d.detail;
  if (Array.isArray(d.detail)) return d.detail.join(" ");
  // The DM's validation shape, `{ error: "Validation failed", details: { field: "msg" } }`, names the field in `details`.
  if (d.details && typeof d.details === "object" && !Array.isArray(d.details)) {
    const named = Object.values(d.details)
      .flat()
      .filter((v) => typeof v === "string");
    if (named.length) return named.join(" ");
  }
  if (typeof d.message === "string") return d.message;
  if (typeof d.error === "string") return d.error;
  if (typeof d.developer_message === "string") return d.developer_message;
  // DRF field errors: { field: ["msg"] }, named by the field, never its key (ERR-07).
  const first = Object.entries(d).find(([, v]) => typeof v === "string" || Array.isArray(v));
  if (!first) return "";
  const [field, msgs] = first;
  const said = reworded(Array.isArray(msgs) ? msgs.join(" ") : String(msgs));
  return field === "non_field_errors" ? said : `${labelOf(field)}: ${said}`;
}

/** A field key as a label: `first_name` → "First name". */
const labelOf = (key: string) => {
  const words = key.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** DRF's stock field messages in the SIS's words. */
const reworded = (msg: string) =>
  msg
    .replace(/^Ensure this field has no more than (\d+) characters\.$/, "up to $1 characters.")
    .replace(/^This field (is required|may not be blank|may not be null)\.$/, "required.");

/**
 * The platform's words only when they are a sentence meant for people (FR-028): no brace or
 * bracket, field key, class or exception name, id or status code; "" otherwise.
 */
export function peopleWords(text: string | null | undefined): string {
  const s = (text ?? "").trim();
  if (!s) return "";
  if (/[{}[\]<>]/.test(s)) return "";
  if (/\b[a-z][a-z0-9]*(_[a-z0-9]+)+\b/.test(s)) return "";
  if (/\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)+\b/.test(s)) return "";
  if (/\b(traceback|exception|errno|stack)\b/i.test(s)) return "";
  if (/\bid\b\s*[:=#]?\s*\d+|\b\d{5,}\b/i.test(s)) return "";
  if (/\b(status|http)\s*(code\s*)?[1-5]\d\d\b/i.test(s)) return "";
  return s;
}

/** The backend's own words for a failure, when they are meant for people, or the caller's fallback. */
export function errorMessage(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as Partial<SisApiError> & { error?: string; message?: string };
  return peopleWords(e.detail) || peopleWords(e.error) || peopleWords(e.message) || fallback;
}

/** The backend's text as it came, for matching a known refusal; never shown. */
function rawDetail(err: unknown): string {
  const d = (err as Partial<SisApiError> | undefined)?.detail;
  return typeof d === "string" ? d : "";
}

/** How long a throttled (429) call should wait before its one retry, from `Retry-After` or DRF's "Expected available in N seconds". */
export function throttleWaitMs(retryAfter: string | null | undefined, detail: string): number {
  const header = Number(retryAfter);
  const seconds =
    Number.isFinite(header) && header > 0
      ? header
      : Number(detail.match(/available in (\d+) second/)?.[1] ?? 1);
  return Math.min(seconds, 10) * 1000;
}

export function errorStatus(err: unknown): number | string | undefined {
  if (!err || typeof err !== "object") return undefined;
  return (err as Partial<SisApiError>).status;
}

/** The user the DM refused a group change for: "User with ID <id> does not exist or does not belong to platform <key>." (D-82). */
export function blockingUserId(err: unknown): number | null {
  const m = rawDetail(err).match(/User with ID (\d+) does not exist or does not belong/);
  return m ? Number(m[1]) : null;
}

/** The fields a DM validation refusal names, `{ details: { key: "message" } }`, as [key, message] pairs (D-66). */
export function fieldErrors(err: unknown): [string, string][] {
  const data = (err as Partial<SisApiError> | undefined)?.data;
  const details = data && typeof data === "object" ? (data as { details?: unknown }).details : null;
  if (!details || typeof details !== "object" || Array.isArray(details)) return [];
  return Object.entries(details).flatMap(([key, value]) =>
    (Array.isArray(value) ? value : [value])
      .filter((m): m is string => typeof m === "string")
      .map((m): [string, string] => [key, m]),
  );
}

/** Why a whole import was refused (D-24): someone in the file isn't a member, or the import is off for the course. */
export function importRefusal(err: unknown): "nonMember" | "importOff" | null {
  if (errorStatus(err) !== 403) return null;
  return /not on this platform/i.test(rawDetail(err)) ? "nonMember" : "importOff";
}

/** A refusal because the platform turned the feature off (D-24): a 403 saying "… not enabled …". */
export function featureOff(err: unknown): boolean {
  if (errorStatus(err) !== 403) return false;
  const data = (err as Partial<SisApiError> | undefined)?.data;
  return /\bnot enabled\b/i.test(`${rawDetail(err)} ${typeof data === "string" ? data : ""}`);
}

/** A failed read's or write's words (D-53): no connection, no answer in time, a refusal, else the platform's reason, else the fallback. */
export function failureText(
  err: unknown,
  words: { network: string; timeout: string; forbidden: string; generic: string },
): string {
  const status = errorStatus(err);
  if (status === "FETCH_ERROR") return words.network;
  if (status === "TIMEOUT_ERROR") return words.timeout;
  if (status === 403) return words.forbidden;
  return errorMessage(err, words.generic);
}

/** A row the field import refused, in the SIS's terms; rows count from 1, the header not counted (D-145). */
export type ImportRowProblem =
  | { row: number; kind: "noKey" | "noType" }
  | { row: number; kind: "badType"; type: string }
  | { row: number; kind: "refused"; reason: string };

/** The rows a field import's 207 answer refused, each with its reason. */
export function importRowProblems(
  errors: readonly { index: number; error: string }[] | undefined,
): ImportRowProblem[] {
  return (errors ?? []).map(({ index, error }) => {
    const row = index + 1;
    if (/^slug is required$/i.test(error)) return { row, kind: "noKey" };
    const type = /^Invalid field_type:(.*)$/i.exec(error)?.[1].trim();
    if (type !== undefined) return type ? { row, kind: "badType", type } : { row, kind: "noType" };
    return { row, kind: "refused", reason: peopleWords(error) };
  });
}
