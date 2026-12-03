/**
 * The DM reads a record's custom fields back as a list of
 * `{slug, name, field_type, value}` (`[]` when empty) but takes them on PUT as
 * `{slug: value}`; the app keeps the PUT shape everywhere.
 */
export function customFieldsBySlug(raw: unknown): Record<string, unknown> {
  if (Array.isArray(raw)) {
    return Object.fromEntries(
      raw
        .filter((f): f is { slug: string; value?: unknown } => !!f && typeof f.slug === "string")
        .map((f) => [f.slug, f.value]),
    );
  }
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

/** Each custom field's name as the platform gives it on a record read, by slug (a student can't read the field list). */
export function customFieldNames(raw: unknown): Record<string, string> {
  if (!Array.isArray(raw)) return {};
  return Object.fromEntries(
    raw
      .filter(
        (f): f is { slug: string; name: string } =>
          !!f && typeof f.slug === "string" && typeof f.name === "string" && !!f.name,
      )
      .map((f) => [f.slug, f.name]),
  );
}

/**
 * The PUT body's custom fields with `""` for every optional field the form
 * never touched: the DM refuses `null` but stores an empty row for `""`, and
 * only stored rows reach the student's own read. A required field stays out
 * until it holds a value.
 */
/** This admin's changes since the form opened, laid over the record as it stands now (D-119). */
export function ownChanges<T extends Record<string, unknown>>(
  current: T,
  opened: Record<string, unknown>,
  edited: Record<string, unknown>,
): T {
  const merged: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(edited)) if (value !== opened[key]) merged[key] = value;
  return merged as T;
}

export function withEveryField(
  custom: Record<string, unknown>,
  definitions: readonly { slug: string; required?: boolean }[],
): Record<string, unknown> {
  const untouched = Object.fromEntries(
    definitions.filter((f) => !f.required && !(f.slug in custom)).map((f) => [f.slug, ""]),
  );
  return { ...untouched, ...custom };
}
