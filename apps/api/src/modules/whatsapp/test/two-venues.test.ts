/**
 * Two venues on one WhatsApp number (two rooms of one owner). One turns booking requests off on its page: nothing goes
 * to the number while that waits to be carried out, and what was meant for the other goes after it. The gateway is the
 * pretend host. Then: a page's off against messages of the venue's own that still wait, a STOP that counts for both,
 * and the number of a venue that is its owner's own. All made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { jobHandlers } from "../../../worker/handlers";
import { enqueue } from "../../../worker/queue";
import { api, signIn, VENUE_NUMBER_ID, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => e.close());
beforeEach(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
});

type Owner = Awaited<ReturnType<typeof signIn>>;
interface Venue { placeId: string; owner: Owner }
const job = (payload: Record<string, unknown>) => e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", payload, { maxAttempts: 6 }));
async function venueOn(digits: string): Promise<Venue> {
  const { placeId } = await venueWithNumber(e);
  const owner = await signIn(e);
  await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
    values (${placeId}, 'whatsapp', ${`+${digits}`}, now() - interval '1 hour', 'recorded_call', ${`demo:${placeId}`}, ${e.rt.hashOf(digits)}, 'staff:demo')`;
  await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId}, ${owner.userId}, 'owner')`;
  await job({ name: "venue_optin", placeId });
  await e.drain();
  return { placeId, owner };
}
const off = async (v: Venue) => expect((await api(v.owner, "DELETE", `/venues/${v.placeId}/whatsapp`)).status).toBe(200);
const says = async (v: Venue) => (await api(v.owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state as string;
/** The job of the page's off comes late. */
const late = () => e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where payload ->> 'name' = 'venue_optin' and state = 'queued'`;
const due = async () => {
  await e.admin.sql`update public.jobs set run_at = now() where payload ->> 'name' = 'venue_optin' and state = 'queued'`;
  await e.drain();
};
const tick = async () => {
  await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.tick", {}));
  await e.drain();
};
const requests = (digits: string) => e.graph.to(digits).filter((m) => (m.body as { template?: { name: string } }).template?.name === "venue_booking_request").length;
const thread = async (id: string) => (await e.admin.sql<{ state: string }[]>`select state from public.whatsapp_booking_threads where booking_ref = ${id}`)[0]?.state;

/** The organiser taps "Send request" for a table at this venue. */
async function book(v: Venue): Promise<string> {
  const org = await signIn(e);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const w = tomorrowEvening().proposedWindow;
  const slot = new Date(Date.parse(w.start) + 30 * 60_000);
  const [b] = await e.admin.sql<{ id: string }[]>`
    insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, table_name, code)
    values (${plan.id}, ${v.placeId}, ${org.userId}, 1, 'whatsapp', 'draft', ${slot}, tstzrange(${w.start}::timestamptz, ${w.end}::timestamptz, '[)'), 3, 'Wanjiru', ${`TNL-${randomUUID().slice(0, 6).toUpperCase()}`})
    returning id`;
  const details = { placeId: v.placeId, requestedSlot: slot.toISOString(), windowStart: new Date(w.start).toISOString(), windowEnd: new Date(w.end).toISOString(), partySize: 3, tableName: "Wanjiru", notes: null };
  const tap = await org.client.call("createApproval", { body: { action: "booking_send", targetTable: "bookings", targetId: b!.id, details } });
  await job({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
  await e.drain();
  return b!.id;
}

describe("two venues on one number", () => {
  it("one turns it off on its page: no request goes while that waits, for neither; the other's goes after it", async () => {
    const digits = waNumber();
    const [a, b] = [await venueOn(digits), await venueOn(digits)];
    await off(a);
    await late();
    expect([await says(a), await says(b)]).toEqual(["off", "on"]);
    const [forA, forB] = [await book(a), await book(b)];
    await tick();
    expect(requests(digits)).toBe(0);
    expect(await thread(forB)).toBe("queued");
    // The worker starts again meanwhile: what waits is kept.
    await e.restart();
    await tick();
    expect([requests(digits), await thread(forB)]).toEqual([0, "queued"]);

    await due();
    await tick();
    await tick();
    expect(requests(digits)).toBe(1);
    expect([await thread(forA), await thread(forB)]).toEqual(["closed", "sent"]);
    expect([await says(a), await says(b)]).toEqual(["off", "on"]);
    // The venue that is on can answer.
    await e.tapTemplate(digits, `v1:bk:${forB}:yes`, e.graph.last(digits)!.messageId, { venueLine: true });
    expect(await thread(forB)).toBe("confirmed");
  });

  it("an open booking of the other goes on when one turns it off", async () => {
    const digits = waNumber();
    const [a, b] = [await venueOn(digits), await venueOn(digits)];
    const forB = await book(b);
    expect(await thread(forB)).toBe("sent");
    const asked = e.graph.last(digits)!.messageId;
    await off(a);
    await e.drain();
    expect(await thread(forB)).toBe("sent");
    await e.tapTemplate(digits, `v1:bk:${forB}:yes`, asked, { venueLine: true });
    expect(await thread(forB)).toBe("confirmed");
  });

  it("both turn it off: nothing goes, while it waits and after", async () => {
    const digits = waNumber();
    const [a, b] = [await venueOn(digits), await venueOn(digits)];
    await off(a);
    await off(b);
    await late();
    await book(b);
    await due();
    await tick();
    expect(requests(digits)).toBe(0);
  });

  it("a venue that moved to another number and turned it off: nothing goes to the old one while that waits", async () => {
    const [old, next] = [waNumber(), waNumber()];
    const a = await venueOn(old);
    await e.admin.sql`update public.venue_messaging_optins set whatsapp_number = ${`+${next}`}, phone_hash = ${e.rt.hashOf(next)} where place_id = ${a.placeId}`;
    await off(a);
    await late();
    await book(a);
    expect([requests(old), requests(next)]).toEqual([0, 0]);
    await due();
    await tick();
    expect([requests(old), requests(next)]).toEqual([0, 0]);
  });
});

/** It came in; nobody has handled it yet. */
const comesIn = async (digits: string, text: string, o: { at?: Date; people?: boolean } = {}) => {
  e.inbound.useNumber(o.people ? e.wa.gateway.phoneNumberId : VENUE_NUMBER_ID);
  expect((await e.deliver(e.inbound.text(digits, text, o.at ?? new Date()))).status).toBe(200);
};
const row = async (v: Venue) => (await e.admin.sql<{ off: boolean; why: string | null }[]>`
  select opted_out_at is not null as off, off_reason as why from public.venue_messaging_optins where place_id = ${v.placeId}`)[0]!;
const holds = (v: Venue) => e.rt.gateway!.venueState(v.placeId)?.optedIn;

describe("a venue's off on its page, and a message of its own that still waits", () => {
  for (const venues of [1, 2])
    for (const when of ["before", "after"] as const)
      it(`START sent ${when} the off, ${venues === 1 ? "one venue" : "two venues"} on the number: the off stays`, async () => {
        const digits = waNumber();
        const b = venues === 2 ? await venueOn(digits) : null;
        const a = await venueOn(digits); // the last one speaks for the number
        if (when === "before") await comesIn(digits, "START", { at: new Date(Date.now() - 2000) });
        await off(a);
        await late();
        if (when === "after") await comesIn(digits, "START", { at: new Date(Date.now() + 2000) });
        await e.drain(); // the START, not the off
        expect([await says(a), holds(a), await row(a)]).toEqual(["off", false, { off: true, why: "page" }]);
        await book(a);
        expect(requests(digits)).toBe(0);
        await due();
        await e.restart();
        await tick();
        expect([await says(a), holds(a)]).toEqual(["off", false]);
        if (b) {
          expect([await says(b), holds(b)]).toEqual(["on", true]);
          await book(b);
          expect(requests(digits)).toBe(1);
        }
      });

  it("a STOP read after the off does not take its place: START does not undo the page", async () => {
    for (const people of [false, true]) {
      const digits = waNumber();
      const a = await venueOn(digits);
      await comesIn(digits, "STOP", { people });
      await off(a);
      await late();
      await e.drain();
      expect(await row(a)).toEqual({ off: true, why: "page" });
      await comesIn(digits, "START", { at: new Date(Date.now() + 2000) });
      await e.drain();
      await due();
      expect([await says(a), holds(a)]).toEqual(["off", false]);
    }
  });

  it("a STOP whose words are gone, read after the off: the same", async () => {
    const digits = waNumber();
    const a = await venueOn(digits);
    await comesIn(digits, "STOP");
    await e.admin.sql`update public.whatsapp_inbound set sealed = null where handled_at is null`;
    await off(a);
    await late();
    await e.drain();
    expect(await row(a)).toEqual({ off: true, why: "page" });
  });

  it("the page says off while a START is being handled: the off stays", async () => {
    const digits = waNumber();
    const a = await venueOn(digits);
    e.clock.set(new Date(Date.now() + 60_000)); // the gateway's yes is dated later than the page's no
    const send = e.graph.request;
    e.graph.request = async (...x: Parameters<typeof send>) => {
      e.graph.request = send;
      await off(a);
      await late();
      return send.apply(e.graph, x);
    };
    await comesIn(digits, "START");
    await e.drain();
    e.graph.request = send;
    expect([await row(a), await says(a)]).toEqual([{ off: true, why: "page" }, "off"]);
    await due();
    expect([await says(a), holds(a)]).toEqual(["off", false]);
    e.clock.set(`${new Date().toISOString().slice(0, 10)}T09:00:00Z`);
  });
});

describe("a STOP is the number's", () => {
  for (const how of ["written to our venue number", "written to our people number", "tapped on our people number"] as const)
    it(`${how}, then START to the people number: no page says "on" while nothing goes`, async () => {
      const digits = waNumber();
      const [a, b] = [await venueOn(digits), await venueOn(digits)];
      if (how.startsWith("tapped")) await e.tapTemplate(digits, "v1:stop", undefined);
      else await comesIn(digits, "STOP", { people: how.endsWith("people number") });
      await e.drain();
      expect([await row(a), await row(b)]).toEqual([{ off: true, why: "stop" }, { off: true, why: "stop" }]);
      await comesIn(digits, "START", { at: new Date(Date.now() + 2000), people: true });
      await e.drain();
      expect([await says(a), await says(b)]).toEqual(["off", "off"]);
      // Its own START, to the venue number, still turns one of them on. The other does it on its page.
      await comesIn(digits, "START", { at: new Date(Date.now() + 3000) });
      await e.drain();
      const on = [a, b].filter(holds);
      expect(on).toHaveLength(1);
      expect([await says(a), await says(b)].sort()).toEqual(["off", "on"]);
      await book(on[0]!);
      expect(requests(digits)).toBe(1);
    });
});

describe("a venue's number that is its owner's own", () => {
  const goes = async (m: Owner) => {
    await e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`;
    await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
  };
  for (const [when, before] of [["the gateway forgets the account, then starts again", false], ["the worker starts again first", true]] as const)
    it(`the account goes, ${when}: requests still reach the venue`, async () => {
      const m = await signIn(e);
      const digits = m.phone!.slice(1);
      const v = await venueOn(digits);
      expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
      await e.drain();
      await goes(m);
      if (before) await e.restart();
      await e.drain();
      await e.restart();
      expect(await says(v)).toBe("on");
      await book(v);
      expect(requests(digits)).toBe(1);
      // Only the number is kept. Nothing says whose it was, and the person's yes is gone.
      const kept = await e.admin.sql<{ userId: string | null }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${e.rt.hashOf(digits)}`;
      expect(kept.map((r) => r.userId)).toEqual([null]);
      expect(e.rt.gateway!.ctx.consent.has(e.rt.hashOf(digits) as never, "wa_plan_updates")).toBe(false);
    });

  for (const when of ["after the account went", "while the off still waits when the account goes"] as const)
    it(`the last venue on it switches off, ${when}: the number goes too`, async () => {
      const m = await signIn(e);
      const digits = m.phone!.slice(1);
      const hash = e.rt.hashOf(digits);
      const kept = async () => [(await e.admin.sql`select 1 from public.whatsapp_contacts where phone_hash = ${hash}`).length, e.rt.gateway!.ctx.vault.get(hash as never) !== undefined];
      const [a, b] = [await venueOn(digits), await venueOn(digits)];
      expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
      await e.drain();
      if (when.startsWith("while")) {
        await off(a);
        await off(b);
        await late();
      }
      await goes(m);
      await e.drain();
      expect(await kept()).toEqual([1, true]);
      if (when.startsWith("after")) {
        await e.restart(); // also when the worker started anew in between
        await off(a);
        await e.drain();
        expect(await kept()).toEqual([1, true]); // the other one still takes requests
        await off(b);
      }
      await due();
      expect(await kept()).toEqual([0, false]);
      await e.restart();
      await tick();
      expect(await kept()).toEqual([0, false]);
      // One of them on again on its page: the number comes from its own row.
      await e.admin.sql`update public.venue_messaging_optins set opted_out_at = null, off_reason = null, opted_in_at = now(), evidence_ref = 'demo-again' where place_id = ${a.placeId}`;
      await job({ name: "venue_optin", placeId: a.placeId });
      await e.drain();
      await book(a);
      expect(requests(digits)).toBe(1);
    });

  it("the last venue on it switches off, and somebody new has the number, or a yes on it: it stays", async () => {
    for (const how of ["a new account", "a yes in a chat"] as const) {
      const m = await signIn(e);
      const digits = m.phone!.slice(1);
      const v = await venueOn(digits);
      await goes(m);
      await e.drain();
      if (how === "a new account") {
        await e.admin.sql`update public.users set phone_enc = null, phone_hash = null where id = ${m.userId}`;
        const next = await signIn(e);
        await e.admin.sql`select private.set_user_phone(${next.userId}, ${m.phone!})`;
      } else {
        await comesIn(digits, "START", { at: new Date(Date.now() + 1000), people: true });
        await e.drain();
      }
      await off(v);
      await e.drain();
      expect(await e.admin.sql`select 1 from public.whatsapp_contacts where phone_hash = ${e.rt.hashOf(digits)}`).toHaveLength(1);
    }
  });

  it("no venue takes requests on it any more: the number goes with the account", async () => {
    const m = await signIn(e);
    const digits = m.phone!.slice(1);
    const v = await venueOn(digits);
    expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
    await off(v);
    await e.drain();
    await goes(m);
    await e.drain();
    expect(await e.admin.sql`select 1 from public.whatsapp_contacts where phone_hash = ${e.rt.hashOf(digits)}`).toHaveLength(0);
    expect(e.rt.gateway!.ctx.vault.get(e.rt.hashOf(digits) as never)).toBeUndefined();
  });
});
