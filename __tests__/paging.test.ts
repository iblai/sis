import { describe, expect, it } from "vitest";

import { dataPage, readAll, resultsPage } from "../lib/sis/paging";

describe("readAll", () => {
  it("reads every page until one says there is no more (D-25)", async () => {
    const asked: number[] = [];
    const pages = [
      { data: [1, 2], next: "p2" },
      { result: { data: [3], next: "p3" } },
      { data: [4], next: null },
    ];
    const res = await readAll<number, string>((i) => {
      asked.push(i);
      return { data: pages[i] };
    }, dataPage);
    expect(res).toEqual({ data: [1, 2, 3, 4] });
    expect(asked).toEqual([0, 1, 2]);
  });

  it("stops on an empty page even if it claims more, and fails with the first error", async () => {
    expect(await readAll(() => ({ data: { results: [], next: "again" } }), resultsPage)).toEqual({
      data: [],
    });
    const failing = await readAll<number, string>(
      (i) => (i === 0 ? { data: { results: [1], next: "p2" } } : { error: "E2E outage" }),
      resultsPage,
    );
    expect(failing).toEqual({ error: "E2E outage" });
  });

  it("reads pages that say nothing as empty", () => {
    expect(dataPage(undefined)).toEqual({ rows: [], more: false });
    expect(resultsPage(null)).toEqual({ rows: [], more: false });
  });
});
