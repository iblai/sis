import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import config from "../lib/iblai/config";

const session = vi.hoisted(() => ({
  signIn: vi.fn<() => void>(),
  signInWorked: vi.fn<() => void>(),
}));
vi.mock("../lib/iblai/sign-in", () => session);
vi.mock("../lib/iblai/auth-utils", () => ({ LOCAL_STORAGE_KEYS: { DM_TOKEN: "dm_token" } }));

const SIGNED_IN: Record<string, string> = {
  dm_token: "tok",
  userData: JSON.stringify({ user_nicename: "ada" }),
  current_tenant: JSON.stringify({ key: "acme" }),
};
const CHECK = `${config.dmUrl()}/api/ai-mentor/orgs/acme/users/ada/recently-accessed-mentors/`;

/** A fresh module (the ask in flight is module state) in a tab holding `stored`, the DM answering the check `answer`. */
async function tab(answer: number | Error, stored = SIGNED_IN) {
  vi.resetModules();
  Object.assign(globalThis, {
    window: { localStorage: { getItem: (k: string) => stored[k] ?? null } },
  });
  const ask = vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) throw answer;
    return new Response(null, { status: answer });
  });
  vi.stubGlobal("fetch", ask);
  return { ...(await import("../lib/iblai/session-check")), ask };
}

beforeEach(() => {
  session.signIn.mockClear();
  session.signInWorked.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { window?: unknown }).window;
});

describe("signInIfSessionEnded", () => {
  it("signs in again when the check answers 'not signed in', asked with the session's token and no cookies", async () => {
    const { signInIfSessionEnded, ask } = await tab(401);
    await expect(signInIfSessionEnded()).resolves.toBe(true);
    expect(session.signIn).toHaveBeenCalledTimes(1);
    expect(session.signInWorked).not.toHaveBeenCalled();
    expect(ask).toHaveBeenCalledTimes(1);
    const [url, init] = ask.mock.calls[0];
    expect(url).toBe(CHECK);
    expect(init).toMatchObject({ credentials: "omit", headers: { Authorization: "Token tok" } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("leaves the refusal standing when the session holds, an answer counting as the session working", async () => {
    for (const status of [200, 204]) {
      session.signInWorked.mockClear();
      const { signInIfSessionEnded } = await tab(status);
      await expect(signInIfSessionEnded()).resolves.toBe(false);
      expect(session.signInWorked).toHaveBeenCalledTimes(1);
    }
    session.signInWorked.mockClear();
    for (const status of [403, 404, 429, 500]) {
      const { signInIfSessionEnded } = await tab(status);
      await expect(signInIfSessionEnded()).resolves.toBe(false);
    }
    expect(session.signInWorked).not.toHaveBeenCalled();
    expect(session.signIn).not.toHaveBeenCalled();
  });

  it("leaves the refusal standing when the check gets no answer", async () => {
    const { signInIfSessionEnded } = await tab(new TypeError("Failed to fetch"));
    await expect(signInIfSessionEnded()).resolves.toBe(false);
    expect(session.signIn).not.toHaveBeenCalled();
    expect(session.signInWorked).not.toHaveBeenCalled();
  });

  it("asks once for refusals that arrive together, and again for a later one", async () => {
    const { signInIfSessionEnded, ask } = await tab(401);
    const together = [signInIfSessionEnded(), signInIfSessionEnded(), signInIfSessionEnded()];
    expect(await Promise.all(together)).toEqual([true, true, true]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(session.signIn).toHaveBeenCalledTimes(1);
    await signInIfSessionEnded();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("names the person and the session's platform in the path, encoded", async () => {
    const { signInIfSessionEnded, ask } = await tab(200, {
      dm_token: "tok",
      userData: JSON.stringify({ user_nicename: "a b/c" }),
      tenant: "x&y",
    });
    await signInIfSessionEnded();
    expect(ask.mock.calls[0][0]).toBe(
      `${config.dmUrl()}/api/ai-mentor/orgs/x%26y/users/a%20b%2Fc/recently-accessed-mentors/`,
    );
  });

  it("asks nothing without a person or a platform to name", async () => {
    const noPerson = { dm_token: "tok", current_tenant: SIGNED_IN.current_tenant };
    const noPlatform = { dm_token: "tok", userData: SIGNED_IN.userData };
    for (const stored of [noPerson, noPlatform]) {
      const { signInIfSessionEnded, ask } = await tab(401, stored);
      await expect(signInIfSessionEnded()).resolves.toBe(false);
      expect(ask).not.toHaveBeenCalled();
    }
    expect(session.signIn).not.toHaveBeenCalled();
  });

  it("sends no credential when the session holds no token, and signs in on the DM's 401", async () => {
    const { signInIfSessionEnded, ask } = await tab(401, {
      userData: SIGNED_IN.userData,
      current_tenant: SIGNED_IN.current_tenant,
    });
    await expect(signInIfSessionEnded()).resolves.toBe(true);
    expect(ask.mock.calls[0][1]?.headers).toEqual({});
    expect(session.signIn).toHaveBeenCalledTimes(1);
  });
});
