import { ApiCallError, type TillyBookingT } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";
import { localBookings } from "../data/booking";
import { screenState, tillyBookings, tillyCaller, type TillyCall } from "../data/tillyBookings";
import type { BookingDetails } from "../logic/invite";

const PLAN = "11111111-1111-4111-8111-111111111111";
const PLACE = "22222222-2222-4222-8222-222222222222";
const BOOKING = "33333333-3333-4333-8333-333333333333";
const APPROVAL = "44444444-4444-4444-8444-444444444444";
const details: BookingDetails = { venue: "Demo Rooftop (demo)", planDate: "2026-12-17", time: 20 * 60, window: null, partySize: 6, name: "Asha", notes: "" };

function booking(over: Partial<TillyBookingT> & { state: TillyBookingT["state"] }): TillyBookingT {
  return {
    id: BOOKING, planId: PLAN, placeId: PLACE, placeName: "Demo Rooftop (demo)", demo: true, code: "TNL-ABC123",
    slot: "2026-12-17T20:00:00+03:00", partySize: 6, updatedAt: "2026-12-14T09:00:00.000Z",
    status: { tone: "waiting", headline: "", detail: "", steps: [{ id: "asked", label: "Asked", done: true }, { id: "seen", label: "Seen", done: false }], counter: null, confirmed: null, deposit: null, actions: [], final: false },
    approvalDetails: { booking_send: { venue: "Demo Rooftop (demo)", partySize: 6 }, counter_accept: { slot: "x" }, booking_cancel: { code: "TNL-ABC123" } },
    ...over,
  };
}

function fakeApi(script: Partial<Record<string, (req: { params?: Record<string, string>; body?: unknown }) => unknown>>) {
  const calls: Array<{ name: string; req: unknown }> = [];
  const call: TillyCall = async (name, req = {}) => {
    calls.push({ name, req });
    const h = script[name];
    if (!h) throw new Error(`unexpected ${name}`);
    return h(req);
  };
  const approvals: unknown[] = [];
  const api = { call: vi.fn(async (_name: string, req: { body: unknown }) => { approvals.push(req.body); return { approval: { id: APPROVAL } }; }) };
  return { call, calls, approvals, api: api as never };
}

describe("Tilly's live booking port (pb5)", () => {
  it("only counts Tilly's demo venues as opted in", async () => {
    const f = fakeApi({ tillyBookablePlaces: () => ({ places: [{ placeId: PLACE, name: "Demo Rooftop (demo)" }] }) });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    expect(port.live).toBe(true);
    expect(await port.venueOptedIn(PLACE)).toBe(true);
    expect(await port.venueOptedIn("99999999-9999-4999-8999-999999999999")).toBe(false);
    // The list is asked for once.
    expect(f.calls.filter((c) => c.name === "tillyBookablePlaces")).toHaveLength(1);
  });

  it("drafts, records the organiser's tap with the API's own details, then sends", async () => {
    const f = fakeApi({
      tillyBookablePlaces: () => ({ places: [{ placeId: PLACE, name: "Demo Rooftop (demo)" }] }),
      draftTillyBooking: () => ({ booking: booking({ state: "draft" }) }),
      sendTillyBooking: () => ({ booking: booking({ state: "sent" }) }),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings(), now: () => 1000 });
    const b = await port.send(PLAN, "pitch-1", details, "2026-12-14T08:00:00.000Z");
    expect(f.calls.map((c) => c.name)).toEqual(["tillyBookablePlaces", "draftTillyBooking", "sendTillyBooking"]);
    expect((f.calls[1]!.req as { body: Record<string, unknown> }).body).toEqual({ placeId: PLACE, slot: "2026-12-17T20:00:00+03:00", partySize: 6, tableName: "Asha" });
    expect(f.approvals).toEqual([{ action: "booking_send", targetTable: "bookings", targetId: BOOKING, details: { venue: "Demo Rooftop (demo)", partySize: 6 } }]);
    expect((f.calls[2]!.req as { body: unknown }).body).toEqual({ approvalId: APPROVAL });
    expect(b).toMatchObject({ id: BOOKING, pitchId: "pitch-1", route: "whatsapp", state: "sent", decision: "2026-12-14T08:00:00.000Z", code: null });
    expect(b.details).toMatchObject({ planDate: "2026-12-17", time: 20 * 60, partySize: 6, name: "Asha" });
  });

  it("refuses a venue that is not on Tilly's list, before anything is drafted", async () => {
    const f = fakeApi({ tillyBookablePlaces: () => ({ places: [] }) });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    await expect(port.send(PLAN, "pitch-1", details)).rejects.toThrow(/demo venues/);
    expect(f.calls.map((c) => c.name)).toEqual(["tillyBookablePlaces"]);
  });

  it("sends nothing without the organiser's details (a member who is not the organiser)", async () => {
    const f = fakeApi({
      tillyBookablePlaces: () => ({ places: [{ placeId: PLACE, name: "Demo Rooftop (demo)" }] }),
      draftTillyBooking: () => ({ booking: booking({ state: "draft", approvalDetails: null }) }),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    await expect(port.send(PLAN, "pitch-1", details)).rejects.toThrow(/organiser/);
    expect(f.approvals).toEqual([]);
  });

  it("the words told to the venue are the ones that were read", async () => {
    let name = "Amani";
    const f = fakeApi({
      getTillyBooking: () => ({ booking: booking({ state: "sent", handoff: { withDesk: false, line: "You run this plan now.", nameChange: { name, messageToSend: `It is ${name} now.` } } }) }),
      tellNameChange: () => ({}),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    const read = (await port.get(PLAN))!;
    name = "Baraka";
    await expect(port.tellNameChange!(PLAN, read)).rejects.toThrow(/Nothing was sent/);
    expect(f.calls.map((c) => c.name)).not.toContain("tellNameChange");
  });

  it("refuses when two places Tilly may ask share the name", async () => {
    const f = fakeApi({ tillyBookablePlaces: () => ({ places: [{ placeId: PLACE, name: details.venue }, { placeId: BOOKING, name: details.venue }] }) });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    await expect(port.send(PLAN, "pitch-1", details)).rejects.toThrow(/Book this one yourself/);
    expect(f.calls.map((c) => c.name)).toEqual(["tillyBookablePlaces"]);
  });

  it("the time it went is when it went, not the tap the night before, and stays out when nobody saw it go", async () => {
    let now = booking({ state: "approved", updatedAt: "2026-12-14T20:00:00.000Z", status: { ...booking({ state: "sent" }).status, steps: [] } });
    const f = fakeApi({
      tillyBookablePlaces: () => ({ places: [{ placeId: PLACE, name: details.venue }] }),
      draftTillyBooking: () => ({ booking: booking({ state: "draft" }) }), sendTillyBooking: () => ({ booking: now }), getTillyBooking: () => ({ booking: now }),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings(), now: () => Date.parse("2026-12-14T20:00:00.000Z") });
    expect((await port.send(PLAN, "pitch-1", details)).sentAt).toBeNull();
    now = booking({ state: "read", updatedAt: "2026-12-15T06:20:00.000Z" });
    expect((await port.get(PLAN))!.sentAt).toBeNull();
    now = booking({ state: "sent", updatedAt: "2026-12-15T06:00:00.000Z" });
    expect((await port.get(PLAN))!.sentAt).toBe(Date.parse("2026-12-15T06:00:00.000Z"));
    now = booking({ state: "waiting", updatedAt: "2026-12-15T06:30:00.000Z" });
    expect((await port.get(PLAN))!.sentAt).toBe(Date.parse("2026-12-15T06:00:00.000Z"));
  });

  it("takes the other time with its own tap, and shows the venue's time", async () => {
    const counter = booking({ state: "counter_offered", status: { ...booking({ state: "sent" }).status, counter: { slot: "2026-12-17T21:30:00+03:00", partySize: 6, expiresAt: "2026-12-14T10:00:00.000Z" } } });
    const f = fakeApi({
      getTillyBooking: () => ({ booking: counter }),
      answerTillyCounter: () => ({ booking: booking({ state: "confirmed", slot: "2026-12-17T21:30:00+03:00" }) }),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    expect((await port.get(PLAN))!.counterTime).toBe(21 * 60 + 30);
    const b = await port.acceptCounter(PLAN, (await port.get(PLAN))!);
    expect(f.approvals).toEqual([{ action: "counter_accept", targetTable: "bookings", targetId: BOOKING, details: { slot: "x" } }]);
    expect((f.calls.at(-1)!.req as { body: unknown }).body).toEqual({ accept: true, approvalId: APPROVAL });
    expect(b).toMatchObject({ state: "confirmed", code: "TNL-ABC123" });
    expect(b.details.time).toBe(21 * 60 + 30);
  });

  it("withdraws a request without a tap, and cancels a confirmed table with one", async () => {
    let state: TillyBookingT["state"] = "waiting";
    const f = fakeApi({
      getTillyBooking: () => ({ booking: booking({ state }) }),
      withdrawTillyBooking: () => ({ booking: booking({ state: "withdrawn" }) }),
      cancelTillyBooking: () => ({ booking: booking({ state: "cancelled_by_user" }) }),
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    expect((await port.cancel(PLAN, (await port.get(PLAN))!)).state).toBe("withdrawn");
    expect(f.approvals).toEqual([]);
    state = "confirmed";
    expect((await port.cancel(PLAN, (await port.get(PLAN))!)).state).toBe("cancelled_by_user");
    expect(f.approvals).toEqual([{ action: "booking_cancel", targetTable: "bookings", targetId: BOOKING, details: { code: "TNL-ABC123" } }]);
  });

  it("keeps do-it-yourself bookings on the fallback", async () => {
    const f = fakeApi({ getTillyBooking: () => ({ booking: null }) });
    const fallback = localBookings();
    const port = tillyBookings({ call: f.call, api: f.api, fallback });
    const own = await port.recordOwn(PLAN, "pitch-1", details, "call_self", "yes");
    expect(own.route).toBe("call_self");
    expect((await port.get(PLAN))!.id).toBe(own.id);
  });

  it("watches the booking: tells the screen only when it changes, and stops when told", async () => {
    vi.useFakeTimers();
    try {
      let state: TillyBookingT["state"] = "sent";
      let updatedAt = "2026-12-14T09:00:00.000Z";
      const f = fakeApi({ getTillyBooking: () => ({ booking: booking({ state, updatedAt }) }) });
      const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings(), pollMs: 1000 });
      const seen: string[] = [];
      const off = port.subscribe(PLAN, (b) => seen.push(b?.state ?? "none"));
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(1000);
      state = "confirmed";
      updatedAt = "2026-12-14T09:01:00.000Z";
      await vi.advanceTimersByTimeAsync(1000);
      expect(seen).toEqual(["sent", "confirmed"]);
      off();
      const n = f.calls.length;
      await vi.advanceTimersByTimeAsync(5000);
      expect(f.calls.length).toBe(n);
    } finally {
      vi.useRealTimers();
    }
  });

  it("folds every API state into one the screens draw", () => {
    expect(screenState("draft")).toBe("sending");
    expect(screenState("delivered")).toBe("sent");
    expect(screenState("clarifying")).toBe("waiting");
    expect(screenState("needs_info")).toBe("waiting");
    expect(screenState("cancelled_by_venue")).toBe("declined");
    expect(screenState("completed")).toBe("confirmed");
    expect(screenState("no_reply")).toBe("no_reply");
    expect(screenState("expired")).toBe("no_reply");
  });

  it("an unsent draft is not shown as a booking", async () => {
    const f = fakeApi({ getTillyBooking: () => ({ booking: booking({ state: "draft" }) }) });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    expect(await port.get(PLAN)).toBeNull();
  });
});

describe("tillyCaller", () => {
  it("sends the token and device id, fills the path, and checks the answer", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ booking: null }), { status: 200 }));
    const call = tillyCaller({ baseUrl: "http://api.test/", getToken: () => "tok", deviceId: "dev-1", fetch: fetchFn as never });
    expect(await call("getTillyBooking", { params: { planId: PLAN } })).toEqual({ booking: null });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://api.test/plans/${PLAN}/tilly-booking`);
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ authorization: "Bearer tok", "x-device-id": "dev-1" });
  });

  it("turns the API's error into an ApiCallError with its words", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: { code: "forbidden", message: "Only the organiser can book." } }), { status: 403 }));
    const call = tillyCaller({ baseUrl: "http://api.test", getToken: () => null, deviceId: "d", fetch: fetchFn as never });
    const e = await call("withdrawTillyBooking", { params: { planId: PLAN, bookingId: BOOKING } }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect((e as ApiCallError).message).toBe("Only the organiser can book.");
  });
});

describe("booking hand-offs on the phone (pf25)", () => {
  const desk = { withDesk: true, line: "Our desk is handling this booking. Nothing is booked until the venue says yes.", nameChange: null };
  const rename = { withDesk: false, line: "You run this plan now.", nameChange: { name: "Newlead", messageToSend: "Hi, please put it under Newlead now." } };

  it("keeps a request the desk holds as waiting, whatever the agent last saw, with the server's words", async () => {
    for (const state of ["counter_offered", "no_reply", "send_failed", "human_review"] as const) {
      const f = fakeApi({ getTillyBooking: () => ({ booking: booking({ state, handoff: desk }) }) });
      const b = await tillyBookings({ call: f.call, api: f.api, fallback: localBookings() }).get(PLAN);
      expect(b).toMatchObject({ state: "waiting", code: null, handoff: desk });
    }
  });

  it("never shows a cancelled plan's withdrawn request as booked", async () => {
    const f = fakeApi({ getTillyBooking: () => ({ booking: booking({ state: "withdrawn", handoff: null }) }) });
    const b = await tillyBookings({ call: f.call, api: f.api, fallback: localBookings() }).get(PLAN);
    expect(b).toMatchObject({ state: "withdrawn", code: null, handoff: null });
  });

  it("tells the server the new organiser gave the venue their name, with no tap record and nothing sent", async () => {
    let told = false;
    const f = fakeApi({
      getTillyBooking: () => ({ booking: booking({ state: "confirmed", handoff: told ? null : rename }) }),
      tellNameChange: () => {
        told = true;
        return { ok: true };
      },
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    expect((await port.get(PLAN))!.handoff).toEqual(rename);
    expect((await port.tellNameChange!(PLAN, (await port.get(PLAN))!)).handoff).toBeNull();
    expect(f.calls.find((c) => c.name === "tellNameChange")!.req).toEqual({ params: { planId: PLAN, bookingId: BOOKING } });
    expect(f.approvals).toEqual([]);
  });

  it("race: a second tap on the name change gets the server's refusal", async () => {
    const f = fakeApi({
      getTillyBooking: () => ({ booking: booking({ state: "confirmed", handoff: rename }) }),
      tellNameChange: () => {
        throw new ApiCallError(409, "conflict", "The venue already has the right name.");
      },
    });
    const port = tillyBookings({ call: f.call, api: f.api, fallback: localBookings() });
    await expect(port.tellNameChange!(PLAN, (await port.get(PLAN))!)).rejects.toThrow(/right name/);
  });

  it("calls the shared name-change route with the app's token", async () => {
    const seen: string[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push(`${init.method} ${url} ${(init.headers as Record<string, string>).authorization}`);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as never;
    await tillyCaller({ baseUrl: "http://api.test/", getToken: () => "t", deviceId: "d", fetch })("tellNameChange", { params: { planId: PLAN, bookingId: BOOKING } });
    expect(seen).toEqual([`POST http://api.test/plans/${PLAN}/bookings/${BOOKING}/name-told Bearer t`]);
  });
});
