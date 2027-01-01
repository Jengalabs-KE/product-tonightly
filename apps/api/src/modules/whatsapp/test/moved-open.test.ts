/**
 * A venue's no and a request that is already open, also when the venue has moved to another number since: it ends, and
 * nothing more goes for it, to no number. First by hand, with the no still waiting and carried out; then in random orders,
 * with requests open before each change of number, while the worker runs, stands still, dies or fails. The time that a
 * reminder or the closing words wait for goes by at every step. The last part: a new owner after the old one's account went,
 * an "on" while the off is being saved, and the off beside staff's step. The start is fixed (MOVED_SEED=<n>, or
 * MOVED_SEEDS=<from>-<to>, for others). The terms count as final here only for the codes. The pretend host; all made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { jobHandlers } from "../../../worker/handlers";
import { Worker } from "../../../worker/worker";
import { retrying } from "../../consents/retry";
import { verifyClaim } from "../adapters";
import { whatsappJobHandlers } from "../jobs";
import { inSendingHours } from "../../../../../../services/whatsapp/src/flows/venue";
import { api, hostDown, saveFails, signIn, VENUE_NUMBER_ID, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
type Send = (to: string, msg: { type: string; name?: string }, o: { purpose: string; bookingId?: string }) => Promise<{ ok: boolean }>;
/** Every message about a request that reached WhatsApp, by whatever gateway. */
const went: { bookingId: string; purpose: string }[] = [];
let undo = () => {};
beforeAll(async () => {
  e = await waEnv({ WA_DAILY_BUDGET_USD: "1000" });
  VENUE_TERMS.final = true;
  await e.rt.run(async (gw) => {
    const proto = Object.getPrototypeOf(gw.ctx.sender) as { send: Send };
    const send = proto.send;
    proto.send = async function (this: unknown, to, msg, o) {
      const r = await send.call(this, to, msg, o);
      if (r.ok && o.bookingId && o.purpose.startsWith("booking_")) went.push({ bookingId: o.bookingId, purpose: o.purpose });
      return r;
    };
    undo = () => void (proto.send = send);
  });
});
afterAll(async () => {
  undo();
  VENUE_TERMS.final = false;
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  await e.close();
});
beforeEach(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  await e.admin.sql`delete from public.rate_limits`;
  noon();
});
/** The last noon in Nairobi that has been: a venue's yes is never later than what it says after it. */
const noon = () => e.clock.set(new Date(`${new Date(Date.now() - 9 * 3_600_000).toISOString().slice(0, 10)}T09:00:00Z`));

type Owner = Awaited<ReturnType<typeof signIn>>;
interface Venue { placeId: string; digits: string; owner: Owner; codes: { digits: string; code: string }[] }
const path = (v: Venue) => `/venues/${v.placeId}/whatsapp`;
const off = async (v: Venue) => expect((await api(v.owner, "DELETE", path(v))).status).toBe(200);
const says = async (v: Venue) => (await api(v.owner, "GET", path(v))).json.whatsapp.state as string;
const comesIn = async (digits: string, text: string, people = false) => {
  e.inbound.useNumber(people ? e.wa.gateway.phoneNumberId : VENUE_NUMBER_ID);
  expect((await e.deliver(e.inbound.text(digits, text, new Date()))).status).toBe(200);
};
const put = async (v: Venue, digits: string) => {
  const r = await api(v.owner, "PUT", path(v), { whatsappNumber: `+${digits}`, termsVersion: VENUE_TERMS_VERSION, agree: true, termsAccepted: true });
  expect(r.status).toBe(200);
  const w = r.json.whatsapp as { state: string; confirm: { code: string } | null };
  if (w.confirm) v.codes.push({ digits, code: w.confirm.code });
  return w;
};
/** On, by its own code. */
async function on(): Promise<Venue> {
  const { placeId, digits } = await venueWithNumber(e);
  const owner = await signIn(e);
  const c = await api(owner, "POST", "/venue-claims", { placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
  expect(c.status).toBe(201);
  const code = c.json.whatsappCode.code as string;
  await comesIn(digits, `CLAIM ${code}`);
  await e.drain();
  const v = { placeId, digits, owner, codes: [{ digits, code }] };
  expect(await says(v)).toBe("on");
  return v;
}
const moves = async (v: Venue, digits = waNumber()) => {
  const { confirm } = await put(v, digits);
  if (confirm) await comesIn(digits, `CLAIM ${confirm.code}`);
  v.digits = digits;
};
async function newOwner(v: Venue): Promise<void> {
  const next = await signIn(e);
  const [c] = await e.admin.sql<{ id: string }[]>`
    insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role)
    values (${v.placeId}, ${next.userId}, 'documents', 'pending', ${VENUE_TERMS_VERSION}, 'app', 'owner') returning id`;
  await retrying(() => e.deps.db.service(null, (tx) => verifyClaim(tx, c!.id, v.placeId, next.userId, "owner")));
  v.owner = next;
}
async function request(v: Venue): Promise<{ id: string; route: string }> {
  const id = randomUUID();
  const r = await e.rt.run((gw) => {
    const now = gw.ctx.clock.now();
    const slot = new Date(now.getTime() + 30 * 3_600_000);
    return gw.requestBooking({
      bookingId: id, planId: randomUUID(), venueId: v.placeId, placeName: "Made-up Cafe", partySize: 3, slot, windowStart: slot, windowEnd: slot,
      guestFirstName: "Wanjiru", organiserRef: "demo", approvedAt: now,
    });
  });
  return { id, route: r.route };
}
/** So many minutes go by for the open requests; then the timers run. */
const goesBy = (minutes: number) => e.rt.run(async (gw) => {
  for (const b of gw.ctx.bookings.open()) b.sentAt = new Date(b.sentAt.getTime() - minutes * 60_000);
  await gw.tick();
});
const about = (id: string) => went.filter((m) => m.bookingId === id).length;
const state = (id: string) => e.rt.run(async (gw) => gw.ctx.bookings.get(id)?.state);
const due = async () => {
  await e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;
  await e.drain();
};

describe("a request is open at the old number, and the venue says no", () => {
  const NOES: Record<string, (v: Venue, old: string) => Promise<unknown>> = {
    "STOP to our venue number": (v) => comesIn(v.digits, "STOP"),
    "STOP to our people number": (v) => comesIn(v.digits, "STOP", true),
    "STOP from the old number": (_v, old) => comesIn(old, "STOP"),
    "STOP from the old number to our people number": (_v, old) => comesIn(old, "STOP", true),
    "the page's off": (v) => off(v),
    "a change of owner": (v) => newOwner(v),
  };
  for (const [how, no] of Object.entries(NOES))
    it(`${how}: nothing goes while it waits, and the request ends`, async () => {
      const v = await on();
      const old = v.digits;
      const [reminded, over] = [await request(v), await request(v)];
      expect([reminded.route, over.route]).toEqual(["whatsapp", "whatsapp"]);
      await moves(v);
      await e.drain();
      expect(await says(v)).toBe("on");
      await no(v, old);
      // A reminder's time, then the closing words'. The no still waits.
      await goesBy(31);
      await goesBy(20);
      expect([about(reminded.id), about(over.id)]).toEqual([1, 1]);
      const open = await request(v); // a new one, while it waits
      if (!how.includes("the old number")) expect(about(open.id)).toBe(0);
      await due();
      await goesBy(20);
      expect([await state(reminded.id), about(reminded.id), about(over.id)]).toEqual([expect.stringMatching(/closed|no_reply/), 1, 1]);
      await e.restart();
      await goesBy(60);
      expect([about(reminded.id), about(over.id)]).toEqual([1, 1]);
    });
  it("carried out before any timer: it is closed, and saved so", async () => {
    const v = await on();
    const { id } = await request(v);
    await moves(v);
    await e.drain();
    await comesIn(v.digits, "STOP");
    await e.drain();
    await e.restart();
    expect(await state(id)).toBe("closed");
  });
  it("it moved to a number that had sent STOP: the request ends", async () => {
    const v = await on();
    const { id } = await request(v);
    const next = waNumber();
    await comesIn(next, "STOP");
    await e.drain();
    await moves(v, next);
    await e.drain();
    expect([await says(v), await state(id)]).toEqual(["stopped", "closed"]);
    await goesBy(31);
    expect(about(id)).toBe(1);
  });
  it("nobody said no: the reminder and the closing words arrive", async () => {
    const v = await on();
    const { id } = await request(v);
    await moves(v);
    await e.drain();
    await goesBy(31);
    await goesBy(20);
    expect(went.filter((m) => m.bookingId === id).map((m) => m.purpose)).toEqual(["booking_request", "booking_followup", "booking_closed_no_reply"]);
  });
});

/** The next whole second, so that a message counts as later than what came before. */
const nextSecond = () => new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000)));
const onlyFor = (kind: string) => new Worker(e.deps, { [kind]: whatsappJobHandlers(e.rt)[kind]! }, {});

describe("the page's no still waits, the worker starts anew, and the venue writes to us", () => {
  const NOES: Record<string, (v: Venue) => Promise<unknown>> = { "the page's off": off, "a change of owner": newOwner };
  const STARTS: Record<string, () => Promise<unknown>> = {
    "the worker starts anew": () => e.restart(),
    "a save fails": () => saveFails(e, () => e.rt.run((gw) => gw.tick())),
  };
  for (const [how, no] of Object.entries(NOES)) for (const [start, again] of Object.entries(STARTS))
    for (const words of ["we have a table at 9pm", "yes"])
      it(`${how}, ${start}, "${words}": no booking message is the answer, and the request ends`, async () => {
        const v = await on();
        const { id, route } = await request(v);
        expect(route).toBe("whatsapp");
        await no(v);
        await again();
        const before = e.graph.to(v.digits).length;
        await comesIn(v.digits, words);
        await onlyFor("whatsapp.inbound").tick(10);
        expect([about(id), await state(id)]).toEqual([1, "closed"]);
        const told = JSON.stringify(e.graph.to(v.digits).slice(before).map((m) => m.body));
        expect(told).not.toMatch(/Wanjiru|interactive|template/);
        const events = await e.admin.sql<{ doc: string }[]>`select to_jsonb(a)::text as doc from public.whatsapp_agent_events a where to_jsonb(a)::text like ${`%${id}%`}`;
        expect(events.map((x) => x.doc).join()).not.toMatch(/counter/);
        await due();
        await goesBy(60);
        expect([about(id), await says(v)]).toEqual([1, "off"]);
      });
});

describe("the move to a new number waits for another try, and that number says STOP", () => {
  /** The code from the new number came in, and its first try failed. */
  const FAILS: Record<string, () => Promise<unknown>> = {
    "the code was not looked at": () => new Worker(e.deps, { "whatsapp.inbound": async () => { throw new Error("the gateway can not be reached"); } }, {}).tick(10),
    "the code was used, and not saved": () => saveFails(e, async () => void (await e.waWorker.tick(10))),
  };
  const waiting = async (fails: () => Promise<unknown>) => {
    const v = await on();
    const old = v.digits;
    const asked = await request(v);
    await moves(v);
    await fails();
    expect(await says(v)).toBe("on");
    const [o] = await e.admin.sql<{ number: string }[]>`select whatsapp_number as number from public.venue_messaging_optins where place_id = ${v.placeId}`;
    expect([asked.route, o!.number]).toEqual(["whatsapp", `+${old}`]);
    return { v, old, id: asked.id };
  };
  for (const [how, fails] of Object.entries(FAILS)) for (const people of [false, true]) for (const handled of [true, false])
    it(`${how}; STOP to our ${people ? "people" : "venue"} number, ${handled ? "carried out" : "still waiting"}: nothing goes, and the page says so`, async () => {
      const { v, id } = await waiting(fails);
      await comesIn(v.digits, "STOP", people);
      if (handled) await e.drain(); // the code is not due yet
      expect(await says(v)).toBe("stopped");
      await goesBy(31);
      await goesBy(20);
      const more = await request(v);
      expect([about(id), about(more.id), more.route]).toEqual([1, 0, "queued"]);
      await e.restart();
      await goesBy(5);
      expect([about(id), about(more.id), await says(v)]).toEqual([1, 0, "stopped"]);
      await due();
      await goesBy(20);
      expect([about(id), about(more.id), await says(v)]).toEqual([1, 0, "stopped"]);
      expect([await state(id), await state(more.id)]).toEqual([expect.stringMatching(/closed|no_reply/), "closed"]);
      // START from there is a new yes: new requests go, the old ones stay over.
      await nextSecond();
      await comesIn(v.digits, "START");
      await due();
      const next = await request(v);
      await goesBy(1);
      expect([await says(v), about(next.id), about(id), about(more.id)]).toEqual(["on", 1, 1, 0]);
    });
  for (const [how, fails] of Object.entries(FAILS)) it(`${how}; nobody said STOP: on it is, and the reminder comes`, async () => {
    const { v, id } = await waiting(fails);
    await goesBy(31);
    expect([await says(v), about(id), about((await request(v)).id)]).toEqual(["on", 2, 1]);
  });
  it("the page goes back to the old number after the STOP: that yes is the last word", async () => {
    const { v, old } = await waiting(FAILS["the code was used, and not saved"]!);
    await comesIn(v.digits, "STOP");
    await e.drain();
    await nextSecond();
    expect((await put(v, old)).state).toBe("on");
    expect([await says(v), about((await request(v)).id)]).toEqual(["on", 1]);
  });
  it("the STOP was there before the code was made, or comes from a number the venue has left: the venue is on where it is", async () => {
    const v = await on();
    const [left, next] = [v.digits, waNumber()];
    await comesIn(next, "STOP");
    await e.drain();
    await nextSecond();
    await put(v, next);
    expect([await says(v), about((await request(v)).id)]).toEqual(["on", 1]);
    await moves(v);
    await e.drain();
    await comesIn(left, "STOP");
    await e.drain();
    expect([await says(v), about((await request(v)).id)]).toEqual(["on", 1]);
  });
  it("somebody else's claim, which moves nothing, is no no of the venue", async () => {
    const v = await on();
    const listed = waNumber();
    await e.admin.sql`update public.places set whatsapp = ${`+${listed}`} where id = ${v.placeId}`;
    const c = await api(await signIn(e), "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
    expect(c.status).toBe(201);
    await comesIn(listed, "STOP");
    await e.drain();
    expect([await says(v), about((await request(v)).id)]).toEqual(["on", 1]);
  });
});

describe("a request that was never sent, and the venue moves", () => {
  it("it waited for another venue's off on the number: it goes once, to the number the venue has now", async () => {
    const [a, b] = [await on(), await on()];
    await moves(b, a.digits);
    await e.drain();
    await off(a);
    const { id, route } = await request(b);
    expect([route, about(id)]).toEqual(["queued", 0]);
    await moves(b);
    await onlyFor("whatsapp.inbound").tick(10);
    await goesBy(0);
    await due();
    await goesBy(0);
    const to = (digits: string) => e.graph.to(digits).filter((m) => JSON.stringify(m.body).includes(id)).length;
    expect([about(id), to(a.digits), to(b.digits), await state(id)]).toEqual([1, 0, 1, "sent"]);
  });
});

describe("what else could bring requests back, or lose a yes", () => {
  it("the old owner's account is gone when a new owner comes: it is a change of owner all the same", async () => {
    const v = await on();
    await e.admin.sql`update public.users set deleted_at = now() where id = ${v.owner.userId}`;
    await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    const verified = await e.admin.sql`select 1 from public.venue_claims where place_id = ${v.placeId} and status = 'verified'`;
    expect(verified.length).toBe(0);
    await newOwner(v);
    expect(await says(v)).toBe("off");
    await due();
    const { id } = await request(v);
    expect(about(id)).toBe(0);
  });
  it("a first owner is no change of owner: what staff wrote down stays on", async () => {
    const { placeId, digits } = await venueWithNumber(e);
    await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
      values (${placeId}, 'whatsapp', ${`+${digits}`}, now(), 'recorded_call', 'demo-call', ${e.rt.hashOf(digits)}, 'staff:demo')`;
    // Somebody's claim was refused before: that one never had the venue.
    await e.admin.sql`insert into public.venue_claims (place_id, user_id, method, status, ended_at, terms_version, channel, role)
      values (${placeId}, ${(await signIn(e)).userId}, 'documents', 'rejected', now(), ${VENUE_TERMS_VERSION}, 'app', 'owner')`;
    const v: Venue = { placeId, digits, owner: await signIn(e), codes: [] };
    await newOwner(v);
    expect(await says(v)).toBe("on");
  });
  it("the page says on again while its off is being saved: on it is, and requests go", async () => {
    const v = await on();
    await off(v);
    const rt = e.rt as unknown as { save: (...x: unknown[]) => Promise<void> };
    const save = rt.save;
    rt.save = async (...x) => {
      rt.save = save;
      expect((await put(v, v.digits)).state).toBe("on");
      return save.apply(rt, x);
    };
    await e.waWorker.tick(1);
    expect(rt.save).toBe(save);
    expect(await says(v)).toBe("on");
    await due();
    expect(await says(v)).toBe("on");
    const { id } = await request(v);
    expect(about(id)).toBe(1);
  });
  it("the page's off and staff's yes to another claim at one moment: the page never answers that it is busy", async () => {
    for (let i = 0; i < 8; i++) {
      const v = await on();
      const next = await signIn(e);
      const c = await api(next, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
      const claimId = c.json.claim.id as string;
      // Staff's step, with a pause where the two cross: it has the row, and is about to take the codes.
      let row = () => {};
      const has = new Promise<void>((done) => (row = done));
      const staff = retrying(() => e.deps.db.service(null, async (tx) => {
        await verifyClaim(tx, claimId, v.placeId, next.userId, "owner");
        row();
        await new Promise((r) => setTimeout(r, 60));
        await tx`delete from public.whatsapp_claim_codes where claim_id = ${claimId} and used_at is null`;
      }));
      await has;
      const r = await api(v.owner, "DELETE", path(v));
      await staff;
      // The venue may be the next owner's by then: that is the only other true answer.
      expect([200, 403]).toContain(r.status);
      v.owner = next;
      expect(await says(v)).toBe("off");
    }
  });
});

// ---- Random orders -------------------------------------------------------------------------------------------------

function dice(seed: number): <T>(of: readonly T[]) => T {
  let a = seed >>> 0;
  return (of) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return of[Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * of.length)]!;
  };
}
/**
 * `digits`: the number in its row. `next`: the one it is moving to, while the code from there is not handled: a STOP from
 * that one is the venue's at once. `leaving`: its no is a STOP from the number it is leaving, after the code from the new
 * one: nothing goes until it has arrived, and there it is on. `no`: said since the last yes. `asks`: its requests, and
 * whether a STOP ended them for good.
 */
interface Room extends Venue { next: string | null; no: boolean; leaving: boolean; asks: { id: string; at: string; ended: boolean; seen: number }[] }
interface Line { rooms: Room[]; numbers: string[]; stopped: Set<string>; story: string[] }
const WORDS = ["moves", "moves", "moves", "moves back", "page off", "page on", "STOP", "STOP", "STOP to the people number", "STOP from an old number", "START", "START from an old number", "an old code", "new owner", "talk", "off, and START, at one moment", "the other time"] as const;
const WEATHER = ["runs", "runs", "stands still", "dies", "fails", "messages wait", "the pages wait", "WhatsApp is down", "can not save"] as const;
const STEPS = 7;

/** Which venue has arrived at its new number? One that had sent STOP brings its no along. */
async function arrivals(l: Line): Promise<void> {
  for (const r of l.rooms) {
    const [o] = await e.admin.sql<{ number: string }[]>`select whatsapp_number as number from public.venue_messaging_optins where place_id = ${r.placeId}`;
    r.digits = o!.number.slice(1);
    if (r.next !== r.digits) continue;
    r.next = null;
    if (r.leaving) r.no = false;
    r.leaving = false;
    if (l.stopped.has(r.digits)) r.no = true;
  }
}

async function speaks(l: Line, r: Room, word: (typeof WORDS)[number], roll: ReturnType<typeof dice>): Promise<boolean> {
  const olds = l.numbers.filter((n) => l.rooms.every((x) => x.digits !== n && x.next !== n));
  const mine = r.next ?? r.digits;
  /** This number said stop: every venue on it is off, and what is open there or of those venues is over. */
  const stops = async (digits: string, people = false) => {
    await comesIn(digits, "STOP", people);
    l.stopped.add(digits);
    for (const x of l.rooms) {
      if (x.next === digits || (x.digits === digits && x.next === null)) x.leaving = false;
      else if (x.digits === digits && !x.no) x.leaving = true;
      if (x.digits === digits || x.next === digits) x.no = true;
      for (const a of x.asks) if (a.at === digits || x.digits === digits) a.ended = true;
    }
  };
  /** It undoes a STOP, never a page's off. Which venue of two it turns on is not asked here: none is held to a no it may have undone. */
  const starts = () => {
    if (l.stopped.delete(mine)) for (const x of l.rooms) if ((x.next ?? x.digits) === mine) x.no = false;
  };
  /** A code that has not been handled yet is worth nothing after this no: the venue stays at its number. */
  const leaves = async (x: Room) => {
    await arrivals(l);
    x.next = null;
    x.leaving = false;
  };
  switch (word) {
    case "moves":
    case "moves back": {
      if (word === "moves back" && !olds.length) return false;
      const to = word === "moves" ? waNumber() : roll(olds);
      if (!l.numbers.includes(to)) l.numbers.push(to);
      const { state: now, confirm } = await put(r, to);
      if (confirm) await comesIn(to, `CLAIM ${confirm.code}`);
      else expect(["on", "stopped"]).toContain(now); // it had confirmed this number before; a STOP from it may still wait
      r.next = to;
      r.leaving = false;
      if (!l.stopped.has(to)) r.no = false;
      return true;
    }
    case "page off":
      await off(r);
      await leaves(r);
      r.no = true;
      return true;
    case "page on": {
      if (l.stopped.has(mine)) return false;
      const { confirm } = await put(r, mine);
      if (confirm) await comesIn(mine, `CLAIM ${confirm.code}`);
      r.no = false;
      return true;
    }
    case "STOP":
    case "STOP to the people number":
      await stops(mine, word !== "STOP");
      return true;
    case "STOP from an old number":
      if (!olds.length) return false;
      await stops(roll(olds), roll([true, false]));
      return true;
    case "START":
      await comesIn(mine, "START");
      starts();
      return true;
    case "START from an old number": {
      if (!olds.length) return false;
      const n = roll(olds);
      await comesIn(n, "START");
      l.stopped.delete(n);
      return true;
    }
    case "an old code": {
      const c = roll(r.codes);
      if (c.digits !== mine || l.stopped.has(c.digits)) return false;
      await comesIn(c.digits, `CLAIM ${c.code}`);
      return true;
    }
    case "new owner":
      await newOwner(r);
      await leaves(r);
      r.no = true;
      return true;
    case "talk":
      await comesIn(mine, "good evening");
      return true;
    case "off, and START, at one moment":
      await Promise.all([off(r), comesIn(mine, "START")]);
      starts();
      await leaves(r);
      r.no = true;
      return true;
    case "the other time": {
      const a = r.asks.filter((x) => !x.ended).at(-1);
      if (!a) return false;
      await comesIn(a.at, "we have a table at 9pm");
      return true;
    }
  }
}

const [from, to] = (process.env.MOVED_SEEDS ?? `${process.env.MOVED_SEED ?? 1}-${process.env.MOVED_SEED ?? 3}`).split("-").map(Number) as [number, number];
for (let seed = from; seed <= to; seed++) for (const clock of ["noon", "the true time"] as const)
  it(`random orders, requests open before each change of number (start ${seed}, ${clock})`, async () => {
    const roll = dice(seed * 7919 + (clock === "noon" ? 0 : 1));
    // At night nothing is sent to a venue: then it is the same minute 12 hours ago, so the test sees as much at any hour.
    const day = inSendingHours(new Date(), "Africa/Nairobi") ? 0 : 12 * 3_600_000;
    const setClock = () => (clock === "noon" ? noon() : e.clock.set(new Date(Date.now() - day)));
    setClock();
    const lines: Line[] = [];
    for (const rooms of [1, 1, 2]) {
      const l: Line = { rooms: [], numbers: [], stopped: new Set(), story: [] };
      for (let i = 0; i < rooms; i++) l.rooms.push({ ...(await on()), next: null, no: false, leaving: false, asks: [] });
      if (rooms === 2) {
        await moves(l.rooms[1]!, l.rooms[0]!.digits); // two on one number
        await e.drain();
      }
      l.numbers = [...new Set(l.rooms.map((r) => r.digits))];
      lines.push(l);
    }
    const wrong: string[] = [];
    let [afterMove, over] = [0, 0];
    const ask = async (l: Line, r: Room) => {
      const { id } = await request(r);
      const seen = about(id);
      if (seen && r.no) wrong.push(`a new request after a no: ${l.story.join(" > ")}`);
      if (!seen) return;
      const hash = await e.rt.run(async (gw) => gw.ctx.bookings.get(id)!.venueHash as string);
      r.asks.push({ id, at: l.numbers.find((n) => e.rt.hashOf(n) === hash)!, ended: false, seen });
    };
    const look = (when: string) => {
      for (const l of lines) for (const r of l.rooms) for (const a of r.asks) {
        const more = about(a.id) - a.seen;
        a.seen += more;
        if ((a.ended || r.no) && !more) over++;
        if (more && (a.ended || r.no)) wrong.push(`${went.filter((m) => m.bookingId === a.id).at(-1)!.purpose} after a no, ${when}: ${l.story.join(" > ")}`);
        else if (more && a.at !== r.digits) afterMove++;
      }
    };
    const check = async (when: string) => {
      look(`${when}, by what the worker did`); // before a venue arrives at a number whose STOP it brings along
      for (const l of lines) await arrivals(l);
      await goesBy(roll([1, 16, 31]));
      look(when);
      for (const l of lines) for (const r of l.rooms) if (r.no && (await says(r)) === "on") wrong.push(`the page of venue ${l.rooms.indexOf(r) + 1} says on after a no, ${when}: ${l.story.join(" > ")}`);
    };
    const ticks = async (w: Worker, times: number) => {
      for (let i = 0; i < times; i++) {
        await e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;
        await w.tick(200);
      }
    };
    const only = (kind: string) => new Worker(e.deps, { [kind]: whatsappJobHandlers(e.rt)[kind]! }, {});
    const turn = async (weather: (typeof WEATHER)[number]) => {
      if (weather === "runs") await ticks(e.waWorker, 2);
      else if (weather === "messages wait") await ticks(only("whatsapp.command"), 2);
      else if (weather === "the pages wait") await ticks(only("whatsapp.inbound"), 2);
      else if (weather === "WhatsApp is down") await hostDown(e, () => ticks(e.waWorker, 2));
      else if (weather === "can not save") await saveFails(e, () => ticks(e.waWorker, 2));
      else if (weather === "dies") {
        for (let i = 0; i < 3; i++) await e.waWorker.claim();
        await e.restart();
        await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where kind like 'whatsapp.%' and state = 'running'`;
        await e.waWorker.releaseStale();
      } else if (weather === "fails") {
        const broken = async () => {
          throw new Error("the gateway can not be reached");
        };
        await ticks(new Worker(e.deps, Object.fromEntries(Object.keys(whatsappJobHandlers(e.rt)).map((k) => [k, broken])), {}), 3);
      }
    };
    for (let step = 0; step < STEPS; step++) {
      await new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000))); // a message carries whole seconds
      await e.admin.sql`delete from public.rate_limits`;
      setClock();
      const weather = roll(WEATHER);
      for (const l of lines) {
        await arrivals(l);
        for (const r of l.rooms) await ask(l, r); // open before the word is said
        let [r, word] = [roll(l.rooms), roll(WORDS)];
        while (!(await speaks(l, r, word, roll))) [r, word] = [roll(l.rooms), roll(WORDS)];
        l.story.push(`${word} ${l.rooms.indexOf(r) + 1} (${weather})`);
      }
      await check("before the worker's turn");
      await turn(weather);
      await check("after it");
    }
    for (let i = 0; i < 3; i++) await turn("runs");
    await e.restart();
    setClock();
    await check("in the end");
    // Whatever is open still is of a venue that is on.
    const open = await e.rt.run(async (gw) => gw.ctx.bookings.open().filter((b) => gw.ctx.venues.get(b.venueId)?.optedIn === false).map((b) => b.state));
    expect([wrong, open]).toEqual([[], []]);
    expect(over).toBeGreaterThan(5);
    if (process.env.MOVED_LOG) console.log(`start ${seed}, ${clock}: ${over} looks at a request after a no, ${afterMove} messages after a move without one, ${lines.flatMap((l) => l.rooms).flatMap((r) => r.asks).length} requests`);
  }, 120_000);
