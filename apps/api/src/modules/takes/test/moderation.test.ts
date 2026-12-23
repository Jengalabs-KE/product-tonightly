import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectError, quick, takesEnv, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
let mo: Person;
let mo2: Person;
let founder: Person;
beforeAll(async () => {
  env = await takesEnv();
  mo = await env.staff("moderator");
  mo2 = await env.staff("moderator");
  founder = await env.staff("founder");
});
afterAll(async () => {
  await env.close();
});

async function takeBy(text = "Decent food, slow service.", place?: string) {
  const author = await env.person();
  const p = place ?? (await env.place());
  const { take } = await author.api.call("createTake", quick(p, 3, { text }));
  return { author, place: p, take };
}

async function queueItem(targetId: string) {
  const q = await mo.api.call("staffModerationQueue", { query: { limit: 200 } });
  return q.items.filter((i) => i.targetId === targetId);
}

describe("reports and the queue", () => {
  it("files a report with the due time for its category; reporting twice does not add another", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const a = await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat", note: "Threatens staff" } });
    const b = await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } });
    expect(b.report.id).toBe(a.report.id);
    const items = await queueItem(take.id);
    expect(items).toHaveLength(1);
    const it0 = items[0]!;
    expect(it0).toMatchObject({ category: "harm", source: "user", note: "Threatens staff", openReports: 1, canDecide: true });
    const created = Date.parse(it0.createdAt);
    expect(Date.parse(it0.dueBy) - created).toBeCloseTo(24 * 3_600_000, -4);
    expect(Date.parse(it0.firstLookBy!) - created).toBeCloseTo(3_600_000, -4);
    expect(it0.target).toMatchObject({ status: "live", text: "Decent food, slow service." });

    const other = await env.person();
    await other.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } });
    const both = await queueItem(take.id);
    expect(both.map((i) => i.category).sort()).toEqual(["fraud", "harm"]);
    const fraud = both.find((i) => i.category === "fraud")!;
    expect(Date.parse(fraud.dueBy) - Date.parse(fraud.createdAt)).toBeCloseTo(72 * 3_600_000, -4);
  });

  it("cannot report your own Take, or something you cannot see", async () => {
    const { author, take } = await takeBy();
    await expectError(author.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } }), 400);
    const r = await env.person();
    await expectError(r.api.call("createReport", { body: { targetType: "take", targetId: "00000000-0000-4000-8000-000000000001", reason: "spam" } }), 404);
  });

  it("hides at once a Take reported for personal data when it holds a phone number", async () => {
    const { take } = await takeBy("Lovely place.");
    await env.admin.sql`update public.takes set body = 'Ask for Kim, 0700 123 456' where id = ${take.id}`;
    const r = await env.person();
    await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "personal_data" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
  });

  it("is staff only", async () => {
    const someone = await env.person();
    await expectError(someone.api.call("staffModerationQueue"), 403);
    const curator = await env.staff("curator");
    await expectError(curator.api.call("staffModerationQueue"), 403);
  });
});

describe("decisions, notices and one appeal", () => {
  it("removes a fake Take: the author is told why, every open report closes, trust and the place page change", async () => {
    const place = await env.place();
    const { author, take } = await takeBy("Best place ever!!!", place);
    const [before] = await env.admin.sql<{ t: number }[]>`select trust_score as t from public.users where id = ${author.userId}`;
    const r1 = await env.person();
    const r2 = await env.person();
    const rep = (await r1.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    await r2.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } });
    const d = await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), alsoRead: await env.others(rep.id), action: "remove", reason: "Same text from 4 new accounts", category: "fraud" } });
    expect(d).toEqual({ reportId: rep.id, action: "remove", closedReports: 2 });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await author.api.call("listMyTakes")).takes[0]).toMatchObject({ id: take.id, status: "removed" });
    const n = (await author.api.call("listMyNotices")).notices;
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ action: "remove", category: "fraud", auto: false, appeal: { state: "none", canAppeal: true } });
    expect(n[0]!.message).toMatch(/removed your Take.*fake or paid for.*appeal once/);
    expect(n[0]!.message).not.toMatch(new RegExp(r1.userId));
    const [after] = await env.admin.sql<{ t: number }[]>`select trust_score as t from public.users where id = ${author.userId}`;
    expect(Number(after!.t)).toBeLessThan(Number(before!.t));
    const ratings = await env.anon.call("getPlaceRatings", { params: { placeId: place } });
    expect(ratings.removedForRules).toBe(1);
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "again" } }), 409);
    // A removed Take cannot be edited back.
    await expectError(author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "edited" } }), 409);
  });

  it("allows one appeal, judged by another moderator; overturning puts the Take back", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "off_topic" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Not about the place" } });
    const notice = (await author.api.call("listMyNotices")).notices[0]!;
    const appealed = await author.api.call("appealNotice", { params: { noticeId: notice.id }, body: { text: "It is about the food there." } });
    expect(appealed.notice.appeal).toMatchObject({ state: "requested", canAppeal: false, text: "It is about the food there." });
    await expectError(author.api.call("appealNotice", { params: { noticeId: notice.id }, body: { text: "Again please" } }), 409);
    const queue = await mo2.api.call("staffAppeals");
    const item = queue.items.find((i) => i.notice.id === notice.id)!;
    expect(item.decidedBy).toBe(mo.userId);
    await expectError(mo.api.call("staffDecideAppeal", { params: { noticeId: notice.id }, body: { outcome: "overturned", reason: "my own call" } }), 403);
    const out = await mo2.api.call("staffDecideAppeal", { params: { noticeId: notice.id }, body: { outcome: "overturned", reason: "It is about the food" } });
    expect(out.notice.appeal.state).toBe("overturned");
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    const [rp] = await env.admin.sql<{ a: string }[]>`select appeal_state as a from public.reports where id = ${rep.id}`;
    expect(rp!.a).toBe("overturned");
    const told = await env.admin.sql`select 1 from public.notifications where user_id = ${author.userId} and type = 'moderation_appeal'`;
    expect(told).toHaveLength(1);
  });

  it("an upheld appeal keeps the decision; appeals close after 30 days", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "hate" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Slur in text" } });
    const notice = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: notice.id }, body: { text: "Please look again" } });
    const out = await founder.api.call("staffDecideAppeal", { params: { noticeId: notice.id }, body: { outcome: "upheld", reason: "Clear slur" } });
    expect(out.notice.appeal.state).toBe("upheld");
    expect((await author.api.call("listMyTakes")).takes.find((t) => t.id === take.id)?.status).toBe("removed");

    const late = await takeBy();
    const rep2 = (await r.api.call("createReport", { body: { targetType: "take", targetId: late.take.id, reason: "spam" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "hide", reason: "Spam link" } });
    const n2 = (await late.author.api.call("listMyNotices")).notices[0]!;
    await env.admin.sql`update public.moderation_notices set appeal_until = now() - interval '1 minute' where id = ${n2.id}`;
    await expectError(late.author.api.call("appealNotice", { params: { noticeId: n2.id }, body: { text: "Too late?" } }), 409);
  });

  it("dismissing the automatic hide of a Take with no phone number in it brings it back", async () => {
    const { author, take } = await takeBy("The table number was 0712 000 111 apparently");
    expect((await author.api.call("listMyTakes")).takes[0]!.status).toBe("hidden_pending");
    const item = (await queueItem(take.id))[0]!;
    expect(item).toMatchObject({ source: "auto", reason: "auto_phone_number", category: "harm" });
    expect(item.target?.flags).toContain("phone_number");
    await mo.api.call("staffDecideReport", { params: { reportId: item.reportId }, body: { version: await env.seen(item.reportId), action: "dismiss", reason: "A table code, not a phone" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    // The automatic notice needs no appeal any more.
    const n = (await author.api.call("listMyNotices")).notices[0]!;
    expect(n).toMatchObject({ auto: true, appeal: { state: "closed", canAppeal: false } });
  });

  it("leaves legal notices to the founder, and a moderator's own posts to someone else", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "legal" } })).report;
    expect((await queueItem(take.id))[0]!.canDecide).toBe(false);
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Legal notice" } }), 403);
    await founder.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Pending the adviser" } });

    const own = await mo.api.call("createTake", quick(await env.place(), 4));
    const rep2 = (await r.api.call("createReport", { body: { targetType: "take", targetId: own.take.id, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "dismiss", reason: "Mine is fine" } }), 403);
    await mo2.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "dismiss", reason: "Not spam" } });
  });

  it("checks that the action fits the item", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "suspend", reason: "wrong tool" } }), 400);
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "restore", reason: "not hidden" } }), 409);
  });

  it("suspends an account (a staff account only by the founder) and removes a venue reply", async () => {
    const bad = await env.person();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "user", targetId: bad.userId, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "suspend", reason: "Threats in comments" } });
    await expectError(bad.api.call("listMyTakes"), 403);
    const [u] = await env.admin.sql<{ status: string; trust: number }[]>`select status, trust_score as trust from public.users where id = ${bad.userId}`;
    expect(u).toMatchObject({ status: "suspended" });
    expect(Number(u!.trust)).toBe(0);

    const staffer = await env.staff("curator");
    const rep2 = (await r.api.call("createReport", { body: { targetType: "user", targetId: staffer.userId, reason: "other" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "suspend", reason: "x x x" } }), 403);

    const owner = await env.person();
    const place = await env.place({ claimedBy: owner.userId });
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place}, ${owner.userId}, 'owner')`;
    const { take } = await takeBy("Rude bouncer.", place);
    const reply = (await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "This reviewer is lying and everyone knows them." } })).reply;
    const rep3 = (await r.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "harm" as never } }).catch(() => null));
    expect(rep3).toBeNull(); // "harm" is a category, not a reason
    const rep4 = (await r.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "personal_data" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep4.id }, body: { version: await env.seen(rep4.id), action: "remove", reason: "Targets the guest" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.reply).toBeNull();
    expect((await owner.api.call("listMyNotices")).notices[0]).toMatchObject({ targetType: "reply", action: "remove" });
  });

  it("tells the author when a decision is made in the admin console straight in the database (B21's path)", async () => {
    const { author, take } = await takeBy();
    const [ma] = await env.admin.sql<{ id: string }[]>`
      insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
      values ('takes', ${take.id}, 'remove', 'console', ${mo.userId}) returning id`;
    const n = (await author.api.call("listMyNotices")).notices;
    expect(n[0]).toMatchObject({ targetId: take.id, action: "remove" });
    const [sent] = await env.admin.sql<{ s: boolean }[]>`select notice_sent as s from public.moderation_actions where id = ${ma!.id}`;
    expect(sent!.s).toBe(true);
  });
});

describe("fake-review patterns", () => {
  it("queues Takes from two accounts on one device, and copied text, without hiding them", async () => {
    const place = await env.place();
    const a = await env.person({ deviceId: "shared-device-1" });
    const b = await env.person({ deviceId: "shared-device-1" });
    await a.api.call("createTake", quick(place, 5));
    const { take } = await b.api.call("createTake", quick(place, 5));
    expect(take.status).toBe("live");
    const item = (await queueItem(take.id)).find((i) => i.source === "pattern")!;
    expect(item).toMatchObject({ category: "fraud", reason: "pattern" });
    expect(item.target?.flags).toContain("shared_device");

    const text = "Absolutely the best grill in Nairobi, the staff are amazing and the prices are fair, highly recommend to all";
    const c = await env.person();
    const d = await env.person();
    await c.api.call("createTake", quick(await env.place(), 5, { text }));
    const copy = (await d.api.call("createTake", quick(await env.place(), 5, { text }))).take;
    expect((await queueItem(copy.id)).find((i) => i.source === "pattern")?.target?.flags).toContain("duplicate_text");
  });

  it("files a safety report for the team to check quickly, and keeps the Take live", async () => {
    const author = await env.person();
    const { take } = await author.api.call("createTake", quick(await env.place(), 1.5, { text: "Felt unsafe leaving at 2am.", isSafetyReport: true }));
    expect(take).toMatchObject({ isSafetyReport: true, status: "live" });
    const item = (await queueItem(take.id))[0]!;
    expect(item).toMatchObject({ category: "safety", reason: "safety_report" });
  });
});

describe("custom tags", () => {
  it("waits for 10 different people and a moderator's yes, then joins the shared list", async () => {
    const people = await Promise.all(Array.from({ length: 10 }, () => env.person()));
    const label = `Mutura spot ${Array.from({ length: 5 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("")}`;
    const ids: string[] = [];
    for (const [i, p] of people.entries()) {
      const { take } = await p.api.call("createTake", quick(await env.place(), 4, { customTags: [label] }));
      ids.push(take.id);
      if (i === 8) {
        const t = (await mo.api.call("staffPendingTags")).tags.find((x) => x.label === label)!;
        expect(t).toMatchObject({ users: 9, ready: false });
        await expectError(mo.api.call("staffDecideTag", { params: { tagId: t.id }, body: { decision: "approve" } }), 409);
      }
    }
    const t = (await mo.api.call("staffPendingTags")).tags.find((x) => x.label === label)!;
    expect(t).toMatchObject({ users: 10, ready: true });
    const d = await mo.api.call("staffDecideTag", { params: { tagId: t.id }, body: { decision: "approve", group: "city_food" } });
    expect(d).toMatchObject({ status: "shared", takesUpdated: 10 });
    const take = (await env.anon.call("getTake", { params: { takeId: ids[0]! } })).take;
    expect(take.tags).toContain(t.slug);
    expect(take.customTags).not.toContain(t.slug);
    expect((await env.anon.call("listTags")).groups.find((g) => g.group === "city_food")?.tags.map((x) => x.slug)).toContain(t.slug);
  });

  it("drops a rejected tag from Takes and refuses it next time; refuses contact details as tags", async () => {
    const p = await env.person();
    const label = `Odd tag ${Array.from({ length: 5 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("")}`;
    const { take } = await p.api.call("createTake", quick(await env.place(), 4, { customTags: [label] }));
    const t = (await mo.api.call("staffPendingTags")).tags.find((x) => x.label === label)!;
    await mo.api.call("staffDecideTag", { params: { tagId: t.id }, body: { decision: "reject" } });
    expect((await p.api.call("getTake", { params: { takeId: take.id } })).take.customTags).toEqual([]);
    const q = await env.person();
    await expectError(q.api.call("createTake", quick(await env.place(), 4, { customTags: [label] })), 400);
    await expectError(q.api.call("createTake", quick(await env.place(), 4, { customTags: ["call 0712 345"] })), 400);
    // A typed tag that matches a shared one counts as that tag.
    const { take: t2 } = await q.api.call("createTake", quick(await env.place(), 4, { customTags: ["Rooftop"] }));
    expect(t2.tags).toEqual(["rooftop"]);
  });
});

describe("round 1 review: decisions settle only what they decide", () => {
  it("a dismissal closes only reports of its kind and never brings back a phone number", async () => {
    const { author, take } = await takeBy();
    const a = await env.person();
    const b = await env.person();
    const spam = (await a.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await b.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "legal" } });
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Call me on 0712 345 678" } });
    const d = await mo.api.call("staffDecideReport", { params: { reportId: spam.id }, body: { version: await env.seen(spam.id), alsoRead: await env.others(spam.id), action: "dismiss", reason: "Not spam" } });
    expect(d.closedReports).toBe(1);
    const open = await env.admin.sql<{ reason: string }[]>`
      select reason from public.reports where target_id = ${take.id} and status in ('open', 'reviewing') order by reason`;
    expect(open.map((o) => o.reason)).toEqual(["auto_phone_number", "legal"]);
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
  });

  it("a removal settles every report except legal and safety ones", async () => {
    const author = await env.person();
    const { take } = await author.api.call("createTake", quick(await env.place(), 1, { text: "Felt unsafe.", isSafetyReport: true }));
    const a = await env.person();
    const b = await env.person();
    const fake = (await a.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    await b.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } });
    const d = await mo.api.call("staffDecideReport", { params: { reportId: fake.id }, body: { version: await env.seen(fake.id), alsoRead: await env.others(fake.id), action: "remove", reason: "Fake" } });
    expect(d.closedReports).toBe(2);
    const open = await env.admin.sql<{ reason: string }[]>`select reason from public.reports where target_id = ${take.id} and status = 'open'`;
    expect(open.map((o) => o.reason)).toEqual(["safety_report"]);
  });

  it("a moderator cannot turn a legal report into something they may decide", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "legal" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "spam really", category: "spam" } }), 403);
    // Nor turn another report into a legal one.
    const rep2 = (await r.api.call("createReport", { body: { targetType: "user", targetId: (await env.person()).userId, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "warn", reason: "legal", category: "legal" } }), 403);
  });

  it("closes reports on an item that is gone, by dismissing them", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    await author.api.call("deleteTake", { params: { takeId: take.id } });
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "gone" } }), 410);
    expect((await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "dismiss", reason: "Author deleted it" } })).closedReports).toBe(1);
    expect(await queueItem(take.id)).toHaveLength(0);
  });

  it("keeps a removed Take on record: the author cannot delete it", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Paid review", category: "fraud" } });
    await expectError(author.api.call("deleteTake", { params: { takeId: take.id } }), 409);
  });

  it("a suspended person can still read why and appeal once", async () => {
    const bad = await env.person();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "user", targetId: bad.userId, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "suspend", reason: "Threats" } });
    const n = (await bad.api.call("listMyNotices")).notices[0]!;
    expect(n).toMatchObject({ targetType: "user", action: "suspend" });
    await bad.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "It was a joke between friends" } });
    await expectError(bad.api.call("listMyTakes"), 403);
    // Lifting a staff account's suspension is the founder's call; this one is not staff.
    await mo2.api.call("staffDecideAppeal", { params: { noticeId: n.id }, body: { outcome: "overturned", reason: "Context checked" } });
    expect((await bad.api.call("listMyTakes")).takes).toEqual([]);
  });

  it("a later removal supersedes an earlier hide and its appeal", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "off_topic" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Off topic" } });
    const hideNotice = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: hideNotice.id }, body: { text: "It is on topic" } });
    // A pattern flag on the hidden Take, then a removal for fraud.
    const [rep2] = await env.admin.sql<{ id: string }[]>`
      insert into public.reports (target_table, target_id, reason, category, source, due_by)
      values ('takes', ${take.id}, 'pattern', 'fraud', 'pattern', now() + interval '72 hours') returning id`;
    await mo.api.call("staffDecideReport", { params: { reportId: rep2!.id }, body: { version: await env.seen(rep2!.id), action: "remove", reason: "Fake", category: "fraud" } });
    // The removal supersedes the hide: its appeal closes, and the author may appeal the removal instead.
    await expectError(mo2.api.call("staffDecideAppeal", { params: { noticeId: hideNotice.id }, body: { outcome: "overturned", reason: "Was on topic" } }), 409);
    const notes = (await author.api.call("listMyNotices")).notices;
    expect(notes.find((n) => n.id === hideNotice.id)?.appeal.state).toBe("closed");
    expect((await author.api.call("listMyTakes")).takes.find((t) => t.id === take.id)?.status).toBe("removed");
    const fraud = notes.find((n) => n.category === "fraud")!;
    expect(fraud.appeal).toMatchObject({ state: "none", canAppeal: true });
  });

  it("an appeal on a decision made in the admin console reaches its report", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    // What B21's admin_report_decide does: close the report, then record the action.
    await env.admin.sql`update public.reports set status = 'actioned', decided_by = ${mo.userId}, decision = 'hide' where id = ${rep.id}`;
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${take.id}`;
    await env.admin.sql`insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
                        values ('takes', ${take.id}, 'hide', 'console', ${mo.userId})`;
    const n = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "Not spam" } });
    const [row] = await env.admin.sql<{ a: string }[]>`select appeal_state as a from public.reports where id = ${rep.id}`;
    expect(row!.a).toBe("requested");
  });

  it("a report again with a more urgent reason moves up; never shows who decided to the author", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const a = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    const b = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    expect(b.id).toBe(a.id);
    const item = (await queueItem(take.id))[0]!;
    expect(item).toMatchObject({ reason: "threat", category: "harm", firstLookMissed: false, overdue: false });
    await mo.api.call("staffDecideReport", { params: { reportId: a.id }, body: { version: await env.seen(a.id), action: "hide", reason: "Threat" } });
    const n = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "No threat" } });
    await mo2.api.call("staffDecideAppeal", { params: { noticeId: n.id }, body: { outcome: "upheld", reason: "Is a threat" } });
    const exp = await env.admin.sql<{ e: { tables: Record<string, unknown> } }[]>`select private.export_user_data(${author.userId}) as e`;
    const text = JSON.stringify(exp[0]!.e.tables);
    expect(text).not.toContain(mo.userId);
    expect(text).not.toContain(mo2.userId);
    expect((await author.api.call("listMyNotices")).notices[0]!.appeal.state).toBe("upheld");
  });
});

describe("round 2 review", () => {
  it("an overturned appeal never publishes a phone number nobody ruled on", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Call him on 0712 345 678" } });
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Threat" } });
    const n = (await author.api.call("listMyNotices")).notices.find((x) => !x.auto)!;
    await author.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "Not a threat" } });
    await mo2.api.call("staffDecideAppeal", { params: { noticeId: n.id }, body: { outcome: "overturned", reason: "Not a threat" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await queueItem(take.id)).map((i) => i.reason)).toEqual(["auto_phone_number"]);
  });

  it("a restore never publishes a phone number either, unless the phone report itself is ruled on", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const spam = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Book via 0712 345 678" } });
    await mo.api.call("staffDecideReport", { params: { reportId: spam.id }, body: { version: await env.seen(spam.id), action: "restore", reason: "Not spam" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    const auto = (await queueItem(take.id)).find((i) => i.reason === "auto_phone_number")!;
    await mo2.api.call("staffDecideReport", { params: { reportId: auto.reportId }, body: { version: await env.seen(auto.reportId), action: "restore", reason: "A booking code, not a phone" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });

  it("a hide keeps the case in the queue until it is decided, and the author cannot delete it meanwhile", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    const d = await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Looks paid for", category: "fraud" } });
    expect(d.closedReports).toBe(0);
    const items = await queueItem(take.id);
    expect(items).toHaveLength(1);
    expect(items[0]!.target?.status).toBe("hidden_pending");
    await expectError(author.api.call("deleteTake", { params: { takeId: take.id } }), 409);
    const fin = await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Confirmed paid", category: "fraud" } });
    expect(fin.closedReports).toBe(1);
    expect(await queueItem(take.id)).toHaveLength(0);
    // An automatically hidden Take can still be deleted by its author.
    const { author: a2, take: t2 } = await takeBy("Ring 0712 000 222 for tables");
    await a2.api.call("deleteTake", { params: { takeId: t2.id } });
  });

  it("dismissing a report on a deleted item leaves legal and safety reports open", async () => {
    const author = await env.person();
    const { take } = await author.api.call("createTake", quick(await env.place(), 1, { text: "Unsafe door staff.", isSafetyReport: true }));
    const a = await env.person();
    const b = await env.person();
    const spam = (await a.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await b.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "legal" } });
    await author.api.call("deleteTake", { params: { takeId: take.id } });
    expect((await mo.api.call("staffDecideReport", { params: { reportId: spam.id }, body: { version: await env.seen(spam.id), alsoRead: await env.others(spam.id), action: "dismiss", reason: "Gone" } })).closedReports).toBe(1);
    const open = await env.admin.sql<{ reason: string }[]>`select reason from public.reports where target_id = ${take.id} and status = 'open' order by reason`;
    expect(open.map((o) => o.reason)).toEqual(["legal", "safety_report"]);
  });

  it("a moderator cannot decide a report they filed", async () => {
    const { take } = await takeBy();
    const rep = (await mo.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "My own report" } }), 403);
    await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "dismiss", reason: "Not spam" } });
  });
});

describe("round 3 review", () => {
  it("dismissing the report behind a moderator's hide brings the Take back", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Looks like a threat" } });
    await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "dismiss", reason: "Not a threat after all" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    expect((await author.api.call("listMyNotices")).notices.every((n) => n.appeal.state === "closed")).toBe(true);
  });

  it("after a hide and a dismissal, editing the number out of an auto-hidden Take brings it back", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Call 0712 345 678" } });
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Threat?" } });
    await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "dismiss", reason: "No threat" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "No number now." } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });

  it("keeps removed comments and venue replies on the trust record", async () => {
    const { take } = await takeBy();
    const commenter = await env.person();
    const r = await env.person();
    const c = (await commenter.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Some slur here" } })).comment;
    const rep = (await r.api.call("createReport", { body: { targetType: "comment", targetId: c.id, reason: "hate" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Slur" } });
    await expectError(commenter.api.call("deleteTakeComment", { params: { takeId: take.id, commentId: c.id } }), 409);
    const trust = async (id: string) => Number((await env.admin.sql<{ t: number }[]>`select trust_score as t from public.users where id = ${id}`)[0]!.t);
    expect(await trust(commenter.userId)).toBeLessThan(0.5);
    // Even if the row goes (an account purge, a console delete), the decision keeps its author.
    await env.admin.sql`delete from public.take_comments where id = ${c.id}`;
    const { runTakesNightly } = await import("../index");
    await runTakesNightly(env.deps);
    expect(await trust(commenter.userId)).toBeLessThan(0.5);

    const owner = await env.person();
    const place = await env.place({ claimedBy: owner.userId });
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place}, ${owner.userId}, 'owner')`;
    const { take: t2 } = await takeBy("Bad night.", place);
    const reply = (await owner.api.call("putVenueReply", { params: { takeId: t2.id }, body: { body: "You people are vermin." } })).reply;
    const rep2 = (await r.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "hate" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { version: await env.seen(rep2.id), action: "remove", reason: "Hate" } });
    expect(await trust(owner.userId)).toBeLessThan(0.5);
  });

  it("small rules: no hide on a removed Take; a restore that cannot publish tells the author; reporters do not judge appeals; lifting a suspension restores trust at once", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const a = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } })).report;
    const b = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "legal" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: a.id }, body: { version: await env.seen(a.id), action: "remove", reason: "Fake", category: "fraud" } });
    await expectError(founder.api.call("staffDecideReport", { params: { reportId: b.id }, body: { version: await env.seen(b.id), action: "hide", reason: "Legal" } }), 409);

    const s2 = await takeBy();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: s2.take.id, reason: "spam" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Spam?" } });
    await env.admin.sql`update public.takes set body = 'Ring 0712 345 678' where id = ${s2.take.id}`;
    await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "restore", reason: "Not spam" } });
    const notes = (await s2.author.api.call("listMyNotices")).notices;
    expect(notes.find((n) => n.auto)?.appeal.state).toBe("none");
    await expectError(env.anon.call("getTake", { params: { takeId: s2.take.id } }), 404);

    const s3 = await takeBy();
    const rep3 = (await mo2.api.call("createReport", { body: { targetType: "take", targetId: s3.take.id, reason: "spam" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep3.id }, body: { version: await env.seen(rep3.id), action: "hide", reason: "Spam" } });
    const n3 = (await s3.author.api.call("listMyNotices")).notices[0]!;
    await s3.author.api.call("appealNotice", { params: { noticeId: n3.id }, body: { text: "Not spam" } });
    await expectError(mo2.api.call("staffDecideAppeal", { params: { noticeId: n3.id }, body: { outcome: "overturned", reason: "x x x" } }), 403);

    const bad = await env.person();
    const rs = (await r.api.call("createReport", { body: { targetType: "user", targetId: bad.userId, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rs.id }, body: { version: await env.seen(rs.id), action: "suspend", reason: "Threats" } });
    const rs2 = (await (await env.person()).api.call("createReport", { body: { targetType: "user", targetId: bad.userId, reason: "other" } })).report;
    await mo2.api.call("staffDecideReport", { params: { reportId: rs2.id }, body: { version: await env.seen(rs2.id), action: "restore", reason: "Lifted" } });
    const [u] = await env.admin.sql<{ t: number; s: string }[]>`select trust_score as t, status as s from public.users where id = ${bad.userId}`;
    expect(u!.s).toBe("active");
    expect(Number(u!.t)).toBeGreaterThan(0);
    void author;
  });
});

describe("pxrep: a decision only settles the words staff read", () => {
  const report = (who: Person, id: string, reason: "spam" | "safety", note?: string) =>
    who.api.call("createReport", { body: { targetType: "take", targetId: id, reason, ...(note ? { note } : {}) } });
  const state = (takeId: string) => env.admin.sql<{ reason: string; status: string; note: string | null }[]>`
    select reason, status, note from public.reports where target_id = ${takeId} order by created_at`;
  type Shown = { reportId: string; version: string };
  /** `others`: the other reports on the item that were on screen. */
  const decide = (item: Shown, action: "dismiss" | "remove" | "hide", others: Shown[] = []) =>
    mo.api.call("staffDecideReport", {
      params: { reportId: item.reportId },
      body: { version: item.version, action, reason: "Read it", alsoRead: others.map((o) => ({ reportId: o.reportId, version: o.version })) },
    });

  it("refuses a decision when a safety concern was added after the queue was read", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    await report(r, take.id, "spam");
    const [item] = await queueItem(take.id);
    await report(r, take.id, "safety", "Drinks are being spiked");
    for (const action of ["dismiss", "hide", "remove"] as const) await expectError(decide(item!, action), 409);
    expect(await state(take.id)).toEqual([{ reason: "safety", status: "open", note: "Drinks are being spiked\nAlso: spam" }]);
    // Read again, it can be decided.
    await decide((await queueItem(take.id))[0]!, "dismiss");
    expect((await state(take.id))[0]!.status).toBe("dismissed");
    // The next concern from the same person is a new report.
    await report(r, take.id, "safety", "It happened again");
    expect((await state(take.id)).map((x) => x.status)).toEqual(["dismissed", "open"]);
  });

  it("leaves open another person's report that came in after the queue was read", async () => {
    for (const action of ["dismiss", "remove"] as const) {
      const { take } = await takeBy();
      await report(await env.person(), take.id, "safety", "The stairs are broken");
      await report(await env.person(), take.id, "safety", "No light on the stairs");
      const [item, ...others] = await queueItem(take.id);
      await report(await env.person(), take.id, "safety", "Drinks are being spiked");
      expect((await decide(item!, action, others)).closedReports).toBe(2);
      expect((await state(take.id)).map((x) => x.status === "open")).toEqual([false, false, true]);
    }
  });

  it("never settles another person's words that were still being saved when the queue was read", async () => {
    for (const action of ["dismiss", "hide", "remove"] as const) {
      const { take } = await takeBy();
      await report(await env.person(), take.id, "safety", "The stairs are broken");
      const { report: second } = await report(await env.person(), take.id, "safety", "No light on the stairs");
      let items!: Awaited<ReturnType<typeof queueItem>>;
      await env.admin.sql.begin(async (tx) => {
        await tx`update public.reports set note = note || E'\nAlso: safety: Drinks are being spiked' where id = ${second.id}`;
        await tx`insert into public.reports (reporter_id, target_table, target_id, reason, category, source, note, due_by)
                 values (${(await env.person()).userId}, 'takes', ${take.id}, 'safety', 'safety', 'user', 'A fight outside', now() + interval '24 hours')`;
        items = await queueItem(take.id);
      });
      expect(items.map((i) => i.note)).toEqual(["The stairs are broken", "No light on the stairs"]);
      expect((await decide(items[0]!, action, items.slice(1))).closedReports).toBe(action === "hide" ? 0 : 1);
      const after = await env.admin.sql<{ note: string; status: string }[]>`select note, status from public.reports where target_id = ${take.id}`;
      expect(Object.fromEntries(after.map((x) => [x.note.split("\n").at(-1), x.status])), action).toEqual({
        "The stairs are broken": action === "dismiss" ? "dismissed" : action === "hide" ? "reviewing" : "actioned",
        "Also: safety: Drinks are being spiked": "open",
        "A fight outside": "open",
      });
    }
  });

  it("never settles a report that staff did not have on screen", async () => {
    const { take } = await takeBy();
    await report(await env.person(), take.id, "spam", "Same text everywhere");
    await report(await env.person(), take.id, "safety", "Drinks are being spiked");
    // The queue filtered to spam shows one of the two.
    const q = await mo.api.call("staffModerationQueue", { query: { limit: 200, category: "spam" } });
    const item = q.items.find((i) => i.targetId === take.id)!;
    expect(item.openReports).toBe(2);
    expect((await decide(item, "remove")).closedReports).toBe(1);
    expect((await state(take.id)).map((x) => [x.reason, x.status])).toEqual([["spam", "actioned"], ["safety", "open"]]);
  });

  it("settles only listed reports on the same item", async () => {
    const { take } = await takeBy();
    const { take: other } = await takeBy();
    await report(await env.person(), take.id, "spam");
    await report(await env.person(), other.id, "spam");
    const [item] = await queueItem(take.id);
    expect((await decide(item!, "remove", await queueItem(other.id))).closedReports).toBe(1);
    expect((await state(other.id))[0]!.status).toBe("open");
  });

  it("closes a gone item's reports only when they were on screen", async () => {
    const { author, take } = await takeBy();
    await report(await env.person(), take.id, "spam");
    await report(await env.person(), take.id, "safety", "Drinks are being spiked");
    await author.api.call("deleteTake", { params: { takeId: take.id } });
    const items = await queueItem(take.id);
    const spam = items.find((i) => i.reason === "spam")!;
    expect((await decide(spam, "dismiss")).closedReports).toBe(1);
    expect((await state(take.id)).map((x) => [x.reason, x.status])).toEqual([["spam", "dismissed"], ["safety", "open"]]);
  });
});

describe("verification pass after round 3", () => {
  /** What B21's admin_report_decide does for a hide: close the report as actioned, hide, record the action. */
  async function consoleHide(reportId: string, takeId: string) {
    await env.admin.sql`update public.reports set status = 'actioned', decided_by = ${mo.userId}, decision = 'hide' where id = ${reportId}`;
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${takeId}`;
    await env.admin.sql`insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
                        values ('takes', ${takeId}, 'hide', 'console', ${mo.userId})`;
  }

  it("a console hide holds: dismissing another report, or editing a number out, does not undo it", async () => {
    const { author, take } = await takeBy();
    const a = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    const b = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await consoleHide(a.id, take.id);
    await mo2.api.call("staffDecideReport", { params: { reportId: b.id }, body: { version: await env.seen(b.id), action: "dismiss", reason: "Not spam" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);

    const t2 = await takeBy();
    const a2 = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: t2.take.id, reason: "threat" } })).report;
    await t2.author.api.call("updateTake", { params: { takeId: t2.take.id }, body: { text: "Call 0712 345 678" } });
    await consoleHide(a2.id, t2.take.id);
    await t2.author.api.call("updateTake", { params: { takeId: t2.take.id }, body: { text: "No number." } });
    await expectError(env.anon.call("getTake", { params: { takeId: t2.take.id } }), 404);
    void author;
  });

  it("a removal also closes the superseded hide's appeal on its reports", async () => {
    const { author, take } = await takeBy();
    const rep = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "off_topic" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "hide", reason: "Off topic" } });
    const n = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "On topic" } });
    expect((await env.admin.sql<{ a: string }[]>`select appeal_state as a from public.reports where id = ${rep.id}`)[0]!.a).toBe("requested");
    await mo2.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Fake", category: "fraud" } });
    expect((await env.admin.sql<{ a: string }[]>`select appeal_state as a from public.reports where id = ${rep.id}`)[0]!.a).toBe("none");
  });

  it("an upheld automatic hide gets no second appeal when another report is dismissed", async () => {
    const { author, take } = await takeBy();
    const spam = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Call 0712 345 678" } });
    const auto = (await author.api.call("listMyNotices")).notices.find((x) => x.auto)!;
    await author.api.call("appealNotice", { params: { noticeId: auto.id }, body: { text: "Not a number" } });
    await mo.api.call("staffDecideAppeal", { params: { noticeId: auto.id }, body: { outcome: "upheld", reason: "It is a number" } });
    await mo2.api.call("staffDecideReport", { params: { reportId: spam.id }, body: { version: await env.seen(spam.id), action: "dismiss", reason: "Not spam" } });
    const notices = (await author.api.call("listMyNotices")).notices;
    expect(notices.filter((x) => x.appeal.canAppeal)).toEqual([]);
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
  });

  it("a comment cannot be deleted while a reply under it is removed", async () => {
    const { author, take } = await takeBy();
    const commenter = await env.person();
    const c = (await commenter.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Was it busy?" } })).comment;
    const reply = (await author.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "You lot are idiots", parentId: c.id } })).comment;
    const rep = (await commenter.api.call("createReport", { body: { targetType: "comment", targetId: reply.id, reason: "hate" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { version: await env.seen(rep.id), action: "remove", reason: "Insult" } });
    await expectError(commenter.api.call("deleteTakeComment", { params: { takeId: take.id, commentId: c.id } }), 409);
  });
});

describe("second verification pass", () => {
  it("a later write to an old decided report does not bring its hold back", async () => {
    const { author, take } = await takeBy();
    const reporterA = await env.person();
    const a = (await reporterA.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "threat" } })).report;
    const b = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    // Console-style hide on A, then a restore through B.
    await env.admin.sql`update public.reports set status = 'actioned', decided_by = ${mo.userId}, decision = 'hide' where id = ${a.id}`;
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${take.id}`;
    await env.admin.sql`insert into public.moderation_actions (target_table, target_id, action, reason, staff_id) values ('takes', ${take.id}, 'hide', 'console', ${mo.userId})`;
    await mo2.api.call("staffDecideReport", { params: { reportId: b.id }, body: { version: await env.seen(b.id), action: "restore", reason: "Fine after all" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    // The reporter deletes their account: the old report is written to again.
    await env.admin.sql`select private.delete_account(${reporterA.userId}, false)`;
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Call 0712 345 678" } });
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "No number." } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });

  it("a commenter can delete their comment after the automatic hide on it is upheld", async () => {
    const { take } = await takeBy();
    const c = await env.person();
    const cm = (await c.api.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Call me 0712 345 678" } })).comment;
    const n = (await c.api.call("listMyNotices")).notices.find((x) => x.auto)!;
    await c.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "Not a number" } });
    await mo.api.call("staffDecideAppeal", { params: { noticeId: n.id }, body: { outcome: "upheld", reason: "It is" } });
    await c.api.call("deleteTakeComment", { params: { takeId: take.id, commentId: cm.id } });
  });
});

describe("final check", () => {
  it("a restore blocked by a phone number still ends the old hide and its appeal", async () => {
    const { author, take } = await takeBy();
    const a = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    const b = (await (await env.person()).api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "off_topic" } })).report;
    await env.admin.sql`update public.reports set status = 'actioned', decided_by = ${mo.userId}, decision = 'hide' where id = ${a.id}`;
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${take.id}`;
    await env.admin.sql`insert into public.moderation_actions (target_table, target_id, action, reason, staff_id) values ('takes', ${take.id}, 'hide', 'console', ${mo.userId})`;
    const hide = (await author.api.call("listMyNotices")).notices.find((n) => !n.auto)!;
    await author.api.call("appealNotice", { params: { noticeId: hide.id }, body: { text: "Not spam" } });
    await env.admin.sql`update public.takes set body = 'Call 0712 345 678' where id = ${take.id}`;
    await mo2.api.call("staffDecideReport", { params: { reportId: b.id }, body: { version: await env.seen(b.id), action: "restore", reason: "Fine" } });
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    const notes = (await author.api.call("listMyNotices")).notices;
    expect(notes.find((n) => n.id === hide.id)?.appeal.state).toBe("closed");
    expect(notes.find((n) => n.auto)?.appeal.state).toBe("none");
    await expectError(founder.api.call("staffDecideAppeal", { params: { noticeId: hide.id }, body: { outcome: "upheld", reason: "x x x" } }), 409);
    await author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "No number." } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
  });
});

describe("pxrep: nothing one person reports about a Take is lost", () => {
  type Reason = "spam" | "safety" | "threat" | "legal" | "venue_dispute";
  const report = (who: Person, id: string, reason: Reason, note?: string) =>
    who.api.call("createReport", { body: { targetType: "take", targetId: id, reason, ...(note ? { note } : {}) } });
  const rows = (takeId: string) => env.admin.sql<{ id: string; reason: string; category: string; status: string; note: string | null; due: number; first: number | null }[]>`
    select id, reason, category, status, note, round(extract(epoch from due_by - now()) / 3600)::int as due,
           round(extract(epoch from first_look_by - now()) / 3600)::int as first
      from public.reports where target_id = ${takeId} order by created_at`;
  /** Makes the open report `hours` older, with its due times. */
  const age = (takeId: string, hours: number) => env.admin.sql`
    update public.reports set created_at = created_at - make_interval(hours => ${hours}), due_by = due_by - make_interval(hours => ${hours}),
           first_look_by = first_look_by - make_interval(hours => ${hours}) where target_id = ${takeId}`;

  it("moves a spam report up to safety however old it is, and never makes it due later", async () => {
    for (const [hours, due] of [[0, 24], [20, 24], [25, 23], [40, 8], [60, -12]] as const) {
      const { take } = await takeBy();
      const r = await env.person();
      const first = await report(r, take.id, "spam", "Same text everywhere");
      await age(take.id, hours);
      expect((await report(r, take.id, "safety", "Drinks are being spiked")).report.id).toBe(first.report.id);
      expect(await rows(take.id), `${hours} hours old`).toEqual([
        { id: first.report.id, reason: "safety", category: "safety", status: "open", note: "Drinks are being spiked\nAlso: spam: Same text everywhere", due, first: null },
      ]);
    }
  });

  it("keeps a safety concern added to a threat report, and a threat added to a safety report", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    await report(r, take.id, "threat", "Threatens staff");
    await report(r, take.id, "safety", "Drinks are being spiked");
    expect(await rows(take.id)).toMatchObject([{ reason: "threat", category: "harm", note: "Threatens staff\nAlso: safety: Drinks are being spiked", due: 24, first: 1 }]);

    const { take: other } = await takeBy();
    await report(r, other.id, "safety", "Drinks are being spiked");
    await report(r, other.id, "threat", "Threatens staff");
    expect(await rows(other.id)).toMatchObject([{ reason: "threat", category: "harm", note: "Threatens staff\nAlso: safety: Drinks are being spiked", due: 24, first: 1 }]);
  });

  it("keeps new words sent with the same reason, once each", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    await report(r, take.id, "safety");
    for (const words of ["The stairs are broken", "The stairs are broken", "stairs", "Someone fell today", "Someone fell today"]) await report(r, take.id, "safety", words);
    await report(r, take.id, "safety");
    expect(await rows(take.id)).toMatchObject([{ reason: "safety", note: "The stairs are broken\nAlso: safety: stairs\nAlso: safety: Someone fell today" }]);
  });

  it("keeps a less serious reason too, and leaves a legal notice with the founder whatever is added", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    await report(r, take.id, "legal", "Letter from a lawyer");
    await report(r, take.id, "threat", "Threatens staff");
    await report(r, take.id, "spam");
    expect(await rows(take.id)).toMatchObject([{ reason: "legal", category: "legal", note: "Letter from a lawyer\nAlso: threat: Threatens staff\nAlso: spam", first: 1 }]);
    const [item] = await queueItem(take.id);
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: item!.reportId }, body: { version: item!.version, action: "dismiss", reason: "Read it" } }), 403);
  });

  it("keeps every word of long reports, and says so when a report can't hold more", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const long = (i: number) => `${i}`.repeat(500);
    for (let i = 1; i <= 7; i++) await report(r, take.id, "spam", long(i));
    // The report route has its own hourly limit; this test is about the note.
    const err = await expectError(report(r, take.id, "spam", long(8)), 409);
    expect(err.message).toContain("wasn't added");
    // Something more serious always fits.
    await report(r, take.id, "safety", long(9));
    const [row] = await rows(take.id);
    expect(row!.reason).toBe("safety");
    for (const i of [1, 2, 3, 4, 5, 6, 7, 9]) expect(row!.note).toContain(long(i));
  });

  it("loses nothing when both are sent at once", async () => {
    for (let i = 0; i < 5; i++) {
      const { take } = await takeBy();
      const r = await env.person();
      await Promise.all([report(r, take.id, "spam", "Same text everywhere"), report(r, take.id, "safety", "Drinks are being spiked")]);
      expect(await rows(take.id)).toMatchObject([{ reason: "safety", note: "Drinks are being spiked\nAlso: spam: Same text everywhere" }]);
    }
  });

  it("files a new report when the old one is decided while the safety concern is being saved", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const { report: old } = await report(r, take.id, "spam");
    let sent!: ReturnType<typeof report>;
    await env.admin.sql.begin(async (tx) => {
      await tx`update public.reports set status = 'dismissed' where id = ${old.id}`;
      sent = report(r, take.id, "safety", "Drinks are being spiked");
      await waitForLock();
    });
    await sent;
    expect(await rows(take.id)).toMatchObject([{ reason: "spam", status: "dismissed", note: null }, { reason: "safety", status: "open", note: "Drinks are being spiked" }]);
  });

  it("takes a new threat on a full report, with its first look within the hour, up to a last limit", async () => {
    for (const reason of ["threat", "legal"] as const) {
      const { take } = await takeBy();
      const r = await env.person();
      await report(r, take.id, reason, "First message");
      const fill = (n: number) => env.admin.sql`update public.reports set note = ${"x".repeat(n)}, first_look_by = null where target_id = ${take.id}`;
      await fill(3_790);
      await expectError(report(r, take.id, "spam", "Same text everywhere"), 409);
      await report(r, take.id, "threat", "He has a knife");
      expect(await rows(take.id), reason).toMatchObject([{ reason, note: `${"x".repeat(3_790)}\nAlso: threat: He has a knife`, first: 1 }]);
      // The space kept for a report that moves up is never used up.
      await fill(5_990);
      await expectError(report(r, take.id, "threat", "He has a knife"), 409);
    }
  });

  it("keeps words added while a hide is being decided, also when the author's appeal is won", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const calm = await env.person();
    const { report: mine } = await report(r, take.id, "spam", "Same text everywhere");
    await report(calm, take.id, "spam", "Seen it twice");
    const items = await queueItem(take.id);
    const item = items.find((i) => i.reportId === mine.id)!;
    let sent!: ReturnType<typeof report>;
    // The hide is saved first, but commits only once the safety concern is waiting for the same report.
    await env.admin.sql.begin(async (tx) => {
      const [ma] = await tx<{ id: string }[]>`
        insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, category)
        values ('takes', ${take.id}, 'hide', 'Looks like spam', ${mo.userId}, 'spam') returning id`;
      await tx`update public.reports set status = 'reviewing', decided_by = ${mo.userId}, decision = 'hide', moderation_action_id = ${ma!.id}
                where id in ${tx(items.map((i) => i.reportId))}`;
      sent = report(r, take.id, "safety", "Drinks are being spiked");
      await waitForLock();
      await tx`update public.takes set status = 'hidden_pending' where id = ${take.id}`;
    });
    expect((await sent).report.id).toBe(item.reportId);
    // Still held while the hide stands: the author cannot delete it.
    await expectError(author.api.call("deleteTake", { params: { takeId: take.id } }), 409);

    const n = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: n.id }, body: { text: "It is my own text" } });
    await mo2.api.call("staffDecideAppeal", { params: { noticeId: n.id }, body: { outcome: "overturned", reason: "Not spam" } });
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.status).toBe("live");
    // The new words stay in the queue; the report nobody changed is over.
    const left = await queueItem(take.id);
    expect(left).toMatchObject([{ reportId: mine.id, category: "safety", note: "Drinks are being spiked\nAlso: spam: Same text everywhere" }]);
    expect((await rows(take.id)).map((x) => [x.reason, x.status]).sort()).toEqual([["safety", "open"], ["spam", "dismissed"]]);
    // It is an ordinary open report again: staff can decide it.
    await mo.api.call("staffDecideReport", { params: { reportId: mine.id }, body: { version: left[0]!.version, action: "dismiss", reason: "Checked with the venue" } });
    expect(await queueItem(take.id)).toHaveLength(0);
  });

  async function waitForLock() {
    for (let i = 0; i < 200; i++) {
      const [w] = await env.admin.sql<{ n: number }[]>`
        select count(*)::int as n from pg_locks where not granted and pid in (select pid from pg_stat_activity where datname = current_database())`;
      if (w!.n > 0) return;
      await new Promise((done) => setTimeout(done, 20));
    }
    throw new Error("the report never waited for the decision");
  }
});
