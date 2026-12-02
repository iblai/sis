/** Why the SIS itself must leave the page: an ended session, or another tab's switch of platform. */
export type ForcedLeave = { kind: "session" } | { kind: "platform"; platform: string };

type Hold = (why: ForcedLeave, go: () => void) => boolean;

let hold: Hold | null = null;

/** The page says how to hold a forced leave while it has unsaved changes; null to stop. */
export function holdForcedLeave(next: Hold | null): void {
  hold = next;
}

/** Leaves at once, or once the person has seen that their unsaved changes will be lost (AUTH-16, AUTH-18). */
export function forcedLeave(why: ForcedLeave, go: () => void): void {
  if (!hold?.(why, go)) go();
}
