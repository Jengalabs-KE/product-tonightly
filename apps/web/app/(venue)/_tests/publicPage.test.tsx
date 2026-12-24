// pwalk13 M1: a saved change (and a reply) is on the public page at once, or the words say how long it takes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { button, click, mount, until } from "./dom";

const calls: string[] = [];
let refreshes = true;
const listing = { placeId: "p1", fields: { status: "open", reopensOn: null }, sources: {} };
const venue = async (name: string) => {
  calls.push(name);
  if (name === "updateVenueListing") return { listing: { ...listing, fields: { status: "closed_temporarily", reopensOn: null } } };
  if (name === "putVenueReply") return { reply: { id: "r1", body: "Thank you", createdAt: "2026-12-01T00:00:00Z", editableUntil: "2027-01-01T00:00:00Z" } };
  if (name === "listPlaceTakes") return { takes: [{ id: "t1", author: null, formerUser: false, overall: 4, text: "Nice", criteria: {}, tags: [], verification: { level: "v0" }, createdAt: "2026-12-01T00:00:00Z", editedAt: null, reply: null }], nextBefore: null };
  throw new Error(`Unexpected ${name}`);
};
const session = { venue, refreshPublicPage: async (id: string) => { calls.push(`refresh ${id}`); return refreshes; } };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", listing, setListing: () => {}, canEdit: true, name: "Saffron Yard" }) }));

const { OpenStatusCard } = await import("../_components/listing/HoursCard");
const { TakesPage } = await import("../_components/takes/TakesPage");
const text = () => document.body.textContent ?? "";

let page: Awaited<ReturnType<typeof mount>>;
beforeEach(() => { calls.length = 0; refreshes = true; });
afterEach(async () => { await page.unmount(); });

async function closeForNow() {
  page = await mount(<OpenStatusCard listing={listing as never} canEdit />);
  await click(document.querySelector('[role="switch"], input[type="checkbox"]')!);
  await click(button("Save"));
}
async function reply() {
  page = await mount(<TakesPage />);
  await until(() => text().includes("Nice"), "the Takes");
  const box = document.querySelector("textarea")!;
  const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
  const { act } = await import("react");
  await act(async () => { set.call(box, "Thank you"); box.dispatchEvent(new window.Event("input", { bubbles: true })); });
  await click(button("Post reply"));
}

describe("the public page after a save", () => {
  it("is refreshed before the venue is told the change is live", async () => {
    await closeForNow();
    expect(calls).toEqual(["updateVenueListing", "refresh p1"]);
    expect(text()).toContain("Saved. It's live on your page now.");
  });

  it("says how long it takes when the refresh fails", async () => {
    refreshes = false;
    await closeForNow();
    expect(text()).toContain("Saved. It can take up to 10 minutes to show on your public page.");
    expect(text()).not.toContain("live on your page now");
  });

  it("is refreshed after a reply", async () => {
    await reply();
    expect(calls.slice(-2)).toEqual(["putVenueReply", "refresh p1"]);
    expect(text()).toContain("Reply posted. The guest gets a notification.");
    expect(text()).not.toContain("minutes to show");
  });

  it("says how long a reply takes when the refresh fails", async () => {
    refreshes = false;
    await reply();
    expect(text()).toContain("It can take up to 5 minutes to show on your public page.");
  });
});
