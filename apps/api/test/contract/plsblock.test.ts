/**
 * plsblock: block, unblock and list; what a block hides; that nobody is told; and that every
 * "Report" button on the app has a route that stores the report where staff read it.
 * Made-up people only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, caller, signIn, tomorrowEvening } from "../helpers";
import { expectError, quick, takesClient, takesEnv, type Person, type TakesEnv } from "../../src/modules/takes/test/helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => env.close());

/** A person with the Takes client and the shared client (follows, profiles, crews, plans). */
async function someone() {
  const p = await env.person();
  const shared = caller(env, { token: p.token, ip: p.ip }).client;
  return Object.assign(p, { shared });
}
type Someone = Person & { shared: ReturnType<typeof caller>["client"] };

const ghost = "00000000-0000-4000-8000-0000000000aa";

async function blockRows(blocker: string, blocked: string): Promise<number> {
  const rows = await env.admin.sql`select 1 from public.blocks where blocker_id = ${blocker} and blocked_id = ${blocked}`;
  return rows.length;
}

describe("block, unblock and list: the signed-in person's own", () => {
  it("blocks, lists, unblocks; twice is fine; never yourself, nobody who does not exist", async () => {
    const a = await someone();
    const b = await someone();
    expect(await a.api.call("blockUser", { params: { userId: b.userId } })).toEqual({ blocked: true });
    expect(await a.api.call("blockUser", { params: { userId: b.userId } })).toEqual({ blocked: true });
    expect(await blockRows(a.userId, b.userId)).toBe(1);
    const list = (await a.api.call("listBlocks")).blocked;
    expect(list.map((x) => x.id)).toEqual([b.userId]);
    expect(Date.parse(list[0]!.blockedAt)).not.toBeNaN();
    await expectError(a.api.call("blockUser", { params: { userId: a.userId } }), 400);
    await expectError(a.api.call("blockUser", { params: { userId: ghost } }), 404);
    expect(await a.api.call("unblockUser", { params: { userId: b.userId } })).toEqual({ blocked: false });
    expect(await a.api.call("unblockUser", { params: { userId: b.userId } })).toEqual({ blocked: false });
    expect((await a.api.call("listBlocks")).blocked).toEqual([]);
    expect(await blockRows(a.userId, b.userId)).toBe(0);
  });

  it("only signed-in members: signed out gets 401, a web guest 403", async () => {
    const a = await someone();
    await expectError(env.anon.call("listBlocks"), 401);
    await expectError(env.anon.call("blockUser", { params: { userId: a.userId } }), 401);
    await expectError(env.anon.call("unblockUser", { params: { userId: a.userId } }), 401);
    const g = await signIn(env, { guest: "Moraa" });
    const guest = takesClient(env, { token: g.token, ip: g.ip });
    await expectError(guest.call("listBlocks"), 403, "guest_not_allowed");
    await expectError(guest.call("blockUser", { params: { userId: a.userId } }), 403, "guest_not_allowed");
  });

  it("my list is mine: it never shows who blocked me, and nobody else can undo my block", async () => {
    const a = await someone();
    const b = await someone();
    const c = await someone();
    await a.api.call("blockUser", { params: { userId: b.userId } });
    expect((await b.api.call("listBlocks")).blocked).toEqual([]);
    expect((await c.api.call("listBlocks")).blocked).toEqual([]);
    // C "unblocking" B changes nothing for A's block, and neither does B unblocking A.
    await c.api.call("unblockUser", { params: { userId: b.userId } });
    await b.api.call("unblockUser", { params: { userId: a.userId } });
    expect(await blockRows(a.userId, b.userId)).toBe(1);
    expect((await a.api.call("listBlocks")).blocked.map((x) => x.id)).toEqual([b.userId]);
  });

  it("undoing my block leaves a block they made in place, and says nothing about it", async () => {
    const a = await someone();
    const b = await someone();
    await a.api.call("blockUser", { params: { userId: b.userId } });
    expect(await b.api.call("blockUser", { params: { userId: a.userId } })).toEqual({ blocked: true });
    expect(await a.api.call("unblockUser", { params: { userId: b.userId } })).toEqual({ blocked: false });
    expect(await blockRows(b.userId, a.userId)).toBe(1);
    // Still hidden from each other: B's block holds.
    await expectError(a.api.call("getTake", { params: { takeId: (await b.api.call("createTake", quick(await env.place()))).take.id } }), 404);
  });
});

describe("after a block, neither side sees the other", () => {
  it("Takes: the place list, the Take itself and the person's list, in both directions", async () => {
    const a = await someone();
    const b = await someone();
    const place = await env.place();
    const ta = (await a.api.call("createTake", quick(place))).take;
    const tb = (await b.api.call("createTake", quick(place))).take;
    expect((await a.api.call("listPlaceTakes", { params: { placeId: place } })).takes.map((t) => t.id).sort()).toEqual([ta.id, tb.id].sort());

    await a.api.call("blockUser", { params: { userId: b.userId } });

    for (const [viewer, hidden, other] of [[a, tb, b], [b, ta, a]] as const) {
      await expectError(viewer.api.call("getTake", { params: { takeId: hidden.id } }), 404);
      const ids = (await viewer.api.call("listPlaceTakes", { params: { placeId: place } })).takes.map((t) => t.id);
      expect(ids).not.toContain(hidden.id);
      expect((await viewer.api.call("listUserTakes", { params: { userId: other.userId } })).takes).toEqual([]);
    }
    // Each still sees their own, and a third person sees both.
    expect((await a.api.call("listMyTakes")).takes.map((t) => t.id)).toContain(ta.id);
    const c = await someone();
    expect((await c.api.call("listPlaceTakes", { params: { placeId: place } })).takes.map((t) => t.id).sort()).toEqual([ta.id, tb.id].sort());
  });

  it("comments: on a third person's Take, and on their own Takes", async () => {
    const a = await someone();
    const b = await someone();
    const c = await someone();
    const place = await env.place();
    const take = (await c.api.call("createTake", quick(place))).take;
    const ca = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Test comment from A" } })).comment;
    const cb = (await b.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Test comment from B" } })).comment;
    const ids = async (p: Someone) => (await p.api.call("listTakeComments", { params: { takeId: take.id } })).comments.map((x) => x.id).sort();
    expect(await ids(c)).toEqual([ca.id, cb.id].sort());

    await a.api.call("blockUser", { params: { userId: b.userId } });
    expect(await ids(a)).toEqual([ca.id]);
    expect(await ids(b)).toEqual([cb.id]);
    expect(await ids(c)).toEqual([ca.id, cb.id].sort());
    await expectError(a.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cb.id }, body: { value: 1 } }), 404);
    await expectError(b.api.call("voteTakeComment", { params: { takeId: take.id, commentId: ca.id }, body: { value: 1 } }), 404);
    // The anonymous reader and staff on the app routes are not caught by a block they are not part of.
    expect((await env.anon.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(2);

    // B's earlier comment on A's own Take disappears for A, and B can no longer reach A's Takes.
    const ta = (await a.api.call("createTake", quick(await env.place()))).take;
    await expectError(b.api.call("createTakeComment", { params: { takeId: ta.id }, body: { body: "Hello" } }), 404);
    await expectError(b.api.call("listTakeComments", { params: { takeId: ta.id } }), 404);
  });

  it("a moderator on the app routes sees what everyone sees: a blocked comment stays hidden", async () => {
    const a = await someone();
    const b = await someone();
    const c = await someone();
    const mo = await env.staff("moderator");
    const take = (await c.api.call("createTake", quick(await env.place()))).take;
    await b.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Test comment from B" } });
    await a.api.call("blockUser", { params: { userId: b.userId } });
    // The moderator is not part of the block, so sees it; the pair do not.
    expect((await mo.api.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(1);
    expect((await a.api.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(0);
  });

  it("profile: 'no such person', the same words as for a person who does not exist", async () => {
    const a = await someone();
    const b = await someone();
    await a.api.call("blockUser", { params: { userId: b.userId } });
    const gone = await expectApiError(a.shared.call("getUser", { params: { userId: ghost } }), 404);
    const hiddenFromA = await expectApiError(a.shared.call("getUser", { params: { userId: b.userId } }), 404);
    const hiddenFromB = await expectApiError(b.shared.call("getUser", { params: { userId: a.userId } }), 404);
    expect(hiddenFromA.message).toBe(gone.message);
    expect(hiddenFromB.message).toBe(gone.message);
  });

  it("follows end both ways, and cannot be made again across the block", async () => {
    const a = await someone();
    const b = await someone();
    await a.shared.call("follow", { params: { userId: b.userId } });
    await b.shared.call("follow", { params: { userId: a.userId } });
    await a.api.call("blockUser", { params: { userId: b.userId } });
    expect((await a.shared.call("listFollowing")).users).toEqual([]);
    expect((await a.shared.call("listFollowers")).users).toEqual([]);
    expect((await b.shared.call("listFollowing")).users).toEqual([]);
    await expectApiError(a.shared.call("follow", { params: { userId: b.userId } }), 404);
    await expectApiError(b.shared.call("follow", { params: { userId: a.userId } }), 404);
    // Unblocking does not bring the follows back.
    await a.api.call("unblockUser", { params: { userId: b.userId } });
    expect((await a.shared.call("listFollowing")).users).toEqual([]);
    expect((await b.shared.call("listFollowing")).users).toEqual([]);
  });

  it("plans and Crews: they cannot be added to each other's, by invite or by link", async () => {
    const a = await someone();
    const b = await someone();
    const t = tomorrowEvening();
    await b.shared.call("follow", { params: { userId: a.userId } });
    await a.shared.call("follow", { params: { userId: b.userId } });
    const { plan: pa } = await a.shared.call("createPlan", { body: { occasion: "dinner", ...t } });
    const { plan: pb } = await b.shared.call("createPlan", { body: { occasion: "dinner", ...t } });
    // A has an invitation out to B that B has not answered yet.
    await a.shared.call("addPlanMembers", { params: { planId: pa.id }, body: { userIds: [b.userId] } });
    const waiting = () => env.admin.sql`select 1 from public.plan_members where plan_id = ${pa.id} and user_id = ${b.userId}`;
    expect(await waiting()).toHaveLength(1);

    await a.api.call("blockUser", { params: { userId: b.userId } });

    // The waiting invitation is gone.
    expect(await waiting()).toHaveLength(0);
    // Put the follows back straight in the database, so only the block can be what refuses the
    // invitations below (a follow is what lets someone invite you).
    await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${a.userId}, ${b.userId}), (${b.userId}, ${a.userId}) on conflict do nothing`;
    // New invitations are refused either way, and so is joining by link.
    await expectApiError(a.shared.call("addPlanMembers", { params: { planId: pa.id }, body: { userIds: [b.userId] } }), 400);
    await expectApiError(b.shared.call("addPlanMembers", { params: { planId: pb.id }, body: { userIds: [a.userId] } }), 400);
    await expectApiError(b.shared.call("joinPlan", { body: { linkCode: pa.linkCode! } }), 404);
    await expectApiError(a.shared.call("joinPlan", { body: { linkCode: pb.linkCode! } }), 404);
    // Crews: neither can add the other.
    await expectApiError(a.shared.call("createCrew", { body: { name: "Brunch", memberIds: [b.userId] } }), 400);
    const { crew } = await b.shared.call("createCrew", { body: { name: "Brunch", memberIds: [] } });
    await expectApiError(b.shared.call("addCrewMember", { params: { crewId: crew.id }, body: { userId: a.userId } }), 400);
    // "People you planned with" does not suggest them.
    expect((await a.shared.call("plannedWith")).people.map((p) => p.userId)).not.toContain(b.userId);
  });
});

describe("nobody learns they were blocked", () => {
  it("no notification, no notice, and the same answer as a person who keeps their profile private", async () => {
    const a = await someone();
    const b = await someone();
    const count = async (id: string) => (await env.admin.sql`select 1 from public.notifications where user_id = ${id}`).length;
    const before = [await count(a.userId), await count(b.userId)];
    await a.shared.call("follow", { params: { userId: b.userId } });
    const beforeBlocked = await count(b.userId);
    expect(await a.api.call("blockUser", { params: { userId: b.userId } })).toEqual({ blocked: true });
    expect(await count(b.userId)).toBe(beforeBlocked);
    expect(await count(a.userId)).toBe(before[0]);
    expect((await b.api.call("listMyNotices")).notices).toEqual([]);
    expect((await b.api.call("listBlocks")).blocked).toEqual([]);
    // The block table is closed to the blocked person (read through the database's own policy).
    const asB = await env.admin.sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: b.userId, role: "authenticated", aud: "authenticated" })}, true),
                      set_config('request.jwt.claim.sub', ${b.userId}, true)`;
      return tx`select 1 from public.blocks`;
    });
    expect(asB).toHaveLength(0);
    // Their Takes list for the blocker is empty, exactly as it is for a person with a private list.
    expect((await b.api.call("listUserTakes", { params: { userId: a.userId } })).takes).toEqual([]);
    // Blocking someone who already blocked you gives the same answer as any block.
    expect(await b.api.call("blockUser", { params: { userId: a.userId } })).toEqual({ blocked: true });
  });
});

describe("every Report button has a route that stores the report for staff", () => {
  const rows = (reporter: string, table: string, id: string) =>
    env.admin.sql<{ id: string; status: string; reason: string; category: string; source: string; note: string | null; due_by: Date | null; first_look_by: Date | null }[]>`
      select id, status, reason, category, source, note, due_by, first_look_by from public.reports
       where reporter_id = ${reporter} and target_table = ${table} and target_id = ${id}`;

  it("a Take, a comment and a person (Report sheet in a Take and on a profile): stored, and on the staff queue", async () => {
    const mo = await env.staff("moderator");
    const author = await someone();
    const reporter = await someone();
    const take = (await author.api.call("createTake", quick(await env.place(), 3, { text: "Plain words." }))).take;
    const comment = (await author.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Plain comment." } })).comment;
    const other = await someone();
    const cm = (await other.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Another plain comment." } })).comment;
    const cases = [
      { targetType: "take", table: "takes", id: take.id },
      { targetType: "comment", table: "take_comments", id: cm.id },
      { targetType: "user", table: "users", id: author.userId },
    ] as const;
    expect(comment.id).not.toBe(cm.id);
    for (const c of cases) {
      const r = (await reporter.api.call("createReport", { body: { targetType: c.targetType, targetId: c.id, reason: "spam", note: "Looks like spam" } })).report;
      expect(r.status).toBe("open");
      const [row] = await rows(reporter.userId, c.table, c.id);
      expect(row).toMatchObject({ id: r.id, status: "open", reason: "spam", category: "spam", source: "user", note: "Looks like spam" });
      expect(row!.due_by).toBeInstanceOf(Date);
    }
    const after = (await mo.api.call("staffModerationQueue", { query: { limit: 200 } })).items;
    for (const c of cases) expect(after.filter((i) => i.targetId === c.id).map((i) => i.targetType)).toEqual([c.targetType]);
  });

  it("a venue's reply: stored, and on the staff queue", async () => {
    const mo = await env.staff("moderator");
    const owner = await someone();
    const place = await env.place({ claimedBy: owner.userId });
    await env.admin.sql`update public.places set is_claimed = true where id = ${place}`;
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place}, ${owner.userId}, 'owner')`;
    const author = await someone();
    const reporter = await someone();
    const take = (await author.api.call("createTake", quick(place, 2, { text: "Slow service on Friday." }))).take;
    const reply = (await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Sorry about Friday, please message us." } })).reply;
    const r = (await reporter.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "other" } })).report;
    const [row] = await rows(reporter.userId, "venue_replies", reply.id);
    expect(row).toMatchObject({ id: r.id, status: "open", source: "user" });
    const items = (await mo.api.call("staffModerationQueue", { query: { limit: 200 } })).items;
    expect(items.find((i) => i.reportId === r.id)).toMatchObject({ targetType: "reply", targetId: reply.id });
  });

  it("a place and an event (Report a problem): stored open with a due time, one open report per person", async () => {
    const reporter = await someone();
    const place = await env.place();
    const event = await env.event(place, 30);
    for (const c of [{ targetType: "place", table: "places", id: place }, { targetType: "event", table: "events", id: event }] as const) {
      const r = (await reporter.api.call("createReport", { body: { targetType: c.targetType, targetId: c.id, reason: "other", note: "listing:closed · Shut since March" } })).report;
      expect(r.status).toBe("open");
      const [row] = await rows(reporter.userId, c.table, c.id);
      expect(row).toMatchObject({ id: r.id, status: "open", reason: "other", category: "other", source: "user", note: "listing:closed · Shut since March" });
      expect(row!.due_by).toBeInstanceOf(Date);
      // Twice from the same person is one report, not two.
      const again = (await reporter.api.call("createReport", { body: { targetType: c.targetType, targetId: c.id, reason: "other" } })).report;
      expect(again.id).toBe(r.id);
      expect(await rows(reporter.userId, c.table, c.id)).toHaveLength(1);
    }
    // The admin console reads the open reports of every kind from this table.
    const open = await env.admin.sql`select 1 from public.reports where status = 'open' and target_table in ('places', 'events') and reporter_id = ${reporter.userId}`;
    expect(open).toHaveLength(2);
  });

  it("a report about a place is urgent when it says unsafe, and refused for a place that is not listed", async () => {
    const reporter = await someone();
    const place = await env.place();
    const r = (await reporter.api.call("createReport", { body: { targetType: "place", targetId: place, reason: "safety" } })).report;
    const [row] = await rows(reporter.userId, "places", place);
    expect(row).toMatchObject({ id: r.id, category: "safety" });
    expect(row!.first_look_by).toBeInstanceOf(Date);
    await expectError(reporter.api.call("createReport", { body: { targetType: "place", targetId: ghost, reason: "other" } }), 404);
    await expectError(reporter.api.call("createReport", { body: { targetType: "event", targetId: ghost, reason: "other" } }), 404);
    const hidden = await env.place();
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden}`;
    await expectError(reporter.api.call("createReport", { body: { targetType: "place", targetId: hidden, reason: "other" } }), 404);
    // Signed out cannot report.
    await expectError(env.anon.call("createReport", { body: { targetType: "place", targetId: place, reason: "other" } }), 401);
  });

  it("the person who was blocked can still report the blocker, and is not told anything about the block", async () => {
    const a = await someone();
    const b = await someone();
    await a.api.call("blockUser", { params: { userId: b.userId } });
    const r = (await b.api.call("createReport", { body: { targetType: "user", targetId: a.userId, reason: "threat" } })).report;
    expect(r.status).toBe("open");
    // And the blocker can report the person they blocked.
    const r2 = (await a.api.call("createReport", { body: { targetType: "user", targetId: b.userId, reason: "hate" } })).report;
    expect(r2.status).toBe("open");
  });
});
