import { describe, expect, it } from "vitest";
import config from "../lib/iblai/config";
import {
  createOrganizationUrl,
  firstRunTarget,
  formAsks,
  isSampleOrg,
  isTrialUser,
  loginReturnUrl,
  onboardingFlow,
} from "../lib/iblai/house-journeys";

const main = "main";
const mainOnly = [{ key: "main", is_admin: false }];
const withOwn = [{ key: "main" }, { key: "acme", is_admin: true }];

describe("isTrialUser", () => {
  it("is the OS rule: on the community organization, not its admin, nowhere else", () => {
    expect(isTrialUser("main", mainOnly, main)).toBe(true);
    expect(isTrialUser("main", withOwn, main)).toBe(false);
    expect(isTrialUser("acme", withOwn, main)).toBe(false);
    expect(isTrialUser("main", [{ key: "main", is_admin: true }], main)).toBe(false);
  });
});

describe("the checkout links", () => {
  it("nest this app inside the login page", () => {
    const url = new URL(loginReturnUrl("http://localhost:3000", "crm"));
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("app")).toBe("crm");
    expect(url.searchParams.get("redirect-to")).toBe("http://localhost:3000");
  });
  it("send a new organization's admin through the $0 checkout and back", () => {
    const url = new URL(createOrganizationUrl("http://localhost:3000", "someone@example.com"));
    expect(url.pathname.endsWith("/api/service/stripe/checkout/redirect/credits-free-plan/")).toBe(
      true,
    );
    const back = url.searchParams.get("redirect_url") ?? "";
    expect(
      back.startsWith(`${new URL(loginReturnUrl("x")).origin}/login?app=mentor&redirect-to=`),
    ).toBe(true);
    expect(new URL(back).searchParams.get("redirect-to")).toBe("http://localhost:3000");
    expect(url.searchParams.get("cancel_url")).toBe(back);
    expect(url.searchParams.get("email")).toBe("someone@example.com");
  });
  it("is the direct join URL for the hosted SIS, byte for byte", () => {
    expect(createOrganizationUrl(config.appUrl())).toBe(
      "https://api.iblai.app/dm/api/service/stripe/checkout/redirect/credits-free-plan/?redirect_url=https%3A%2F%2Flogin.iblai.app%2Flogin%3Fapp%3Dmentor%26redirect-to%3Dhttps%253A%252F%252Fsis.iblai.me&cancel_url=https%3A%2F%2Flogin.iblai.app%2Flogin%3Fapp%3Dmentor%26redirect-to%3Dhttps%253A%252F%252Fsis.iblai.me",
    );
  });
});

describe("onboardingFlow", () => {
  it("members always get the member flow", () => {
    expect(onboardingFlow({ isAdmin: false, flowParam: "admin", formReady: false })).toBe("user");
  });
  it("admins get the member flow when one is configured, the setup flow otherwise, `?flow=` winning", () => {
    expect(onboardingFlow({ isAdmin: true, formReady: true })).toBe("user");
    expect(onboardingFlow({ isAdmin: true, formReady: false })).toBe("admin");
    expect(onboardingFlow({ isAdmin: true, formReady: true, flowParam: "admin" })).toBe("admin");
    expect(onboardingFlow({ isAdmin: true, formReady: false, agentId: "abc" })).toBe("user");
  });
});

describe("firstRunTarget", () => {
  it("sends an admin until the setup flow is completed", () => {
    expect(firstRunTarget({ isAdmin: true, completed: false, asks: false, submitted: false })).toBe(
      "admin",
    );
    expect(
      firstRunTarget({ isAdmin: true, completed: true, asks: true, submitted: false }),
    ).toBeNull();
  });
  it("sends a member while the organization's form waits for their answers", () => {
    expect(firstRunTarget({ isAdmin: false, completed: false, asks: true, submitted: false })).toBe(
      "user",
    );
    expect(
      firstRunTarget({ isAdmin: false, completed: false, asks: true, submitted: true }),
    ).toBeNull();
    expect(
      firstRunTarget({ isAdmin: false, completed: false, asks: false, submitted: false }),
    ).toBeNull();
  });
});

describe("formAsks", () => {
  const question = { fields: [{ key: "role" }] };
  it("asks only when the form is on and a section holds a question", () => {
    expect(formAsks({ enabled: true, sections: [{ fields: [] }, question] })).toBe(true);
    expect(formAsks({ enabled: false, sections: [question] })).toBe(false);
    // Agents alone: the flow saves nothing, so the gate must not send (D-71).
    expect(formAsks({ enabled: true, sections: [] })).toBe(false);
    expect(formAsks({ enabled: true, sections: [{ fields: null }, {}] })).toBe(false);
  });
});

describe("isSampleOrg", () => {
  it("is the community platform and nothing else", () => {
    expect(isSampleOrg("main", main)).toBe(true);
    expect(isSampleOrg("acme", main)).toBe(false);
    expect(isSampleOrg("", main)).toBe(false);
    expect(isSampleOrg(null, main)).toBe(false);
  });
});
