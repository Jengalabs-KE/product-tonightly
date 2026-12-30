/**
 * Reads of a plan's booking that come in late or out of order, and taps whose answer can't be read back (pxtrue1).
 * On the ports themselves, with made-up answers that this file lets through one by one.
 */
import { ApiCallError, type Booking as ServerBooking } from "@tonightly/contracts";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localBookings, type Booking, type BookingPort } from "../data/booking";
import { BookingPortProvider, useBooking } from "../data/bookingPort";
import { serverBookings } from "../data/serverBookings";

const PLAN = "11111111-1111-4111-8111-111111111111";
const PLACE = "22222222-2222-4222-8222-222222222222";
const PITCH = "55555555-5555-4555-8555-555555555555";
const own = (over: Partial<ServerBooking> = {}): ServerBooking => ({
  id: "33333333-3333-4333-8333-333333333333", planId: PLAN, placeId: PLACE, route: "message", state: "handed_off", slot: "2026-12-17T20:00:00+03:00", confirmedSlot: null,
  partySize: 4, code: "TNL-ABC123", label: "", createdAt: "2026-12-14T09:00:00.000Z", approvalNeeded: null, handoff: null, ...over,
}) as ServerBooking;
const agent = (state: ServerBooking["state"]) => own({ route: "agent", state });

/** A promise this file settles when it wants. */
function later<T>() {
  let go!: (v: T) => void;
  let fail!: (e: unknown) => void;
  const p = new Promise<T>((a, b) => { go = a; fail = b; });
  return { p, go, fail };
}
const pitches = { call: vi.fn(async () => ({ pitches: [{ id: PITCH, placeId: PLACE, target: { name: "Demo Rooftop" } }] })) };
const tick = () => new Promise((r) => setTimeout(r, 0));
/** Tilly's live port as a stand-in: `now` is what it holds. */
const live = (over: Partial<BookingPort>): BookingPort => ({ ...localBookings(), live: true, subscribe: () => () => undefined, ...over }) as BookingPort;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the first read of a booking", () => {
  const b = (state: Booking["state"]) => ({ id: "b", state }) as Booking;
  it.each(["an older answer", "a failure"])("%s that comes after a newer one is dropped", async (what) => {
    const first = later<Booking | null>();
    let push!: (x: Booking | null) => void;
    const port = live({ get: () => first.p, subscribe: (_p, cb) => { push = cb; return () => undefined; } });
    const wrapper = ({ children }: { children: ReactNode }) => <BookingPortProvider port={port}>{children}</BookingPortProvider>;
    const { result } = renderHook(() => useBooking(PLAN), { wrapper });
    act(() => push(b("confirmed")));
    await act(async () => { if (what === "a failure") first.fail(new Error("no")); else first.go(b("read")); await tick(); });
    expect(result.current?.state).toBe("confirmed");
  });
  it("asks for nothing without a plan", () => {
    const get = vi.fn();
    const Probe = () => <p>{String(useBooking(null))}</p>;
    render(<BookingPortProvider port={live({ get })}><Probe /></BookingPortProvider>);
    expect(screen.getByText("undefined")).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });
});

describe("a read that began before a tap", () => {
  it.each(["cancel", "acceptCounter"] as const)("%s: does not bring the older booking back", async (tap) => {
    let state: ServerBooking["state"] = "counter_offered";
    const slow = later<{ booking: ServerBooking }>();
    let held = false;
    const shape = (s: Booking["state"]) => ({ id: agent("sent").id, planId: PLAN, pitchId: PLACE, state: s, details: {} }) as Booking;
    const base = live({
      get: async () => shape(state === "counter_offered" ? "counter_offered" : tap === "cancel" ? "withdrawn" : "confirmed"),
      cancel: async () => { state = "withdrawn"; return shape("withdrawn"); },
      acceptCounter: async () => { state = "confirmed"; return shape("confirmed"); },
    });
    const call = vi.fn(async () => {
      if (held) { held = false; return slow.p; }
      return { booking: agent(state) };
    });
    const port = serverBookings({ call: call as never, api: pitches as never, base, pollMs: 20 });
    const drawn: string[] = [];
    const off = port.subscribe(PLAN, (b) => drawn.push(b!.state));
    const read = (await port.get(PLAN))!;
    held = true;
    await waitFor(() => expect(held).toBe(false));
    const before = agent("sent");
    // The place was never read by this port under its own ID on the plan: the pitch comes from the plan's list.
    const done = await port[tap](PLAN, read);
    expect(done.pitchId).toBe(PITCH);
    const n = drawn.length;
    expect(drawn.at(-1)).toBe(tap === "cancel" ? "withdrawn" : "confirmed");
    base.get = async () => shape("sent");
    slow.go({ booking: before });
    base.get = async () => shape(tap === "cancel" ? "withdrawn" : "confirmed");
    await tick();
    await new Promise((r) => setTimeout(r, 60));
    off();
    expect(drawn.slice(n)).not.toContain("sent");
    expect(drawn.at(-1)).toBe(tap === "cancel" ? "withdrawn" : "confirmed");
  });

  it("two reads in the wrong order leave the newer one on the page", async () => {
    const answers = [later<{ booking: ServerBooking }>(), later<{ booking: ServerBooking }>()];
    let n = 0;
    const call = vi.fn(async () => (n < 2 ? answers[n++]!.p : new Promise(() => undefined)));
    const port = serverBookings({ call: call as never, api: pitches as never, base: localBookings({ testMode: false }), pollMs: 10 });
    const drawn: string[] = [];
    const off = port.subscribe(PLAN, (b) => drawn.push(b!.state));
    await waitFor(() => expect(n).toBe(2));
    answers[1]!.go({ booking: own({ state: "confirmed" }) });
    await waitFor(() => expect(drawn).toEqual(["confirmed"]));
    answers[0]!.go({ booking: own({ state: "handed_off" }) });
    await new Promise((r) => setTimeout(r, 30));
    off();
    expect(drawn).toEqual(["confirmed"]);
  });
});

describe("a tap that went through, with the read after it failing", () => {
  it("does not say that it failed", async () => {
    let down = false;
    const call = vi.fn(async (name: string) => {
      if (name === "answerSelfBooking") { down = true; return {}; }
      if (down) throw new ApiCallError(503, "unavailable", "Busy.");
      return { booking: own() };
    });
    const port = serverBookings({ call: call as never, api: pitches as never, base: localBookings({ testMode: false }) });
    const read = (await port.get(PLAN))!;
    await expect(port.answer!(PLAN, "yes", read)).rejects.toThrow(/^That went through, but we can't show it yet/);
  });
});
