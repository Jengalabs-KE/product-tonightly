/**
 * ps34 (plan/19 3b.3): the group flow's messages, on the real API and a controlled clock.
 *   T34  reminders go once, only to those who owe an answer; "Nudge N people".
 *   T35  Going / Maybe / Can't; "Still coming?"; a "No" changes the head count and offers a resize.
 *   T37  the pinned note and change alerts reach Going and Maybe only.
 * Needs the database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, type TestEnv } from "../helpers";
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
    expect(await told(env, c.planId, "plan_reminder")).toEqual(ids([c.sam, c.akinyi, c.musa]));
    expect((await notes(c.planId, "plan_reminder")).every((n) => n.payload.slot === "half_time")).toBe(true);

    // Run again: nobody hears it twice.
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at) values ('plan_nudge', ${c.planId}, now() - interval '1 second')`;
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_reminder")).toEqual(ids([c.sam, c.akinyi, c.musa]));

    // Sam picks; the hour-before reminder reaches only Akinyi and Musa.
    await c.say(c.sam, A!);
    const [next] = await pending(c.planId, "plan_nudge");
    expect(next).toBeDefined();
    await w.advanceTo((await w.now()) + (next! - Date.now()) + 1000);
    await env.worker.tick();
    const all = await notes(c.planId, "plan_reminder");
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

    // The booking is confirmed: the people Going and Maybe hear, not the organiser who did it, not Musa.
    await w.book();
    await w.saidYes();
    const booking = (await notes(c.planId, "plan_changed")).filter((n) => n.payload.change === "booking").map((n) => n.userId).sort();
    expect(booking).toEqual(ids([c.brian, c.sam, c.akinyi]));

    // The organiser pins a note: Going and Maybe only. A member cannot pin one.
    const pinned = await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Meet at the gate at 7:45." } });
    expect(pinned).toEqual({ note: "Meet at the gate at 7:45.", alerted: 3 });
    const noteTo = (await notes(c.planId, "plan_changed")).filter((n) => n.payload.change === "note").map((n) => n.userId).sort();
    expect(noteTo).toEqual(ids([c.brian, c.sam, c.akinyi]));
    expect((await c.sam.client.call("getPlan", { params: { planId: c.planId } })).plan.loop!.pinnedNote!.text).toBe("Meet at the gate at 7:45.");
    await expectApiError(c.sam.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Hi" } }), 403, "forbidden");

    // "Still coming?" goes about 2.5 hours before the table, once, to the members Going.
    const [still] = await pending(c.planId, "reminder");
    expect(still).toBeDefined();
    expect(Math.abs(still! - ((await w.storedTableTime()).getTime() - 150 * 60_000))).toBeLessThan(1000);
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${c.planId} and kind = 'reminder' and fired_at is null`;
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_still_coming")).toEqual(ids([c.org, c.brian, c.sam]));
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at) values ('reminder', ${c.planId}, now() - interval '1 second')`;
    await env.worker.tick();
    expect(await told(env, c.planId, "plan_still_coming")).toEqual(ids([c.org, c.brian, c.sam]));

    // Brian: No. He becomes Can't, the head count drops from the 5 booked to 3 Going, and the organiser
    // is offered a resize that the venue must hear after one tap (a change of 2).
    const no = await c.brian.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "no" } });
    expect(no).toEqual({ answer: "no", headCount: 2, offerResize: { from: 5, to: 2, send: "after_one_tap" } });
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.plan_members where plan_id = ${c.planId} and user_id = ${c.brian.userId}`;
    expect(b!.state).toBe("out");
    expect((await notes(c.planId, "plan_resize_offer")).map((n) => [n.userId, n.payload.to])).toEqual([[c.org.userId, 2]]);
    // Sam: Late. Still Going; the organiser hears.
    expect(await c.sam.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "late" } })).toMatchObject({ answer: "late", headCount: 2 });
    expect(await told(env, c.planId, "plan_running_late")).toEqual(ids([c.org]));
    // Can't cannot answer.
    await expectApiError(c.musa.client.call("answerStillComing", { params: { planId: c.planId }, body: { answer: "yes" } }), 409, "conflict");
  });
});
