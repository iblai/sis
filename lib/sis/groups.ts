import type { PlatformUser } from "@/lib/sis/types";

/** Add Many's names: split on lines, spaces, commas and semicolons, each once. */
export function parseNames(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
}

/** The directory row a name means: its username exactly, or its email ignoring case. */
export function matchName(name: string, rows: PlatformUser[]): PlatformUser | null {
  const email = name.toLowerCase();
  return (
    rows.find((u) => u.username === name) ??
    rows.find((u) => u.email && u.email.toLowerCase() === email) ??
    null
  );
}

export interface AddManyPlan {
  /** Found and not yet in the group. */
  joins: PlatformUser[];
  /** Found and already in the group. */
  already: PlatformUser[];
  /** Names nobody matched. */
  missing: string[];
}

/** Sorts Add Many's names by what the directory answered for each (`found[name]`) and who is in. */
export function planAddMany(
  names: string[],
  found: Record<string, PlatformUser[]>,
  memberIds: number[],
): AddManyPlan {
  const plan: AddManyPlan = { joins: [], already: [], missing: [] };
  const seen = new Set<number>();
  for (const name of names) {
    const hit = matchName(name, found[name] ?? []);
    if (!hit) plan.missing.push(name);
    else if (seen.has(hit.user_id)) continue;
    else {
      seen.add(hit.user_id);
      (memberIds.includes(hit.user_id) ? plan.already : plan.joins).push(hit);
    }
  }
  return plan;
}

/** Whether another group already has this name, ignoring case; a group's own name never counts (D-114). */
export function nameTaken(
  groups: { id: number; name: string }[],
  name: string,
  ownId?: number,
): boolean {
  const wanted = name.trim().toLowerCase();
  return groups.some((g) => g.id !== ownId && g.name.trim().toLowerCase() === wanted);
}
