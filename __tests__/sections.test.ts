import { describe, expect, it } from "vitest";

import {
  allCatalogCourses,
  courseRunParts,
  filterSections,
  fromCourseMetadata,
  fromEnrollment,
  fromSearchCourse,
  joinSections,
  placedUnlisted,
  placementProblems,
  samePlacement,
  sectionLabel,
  sortSections,
  upsertSection,
} from "../lib/sis/sections";
import { EMPTY_SIS_METADATA, type SisMetadata } from "../lib/sis/metadata";
import type { LmsCourse } from "../lib/sis/types";

const course = (id: string, name: string, start?: string): LmsCourse => ({
  id,
  course_id: id,
  name,
  org: "Org",
  number: id.split("+")[1] ?? "",
  run: id.split("+")[2] ?? "",
  start,
});

const meta: SisMetadata = {
  ...EMPTY_SIS_METADATA,
  terms: [
    { id: "t1", yearId: "y", name: "Fall", start: "2026-09-01", end: "2027-01-15" },
    { id: "t2", yearId: "y", name: "Spring", start: "2027-01-16", end: "2027-06-30" },
  ],
  subjects: [{ id: "s1", name: "Math" }],
  gradeLevels: [{ id: "g9", name: "Grade 9", order: 9 }],
  rooms: [{ id: "r1", name: "101" }],
  periods: [{ id: "p1", name: "1st", startTime: "08:00", endTime: "08:50" }],
  sections: [
    {
      courseId: "course-v1:Org+Alg+Fall",
      termId: "t1",
      subjectId: "s1",
      gradeLevelId: "g9",
      roomId: "r1",
      periodId: "p1",
    },
    { courseId: "course-v1:Org+Bio+Spring", termId: "t2" },
  ],
};

const courses = [
  course("course-v1:Org+Alg+Fall", "Algebra"),
  course("course-v1:Org+Bio+Spring", "Biology"),
  course("course-v1:Org+Art+Open", "Art", "2026-01-01"),
];

describe("fromEnrollment", () => {
  const enrollment = (course_id: string, course_name: string) => ({
    created: "2026-09-01T00:00:00Z",
    mode: "audit",
    is_active: true,
    user: "jane",
    course_details: { course_id, course_name, course_start: "2026-09-01T00:00:00Z" },
  });
  it("maps a user's enrollment onto the course run it is in", () => {
    expect(fromEnrollment(enrollment("course-v1:Org+Alg+Fall", "Algebra"))).toEqual({
      id: "course-v1:Org+Alg+Fall",
      course_id: "course-v1:Org+Alg+Fall",
      name: "Algebra",
      org: "Org",
      number: "Alg",
      run: "Fall",
      start: "2026-09-01T00:00:00Z",
      end: undefined,
      hidden: false,
    });
  });
  it("falls back to the id as the name and leaves the parts empty for an old-style key", () => {
    const run = fromEnrollment(enrollment("Org/Alg/Fall", ""));
    expect(run.name).toBe("Org/Alg/Fall");
    expect(run.org).toBe("");
    expect(run.run).toBeUndefined();
  });
});

describe("fromSearchCourse", () => {
  it("maps a course-search row onto the app's course run, the org from its key", () => {
    expect(
      fromSearchCourse({
        course_id: "course-v1:Org+Alg+Fall",
        name: "Algebra",
        edx_data: { start_date: "2026-09-01T08:00:00Z", end_date: "2027-01-15T23:59:00Z" },
      }),
    ).toEqual({
      id: "course-v1:Org+Alg+Fall",
      course_id: "course-v1:Org+Alg+Fall",
      name: "Algebra",
      org: "Org",
      number: "Alg",
      run: "Fall",
      start: "2026-09-01T08:00:00Z",
      end: "2027-01-15T23:59:00Z",
      pacing: "instructor",
      hidden: false,
    });
  });

  it("reads a self-paced run from edX's flag (D-113)", () => {
    const row = { course_id: "course-v1:Org+Art+Open", edx_data: { self_paced: true } };
    expect(fromSearchCourse(row).pacing).toBe("self");
    expect(
      fromCourseMetadata("course-v1:Org+Art+Open", { title: "Art", is_self_paced: true }).pacing,
    ).toBe("self");
    expect(fromCourseMetadata("course-v1:Org+Art+Open").pacing).toBe("instructor");
  });

  it("falls back to edX's display name, then the id, and leaves an old-style key's parts empty", () => {
    const named = fromSearchCourse({
      course_id: "course-v1:Org+Bio+Spring",
      name: "",
      edx_data: { display_name: "Biology" },
    });
    expect(named.name).toBe("Biology");
    const run = fromSearchCourse({ course_id: "Org/Art/Open", edx_data: null });
    expect(run).toMatchObject({ name: "Org/Art/Open", org: "", number: "" });
    expect(run.run).toBeUndefined();
  });
});

describe("samePlacement", () => {
  it("compares values, not key or day order, and tells a missing placement apart (D-124)", () => {
    const a = { courseId: "c", termId: "t", days: ["wed", "mon"] as const, credits: 0 };
    const b = { credits: 0, days: ["mon", "wed"] as const, termId: "t", courseId: "c" };
    expect(samePlacement({ ...a, days: [...a.days] }, { ...b, days: [...b.days] })).toBe(true);
    expect(samePlacement({ courseId: "c", days: [] }, { courseId: "c" })).toBe(true);
    expect(samePlacement({ courseId: "c", seats: 0 }, { courseId: "c" })).toBe(false);
    expect(samePlacement({ courseId: "c", termId: "t" }, { courseId: "c", termId: "u" })).toBe(
      false,
    );
    expect(samePlacement(undefined, undefined)).toBe(true);
    expect(samePlacement({ courseId: "c" }, undefined)).toBe(false);
  });
});

describe("allCatalogCourses", () => {
  const row = (course_id: string) => ({ type: "course", data: { course_id } });

  it("pages through the course search to the last page and keeps only courses", async () => {
    const urls: string[] = [];
    const pages = [
      { results: [row("a"), { type: "program", data: { course_id: "p" } }], next: "more" },
      { results: [row("b")], next: null },
    ];
    const result = await allCatalogCourses((url) => {
      urls.push(url);
      return { data: pages[urls.length - 1] };
    }, "acme");
    expect(result).toEqual({ data: [{ course_id: "a" }, { course_id: "b" }] });
    expect(urls).toEqual([
      "/api/search/global/?content=courses&tenant=acme&limit=100&offset=0&return_facet=false&alphabetical=true",
      "/api/search/global/?content=courses&tenant=acme&limit=100&offset=100&return_facet=false&alphabetical=true",
    ]);
  });

  it("lists a course a later page repeats once (List order)", async () => {
    const pages = [
      { results: [row("a"), row("b")], next: "more" },
      { results: [row("b"), row("c")], next: null },
    ];
    let i = 0;
    const result = await allCatalogCourses(() => ({ data: pages[i++] }), "acme");
    expect(result).toEqual({ data: [{ course_id: "a" }, { course_id: "b" }, { course_id: "c" }] });
  });

  it("stops on an empty or missing page and returns the first error", async () => {
    const empty = { data: { results: [], next: "more" } };
    expect(await allCatalogCourses(async () => empty, "acme")).toEqual({ data: [] });
    expect(await allCatalogCourses(() => ({}), "acme")).toEqual({ data: [] });
    const error = { status: 503, detail: "Unavailable" };
    expect(await allCatalogCourses(async () => ({ error }), "acme")).toEqual({ error });
  });
});

describe("courseRunParts", () => {
  it("splits a course key", () => {
    expect(courseRunParts("course-v1:Org+Alg+Fall")).toEqual({
      org: "Org",
      number: "Alg",
      run: "Fall",
    });
    expect(courseRunParts("Org/Alg/Fall")).toBeNull();
  });
});

describe("joinSections", () => {
  it("attaches the section row and its lookups", () => {
    const rows = joinSections(courses, meta);
    expect(rows[0].term?.name).toBe("Fall");
    expect(rows[0].subject?.name).toBe("Math");
    expect(rows[0].gradeLevel?.name).toBe("Grade 9");
    expect(rows[0].room?.name).toBe("101");
    expect(rows[0].period?.name).toBe("1st");
    expect(rows[1].term?.name).toBe("Spring");
    expect(rows[1].subject).toBeUndefined();
    expect(rows[2].section).toBeUndefined();
  });
  it("works without metadata", () => {
    expect(joinSections(courses, null).every((r) => !r.section)).toBe(true);
  });
});

describe("filterSections and sortSections", () => {
  const rows = joinSections(courses, meta);
  it("filters by term, subject, level and text", () => {
    expect(filterSections(rows, { termId: "t1" }).map((r) => r.course.name)).toEqual(["Algebra"]);
    expect(filterSections(rows, { subjectId: "s1" })).toHaveLength(1);
    expect(filterSections(rows, { gradeLevelId: "g9" })).toHaveLength(1);
    expect(filterSections(rows, { query: "bio" }).map((r) => r.course.name)).toEqual(["Biology"]);
    expect(filterSections(rows, { query: "ART" })).toHaveLength(1);
    expect(filterSections(rows, {})).toHaveLength(3);
  });
  it("sorts newest term first, then name, with courses outside any term last", () => {
    const more = joinSections(
      [
        ...courses,
        course("course-v1:Org+Zoo+New", "Zoology", "2030-01-01"),
        course("course-v1:Org+Bot+Fall", "Botany"),
      ],
      {
        ...meta,
        sections: [...meta.sections, { courseId: "course-v1:Org+Bot+Fall", termId: "t1" }],
      },
    );
    expect(sortSections(more).map((r) => r.course.name)).toEqual([
      "Biology",
      "Algebra",
      "Botany",
      "Art",
      "Zoology",
    ]);
  });
});

describe("placedUnlisted and fromCourseMetadata", () => {
  it("lists once each course placed in a term that the search leaves out", () => {
    const past = "course-v1:Org+Chem+Past";
    const placed: SisMetadata = {
      ...meta,
      sections: [
        ...meta.sections,
        { courseId: past, termId: "t1" },
        { courseId: past, termId: "t1" },
        { courseId: "course-v1:Org+Drama+Draft", credits: 1 },
      ],
    };
    expect(placedUnlisted(courses, placed)).toEqual([past]);
    expect(placedUnlisted(courses, null)).toEqual([]);
  });

  it("names a placed course from the learning platform, else by its key", () => {
    const id = "course-v1:Org+Chem+Past";
    expect(
      fromCourseMetadata(id, {
        title: "Chemistry",
        number: "CHEM-1",
        org: "Org",
        start: "2025-09-01T00:00:00Z",
        end: null,
      }),
    ).toMatchObject({ id, course_id: id, name: "Chemistry", number: "CHEM-1", run: "Past" });
    expect(fromCourseMetadata(id, null)).toMatchObject({
      name: id,
      org: "Org",
      number: "Chem",
      run: "Past",
    });
    expect(fromCourseMetadata("Org/Chem/Past")).toMatchObject({
      name: "Org/Chem/Past",
      org: "",
      number: "",
      run: undefined,
    });
  });
});

describe("sectionLabel", () => {
  it("names the term, else the run, else the course alone", () => {
    const rows = joinSections(courses, meta);
    expect(sectionLabel(rows[0])).toBe(`${rows[0].course.name} · Fall`);
    expect(sectionLabel({ course: course("course-v1:Org+Alg+Spring", "Algebra") })).toBe(
      "Algebra · Spring",
    );
    expect(sectionLabel({ course: course("solo", "Art") })).toBe("Art");
  });
});

describe("upsertSection", () => {
  it("replaces or adds by course id without mutating", () => {
    const next = upsertSection(meta.sections, { courseId: "course-v1:Org+Alg+Fall", termId: "t2" });
    expect(next[0].termId).toBe("t2");
    expect(meta.sections[0].termId).toBe("t1");
    expect(upsertSection(meta.sections, { courseId: "new" })).toHaveLength(3);
  });
});

describe("placementProblems", () => {
  it("keeps 0 and unset, and halves of credits (CRS-41)", () => {
    expect(placementProblems({})).toEqual({ credits: false, seats: false });
    expect(placementProblems({ credits: 0, seats: 0 })).toEqual({ credits: false, seats: false });
    expect(placementProblems({ credits: 1.5, seats: 30 })).toEqual({
      credits: false,
      seats: false,
    });
  });
  it("refuses negatives, credits between halves and seats that aren't whole", () => {
    expect(placementProblems({ credits: -1, seats: -1 })).toEqual({ credits: true, seats: true });
    expect(placementProblems({ credits: 1.25, seats: 2.5 })).toEqual({
      credits: true,
      seats: true,
    });
  });
});
