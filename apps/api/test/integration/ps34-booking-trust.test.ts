/**
 * ps34 T43 and T45 on the server: the cap on tables held at once, the no-show count, a venue's reply record and
 * its bookable line, and "Wrong booking, undo". All made-up people and places.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, planStatus, record, refused, testCode } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
// Each test signs in many made-up people; the sign-in limit is not what is tested here.
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
});

const base = (planId: string) => `/plans/${planId}/bookings`;
const hours = (h: number) => new Date(Date.now() + h * 3600_000);

/** A booking row for `userId` on another plan, written straight to the table. */
async function otherBooking(userId: string, state: string, slot: Date, extra: { confirmed?: boolean } = {}) {
  const d = await lockedPlan(env);
  await env.admin.sql`update public.plans set organiser_id = ${userId} where id = ${d.planId}`;
  await env.admin.sql`
    insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code,
                                 confirmed_by, confirmed_slot)
    values (${d.planId}, ${d.placeId}, ${userId}, 1, 'call_self', ${state}, ${slot}, 4, ${testCode()},
            ${extra.confirmed ? "user_reported" : null}, ${extra.confirmed ? slot : null})`;
}

describe("T45 who may book (B1, B2)", () => {
  it("caps the tables an organiser holds at once; a past table or an ended one does not count", async () => {
    const c = await lockedPlan(env);
    await otherBooking(c.org.userId, "handed_off", hours(30));
    await otherBooking(c.org.userId, "confirmed", hours(50), { confirmed: true });
    // Ended or already happened: not open.
    await otherBooking(c.org.userId, "withdrawn", hours(20));
    await otherBooking(c.org.userId, "confirmed", hours(-30), { confirmed: true });

    const t = await ok(c.org, "GET", `${base(c.planId)}/trust`);
    expect(t).toMatchObject({ canBook: false, canWalkIn: false, refusal: "too_many_open", openBookings: 2, noShows: 0, venue: null });
    await refused(c.org, "POST", `${base(c.planId)}/self`, 409, "conflict", record(c, { saidYes: true }));
    await refused(c.org, "POST", `${base(c.planId)}/self`, 409, "conflict", record(c, { route: "walk_in" }));

    // Free one: the booking goes through.
    await env.admin.sql`update public.bookings set state = 'withdrawn' where requested_by = ${c.org.userId} and state = 'handed_off'`;
    expect(await ok(c.org, "GET", `${base(c.planId)}/trust`)).toMatchObject({ canBook: true, openBookings: 1, refusal: null });
    await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    expect(await planStatus(env, c.planId)).toBe("booked");
  });

  it("stops counting a table once the person is no longer its organiser (pt45)", async () => {
    const c = await lockedPlan(env);
    await otherBooking(c.org.userId, "handed_off", hours(30));
    await otherBooking(c.org.userId, "confirmed", hours(50), { confirmed: true });
    // One of those plans is handed to someone else, the other has nobody left.
    const [one, two] = await env.admin.sql<{ planId: string }[]>`
      select plan_id from public.bookings where requested_by = ${c.org.userId} order by requested_slot`;
    await env.admin.sql`update public.plans set organiser_id = ${c.member.userId} where id = ${one!.planId}`;
    expect(await ok(c.org, "GET", `${base(c.planId)}/trust`)).toMatchObject({ canBook: true, openBookings: 1 });
    await env.admin.sql`update public.plans set organiser_id = null, status = 'cancelled' where id = ${two!.planId}`;
    expect(await ok(c.org, "GET", `${base(c.planId)}/trust`)).toMatchObject({ canBook: true, openBookings: 0 });
  });

  it("two plans recorded at the same moment cannot both take the last table (pt45)", async () => {
    const a = await lockedPlan(env);
    const { plan } = await a.org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
    await otherBooking(a.org.userId, "handed_off", hours(30));
    // Slow the insert, so both requests are inside their transaction at once.
    await env.admin.sql`create function public.pt45_slow() returns trigger language plpgsql as
                        'begin perform pg_sleep(0.5); return new; end'`;
    await env.admin.sql`create trigger pt45_slow before insert on public.bookings for each row execute function public.pt45_slow()`;
    try {
      const body = record(a, { saidYes: true });
      const both = await Promise.all([a.planId, plan.id].map((id) => call(a.org, "POST", `${base(id)}/self`, body)));
      expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    } finally {
      await env.admin.sql`drop trigger pt45_slow on public.bookings`;
      await env.admin.sql`drop function public.pt45_slow()`;
    }
  });

  it("two no-shows: walk-in only; three: paused. Only the organiser reads their record", async () => {
    const c = await lockedPlan(env);
    await otherBooking(c.org.userId, "no_show", hours(-48), { confirmed: true });
    await otherBooking(c.org.userId, "no_show", hours(-72), { confirmed: true });
    expect(await ok(c.org, "GET", `${base(c.planId)}/trust`)).toMatchObject({
      canBook: false, canWalkIn: true, refusal: "no_shows_walk_in_only", noShows: 2, openBookings: 0,
    });
    await refused(c.org, "POST", `${base(c.planId)}/self`, 409, "conflict", record(c, { saidYes: true }));
    await refused(c.member, "GET", `${base(c.planId)}/trust`, 403);
    await refused(c.outsider, "GET", `${base(c.planId)}/trust`, 404);
    const walk = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "walk_in" }), 201);
    expect(walk.booking).toMatchObject({ route: "walk_in", state: "confirmed" });

    const e = await lockedPlan(env);
    for (const h of [-24, -48, -96]) await otherBooking(e.org.userId, "no_show", hours(h), { confirmed: true });
    expect(await ok(e.org, "GET", `${base(e.planId)}/trust`)).toMatchObject({ canBook: false, canWalkIn: false, refusal: "no_shows_blocked" });
    await refused(e.org, "POST", `${base(e.planId)}/self`, 409, "conflict", record(e, { route: "walk_in" }));
  });
});

describe("T45 a venue's reply record (B3, B4)", () => {
  /** One agent request to the place, sent `agoMin` minutes ago, answered after `replyMin` (null: never). */
  async function ask(c: { planId: string; placeId: string; org: { userId: string } }, agoMin: number, replyMin: number | null) {
    const sent = new Date(Date.now() - agoMin * 60_000);
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${c.planId}, ${c.placeId}, ${c.org.userId}, 1, 'whatsapp', 'withdrawn', ${hours(-1)}, 4, ${testCode()}) returning id`;
    await env.admin.sql`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, created_at)
                        values (${b!.id}, ${c.planId}, 'sending', 'sent', 'agent', ${sent})`;
    if (replyMin !== null)
      await env.admin.sql`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, created_at)
                          values (${b!.id}, ${c.planId}, 'sent', 'declined', 'venue', ${new Date(sent.getTime() + replyMin * 60_000)})`;
  }

  it("a new venue is bookable; one that answers often and fast stays so; one that rarely answers is not", async () => {
    const c = await lockedPlan(env);
    const fresh = await ok(c.org, "GET", `${base(c.planId)}/trust?placeId=${c.placeId}`);
    expect(fresh.venue).toMatchObject({ placeId: c.placeId, asked: 0, isNew: true, bookable: true });

    await ask(c, 600, 10);
    await ask(c, 500, 20);
    await ask(c, 400, 30);
    await ask(c, 300, null);
    const good = (await ok(c.org, "GET", `${base(c.planId)}/trust?placeId=${c.placeId}`)).venue;
    // The event log stamps its own time, so every answer here lands at once; the timing rule is in the engine tests.
    expect(good).toMatchObject({ asked: 4, replied: 3, replyRate: 0.75, medianReplyMin: 0, bookable: true });
    expect(good.line).toBe("Plansy can ask for a table here. Answers 3 of 4 requests, usually within a minute.");

    for (const ago of [200, 150, 100]) await ask(c, ago, null);
    const poor = (await ok(c.org, "GET", `${base(c.planId)}/trust?placeId=${c.placeId}`)).venue;
    expect(poor).toMatchObject({ asked: 7, replied: 3, bookable: false });
    expect(poor.line).toMatch(/^Call them yourself/);
  });
});

describe("T43 wrong booking, undo", () => {
  it("the organiser takes back a booking recorded by mistake: nothing goes to the venue and the plan is open to book again", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    expect(await planStatus(env, c.planId)).toBe("booked");
    await refused(c.member, "POST", `${base(c.planId)}/${r.booking.id}/undo`, 403);
    const u = await ok(c.org, "POST", `${base(c.planId)}/${r.booking.id}/undo`);
    expect(u.booking).toMatchObject({ id: r.booking.id, state: "withdrawn" });
    expect(u).not.toHaveProperty("messageToSend");
    expect(await planStatus(env, c.planId)).toBe("locked");
    const log = await ok(c.member, "GET", base(c.planId));
    expect(log.log.at(-1)).toMatchObject({ fromState: "confirmed", toState: "withdrawn", what: "undone_wrong_booking" });
    // Undone is not an open table and not a no-show: the right booking goes through.
    expect(await ok(c.org, "GET", `${base(c.planId)}/trust`)).toMatchObject({ canBook: true, openBookings: 0, noShows: 0 });
    await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "walk_in" }), 201);
    // Twice is refused.
    await refused(c.org, "POST", `${base(c.planId)}/${r.booking.id}/undo`, 409, "conflict");
  });

  it("undo is only for the first 30 minutes; after that it is a cancel", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    await env.admin.sql`update public.bookings set created_at = now() - interval '31 minutes' where id = ${r.booking.id}`;
    await refused(c.org, "POST", `${base(c.planId)}/${r.booking.id}/undo`, 409, "conflict");
    const cancel = await ok(c.org, "POST", `${base(c.planId)}/${r.booking.id}/cancel`);
    expect(cancel.booking.state).toBe("cancelled_by_user");
  });
});
