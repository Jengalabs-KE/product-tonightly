import { describe, expect, it } from "vitest";
import { signInProvidersFrom } from "../config";

describe("signInProvidersFrom (EXPO_PUBLIC_SIGNIN_PROVIDERS)", () => {
  it("unset, blank or only spaces: neither provider is on", () => {
    expect(signInProvidersFrom(undefined)).toEqual({ apple: false, google: false });
    expect(signInProvidersFrom("")).toEqual({ apple: false, google: false });
    expect(signInProvidersFrom("  ,  ")).toEqual({ apple: false, google: false });
  });

  it("each listed provider turns on only itself", () => {
    expect(signInProvidersFrom("apple")).toEqual({ apple: true, google: false });
    expect(signInProvidersFrom("google")).toEqual({ apple: false, google: true });
    expect(signInProvidersFrom("apple,google")).toEqual({ apple: true, google: true });
  });

  it("ignores case, spaces and repeats", () => {
    expect(signInProvidersFrom(" Apple , GOOGLE ,apple")).toEqual({ apple: true, google: true });
  });

  it("ignores values it does not know", () => {
    expect(signInProvidersFrom("facebook")).toEqual({ apple: false, google: false });
    expect(signInProvidersFrom("true")).toEqual({ apple: false, google: false });
    expect(signInProvidersFrom("facebook,google,*")).toEqual({ apple: false, google: true });
  });
});
