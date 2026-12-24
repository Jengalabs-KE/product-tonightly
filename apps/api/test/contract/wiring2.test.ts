/**
 * B42 step 2 contract tests, against the real local test database through the built app: the notify
 * routes and the notify drain, the night, Square up, upload links (private buckets), "people you
 * planned with" and the Ask mount. For every new route: a 200 for a valid call, a 4xx for a bad or
 * unsigned one.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { jobHandlers } from "../../src/worker/handlers";
import { notifyJobHandlers } from "../../src/modules/system/notify";
import { MemoryUploadSigner, setUploadSigner } from "../../src/modules/system/uploads";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
type Signed = Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  setUploadSigner(null);
  await env.close();
});

/** A Plan by `owner` that `others` joined by its link, moved to `status` (booked: decided). */
async function planWith(owner: Signed, others: Signed[], status = "booked"): Promise<string> {
  const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  for (const o of others) await o.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
  return plan.id;
}

// Notifications (B24) ---------------------------------------------------------------------------------

describe("notification routes", () => {
  it("settings: 200 to read and to switch a type off; 400 for a type that can't be switched off alone", async () => {
    const a = await signIn(env);
    const s = await a.client.call("getNotificationSettings", {});
    expect(s.types.length).toBeGreaterThan(3);
    const after = await a.client.call("updateNotificationSetting", { params: { type: "thursday_plan" }, body: { push: false } });
    expect(after.types.find((t) => t.type === "thursday_plan")?.push).toBe(false);
    const all = await a.client.call("updateNotificationSetting", { params: { type: "all" }, body: { quietHours: { from: 1320, to: 480 } } });
    expect(all.all.quietHours).toEqual({ from: 1320, to: 480 });
    await expectApiError(a.client.call("updateNotificationSetting", { params: { type: "home_safe" }, body: { push: false } }), 400);
    await expectApiError(a.client.call("updateNotificationSetting", { params: { type: "thursday_plan" }, body: { quietHours: { from: 1, to: 2 } } }), 400);
    expect((await a.raw("PUT", "/me/notification-settings/thursday_plan", { push: false, colour: "red" })).status).toBe(400);
    await expectApiError(caller(env).client.call("getNotificationSettings", {}), 401);
    await expectApiError(caller(env).client.call("updateNotificationSetting", { params: { type: "all" }, body: { push: true } }), 401);
  });

  it("Activity and opened: 200 for your own; 404 for someone else's; 400 for a bad cursor or id", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const [n] = await env.admin.sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload, state, channel, content, sent_at)
      values (${a.userId}, 'plan_reminder', '{}', 'sent', 'push', ${env.admin.sql.json({ title: "Tonight", body: "Dinner at 8", url: "tonightly://plans" })}, now())
      returning id`;
    const list = await a.client.call("listActivity", { query: { limit: 10 } });
    expect(list.items.map((i) => i.id)).toContain(n!.id);
    expect((await b.client.call("listActivity", {})).items.map((i) => i.id)).not.toContain(n!.id);
    await expectApiError(a.client.call("listActivity", { query: { before: "not-a-cursor" } }), 400);
    await expectApiError(a.client.call("listActivity", { query: { limit: 500 } }), 400);
    await expectApiError(caller(env).client.call("listActivity", {}), 401);

    await expectApiError(b.client.call("markNotificationOpened", { params: { notificationId: n!.id } }), 404);
    expect(await a.client.call("markNotificationOpened", { params: { notificationId: n!.id } })).toEqual({ ok: true });
    expect((await a.client.call("listActivity", {})).items.find((i) => i.id === n!.id)?.opened).toBe(true);
    expect((await a.raw("POST", "/me/notifications/nope/opened")).status).toBe(400);
    await expectApiError(caller(env).client.call("markNotificationOpened", { params: { notificationId: n!.id } }), 401);
  });

  it("the staff dry run: 200 for ops with a reason, logged; 403 for anyone else; 400 without a reason", async () => {
    const staff = await signIn(env);
    const someone = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'ops')`;
    const r = await staff.client.call("notifyDryRun", { query: { userId: someone.userId, days: 1, reason: "checking the reminder schedule" } });
    expect(r.userId).toBe(someone.userId);
    const [log] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log where action = 'notify.dry_run' and target_id = ${someone.userId}`;
    expect(log!.n).toBe(1);
    await expectApiError(someone.client.call("notifyDryRun", { query: { userId: staff.userId, reason: "just looking around" } }), 403);
    await expectApiError(staff.client.call("notifyDryRun", { query: { userId: someone.userId, reason: "x" } }), 400);
    await expectApiError(staff.client.call("notifyDryRun", { query: { userId: randomUUID(), reason: "nobody by that id" } }), 404);
    await expectApiError(caller(env).client.call("notifyDryRun", { query: { userId: someone.userId, reason: "signed out caller" } }), 401);
  });

  it("the notify drain runs in its own worker and decides every queued notification", async () => {
    // The standalone worker keeps its jobs; the notify worker (server-main.ts) takes only notify kinds.
    const notify = notifyJobHandlers(env.deps, new MockPush());
    expect(Object.keys(notify).sort()).toEqual(["notify.alerts", "notify.drain", "notify.receipts", "notify.reminders", "notify.review_nudges", "notify.thursday_ideas"]);
    for (const k of Object.keys(notify)) expect(k in jobHandlers, k).toBe(false);

    // More than one batch (100) of older queued rows, as a run of many files leaves behind: the drain
    // takes the oldest first, so one call cannot be assumed to reach the row under test.
    const other = await signIn(env);
    await env.admin.sql`
      insert into public.notifications (user_id, type, payload, created_at)
      select ${other.userId}, 'plan_reminder', '{}', now() - interval '1 hour' from generate_series(1, 120)`;

    const a = await signIn(env);
    const [n] = await env.admin.sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload) values (${a.userId}, 'plan_reminder', '{}') returning id`;
    // B24's trigger wakes the drain whenever a notification is queued.
    const [woke] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs where kind = 'notify.drain' and state = 'queued'`;
    expect(woke!.n).toBeGreaterThan(0);
    const state = async () =>
      (await env.admin.sql<{ state: string }[]>`select state from public.notifications where id = ${n!.id}`)[0]!.state;
    // Run the handler until it reaches this row: enough batches for what is queued now, and two spare.
    const [queued] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where state in ('queued', 'sending')`;
    const rounds = Math.ceil(queued!.n / 100) + 2;
    for (let i = 0; i < rounds && (await state()) === "queued"; i++) {
      const out = await notify["notify.drain"]!(env.deps, { id: 0, kind: "notify.drain", payload: {}, attempts: 1, maxAttempts: 3 });
      expect(out.processed as number).toBeGreaterThan(0);
    }
    expect(await state()).not.toBe("queued");
  });
});

// The night ------------------------------------------------------------------------------------------

describe("the night", () => {
  it("We're here, home safe and Did you go: 200 for a member of a decided Plan", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const planId = await planWith(a, [b]);
    expect((await b.client.call("getNight", { params: { planId } })).here).toEqual([]);
    // "Did you go?" waits for the night to start, unless the Plan has already happened.
    await expectApiError(b.client.call("nightWent", { params: { planId }, body: { went: true } }), 409);
    const here = await b.client.call("nightHere", { params: { planId } });
    expect(here.here.map((h) => h.userId)).toEqual([b.userId]);
    expect(here.me.hereAt).not.toBeNull();
    const again = await b.client.call("nightHere", { params: { planId } });
    expect(again.me.hereAt).toBe(here.me.hereAt); // the first tap counts
    const safe = await b.client.call("nightHomeSafe", { params: { planId } });
    expect(safe.homeSafe.map((h) => h.userId)).toEqual([b.userId]);
    const seen = await a.client.call("getNight", { params: { planId } });
    expect(seen.here.map((h) => h.userId)).toEqual([b.userId]);
    expect(seen.me).toEqual({ hereAt: null, homeSafeAt: null, went: null });

    await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '3 hours', now() - interval '1 hour'),
                          agreed_window = tstzrange(now() - interval '3 hours', now() - interval '1 hour') where id = ${planId}`;
    expect((await b.client.call("nightWent", { params: { planId }, body: { went: true } })).went).toEqual({ yes: 1, no: 0 });
    expect((await a.client.call("nightWent", { params: { planId }, body: { went: false } })).went).toEqual({ yes: 1, no: 1 });
  });

  it("4xx: signed out, a stranger, a Plan not decided yet, a bad body", async () => {
    const a = await signIn(env);
    const stranger = await signIn(env);
    const planId = await planWith(a, []);
    await expectApiError(caller(env).client.call("getNight", { params: { planId } }), 401);
    await expectApiError(caller(env).client.call("nightHere", { params: { planId } }), 401);
    await expectApiError(caller(env).client.call("nightHomeSafe", { params: { planId } }), 401);
    await expectApiError(caller(env).client.call("nightWent", { params: { planId }, body: { went: true } }), 401);
    await expectApiError(stranger.client.call("nightHere", { params: { planId } }), 404);
    await expectApiError(stranger.client.call("getNight", { params: { planId } }), 404);
    const open = await planWith(a, [], "voting");
    await expectApiError(a.client.call("nightHere", { params: { planId: open } }), 409);
    expect((await a.raw("PUT", `/plans/${planId}/night/went`, { went: "yes" })).status).toBe(400);
    expect((await a.raw("POST", "/plans/not-a-plan/night/here")).status).toBe(400);
  });

  it("leaving the Plan takes the person's night row with it", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const planId = await planWith(a, [b]);
    await b.client.call("nightHere", { params: { planId } });
    await env.admin.sql`delete from public.plan_members where plan_id = ${planId} and user_id = ${b.userId}`;
    expect((await a.client.call("getNight", { params: { planId } })).here).toEqual([]);
  });
});

// Square up ------------------------------------------------------------------------------------------

describe("Square up", () => {
  let a: Signed, b: Signed, c: Signed, planId: string;
  const NUMBER = "+254700000001"; // made up
  const NO_ONE = "00000000-0000-0000-0000-000000000000";
  beforeEach(async () => {
    a = await signIn(env);
    b = await signIn(env);
    c = await signIn(env);
    planId = await planWith(a, [b, c]);
  });
  const even = (members: string[], totalCents = 300_000) => ({
    split: { mode: "even" as const, members, totalCents }, payToNumber: NUMBER, shareNumber: true as const, venueName: "Made-up Grill",
  });

  it("the collector shares B23's amounts; the payer marks paid; the collector confirms; settled hides the number", async () => {
    expect((await a.client.call("getSquareUp", { params: { planId } })).squareUp).toBeNull();
    const { squareUp } = await a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, b.userId, c.userId]) });
    expect(squareUp!.totalShillings).toBe(3000);
    expect(squareUp!.lines.map((l) => [l.userId, l.due, l.state])).toEqual([
      [a.userId, 1000, "confirmed"], [b.userId, 1000, "owed"], [c.userId, 1000, "owed"],
    ]);
    const seen = (await b.client.call("getSquareUp", { params: { planId } })).squareUp!;
    expect(seen.payTo).toEqual({ kind: "mpesa", number: NUMBER });
    // Each payer is told (B24's squareup_request), through the queue the drain delivers.
    const [q] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where type = 'squareup_request' and user_id in (${b.userId}, ${c.userId})`;
    expect(q!.n).toBe(2);

    expect((await a.client.call("squareUpPosted", { params: { planId } })).squareUp!.postedAt).not.toBeNull();
    await b.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "mark_paid" } });
    await a.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "confirm" } });
    await a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "remind" } });
    const done = (await a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "waive" } })).squareUp!;
    expect(done.status).toBe("settled");
    expect(done.payTo).toBeNull();
    const [row] = await env.admin.sql<{ n: string | null }[]>`select pay_to_number as n from public.square_ups where id = ${done.id}`;
    expect(row!.n).toBeNull();
  });

  it("by item and custom splits use B23's maths", async () => {
    const r = await a.client.call("createSquareUp", { params: { planId }, body: {
      split: { mode: "by_item", members: [a.userId, b.userId], tip: { kind: "percent", percent: 10 },
        items: [{ id: "1", unitPriceCents: 120_000, quantity: 1, sharedBy: [a.userId] }, { id: "2", unitPriceCents: 80_000, quantity: 1, sharedBy: [b.userId] }] },
      payToNumber: NUMBER, shareNumber: true,
    } });
    expect(r.squareUp!.lines.reduce((s, l) => s + l.share, 0)).toBe(r.squareUp!.totalShillings);
    expect(r.squareUp!.totalShillings).toBe(2200);
    await a.client.call("discardSquareUp", { params: { planId } });
    const custom = await a.client.call("createSquareUp", { params: { planId }, body: {
      split: { mode: "custom", members: [a.userId, b.userId, c.userId], totalCents: 100_000, fixed: [{ memberId: b.userId, shillings: 600 }] },
      payToNumber: NUMBER, shareNumber: true,
    } });
    expect(custom.squareUp!.lines.find((l) => l.userId === b.userId)!.due).toBe(600);
  });

  it("only the payer marks paid; only the collector confirms, reminds or starts over; two reminders at most", async () => {
    await a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, b.userId, c.userId]) });
    await expectApiError(c.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "mark_paid" } }), 403);
    await expectApiError(b.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "confirm" } }), 403);
    await expectApiError(b.client.call("squareUpPosted", { params: { planId } }), 403);
    await expectApiError(b.client.call("discardSquareUp", { params: { planId } }), 403);
    await a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "remind" } });
    await a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "remind" } });
    await expectApiError(a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "remind" } }), 409);
    await expectApiError(a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "not_received" } }), 409);
    // Starting over: allowed while nobody has paid, refused after.
    await b.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "mark_paid" } });
    await expectApiError(a.client.call("discardSquareUp", { params: { planId } }), 409);
    await a.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "not_received" } });
    expect(await a.client.call("discardSquareUp", { params: { planId } })).toEqual({ ok: true });
    expect((await b.client.call("getSquareUp", { params: { planId } })).squareUp).toBeNull();
  });

  it("4xx: signed out, a stranger, not decided, already open, a bad split or number, no consent to share it", async () => {
    const stranger = await signIn(env);
    const body = even([a.userId, b.userId]);
    await expectApiError(caller(env).client.call("getSquareUp", { params: { planId } }), 401);
    await expectApiError(caller(env).client.call("createSquareUp", { params: { planId }, body }), 401);
    await expectApiError(caller(env).client.call("squareUpShare", { params: { planId, userId: a.userId }, body: { action: "mark_paid" } }), 401);
    await expectApiError(caller(env).client.call("squareUpPosted", { params: { planId } }), 401);
    await expectApiError(caller(env).client.call("discardSquareUp", { params: { planId } }), 401);
    await expectApiError(stranger.client.call("getSquareUp", { params: { planId } }), 404);
    await expectApiError(stranger.client.call("createSquareUp", { params: { planId }, body: even([stranger.userId]) }), 404);
    await expectApiError(a.client.call("createSquareUp", { params: { planId }, body: even([b.userId, a.userId]) }), 400);
    await expectApiError(a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, stranger.userId]) }), 400);
    await expectApiError(a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, a.userId]) }), 400);
    await expectApiError(a.client.call("createSquareUp", { params: { planId }, body: { ...body, payToNumber: "0700 000 001" } }), 400);
    expect((await a.raw("POST", `/plans/${planId}/square-up`, { ...body, shareNumber: false })).status).toBe(400);
    await expectApiError(a.client.call("squareUpPosted", { params: { planId } }), 404); // nothing open yet
    await expectApiError(a.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "confirm" } }), 404);
    await a.client.call("createSquareUp", { params: { planId }, body });
    await expectApiError(a.client.call("createSquareUp", { params: { planId }, body }), 409);
    await expectApiError(a.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "confirm" } }), 404); // not in the split
    expect((await a.raw("POST", `/plans/${planId}/square-up/shares/${b.userId}`, { action: "pay_for_them" })).status).toBe(400);
    const open = await planWith(a, [b], "voting");
    await expectApiError(a.client.call("createSquareUp", { params: { planId: open }, body }), 409);
  });

  // pf37a: the person who paid is gone.
  const stored = async (id: string) => (await env.admin.sql<{ status: string; n: string | null; draft: string | null }[]>`
    select status, pay_to_number as n, draft::text as draft from public.square_ups where id = ${id}`)[0]!;
  const startsAgain = async () => {
    const again = await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, c.userId]) });
    expect(again.squareUp).toMatchObject({ collectorId: b.userId, status: "open" });
  };

  it("the payer deletes their account: the open one is cancelled with no number or ID, and another member starts a new one", async () => {
    const { squareUp } = await a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, b.userId, c.userId]) });
    await b.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "mark_paid" } });
    await env.admin.sql`select private.delete_account(${a.userId})`;
    const row = await stored(squareUp!.id);
    expect(row).toMatchObject({ status: "cancelled", n: null });
    expect(row.draft).not.toContain(a.userId);
    // The others still read the bill and what each had paid, but nobody can change it.
    const seen = (await b.client.call("getSquareUp", { params: { planId } })).squareUp!;
    expect(seen).toMatchObject({ id: squareUp!.id, status: "open", payerGone: true, collectorId: null, payTo: null, totalShillings: 3000 });
    expect(seen.lines.map((l) => [l.userId, l.state])).toEqual([[NO_ONE, "confirmed"], [b.userId, "marked_paid"], [c.userId, "owed"]]);
    expect(JSON.stringify(seen)).not.toContain(a.userId);
    await expectApiError(c.client.call("squareUpShare", { params: { planId, userId: c.userId }, body: { action: "mark_paid" } }), 404);
    await expectApiError(c.client.call("discardSquareUp", { params: { planId } }), 404);
    await startsAgain();
    expect((await c.client.call("getSquareUp", { params: { planId } })).squareUp).not.toHaveProperty("payerGone");
  });

  it("the payer deletes their account after everyone paid: the others still read it, with no payer", async () => {
    await a.client.call("createSquareUp", { params: { planId }, body: even([a.userId, b.userId]) });
    await a.client.call("squareUpShare", { params: { planId, userId: b.userId }, body: { action: "confirm" } });
    await env.admin.sql`select private.delete_account(${a.userId})`;
    const seen = (await b.client.call("getSquareUp", { params: { planId } })).squareUp!;
    expect(seen).toMatchObject({ collectorId: null, status: "settled", payTo: null });
    expect(seen.lines.map((l) => l.userId)).toEqual([NO_ONE, b.userId]); // pxleftshare: the payer's own part stays
    const again = await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, c.userId]) });
    expect(again.squareUp!.status).toBe("open");
  });

  it("the payer leaves the Plan: the open one is cancelled, and another member starts a new one", async () => {
    // b pays, and is not the organiser.
    const { squareUp } = await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, a.userId, c.userId]) });
    await c.client.call("removeMember", { params: { planId, userId: c.userId } });
    expect(await stored(squareUp!.id)).toMatchObject({ status: "open", n: NUMBER }); // someone else leaving changes nothing
    await b.client.call("removeMember", { params: { planId, userId: b.userId } });
    const row = await stored(squareUp!.id);
    expect(row).toMatchObject({ status: "cancelled", n: null });
    expect(row.draft).not.toContain(b.userId);
    const seen = (await a.client.call("getSquareUp", { params: { planId } })).squareUp!;
    expect(seen).toMatchObject({ id: squareUp!.id, payerGone: true, collectorId: null, payTo: null });
    // pxbill: their own line stays, without their ID, also for themselves if they come back.
    expect(seen.lines).toHaveLength(3);
    expect(seen.lines[0]).toMatchObject({ userId: "00000000-0000-0000-0000-000000000000", share: 1000, state: "confirmed", guest: false });
    expect(seen.lines.slice(1).map((l) => l.userId)).toEqual([a.userId, c.userId]);
    expect(JSON.stringify(seen)).not.toContain(b.userId);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${planId}, ${b.userId}, 'member', 'in')`;
    expect(JSON.stringify(await b.client.call("getSquareUp", { params: { planId } }))).not.toContain(b.userId);
    expect((await a.client.call("createSquareUp", { params: { planId }, body: even([a.userId]) })).squareUp!.collectorId).toBe(a.userId);
  });

  it("one dropped by hand stays hidden, also after its payer goes; an earlier settled one does not hide a later unfinished bill", async () => {
    await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, a.userId]) });
    await b.client.call("discardSquareUp", { params: { planId } });
    await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, a.userId]) });
    const { squareUp: settled } = await b.client.call("squareUpShare", { params: { planId, userId: a.userId }, body: { action: "confirm" } });
    expect(settled!.status).toBe("settled");
    const { squareUp: later } = await b.client.call("createSquareUp", { params: { planId }, body: even([b.userId, c.userId]) });
    await b.client.call("removeMember", { params: { planId, userId: b.userId } });
    expect((await a.client.call("getSquareUp", { params: { planId } })).squareUp).toMatchObject({ id: later!.id, payerGone: true });

    const other = await planWith(a, [c]);
    await c.client.call("createSquareUp", { params: { planId: other }, body: even([c.userId, a.userId]) });
    await c.client.call("discardSquareUp", { params: { planId: other } });
    expect((await a.client.call("getSquareUp", { params: { planId: other } })).squareUp).toBeNull();
    await env.admin.sql`select private.delete_account(${c.userId})`;
    expect((await a.client.call("getSquareUp", { params: { planId: other } })).squareUp).toBeNull();
  });
});

// Upload links and the private buckets ---------------------------------------------------------------

describe("upload links", () => {
  let signer: MemoryUploadSigner;
  beforeEach(() => {
    signer = new MemoryUploadSigner();
    setUploadSigner(signer);
  });

  it("201: a one-time link into your own folder, written down; Takes accept the path", async () => {
    const a = await signIn(env);
    const photo = await a.client.call("createUploadLink", { body: { purpose: "take_photo", contentType: "image/jpeg", bytes: 120_000 } });
    expect(photo.bucket).toBe("takes");
    expect(photo.path).toMatch(new RegExp(`^${a.userId}/[0-9a-f-]{36}\\.jpg$`));
    expect(photo.uploadUrl).toContain("/upload/sign/takes/");
    expect(signer.signed).toEqual([{ bucket: "takes", path: photo.path }]);
    const avatar = await a.client.call("createUploadLink", { body: { purpose: "profile_photo", contentType: "image/png", bytes: 50_000 } });
    expect(avatar.bucket).toBe("avatars");
    expect(avatar.path.endsWith(".png")).toBe(true);
    const rows = await env.admin.sql<{ bucket: string }[]>`select bucket from public.upload_links where user_id = ${a.userId} order by bucket`;
    expect(rows.map((r) => r.bucket)).toEqual(["avatars", "takes"]);
    // The path is the one the Takes module requires for photos (takes.ts checkPhotoPaths).
    expect(new RegExp(`^${a.userId}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}\\.(jpe?g|png|webp)$`, "i").test(photo.path)).toBe(true);
  });

  const upload = async (who: Signed) =>
    (await who.client.call("createUploadLink", { body: { purpose: "take_photo", contentType: "image/jpeg", bytes: 1000 } })).path;
  const post = async (who: Signed, path: string) => {
    const [place] = await seedPlaces(env, 1);
    const [take] = await env.admin.sql<{ id: string }[]>`insert into public.takes (place_id, author_id, overall) values (${place!}, ${who.userId}, 4) returning id`;
    await env.admin.sql`insert into public.take_media (take_id, storage_path) values (${take!.id}, ${path})`;
  };
  const run = (kind: string) => jobHandlers[kind]!(env.deps, { id: 0, kind, payload: {}, attempts: 1, maxAttempts: 3 });
  const removedTakes = () => env.storage.removed.filter((r) => r.bucket === "takes").map((r) => r.path);

  it.each([true, false])("deleting the account removes photos never posted (keep my reviews: %s)", async (keep) => {
    const a = await signIn(env);
    const [posted, loose] = [await upload(a), await upload(a)];
    await post(a, posted);
    const [take] = await env.admin.sql<{ id: string }[]>`select take_id as id from public.take_media where storage_path = ${posted}`;
    env.storage.objects.set(`takes/${posted}`, { bytes: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" });
    await env.admin.sql`update public.upload_links set created_at = now() - interval '3 hours' where user_id = ${a.userId}`;
    const fresh = await upload(a); // its link still works for two hours
    await env.admin.sql`select private.delete_account(${a.userId}, ${keep})`;
    await run("system.storage_deletions");
    expect(removedTakes()).toContain(loose);
    // The posted photo goes with a deleted Take. On a kept one it moved to a new name first (pxeight_01).
    expect(removedTakes()).toContain(posted);
    const left = await env.admin.sql<{ path: string }[]>`select storage_path as path from public.take_media where take_id = ${take!.id}`;
    expect(left.map((m) => env.storage.objects.get(`takes/${m.path}`)?.bytes.length)).toEqual(keep ? [3] : []);
    expect(left.some((m) => m.path === posted)).toBe(false);
    expect(removedTakes()).not.toContain(fresh);
    await env.admin.sql`update public.storage_deletions set not_before = now() where path = ${fresh}`;
    await run("system.storage_deletions");
    expect(removedTakes()).toContain(fresh);
  });

  it("the nightly sweep clears photos never posted after two days, and no others", async () => {
    const a = await signIn(env);
    const [posted, loose] = [await upload(a), await upload(a)];
    await post(a, posted);
    await env.admin.sql`update public.upload_links set created_at = now() - interval '49 hours' where user_id = ${a.userId}`;
    const recent = await upload(a);
    expect((await run("system.retention_sweep")).unpostedUploads).toBeGreaterThanOrEqual(1);
    await run("system.storage_deletions");
    expect(removedTakes()).toContain(loose);
    expect(removedTakes()).not.toContain(posted);
    expect(removedTakes()).not.toContain(recent);
  });

  it("4xx: signed out, a web guest, a bad type or kind; 503 with no Storage set up", async () => {
    const a = await signIn(env);
    await expectApiError(caller(env).client.call("createUploadLink", { body: { purpose: "profile_photo", contentType: "image/jpeg", bytes: 50_000 } }), 401);
    const guest = await signIn(env, { guest: "Guest" });
    await expectApiError(guest.client.call("createUploadLink", { body: { purpose: "profile_photo", contentType: "image/jpeg", bytes: 50_000 } }), 403);
    expect((await a.raw("POST", "/me/uploads", { purpose: "profile_photo", contentType: "image/gif", bytes: 10 })).status).toBe(400);
    expect((await a.raw("POST", "/me/uploads", { purpose: "menu", contentType: "image/jpeg", bytes: 10 })).status).toBe(400);
    expect((await a.raw("POST", "/me/uploads", { purpose: "profile_photo", contentType: "image/jpeg", bytes: 10, path: "someone-else/x.jpg" })).status).toBe(400);
    // The old body (kind, no bytes) is no longer accepted; neither is a too-big file or a voice note here.
    expect((await a.raw("POST", "/me/uploads", { kind: "avatar", contentType: "image/jpeg" })).status).toBe(400);
    expect((await a.raw("POST", "/me/uploads", { purpose: "take_photo", contentType: "image/jpeg", bytes: 6 * 1024 * 1024 })).status).toBe(400);
    expect((await a.raw("POST", "/me/uploads", { purpose: "take_voice", contentType: "image/jpeg", bytes: 10 })).status).toBe(400);
    setUploadSigner(null);
    await expectApiError(a.client.call("createUploadLink", { body: { purpose: "profile_photo", contentType: "image/jpeg", bytes: 50_000 } }), 503);
    expect(signer.signed).toEqual([]);
  });

  it("the phone's exact request works: POST /me/uploads {purpose, contentType, bytes} answers a PUT link", async () => {
    const a = await signIn(env);
    const res = await a.raw("POST", "/me/uploads", { purpose: "take_photo", contentType: "image/jpeg", bytes: 245_000 });
    expect(res.status).toBe(201);
    const up = (await res.json()) as { uploadUrl: string; method: string; headers: Record<string, string>; path: string; expiresAt: string };
    expect(up).toMatchObject({ method: "PUT", headers: { "content-type": "image/jpeg" } });
    expect(up.path).toMatch(new RegExp(`^${a.userId}/[0-9a-f-]{36}\\.jpg$`));
    expect(up.uploadUrl).toContain("/upload/sign/takes/");
    expect((await a.raw("POST", "/uploads", { kind: "take_photo", contentType: "image/jpeg" })).status).toBe(404);
  });

  it("the daily cap holds for parallel calls, and a link that failed to sign costs nothing", async () => {
    const a = await signIn(env);
    const body = { purpose: "take_photo", contentType: "image/jpeg", bytes: 10 };
    // 58 links used already; five calls at once may take only the last two.
    for (let i = 0; i < 58; i++) {
      await env.admin.sql`insert into public.upload_links (bucket, path, user_id) values ('takes', ${`${a.userId}/${randomUUID()}.jpg`}, ${a.userId})`;
    }
    const results = await Promise.all(Array.from({ length: 5 }, () => a.raw("POST", "/me/uploads", body)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 429)).toHaveLength(3);
    const b = await signIn(env);
    setUploadSigner({ signUpload: async () => { throw new Error("storage down"); }, signRead: async () => "" });
    expect((await b.raw("POST", "/me/uploads", body)).status).toBeGreaterThanOrEqual(500);
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.upload_links where user_id = ${b.userId}`;
    expect(n!.n).toBe(0);
  });

  it("the buckets are private and no policy lets anyone write to them without a signed link", async () => {
    const buckets = await env.admin.sql<{ id: string; public: boolean; fileSizeLimit: number }[]>`
      select id, public, file_size_limit from storage.buckets where id in ('takes', 'avatars') order by id`;
    expect(buckets.map((b) => [b.id, b.public])).toEqual([["avatars", false], ["takes", false]]);
    // Row-level security on storage.objects with no policy for signed-in people or visitors: only the
    // service key (which signs the links) can write.
    const [rls] = await env.admin.sql<{ on: boolean }[]>`select relrowsecurity as on from pg_class where oid = 'storage.objects'::regclass`;
    expect(rls!.on).toBe(true);
    const policies = await env.admin.sql<{ policyname: string }[]>`
      select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
         and (roles && array['anon', 'authenticated', 'public']::name[])`;
    expect(policies).toEqual([]);
  });
});

// People you planned with -----------------------------------------------------------------------------

describe("people you planned with", () => {
  it("only people who shared a Crew or an answered Plan with you; no parties, guests, blocks or strangers", async () => {
    const me = await signIn(env);
    const crewMate = await signIn(env);
    const planMate = await signIn(env);
    const invitedOnly = await signIn(env);
    const partyGuest = await signIn(env);
    const blocked = await signIn(env);
    const stranger = await signIn(env);
    const guest = await signIn(env, { guest: "Guest" });

    await crewMate.client.call("follow", { params: { userId: me.userId } });
    await me.client.call("createCrew", { body: { name: "Friday crew", memberIds: [crewMate.userId] } });
    const planId = await planWith(me, [planMate, blocked, guest], "voting");
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${planId}, ${invitedOnly.userId}, 'member', 'invited')`;
    const partyId = await planWith(me, [partyGuest], "voting");
    await env.admin.sql`update public.plans set kind = 'party' where id = ${partyId}`;
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${me.userId}, ${blocked.userId})`;
    // Someone else's Plan the stranger and the crew mate share does not count for me.
    await planWith(stranger, [crewMate], "voting");

    const { people } = await me.client.call("plannedWith", {});
    expect(people.map((p) => p.userId).sort()).toEqual([crewMate.userId, planMate.userId].sort());
    expect(people.find((p) => p.userId === crewMate.userId)).toMatchObject({ sharedCrews: 1, sharedPlans: 0, following: false });
    expect(people.find((p) => p.userId === planMate.userId)).toMatchObject({ sharedCrews: 0, sharedPlans: 1 });
    await me.client.call("follow", { params: { userId: planMate.userId } });
    expect((await me.client.call("plannedWith", {})).people.find((p) => p.userId === planMate.userId)!.following).toBe(true);
    // It works both ways, and a stranger has nobody from my Plans.
    expect((await planMate.client.call("plannedWith", {})).people.map((p) => p.userId)).toContain(me.userId);
    expect((await stranger.client.call("plannedWith", {})).people.map((p) => p.userId)).toEqual([crewMate.userId]);
  });

  it("4xx: signed out, or a web guest", async () => {
    await expectApiError(caller(env).client.call("plannedWith", {}), 401);
    const guest = await signIn(env, { guest: "Guest" });
    await expectApiError(guest.client.call("plannedWith", {}), 403);
  });
});

// Ask (B28), mounted by buildApp ----------------------------------------------------------------------

describe("Ask through the app", () => {
  it("GET /ask/quota is 200; POST /ask streams; a bad body is 400; members-only Ask routes are 401 signed out", async () => {
    const q = await caller(env).raw("GET", "/ask/quota");
    expect(q.status).toBe(200);
    expect(await q.json()).toHaveProperty("asksLeft");
    const a = await signIn(env);
    const ask = await a.raw("POST", "/ask", { text: "somewhere for nyama choma tonight", mode: "text", conversationId: "c1" });
    expect(ask.status).toBe(200);
    const lines = (await ask.text()).trim().split("\n").map((l) => JSON.parse(l) as { type: string });
    expect(lines.length).toBeGreaterThan(0);
    expect((await a.raw("POST", "/ask", { nonsense: true })).status).toBe(400);
    expect((await caller(env).raw("POST", "/ask/voice-uploads", { contentType: "audio/mp4" })).status).toBe(401);
    expect((await caller(env).raw("POST", `/ask/${randomUUID()}/feedback`, { kind: "wrong" })).status).toBe(401);
  });
});
