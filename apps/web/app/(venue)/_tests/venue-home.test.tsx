// The venue home promises only what works, and shows an owner how to get a wrong entry removed. Made-up data only.
import { VENUE_TERMS } from "@tonightly/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "./dom";

let claimsOpen = true;
const session = { state: { status: "signed-out", me: null }, get claimsOpen() { return claimsOpen; }, venue: async () => ({}), api: { call: async () => ({}) }, signOut: async () => {} };
vi.mock("next/navigation", () => ({ usePathname: () => "/venues", useRouter: () => ({ push: () => {} }) }));
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/SignIn", () => ({ SignIn: () => null }));

const { VenueHome } = await import("../_components/VenueHome");

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => { await page.unmount(); claimsOpen = true; vi.unstubAllEnvs(); });
const intro = () => document.querySelector(".v-hero")!.textContent!;
const later = "Menu, photos and the bookings list come later.";

describe("the venue home", () => {
  it.each([true, false])("names no closed part as open (claims open: %s)", async (open) => {
    claimsOpen = open;
    page = await mount(<VenueHome />);
    expect(intro()).toMatch(/fix your hours and details/i);
    expect(intro()).toContain("reply to Takes");
    expect(intro().includes("So do booking requests on WhatsApp.")).toBe(open);
    expect(intro()).not.toContain("Claim your listing");
    expect(intro().includes("Claims cannot be sent yet")).toBe(open);
    expect(intro()).toContain(later);
    expect(intro().replace(later, "").replace("So do booking requests on WhatsApp.", "")).not.toMatch(/menu|photo|price|allerg|bookings/i);
  });

  it("invites a claim once the venue terms are final", async () => {
    VENUE_TERMS.final = true;
    try {
      page = await mount(<VenueHome />);
      expect(intro()).toContain("Claim your listing free.");
      expect(intro()).not.toContain("cannot be sent");
    } finally {
      VENUE_TERMS.final = false;
    }
  });

  it("shows the support address while the site has no address", async () => {
    vi.stubEnv("NEXT_PUBLIC_LANDING_URL", "");
    page = await mount(<VenueHome />);
    expect(intro()).toContain("should it come down? Email support@nucleus.business.");
  });

  it("shows the removal form when the site has an address", async () => {
    vi.stubEnv("NEXT_PUBLIC_LANDING_URL", "https://site.test");
    page = await mount(<VenueHome />);
    expect(document.querySelector('.v-hero a')?.getAttribute("href")).toBe("https://site.test/takedown/");
  });
});
