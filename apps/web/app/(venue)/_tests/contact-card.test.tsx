// The Contact card: a save sends only what the person changed, and an address nobody checked says so and can be
// confirmed without typing it again. Made-up venue and numbers.
import { ApiCallError } from "@tonightly/contracts";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing } from "../_lib/types";
import { button, click, mount, type as typeIn } from "./dom";

const sent: Array<{ name: string; body: unknown }> = [];
let refuse: Error | false = false;
/** What the server holds after the call; the card is drawn again with it, as the page does. */
let held: Listing | null = null;
let redraw = (_: Listing) => {};
vi.mock("../_lib/session", () => ({
  useVenueSession: () => ({
    claimsOpen: false,
    refreshPublicPage: async () => true,
    venue: async (name: string, a: { body: unknown }) => {
      sent.push({ name, body: a.body });
      if (refuse && name !== "getVenueListing") throw refuse;
      return { listing: held ?? listing() };
    },
  }),
}));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", setListing: (l: Listing) => redraw(l) }) }));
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
beforeEach(() => { sent.length = 0; refuse = false; held = null; redraw = () => {}; });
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
    expect(sent).toEqual([{ name: "confirmVenueListing", body: { fields: ["website"], website: "https://open.example/" } }]);
  });

  it("the tick goes with a change of another field; after a refused save it confirms nothing", async () => {
    page = await mount(<ContactCard listing={listing()} canEdit />);
    await typeIn(field("Phone"), "+254000100009");
    await click(tick()!);
    refuse = new Error("no");
    await click(button("Save contact"));
    expect(sent.map((s) => s.name)).toEqual(["updateVenueListing"]);
    refuse = false;
    await click(button("Save contact"));
    expect(sent.slice(1)).toEqual([{ name: "updateVenueListing", body: { phone: "+254000100009" } }, { name: "confirmVenueListing", body: { fields: ["website"], website: "https://open.example/" } }]);
  });

  /** The card on a page that takes in what the server answers. */
  function Page({ first }: { first: Listing }) {
    const [l, setL] = useState(first);
    redraw = setL;
    return <ContactCard listing={l} canEdit />;
  }
  const site = (website: string, over: Partial<Listing> = {}) => listing({ fields: { ...listing().fields, website }, ...over });

  it("another address was stored meanwhile: it says so, shows the new one, and the tick is off", async () => {
    page = await mount(<Page first={listing()} />);
    await click(tick()!);
    refuse = new ApiCallError(409, "conflict", "It changed. Check it again.");
    held = site("https://other.example/");
    await click(button("Save contact"));
    expect(text()).toContain("It changed. Check it again.");
    expect((field("Website") as HTMLInputElement).value).toBe("https://other.example/");
    expect(text()).toContain(LINE);
    expect(tick()!.checked).toBe(false);
    refuse = false;
    sent.length = 0;
    await click(tick()!);
    await click(button("Save contact"));
    expect(sent).toEqual([{ name: "confirmVenueListing", body: { fields: ["website"], website: "https://other.example/" } }]);
  });

  it("an address without https:// is confirmed as it stands, and the whole one the server stored is in the field", async () => {
    page = await mount(<Page first={site("open.example")} />);
    await click(tick()!);
    held = site("https://open.example", { websiteOnPage: true });
    await click(button("Save contact"));
    expect(sent).toEqual([{ name: "confirmVenueListing", body: { fields: ["website"], website: "open.example" } }]);
    expect((field("Website") as HTMLInputElement).value).toBe("https://open.example");
    expect(text()).not.toContain(LINE);
    sent.length = 0;
    await click(button("Save contact"));
    expect(sent).toEqual([]); // nothing is left to save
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
