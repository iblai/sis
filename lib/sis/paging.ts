type Answer<E> = { data?: unknown; error?: E };

/**
 * Every row of a paged list, read page by page until a page says there is no more (D-25, D-60).
 * `get` fetches page `index` (0-based); `page` reads a page's rows and whether another follows.
 */
export async function readAll<T, E>(
  get: (index: number) => Answer<E> | PromiseLike<Answer<E>>,
  page: (body: unknown) => { rows: T[]; more: boolean },
): Promise<{ data: T[] } | { error: E }> {
  const all: T[] = [];
  for (let index = 0; ; index++) {
    const res = await get(index);
    if (res.error) return { error: res.error };
    const { rows, more } = page(res.data);
    all.push(...rows);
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
