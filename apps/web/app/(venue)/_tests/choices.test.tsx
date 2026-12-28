// The choice cards on the listing and the help page, with a keyboard alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Listing } from "../_lib/types";
import { mount, press, until } from "./dom";

const session = { claimsOpen: true, venue: async () => ({ requests: [] }), refreshPublicPage: async () => true };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", name: "Saffron Yard", role: "owner", canEdit: true, setListing: () => {} }) }));
const { BookingMethodCard } = await import("../_components/listing/BookingCard");
const { HelpPage } = await import("../_components/help/HelpPage");

const listing = (bookingMethod: string | null) => ({ fields: { bookingMethod }, sources: {} }) as unknown as Listing;
const radios = () => [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
const picked = () => radios().map((r) => r.getAttribute("aria-checked")).indexOf("true");
const stops = () => radios().flatMap((r, i) => (r.tabIndex === 0 ? [i] : []));

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => { await page.unmount(); });

const GROUPS = [
  ["How guests book", async () => { page = await mount(<BookingMethodCard listing={listing(null)} canEdit />); }],
  ["Remove or correct", async () => { page = await mount(<HelpPage />); await until(() => radios().length, "the choices"); }],
] as const;

describe.each(GROUPS)("%s", (_name, open) => {
  it("Tab stops at the first card while nothing is picked, then at the picked one", async () => {
    await open();
    expect(picked()).toBe(-1);
    expect(stops()).toEqual([0]);
    radios()[0]!.focus();
    await press(radios()[0]!, "ArrowDown");
    expect(stops()).toEqual([1]);
  });

  it("the arrows move and pick, round both ends", async () => {
    await open();
    const last = radios().length - 1;
    radios()[0]!.focus();
    expect((await press(radios()[0]!, "ArrowDown")).defaultPrevented).toBe(true);
    expect([picked(), document.activeElement]).toEqual([1, radios()[1]]);
    await press(radios()[1]!, "ArrowUp");
    await press(radios()[0]!, "ArrowUp");
    expect([picked(), document.activeElement]).toEqual([last, radios()[last]]);
  });
});
