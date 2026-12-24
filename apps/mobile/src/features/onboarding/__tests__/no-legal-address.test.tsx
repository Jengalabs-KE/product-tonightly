// A build with no privacy address says the page is not linked. It never opens an address on the phone itself.
import { fireEvent, render, screen } from "@testing-library/react";
import { Linking } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { PRIVACY_URL, TERMS_URL } from "@/src/shell/config";
import { NameScreen } from "../screens/Name";
import { PhoneScreen } from "../screens/Phone";
import { harness } from "./harness";

vi.hoisted(() => {
  delete process.env.EXPO_PUBLIC_PRIVACY_URL;
});

describe("with no privacy address in the build", () => {
  it("has no legal address at all", () => {
    expect(PRIVACY_URL).toBeNull();
    expect(TERMS_URL).toBeNull();
  });

  it("Create account says so for both pages and offers no link", async () => {
    const h = await harness({ signedIn: false });
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(h.wrap(<PhoneScreen />));
    expect(screen.getByTestId("privacy-line").textContent).toContain("The privacy notice is not linked in this build.");
    expect(screen.getByTestId("terms-line").textContent).toContain("The Terms of use are not linked in this build.");
    for (const name of [/Privacy notice\)/, "Read the Terms of use"]) expect(screen.queryByRole("link", { name })).toBeNull();
    for (const link of screen.queryAllByRole("link")) fireEvent.click(link);
    expect(open).not.toHaveBeenCalled();
  });

  it("the name screen says so too, when it asks for the terms", async () => {
    const h = await harness();
    render(h.wrap(<NameScreen />));
    expect((await screen.findByTestId("terms-line")).textContent).toContain("The Terms of use are not linked in this build.");
    expect(screen.queryByRole("link", { name: "Read the Terms of use" })).toBeNull();
  });
});
