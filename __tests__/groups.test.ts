import { describe, expect, it } from "vitest";
import { matchName, nameTaken, parseNames, planAddMany } from "@/lib/sis/groups";
import type { PlatformUser } from "@/lib/sis/types";

const u = (user_id: number, username: string, email: string): PlatformUser => ({
  user_id,
  username,
  email,
});
const ada = u(1, "ada", "Ada@Example.org");
const adam = u(2, "adam", "adam@example.org");
const grace = u(3, "grace", "grace@example.org");

describe("parseNames", () => {
  it("splits on lines, spaces, commas and semicolons, each name once", () => {
    expect(parseNames("ada\ngrace, adam;ada  \n\n zed")).toEqual(["ada", "grace", "adam", "zed"]);
  });
  it("reads nothing from blanks", () => {
    expect(parseNames(" \n,; ")).toEqual([]);
  });
});

describe("matchName", () => {
  it("matches a username exactly, at any rank", () => {
    expect(matchName("ada", [adam, grace, ada])).toBe(ada);
    expect(matchName("Ada", [ada])).toBeNull();
  });
  it("matches an email ignoring case", () => {
    expect(matchName("ada@example.ORG", [adam, ada])).toBe(ada);
  });
  it("finds no one on a partial match", () => {
    expect(matchName("ad", [ada, adam])).toBeNull();
  });
});

describe("planAddMany", () => {
  it("sorts names into who joins, who was already in and who wasn't found", () => {
    const plan = planAddMany(
      ["ada", "grace", "zed", "ADA@example.org"],
      { ada: [adam, ada], grace: [grace], "ADA@example.org": [ada] },
      [3],
    );
    expect(plan).toEqual({ joins: [ada], already: [grace], missing: ["zed"] });
  });
});

describe("nameTaken", () => {
  const groups = [
    { id: 1, name: "Homeroom A" },
    { id: 2, name: "Homeroom A2" },
  ];
  it("refuses another group's name ignoring case and spaces", () => {
    expect(nameTaken(groups, "  homeroom a ")).toBe(true);
    expect(nameTaken(groups, "Homeroom")).toBe(false);
  });
  it("never counts a group's own name", () => {
    expect(nameTaken(groups, "HOMEROOM A", 1)).toBe(false);
    expect(nameTaken(groups, "homeroom a2", 1)).toBe(true);
  });
});
