/** pb3d: the recorder behind Allow. Signed in: one yes to C-LOC through answerConsent. Signed out or no shell: nothing. */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { C_LOC } from "@/src/shell/consents";

const answerConsent = vi.hoisted(() => vi.fn());
const shell = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/src/shell/consent", () => ({ answerConsent }));
vi.mock("@/src/shell/Shell", () => ({ useShellIfAny: () => shell.current }));

const { useRecordLocationYes } = await import("../consent");
const make = (status: "signedIn" | "signedOut") => {
  const state = { status };   // one object: useSyncExternalStore needs a stable snapshot
  return { api: { id: "api" }, analytics: { id: "an" }, session: { subscribe: () => () => undefined, getState: () => state } };
};

beforeEach(() => { answerConsent.mockReset(); answerConsent.mockResolvedValue(undefined); shell.current = null; });

describe("useRecordLocationYes", () => {
  it("signed in: records one yes to C-LOC with the shell's api and analytics, and says go on", async () => {
    shell.current = make("signedIn");
    const { result } = renderHook(() => useRecordLocationYes());
    expect(await result.current()).toBe(true);
    expect(answerConsent).toHaveBeenCalledTimes(1);
    const [deps, words, yes] = answerConsent.mock.calls[0]!;
    expect(words).toBe(C_LOC);
    expect(yes).toBe(true);
    expect(deps.api).toEqual({ id: "api" });
    expect(deps.surface).toMatch(/\.explore$/);
  });

  it("a save that fails says so (false): the phone is not asked", async () => {
    shell.current = make("signedIn");
    answerConsent.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useRecordLocationYes());
    expect(await result.current()).toBe(false);
  });

  it("signed out: nothing is recorded, and it says go on", async () => {
    shell.current = make("signedOut");
    const { result } = renderHook(() => useRecordLocationYes());
    expect(await result.current()).toBe(true);
    expect(answerConsent).not.toHaveBeenCalled();
  });

  it("no shell at all (fixtures): nothing is recorded, and it says go on", async () => {
    const { result } = renderHook(() => useRecordLocationYes());
    expect(await result.current()).toBe(true);
    expect(answerConsent).not.toHaveBeenCalled();
  });
});
