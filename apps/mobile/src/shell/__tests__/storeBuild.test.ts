// pf20-fix2: made-up content is blocked unless the build is a dev build or carries the exact preview marker.
import { afterEach, describe, expect, it, vi } from "vitest";
import { isStoreBuild, storeBuildFrom } from "../storeBuild";

afterEach(() => vi.unstubAllEnvs());

describe("the made-up content gate", () => {
  it("is closed when the preview marker is missing or misspelt", () => {
    for (const p of [undefined, "", " ", "0", "true", "yes", " 1", "1 ", "l", "production"]) expect(storeBuildFrom(undefined, p, false)).toBe(true);
  });
  it("is open for the exact marker or a dev build, and the store marker always closes it", () => {
    expect(storeBuildFrom(undefined, "1", false)).toBe(false);
    expect(storeBuildFrom(undefined, undefined, true)).toBe(false);
    expect(storeBuildFrom("1", "1", true)).toBe(true);
    expect(storeBuildFrom(" 1 ", "1", false)).toBe(true);
  });
  it("reads both variables from the build", () => {
    vi.stubEnv("EXPO_PUBLIC_PREVIEW_BUILD", undefined);
    expect(isStoreBuild()).toBe(true);
    vi.stubEnv("EXPO_PUBLIC_PREVIEW_BUILD", "true");
    expect(isStoreBuild()).toBe(true);
    vi.stubEnv("EXPO_PUBLIC_PREVIEW_BUILD", "1");
    expect(isStoreBuild()).toBe(false);
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect(isStoreBuild()).toBe(true);
  });
});
