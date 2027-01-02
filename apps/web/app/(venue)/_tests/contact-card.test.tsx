// The Contact card: a save sends only what the person changed, and an address nobody checked says so and can be
// confirmed without typing it again. Made-up venue and numbers.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing } from "../_lib/types";
import { button, click, mount, type as typeIn } from "./dom";

const sent: Array<{ name: string; body: unknown }> = [];
let refuse = false;
vi.mock("../_lib/session", () => ({
  useVenueSession: () => ({
    claimsOpen: false,
    refreshPublicPage: async () => true,
    venue: async (name: string, a: { body: unknown }) => {
      sent.push({ name, body: a.body });
      if (refuse) throw new Error("no");
      return { listing: listing() };
    },
  }),
}));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", setListing: () => {} }) }));
const { ContactCard } = await import("../_components/listing/DetailsCards");

const listing = (over: Partial<Listing> = {}): Listing => ({
  placeId: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, areaName: null, currency: "KES", role: "owner",
  photos: [], tagOptions: [], stale: [], lastVerified: null, websiteOnPage: false, menu: { items: 0, confirmed: 0, updatedAt: null },
  sources: { website: { kind: "open", label: "Open map data", at: null } },
  fields: {
    hours: null, specialDays: [], status: "open", reopensOn: null, phone: "+254 000 100001", whatsapp: "+254000100002", website: "https://open.example/",
    instagram: "saffronyard", bookingMethod: null, priceBand: null, pricePerHeadMinor: null, groupCapacity: null, ageLimit: null, description: null,
    tags: [], parkingNote: null, securityNote: null,
  },
  ...over,
});
const LINE = "Not on your page yet. Check it, then save.";
const text = () => document.body.textContent ?? "";
const field = (label: string) => {
  const l = [...document.querySelectorAll("label")].find((x) => x.textContent?.trim().startsWith(label))!;
  return (l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector("input"))!;
};
const tick = () => document.querySelector<HTMLInputElement>("input[type=checkbox]");

let page: Awaited<ReturnType<typeof mount>>;
beforeEach(() => { sent.length = 0; refuse = false; });
afterEach(async () => page.unmount());

describe("the Contact card", () => {
  it.each([
    ["Phone", "+254000100009", { phone: "+254000100009" }],
    ["WhatsApp", "+254000100009", { whatsapp: "+254000100009" }],
    ["Website", "https://own.example/", { website: "https://own.example/" }],
    ["Instagram", "@NewName", { instagram: "newname" }],
    ["Phone", "", { phone: null }],
  ])("changing %s to '%s' sends that field and no other", async (label, value, body) => {
    page = await mount(<ContactCard listing={listing()} canEdit />);
    await typeIn(field(label), value);
    await click(button("Save contact"));
    expect(sent).toEqual([{ name: "updateVenueListing", body }]);
  });

  it("with nothing changed, or a number only spaced another way, it sends nothing and says so", async () => {
    page = await mount(<ContactCard listing={listing()} canEdit />);
    await typeIn(field("Phone"), "+254000100001");
    await click(button("Save contact"));
    expect(sent).toEqual([]);
    expect(text()).toContain("Nothing changed.");
  });

  it("an address nobody checked says so, and a tick and Save confirm it without typing it", async () => {
    page = await mount(<ContactCard listing={listing()} canEdit />);
    expect(text()).toContain(LINE);
    await click(tick()!);
    await click(button("Save contact"));
    expect(sent).toEqual([{ name: "confirmVenueListing", body: { fields: ["website"] } }]);
  });

  it("the tick goes with a change of another field; after a refused save it confirms nothing", async () => {
    page = await mount(<ContactCard listing={listing()} canEdit />);
    await typeIn(field("Phone"), "+254000100009");
    await click(tick()!);
    refuse = true;
    await click(button("Save contact"));
    expect(sent.map((s) => s.name)).toEqual(["updateVenueListing"]);
    refuse = false;
    await click(button("Save contact"));
    expect(sent.slice(1)).toEqual([{ name: "updateVenueListing", body: { phone: "+254000100009" } }, { name: "confirmVenueListing", body: { fields: ["website"] } }]);
  });

  it("no line and no tick when the address is on the page, when there is none, while another is typed, or from an older API", async () => {
    const none = { ...listing().fields, website: null };
    for (const l of [listing({ websiteOnPage: true }), listing({ fields: none }), listing({ websiteOnPage: undefined })]) {
      page = await mount(<ContactCard listing={l} canEdit />);
      expect(text()).not.toContain(LINE);
      expect(tick()).toBeNull();
      await page.unmount();
    }
    page = await mount(<ContactCard listing={listing()} canEdit />);
    await typeIn(field("Website"), "https://own.example/");
    expect(text()).not.toContain(LINE);
    expect(tick()).toBeNull();
  });
});
