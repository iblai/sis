import { describe, expect, it } from "vitest";

import { dataPage, readAll, resultsPage, unseenRows } from "../lib/sis/paging";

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

  it("drops a row a later page repeats, known by its id, else its value (List order)", async () => {
    const pages = [
      {
        results: [
          { id: 1, name: "a" },
          { id: 2, name: "b" },
        ],
        next: "p2",
      },
      {
        results: [
          { id: 2, name: "b renamed" },
          { id: 3, name: "c" },
        ],
        next: null,
      },
    ];
    const res = await readAll((i) => ({ data: pages[i] }), resultsPage);
    expect(res).toEqual({
      data: [
        { id: 1, name: "a" },
        { id: 2, name: "b" },
        { id: 3, name: "c" },
      ],
    });
    const plain = [
      { data: ["x", "y"], next: "p2" },
      { data: ["y", "z"], next: null },
    ];
    expect(await readAll((i) => ({ data: plain[i] }), dataPage)).toEqual({ data: ["x", "y", "z"] });
  });

  it("reads pages that say nothing as empty", () => {
    expect(dataPage(undefined)).toEqual({ rows: [], more: false });
    expect(resultsPage(null)).toEqual({ rows: [], more: false });
  });
});

describe("unseenRows", () => {
  it("drops a row an earlier page showed, and keeps a page read again whole", () => {
    const shown = new Map<number, Set<unknown>>();
    const id = (r: { id: number }) => r.id;
    expect(unseenRows(shown, 1, [{ id: 1 }, { id: 2 }], id)).toEqual([{ id: 1 }, { id: 2 }]);
    expect(unseenRows(shown, 2, [{ id: 2 }, { id: 3 }], id)).toEqual([{ id: 3 }]);
    expect(unseenRows(shown, 1, [{ id: 1 }, { id: 3 }], id)).toEqual([{ id: 1 }, { id: 3 }]);
    expect(unseenRows(shown, 2, [{ id: 2 }, { id: 3 }], id)).toEqual([{ id: 2 }]);
  });
});
