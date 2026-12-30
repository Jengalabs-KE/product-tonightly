import { ApiCallError, type Client } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { approvalDetails, currentBooking, localBookings } from "../data/booking";
import { dropQueued, flushOutbox, forgetPlanData, queueVote, readOutbox, sendVote } from "../data/outbox";
import { readTotalsEvent, realtimeConfig, subscribePlan } from "../data/realtime";

const PLAN = "11111111-1111-4111-8111-111111111111";
const tick = () => new Promise((r) => setTimeout(r, 0));

class FakeSocket {
  static last: FakeSocket | null = null;
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.last = this;
  }
  send(s: string) {
    this.sent.push(JSON.parse(s));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  push(f: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(f) });
  }
}

describe("Realtime totals", () => {
  it("asks the API again when the event carries no counts (the plan is open, GD-10)", () => {
    expect(readTotalsEvent({ planId: PLAN }, PLAN)).toBe("ask");
    expect(readTotalsEvent({ planId: PLAN, hidden: true }, PLAN)).toBe("ask");
    const full = { planId: PLAN, pitches: [], voters: 2 };
    expect(readTotalsEvent(full, PLAN)).toEqual(full);
    expect(readTotalsEvent({ planId: "22222222-2222-4222-8222-222222222222" }, PLAN)).toBeNull();
    expect(readTotalsEvent({ planId: PLAN, pitches: "bad", voters: 1 }, PLAN)).toBeNull();
  });

  it("is off without an address and key", () => {
    expect(realtimeConfig({})).toBeNull();
    expect(realtimeConfig({ EXPO_PUBLIC_REALTIME_URL: "http://127.0.0.1:54421/realtime/v1/", EXPO_PUBLIC_SUPABASE_ANON_KEY: "k" })).toEqual({ url: "http://127.0.0.1:54421/realtime/v1", apiKey: "k" });
  });

  it("joins the private Plan topic with the access token, goes live, and passes totals and status on", async () => {
    let token = "tok-1";
    const h = { onTotals: vi.fn(), onStatus: vi.fn(), onLive: vi.fn() };
    const stop = subscribePlan(PLAN, h, {
      config: { url: "http://rt.test/realtime/v1", apiKey: "anon" },
      getToken: async () => token,
      makeSocket: (u) => new FakeSocket(u) as never,
      tokenEveryMs: 20,
      heartbeatMs: 1000,
    });
    await tick();
    const s = FakeSocket.last!;
    expect(s.url).toBe("ws://rt.test/realtime/v1/websocket?apikey=anon&vsn=1.0.0");
    s.open();
    const join = s.sent[0]!;
    expect(join).toMatchObject({ topic: `realtime:plan:${PLAN}`, event: "phx_join", payload: { access_token: "tok-1", config: { private: true } } });
    s.push({ topic: `realtime:plan:${PLAN}`, event: "phx_reply", ref: join.ref, payload: { status: "ok" } });
    expect(h.onLive).toHaveBeenLastCalledWith(true);
    s.push({ topic: `realtime:plan:${PLAN}`, event: "broadcast", ref: null, payload: { event: "totals", payload: { planId: PLAN, pitches: [], voters: 3 } } });
    s.push({ topic: `realtime:plan:${PLAN}`, event: "broadcast", ref: null, payload: { event: "status", payload: { planId: PLAN, status: "locked", version: 4 } } });
    s.push({ topic: "realtime:plan:other", event: "broadcast", ref: null, payload: { event: "totals", payload: {} } });
    expect(h.onTotals).toHaveBeenCalledTimes(1);
    expect(h.onStatus).toHaveBeenCalledWith({ planId: PLAN, status: "locked", version: 4 });
    // A refreshed session hands the socket its new token.
    token = "tok-2";
    await new Promise((r) => setTimeout(r, 40));
    expect(s.sent.some((f) => f.event === "access_token" && (f.payload as { access_token: string }).access_token === "tok-2")).toBe(true);
    stop();
    expect(s.sent.at(-1)!.event).toBe("phx_leave");
  });

  it("a dropped channel or an unanswered heartbeat closes the socket so it reconnects", async () => {
    const h = { onTotals: vi.fn(), onStatus: vi.fn(), onLive: vi.fn() };
    const stop = subscribePlan(PLAN, h, { config: { url: "ws://rt.test", apiKey: "a" }, getToken: async () => "t", makeSocket: (u) => new FakeSocket(u) as never, heartbeatMs: 10 });
    await tick();
    const s = FakeSocket.last!;
    s.open();
    s.push({ topic: `realtime:plan:${PLAN}`, event: "phx_reply", ref: s.sent[0]!.ref, payload: { status: "ok" } });
    expect(h.onLive).toHaveBeenLastCalledWith(true);
    // No reply to the heartbeat: closed at the next beat.
    await new Promise((r) => setTimeout(r, 35));
    expect(s.readyState).toBe(3);
    expect(h.onLive).toHaveBeenLastCalledWith(false);
    stop();
    const stop2 = subscribePlan(PLAN, h, { config: { url: "ws://rt.test", apiKey: "a" }, getToken: async () => "t", makeSocket: (u) => new FakeSocket(u) as never });
    await tick();
    const s2 = FakeSocket.last!;
    s2.open();
    s2.push({ topic: `realtime:plan:${PLAN}`, event: "phx_error", ref: null, payload: {} });
    expect(s2.readyState).toBe(3);
    stop2();
  });

  it("a refused join (not a member) stays on polling", async () => {
    const h = { onTotals: vi.fn(), onStatus: vi.fn(), onLive: vi.fn() };
    const stop = subscribePlan(PLAN, h, { config: { url: "ws://rt.test", apiKey: "a" }, getToken: async () => "t", makeSocket: (u) => new FakeSocket(u) as never });
    await tick();
    const s = FakeSocket.last!;
    s.open();
    s.push({ topic: `realtime:plan:${PLAN}`, event: "phx_reply", ref: s.sent[0]!.ref, payload: { status: "error", response: { reason: "Unauthorized" } } });
    expect(h.onLive).not.toHaveBeenCalledWith(true);
    expect(s.readyState).toBe(3);
    stop();
  });
});

describe("offline vote queue", () => {
  const ok = { call: vi.fn(async () => ({})) } as unknown as Client;
  it("keeps the latest vote per place and sends in the order cast", async () => {
    const kv = memoryKv();
    await queueVote(kv, "u1", PLAN, "p1", { value: "in", via: "list", at: 1 });
    await queueVote(kv, "u1", PLAN, "p2", { value: "pass", via: "swipe", at: 2 });
    await queueVote(kv, "u1", PLAN, "p1", { value: "maybe", via: "list", at: 3 });
    const r = await flushOutbox(ok, kv, "u1", PLAN);
    expect(r).toEqual({ sent: 2, dropped: [], left: 0 });
    const calls = (ok.call as ReturnType<typeof vi.fn>).mock.calls.map((c) => [c[0], (c[1] as { params: { pitchId: string } }).params.pitchId]);
    expect(calls).toEqual([["castVote", "p2"], ["castVote", "p1"]]);
    expect(await readOutbox(kv, "u1", PLAN)).toEqual({});
  });
  it("still offline: nothing is lost; refused for good: dropped with the API's words", async () => {
    const kv = memoryKv();
    await queueVote(kv, "u1", PLAN, "p1", { value: "in", via: "list", at: 1 });
    await queueVote(kv, "u1", PLAN, "p2", { value: null, via: "list", at: 2 });
    const down = { call: vi.fn(async () => { throw new ApiCallError(0, "network", "offline"); }) } as unknown as Client;
    expect((await flushOutbox(down, kv, "u1", PLAN)).left).toBe(2);
    const closed = { call: vi.fn(async () => { throw new ApiCallError(409, "plan_closed", "Voting has closed."); }) } as unknown as Client;
    const r = await flushOutbox(closed, kv, "u1", PLAN);
    expect(r.dropped).toEqual([{ pitchId: "p1", message: "Voting has closed." }, { pitchId: "p2", message: "Voting has closed." }]);
    expect(r.left).toBe(0);
  });
  it("a server that is down, busy or wants a fresh token keeps the vote for later", async () => {
    for (const [status, code] of [[503, "unavailable"], [502, "internal"], [429, "rate_limited"], [408, "internal"], [401, "unauthorised"]] as const) {
      const kv = memoryKv();
      await queueVote(kv, "u1", PLAN, "p1", { value: "in", via: "list", at: 1 });
      const busy = { call: vi.fn(async () => { throw new ApiCallError(status, code, "busy"); }) } as unknown as Client;
      const r = await flushOutbox(busy, kv, "u1", PLAN);
      expect([status, r.left, r.dropped.length]).toEqual([status, 1, 0]);
    }
  });
  it("a newer vote that went through removes the older queued one for that place", async () => {
    const kv = memoryKv();
    await queueVote(kv, "u1", PLAN, "p1", { value: "pass", via: "list", at: 1 });
    await queueVote(kv, "u1", PLAN, "p2", { value: "in", via: "list", at: 2 });
    expect(Object.keys(await dropQueued(kv, "u1", PLAN, "p1"))).toEqual(["p2"]);
  });
  it("a vote queued while a flush runs is not written over", async () => {
    const kv = memoryKv();
    await queueVote(kv, "u1", PLAN, "p1", { value: "in", via: "list", at: 1 });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = { call: vi.fn(async () => { await gate; throw new ApiCallError(0, "network", "offline"); }) } as unknown as Client;
    const flushing = flushOutbox(slow, kv, "u1", PLAN);
    const queued = queueVote(kv, "u1", PLAN, "p2", { value: "maybe", via: "list", at: 2 });
    release();
    await flushing;
    await queued;
    expect(Object.keys(await readOutbox(kv, "u1", PLAN)).sort()).toEqual(["p1", "p2"]);
  });
  it("a slow vote that fails late never lands over a newer tap", async () => {
    const kv = memoryKv();
    const sent: string[] = [];
    let fail!: () => void;
    const hang = new Promise<void>((_, rej) => (fail = () => rej(new ApiCallError(0, "network", "lost"))));
    let n = 0;
    const api = { call: vi.fn(async (_r: string, req: { body?: { value: string } }) => {
      if (n++ === 0) await hang;
      sent.push(req.body?.value ?? "clear");
      return {};
    }) } as unknown as Client;
    const first = sendVote(api, kv, "u1", PLAN, "x", { value: "in", via: "list", at: 1 });
    const second = sendVote(api, kv, "u1", PLAN, "x", { value: "pass", via: "list", at: 2 });
    fail();
    expect((await first).status).toBe("queued");
    // The newer tap waits behind the queued one, and replaces it rather than going first.
    expect((await second).status).toBe("queued");
    expect((await readOutbox(kv, "u1", PLAN)).x!.value).toBe("pass");
    await flushOutbox(api, kv, "u1", PLAN);
    expect(sent).toEqual(["pass"]);
  });
  it("a request that never answers times out and queues; the tap was saved before it was sent", async () => {
    const kv = memoryKv();
    const never = { call: vi.fn(() => new Promise(() => undefined)) } as unknown as Client;
    const p = sendVote(never, kv, "u1", PLAN, "x", { value: "in", via: "list", at: 1 }, 20);
    await tick();
    await tick();
    expect((await readOutbox(kv, "u1", PLAN)).x!.value).toBe("in");
    expect(await p).toEqual({ status: "queued", left: 1 });
    // A later tap is not stuck behind it.
    const later = await sendVote(never, kv, "u1", PLAN, "y", { value: "pass", via: "list", at: 2 }, 20);
    expect(later.status).toBe("queued");
    const ok = { call: vi.fn(async () => ({})) } as unknown as Client;
    expect((await flushOutbox(ok, kv, "u1", PLAN)).sent).toBe(2);
  });
  it("sends the version of the plan the person was looking at when they tapped, also after waiting", async () => {
    const kv = memoryKv();
    const bodies: unknown[] = [];
    let online = false;
    const api = { call: vi.fn(async (_r: string, req: { body?: unknown }) => {
      if (!online) throw new ApiCallError(0, "network", "offline");
      bodies.push(req.body);
      return {};
    }) } as unknown as Client;
    await sendVote(api, kv, "u1", PLAN, "x", { value: "in", via: "list", at: 1, rev: 4 });
    online = true;
    await flushOutbox(api, kv, "u1", PLAN);
    await sendVote(api, kv, "u1", PLAN, "y", { value: "maybe", via: "swipe", at: 2, rev: 7 });
    expect(bodies).toEqual([{ value: "in", via: "list", rev: 4 }, { value: "maybe", via: "swipe", rev: 7 }]);
  });
  it("is per account and forgotten at sign-out", async () => {
    const kv = memoryKv();
    await queueVote(kv, "u1", PLAN, "p1", { value: "in", via: "list", at: 1 });
    expect(await readOutbox(kv, "u2", PLAN)).toEqual({});
    await forgetPlanData(kv, "u1");
    expect(Object.keys(kv.data)).toEqual([]);
  });
});

describe("booking stand-in", () => {
  const details = { venue: "Ndizi Grill", planDate: "2027-02-05", time: 1200, window: null, partySize: 5, name: "Amani", notes: " A birthday " };
  it("records exactly what the sheet showed, then moves sent → seen → confirmed", async () => {
    const b = localBookings({ seenAfterMs: 5 });
    const seen = vi.fn();
    b.subscribe(PLAN, seen);
    const first = await b.send(PLAN, "pitch-1", details);
    expect(first.state).toBe("sent");
    expect(b.approvals[0]!.details).toEqual(approvalDetails(details, "whatsapp"));
    expect(b.approvals[0]!.details.notes).toBe("A birthday");
    await new Promise((r) => setTimeout(r, 20));
    expect((await b.get(PLAN))!.state).toBe("waiting");
    await expect(b.send(PLAN, "pitch-1", details)).rejects.toThrow("already a booking request");
    b.preview(PLAN, "confirmed");
    const done = (await b.get(PLAN))!;
    expect(done.state).toBe("confirmed");
    expect(done.code).toMatch(/^PLS-[A-Z0-9]{4}$/);
    expect(seen).toHaveBeenCalled();
  });
  it("a booking made under the current decision stays current whatever the phone's clock says", async () => {
    const b = localBookings({ now: () => Date.parse("2027-02-05T10:00:00Z") });
    const lockedAt = "2027-02-05T10:00:30Z";
    const sent = await b.send(PLAN, "p", details, lockedAt);
    b.preview(PLAN, "declined");
    const declined = (await b.get(PLAN))!;
    expect(sent.decision).toBe(lockedAt);
    expect(currentBooking(declined, lockedAt)).toBe(declined);
    expect(currentBooking(declined, "2027-02-05T11:00:00Z")).toBeNull();
  });
  it("another time can be taken; a cancel before the answer is a withdrawal", async () => {
    const b = localBookings({ seenAfterMs: 1 });
    await b.send(PLAN, "p", details);
    b.preview(PLAN, "counter");
    const c = await b.acceptCounter(PLAN, (await b.get(PLAN))!);
    expect(c.details.time).toBe(1245);
    expect(c.state).toBe("confirmed");
    const b2 = localBookings();
    await b2.send(PLAN, "p", details);
    expect((await b2.cancel(PLAN, (await b2.get(PLAN))!)).state).toBe("withdrawn");
  });
});
