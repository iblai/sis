/** Whether a watched group carries the app's name for this student ("Guardians of jane", "jane 的监护人"). */
export const namesStudent = (name: string, username: string) =>
  name.split(/\s+/).includes(username);

type EventChoices = Record<string, string> | string[] | undefined;

/** The events a guardian is subscribed to: every one the platform offers its watchers (D-60). */
export const allEvents = (choices: EventChoices): string[] =>
  Array.isArray(choices) ? [...choices] : Object.keys(choices ?? {});

/** A guardian's events in the platform's words; an event it doesn't name keeps its code. */
export const eventNames = (
  events: readonly string[] | undefined,
  choices: EventChoices,
): string[] => (events ?? []).map((e) => (!Array.isArray(choices) && choices?.[e]) || e);
