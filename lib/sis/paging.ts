type Answer<E> = { data?: unknown; error?: E };

/**
 * Every row of a paged list, read page by page until a page says there is no more (D-25, D-60).
 * `get` fetches page `index` (0-based); `page` reads a page's rows and whether another follows.
 * The lists page in no fixed order, so a row a later page repeats is dropped (Waiting on the
 * Platform: List order); a row is known by its `id`, else by its whole value.
 */
export async function readAll<T, E>(
  get: (index: number) => Answer<E> | PromiseLike<Answer<E>>,
  page: (body: unknown) => { rows: T[]; more: boolean },
): Promise<{ data: T[] } | { error: E }> {
  const all: T[] = [];
  const seen = new Set<unknown>();
  for (let index = 0; ; index++) {
    const res = await get(index);
    if (res.error) return { error: res.error };
    const { rows, more } = page(res.data);
    for (const row of rows) {
      const id = (row as { id?: unknown } | null)?.id;
      const key = id ?? JSON.stringify(row);
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(row);
    }
    if (!more || !rows.length) return { data: all };
  }
}

/** A DM page `{data, next}`, also when wrapped as `{result: {…}}` (the credentials app). */
export const dataPage = <T>(body: unknown): { rows: T[]; more: boolean } => {
  const b = (body ?? {}) as { result?: unknown };
  const p = (b.result ?? b) as { data?: T[]; next?: string | null };
  return { rows: p.data ?? [], more: !!p.next };
};

/** A DRF limit/offset page `{results, next}`. */
export const resultsPage = <T>(body: unknown): { rows: T[]; more: boolean } => {
  const p = (body ?? {}) as { results?: T[]; next?: string | null };
  return { rows: p.results ?? [], more: !!p.next };
};

/**
 * The rows of `page` that no earlier page showed (List order), for a pager read one page at a
 * time; `shown` keeps each page's keys, so a page read again replaces its own.
 */
export function unseenRows<T>(
  shown: Map<number, Set<unknown>>,
  page: number,
  rows: T[],
  key: (row: T) => unknown,
): T[] {
  shown.set(page, new Set(rows.map(key)));
  const earlier = [...shown].filter(([p]) => p < page).map(([, keys]) => keys);
  return rows.filter((row) => !earlier.some((keys) => keys.has(key(row))));
}
