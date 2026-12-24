// The API runs with none of its WhatsApp settings: every venue page works, and nothing about claims or WhatsApp is
// shown, with no error. Made-up people and venues.
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, until } from "./dom";

vi.mock("next/navigation", () => ({ usePathname: () => "/venues/p1", useRouter: () => ({ push: () => {} }) }));
let claims: unknown[] = [];
let status = "signed-in";
let staff = true;
const listing = {
  placeId: "p1", name: "Saffron Yard", role: "owner", photos: [], tagOptions: [], sources: {}, stale: [], lastVerified: null, currency: "KES",
  menu: { items: 0, confirmed: 0, updatedAt: null },
  fields: { hours: null, specialDays: [], status: "open", reopensOn: null, phone: null, whatsapp: null, website: null, instagram: null, bookingMethod: "call", priceBand: null, pricePerHeadMinor: null, groupCapacity: null, ageLimit: null, description: null, tags: [], parkingNote: null, securityNote: null },
};
const asked: string[] = [];
const venue = async (name: string) => {
  asked.push(name);
  const { NotOpenYet } = await import("../_lib/errors");
  const { ApiCallError } = await import("@tonightly/contracts");
  if (name === "listMyVenueClaims") return { claims };
  if (name === "getVenueListing") {
    if (!staff) throw new ApiCallError(403, "forbidden", "Claim the venue first.");
    return { listing };
  }
  throw new NotOpenYet(name);
};
const session = {
  get state() { return status === "signed-in" ? { status, me: { id: "u1", firstName: "Asha" } } : { status, me: null }; },
  venue, api: { call: async () => ({}) }, mockOn: false, claimsOpen: false, signOut: async () => {}, refreshPublicPage: async () => true,
};
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));

const { VenueHome } = await import("../_components/VenueHome");
const { VenueArea } = await import("../_components/VenueArea");
const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const { ListingPage } = await import("../_components/listing/ListingPage");
const { BookingsPage } = await import("../_components/bookings/BookingsPage");
const { HelpPage } = await import("../_components/help/HelpPage");
const text = () => document.body.textContent ?? "";
const links = () => [...document.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
const claim = (s: string) => ({ id: "c1", placeId: "p1", placeName: "Saffron Yard", method: "code", role: "owner", status: s, whatsappBookings: true, createdAt: "2026-12-01T00:00:00Z", verifiedAt: null });

/** Nothing about claiming, no error and no way to try again. `field`: the contact number guests use may stay. */
function clean(field = false) {
  const t = field ? text().replace("WhatsApp", "") : text();
  expect(t).not.toMatch(/claim|whatsapp|no such endpoint|went wrong|didn't work/i);
  expect(t).not.toContain("Try again");
  expect(links().filter((h) => h.includes("/claim/"))).toEqual([]);
  expect(document.querySelector(".tn-btn-whatsapp")).toBeNull();
}

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => { await page.unmount(); claims = []; status = "signed-in"; staff = true; asked.length = 0; });

describe("venue pages without WhatsApp", () => {
  it("the first page, signed out", async () => {
    status = "signed-out";
    page = await mount(<VenueHome />);
    expect(text()).toContain("Sign in to start");
    clean();
  });
  it("a venue's own page, signed out", async () => {
    status = "signed-out";
    page = await mount(<VenueArea placeId="p1"><p>inside</p></VenueArea>);
    expect(text()).toContain("Use the phone number of your Plansy account.");
    clean();
  });
  it("the first page, signed in with no venue", async () => {
    page = await mount(<VenueHome />);
    await until(() => text().includes("There is no venue on this account yet."));
    clean();
  });
  it.each(["pending", "rejected"])("an earlier %s claim is not brought up", async (s) => {
    claims = [claim(s)];
    page = await mount(<VenueHome />);
    await until(() => text().includes("There is no venue on this account yet."));
    clean();
  });
  it("a venue taken over before still lists, and its listing opens", async () => {
    claims = [claim("verified")];
    page = await mount(<VenueHome />);
    await until(() => links().includes("/venues/p1"));
    clean();
    await page.unmount();
    page = await mount(<VenueArea placeId="p1"><ListingPage /></VenueArea>);
    await until(() => text().includes("How guests book"));
    expect(text()).toContain("Opening hours");
    clean(true);
    expect(asked).not.toContain("getVenueWhatsapp");
  });
  it("the bookings and help pages", async () => {
    claims = [claim("verified")];
    page = await mount(<VenueArea placeId="p1"><BookingsPage /><HelpPage /></VenueArea>);
    await until(() => text().includes("The bookings list comes later.") && text().includes("Remove-or-correct requests come later."));
    clean();
  });
  it("someone who is not on the venue's team", async () => {
    staff = false;
    page = await mount(<VenueArea placeId="p1">x</VenueArea>);
    await until(() => text().includes("not as part of this venue's team"));
    clean();
  });
  it.each(["signed-in", "signed-out"])("an old claim link, %s: no step, and nothing asked", async (s) => {
    status = s;
    page = await mount(<ClaimFlow place={{ id: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, isClaimed: false, whatsapp: "+254000000001", lastVerified: null, source: null }} />);
    expect(text()).toContain("Venues can't take over their page here right now.");
    clean();
    expect(asked).toEqual([]);
  });
});

describe("asking the API", () => {
  it("only a yes is a yes: no route, no answer and a no all hide it", async () => {
    page = await mount(null);
    const { claimsOpen } = await import("../_lib/server");
    const answers: Array<[() => Promise<Response>, boolean]> = [
      [async () => Response.json({ open: true }), true],
      [async () => Response.json({ open: false }), false],
      [async () => Response.json({ error: { code: "not_found", message: "No such endpoint." } }, { status: 404 }), false],
      [async () => { throw new TypeError("down"); }, false],
    ];
    for (const [answer, want] of answers) {
      vi.stubGlobal("fetch", answer);
      expect(await claimsOpen()).toBe(want);
    }
    vi.unstubAllGlobals();
  });
});
