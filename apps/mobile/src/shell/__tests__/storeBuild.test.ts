// pn13: the store-build marker. Only "1" turns it on; blank, "0" and anything else leave it off.
import { afterEach, describe, expect, it, vi } from "vitest";
import { isStoreBuild, storeBuildFrom } from "../storeBuild";

afterEach(() => vi.unstubAllEnvs());

describe("the store-build marker", () => {
  it("is on only for 1", () => {
    expect(storeBuildFrom("1")).toBe(true);
    expect(storeBuildFrom(" 1 ")).toBe(true);
    for (const v of [undefined, "", " ", "0", "true", "yes", "fixture"]) expect(storeBuildFrom(v)).toBe(false);
  });

  it("reads EXPO_PUBLIC_STORE_BUILD; unset means a dev, preview or test build", () => {
    expect(isStoreBuild()).toBe(false);
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect(isStoreBuild()).toBe(true);
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "0");
    expect(isStoreBuild()).toBe(false);
  });
});
