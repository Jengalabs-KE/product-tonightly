/**
 * Contract tests: the plan's side of booking (plan/12 G3, part plg3x). The hold offer and its K7,
 * one hold a night, K8 on the cutoff, the head count after the lock, and the way back to `locked`
 * when a table is lost (T25). Nothing is sent to a venue. Every name, place and number is made up.
 *
 * The clock is fixed by moving the plan's creation time and table time (Nairobi is UTC+3):
 * made 4:00pm for 8:00pm, or made 6:30pm for 8:00pm, tomorrow.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { markTableLost } from "../../src/modules/plans/booking-side";
import { mountG4, ok } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

const day = () => tomorrowEvening().planDate;
/** A UTC time tomorrow, from the hour and minute in Nairobi's clock. */
const local = (h: number, m = 0) => new Date(Date.parse(`${day()}T00:00:00.000Z`) + (h * 60 + m) * 60_000 - 3 * 3600_000).toISOString();

type Made = "4pm" | "630pm";

/**
 * A group-loop Plan for a table at 8:00pm tomorrow, made at 4:00pm or 6:30pm that day, with
 * friends who joined by the link. K1 is 5:30pm (made 4pm) or 6:50pm (made 6:30pm).
 */
async function planAt(made: Made, opts: { friends?: number; crewId?: string; organiser?: Who } = {}) {
  const places = await seedPlaces(env, 3);
  const org = opts.organiser ?? (await signIn(env));
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places, ...(opts.crewId ? { crewId: opts.crewId } : {}) },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 2); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const createdAt = made === "4pm" ? local(16) : local(18, 30);
  await env.admin.sql`update public.plans set created_at = ${createdAt}::timestamptz,
      proposed_window = tstzrange(${local(20)}::timestamptz, ${local(22)}::timestamptz, '[)') where id = ${plan.id}`;
  return { org, friends, plan, places };
}

/** The desk has confirmed these venues' numbers (GD-18). Made-up numbers in the reserved range. */
async function confirmNumbers(placeIds: string[]) {
  for (const id of placeIds) {
    await env.admin.sql`insert into public.venue_messaging_optins
        (place_id, whatsapp_number, opted_in_at, how, evidence_ref, desk_confirmed_at, contact_role, contact_source)
      values (${id}, ${`+254000200${Math.floor(Math.random() * 900 + 100)}`}, now(), 'desk_call', 'test', now(), 'reservations', 'desk_call')
      on conflict (place_id, channel) do nothing`;
  }
}

const holdOf = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan.loop!.hold!;

interface BookingOver {
  state?: string;
  intent?: "request" | "hold";
  partySize?: number;
  confirmBy?: string;
}

/** A booking row written directly: the booking agent and the venue's replies are other parts' work. */
async function insertBooking(planId: string, placeId: string, o: BookingOver = {}) {
  const state = o.state ?? "sent";
  const intent = o.intent ?? "request";
  const confirmed = state === "confirmed";
  const [b] = await env.admin.sql<{ id: string }[]>`
    insert into public.bookings (plan_id, place_id, attempt, route, state, requested_slot, party_size, code, intent, confirm_by,
                                 confirmed_by, confirmed_slot)
    values (${planId}, ${placeId}, 1, 'whatsapp', ${state}, ${local(20)}::timestamptz, ${o.partySize ?? 6},
            ${`TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`}, ${intent},
            ${intent === "hold" ? (o.confirmBy ?? local(17, 50)) : null}::timestamptz,
            ${confirmed ? "user_reported" : null}, ${confirmed ? local(20) : null}::timestamptz)
    returning id`;
  return b!.id;
}

const setStatus = (planId: string, status: string) => env.admin.sql`update public.plans set status = ${status} where id = ${planId}`;

async function counts(planId: string) {
  const [r] = await env.admin.sql<{ messages: number; actions: number; changes: number; events: number }[]>`
    select (select count(*)::int from public.booking_messages) as messages,
           (select count(*)::int from public.agent_actions) as actions,
           (select count(*)::int from public.plan_changes where plan_id = ${planId}) as changes,
           (select count(*)::int from public.booking_events where plan_id = ${planId}) as events`;
  return r!;
}

describe("hold offer", () => {
  it("offers a hold with K7 at 5:50pm for a plan made at 4pm for 8pm, and none for one made at 6:30pm", async () => {
    const early = await planAt("4pm");
    await confirmNumbers(early.places);
    const offer = await holdOf(early.org, early.plan.id);
    expect(offer).toEqual({ offered: true, reason: "offered", confirmBy: local(17, 50) });
    // K1 is 5:30pm and K7 is K1 plus 20 minutes.
    expect((await early.org.client.call("getPlan", { params: { planId: early.plan.id } })).plan.loop!.cutoff).toBe(local(17, 30));

    // Made at 6:30pm: K1 is 6:50pm, K7 is 7:10pm, which is inside 2 hours of the table (K6).
    const late = await planAt("630pm");
    await confirmNumbers(late.places);
    expect(await holdOf(late.org, late.plan.id)).toEqual({ offered: false, reason: "outside_window", confirmBy: null });
  });

  it("offers none until the desk has confirmed the venue's number", async () => {
    const p = await planAt("4pm");
    expect(await holdOf(p.org, p.plan.id)).toEqual({ offered: false, reason: "number_not_confirmed", confirmBy: local(17, 50) });
    await confirmNumbers(p.places);
    expect((await holdOf(p.org, p.plan.id)).offered).toBe(true);
    // A number marked wrong is not confirmed.
    await env.admin.sql`update public.venue_messaging_optins set wrong_number = true where place_id = any(${p.places}::uuid[])`;
    expect((await holdOf(p.org, p.plan.id)).reason).toBe("number_not_confirmed");
  });

  it("offers none to a plan that is already decided", async () => {
    const p = await planAt("4pm");
    await confirmNumbers(p.places);
    await setStatus(p.plan.id, "locked");
    expect((await holdOf(p.org, p.plan.id)).reason).toBe("not_open");
  });

  it("shape D is locked from the start, and its K7 is K4 plus 20 minutes", async () => {
    const [placeId] = await seedPlaces(env, 1);
    await confirmNumbers([placeId!]);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    expect(plan.status).toBe("locked");
    // Made 4pm for 8pm: K4 is as K1 would be (5:30pm), so K7 is 5:50pm.
    await env.admin.sql`update public.plans set created_at = ${local(16)}::timestamptz, rsvp_by = null,
        proposed_window = tstzrange(${local(20)}::timestamptz, ${local(22)}::timestamptz, '[)') where id = ${plan.id}`;
    expect(await holdOf(org, plan.id)).toEqual({ offered: true, reason: "offered", confirmBy: local(17, 50) });
  });
});

describe("one hold a night", () => {
  it("says no when this plan has a live hold, and shows its K7", async () => {
    const p = await planAt("4pm");
    await confirmNumbers(p.places);
    await insertBooking(p.plan.id, p.places[0]!, { state: "held", intent: "hold", confirmBy: local(17, 50) });
    expect(await holdOf(p.org, p.plan.id)).toEqual({ offered: false, reason: "has_hold", confirmBy: local(17, 50) });
  });

  it("says no when another plan of the same crew holds a table that night, and yes once that hold ends", async () => {
    const owner = await signIn(env);
    const { crew } = await owner.client.call("createCrew", { body: { name: "Friday crew" } });
    const a = await planAt("4pm", { crewId: crew.id, organiser: owner });
    const b = await planAt("4pm", { crewId: crew.id, organiser: owner });
    await confirmNumbers([...a.places, ...b.places]);
    expect((await holdOf(owner, b.plan.id)).offered).toBe(true);
    const holdId = await insertBooking(a.plan.id, a.places[0]!, { state: "held", intent: "hold" });
    expect(await holdOf(owner, b.plan.id)).toEqual({ offered: false, reason: "hold_tonight", confirmBy: null });
    // A plan of another crew is not held up by it.
    const other = await planAt("4pm");
    await confirmNumbers(other.places);
    expect((await holdOf(other.org, other.plan.id)).offered).toBe(true);
    // The hold is released: the crew may hold again.
    await env.admin.sql`update public.bookings set state = 'released' where id = ${holdId}`;
    expect((await holdOf(owner, b.plan.id)).offered).toBe(true);
  });

  it("with no crew, says no when another plan of the same organiser holds a table that night", async () => {
    const owner = await signIn(env);
    const a = await planAt("4pm", { organiser: owner });
    const b = await planAt("4pm", { organiser: owner });
    await confirmNumbers([...a.places, ...b.places]);
    await insertBooking(a.plan.id, a.places[0]!, { state: "held", intent: "hold" });
    expect(await holdOf(owner, b.plan.id)).toEqual({ offered: false, reason: "hold_tonight", confirmBy: null });
  });
});

describe("K8", () => {
  it("with a live hold a cutoff later than K7 minus 20 minutes is refused; without one it is not", async () => {
    const p = await planAt("4pm");
    const planId = p.plan.id;
    // No hold: the organiser may move the cutoff to 5:50pm.
    const free = await p.org.client.call("updatePlan", { params: { planId }, body: { deadline: local(17, 50) } });
    expect(free.plan.loop!.cutoff).toBe(local(17, 50));

    // A live hold with K7 at 5:50pm: the cutoff may not pass 5:30pm.
    await insertBooking(planId, p.places[0]!, { state: "held", intent: "hold", confirmBy: local(17, 50) });
    const refused = await expectApiError(p.org.client.call("updatePlan", { params: { planId }, body: { deadline: local(17, 40) } }), 409, "conflict");
    expect(refused.message).toContain("5:30pm");
    const kept = await p.org.client.call("getPlan", { params: { planId } });
    // The refusal changed nothing stored; the view shows the cutoff as K8 caps it for the live hold.
    expect((await storedTimes(planId)).deadline).toBe(local(17, 50));
    expect(kept.plan.loop!.cutoff).toBe(local(17, 30));
    const exact = await p.org.client.call("updatePlan", { params: { planId }, body: { deadline: local(17, 30) } });
    expect(exact.plan.loop!.cutoff).toBe(local(17, 30));
    // Earlier is always fine.
    await p.org.client.call("updatePlan", { params: { planId }, body: { deadline: local(17, 0) } });
  });

  it("a hold that has ended no longer limits the cutoff", async () => {
    const p = await planAt("4pm");
    const holdId = await insertBooking(p.plan.id, p.places[0]!, { state: "held", intent: "hold", confirmBy: local(17, 50) });
    await expectApiError(p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { deadline: local(17, 45) } }), 409);
    await env.admin.sql`update public.bookings set state = 'released' where id = ${holdId}`;
    const ok2 = await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { deadline: local(17, 45) } });
    expect(ok2.plan.loop!.cutoff).toBe(local(17, 45));
  });
});

/** The stored deadline and the open `plan_deadline` / `plan_lock_confirm` timers of a plan. */
async function storedTimes(planId: string) {
  const [p] = await env.admin.sql<{ deadline: Date | null }[]>`select deadline from public.plans where id = ${planId}`;
  const timers = await env.admin.sql<{ kind: string; dueAt: Date }[]>`
    select kind, due_at from public.job_timers where target_id = ${planId} and fired_at is null and kind in ('plan_deadline', 'plan_lock_confirm')`;
  const due = (kind: string) => timers.find((t) => t.kind === kind)?.dueAt.toISOString() ?? null;
  return { deadline: p!.deadline?.toISOString() ?? null, k1Timer: due("plan_deadline"), k2Timer: due("plan_lock_confirm") };
}

describe("K8 holds when the time moves", () => {
  // Made 4pm for 8pm: K1 5:30pm, live hold K7 5:50pm, so the cutoff may not pass 5:30pm.
  // Moving the table to 9pm would give K1 6:00pm (made 4pm: 2 hours after creation).
  const nine = { start: local(21), end: local(23) };

  async function withHold() {
    const p = await planAt("4pm");
    await insertBooking(p.plan.id, p.places[0]!, { state: "held", intent: "hold", confirmBy: local(17, 50) });
    return p;
  }

  it("moving proposedWindow keeps the cutoff, stored deadline and timers at K7 minus 20 minutes", async () => {
    const p = await withHold();
    const r = await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { proposedWindow: nine } });
    expect(r.plan.loop!.cutoff).toBe(local(17, 30));
    expect(await storedTimes(p.plan.id)).toEqual({ deadline: local(17, 30), k1Timer: local(17, 30), k2Timer: new Date(Date.parse(local(17, 30)) + 15 * 60_000).toISOString() });
  });

  it("confirming a window keeps it", async () => {
    const p = await withHold();
    const r = await p.org.client.call("confirmWindow", { params: { planId: p.plan.id }, body: nine });
    expect(r.plan.loop!.cutoff).toBe(local(17, 30));
    const t = await storedTimes(p.plan.id);
    expect(t.deadline).toBe(local(17, 30));
    expect(t.k1Timer).toBe(local(17, 30));
  });

  it("setting slots keeps it", async () => {
    const p = await withHold();
    await env.admin.sql`update public.plans set shape = 'pick_time', mode = 'open', deadline = ${local(18)}::timestamptz,
        proposed_window = tstzrange(${local(21)}::timestamptz, ${local(23)}::timestamptz, '[)') where id = ${p.plan.id}`;
    const r = await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { slots: [local(20), local(21)] } });
    expect(r.plan.loop!.cutoff).toBe(local(17, 30));
    const t = await storedTimes(p.plan.id);
    expect(t.deadline).toBe(local(17, 30));
    expect(t.k1Timer).toBe(local(17, 30));
  });

  it("with no hold, or a released one, the cutoff follows the new time as before", async () => {
    const p = await planAt("4pm");
    const moved = await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { proposedWindow: nine } });
    expect(moved.plan.loop!.cutoff).toBe(local(18));
    expect((await storedTimes(p.plan.id)).deadline).toBe(local(18));

    const q = await withHold();
    await env.admin.sql`update public.bookings set state = 'released' where plan_id = ${q.plan.id}`;
    const r = await q.org.client.call("confirmWindow", { params: { planId: q.plan.id }, body: nine });
    expect(r.plan.loop!.cutoff).toBe(local(18));
    expect((await storedTimes(q.plan.id)).k1Timer).toBe(local(18));
  });
});

describe("K8 holds when the time moves: the lock decision", () => {
  const MIN = 60_000;
  const iso = (ms: number) => new Date(ms).toISOString();

  /**
   * A plan whose clock is "now": made 60 minutes ago, table 150 minutes minus `d` from now, so K1 is
   * `d` minutes ago. A live hold has K7 = K1 + 20 minutes, so K8 caps the cutoff at K1 (`d` ago).
   * Then the table moves an hour later, which on its own would push K1 to 40 minutes from now.
   * The plan's city is in a whole-hour zone where it is about noon, so the day never changes under us.
   */
  async function movedPlan(d: number, o: { hold?: "live" | "released" | "none"; customDeadlineMin?: number } = {}) {
    const now = Date.now();
    const off = ((((12 - new Date(now).getUTCHours()) % 24) + 24 + 12) % 24) - 12;
    const zone = off === 0 ? "Etc/GMT" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;
    const places = await seedPlaces(env, 3);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches.find((x) => x.placeId === places[1])!.id }, body: { value: "in" } });
    const table = now + 150 * MIN - d * MIN;
    const cityId = await ownCity(zone);
    await env.admin.sql`update public.plans set city_id = ${cityId}, created_at = ${iso(now - 60 * MIN)}::timestamptz,
        proposed_window = tstzrange(${iso(table)}::timestamptz, ${iso(table + 120 * MIN)}::timestamptz, '[)') where id = ${plan.id}`;
    // The places move with the plan: left in the old city, every one breaks a limit and nothing passes.
    await env.admin.sql`update public.places set city_id = ${cityId} where id = any(${places}::uuid[])`;
    if (o.customDeadlineMin !== undefined) {
      await env.admin.sql`update public.plans set deadline = ${iso(now + o.customDeadlineMin * MIN)}::timestamptz,
          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    }
    const hold = o.hold ?? "live";
    if (hold !== "none") {
      const id = await insertBooking(plan.id, places[0]!, { state: "held", intent: "hold", confirmBy: iso(now - d * MIN + 20 * MIN) });
      if (hold === "released") await env.admin.sql`update public.bookings set state = 'released' where id = ${id}`;
    }
    // Move the table an hour later.
    const moved = table + 60 * MIN;
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { proposedWindow: { start: iso(moved), end: iso(moved + 120 * MIN) } } });
    return { org, plan, now };
  }

  const runJob = async (planId: string, kind: "plan_deadline" | "plan_lock_confirm") => {
    const [p] = await env.admin.sql<{ v: number }[]>`select state_version as v from public.plans where id = ${planId}`;
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, expected_version)
                        values (${kind}, ${planId}, now() - interval '1 second', ${p!.v})`;
    await env.worker.tick();
  };
  const viewOf = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan;
  const lockPrompts = (planId: string) =>
    env.admin.sql`select 1 from public.notifications where type = 'plan_lock_prompt' and payload ->> 'planId' = ${planId}`;

  it("lock job: with a live hold, after the table moves later, K2 at the capped time locks the plan", async () => {
    const { org, plan, now } = await movedPlan(20);
    const v = await viewOf(org, plan.id);
    expect(v.loop!.cutoff).toBe(iso(now - 20 * MIN));
    expect(v.loop!.lockAt).toBe(iso(now - 5 * MIN));
    await runJob(plan.id, "plan_lock_confirm");
    const after = await viewOf(org, plan.id);
    expect(after.status).toBe("locked");
    expect(after.loop!.lockReason).toBe("default_pick");
  });

  it("deadline job: with a live hold, K1 at the capped time asks the organiser to lock, and does not lock yet", async () => {
    const { org, plan } = await movedPlan(5);
    await runJob(plan.id, "plan_deadline");
    expect((await viewOf(org, plan.id)).status).not.toBe("locked");
    expect((await lockPrompts(plan.id)).length).toBeGreaterThan(0);
  });

  it("custom deadline set before the hold: the lock follows the capped time, and the stored deadline stays as set", async () => {
    const { org, plan, now } = await movedPlan(20, { customDeadlineMin: 30 });
    const [stored] = await env.admin.sql<{ deadline: Date; custom: boolean }[]>`
      select deadline, (settings ->> 'custom_deadline')::boolean as custom from public.plans where id = ${plan.id}`;
    expect(stored!.custom).toBe(true);
    expect(Math.abs(stored!.deadline.getTime() - (now + 30 * MIN))).toBeLessThan(1000);
    expect((await viewOf(org, plan.id)).loop!.cutoff).toBe(iso(now - 20 * MIN));
    await runJob(plan.id, "plan_lock_confirm");
    expect((await viewOf(org, plan.id)).status).toBe("locked");
    const [after] = await env.admin.sql<{ deadline: Date }[]>`select deadline from public.plans where id = ${plan.id}`;
    expect(after!.deadline.getTime()).toBe(stored!.deadline.getTime());
  });

  it("no hold, or a released one: the cutoff and the lock follow the plan's own time", async () => {
    for (const hold of ["none", "released"] as const) {
      const { org, plan, now } = await movedPlan(20, { hold });
      // The table moved an hour later: K1 is 40 minutes from now (table minus 2.5 hours), so nothing is due.
      expect((await viewOf(org, plan.id)).loop!.cutoff).toBe(iso(now + 40 * MIN));
      await runJob(plan.id, "plan_lock_confirm");
      expect((await viewOf(org, plan.id)).status).not.toBe("locked");
      // Nothing is due, so no "cutoff" prompt. (A lone organiser who has voted gets "everyone_voted", which is not this.)
      const prompts = await env.admin.sql<{ prompt: string }[]>`
        select payload ->> 'prompt' as prompt from public.notifications
         where type = 'plan_lock_prompt' and payload ->> 'planId' = ${plan.id}`;
      expect(prompts.filter((p) => p.prompt === "cutoff")).toHaveLength(0);
    }
  });
});

describe("hold offer closes", () => {
  /** A shape D plan, table 6 hours from now, in a whole-hour zone where K7 is at local noon (inside K6). */
  async function shapeD(rsvpByFromNowMin: number) {
    const [placeId] = await seedPlaces(env, 1);
    await confirmNumbers([placeId!]);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    const now = Date.now();
    const rsvpBy = now + rsvpByFromNowMin * 60_000;
    let h = 12 - new Date(rsvpBy + 20 * 60_000).getUTCHours();
    if (h < -12) h += 24;
    if (h > 14) h -= 24;
    const zone = h === 0 ? "Etc/GMT" : h > 0 ? `Etc/GMT-${h}` : `Etc/GMT+${-h}`;
    await env.admin.sql`update public.plans set city_id = ${await ownCity(zone)}, rsvp_by = ${new Date(rsvpBy)},
        proposed_window = tstzrange(${new Date(now + 6 * 3600_000)}::timestamptz, ${new Date(now + 8 * 3600_000)}::timestamptz, '[)') where id = ${plan.id}`;
    return { org, plan, rsvpBy };
  }

  it("shape D still offers before K7, and offers none once K7 has passed", async () => {
    const before = await shapeD(60);
    expect(await holdOf(before.org, before.plan.id)).toEqual({ offered: true, reason: "offered", confirmBy: new Date(before.rsvpBy + 20 * 60_000).toISOString() });

    // K7 was 10 minutes ago: the plan is still locked, but nobody can confirm by then.
    const after = await shapeD(-30);
    expect((await after.org.client.call("getPlan", { params: { planId: after.plan.id } })).plan.status).toBe("locked");
    expect(await holdOf(after.org, after.plan.id)).toEqual({ offered: false, reason: "outside_window", confirmBy: null });
  });
});

/** A locked plan: the organiser, a co-organiser, a member who is in, and a stranger. */
async function lockedPlan() {
  const p = await planAt("4pm", { friends: 2 });
  const [co, member] = p.friends as [Who, Who];
  await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${p.plan.id}`;
  const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.plan.id } });
  await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { lock: { pitchId: pitches[0]!.id, how: "pick" } } });
  const outsider = await signIn(env);
  return { ...p, co, member, outsider };
}

describe("head count", () => {
  it("after the lock a change of 1 is saved with no venue step; 2 or more is saved and flagged; before any table nothing is", async () => {
    const p = await lockedPlan();
    const planId = p.plan.id;
    const set = (who: Who, headCount: number | null) => who.client.call("updatePlan", { params: { planId }, body: { headCount } });
    expect((await p.org.client.call("getPlan", { params: { planId } })).plan.status).toBe("locked");

    // Before any table is asked for, nothing is flagged, whatever the change.
    const before = await set(p.org, 6);
    expect(before.plan.status).toBe("locked");
    expect(before.plan.loop!.headCount).toBe(6);
    expect(before.plan.loop!.venueHeadCount).toBeNull();
    expect((await set(p.org, 12)).plan.loop!.venueHeadCount).toBeNull();
    await set(p.org, 6);

    // A table is asked for with 6. The venue was given 6.
    await insertBooking(planId, p.places[0]!, { state: "sent", partySize: 6 });
    await setStatus(planId, "booking");
    const sentBefore = await counts(planId);

    const one = await set(p.org, 7);
    expect(one.plan.loop!.headCount).toBe(7);
    expect(one.plan.loop!.venueHeadCount).toEqual({ given: 6, count: 7, needsMessage: false });
    const down = await set(p.org, 5);
    expect(down.plan.loop!.venueHeadCount).toEqual({ given: 6, count: 5, needsMessage: false });

    // No step to the venue: no message, no agent action, no booking log row.
    const after = await counts(planId);
    expect(after.messages).toBe(sentBefore.messages);
    expect(after.actions).toBe(sentBefore.actions);
    expect(after.events).toBe(sentBefore.events);
    expect(after.changes).toBe(sentBefore.changes + 2); // the card keeps one line per change

    // A change of 2 or more is saved and flagged for the venue.
    const two = await set(p.org, 8);
    expect(two.plan.loop!.headCount).toBe(8);
    expect(two.plan.loop!.venueHeadCount).toEqual({ given: 6, count: 8, needsMessage: true });
    expect((await set(p.org, 4)).plan.loop!.venueHeadCount).toEqual({ given: 6, count: 4, needsMessage: true });
    const [line] = await env.admin.sql<{ summary: string }[]>`
      select summary from public.plan_changes where plan_id = ${planId} and what = 'head_count' order by created_at desc, id desc limit 1`;
    expect(line!.summary).toContain("The venue has 6");
  });

  it("is measured from the count the venue was given, so two changes of 1 are flagged", async () => {
    const p = await lockedPlan();
    const planId = p.plan.id;
    const set = (headCount: number | null) => p.org.client.call("updatePlan", { params: { planId }, body: { headCount } });
    await insertBooking(planId, p.places[0]!, { state: "confirmed", partySize: 6 });
    await setStatus(planId, "booked");
    expect((await set(7)).plan.loop!.venueHeadCount!.needsMessage).toBe(false);
    expect((await set(8)).plan.loop!.venueHeadCount).toEqual({ given: 6, count: 8, needsMessage: true });
    // Back inside 1 of what the venue has: not flagged.
    expect((await set(7)).plan.loop!.venueHeadCount!.needsMessage).toBe(false);
    // "Everyone who is in" counts the people in.
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_members where plan_id = ${planId} and state = 'in'`;
    const auto = await set(null);
    expect(auto.plan.loop!.headCount).toBeNull();
    expect(auto.plan.loop!.venueHeadCount).toEqual({ given: 6, count: n!.n, needsMessage: Math.abs(n!.n - 6) >= 2 });
  });

  it("is for the organiser or co-organiser only, and an ended plan refuses", async () => {
    const p = await lockedPlan();
    const planId = p.plan.id;
    const set = (who: Who, headCount: number) => who.client.call("updatePlan", { params: { planId }, body: { headCount } });
    expect((await set(p.org, 5)).plan.loop!.headCount).toBe(5);
    expect((await set(p.co, 6)).plan.loop!.headCount).toBe(6); // the co-organiser
    await expectApiError(set(p.member, 7), 403);
    await expectApiError(set(p.outsider, 7), 404);
    expect((await p.org.client.call("getPlan", { params: { planId } })).plan.loop!.headCount).toBe(6);

    // Anything else is still closed after the lock.
    await expectApiError(p.org.client.call("updatePlan", { params: { planId }, body: { title: "New name", headCount: 7 } }), 409, "plan_closed");
    await expectApiError(p.org.client.call("updatePlan", { params: { planId }, body: { title: "New name" } }), 409, "plan_closed");

    for (const status of ["cancelled", "expired", "happened"]) {
      await setStatus(planId, status);
      await expectApiError(set(p.org, 8), 409, "plan_closed");
    }
    expect((await p.org.client.call("getPlan", { params: { planId } })).plan.loop!.headCount).toBe(6);
  });
});

/** A new city with its own clock, so a test can place K7 at a time of day it chooses. */
async function ownCity(zone: string): Promise<string> {
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency)
    values (${`test-${randomUUID().slice(0, 8)}`}, 'Test city', 'KE', ${zone}, 'KES') returning id`;
  return c!.id;
}

/** A booked plan: a confirmed table at the first place, plus walk-in places near it. */
async function bookedPlan() {
  const p = await lockedPlan();
  const lostPlaceId = p.places[0]!;
  const bookingId = await insertBooking(p.plan.id, lostPlaceId, { state: "confirmed", partySize: 4 });
  await setStatus(p.plan.id, "booked");
  // The plan and its places move to a city of their own, so walk-ins left by other tests never
  // crowd the nearest five.
  const cityId = await ownCity("Africa/Nairobi");
  await env.admin.sql`update public.plans set city_id = ${cityId} where id = ${p.plan.id}`;
  await env.admin.sql`update public.places set city_id = ${cityId} where id = ${lostPlaceId}`;
  // Two walk-in places at the lost place's own spot (nearest first), one place that is not walk-in.
  const walkIns: string[] = [];
  for (let i = 0; i < 2; i++) {
    const [w] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
      select ${`Walk-in ${randomUUID().slice(0, 6)}`}, 'food', l.location, l.city_id, 'live', 100000, 'KES', 'walk_in'
        from public.places l where l.id = ${lostPlaceId} returning id`;
    walkIns.push(w!.id);
  }
  return { ...p, lostPlaceId, bookingId, walkIns };
}

async function bookingOf(bookingId: string) {
  const [b] = await env.admin.sql<{ state: string; version: number }[]>`select state, state_version as version from public.bookings where id = ${bookingId}`;
  return b!;
}

async function pushRows(planId: string) {
  return env.admin.sql<{ userId: string; payload: { planId: string; bookingId: string; cause: string } }[]>`
    select user_id, payload from public.notifications where type = 'plan_table_lost' and payload ->> 'planId' = ${planId}`;
}

async function walkInRows(planId: string) {
  return env.admin.sql<{ userId: string; payload: { planId: string; placeIds: string[] } }[]>`
    select user_id, payload from public.notifications where type = 'plan_walkin_offer' and payload ->> 'planId' = ${planId}`;
}

describe("walk-ins reach the hosts", () => {
  it("after a member's \"Problem at the door\" the organiser and co-organiser each get the walk-in places", async () => {
    const p = await bookedPlan();
    const r = await p.member.client.call("tableLostAtDoor", { params: { planId: p.plan.id } });
    const rows = await walkInRows(p.plan.id);
    expect(rows.map((x) => x.userId).sort()).toEqual([p.org.userId, p.co.userId].sort());
    for (const row of rows) {
      expect(row.payload.placeIds).toEqual(r.walkInPlaceIds);
      expect(row.payload.placeIds).toEqual(expect.arrayContaining(p.walkIns));
    }
    // The member who tapped is not one of the hosts, so gets no row of their own.
    expect(rows.some((x) => x.userId === p.member.userId)).toBe(false);
    // The organiser can read them on the plan view, with the booking that was lost.
    const view = (await p.org.client.call("getPlan", { params: { planId: p.plan.id } })).plan;
    expect(view.status).toBe("locked");
    expect(view.loop!.walkIn).toEqual({ placeIds: r.walkInPlaceIds, lostBookingId: p.bookingId });
    expect(view.loop!.walkIn!.placeIds).toEqual(expect.arrayContaining(p.walkIns));
  });

  it("after markTableLost with no person (G7, G8) the hosts see them too", async () => {
    const p = await bookedPlan();
    const lost = await env.deps.db.service(null, (tx) => markTableLost(tx, p.plan.id, { cause: "venue_cancelled", by: null }));
    expect(lost.walkInPlaceIds).toEqual(expect.arrayContaining(p.walkIns));
    const rows = await walkInRows(p.plan.id);
    expect(rows.map((x) => x.userId).sort()).toEqual([p.org.userId, p.co.userId].sort());
    expect(rows[0]!.payload.placeIds).toEqual(lost.walkInPlaceIds);
    const view = (await p.org.client.call("getPlan", { params: { planId: p.plan.id } })).plan;
    expect(view.loop!.walkIn).toEqual({ placeIds: lost.walkInPlaceIds, lostBookingId: p.bookingId });
  });

  it("a loss with no confirmed booking on record still shows the places, with no booking id", async () => {
    const p = await bookedPlan();
    await env.admin.sql`update public.bookings set state = 'released' where id = ${p.bookingId}`;
    const lost = await env.deps.db.service(null, (tx) => markTableLost(tx, p.plan.id, { cause: "venue_cancelled", by: null }));
    expect(lost.bookingId).toBeNull();
    const view = (await p.org.client.call("getPlan", { params: { planId: p.plan.id } })).plan;
    expect(view.loop!.walkIn).toEqual({ placeIds: lost.walkInPlaceIds, lostBookingId: null });
  });

  it("a plan that lost no table carries none, and the list goes when the plan leaves locked or a newer attempt starts", async () => {
    const fresh = await lockedPlan();
    expect((await fresh.org.client.call("getPlan", { params: { planId: fresh.plan.id } })).plan.loop!.walkIn ?? null).toBeNull();

    const p = await bookedPlan();
    await p.member.client.call("tableLostAtDoor", { params: { planId: p.plan.id } });
    const seen = async () => (await p.org.client.call("getPlan", { params: { planId: p.plan.id } })).plan.loop!.walkIn ?? null;
    expect(await seen()).not.toBeNull();
    // A newer booking attempt: the old list is not shown.
    await insertBooking(p.plan.id, p.lostPlaceId, { state: "sent" });
    expect(await seen()).toBeNull();

    const q = await bookedPlan();
    await q.member.client.call("tableLostAtDoor", { params: { planId: q.plan.id } });
    await setStatus(q.plan.id, "booked");
    expect((await q.org.client.call("getPlan", { params: { planId: q.plan.id } })).plan.loop!.walkIn ?? null).toBeNull();
  });
});

describe("table lost", () => {
  it("\"They cancelled on us\" on a booked plan ends locked, the booking is cancelled_by_venue with a log row, the card stops saying Booked", async () => {
    const p = await bookedPlan();
    const planId = p.plan.id;
    const before = await counts(planId);
    expect((await p.org.client.call("getPlan", { params: { planId } })).plan.status).toBe("booked");
    expect((await ok(p.org, "GET", `/plans/${planId}/bookings`)).booking).toMatchObject({ state: "confirmed", label: "Confirmed by you" });

    const r = await p.org.client.call("tableLostByVenue", { params: { planId } });
    expect(r.plan.status).toBe("locked");
    expect(r.plan.loop!.decidedPitchId).not.toBeNull(); // the place is kept; the plan goes back to choosing the next step
    expect((await bookingOf(p.bookingId)).state).toBe("cancelled_by_venue");

    // One log row for the change, with what happened.
    const events = await env.admin.sql<{ toState: string; fromState: string; what: string }[]>`
      select to_state, from_state, detail ->> 'what' as what from public.booking_events where booking_id = ${p.bookingId} order by seq`;
    expect(events.at(-1)).toMatchObject({ fromState: "confirmed", toState: "cancelled_by_venue", what: "they_cancelled_on_us" });
    const after = await counts(planId);
    expect(after.events).toBe(before.events + 1);
    // Nothing went to a venue.
    expect(after.messages).toBe(before.messages);
    expect(after.actions).toBe(before.actions);

    // The card no longer says Booked.
    const next = await ok(p.org, "GET", `/plans/${planId}/bookings`);
    expect(next.booking).toMatchObject({ state: "cancelled_by_venue", label: "Cancelled" });

    // The organiser and co-organiser get the push row; the others do not.
    const pushed = await pushRows(planId);
    expect(pushed.map((x) => x.userId).sort()).toEqual([p.org.userId, p.co.userId].sort());
    expect(pushed[0]!.payload).toMatchObject({ planId, bookingId: p.bookingId, cause: "venue_cancelled" });

    // Walk-in places are offered, nearest the lost place, and never the lost place itself.
    expect(r.walkInPlaceIds).toEqual(expect.arrayContaining(p.walkIns));
    expect(r.walkInPlaceIds).not.toContain(p.lostPlaceId);
    const methods = await env.admin.sql<{ bookingMethod: string }[]>`select booking_method from public.places where id = any(${r.walkInPlaceIds}::uuid[])`;
    expect(methods).toHaveLength(r.walkInPlaceIds.length);
    expect(methods.every((m) => m.bookingMethod === "walk_in")).toBe(true);
  });

  it("\"Problem at the door\" does the same, for anyone who is in", async () => {
    const p = await bookedPlan();
    const planId = p.plan.id;
    const r = await p.member.client.call("tableLostAtDoor", { params: { planId } });
    expect(r.plan.status).toBe("locked");
    expect((await bookingOf(p.bookingId)).state).toBe("cancelled_by_venue");
    const [event] = await env.admin.sql<{ what: string }[]>`
      select detail ->> 'what' as what from public.booking_events where booking_id = ${p.bookingId} order by seq desc limit 1`;
    expect(event!.what).toBe("problem_at_door");
    expect((await ok(p.org, "GET", `/plans/${planId}/bookings`)).booking.label).toBe("Cancelled");
    const pushed = await pushRows(planId);
    expect(pushed.map((x) => x.userId).sort()).toEqual([p.org.userId, p.co.userId].sort());
    expect(pushed[0]!.payload.cause).toBe("door_problem");
    expect(r.walkInPlaceIds).toEqual(expect.arrayContaining(p.walkIns));
  });

  it("the first route is for the organiser or co-organiser; the second is for people who are in", async () => {
    const p = await bookedPlan();
    const planId = p.plan.id;
    // "They cancelled on us": a plain member and a stranger are refused, and nothing changes.
    await expectApiError(p.member.client.call("tableLostByVenue", { params: { planId } }), 403);
    await expectApiError(p.outsider.client.call("tableLostByVenue", { params: { planId } }), 404);
    // "Problem at the door": a stranger, and a member who said out, are refused.
    await expectApiError(p.outsider.client.call("tableLostAtDoor", { params: { planId } }), 404);
    await p.member.client.call("setMyState", { params: { planId }, body: { state: "out" } });
    await expectApiError(p.member.client.call("tableLostAtDoor", { params: { planId } }), 403);
    expect((await bookingOf(p.bookingId)).state).toBe("confirmed");
    expect((await p.org.client.call("getPlan", { params: { planId } })).plan.status).toBe("booked");
    expect(await pushRows(planId)).toHaveLength(0);

    // The co-organiser may use the first route.
    const r = await p.co.client.call("tableLostByVenue", { params: { planId } });
    expect(r.plan.status).toBe("locked");
  });

  it("both routes refuse a plan that is not booked, and a second tap changes nothing", async () => {
    const p = await bookedPlan();
    const planId = p.plan.id;
    await p.org.client.call("tableLostByVenue", { params: { planId } });
    const state = await bookingOf(p.bookingId);
    const before = await counts(planId);
    const pushedBefore = (await pushRows(planId)).length;
    expect(pushedBefore).toBe(2);

    await expectApiError(p.org.client.call("tableLostByVenue", { params: { planId } }), 409, "conflict");
    await expectApiError(p.member.client.call("tableLostAtDoor", { params: { planId } }), 409, "conflict");
    expect(await bookingOf(p.bookingId)).toEqual(state);
    expect(await counts(planId)).toEqual(before);
    expect(await pushRows(planId)).toHaveLength(pushedBefore);

    // Plans in other states refuse too: locked, booking and open.
    const q = await lockedPlan();
    await expectApiError(q.org.client.call("tableLostByVenue", { params: { planId: q.plan.id } }), 409, "conflict");
    await setStatus(q.plan.id, "booking");
    await expectApiError(q.member.client.call("tableLostAtDoor", { params: { planId: q.plan.id } }), 409, "conflict");
    const open = await planAt("4pm");
    await expectApiError(open.org.client.call("tableLostByVenue", { params: { planId: open.plan.id } }), 409, "conflict");
  });
});
