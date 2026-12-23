/**
 * ps34 (plan/19 3b.3): the group flow's messages, on the real API and a controlled clock.
 *   T34  reminders go once, only to those who owe an answer; "Nudge N people".
 *   T35  Going / Maybe / Can't; "Still coming?" (no push of its own: it rides on the plan reminder,
 *        DECISIONS #49); a "No" changes the head count and offers the organiser and co-organiser a resize.
 *   T37  the pinned note and change alerts reach Going and Maybe only.
 * Needs the database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, tomorrowEvening, type TestEnv } from "../helpers";
import { ApiWalk, crew, ids, scenarioEnv, told } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

async function pending(planId: string, kind: string): Promise<number[]> {
  const rows = await env.admin.sql<{ due: Date }[]>`
    select due_at as due from public.job_timers where target_id = ${planId} and kind = ${kind} and fired_at is null order by due_at`;
  return rows.map((r) => r.due.getTime());
}

async function notes(planId: string, type: string): Promise<{ userId: string; payload: Record<string, unknown> }[]> {
  return env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
    select user_id, payload from public.notifications where type = ${type} and payload ->> 'planId' = ${planId} order by created_at`;
}

describe("T34: reminders go once, only to those who owe an answer", () => {
  it("half-time and 1 hour before the cutoff; the organiser and people who answered are left out; never twice", async () => {
    const c = await crew(env);
    const [A] = c.places;
    await c.say(c.brian, A!);
    const w = await ApiWalk.share(env, c);
    const due = await pending(c.planId, "plan_nudge");
    expect(due).toHaveLength(2);

    // The half-time reminder: Sam, Akinyi and Musa have not picked.
    await w.advanceTo(due[0]! + 1000);
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_nudge")).toEqual(ids([c.sam, c.akinyi, c.musa]));
    expect((await notes(c.planId, "plan_nudge")).every((n) => n.payload.slot === "half_time")).toBe(true);

    // Run again: nobody hears it twice.
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at) values ('plan_nudge', ${c.planId}, now() - interval '1 second')`;
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_nudge")).toEqual(ids([c.sam, c.akinyi, c.musa]));

    // Sam picks; the hour-before reminder reaches only Akinyi and Musa.
    await c.say(c.sam, A!);
    const [next] = await pending(c.planId, "plan_nudge");
    expect(next).toBeDefined();
    await w.advanceTo((await w.now()) + (next! - Date.now()) + 1000);
    await env.worker.tick();
    const all = await notes(c.planId, "plan_nudge");
    const hour = all.filter((n) => n.payload.slot === "hour_before").map((n) => n.userId).sort();
    expect(hour).toEqual(ids([c.akinyi, c.musa]));
    expect(all.filter((n) => n.userId === c.org.userId || n.userId === c.brian.userId)).toEqual([]);
  });

  it("\"Nudge N people\": the organiser reaches the silent ones, each at most once an hour; a member cannot", async () => {
    const c = await crew(env);
    await c.say(c.brian, c.places[0]!);
    const view = await c.org.client.call("getPlan", { params: { planId: c.planId } });
    expect(view.plan.loop!.nudgeable).toBe(3);
    expect((await c.sam.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.nudgeable).toBeNull();
    expect(await c.org.client.call("nudgeFriends", { params: { planId: c.planId } })).toEqual({ nudged: 3 });
    expect(await told(env, c.planId, "plan_nudge")).toEqual(ids([c.sam, c.akinyi, c.musa]));
    expect(await c.org.client.call("nudgeFriends", { params: { planId: c.planId } })).toEqual({ nudged: 0 });
    await expectApiError(c.sam.client.call("nudgeFriends", { params: { planId: c.planId } }), 403, "forbidden");
  });

  it("a Simply decide plan with no place yet: no friend is asked to pitch one, by the timer or by hand", async () => {
    const c = await crew(env, { places: [] });
    const w = await ApiWalk.share(env, c);
    const [due] = await pending(c.planId, "plan_nudge");
    await w.advanceTo(due! + 1000);
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_nudge")).toEqual([]);
    expect((await c.org.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.nudgeable).toBe(0);
    expect(await c.org.client.call("nudgeFriends", { params: { planId: c.planId } })).toEqual({ nudged: 0 });
    expect(await told(env, c.planId, "plan_nudge")).toEqual([]);
  });

  it("places added after the skipped half-time reminder: one reminder each at the next, not two", async () => {
    const c = await crew(env, { places: [] });
    const w = await ApiWalk.share(env, c);
    const [due] = await pending(c.planId, "plan_nudge");
    await w.advanceTo(due! + 1000);
    await env.worker.tick();
    const [placeId] = await seedPlaces(env, 1);
    await c.org.client.call("createPitch", { params: { planId: c.planId }, body: { placeId: placeId!, source: "search" } });
    const [next] = await pending(c.planId, "plan_nudge");
    await w.advanceTo((await w.now()) + (next! - Date.now()) + 1000);
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_nudge")).toEqual(ids(c.friends));
  });

  it("with no place yet, friends who may add one are still asked", async () => {
    const c = await crew(env, { places: [], mode: "open" });
    expect(await c.org.client.call("nudgeFriends", { params: { planId: c.planId } })).toEqual({ nudged: 4 });
    expect((await notes(c.planId, "plan_nudge")).map((n) => n.payload.missing)).toEqual(Array(4).fill(["pitch"]));
  });

  it("an older-flow plan with no place yet: friends are still asked", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect(await org.client.call("nudgeFriends", { params: { planId: plan.id } })).toEqual({ nudged: 1 });
  });

  it("an older-flow plan: the hand nudge leaves out people who have voted", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    expect(plan.loop).toBeNull();
    const voter = await signIn(env);
    const silent = await signIn(env);
    for (const f of [voter, silent]) {
      await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      await f.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    }
    const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    await voter.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });

    expect(await org.client.call("nudgeFriends", { params: { planId: plan.id } })).toEqual({ nudged: 1 });
    expect(await told(env, plan.id, "plan_nudge")).toEqual(ids([silent]));
  });

  it("the lock stops the reminders", async () => {
    const c = await crew(env);
    await c.say(c.brian, c.places[0]!);
    expect(await pending(c.planId, "plan_nudge")).toHaveLength(2);
    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(await pending(c.planId, "plan_nudge")).toEqual([]);
  });
});

describe("T35 and T37: Still coming?, the head count, the note and change alerts", () => {
  it("Going people are asked once; a No changes the head count and offers a resize; the note and the booking reach Going and Maybe only", async () => {
    const c = await crew(env);
    const [A] = c.places;
    for (const who of c.all) await c.say(who, A!);
    const w = await ApiWalk.share(env, c);
    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    w.cancel("K1", "K2");
    await w.step("T3");
    // Akinyi says Maybe, Musa can't make it.
    await c.akinyi.client.call("setMyState", { params: { planId: c.planId }, body: { state: "maybe" } });
    await c.musa.client.call("setMyState", { params: { planId: c.planId }, body: { state: "out" } });

    // The booking is confirmed: friends are not told (only a confirmed table that is lost is news).
    await w.book();
    await w.saidYes();
    expect((await notes(c.planId, "plan_changed")).filter((n) => n.payload.change === "booking")).toEqual([]);

    // The organiser pins a note: Going and Maybe only. A member cannot pin one.
    const pinned = await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Meet at the gate at 7:45." } });
    expect(pinned).toEqual({ note: "Meet at the gate at 7:45.", alerted: 3 });
    const noteTo = (await notes(c.planId, "plan_changed")).filter((n) => n.payload.change === "note").map((n) => n.userId).sort();
    expect(noteTo).toEqual(ids([c.brian, c.sam, c.akinyi]));
    expect((await c.sam.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.pinnedNote!.text).toBe("Meet at the gate at 7:45.");
    await expectApiError(c.sam.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Hi" } }), 403, "forbidden");
    // A later note, also after the first was cleared, is in the app only: no second push.
    await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: null } });
    expect((await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Now 8:00." } })).alerted).toBe(3);
    expect((await notes(c.planId, "plan_changed")).filter((n) => n.payload.change === "note")).toHaveLength(3);
    expect(await told(env, c.planId, "plan_note_updated")).toEqual(ids([c.brian, c.sam, c.akinyi]));

    // "Still coming?" opens about 2.5 hours before the table, for the members Going. It sends nothing
    // (DECISIONS #49): the question rides on the plan reminder. Before that it is not open.
    const stillFor = async (who: typeof c.org) => (await who.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.stillComing;
    expect(await stillFor(c.sam)).toEqual({ open: false, answer: null });
    const [still] = await pending(c.planId, "reminder");
    expect(still).toBeDefined();
    expect(Math.abs(still! - ((await w.storedTableTime()).getTime() - 150 * 60_000))).toBeLessThan(1000);
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${c.planId} and kind = 'reminder' and fired_at is null`;
    await env.worker.tick();
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at) values ('reminder', ${c.planId}, now() - interval '1 second')`;
    await env.worker.tick();
    expect(await notes(c.planId, "plan_still_coming")).toEqual([]);
    const opened = await env.admin.sql<{ userId: string }[]>`
      select user_id from public.plan_reminders_sent where plan_id = ${c.planId} and slot = 'still_coming' order by user_id`;
    expect(opened.map((r) => r.userId)).toEqual(ids([c.org, c.brian, c.sam]));
    expect(await stillFor(c.sam)).toEqual({ open: true, answer: null });

    // Akinyi is co-organiser: she is offered the resize too.
    await env.admin.sql`update public.plans set co_organiser_id = ${c.akinyi.userId} where id = ${c.planId}`;
    // Brian: No. He becomes Can't, the head count drops from the 5 booked to 3 Going, and the organiser
    // and co-organiser are offered a resize that the venue must hear after one tap (a change of 2).
    const no = await c.brian.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "no" } });
    expect(no).toEqual({ answer: "no", headCount: 2, offerResize: { from: 5, to: 2, send: "after_one_tap" } });
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.plan_members where plan_id = ${c.planId} and user_id = ${c.brian.userId}`;
    expect(b!.state).toBe("out");
    expect((await notes(c.planId, "plan_resize_offer")).map((n) => [n.userId, n.payload.to]).sort()).toEqual(
      [[c.org.userId, 2], [c.akinyi.userId, 2]].sort(),
    );
    expect(await stillFor(c.brian)).toEqual({ open: true, answer: "no" });
    // Sam: Late. Still Going; the organiser hears.
    expect(await c.sam.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "late" } })).toMatchObject({ answer: "late", headCount: 2 });
    expect(await told(env, c.planId, "plan_running_late")).toEqual(ids([c.org]));
    // Saying it again does not tell the organiser again.
    await c.sam.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "late" } });
    expect(await notes(c.planId, "plan_running_late")).toHaveLength(1);
    // Can't cannot answer.
    await expectApiError(c.musa.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "yes" } }), 409, "conflict");
  });

  it("a head count set by hand is left alone on a drop; the resize is offered once per size", async () => {
    const c = await crew(env);
    const [A] = c.places;
    for (const who of c.all) await c.say(who, A!);
    const w = await ApiWalk.share(env, c);
    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    w.cancel("K1", "K2");
    await w.step("T3");
    await w.book();
    await env.admin.sql`update public.plans set head_count = 8 where id = ${c.planId}`;
    await env.admin.sql`update public.bookings set party_size = 8 where plan_id = ${c.planId}`;
    const headCount = async () => (await env.admin.sql<{ n: number }[]>`select head_count as n from public.plans where id = ${c.planId}`)[0]!.n;

    await c.musa.client.call("setMyState", { params: { planId: c.planId }, body: { state: "out" } });
    expect(await headCount()).toBe(8);
    const no = await c.brian.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "no" } });
    expect(no).toEqual({ answer: "no", headCount: 8, offerResize: { from: 8, to: 7, send: "tell_on_arrival" } });
    expect(await headCount()).toBe(8);
    expect((await notes(c.planId, "plan_resize_offer")).map((n) => [n.userId, n.payload.to])).toEqual([[c.org.userId, 7]]);
  });
  it("a member whose plan reminder has gone out can answer before the question opens for everyone", async () => {
    const c = await crew(env);
    const [A] = c.places;
    for (const who of c.all) await c.say(who, A!);
    const w = await ApiWalk.share(env, c);
    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    w.cancel("K1", "K2");
    await w.step("T3");
    const stillFor = async (who: typeof c.org) => (await who.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.stillComing;
    expect(await stillFor(c.sam)).toEqual({ open: false, answer: null });
    // Notify's day-before reminder for this table time reaches Sam (it carries the question).
    const [start] = await env.admin.sql<{ at: Date }[]>`
      select coalesce(lower(agreed_window), lower(proposed_window)) as at from public.plans where id = ${c.planId}`;
    // notify's key for it (producers.ts): type, when, plan and table time.
    const reminder = (userId: string, at: Date, state = "sent", reason: string | null = null, prefix = "") => env.admin.sql`
      insert into public.notifications (user_id, type, payload, state, suppression_reason, dedupe_key)
      values (${userId}, 'plan_reminder', ${env.admin.sql.json({ planId: c.planId, when: "day_before", start: at.toISOString() })}, ${state}, ${reason},
              ${`${prefix}plan_reminder:day_before:${c.planId}:${at.toISOString()}`})`;
    await reminder(c.sam.userId, start!.at);
    expect(await stillFor(c.sam)).toEqual({ open: true, answer: null });
    // Held by the cap, it is in Activity: open too.
    await reminder(c.org.userId, start!.at, "suppressed", "limit");
    expect(await stillFor(c.org)).toEqual({ open: true, answer: null });
    // A reminder for another table time, one that failed, one still queued, or a dry run's does not open it.
    await reminder(c.brian.userId, new Date(start!.at.getTime() - 86_400_000));
    await reminder(c.akinyi.userId, start!.at, "failed");
    await reminder(c.musa.userId, start!.at, "queued");
    await reminder(c.musa.userId, start!.at, "sent", null, "dry:");
    for (const who of [c.brian, c.akinyi, c.musa]) expect(await stillFor(who)).toEqual({ open: false, answer: null });
    expect(await c.sam.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "yes" } })).toMatchObject({ answer: "yes" });
    expect(await stillFor(c.sam)).toEqual({ open: true, answer: "yes" });
  });

  it("a light guest answers from their link: Late tells the organiser, No drops them and offers the resize", async () => {
    const c = await crew(env);
    const [A] = c.places;
    for (const who of c.all) await c.say(who, A!);
    const w = await ApiWalk.share(env, c);
    const linkCode = (await c.org.client.call("getPlan", { params: { planId: c.planId } })).plan.linkCode!;
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode }, body: { firstName: "Guest1" } });
    const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
    const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${c.planId} and first_name = 'Guest1'`;
    await guest.call("answerGuestPlan", { params: { linkCode }, body: { state: "in" } });
    // Not decided yet: no question on the card, and no answer taken.
    expect((await guest.call("getGuestPlan", { params: { linkCode } })).stillComing).toBeUndefined();
    await expectApiError(guest.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "yes" } }), 409);

    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    w.cancel("K1", "K2");
    await w.step("T3");
    await w.book();
    // The table is for the five members and the guest.
    await env.admin.sql`update public.bookings set party_size = 6 where plan_id = ${c.planId}`;
    expect((await guest.call("getGuestPlan", { params: { linkCode } })).stillComing).toEqual({ open: false, answer: null });
    // The table is now 2 hours away: the question is open on the guest's card.
    await env.admin.sql`update public.plans set agreed_window = tstzrange(now() + interval '2 hours', now() + interval '4 hours'),
                          proposed_window = tstzrange(now() + interval '2 hours', now() + interval '4 hours') where id = ${c.planId}`;
    await env.admin.sql`update public.bookings set confirmed_slot = now() + interval '2 hours' where plan_id = ${c.planId} and confirmed_slot is not null`;
    expect((await guest.call("getGuestPlan", { params: { linkCode } })).stillComing).toEqual({ open: true, answer: null });

    await env.admin.sql`update public.plans set co_organiser_id = ${c.sam.userId} where id = ${c.planId}`;
    const late = await guest.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "late" } });
    expect(late.stillComing).toEqual({ open: true, answer: "late" });
    expect(await told(env, c.planId, "plan_running_late")).toEqual(ids([c.org]));
    // Late keeps the guest Going: the booking still fits, so no resize offer.
    expect(await notes(c.planId, "plan_resize_offer")).toEqual([]);
    const no = await guest.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "no" } });
    expect(no.you!.state).toBe("out");
    // Out: the question is closed for them until they say "I'm in" again; their No is kept.
    expect(no.stillComing).toEqual({ open: false, answer: "no" });
    const [row] = await env.admin.sql<{ answer: string }[]>`select answer from public.plan_guest_still_coming where guest_id = ${g!.id}`;
    expect(row!.answer).toBe("no");
    expect((await notes(c.planId, "plan_resize_offer")).map((n) => [n.userId, n.payload.to]).sort()).toEqual([[c.org.userId, 5], [c.sam.userId, 5]].sort());
    // Can't cannot answer again. Saying "I'm in" again drops the old No.
    await expectApiError(guest.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "yes" } }), 409, "conflict");
    expect((await guest.call("answerGuestPlan", { params: { linkCode }, body: { state: "in" } })).stillComing).toEqual({ open: true, answer: null });
    // Can't from the card on a decided plan offers the resize too (once per size).
    await env.admin.sql`delete from public.notifications where type = 'plan_resize_offer' and payload ->> 'planId' = ${c.planId}`;
    await guest.call("answerGuestPlan", { params: { linkCode }, body: { state: "out" } });
    expect((await notes(c.planId, "plan_resize_offer")).map((n) => n.userId).sort()).toEqual(ids([c.org, c.sam]));
    // The answer goes with the guest.
    await guest.call("answerGuestPlan", { params: { linkCode }, body: { state: "in" } });
    await guest.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "yes" } });
    await c.org.client.call("removeGuest", { params: { planId: c.planId, guestId: g!.id } });
    const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guest_still_coming where plan_id = ${c.planId}`;
    expect(left!.n).toBe(0);
  });
  it("a claimed name's answer does not pass to the next person who claims it", async () => {
    const c = await crew(env);
    const [A] = c.places;
    for (const who of c.all) await c.say(who, A!);
    const w = await ApiWalk.share(env, c);
    const linkCode = (await c.org.client.call("getPlan", { params: { planId: c.planId } })).plan.linkCode!;
    await c.org.client.call("addNamedGuest", { params: { planId: c.planId }, body: { firstName: "Named1", theyKnow: true } });
    const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${c.planId} and first_name = 'Named1'`;
    const claim = async () => {
      const j = await caller(env).client.call("claimGuestName", { params: { linkCode }, body: { chipId: g!.id } });
      return caller(env, { headers: { "x-guest-token": j.token } }).client;
    };
    const first = await claim();
    await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    w.cancel("K1", "K2");
    await w.step("T3");
    // A named guest cannot say No; Late is fine.
    await expectApiError(first.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "no" } }), 409, "conflict");
    await first.call("answerGuestStillComing", { params: { linkCode }, body: { answer: "late" } });
    // The organiser takes the claim back; the next claimant starts with no answer.
    await c.org.client.call("undoGuestClaim", { params: { planId: c.planId, guestId: g!.id } });
    const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guest_still_coming where guest_id = ${g!.id}`;
    expect(left!.n).toBe(0);
    const second = await claim();
    expect((await second.call("getGuestPlan", { params: { linkCode } })).stillComing!.answer).toBeNull();
  });
});
