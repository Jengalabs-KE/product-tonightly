// Booking requests on WhatsApp and the venue terms: closed while the terms are a draft, and once they
// are final the version goes with a real yes only.
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VenueWhatsapp } from "../_lib/types";
import { button, click, mount, until } from "./dom";

const LINE = "Our venue terms are not final yet; we will write to you";
const calls: Array<{ name: string; req: { body?: Record<string, unknown> } }> = [];
let whatsapp: VenueWhatsapp;

const venue = async (name: string, req: { body?: Record<string, unknown> }) => {
  calls.push({ name, req });
  if (name === "deleteVenueWhatsapp") whatsapp = { ...whatsapp, state: "off" };
  if (name === "putVenueWhatsapp") whatsapp = { ...whatsapp, state: "on", numberEndsWith: "0001" };
  return { whatsapp };
};
const session = { venue, claimsOpen: true };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));
vi.mock("../_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", name: "Saffron Yard", role: "owner" }) }));
const { WhatsappCard } = await import("../_components/listing/BookingCard");

const text = () => document.body.textContent ?? "";
const buttons = () => [...document.querySelectorAll("button")].map((b) => b.textContent?.trim());
const state = (s: VenueWhatsapp["state"]): VenueWhatsapp => ({ state: s, numberEndsWith: s === "off" ? null : "0001", optedInAt: null, how: null, confirm: null });
const show = async (s: VenueWhatsapp["state"]) => {
  whatsapp = state(s);
  await mount(<WhatsappCard suggestedNumber="+254700000001" />);
  await until(() => !text().includes("Loading"), "the card");
};

beforeEach(() => void (calls.length = 0));
afterEach(() => void (VENUE_TERMS.final = false));

describe("booking requests while the venue terms are a draft", () => {
  it.each(["off", "pending", "stopped"] as const)("%s: shows the line and no way to turn them on", async (s) => {
    await show(s);
    expect(text()).toContain(LINE);
    expect(buttons()).toEqual([]);
    expect(text()).not.toContain("turn them on here");
    expect(text()).not.toContain("Lost the code?");
    expect(document.querySelector("input")).toBeNull();
  });

  it("on: they can only be turned off", async () => {
    await show("on");
    expect(text()).toContain(LINE);
    expect(buttons()).toEqual(["Turn off"]);
    await click(button("Turn off"));
    await click(button("Yes, turn off"));
    expect(calls.map((c) => c.name)).toEqual(["getVenueWhatsapp", "deleteVenueWhatsapp"]);
  });
});

describe("booking requests once the venue terms are final", () => {
  it("sends the version only after the terms box is ticked", async () => {
    VENUE_TERMS.final = true;
    await show("off");
    expect(text()).not.toContain(LINE);
    await click(button("Turn on booking requests"));
    const go = button("Yes, send booking requests") as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await click(go);
    expect(calls.map((c) => c.name)).toEqual(["getVenueWhatsapp"]);
    expect(document.querySelector('a[href="/venues/terms"]')).not.toBeNull();
    await click(document.querySelector('input[type="checkbox"]')!);
    await click(button("Yes, send booking requests"));
    expect(calls.at(-1)).toMatchObject({ name: "putVenueWhatsapp", req: { body: { termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true } } });
  });

  it("asks again after the question was closed", async () => {
    VENUE_TERMS.final = true;
    await show("off");
    await click(button("Turn on booking requests"));
    await click(document.querySelector('input[type="checkbox"]')!);
    await click(button("No, not now"));
    await click(button("Turn on booking requests"));
    expect(document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
  });
});
