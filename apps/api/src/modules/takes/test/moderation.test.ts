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
    const d = await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "remove", reason: "Same text from 4 new accounts", category: "fraud" } });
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
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "remove", reason: "again" } }), 409);
    // A removed Take cannot be edited back.
    await expectError(author.api.call("updateTake", { params: { takeId: take.id }, body: { text: "edited" } }), 409);
  });

  it("allows one appeal, judged by another moderator; overturning puts the Take back", async () => {
    const { author, take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "off_topic" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "hide", reason: "Not about the place" } });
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
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "remove", reason: "Slur in text" } });
    const notice = (await author.api.call("listMyNotices")).notices[0]!;
    await author.api.call("appealNotice", { params: { noticeId: notice.id }, body: { text: "Please look again" } });
    const out = await founder.api.call("staffDecideAppeal", { params: { noticeId: notice.id }, body: { outcome: "upheld", reason: "Clear slur" } });
    expect(out.notice.appeal.state).toBe("upheld");
    expect((await author.api.call("listMyTakes")).takes.find((t) => t.id === take.id)?.status).toBe("removed");

    const late = await takeBy();
    const rep2 = (await r.api.call("createReport", { body: { targetType: "take", targetId: late.take.id, reason: "spam" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { action: "hide", reason: "Spam link" } });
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
    await mo.api.call("staffDecideReport", { params: { reportId: item.reportId }, body: { action: "dismiss", reason: "A table code, not a phone" } });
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
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "hide", reason: "Legal notice" } }), 403);
    await founder.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "hide", reason: "Pending the adviser" } });

    const own = await mo.api.call("createTake", quick(await env.place(), 4));
    const rep2 = (await r.api.call("createReport", { body: { targetType: "take", targetId: own.take.id, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { action: "dismiss", reason: "Mine is fine" } }), 403);
    await mo2.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { action: "dismiss", reason: "Not spam" } });
  });

  it("checks that the action fits the item", async () => {
    const { take } = await takeBy();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "spam" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "suspend", reason: "wrong tool" } }), 400);
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "restore", reason: "not hidden" } }), 409);
  });

  it("suspends an account (a staff account only by the founder) and removes a venue reply", async () => {
    const bad = await env.person();
    const r = await env.person();
    const rep = (await r.api.call("createReport", { body: { targetType: "user", targetId: bad.userId, reason: "threat" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep.id }, body: { action: "suspend", reason: "Threats in comments" } });
    await expectError(bad.api.call("listMyTakes"), 403);
    const [u] = await env.admin.sql<{ status: string; trust: number }[]>`select status, trust_score as trust from public.users where id = ${bad.userId}`;
    expect(u).toMatchObject({ status: "suspended" });
    expect(Number(u!.trust)).toBe(0);

    const staffer = await env.staff("curator");
    const rep2 = (await r.api.call("createReport", { body: { targetType: "user", targetId: staffer.userId, reason: "other" } })).report;
    await expectError(mo.api.call("staffDecideReport", { params: { reportId: rep2.id }, body: { action: "suspend", reason: "x x x" } }), 403);

    const owner = await env.person();
    const place = await env.place({ claimedBy: owner.userId });
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place}, ${owner.userId}, 'owner')`;
    const { take } = await takeBy("Rude bouncer.", place);
    const reply = (await owner.api.call("putVenueReply", { params: { takeId: take.id }, body: { body: "This reviewer is lying and everyone knows them." } })).reply;
    const rep3 = (await r.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "harm" as never } }).catch(() => null));
    expect(rep3).toBeNull(); // "harm" is a category, not a reason
    const rep4 = (await r.api.call("createReport", { body: { targetType: "reply", targetId: reply.id, reason: "personal_data" } })).report;
    await mo.api.call("staffDecideReport", { params: { reportId: rep4.id }, body: { action: "remove", reason: "Targets the guest" } });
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
    const label = `Mutura spot ${Math.random().toString(36).slice(2, 6)}`;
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
    const label = `Odd tag ${Math.random().toString(36).slice(2, 6)}`;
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
