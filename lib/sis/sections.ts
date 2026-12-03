import { qs } from "./qs";
import type {
  CourseHomeMetadata,
  LmsCourse,
  LmsEnrollment,
  SearchCourse,
  SearchPage,
} from "./types";
import type { GradeLevel, Period, Room, Section, SisMetadata, Subject, Term } from "./metadata";

/** An LMS course run joined with the school's section data and its teachers. */
export interface SectionRow {
  course: LmsCourse;
  section?: Section;
  term?: Term;
  subject?: Subject;
  gradeLevel?: GradeLevel;
  room?: Room;
  period?: Period;
}

/** "Name · Term" when the term is known, else "Name · run", else the name. */
export const sectionLabel = (r: SectionRow): string =>
  r.term
    ? `${r.course.name} · ${r.term.name}`
    : r.course.run
      ? `${r.course.name} · ${r.course.run}`
      : r.course.name;

export interface SectionFilters {
  termId?: string;
  subjectId?: string;
  gradeLevelId?: string;
  query?: string;
}

/** `course-v1:ORG+NUMBER+RUN` → its parts, or null for anything else. */
export function courseRunParts(
  courseId: string,
): { org: string; number: string; run: string } | null {
  const m = courseId.match(/^course-v1:([^+]+)\+([^+]+)\+([^+]+)$/);
  return m ? { org: m[1], number: m[2], run: m[3] } : null;
}

/** A DM course-search row as the app's course run; org, number and run come from its key. */
export function fromSearchCourse(row: SearchCourse): LmsCourse {
  const parts = courseRunParts(row.course_id);
  return {
    id: row.course_id,
    course_id: row.course_id,
    name: row.name || row.edx_data?.display_name || row.course_id,
    org: parts?.org ?? "",
    number: parts?.number ?? "",
    run: parts?.run,
    start: row.edx_data?.start_date,
    end: row.edx_data?.end_date,
    pacing: row.edx_data?.self_paced ? "self" : "instructor",
    hidden: false,
  };
}

/** The DM course search's page cap (its `MAX_LIMIT`). */
const SEARCH_PAGE = 100;

type Answer<E> = { data?: unknown; error?: E };

/** Every course the DM course search lists for the platform, page by page, in its alphabetical
 * order and each once: its pages have no fixed order otherwise (Waiting on the Platform: List order). */
export async function allCatalogCourses<E>(
  get: (url: string) => Answer<E> | PromiseLike<Answer<E>>,
  tenant: string,
): Promise<{ data: SearchCourse[] } | { error: E }> {
  const courses: SearchCourse[] = [];
  const seen = new Set<string>();
  for (let offset = 0; ; offset += SEARCH_PAGE) {
    const page = await get(
      `/api/search/global/${qs({ content: "courses", tenant, limit: SEARCH_PAGE, offset, return_facet: false, alphabetical: true })}`,
    );
    if (page.error) return { error: page.error };
    const { results = [], next } = (page.data ?? {}) as SearchPage;
    for (const r of results) {
      if (r.type !== "course" || seen.has(r.data.course_id)) continue;
      seen.add(r.data.course_id);
      courses.push(r.data);
    }
    if (!next || !results.length) return { data: courses };
  }
}

/** The courses the school placed in a term that `listed` leaves out — past terms, closed enrollment, hidden runs (R7). */
export function placedUnlisted(listed: readonly LmsCourse[], meta: SisMetadata | null): string[] {
  const ids = new Set(listed.map((c) => c.id));
  const placed = (meta?.sections ?? []).filter((s) => s.termId).map((s) => s.courseId);
  return [...new Set(placed)].filter((id) => !ids.has(id)).sort();
}

/** A placed course named by the learning platform's course metadata; the key stands in without it. */
export function fromCourseMetadata(id: string, meta?: CourseHomeMetadata | null): LmsCourse {
  const parts = courseRunParts(id);
  return {
    id,
    course_id: id,
    name: meta?.title || id,
    org: meta?.org || parts?.org || "",
    number: meta?.number || parts?.number || "",
    run: parts?.run,
    start: meta?.start,
    end: meta?.end,
    pacing: meta?.is_self_paced ? "self" : "instructor",
    hidden: false,
  };
}

/** A user's LMS enrollment as the course run it is in (a student's own course list). */
export function fromEnrollment(e: LmsEnrollment): LmsCourse {
  const id = e.course_details.course_id;
  const parts = courseRunParts(id);
  return {
    id,
    course_id: id,
    name: e.course_details.course_name || id,
    org: parts?.org ?? "",
    number: parts?.number ?? "",
    run: parts?.run,
    start: e.course_details.course_start,
    end: e.course_details.course_end,
    hidden: false,
  };
}

export function joinSections(
  courses: readonly LmsCourse[],
  meta: SisMetadata | null,
): SectionRow[] {
  const byId = <T extends { id: string }>(rows: readonly T[]) =>
    new Map(rows.map((r) => [r.id, r]));
  const sections = new Map((meta?.sections ?? []).map((s) => [s.courseId, s]));
  const terms = byId(meta?.terms ?? []);
  const subjects = byId(meta?.subjects ?? []);
  const levels = byId(meta?.gradeLevels ?? []);
  const rooms = byId(meta?.rooms ?? []);
  const periods = byId(meta?.periods ?? []);
  return courses.map((course) => {
    const section = sections.get(course.id);
    return {
      course,
      section,
      term: section?.termId ? terms.get(section.termId) : undefined,
      subject: section?.subjectId ? subjects.get(section.subjectId) : undefined,
      gradeLevel: section?.gradeLevelId ? levels.get(section.gradeLevelId) : undefined,
      room: section?.roomId ? rooms.get(section.roomId) : undefined,
      period: section?.periodId ? periods.get(section.periodId) : undefined,
    };
  });
}

/** Client-side filters over the bounded run list — the one stated exception to server-side lists. */
export function filterSections(rows: readonly SectionRow[], f: SectionFilters): SectionRow[] {
  const q = f.query?.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.termId || r.section?.termId === f.termId) &&
      (!f.subjectId || r.section?.subjectId === f.subjectId) &&
      (!f.gradeLevelId || r.section?.gradeLevelId === f.gradeLevelId) &&
      (!q ||
        r.course.name.toLowerCase().includes(q) ||
        r.course.id.toLowerCase().includes(q) ||
        (r.course.number ?? "").toLowerCase().includes(q)),
  );
}

/** Sort: newest term first, then course name; courses outside any term last (CRS-02). */
export function sortSections(rows: readonly SectionRow[]): SectionRow[] {
  return [...rows].sort((a, b) => {
    if (!a.term !== !b.term) return a.term ? -1 : 1;
    const ta = a.term?.start ?? "";
    const tb = b.term?.start ?? "";
    if (ta !== tb) return ta < tb ? 1 : -1;
    return a.course.name.localeCompare(b.course.name);
  });
}

/** Whether two placements hold the same values, whatever their key or day order (D-124). */
export function samePlacement(a?: Section, b?: Section): boolean {
  const canon = (s?: Section) =>
    s
      ? JSON.stringify([
          s.courseId,
          s.termId ?? null,
          s.subjectId ?? null,
          s.gradeLevelId ?? null,
          s.roomId ?? null,
          s.periodId ?? null,
          s.days?.length ? [...s.days].sort() : null,
          s.credits ?? null,
          s.seats ?? null,
        ])
      : null;
  return canon(a) === canon(b);
}

/** Replace or add one section row; the list is written whole afterwards. */
export function upsertSection(sections: readonly Section[], next: Section): Section[] {
  const i = sections.findIndex((s) => s.courseId === next.courseId);
  if (i < 0) return [...sections, next];
  const out = [...sections];
  out[i] = next;
  return out;
}

/** Which of a placement's numbers break CRS-41's rules: 0 is kept; a negative, credits between halves or seats that aren't whole are refused. */
export function placementProblems(s: Pick<Section, "credits" | "seats">): {
  credits: boolean;
  seats: boolean;
} {
  return {
    credits: s.credits !== undefined && (s.credits < 0 || !Number.isInteger(s.credits * 2)),
    seats: s.seats !== undefined && (s.seats < 0 || !Number.isInteger(s.seats)),
  };
}
