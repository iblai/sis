import { afterEach, describe, expect, it, vi } from "vitest";
import { forcedLeave, holdForcedLeave } from "@/lib/iblai/forced-leave";

afterEach(() => holdForcedLeave(null));

describe("forcedLeave", () => {
  it("leaves at once when nothing holds it", () => {
    const go = vi.fn<() => void>();
    forcedLeave({ kind: "session" }, go);
    expect(go).toHaveBeenCalledOnce();
  });
  it("waits while the page holds it, and leaves when the page lets it go (AUTH-16, AUTH-18)", () => {
    const go = vi.fn<() => void>();
    const hold = vi.fn<(why: unknown, go: () => void) => boolean>(() => true);
    holdForcedLeave(hold);
    forcedLeave({ kind: "platform", platform: "Acme" }, go);
    expect(hold).toHaveBeenCalledWith({ kind: "platform", platform: "Acme" }, go);
    expect(go).not.toHaveBeenCalled();
    holdForcedLeave(() => false);
    forcedLeave({ kind: "session" }, go);
    expect(go).toHaveBeenCalledOnce();
  });
});
