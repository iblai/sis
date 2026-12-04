import { describe, expect, it } from "vitest";

import { groupStudents, holdsCredential } from "../lib/sis/credentials";
import type { Assertion, GroupUser, PlatformUser } from "../lib/sis/types";

const now = Date.parse("2026-12-04T12:00:00Z");
const assertion = (over: Partial<Assertion>): Assertion => ({
  entityId: "a1",
  issuedOn: "2026-01-01",
  recipient: { identity: "ada" },
  credentialDetails: { entityId: "cred" },
  course: { name: "Algebra", course_id: "course-v1:x+A+1" },
  ...over,
});

describe("holdsCredential", () => {
  it("finds the credential for the course", () => {
    expect(holdsCredential([assertion({})], "cred", "course-v1:x+A+1", now)).toBe(true);
    expect(
      holdsCredential([assertion({ course: "course-v1:x+A+1" })], "cred", "course-v1:x+A+1", now),
    ).toBe(true);
  });
  it("ignores another credential, another course, a revoked or an expired one", () => {
    const course = "course-v1:x+A+1";
    expect(holdsCredential([assertion({})], "other", course, now)).toBe(false);
    expect(holdsCredential([assertion({})], "cred", "course-v1:x+B+1", now)).toBe(false);
    expect(holdsCredential([assertion({ revoked: true })], "cred", course, now)).toBe(false);
    expect(
      holdsCredential([assertion({ expires: "2026-12-01T00:00:00Z" })], "cred", course, now),
    ).toBe(false);
    expect(
      holdsCredential([assertion({ expires: "2027-12-01T00:00:00Z" })], "cred", course, now),
    ).toBe(true);
    expect(holdsCredential([assertion({ course: null })], "cred", course, now)).toBe(false);
    expect(holdsCredential([], "cred", course)).toBe(false);
  });
});

describe("groupStudents", () => {
  const member = (id: number, username: string): GroupUser => ({ id, username });
  const row = (username: string, flags: Partial<PlatformUser> = {}): PlatformUser => ({
    user_id: 1,
    username,
    email: `${username}@example.org`,
    ...flags,
  });
  it("keeps the members the directory lists with neither flag", () => {
    const directory = new Map<string, PlatformUser | undefined>([
      ["ada", row("ada")],
      ["bob", row("bob", { is_staff: true })],
      ["cy", row("cy", { is_admin: true })],
      ["dee", undefined],
    ]);
    const members = ["ada", "bob", "cy", "dee", "eve"].map((u, i) => member(i, u));
    expect(groupStudents(members, directory).map((m) => m.username)).toEqual(["ada"]);
  });
});
