// pwfix36 (p13n4): when a search shows its error, the answer to the earlier search is gone.
import { describe, expect, it, vi } from "vitest";
import { button, click, mount, type, until } from "./dom";

const api = { call: async () => ({ places: [{ id: "p1", name: "Saffron Yard", category: "food", isClaimed: false }] }) };
const venue = async (name: string) => (name === "listMyVenueClaims" ? { claims: [] } : { venues: [] });
const session = { state: { status: "signed-in", me: { id: "u1", firstName: "Asha" } }, venue, api, claimsOpen: true };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/Shell", () => ({ TopBar: () => null }));

const { VenueHome } = await import("../_components/VenueHome");
const text = () => document.body.textContent ?? "";

describe("find your venue", () => {
  it("old results go when the error shows", async () => {
    const page = await mount(<VenueHome />);
    await until(() => text().includes("Find your venue"));
    const box = document.querySelector("input")!;
    await type(box, "Saffron");
    await click(button("Search"));
    expect(text()).toContain("Saffron Yard");
    await type(box, "S");
    await click(button("Search"));
    expect(text()).toContain("Type at least 2 letters");
    expect(text()).not.toContain("Saffron Yard");
    await page.unmount();
  });
});
