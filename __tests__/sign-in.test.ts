import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  redirectToAuthSpa: vi.fn<(...args: unknown[]) => Promise<void>>(),
  handleTenantSwitch: vi.fn<(...args: unknown[]) => Promise<void>>(),
}));
vi.mock("../lib/iblai/auth-utils", () => sdk);

/** A fresh module (its latch is module state) in a tab at `/platform/acme/students?invite=1#row`. */
async function tab(returned?: number) {
  vi.resetModules();
  const stored = new Map<string, string>();
  if (returned !== undefined) stored.set("sis_sign_in_returned", String(returned));
  const assign = vi.fn<(url: string) => void>();
  Object.assign(globalThis, {
    window: {
      location: { pathname: "/platform/acme/students", search: "?invite=1", hash: "#row", assign },
    },
    sessionStorage: {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => stored.set(k, v),
      removeItem: (k: string) => stored.delete(k),
    },
  });
  return { ...(await import("../lib/iblai/sign-in")), assign, stored };
}

beforeEach(() => {
  sdk.redirectToAuthSpa.mockClear();
  sdk.handleTenantSwitch.mockClear();
});
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
});

describe("signIn", () => {
  it("sends concurrent callers through one forced round trip that keeps the page asked for", async () => {
    const { signIn, stored } = await tab();
    signIn();
    signIn();
    signIn({ platformKey: "other" });
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledTimes(1);
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledWith(
      "/platform/acme/students?invite=1#row",
      undefined,
      false,
      true,
      true,
    );
    // Leaving marks nothing: only a return with a session can loop (D-49).
    expect(stored.size).toBe(0);
  });

  it("passes the page and platform a caller names", async () => {
    const { signIn } = await tab();
    signIn({ redirectTo: "/platform/b/groups", platformKey: "b", logout: true });
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledWith("/platform/b/groups", "b", true, true, true);
  });

  it("shows the error page for a 'not signed in' straight after the sign-in app handed back a session, instead of looping", async () => {
    const { signIn, signInReturned, assign, stored } = await tab();
    signInReturned();
    expect(stored.has("sis_sign_in_returned")).toBe(true);
    signIn();
    expect(assign).toHaveBeenCalledWith("/error/401");
    expect(sdk.redirectToAuthSpa).not.toHaveBeenCalled();
    expect(stored.has("sis_sign_in_returned")).toBe(false);
  });

  it("never reads a sign-out and in, straight after a return, as a loop", async () => {
    const { signIn, signInReturned, assign } = await tab();
    signInReturned();
    signIn({ logout: true });
    expect(assign).not.toHaveBeenCalled();
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledWith(
      "/platform/acme/students?invite=1#row",
      undefined,
      true,
      true,
      true,
    );
  });

  it("starts a new round trip for someone who came back without a session, as a second link does", async () => {
    const first = await tab();
    first.signIn();
    const second = await tab();
    second.signIn();
    expect(second.assign).not.toHaveBeenCalled();
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledTimes(2);
  });

  it("starts a new round trip once a platform answer showed the last one worked", async () => {
    const first = await tab(Date.now() - 1_000);
    first.signInWorked();
    expect(first.stored.has("sis_sign_in_returned")).toBe(false);
    first.signIn();
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledTimes(1);
  });

  it("starts a new round trip for an expiry well after the last one", async () => {
    const { signIn, LOOP_WINDOW_MS } = await tab(Date.now() - 61_000);
    expect(LOOP_WINDOW_MS).toBe(60_000);
    signIn();
    expect(sdk.redirectToAuthSpa).toHaveBeenCalledTimes(1);
  });

  it("does nothing on the server", async () => {
    const { signIn, signInReturned, signInWorked, switchPlatform, stored } = await tab();
    delete (globalThis as { window?: unknown }).window;
    signIn();
    switchPlatform("b");
    signInReturned();
    signInWorked();
    expect(sdk.redirectToAuthSpa).not.toHaveBeenCalled();
    expect(sdk.handleTenantSwitch).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
  });
});

describe("switchPlatform", () => {
  it("shares the latch with signIn", async () => {
    const { signIn, switchPlatform } = await tab();
    switchPlatform("b", true);
    switchPlatform("c");
    signIn();
    expect(sdk.handleTenantSwitch).toHaveBeenCalledTimes(1);
    expect(sdk.handleTenantSwitch).toHaveBeenCalledWith("b", true);
    expect(sdk.redirectToAuthSpa).not.toHaveBeenCalled();
  });
});
