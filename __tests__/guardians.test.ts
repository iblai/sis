import { describe, expect, it } from "vitest";
import { allEvents, eventNames, namesStudent } from "@/lib/sis/guardians";

describe("namesStudent", () => {
  it("matches the username as a whole word in every locale's group name", () => {
    expect(namesStudent("Guardians of jane", "jane")).toBe(true);
    expect(namesStudent("Tutores de jane", "jane")).toBe(true);
    expect(namesStudent("jane 的监护人", "jane")).toBe(true);
  });
  it("does not match another student or an unrelated group", () => {
    expect(namesStudent("Guardians of jane2", "jane")).toBe(false);
    expect(namesStudent("Grade 9 cohort", "jane")).toBe(false);
    expect(namesStudent("", "jane")).toBe(false);
  });
});

describe("guardian events", () => {
  const choices = {
    USER_NOTIF_CREDENTIALS: "Credentials Issued",
    COURSE_SCHEDULE_CHANGE: "Course Schedule Change",
  };
  it("subscribes to every event the platform lists, whichever shape it answers (D-60)", () => {
    expect(allEvents(choices)).toEqual(["USER_NOTIF_CREDENTIALS", "COURSE_SCHEDULE_CHANGE"]);
    expect(allEvents(["A", "B"])).toEqual(["A", "B"]);
    expect(allEvents(undefined)).toEqual([]);
  });
  it("names a guardian's events in the platform's words, keeping a code it doesn't name", () => {
    expect(eventNames(["USER_NOTIF_CREDENTIALS", "NEW_EVENT"], choices)).toEqual([
      "Credentials Issued",
      "NEW_EVENT",
    ]);
    expect(eventNames(["A"], ["A"])).toEqual(["A"]);
    expect(eventNames(undefined, choices)).toEqual([]);
  });
});
