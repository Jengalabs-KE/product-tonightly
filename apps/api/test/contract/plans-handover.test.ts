/**
 * Contract tests: the organiser leaves ("Can't make it") and the role passes on (plan/12 1.4, G3 part
 * plg3m4b): to the co-organiser first, else to the member who joined first; the table stays.
 * Every name and place here is made up. These need the test database (`pnpm test:db`).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lockedPlan, ok, record } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

const named = async (first: string) => {
  const w = await signIn(env);
  await w.client.call("updateMe", { body: { firstName: first } });
  return w;
};

/** A group-loop Plan. The organiser is Zuri; the friends join by the link one after another, in order. */
async function planWith(friendCount: number) {
  const places = await seedPlaces(env, 3);
  const org = await named("Zuri");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
  const friends: Who[] = [];
  for (let i = 0; i < friendCount; i++) {
    const f = await named(`Friend${i + 1}`);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  return { org, friends, plan, places };
}

const leave = (w: Pick<Who, "client" | "userId">, planId: string) => w.client.call("removeMember", { params: { planId, userId: w.userId } });

/** Names Friend as co-organiser the way the database keeps it: plans.co_organiser_id moves the member's role. */
async function makeCoOrganiser(planId: string, userId: string) {
  await env.admin.sql`update public.plans set co_organiser_id = ${userId} where id = ${planId}`;
}

async function planRow(planId: string) {
  const [r] = await env.admin.sql<{ organiserId: string | null; coOrganiserId: string | null; status: string; stateVersion: number }[]>`
    select organiser_id, co_organiser_id, status, state_version from public.plans where id = ${planId}`;
  return r!;
}

async function roles(planId: string): Promise<Record<string, string>> {
  const rows = await env.admin.sql<{ userId: string; role: string }[]>`select user_id, role from public.plan_members where plan_id = ${planId}`;
  return Object.fromEntries(rows.map((r) => [r.userId, r.role]));
}

/** A booking the venue holds a table under, on this Plan. */
async function insertBooking(planId: string, organiserId: string, state: string) {
  const placeId = (await seedPlaces(env, 1))[0]!;
  const slot = new Date(Date.now() + 26 * 3600_000);
  const code = `TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
  const [b] = await env.admin.sql<{ id: string }[]>`
    insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, code, confirmed_by)
    values (${planId}, ${placeId}, ${organiserId}, 1, 'whatsapp', ${state}, ${slot}, 4, 'Zuri', ${code}, ${state === "confirmed" ? "venue" : null})
    returning id`;
  return b!.id;
}

const changeLines = (planId: string) => env.admin.sql<{ what: string; summary: string; byKind: string }[]>`
  select what, summary, by_kind from public.plan_changes where plan_id = ${planId} and what = 'booking' order by created_at`;

describe("the organiser leaves: the co-organiser first", () => {
  it("a co-organiser who joined after another member becomes the organiser, with role organiser, and the plan has no co-organiser after", async () => {
    const { org, friends, plan } = await planWith(3);
    const [first, second] = friends;
    await makeCoOrganiser(plan.id, friends[2]!.userId); // joined last, but is the co-organiser
    expect((await roles(plan.id))[friends[2]!.userId]).toBe("co_organiser");

    await leave(org, plan.id);
    const row = await planRow(plan.id);
    expect(row.organiserId).toBe(friends[2]!.userId);
    expect(row.coOrganiserId).toBeNull();
    expect(row.status).not.toBe("cancelled");
    const r = await roles(plan.id);
    expect(r).toEqual({
      [friends[2]!.userId]: "organiser",
      [first!.userId]: "member",
      [second!.userId]: "member",
    });
    expect(Object.values(r).filter((x) => x === "co_organiser")).toHaveLength(0);
    // The plan view agrees: the new organiser sees themselves as the organiser, and the leaver is gone.
    const view = (await friends[2]!.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(view).toMatchObject({ organiserId: friends[2]!.userId, myRole: "organiser" });
    expect(view.members.map((m) => m.userId)).not.toContain(org.userId);
  });

  it("the co-organiser takes over even when they are marked out", async () => {
    const { org, friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[1]!.userId);
    await friends[1]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(friends[1]!.userId);
  });

  it("the plan's own timers still count after the hand-over, so the deadline can still lock it", async () => {
    const { org, friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[1]!.userId);
    const before = await env.admin.sql<{ kind: string }[]>`select kind from public.job_timers where target_id = ${plan.id} and fired_at is null order by kind`;
    expect(before.length).toBeGreaterThan(0);
    await leave(org, plan.id);
    const after = await env.admin.sql<{ kind: string; expectedVersion: number | null }[]>`
      select kind, expected_version from public.job_timers where target_id = ${plan.id} and fired_at is null order by kind`;
    expect(after.map((t) => t.kind)).toEqual(before.map((t) => t.kind));
    const { stateVersion } = await planRow(plan.id);
    for (const t of after) if (t.expectedVersion !== null) expect(t.expectedVersion).toBe(stateVersion);
  });
});

describe("pxagent: a suspended or blocked member is never made organiser", () => {
  it("skips a suspended co-organiser and a suspended first member", async () => {
    const { org, friends, plan } = await planWith(3);
    await makeCoOrganiser(plan.id, friends[1]!.userId);
    await env.admin.sql`update public.users set status = 'suspended' where id in (${friends[0]!.userId}, ${friends[1]!.userId})`;
    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(friends[2]!.userId);
  });

  it("skips someone the leaving organiser, or a member who stays, has blocked", async () => {
    const { org, friends, plan } = await planWith(3);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id)
      values (${org.userId}, ${friends[0]!.userId}), (${friends[2]!.userId}, ${friends[1]!.userId})`;
    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(friends[2]!.userId);
  });

  it("nobody else can run it: the plan is called off and those left are told", async () => {
    const { org, friends, plan } = await planWith(2);
    await env.admin.sql`update public.users set status = 'suspended' where id = ${friends[0]!.userId}`;
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${org.userId}, ${friends[1]!.userId})`;
    await leave(org, plan.id);
    expect(await planRow(plan.id)).toMatchObject({ organiserId: null, status: "cancelled" });
    const told = await env.admin.sql`select 1 from public.notifications where user_id = ${friends[1]!.userId} and type = 'plan_cancelled'`;
    expect(told).toHaveLength(1);
  });
});

describe("the organiser leaves: no co-organiser, the first member who joined", () => {
  it("takes over; people who are out come last; unapproved joiners never", async () => {
    const { org, friends, plan } = await planWith(4);
    const [a, b, c, d] = friends;
    // a joined first but never got in (the organiser did not approve), b joined second but is out,
    // c and d are in: c joined first of those.
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${plan.id} and user_id = ${a!.userId}`;
    await b!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await c!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    await d!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });

    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(c!.userId);
    const r = await roles(plan.id);
    expect(r[c!.userId]).toBe("organiser");
    expect(r[a!.userId]).toBe("member");
    expect(r[b!.userId]).toBe("member");
    expect(r[d!.userId]).toBe("member");
  });

  it("someone who is out still takes over when everyone else is unapproved or gone", async () => {
    const { org, friends, plan } = await planWith(2);
    const [a, b] = friends;
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${plan.id} and user_id = ${a!.userId}`;
    await b!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(b!.userId);
  });

  it("with only unapproved joiners left, nobody is picked and the plan is cancelled", async () => {
    const { org, friends, plan } = await planWith(1);
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${plan.id} and user_id = ${friends[0]!.userId}`;
    await leave(org, plan.id);
    const row = await planRow(plan.id);
    expect(row).toMatchObject({ organiserId: null, status: "cancelled" });
    expect((await roles(plan.id))[friends[0]!.userId]).toBe("member");
  });
});

describe("the organiser leaves: nobody left", () => {
  it("the plan is cancelled, has no organiser and its timers stop", async () => {
    const { org, plan } = await planWith(0);
    const before = await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    expect(before.length).toBeGreaterThan(0);
    const v0 = (await planRow(plan.id)).stateVersion;
    await leave(org, plan.id);
    const row = await planRow(plan.id);
    expect(row).toMatchObject({ organiserId: null, status: "cancelled" });
    expect(row.stateVersion).toBeGreaterThan(v0);
    const open = await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    expect(open).toHaveLength(0);
    const fired = await env.admin.sql<{ result: string | null }[]>`select result from public.job_timers where target_id = ${plan.id}`;
    expect(fired.some((t) => t.result === "cancelled")).toBe(true);
  });
});

describe("the organiser leaves with a booking: the table stays", () => {
  it("the plan stays booked, the booking is untouched, the name change is flagged, and nothing is sent to the venue", async () => {
    const { org, friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[1]!.userId);
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    const bookingId = await insertBooking(plan.id, org.userId, "confirmed");
    const snap = async () => {
      const [b] = await env.admin.sql<{ state: string; tableName: string | null; stateVersion: number; messages: number; events: number }[]>`
        select b.state, b.table_name, b.state_version,
               (select count(*)::int from public.booking_messages m where m.booking_id = b.id) as messages,
               (select count(*)::int from public.booking_events e where e.booking_id = b.id) as events
          from public.bookings b where b.id = ${bookingId}`;
      return b!;
    };
    // Jobs that would reach a venue: any kind that names whatsapp, booking or venue, for this booking or plan.
    const venueJobs = async () => (await env.admin.sql<{ kind: string }[]>`
      select kind from public.jobs where (payload::text like ${`%${bookingId}%`} or payload::text like ${`%${plan.id}%`})
         and kind ~ 'whatsapp|booking|venue|hold' order by kind`).map((j) => j.kind);
    const before = await snap();
    const jobsBefore = await venueJobs();
    expect(await changeLines(plan.id)).toHaveLength(0);

    await leave(org, plan.id);

    const row = await planRow(plan.id);
    expect(row.status).toBe("booked");
    expect(row.organiserId).toBe(friends[1]!.userId);
    expect(row.coOrganiserId).toBeNull();
    // The table stays as it was: same state, same name, no message to the venue, no booking event.
    expect(await snap()).toEqual(before);
    // The change to the name is recorded as a line for the venue (system, not a person). Nothing sends it yet.
    const lines = await changeLines(plan.id);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ what: "booking", byKind: "system" });
    expect(await venueJobs()).toEqual(jobsBefore);
  });

  it("a booking that no longer stands (declined, or only a draft) is not flagged", async () => {
    for (const state of ["declined", "draft", "cancelled_by_venue"]) {
      const { org, friends, plan } = await planWith(1);
      await insertBooking(plan.id, org.userId, state);
      await leave(org, plan.id);
      expect((await planRow(plan.id)).organiserId).toBe(friends[0]!.userId);
      expect(await changeLines(plan.id)).toHaveLength(0);
    }
  });

  it("a plan with no booking has no flag", async () => {
    const { org, friends, plan } = await planWith(1);
    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(friends[0]!.userId);
    expect(await changeLines(plan.id)).toHaveLength(0);
  });
});

describe("someone who is not the organiser leaves", () => {
  it("a member leaving changes no organiser", async () => {
    const { org, friends, plan } = await planWith(2);
    await leave(friends[0]!, plan.id);
    const row = await planRow(plan.id);
    expect(row.organiserId).toBe(org.userId);
    expect(await roles(plan.id)).toEqual({ [org.userId]: "organiser", [friends[1]!.userId]: "member" });
    expect(await changeLines(plan.id)).toHaveLength(0);
  });

  it("the organiser removing a member changes no organiser", async () => {
    const { org, friends, plan } = await planWith(2);
    await org.client.call("removeMember", { params: { planId: plan.id, userId: friends[0]!.userId } });
    expect((await planRow(plan.id)).organiserId).toBe(org.userId);
  });

  it("the co-organiser leaving clears the co-organiser and changes no organiser", async () => {
    const { org, friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[0]!.userId);
    await leave(friends[0]!, plan.id);
    const row = await planRow(plan.id);
    expect(row).toMatchObject({ organiserId: org.userId, coOrganiserId: null });
    expect(Object.values(await roles(plan.id))).not.toContain("co_organiser");
  });
});

const openTimers = (planId: string) => env.admin.sql<{ kind: string; expectedVersion: number | null }[]>`
  select kind, expected_version from public.job_timers
   where target_id = ${planId} and fired_at is null and kind in ('plan_deadline', 'plan_lock_confirm') order by kind`;

describe("the co-organiser leaves with open timers", () => {
  it("the open deadline timers follow the plan's new version, and the plan still locks at its deadline", async () => {
    const { org, friends, plan, places } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[0]!.userId);
    const before = await planRow(plan.id);
    expect((await openTimers(plan.id)).map((t) => t.kind)).toEqual(["plan_deadline", "plan_lock_confirm"]);

    await leave(friends[0]!, plan.id);
    const after = await planRow(plan.id);
    expect(after.stateVersion).toBeGreaterThan(before.stateVersion);
    const timers = await openTimers(plan.id);
    expect(timers.map((t) => t.kind)).toEqual(["plan_deadline", "plan_lock_confirm"]);
    for (const t of timers) expect(t.expectedVersion).toBe(after.stateVersion);

    // One vote in, the deadline passes, then the confirm timer: the plan locks (a stale timer would not).
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const pitch = pitches.find((p) => p.placeId === places[1]!)!.id;
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "in" } });
    await env.admin.sql`update public.plans set deadline = now() - interval '1 minute',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    await env.worker.tick();
    await env.admin.sql`update public.plans set deadline = now() - interval '16 minutes' where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${plan.id} and kind = 'plan_lock_confirm' and fired_at is null`;
    await env.worker.tick();
    expect((await planRow(plan.id)).status).toBe("locked");
  });

  it("a timer that was already stale before the leave stays stale", async () => {
    const { friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[0]!.userId);
    const { stateVersion } = await planRow(plan.id);
    await env.admin.sql`update public.job_timers set expected_version = ${stateVersion - 1}
                         where target_id = ${plan.id} and fired_at is null and kind = 'plan_lock_confirm'`;
    await leave(friends[0]!, plan.id);
    const after = await planRow(plan.id);
    const timers = await openTimers(plan.id);
    expect(timers.find((t) => t.kind === "plan_lock_confirm")!.expectedVersion).toBe(stateVersion - 1);
    expect(timers.find((t) => t.kind === "plan_deadline")!.expectedVersion).toBe(after.stateVersion);
  });
});

describe("standing approvals stop when the role changes hands", () => {
  /** One held table on the plan (a plan has one live booking). Made-up details. */
  async function heldTable(planId: string, who: string) {
    const placeId = (await seedPlaces(env, 1))[0]!;
    const slot = new Date(Date.now() + 26 * 3600_000);
    slot.setSeconds(0, 0);
    const code = `TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, code, intent, confirm_by)
      values (${planId}, ${placeId}, ${who}, 1, 'whatsapp', 'held', ${slot}, 4, 'Zuri', ${code}, 'hold', ${new Date(slot.getTime() - 4 * 3600_000)})
      returning id`;
    return { id: b!.id, placeId, slot };
  }
  /** A standing approval on that table by `who`. */
  async function standing(table: Awaited<ReturnType<typeof heldTable>>, who: string, action: "hold_release" | "booking_cancel_on_swap") {
    const details = { place_id: table.placeId, slot: table.slot.toISOString() };
    const [a] = await env.admin.sql<{ id: string }[]>`
      insert into public.user_approvals (user_id, action, target_table, target_id, details, expires_at)
      values (${who}, ${action}, 'bookings', ${table.id}, ${env.admin.sql.json(details as never)}, ${new Date(Date.now() + 20 * 60_000)})
      returning id`;
    return a!.id;
  }
  const stopped = async (id: string) =>
    (await env.admin.sql<{ stoppedAt: Date | null }[]>`select stopped_at from public.user_approvals where id = ${id}`)[0]!.stoppedAt !== null;

  it("the leaving organiser's and the promoted co-organiser's standing approvals stop", async () => {
    const { org, friends, plan } = await planWith(2);
    await makeCoOrganiser(plan.id, friends[1]!.userId);
    const table = await heldTable(plan.id, org.userId);
    const orgApproval = await standing(table, org.userId, "hold_release");
    const coApproval = await standing(table, friends[1]!.userId, "booking_cancel_on_swap");
    expect(await stopped(orgApproval)).toBe(false);
    expect(await stopped(coApproval)).toBe(false);

    await leave(org, plan.id);
    expect((await planRow(plan.id)).organiserId).toBe(friends[1]!.userId);
    expect(await stopped(orgApproval)).toBe(true);
    expect(await stopped(coApproval)).toBe(true);
  });
});

describe("the leaving organiser's booking limits end with them", () => {
  it("their standing approval stops and is logged; the new organiser's booking does not go through on it", async () => {
    const c = await lockedPlan(env);
    const url = `/plans/${c.planId}/standing-approval`;
    const hours = (h: number) => new Date(Date.parse(c.slot) + h * 3600_000).toISOString();
    const set = await ok(c.org, "PUT", url, { maxPartySize: 6, maxSpendPerHeadMinor: 250_000, currency: "KES", earliest: hours(-1), latest: hours(2) });

    await leave(c.org, c.planId);
    expect((await planRow(c.planId)).organiserId).toBe(c.member.userId);
    expect((await ok(c.member, "GET", url)).standingApproval).toBeNull();
    expect(await env.admin.sql`select 1 from public.audit_log where action = 'standing_approval.stopped' and target_id = ${set.standingApproval.id}`).toHaveLength(1);
    const r = await ok(c.member, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true }), 201);
    expect(r.booking.insideStandingApproval).toBe(false);
  });
});

describe("the leaving organiser's desk requests end with them", () => {
  it("an open request is dropped, and the new organiser can ask for their own", async () => {
    const c = await lockedPlan(env);
    const url = `/plans/${c.planId}/desk-requests`;
    const ask = { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 2 };
    const old = await ok(c.org, "POST", url, ask, 201);

    await leave(c.org, c.planId);
    const [row] = await env.admin.sql<{ status: string }[]>`select status from public.booking_desk_requests where id = ${old.deskRequest.id}`;
    expect(row!.status).toBe("dropped");
    expect((await ok(c.member, "POST", url, ask, 201)).deskRequest.status).toBe("open");
  });
});

describe('"Leave the first plan?" by an organiser', () => {
  it("hands over to the co-organiser, by the same rule as Can't make it", async () => {
    const { org, friends, plan } = await planWith(3);
    const maker = friends[0]!;
    await makeCoOrganiser(plan.id, friends[2]!.userId);
    const { plan: fork } = await maker.client.call("forkPlan", { params: { planId: plan.id } });
    const joined = await org.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect(joined.joinApproved).toBe(true);
    const row = await planRow(plan.id);
    expect(row).toMatchObject({ organiserId: friends[2]!.userId, coOrganiserId: null });
    expect((await roles(plan.id))[friends[2]!.userId]).toBe("organiser");
    expect(await env.admin.sql`select 1 from public.plan_members where plan_id = ${plan.id} and user_id = ${org.userId}`).toHaveLength(0);
  });

  it("without a co-organiser, hands over to the member who joined first", async () => {
    const { org, friends, plan } = await planWith(2);
    const { plan: fork } = await friends[1]!.client.call("forkPlan", { params: { planId: plan.id } });
    await org.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect((await planRow(plan.id)).organiserId).toBe(friends[0]!.userId);
  });
});
