import type { RoleMember } from "./types";

/** The LMS keys a role's member list by the role it was asked for (`{ course_id, staff: [...] }`), never `users`. */
export const roleMembers = (raw: Record<string, unknown>, rolename: string): RoleMember[] => {
  const list = raw[rolename] ?? raw.users;
  return Array.isArray(list) ? (list as RoleMember[]) : [];
};

/** The course role a user holds, from both teacher lists: instructor over staff, `null` for none. */
export const taughtRole = (
  username: string,
  instructors: RoleMember[],
  staff: RoleMember[],
): "instructor" | "staff" | null =>
  instructors.some((u) => u.username === username)
    ? "instructor"
    : staff.some((u) => u.username === username)
      ? "staff"
      : null;
