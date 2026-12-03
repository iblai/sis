import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { pageLoadSummary, parsePageLoad, routePatterns } from "../e2e/run-report";

const routes = routePatterns(
  fs.readFileSync(
    new URL("../specs/001-port-existing-sis/contracts/routes.md", import.meta.url),
    "utf8",
  ),
);
const routeOf = (p: string) => routes.find((r) => r.re.test(p))?.route;

describe("the run report", () => {
  it("maps an opened path to its row of contracts/routes.md, the first match winning", () => {
    expect(routes).toHaveLength(21);
    expect(routeOf("/")).toBe("/");
    expect(routeOf("/sso-login-complete")).toBe("/sso-login-complete");
    expect(routeOf("/error/404")).toBe("/error/<code>");
    expect(routeOf("/api/auth-redirect")).toBe("/api/auth-redirect");
    expect(routeOf("/platform/acme")).toBe("/platform/<key>");
    expect(routeOf("/platform/acme/students/jane.doe")).toBe("/platform/<key>/students/<username>");
    expect(routeOf("/platform/acme/notifications")).toBe("/platform/<key>/notifications[/<id>]");
    expect(routeOf("/platform/acme/notifications/12")).toBe("/platform/<key>/notifications[/<id>]");
    expect(routeOf("/platform/acme/onboarding/agent-1")).toBe(
      "/platform/<key>/onboarding[/<agentId>]",
    );
    expect(routeOf("/platform/acme/nope")).toBe("/platform/<key>/<anything else>");
    expect(routeOf("/platform/acme/nope/deeper")).toBeUndefined();
  });

  it("reads open()'s annotation and summarises page loads for SC-009", () => {
    expect(parsePageLoad("/platform/acme 1234 /")).toEqual({
      landed: "/platform/acme",
      ms: 1234,
      asked: "/",
      slowed: false,
    });
    expect(parsePageLoad("/platform/acme 40000 /platform/acme slowed").slowed).toBe(true);
    expect(pageLoadSummary([])).toBe("page loads: none recorded");
    expect(
      pageLoadSummary([
        { landed: "/a", ms: 2_000 },
        { landed: "/b", ms: 12_000 },
        { landed: "/c", ms: 31_000 },
        { landed: "/throttled", ms: 45_000, slowed: true },
      ]),
    ).toBe("page loads: 33% of 3 complete within 10 s · slowest /c 31.0 s · over 30 s: /c 31.0 s");
    expect(pageLoadSummary([{ landed: "/held", ms: 60_000, slowed: true }])).toBe(
      "page loads: none recorded",
    );
  });
});
