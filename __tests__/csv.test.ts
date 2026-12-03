import { describe, expect, it } from "vitest";

import { buildImportCsv, parseCsv, parseImportRows, refusedRows, toCsv } from "../lib/sis/csv";

describe("parseCsv", () => {
  it("reads quotes, escaped quotes, embedded commas and newlines", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,"x\ny"\n')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "x\ny"],
    ]);
  });
  it("drops blank lines and a BOM", () => {
    expect(parseCsv("﻿a,b\n\n ,\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(parseCsv("")).toEqual([]);
  });
});

describe("toCsv", () => {
  it("keeps a cell a spreadsheet would run as a formula as text (D-117)", () => {
    expect(toCsv(["a"], [["=SUM(A1)"], ["+1"], ["-x"], ["@me"], ["\tx"], ["plain"]])).toBe(
      "a\r\n'=SUM(A1)\r\n'+1\r\n'-x\r\n'@me\r\n'\tx\r\nplain\r\n",
    );
    expect(toCsv(["a"], [["=a,b"]])).toBe('a\r\n"\'=a,b"\r\n');
  });

  it("quotes what needs quoting", () => {
    expect(
      toCsv(
        ["a", "b"],
        [
          ["x,y", 'q"r'],
          [null, 3],
        ],
      ),
    ).toBe('a,b\r\n"x,y","q""r"\r\n,3\r\n');
  });
});

describe("parseImportRows", () => {
  it("reads a header in any order and derives usernames", () => {
    const { rows, errors } = parseImportRows(
      "name,email,country\nAda Lovelace,ada@example.org,GB\n,grace.h@example.org,",
    );
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { email: "ada@example.org", username: "ada", name: "Ada Lovelace", country: "GB" },
      { email: "grace.h@example.org", username: "grace.h", name: "grace.h", country: "" },
    ]);
  });
  it("reads positional rows without a header and reports bad emails with their line", () => {
    const { rows, errors } = parseImportRows(
      "ada@example.org,ada,Ada,GB\nnot-an-email,x,X,\n,x,X,\n,,,",
    );
    expect(rows).toHaveLength(1);
    expect(errors).toEqual([
      { line: 2, value: "not-an-email" },
      { line: 3, value: "" },
    ]);
  });
  it("is empty for an empty file", () => {
    expect(parseImportRows("")).toEqual({ rows: [], errors: [] });
  });
});

describe("refusedRows", () => {
  const rows = [
    { email: "ada@example.org", username: "ada", name: "Ada", country: "" },
    { email: "bo@example.org", username: "bo", name: "Bo", country: "" },
    { email: "cy@example.org", username: "cy", name: "Cy", country: "" },
  ];
  it("keeps the rows the platform refused, by email ignoring case or by username (D-96)", () => {
    const left = refusedRows(rows, {
      row_errors: [{ email: "ADA@example.org" }, { username: "cy" }],
    });
    expect(left.map((r) => r.username)).toEqual(["ada", "cy"]);
  });
  it("keeps every row when the whole file was refused, and none when all went in", () => {
    expect(refusedRows(rows, { general_errors: [{}], row_errors: [] })).toHaveLength(3);
    expect(refusedRows(rows, { general_errors: [], row_errors: [] })).toEqual([]);
  });
});

describe("buildImportCsv", () => {
  it("writes the LMS's four columns without a header", () => {
    expect(
      buildImportCsv([
        { email: "ada@example.org", username: "ada", name: "Ada, L", country: "GB" },
        { email: "g@example.org", username: "g", name: "G", country: "" },
      ]),
    ).toBe('ada@example.org,ada,"Ada, L",GB\ng@example.org,g,G,');
  });
});
