import { describe, expect, it } from "vitest";

import {
  blockingUserId,
  detailFromBody,
  errorMessage,
  errorStatus,
  failureText,
  featureOff,
  fieldErrors,
  importRefusal,
  importRowProblems,
  peopleWords,
  throttleWaitMs,
} from "../lib/sis/errors";

describe("peopleWords", () => {
  it("keeps a sentence meant for people (FR-028)", () => {
    expect(peopleWords("Course email isn’t enabled for this course.")).toBe(
      "Course email isn’t enabled for this course.",
    );
    expect(peopleWords("  ")).toBe("");
    expect(peopleWords(undefined)).toBe("");
  });
  it("drops keys, classes, objects, ids and codes (ERR-07)", () => {
    for (const raw of [
      "UserPlatformLinkView: Invalid user. {'user_id': 7}",
      "non_field_errors: The fields name, platform must make a unique set.",
      "Invalid user [7]",
      "Traceback (most recent call last)",
      "User with ID 4242 was not found",
      "Request failed with status code 500",
      "<html>Bad Gateway</html>",
    ])
      expect(peopleWords(raw)).toBe("");
  });
});

describe("fieldErrors", () => {
  it("lists the fields a DM validation refusal names, and nothing for any other error (D-66)", () => {
    const refusal = {
      status: 400,
      detail: "",
      data: {
        error: "Validation failed",
        details: { enrollment_status: "Field ’enrollment_status’ is required.", tags: ["Bad", 3] },
      },
    };
    expect(fieldErrors(refusal)).toEqual([
      ["enrollment_status", "Field ’enrollment_status’ is required."],
      ["tags", "Bad"],
    ]);
    expect(fieldErrors({ status: 400, detail: "", data: { details: ["not a map"] } })).toEqual([]);
    expect(fieldErrors({ status: 500, detail: "", data: "<html>" })).toEqual([]);
    expect(fieldErrors(undefined)).toEqual([]);
  });
});

describe("importRefusal", () => {
  it("tells a non-member in the file from an import that is off, and passes anything else (D-24)", () => {
    expect(importRefusal({ status: 403, detail: "User not on this platform." })).toBe("nonMember");
    expect(importRefusal({ status: 403, detail: "" })).toBe("importOff");
    expect(importRefusal({ status: 403, detail: "You do not have permission." })).toBe("importOff");
    expect(importRefusal({ status: 500, detail: "User not on this platform." })).toBeNull();
    expect(importRefusal(undefined)).toBeNull();
  });
});

describe("featureOff", () => {
  it("names a feature the platform turned off, from a JSON detail or a text body (D-24)", () => {
    const template = "Notification template editing is not enabled for this platform.";
    expect(featureOff({ status: 403, detail: template })).toBe(true);
    const email = "Email is not enabled for this course.";
    expect(featureOff({ status: 403, detail: "", data: email })).toBe(true);
    expect(featureOff({ status: 403, detail: "You do not have permission." })).toBe(false);
    expect(featureOff({ status: 400, detail: template })).toBe(false);
    expect(featureOff(undefined)).toBe(false);
  });
});

describe("blockingUserId", () => {
  it("reads the user a group change was refused for (D-82), and nothing else", () => {
    const refusal = detailFromBody({
      non_field_errors: ["User with ID 4321 does not exist or does not belong to platform acme."],
    });
    expect(blockingUserId({ status: 400, detail: refusal })).toBe(4321);
    expect(blockingUserId({ status: 400, detail: "Group name taken." })).toBeNull();
    expect(blockingUserId(undefined)).toBeNull();
  });
});

describe("failureText", () => {
  const words = {
    network: "No connection",
    timeout: "No answer in time",
    forbidden: "No permission",
    generic: "Went wrong",
  };
  it("says no connection, a refusal, the platform's reason or the fallback (D-53)", () => {
    expect(failureText({ status: "FETCH_ERROR", detail: "" }, words)).toBe("No connection");
    expect(failureText({ status: "TIMEOUT_ERROR", detail: "" }, words)).toBe("No answer in time");
    expect(
      failureText({ status: 500, detail: "UserPlatformLinkView: Invalid user. {}" }, words),
    ).toBe("Went wrong");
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
  it("names a DRF field error by its label, in the SIS's words (ERR-07)", () => {
    expect(detailFromBody({ name: ["This field is required."] })).toBe("Name: required.");
    expect(detailFromBody({ name: ["Ensure this field has no more than 255 characters."] })).toBe(
      "Name: up to 255 characters.",
    );
    expect(detailFromBody({ first_name: ["This field may not be blank."] })).toBe(
      "First name: required.",
    );
    expect(detailFromBody({ non_field_errors: ["The dates overlap."] })).toBe("The dates overlap.");
    expect(detailFromBody({ count: 3, slug: "taken" })).toBe("Slug: taken");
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

describe("importRowProblems", () => {
  it("names each refused row from 1, header not counted, with its reason in the SIS's terms (D-145)", () => {
    expect(
      importRowProblems([
        { index: 1, error: "Invalid field_type: colour" },
        { index: 2, error: "slug is required" },
        { index: 3, error: "Invalid field_type: " },
        { index: 4, error: "This row can’t be stored." },
        { index: 5, error: "bad display_order value" },
      ]),
    ).toEqual([
      { row: 2, kind: "badType", type: "colour" },
      { row: 3, kind: "noKey" },
      { row: 4, kind: "noType" },
      { row: 5, kind: "refused", reason: "This row can’t be stored." },
      { row: 6, kind: "refused", reason: "" },
    ]);
    expect(importRowProblems(undefined)).toEqual([]);
  });
});
