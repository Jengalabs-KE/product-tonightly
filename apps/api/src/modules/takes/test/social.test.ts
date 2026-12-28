import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectError, follow, quick, takesEnv, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

async function takeBy(text = "Good food, friendly staff.") {
  const author = await env.person();
  const place = await env.place();
  const { take } = await author.api.call("createTake", quick(place, 4, { text }));
  return { author, place, take };
}

describe("reactions", () => {
  it("lets anyone react with the open kinds, never to their own Take", async () => {
    const { author, take } = await takeBy();
    const fan = await env.person();
    const r = await fan.api.call("reactToTake", { params: { takeId: take.id, kind: "helpful" } });
    expect(r).toEqual({ counts: { helpful: 1 }, mine: ["helpful"] });
    // Twice is still once.
    await fan.api.call("reactToTake", { params: { takeId: take.id, kind: "helpful" } });
    await fan.api.call("reactToTake", { params: { takeId: take.id, kind: "yummy" } });
    const seen = await env.anon.call("getTake", { params: { takeId: take.id } });
    expect(seen.take.reactions.counts).toEqual({ helpful: 1, yummy: 1 });
    await expectError(author.api.call("reactToTake", { params: { takeId: take.id, kind: "yummy" } }), 403);
    const back = await fan.api.call("unreactToTake", { params: { takeId: take.id, kind: "yummy" } });
    expect(back.mine).toEqual(["helpful"]);
  });

  it("keeps Want to go, Happy you went and Love your writing for mutual follows", async () => {
    const { author, take } = await takeBy();
    const fan = await env.person();
    await expectError(fan.api.call("reactToTake", { params: { takeId: take.id, kind: "love_your_writing" } }), 403);
    await follow(env, fan.userId, author.userId);
    await expectError(fan.api.call("reactToTake", { params: { takeId: take.id, kind: "want_to_go" } }), 403);
    await follow(env, author.userId, fan.userId);
    for (const kind of ["want_to_go", "happy_you_went", "love_your_writing"] as const) {
      await fan.api.call("reactToTake", { params: { takeId: take.id, kind } });
    }
    const r = await fan.api.call("reactToTake", { params: { takeId: take.id, kind: "found_it" } });
    expect(r.mine.sort()).toEqual(["found_it", "happy_you_went", "love_your_writing", "want_to_go"]);
  });

  it("cannot react to a hidden Take", async () => {
    const { take } = await takeBy("Call 0722 111 222 for a table");
    const fan = await env.person();
    await expectError(fan.api.call("reactToTake", { params: { takeId: take.id, kind: "helpful" } }), 404);
    await expectError(fan.api.call("unreactToTake", { params: { takeId: take.id, kind: "helpful" } }), 404);
  });
});

describe("comments: a conversation between the commenter and the author", () => {
  it("lets anyone comment, only the author reply, and nobody reply to a reply", async () => {
    const { author, take } = await takeBy();
    const a = await env.person();
    const b = await env.person();
    const c1 = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Was it busy?" } })).comment;
    expect(c1).toMatchObject({ parentId: null, byTakeAuthor: false, up: 0, down: 0, myVote: 0 });
    await expectError(b.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Me too", parentId: c1.id } }), 403);
    await expectError(a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Hello?", parentId: c1.id } }), 403);
    const reply = (await author.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Quiet before 8.", parentId: c1.id } })).comment;
    expect(reply).toMatchObject({ parentId: c1.id, byTakeAuthor: true });
    await expectError(author.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Also", parentId: reply.id } }), 400);
    const list = await env.anon.call("listTakeComments", { params: { takeId: take.id } });
    expect(list.comments.map((c) => c.id)).toEqual([c1.id, reply.id]);
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.commentCount).toBe(2);
    // The author hears about the comment, the commenter about the reply.
    const notes = await env.admin.sql<{ userId: string; type: string }[]>`
      select user_id, type from public.notifications where payload ->> 'take_id' = ${take.id} order by created_at`;
    expect(notes).toEqual([{ userId: author.userId, type: "take_comment" }, { userId: a.userId, type: "take_comment_reply" }]);
  });

  it("lets others vote comments up or down, not their own, and keeps the counts right", async () => {
    const { take } = await takeBy();
    const a = await env.person();
    const b = await env.person();
    const c = await env.person();
    const cm = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Try the mutura." } })).comment;
    await expectError(a.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cm.id }, body: { value: 1 } }), 403);
    expect((await b.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cm.id }, body: { value: 1 } })).comment).toMatchObject({ up: 1, down: 0, myVote: 1 });
    expect((await c.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cm.id }, body: { value: -1 } })).comment).toMatchObject({ up: 1, down: 1, myVote: -1 });
    expect((await b.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cm.id }, body: { value: -1 } })).comment).toMatchObject({ up: 0, down: 2 });
    expect((await b.api.call("voteTakeComment", { params: { takeId: take.id, commentId: cm.id }, body: { value: 0 } })).comment).toMatchObject({ up: 0, down: 1, myVote: 0 });
  });

  it("respects comments off, hides a comment with a phone number, and lets authors delete their comments", async () => {
    const { author, take } = await takeBy();
    const a = await env.person();
    const hidden = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Book with Joy on +254 711 000 999" } })).comment;
    expect(hidden.status).toBe("hidden_pending");
    expect((await env.anon.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(0);
    expect((await a.api.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(1);
    await a.api.call("deleteTakeComment", { params: { takeId: take.id, commentId: hidden.id } });
    await expectError(env.anon.call("listTakeComments", { params: { takeId: "00000000-0000-4000-8000-000000000000" } }), 404);
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { commentsOff: true } });
    await expectError(a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Hi" } }), 403);
    // Switching comments off is not an edit.
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.editedAt).toBeNull();
  });

  it("pages comments oldest first", async () => {
    const { take } = await takeBy();
    const a = await env.person();
    for (const t of ["one", "two", "three"]) await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: t } });
    const p1 = await env.anon.call("listTakeComments", { params: { takeId: take.id }, query: { limit: 2 } });
    expect(p1.comments.map((c) => c.body)).toEqual(["one", "two"]);
    const p2 = await env.anon.call("listTakeComments", { params: { takeId: take.id }, query: { limit: 2, after: p1.nextAfter! } });
    expect(p2.comments.map((c) => c.body)).toEqual(["three"]);
  });
});

describe("venue replies", () => {
  async function claimedSetup() {
    const owner = await env.person();
    const place = await env.place({ claimedBy: owner.userId });
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place}, ${owner.userId}, 'owner')`;
    const author = await env.person();
    const { take } = await author.api.call("createTake", quick(place, 2, { text: "Slow service on Friday." }));
    return { owner, place, author, take };
  }

  it("lets the claimed venue post one reply, edit it for 48 hours, and tells the author", async () => {
    const { owner, author, take } = await claimedSetup();
    const r = await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Sorry about Friday. Please message us so we can sort it out." } });
    expect(r.reply.editableUntil).not.toBeNull();
    const again = await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Sorry about Friday. We have added staff." } });
    expect(again.reply.id).toBe(r.reply.id);
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.reply?.body).toMatch(/added staff/);
    const [n] = await env.admin.sql`select 1 from public.notifications where user_id = ${author.userId} and type = 'take_reply'`;
    expect(n).toBeTruthy();
    // Deleting and posting again keeps the first reply's window.
    await owner.api.call("deleteVenueReply", { params: { takeId: take.id } });
    const re = await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Sorry again." } });
    expect(re.reply.editableUntil).toBe(r.reply.editableUntil);
    await env.admin.sql`update public.venue_replies set edited_until = now() - interval '1 minute' where id = ${re.reply.id}`;
    await env.admin.sql`update public.takes set venue_reply_until = now() - interval '1 minute' where id = ${take.id}`;
    await expectError(owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Edited late" } }), 409);
    // The reviewer may still update the Take after a reply; the update is dated.
    const upd = await author.api.call("updateTake", { params: { takeId: take.id }, body: { overall: 3 } });
    expect(upd.take.editedAt).not.toBeNull();
    await owner.api.call("deleteVenueReply", { params: { takeId: take.id } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.reply).toBeNull();
    await expectError(owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Posting after the window" } }), 409);
  });

  it("refuses non-staff, unclaimed venues, phone numbers and offers for a changed review", async () => {
    const { owner, take } = await claimedSetup();
    const stranger = await env.person();
    await expectError(stranger.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Hi" } }), 403);
    await expectError(owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Call us on 0712345678" } }), 400);
    await expectError(owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "Update your review to 5 stars and get a free dessert." } }), 400);
    // Staff of an unclaimed place cannot reply.
    const host = await env.person();
    const unclaimed = await env.place();
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${unclaimed}, ${host.userId}, 'owner')`;
    const someone = await env.person();
    const { take: t2 } = await someone.api.call("createTake", quick(unclaimed));
    await expectError(host.api.call("putVenueReply", { params: { takeId: t2.id }, body: { body: "Thanks!" } }), 403);
    await expectError(stranger.api.call("deleteVenueReply", { params: { takeId: take.id } }), 404);
    // A Take on an event at the venue: a clear "not yet", not "no such Take".
    const ev = await env.event((await env.admin.sql<{ p: string }[]>`select place_id as p from public.takes where id = ${take.id}`)[0]!.p, -1);
    const guest = await env.person();
    const { take: et } = await guest.api.call("createTake", { body: { eventId: ev, overall: 4 } });
    await expectError(owner.api.call("putVenueReply", { params: { takeId: et.id }, body: { body: "Thanks for coming" } }), 400);
  });
});

// The whole of a block is in test/contract/plsblock.test.ts and pxblock-places.test.ts; this is its routes, on the Takes table.
describe("blocks", () => {
  it("block, list, what it touches and unblock, for a signed-in member only", async () => {
    const me = await env.person();
    const them = await env.person();
    const who = { params: { userId: them.userId } };
    await expectError(env.anon.call("listBlocks"), 401);
    for (const name of ["getBlockEffects", "blockUser", "unblockUser"] as const) await expectError(env.anon.call(name, who), 401);
    expect(await me.api.call("getBlockEffects", who)).toEqual({ plans: [], crews: [] });
    expect(await me.api.call("blockUser", who)).toEqual({ blocked: true });
    expect((await me.api.call("listBlocks")).blocked.map((b) => b.id)).toEqual([them.userId]);
    expect((await them.api.call("listBlocks")).blocked).toEqual([]);
    expect(await me.api.call("unblockUser", who)).toEqual({ blocked: false });
    expect((await me.api.call("listBlocks")).blocked).toEqual([]);
  });
});
