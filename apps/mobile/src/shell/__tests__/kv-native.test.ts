import * as SecureStore from "expo-secure-store";
import { describe, expect, it, vi } from "vitest";
// The native file by its full name: in tests the .web.ts twin wins otherwise.
import { kv } from "../kv.ts";

describe("native store", () => {
  it("keeps values in the keychain (expo-secure-store)", async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValueOnce("v");
    expect(await kv.get("k")).toBe("v");
    await kv.set("k", "v2");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("k", "v2");
    await kv.remove("k");
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("k");
  });
});
