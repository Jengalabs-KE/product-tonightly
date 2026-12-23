// pp46: Takes and comments with abusive or sexual words are hidden until a person checks them
// (Apple guideline 1.2). The server does the check, so no client can skip it. The words used below
// are on the list in services/trust/src/abuse.ts; the people and places are made up by the helpers.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectError, quick, takesEnv, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
let mo: Person;
let mo2: Person;
beforeAll(async () => {
  env = await takesEnv();
  mo = await env.staff("moderator");
  mo2 = await env.staff("moderator");
});
afterAll(async () => {
  await env.close();
});

const ABUSE = "The bouncer is an asshole";
const ABUSE_SWAPPED = "The bouncer is an @$$hole";

async function takeBy(text = "Decent food, slow service.") {
  const author = await env.person();
  const place = await env.place();
  const { take } = await author.api.call("createTake", quick(place, 2, { text }));
  return { author, place, take };
}

async function openReports(targetId: string) {
  const rows = await env.admin.sql<{ reason: string; category: string; detail: Record<string, unknown> }[]>`
    select reason, category, detail from public.reports where target_id = ${targetId} and status in ('open', 'reviewing') order by reason`;
  return rows;
}

async function queueItem(targetId: string) {
  const q = await mo.api.call("staffModerationQueue", { query: { limit: 200 } });
  return q.items.filter((i) => i.targetId === targetId);
}

describe("a Take with abusive or sexual words", () => {
  it("is hidden on create, with one report and one notice that gives the true reason", async () => {
    const { author, take } = await takeBy(ABUSE_SWAPPED);
    expect(take.status).toBe("hidden_pending");
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    const other = await env.person();
    await expectError(other.api.call("getTake", { params: { takeId: take.id } }), 404);

    const reports = await openReports(take.id);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ reason: "auto_abusive_text", category: "harm", detail: { found: "listed_words" } });
    // Neither the report nor the notice holds the words.
    expect(JSON.stringify(reports)).not.toMatch(/hole/i);

    const notices = (await author.api.call("listMyNotices")).notices.filter((n) => n.targetId === take.id);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ targetType: "take", auto: true, action: "hide", category: "harm", appeal: { state: "none", canAppeal: true } });
    expect(notices[0]!.message).not.toMatch(/phone/i);
    expect(notices[0]!.message).toMatch(/abusive or sexual words/);
    expect(notices[0]!.message).not.toMatch(/hole/i);
    const told = await env.admin.sql`select 1 from public.notifications where user_id = ${author.userId} and type = 'moderation_notice'`;
    expect(told).toHaveLength(1);

    const item = (await queueItem(take.id))[0]!;
    expect(item).toMatchObject({ source: "auto", reason: "auto_abusive_text", category: "harm" });
    expect(item.target?.flags).toContain("abusive_text");
  });

  it("is hidden on edit, and comes back at once when the author takes the words out", async () => {
    const { author, take } = await takeBy();
    const edited = await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: ABUSE } });
    expect(edited.take.status).toBe("hidden_pending");
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect(await openReports(take.id)).toHaveLength(1);
    expect((await author.api.call("listMyNotices")).notices.filter((n) => n.targetId === take.id)).toHaveLength(1);

    const fixed = await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "The bouncer was rude." } });
    expect(fixed.take.status).toBe("live");
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    expect(await openReports(take.id)).toHaveLength(0);
    expect((await author.api.call("listMyNotices")).notices[0]!.appeal.state).toBe("closed");
  });

  it("stays hidden after the words go when a moderator hid it", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Threat" } });
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: ABUSE } });
    // Held by a moderator: no automatic notice that would promise "edit it and it comes back".
    expect((await author.api.call("listMyNotices")).notices.filter((n) => n.auto)).toHaveLength(0);
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Fine." } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await author.api.call("listMyTakes")).takes.find((t) => t.id === take.id)!.status).toBe("hidden_pending");
  });

  it("is not put back when another report is dismissed; ruling on the words report does", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const spam = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    // Both reports are filed while the Take is live: nobody but the author can report a hidden one.
    // This one is of another kind, so dismissing the spam report leaves it open.
    const r2 = await env.person();
    const fake = (await r2.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: ABUSE } });
    const d = await mo.api.call("staffDecideReport", { params: { reportId: spam.id }, body: { version: await env.seen(spam.id), action: "dismiss", reason: "Not spam" } });
    expect(d.closedReports).toBe(1);
    expect((await openReports(take.id)).map((o) => o.reason)).toEqual(["auto_abusive_text", "fake"]);
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    // A restore through some other report does not publish it either.
    await mo.api.call("staffDecideReport", { params: { reportId: fake.id }, body: { version: await env.seen(fake.id), action: "restore", reason: "A real visit" } });
    expect((await openReports(take.id)).map((o) => o.reason)).toEqual(["auto_abusive_text"]);
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);

    const auto = (await queueItem(take.id)).find((i) => i.reason === "auto_abusive_text")!;
    await mo2.api.call("staffDecideReport", { params: { reportId: auto.reportId }, body: { version: await env.seen(auto.reportId), action: "dismiss", reason: "Quoting a sign, fine" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });

  it("a moderator's hide on the words report survives the author editing the words out", async () => {
    const { author, take } = await takeBy(ABUSE);
    const auto = (await queueItem(take.id)).find((i) => i.reason === "auto_abusive_text")!;
    await mo.api.call("staffDecideReport", { params: { reportId: auto.reportId }, body: { version: await env.seen(auto.reportId), action: "hide", reason: "Abuse confirmed" } });
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "The bouncer was rude." } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await author.api.call("listMyTakes")).takes.find((t) => t.id === take.id)!.status).toBe("hidden_pending");
    const [row] = await env.admin.sql<{ status: string; decision: string | null }[]>`
      select status, decision from public.reports where id = ${auto.reportId}`;
    expect(row!.status).not.toBe("dismissed");
    expect(row!.decision).not.toBe("author_edited");
  });

  it("an overturned appeal on the automatic hide puts it back; an upheld one keeps it hidden", async () => {
    const a = await takeBy(ABUSE);
    const na = (await a.author.api.call("listMyNotices")).notices.find((n) => n.targetId === a.take.id)!;
    await a.author.api.call("appealNotice", { params: { noticeId: na.id }, body: { text: "It is the name of a song" } });
    await mo.api.call("staffDecideAppeal", { params: { noticeId: na.id }, body: { outcome: "overturned", reason: "Fair" } });
    expect((await env.anon.call("getTake", { params: { takeId: a.take.id } })).take.status).toBe("live");

    const b = await takeBy(ABUSE);
    const nb = (await b.author.api.call("listMyNotices")).notices.find((n) => n.targetId === b.take.id)!;
    await b.author.api.call("appealNotice", { params: { noticeId: nb.id }, body: { text: "Please" } });
    await mo.api.call("staffDecideAppeal", { params: { noticeId: nb.id }, body: { outcome: "upheld", reason: "Abuse" } });
    await expectError(env.anon.call("getTake", { params: { takeId: b.take.id } }), 404);
  });
});

describe("a phone number and abusive words together", () => {
  it("stay hidden until both are cleared, with a notice for each", async () => {
    const { author, take } = await takeBy(`${ABUSE}, call him on 0712 345 678`);
    expect(take.status).toBe("hidden_pending");
    expect((await openReports(take.id)).map((o) => o.reason)).toEqual(["auto_abusive_text", "auto_phone_number"]);
    const notices = (await author.api.call("listMyNotices")).notices.filter((n) => n.targetId === take.id);
    expect(notices).toHaveLength(2);
    expect(notices.filter((n) => /phone number/.test(n.message))).toHaveLength(1);
    expect(notices.filter((n) => /abusive or sexual words/.test(n.message))).toHaveLength(1);

    // The number goes, the words stay: still hidden.
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: ABUSE } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await openReports(take.id)).map((o) => o.reason)).toEqual(["auto_abusive_text"]);
    const after = (await author.api.call("listMyNotices")).notices.filter((n) => n.targetId === take.id);
    expect(after.find((n) => /phone number/.test(n.message))!.appeal.state).toBe("closed");
    expect(after.find((n) => /abusive/.test(n.message))!.appeal.state).toBe("none");

    // The words go too: back at once.
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "The bouncer was rude." } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    expect(await openReports(take.id)).toHaveLength(0);
  });

  it("a moderator clearing one of the two leaves it hidden", async () => {
    const { take } = await takeBy(`${ABUSE}, call him on 0712 345 678`);
    const words = (await queueItem(take.id)).find((i) => i.reason === "auto_abusive_text")!;
    await mo.api.call("staffDecideReport", { params: { reportId: words.reportId }, body: { version: await env.seen(words.reportId), action: "restore", reason: "Fine in context" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    const phone = (await queueItem(take.id)).find((i) => i.reason === "auto_phone_number")!;
    await mo.api.call("staffDecideReport", { params: { reportId: phone.reportId }, body: { version: await env.seen(phone.reportId), action: "restore", reason: "A booking code, not a phone" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });
});

describe("comments with abusive or sexual words", () => {
  it("hold a comment and the author's reply, and tell nobody else", async () => {
    const { author, take } = await takeBy("Good food, friendly staff.");
    const a = await env.person();
    const held = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "You are a b1tch" } })).comment;
    expect(held.status).toBe("hidden_pending");
    expect((await env.anon.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(0);
    expect((await author.api.call("listTakeComments", { params: { takeId: take.id } })).comments).toHaveLength(0);
    const cn = (await a.api.call("listMyNotices")).notices.find((n) => n.targetId === held.id)!;
    expect(cn).toMatchObject({ targetType: "comment", auto: true });
    expect(cn.message).toMatch(/delete it and post it again/);
    expect(cn.message).not.toMatch(/phone/i);

    const ok = (await a.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Was it busy?" } })).comment;
    const reply = (await author.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Mind your business, slut", parentId: ok.id } })).comment;
    expect(reply.status).toBe("hidden_pending");
    expect((await env.anon.call("listTakeComments", { params: { takeId: take.id } })).comments.map((c) => c.id)).toEqual([ok.id]);

    // The Take author heard about the clean comment only; the commenter heard nothing about the reply.
    const notes = await env.admin.sql<{ userId: string; type: string; commentId: string }[]>`
      select user_id, type, payload ->> 'comment_id' as comment_id from public.notifications
       where payload ->> 'take_id' = ${take.id} order by created_at`;
    expect(notes).toEqual([{ userId: author.userId, type: "take_comment", commentId: ok.id }]);
    expect((await openReports(held.id)).map((o) => o.reason)).toEqual(["auto_abusive_text"]);
    expect((await openReports(reply.id)).map((o) => o.reason)).toEqual(["auto_abusive_text"]);
  });
});

describe("custom tags and dish names", () => {
  it("are refused with a plain 400 that does not repeat the words", async () => {
    const me = await env.person();
    const place = await env.place();
    const tag = await expectError(me.api.call("createTake", quick(place, 4, { customTags: ["wh0re house"] })), 400);
    expect(JSON.stringify(tag)).not.toMatch(/wh0re/i);
    const dish = await expectError(
      me.api.call("createTake", quick(place, 4, { photos: [{ path: `${me.userId}/plate-1.jpg`, dishTag: "Asshole wings" }] })),
      400,
    );
    expect(JSON.stringify(dish)).not.toMatch(/asshole/i);
    // Normal food and drink words pass.
    const { take } = await me.api.call("createTake", quick(place, 4, {
      text: "Sex on the beach and an assorted platter; breast of chicken was great. Would kill for these ribs.",
      customTags: ["Cocktail hour"],
      photos: [{ path: `${me.userId}/plate-2.jpg`, dishTag: "Breast of chicken" }],
    }));
    expect(take.status).toBe("live");
  });
});
