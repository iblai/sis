import { describe, expect, it } from "vitest";
import {
  customFieldNames,
  customFieldsBySlug,
  isBlank,
  missingRequired,
  ownChanges,
  trimmedText,
  withEveryField,
} from "@/lib/sis/demographics";

describe("ownChanges", () => {
  it("keeps another admin's change to a field this one left alone (D-119)", () => {
    const opened = { homeroom: "A1", phone: "1" };
    const current = { homeroom: "B2", phone: "1" };
    const edited = { homeroom: "A1", phone: "2" };
    expect(ownChanges(current, opened, edited)).toEqual({ homeroom: "B2", phone: "2" });
  });
  it("writes a value this admin cleared or added", () => {
    expect(ownChanges({ a: "x" }, { a: "x" }, { a: "", b: "new" })).toEqual({ a: "", b: "new" });
  });
});

describe("customFieldsBySlug", () => {
  it("turns the DM's list into values by slug, every type kept", () => {
    expect(
      customFieldsBySlug([
        { slug: "student_id", name: "Student ID", field_type: "text", value: "abc" },
        { slug: "credits", name: "Credits", field_type: "number", value: 3 },
        { slug: "bus", name: "Bus", field_type: "boolean", value: false },
        { slug: "homeroom", name: "Homeroom", field_type: "text", value: null },
      ]),
    ).toEqual({ student_id: "abc", credits: 3, bus: false, homeroom: null });
  });

  it("passes the PUT shape through and skips entries without a slug", () => {
    expect(customFieldsBySlug({ student_id: "abc" })).toEqual({ student_id: "abc" });
    expect(customFieldsBySlug([{ value: "x" }, null, { slug: "a", value: 1 }])).toEqual({ a: 1 });
  });

  it("is empty for an empty list, null or nothing", () => {
    expect(customFieldsBySlug([])).toEqual({});
    expect(customFieldsBySlug(null)).toEqual({});
    expect(customFieldsBySlug(undefined)).toEqual({});
    expect(customFieldsBySlug("abc")).toEqual({});
  });
});

describe("withEveryField", () => {
  const definitions = [
    { slug: "student_id", required: true },
    { slug: "guardian_name" },
    { slug: "medical_notes", required: false },
  ];

  it("adds an empty value for every optional field the form holds nothing for", () => {
    expect(withEveryField({ student_id: "abc", homeroom: "" }, definitions)).toEqual({
      student_id: "abc",
      homeroom: "",
      guardian_name: "",
      medical_notes: "",
    });
  });

  it("leaves an empty required field out and never overrides a value", () => {
    expect(withEveryField({ guardian_name: "Jane" }, definitions)).toEqual({
      guardian_name: "Jane",
      medical_notes: "",
    });
  });
});

describe("customFieldNames", () => {
  it("names each field the record read gives, by slug", () => {
    expect(
      customFieldNames([
        { slug: "homeroom", name: "Homeroom", value: "7B" },
        { slug: "bus", name: "Bus Route", value: 4 },
      ]),
    ).toEqual({ homeroom: "Homeroom", bus: "Bus Route" });
  });

  it("skips rows without a slug or a name, and anything but a list", () => {
    expect(customFieldNames([{ slug: "x", name: "" }, { name: "Y" }, null])).toEqual({});
    expect(customFieldNames({ homeroom: "7B" })).toEqual({});
    expect(customFieldNames(undefined)).toEqual({});
  });
});

describe("isBlank", () => {
  it("reads nothing, or spaces alone, as blank (D-93)", () => {
    for (const v of [undefined, null, "", "   ", "\t\n"]) expect(isBlank(v)).toBe(true);
    for (const v of ["a", " a ", 0, false]) expect(isBlank(v)).toBe(false);
  });
});

describe("missingRequired", () => {
  it("names each required field left blank, in order, a field of spaces included (D-66)", () => {
    const definitions = [
      { slug: "student_id", required: true },
      { slug: "homeroom" },
      { slug: "enrollment_status", required: true },
      { slug: "grade_level", required: true },
    ];
    expect(
      missingRequired(definitions, { student_id: "   ", homeroom: "", grade_level: "9" }).map(
        (f) => f.slug,
      ),
    ).toEqual(["student_id", "enrollment_status"]);
    expect(
      missingRequired(definitions, {
        student_id: "7",
        enrollment_status: "active",
        grade_level: "9",
      }),
    ).toEqual([]);
  });
});

describe("trimmedText", () => {
  it("trims free text at both ends and leaves choices, dates and numbers as they are (D-93)", () => {
    const definitions = [
      { slug: "homeroom", field_type: "text" },
      { slug: "level", field_type: "text", choices: [" A "] },
      { slug: "status", field_type: "select", choices: ["active"] },
      { slug: "born", field_type: "date" },
    ];
    expect(
      trimmedText(
        {
          homeroom: "  Room 7  ",
          level: " A ",
          status: " active",
          born: "2010-01-01",
          age: 7,
          other: " x ",
        },
        definitions,
      ),
    ).toEqual({
      homeroom: "Room 7",
      level: " A ",
      status: " active",
      born: "2010-01-01",
      age: 7,
      other: " x ",
    });
    expect(trimmedText({ homeroom: 3 }, definitions)).toEqual({ homeroom: 3 });
  });
});
