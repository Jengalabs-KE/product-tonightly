/**
 * Two venues on one WhatsApp number (two rooms of one owner). One turns booking requests off on its page: nothing goes
 * to the number while that waits to be carried out, and what was meant for the other goes after it. The gateway is the
 * pretend host. All made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { enqueue } from "../../../worker/queue";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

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
