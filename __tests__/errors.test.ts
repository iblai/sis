import { describe, expect, it } from "vitest";

import {
  detailFromBody,
  errorMessage,
  errorStatus,
  failureText,
  throttleWaitMs,
} from "../lib/sis/errors";

describe("failureText", () => {
  const words = { network: "No connection", forbidden: "No permission", generic: "Went wrong" };
  it("says no connection, a refusal, the platform's reason or the fallback (D-53)", () => {
    expect(failureText({ status: "FETCH_ERROR", detail: "" }, words)).toBe("No connection");
    expect(failureText({ status: 403, detail: "Nope." }, words)).toBe("No permission");
    expect(failureText({ status: 500, detail: "Database down." }, words)).toBe("Database down.");
    expect(failureText({ status: 500, detail: "" }, words)).toBe("Went wrong");
    expect(failureText(undefined, words)).toBe("Went wrong");
  });
});

describe("detailFromBody", () => {
  it("reads DRF's detail, as a string or a list", () => {
    expect(detailFromBody({ detail: "Not found." })).toBe("Not found.");
    expect(detailFromBody({ detail: ["Pass", "one"] })).toBe("Pass one");
  });
  it("reads the AXD, the instructor API and Studio shapes", () => {
    expect(detailFromBody({ error: true, message: "No data" })).toBe("No data");
    expect(detailFromBody({ error: "Course not found" })).toBe("Course not found");
    expect(detailFromBody({ developer_message: "Bad key" })).toBe("Bad key");
  });
  it("reads the DM's validation details, which name the field, over its generic error", () => {
    expect(
      detailFromBody({
        error: "Validation failed",
        details: { enrollment_status: "Field 'enrollment_status' is required." },
      }),
    ).toBe("Field 'enrollment_status' is required.");
    expect(detailFromBody({ error: "Validation failed", details: { a: ["One.", "Two."] } })).toBe(
      "One. Two.",
    );
    expect(detailFromBody({ error: "Validation failed", details: { a: 1 } })).toBe(
      "Validation failed",
    );
  });
  it("names the field of a DRF field error", () => {
    expect(detailFromBody({ name: ["This field is required."] })).toBe(
      "name: This field is required.",
    );
    expect(detailFromBody({ count: 3, slug: "taken" })).toBe("slug: taken");
  });
  it("says nothing for an HTML page, an empty body or only non-string fields", () => {
    expect(detailFromBody("<html>500</html>")).toBe("");
    expect(detailFromBody(undefined)).toBe("");
    expect(detailFromBody({})).toBe("");
    expect(detailFromBody({ count: 3 })).toBe("");
  });
});

describe("errorMessage / errorStatus", () => {
  it("prefers detail, then error, then message, then the fallback", () => {
    expect(errorMessage({ detail: "d", error: "e" }, "f")).toBe("d");
    expect(errorMessage({ error: "e", message: "m" }, "f")).toBe("e");
    expect(errorMessage({ message: "m" }, "f")).toBe("m");
    expect(errorMessage({ detail: "" }, "f")).toBe("f");
    expect(errorMessage("nope", "f")).toBe("f");
    expect(errorMessage(null, "f")).toBe("f");
  });
  it("reads the status", () => {
    expect(errorStatus({ status: 403, detail: "" })).toBe(403);
    expect(errorStatus({ status: "FETCH_ERROR" })).toBe("FETCH_ERROR");
    expect(errorStatus(undefined)).toBeUndefined();
  });
});

describe("throttleWaitMs", () => {
  it("takes the Retry-After header first, then DRF's wording, then one second, capped at ten", () => {
    expect(throttleWaitMs("3", "Request was throttled. Expected available in 7 seconds.")).toBe(
      3000,
    );
    expect(throttleWaitMs(null, "Request was throttled. Expected available in 7 seconds.")).toBe(
      7000,
    );
    expect(
      throttleWaitMs(undefined, "Request was throttled. Expected available in 1 second."),
    ).toBe(1000);
    expect(throttleWaitMs("", "")).toBe(1000);
    expect(throttleWaitMs("60", "")).toBe(10_000);
  });
});
