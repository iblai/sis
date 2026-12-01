import { describe, expect, it } from "vitest";

import { parseSsoData, resolveSsoRedirectPath } from "../lib/iblai/sso-redirect";

describe("resolveSsoRedirectPath", () => {
  it("takes the page saved before sign-in over the sign-in app's explicit path (D-48)", () => {
    expect(resolveSsoRedirectPath("/platform/acme/groups", "/", { tenant: "acme" })).toBe(
      "/platform/acme/groups",
    );
    expect(
      resolveSsoRedirectPath("/platform/acme/groups", "/platform/acme/tags", { tenant: "acme" }),
    ).toBe("/platform/acme/groups");
  });

  it("keeps the saved page's query and fragment", () => {
    expect(resolveSsoRedirectPath("/students?invite=1#row", "/", {})).toBe(
      "/students?invite=1#row",
    );
  });

  it("takes an explicit path other than / when nothing was saved, query included", () => {
    expect(resolveSsoRedirectPath(null, "/platform/acme/tags", {})).toBe("/platform/acme/tags");
    expect(resolveSsoRedirectPath(null, "/activities?new=1", {})).toBe("/activities?new=1");
  });

  it("falls back to the root", () => {
    expect(resolveSsoRedirectPath(null, null, {})).toBe("/");
    expect(resolveSsoRedirectPath("", "", {})).toBe("/");
    expect(resolveSsoRedirectPath(null, "/", {})).toBe("/");
  });

  it("refuses a saved or explicit path that is not a plain same-origin path", () => {
    for (const bad of [
      ".evil.example/x",
      "@evil.example",
      "//evil.example",
      "/\\evil.example.com",
      "https://evil.example/",
      "evil.example.com",
      "/\t/evil.example",
    ]) {
      expect(resolveSsoRedirectPath(bad, null, {})).toBe("/");
      expect(resolveSsoRedirectPath(null, bad, {})).toBe("/");
      expect(resolveSsoRedirectPath(bad, "/platform/acme/tags", {})).toBe("/platform/acme/tags");
    }
  });

  describe("a path scoped to another organization", () => {
    it("resets to the root when the authenticated org differs, saved or explicit", () => {
      expect(resolveSsoRedirectPath("/platform/other/deals", null, { tenant: "acme" })).toBe("/");
      expect(resolveSsoRedirectPath(null, "/platform/other/deals", { tenant: "acme" })).toBe("/");
    });

    it("keeps the path when the org matches, comparing the decoded key", () => {
      expect(resolveSsoRedirectPath("/platform/acme/deals", null, { tenant: "acme" })).toBe(
        "/platform/acme/deals",
      );
      expect(resolveSsoRedirectPath("/platform/my%20org/tags", null, { tenant: "my org" })).toBe(
        "/platform/my%20org/tags",
      );
      expect(resolveSsoRedirectPath("/platform/my%20org/tags", null, { tenant: "other" })).toBe(
        "/",
      );
    });

    it("keeps the path when no org was authenticated, and leaves non-org paths alone", () => {
      expect(resolveSsoRedirectPath("/platform/other/deals", null, {})).toBe(
        "/platform/other/deals",
      );
      expect(resolveSsoRedirectPath("/settings", null, { tenant: "acme" })).toBe("/settings");
    });
  });
});

describe("parseSsoData", () => {
  it("takes the session object, and refuses a missing, malformed or non-object payload", () => {
    expect(parseSsoData('{"dm_token":"t","tenant":"acme"}')).toEqual({
      dm_token: "t",
      tenant: "acme",
    });
    for (const raw of [null, "", "not-json", "1", '"text"', "null", "[]", '[{"a":1}]'])
      expect(parseSsoData(raw)).toBeNull();
  });
});
