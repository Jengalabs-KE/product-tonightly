// pwfix36 (p13n3): no Upcoming/Past switch while the list is not open.
import { describe, expect, it, vi } from "vitest";
import { NotOpenYet } from "../_lib/errors";
import { mount, until } from "./dom";

let answer: () => Promise<unknown>;
const session = { venue: () => answer(), claimsOpen: true };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1" }) }));

const { BookingsPage } = await import("../_components/bookings/BookingsPage");
const text = () => document.body.textContent ?? "";

describe("the bookings page", () => {
  it("draws no switch while the list is not open", async () => {
    answer = async () => { throw new NotOpenYet("listVenueBookings"); };
    const page = await mount(<BookingsPage />);
    await until(() => text().includes("The bookings list comes later."));
    expect(text()).not.toContain("Upcoming");
    expect(text()).not.toContain("Past");
    await page.unmount();
  });
  it("draws it when the list answers", async () => {
    answer = async () => ({ bookings: [], nextBefore: null });
    const page = await mount(<BookingsPage />);
    await until(() => text().includes("No upcoming bookings"));
    expect(text()).toContain("Past");
    await page.unmount();
  });
});
