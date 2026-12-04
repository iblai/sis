/** Issuing the platform's credentials (D-29, D-106): who already holds one, and who a group's students are. */
import { roleOf } from "./format";
import type { Assertion, GroupUser, PlatformUser } from "./types";

/** The course an assertion names: the DM sends `{name, course_id}`, older rows a string. */
const courseOf = (a: Assertion) =>
  typeof a.course === "string" ? a.course : (a.course?.course_id ?? "");

/** Whether a member holds this credential for this course: issued, not revoked, not expired. */
export function holdsCredential(
  assertions: Assertion[],
  entityId: string,
  courseId: string,
  now = Date.now(),
): boolean {
  return assertions.some(
    (a) =>
      a.credentialDetails?.entityId === entityId &&
      courseOf(a) === courseId &&
      !a.revoked &&
      !(a.expires && Date.parse(a.expires) <= now),
  );
}

/**
 * A group's students: its members the directory lists with neither flag, as Students lists them
 * (D-106). `directory` holds each member's directory row, `undefined` for one it no longer lists.
 */
export function groupStudents(
  members: GroupUser[],
  directory: Map<string, PlatformUser | undefined>,
): GroupUser[] {
  return members.filter((m) => {
    const row = directory.get(m.username);
    return !!row && roleOf(row) === "student";
  });
}
