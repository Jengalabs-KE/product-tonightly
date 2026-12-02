/** "Did you go?" after a Plan: asked once, only after the night, only to people who said "in". */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ASK_AFTER_HOURS, ASK_WITHIN_DAYS } from "../didyougo";
import { expectError, quick, takesEnv, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

/** A decided Plan whose night started `hoursAgo` hours ago, the place it chose, and its members (all "in"). */
async function planNight(organiser: Person, members: Person[], opts: { hoursAgo?: number; status?: string; kind?: string; pitch?: boolean } = {}) {
  const place = await env.place();
  const hoursAgo = opts.hoursAgo ?? 14;
  const [plan] = await env.admin.sql<{ id: string }[]>`
    insert into public.plans (organiser_id, kind, occasion, title, status, plan_date, proposed_window)
    values (${organiser.userId}, ${opts.kind ?? "plan"}, 'dinner', 'Friday dinner', ${opts.status ?? "locked"}, current_date,
            tstzrange(now() - make_interval(hours => ${hoursAgo}), now() - make_interval(hours => ${hoursAgo - 3})))
    returning id`;
  const planId = plan!.id;
  await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, answered_at)
                      values (${planId}, ${organiser.userId}, 'organiser', 'in', now() - interval '3 days')
                      on conflict (plan_id, user_id) do update set state = 'in'`;
  for (const m of members) {
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state, answered_at) values (${planId}, ${m.userId}, 'in', now() - interval '2 days')`;
  }
  if (opts.pitch !== false) {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by) values (${planId}, ${place}, ${organiser.userId}) returning id`;
    await env.admin.sql`update public.plans set decided_pitch_id = ${p!.id} where id = ${planId}`;
  }
  return { planId, place };
}

async function went(who: Person, planId: string, answer: boolean) {
  const res = await env.app.request(`http://api.test/plans/${planId}/night/went`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.token}`, "x-forwarded-for": who.ip },
    body: JSON.stringify({ went: answer }),
  });
  expect(res.status).toBe(200);
}

describe("Did you go?", () => {
  it("asks a member once after the night, with the place the Plan chose, and never again once shown", async () => {
    const organiser = await env.person();
    const friend = await env.person();
    const { planId, place } = await planNight(organiser, [friend]);

    const { ask } = await friend.api.call("getDidYouGo");
    expect(ask).toMatchObject({ planId, title: "Friday dinner", occasion: "dinner", target: { kind: "place", id: place } });
    expect(ask!.target!.name).toMatch(/^Test Place/);
    // Asking again before it was shown gives the same Plan (the app may not have drawn it yet).
    expect((await friend.api.call("getDidYouGo")).ask?.planId).toBe(planId);

    await friend.api.call("seenDidYouGo", { params: { planId } });
    expect((await friend.api.call("getDidYouGo")).ask).toBeNull();
    // A second "seen" is harmless.
    await friend.api.call("seenDidYouGo", { params: { planId } });
    expect((await friend.api.call("getDidYouGo")).ask).toBeNull();
    // Each member is asked on their own: the organiser still gets it.
    expect((await organiser.api.call("getDidYouGo")).ask?.planId).toBe(planId);
    // The in-app ask is not an Activity item and not queued for a push.
    const rows = await env.admin.sql<{ state: string; channel: string; content: unknown }[]>`
      select state, channel, content from public.notifications where user_id = ${friend.userId} and dedupe_key = ${"did_you_go:" + planId}`;
    expect(rows).toEqual([{ state: "opened", channel: "in_app", content: null }]);
  });

  it("waits until the night is over, and stops after a week", async () => {
    const organiser = await env.person();
    const early = await env.person();
    await planNight(organiser, [early], { hoursAgo: ASK_AFTER_HOURS - 1 });
    expect((await early.api.call("getDidYouGo")).ask).toBeNull();

    const old = await env.person();
    await planNight(await env.person(), [old], { hoursAgo: ASK_WITHIN_DAYS * 24 + 2 });
    expect((await old.api.call("getDidYouGo")).ask).toBeNull();
  });

  it("asks only about decided Plans you said 'in' to, never parties", async () => {
    const organiser = await env.person();
    const maybe = await env.person();
    const { planId } = await planNight(organiser, []);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state) values (${planId}, ${maybe.userId}, 'maybe')`;
    expect((await maybe.api.call("getDidYouGo")).ask).toBeNull();

    const voter = await env.person();
    await planNight(await env.person(), [voter], { status: "voting" });
    expect((await voter.api.call("getDidYouGo")).ask).toBeNull();

    const cancelled = await env.person();
    await planNight(await env.person(), [cancelled], { status: "cancelled" });
    expect((await cancelled.api.call("getDidYouGo")).ask).toBeNull();

    const guest = await env.person();
    await planNight(await env.person(), [guest], { kind: "party" });
    expect((await guest.api.call("getDidYouGo")).ask).toBeNull();
  });

  it("stays away once you answered, posted a Take from the Plan, or were sent the push about it", async () => {
    const organiser = await env.person();
    const a = await env.person();
    const b = await env.person();
    const c = await env.person();
    const d = await env.person();
    const e = await env.person();
    const { planId, place } = await planNight(organiser, [a, b, c, d, e]);

    await went(a, planId, false);
    expect((await a.api.call("getDidYouGo")).ask).toBeNull();

    await b.api.call("createTake", quick(place, 4, { planId }));
    expect((await b.api.call("getDidYouGo")).ask).toBeNull();

    await env.admin.sql`insert into public.notifications (user_id, type, payload, dedupe_key, state, channel, opened_at)
                        values (${c.userId}, 'review_nudge', ${env.admin.sql.json({ planId })}, ${"review_nudge:" + planId}, 'opened', 'push', now())`;
    expect((await c.api.call("getDidYouGo")).ask).toBeNull();

    // Sent but not opened: still the one ask.
    await env.admin.sql`insert into public.notifications (user_id, type, payload, dedupe_key, state, channel, sent_at)
                        values (${d.userId}, 'review_nudge', ${env.admin.sql.json({ planId })}, ${"review_nudge:" + planId}, 'sent', 'push', now())`;
    expect((await d.api.call("getDidYouGo")).ask).toBeNull();

    // Queued, or held back (quiet hours, turned off): never reached the person, so the app asks.
    await env.admin.sql`insert into public.notifications (user_id, type, payload, dedupe_key, state, suppression_reason)
                        values (${e.userId}, 'review_nudge', ${env.admin.sql.json({ planId })}, ${"review_nudge:" + planId}, 'suppressed', 'type_off')`;
    expect((await e.api.call("getDidYouGo")).ask?.planId).toBe(planId);
  });

  it("asks about the most recent night first, then the next one", async () => {
    const me = await env.person();
    const older = await planNight(await env.person(), [me], { hoursAgo: 50 });
    const newer = await planNight(await env.person(), [me], { hoursAgo: 12 });
    expect((await me.api.call("getDidYouGo")).ask?.planId).toBe(newer.planId);
    await me.api.call("seenDidYouGo", { params: { planId: newer.planId } });
    expect((await me.api.call("getDidYouGo")).ask?.planId).toBe(older.planId);
  });

  it("asks with no target when the Plan settled on nothing to review", async () => {
    const me = await env.person();
    const { planId } = await planNight(await env.person(), [me], { pitch: false });
    expect((await me.api.call("getDidYouGo")).ask).toMatchObject({ planId, target: null });
  });

  it("needs a full account, and 'seen' only for your own Plans", async () => {
    await expectError(env.anon.call("getDidYouGo"), 401);
    const stranger = await env.person();
    const { planId } = await planNight(await env.person(), []);
    await expectError(stranger.api.call("seenDidYouGo", { params: { planId } }), 404);
  });
});
