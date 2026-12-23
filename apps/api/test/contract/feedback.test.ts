/**
 * pt5: the testers' feedback button.
 *
 * Only a tester (signed in with a live invite code) can send. It is kept in the report store that
 * "Report a problem" uses, in no moderation queue, with nothing we don't collect. Sending is limited,
 * deleting the account removes it, and the weekly summary shows it by screen with no names.
 */
import { FEEDBACK_PER_10_MINUTES, FEEDBACK_PICTURE_MAX, FEEDBACK_SCREENS } from "@tonightly/contracts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { cancelTesterCode, createTesterCode } from "../../src/modules/auth/testers";
import { redact } from "../../src/modules/feedback/routes";
import { byScreen, feedbackLines, PICTURES_SHOWN, type FeedbackRow } from "../../src/modules/weekly/feedback";
import { weekOf } from "../../src/modules/weekly";
import { readFeedback } from "../../src/modules/weekly/read";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { caller, expectApiError, fakePhone, seedPlaces, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv; // tester codes on, as the test group's server is
let open: TestEnv; // ordinary sign-in, same database

beforeAll(async () => {
  env = await testEnv({ env: "staging", testerCodes: true });
  open = await testEnv();
});
afterAll(async () => {
  await env.close();
  await open.close();
});
beforeEach(() => env.admin.sql`delete from public.rate_limits`.then(() => undefined));

async function tester(): Promise<Caller & { userId: string; codeId: string; signedInAsTester: boolean | undefined }> {
  const phone = fakePhone();
  const made = await createTesterCode(env.deps, { label: "Group A, 1", phone, endsOn: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), actor: null });
  const c = caller(env);
  const s = await c.client.call("otpVerify", { body: { phone, code: made.code, deviceId: "device-abc-1", platform: "ios" } });
  c.token = s.accessToken;
  return Object.assign(c, { userId: s.user.id, codeId: made.id, signedInAsTester: s.user.tester });
}

const send = (c: Caller, over: Record<string, unknown> = {}) =>
  c.client.call("sendFeedback", { body: { screen: "plan/vote", platform: "web", version: "2026-12-23", words: "The vote did not stick", ...over } as never });
const raw = (c: Caller, over: Record<string, unknown> = {}) =>
  c.raw("POST", "/feedback", { screen: "plan/vote", platform: "web", version: "1.0.0", words: "Hello", ...over });

interface Row { reason: string; status: string; targetTable: string; source: string; note: string; detail: Record<string, string>; dueBy: Date | null }
const rowsOf = (userId: string) => env.admin.sql<Row[]>`
  select reason, status, target_table as "targetTable", source, note, detail, due_by as "dueBy"
    from public.reports where reporter_id = ${userId} order by created_at`;
const total = async () => (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.reports where target_table = 'app'`)[0]!.n;

/** A small JPEG with a camera-data segment holding a place. */
const jpeg = (() => {
  const seg = (marker: number, data: Buffer) => Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe1, Buffer.from("Exif\0\0GPSZzyzx-secret-place")),
    seg(0xdb, Buffer.alloc(65, 1)),
    seg(0xda, Buffer.alloc(4, 0)),
    Buffer.from([0x11, 0x22, 0xff, 0xd9]),
  ]).toString("base64");
})();

describe("who can send", () => {
  it("a tester is marked as one from the moment they sign in, and again when asked who they are", async () => {
    const t = await tester();
    expect(t.signedInAsTester).toBe(true);
    expect((await t.client.call("getMe")).tester).toBe(true);
  });

  it("a member who is not a tester is not marked and is refused; so are a web guest and nobody", async () => {
    const before = await total();
    const member = await signIn(open);
    expect((await member.client.call("getMe")).tester).toBeUndefined();
    expect(member.session.user.tester).toBeUndefined();
    await expectApiError(send(member), 403, "forbidden");

    const guest = await signIn(open, { guest: "Test Guest" });
    expect((await raw(guest)).status).toBe(403);
    expect((await raw(caller(open))).status).toBe(401);
    expect(await total()).toBe(before);
  });

  it("stops the moment their code is cancelled", async () => {
    const t = await tester();
    await cancelTesterCode(env.deps, { id: t.codeId, actor: null });
    expect((await raw(t)).status).toBe(401);
    const [u] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.reports where reporter_id = ${t.userId}`;
    expect(u!.n).toBe(0);
  });
});

describe("what is kept", () => {
  it("is the person's words, mood, screen and version, in the report store, with nothing to decide", async () => {
    const t = await tester();
    expect(await send(t, { mood: "bad", platform: "android", version: "1.0.0" })).toEqual({ received: true, repeat: false });
    expect(await rowsOf(t.userId)).toEqual([{
      reason: "feedback", status: "noted", targetTable: "app", source: "user", note: "The vote did not stick",
      detail: { screen: "plan/vote", platform: "android", version: "1.0.0", mood: "bad" }, dueBy: null,
    }]);
  });

  it("is in no moderation queue and no count of open reports", async () => {
    const t = await tester();
    await send(t);
    const [r] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.reports where reporter_id = ${t.userId} and status in ('open', 'reviewing', 'actioned', 'dismissed')`;
    expect(r!.n).toBe(0);
  });

  it("leaves a report about a listing as it was: the old statuses only, never put aside", async () => {
    const [place] = await seedPlaces(env, 1);
    await expect(env.admin.sql`
      insert into public.reports (target_table, target_id, reason, status) values ('places', ${place!}, 'closed', 'noted')`).rejects.toThrow(/reports_noted_check/);
    await expect(env.admin.sql`
      insert into public.reports (target_table, target_id, reason, status) values ('app', ${randomUUID()}, 'feedback', 'open')`).rejects.toThrow(/reports_noted_check/);
  });

  it("takes out email addresses, phone numbers and links, and keeps dates, times and prices", async () => {
    const t = await tester();
    await send(t, { words: "Call +254 712 345 678 or 0712-345-678, mail a.b@example.com, open https://plansy.example/p/abc123. KES 1,500 at 19:30 on 2/3." });
    expect((await rowsOf(t.userId))[0]!.note).toBe(
      "Call [number removed] or [number removed], mail [email removed], open [link removed] KES 1,500 at 19:30 on 2/3.");
    expect(redact("12 of us, table 4, 250000 each")).toBe("12 of us, table 4, 250000 each");
  });

  it("takes out a link however it starts, and a number however it is spaced", () => {
    for (const link of ["plansy.example/p/AbC123xyz", "plansy://p/AbC123xyz", "herehttps://plansy.example/p/AbC123xyz", "WWW.plansy.example/p/AbC123xyz",
      "plansy.example:8443/p/AbC123xyz", "plansy.example?c=AbC123xyz", "/p/AbC123xyz", "/seen/invite/AbC123xyz", "/party/AbC123xyz", "(plansy.example/p/AbC123xyz)"]) {
      const kept = redact(`Open ${link} now`);
      expect(kept, link).toContain("[link removed]");
      expect(kept, link).not.toContain("AbC123xyz");
      expect(kept, link).toMatch(/^Open .* now$/);
    }
    for (const n of ["0712/345/678", "0712\u2013345\u2013678", "0712 \u2014 345 \u2014 678", "0712\u2212345\u2212678", "+254 (0) 712 345 678", "tel0712345678", "0712.345.678", "07-12-34-56-78"])
      expect(redact(`Call ${n} now`), n).toMatch(/^Call (tel)?\[number removed\] now$/);
    expect(redact("On 2026-12-23 0712 345 678 rang")).toBe("On 2026-12-23 [number removed] rang");
    expect(redact("KES 1 500 000 123 456")).toBe("KES [number removed]");
  });

  it("keeps dates with a full year, times, prices and ordinary words", () => {
    for (const words of ["Broke on 2026-12-23 19:30", "At 19:30 24.12.2026 it froze", "Since 24/12/2026", "KES 1 500 000 was shown", "Between 19:30/20:00",
      "The date and/or time, e.g. Friday. Then it stopped", "KES 1,500/person", "A bar/party/club", "4/5 for the map"])
      expect(redact(words)).toBe(words);
  });

  it("takes a picture only as a JPEG, with its camera and place data taken out", async () => {
    const t = await tester();
    await send(t, { screen: "event", picture: jpeg });
    const kept = Buffer.from((await rowsOf(t.userId))[0]!.detail.picture!, "base64");
    expect([kept[0], kept[1]]).toEqual([0xff, 0xd8]);
    expect(kept.includes("Zzyzx-secret-place")).toBe(false);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64");
    expect((await raw(t, { screen: "event", picture: png })).status).toBe(400);
    expect((await raw(t, { screen: "event", picture: "not base64 !" })).status).toBe(400);
    expect((await raw(t, { screen: "event", picture: "A".repeat(FEEDBACK_PICTURE_MAX + 4) })).status).toBe(400);
  });

  it("takes a picture from the public listing screens only, never the bill split, a party or any other", async () => {
    const t = await tester();
    const may = ["trending", "events", "event", "thing"];
    for (const screen of Object.keys(FEEDBACK_SCREENS).filter((s) => !may.includes(s))) expect((await raw(t, { screen, picture: jpeg })).status, screen).toBe(400);
    expect(await rowsOf(t.userId)).toHaveLength(0);
    for (const screen of may) expect((await raw(t, { screen, picture: jpeg })).status, screen).toBe(201);
  });

  it("refuses anything not on the form: a made-up screen, contacts, a place, no words", async () => {
    const t = await tester();
    for (const bad of [{ screen: "/p/AbC123" }, { contacts: [] }, { lat: -1.29 }, { words: "   " }, { words: "x".repeat(501) }, { mood: "furious" }])
      expect((await raw(t, bad)).status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    expect(await rowsOf(t.userId)).toHaveLength(0);
  });

  it("refuses a body over the size for this route, and keeps the smaller size for every other", async () => {
    const t = await tester();
    expect((await raw(t, { extra: "x".repeat(300 * 1024) })).status).toBe(413);
    expect((await t.raw("POST", "/listing-reports", { extra: "x".repeat(80 * 1024) })).status).toBe(413);
  });
});

describe("repeated sending is limited", () => {
  it("files the same words from the same screen once", async () => {
    const t = await tester();
    const both = await Promise.all([send(t), send(t)]);
    expect(both.map((r) => r.repeat).sort()).toEqual([false, true]);
    expect((await send(t)).repeat).toBe(true);
    expect((await send(t, { screen: "plan" })).repeat).toBe(false);
    expect(await rowsOf(t.userId)).toHaveLength(2);
  });

  it(`takes ${FEEDBACK_PER_10_MINUTES} in ten minutes, then says to wait, and keeps nothing more`, async () => {
    const t = await tester();
    for (let i = 0; i < FEEDBACK_PER_10_MINUTES; i++) await send(t, { words: `Thing ${i}` });
    await expectApiError(send(t, { words: "One more" }), 429, "rate_limited");
    expect(await rowsOf(t.userId)).toHaveLength(FEEDBACK_PER_10_MINUTES);
    // A repeat of one already sent is still answered, and costs nothing.
    expect((await send(t, { words: "Thing 0" })).repeat).toBe(true);
  });
});

describe("deleting the account", () => {
  it("removes their feedback, and only theirs; a report about a listing stays with no name", async () => {
    const t = await tester();
    const other = await tester();
    const [place] = await seedPlaces(env, 1);
    await send(t, { screen: "event", picture: jpeg });
    await send(other);
    await t.client.call("reportListing", { body: { kind: "place", id: place!, reason: "closed" } });

    await env.admin.sql`select private.delete_account(${t.userId}, false)`;

    const [mine] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.reports where detail ->> 'picture' is not null and reporter_id = ${t.userId}`;
    expect(mine!.n).toBe(0);
    const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.reports where target_table = 'app' and reporter_id is null`;
    expect(left!.n).toBe(0);
    expect(await rowsOf(other.userId)).toHaveLength(1);
    const [listing] = await env.admin.sql<{ reporterId: string | null }[]>`select reporter_id as "reporterId" from public.reports where target_id = ${place!}`;
    expect(listing).toEqual({ reporterId: null });
  });
});

describe("the weekly summary", () => {
  const WEEK = "2025-07-07";

  async function read() {
    const staff = randomUUID();
    await env.admin.sql`insert into auth.users (id) values (${staff})`;
    await env.admin.sql`insert into public.users (id, first_name) values (${staff}, 'Staff') on conflict (id) do nothing`;
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff}, 'ops')`;
    const app = adminApp(open.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch });
    const res = await app.request(`http://api.test/admin/weekly-summary?week=${WEEK}`, { headers: { authorization: `Bearer ${await staffToken(staff)}` } });
    return ((await res.json()) as { result: { feedback: unknown; file: { text: string } } }).result;
  }

  it("shows a week's feedback by screen, in the testers' words, with no names; a deleted account's is gone", async () => {
    const a = await tester();
    const b = await tester();
    const gone = await tester();
    await a.client.call("updateMe", { body: { firstName: "Zzyzxname" } });
    await send(a, { words: "Voting froze", mood: "bad", version: "1.0.0" });
    await send(b, { words: "Loved the vote", mood: "good", version: "1.0.0" });
    await send(b, { words: "The list is <slow> | [here]", screen: "explore", platform: "ios", version: "1.0.0" });
    await send(gone, { words: "I will leave" });
    await send(a, { words: "Another week", screen: "profile" });
    // Put them in a past week of their own; the last one stays outside it.
    await env.admin.sql`update public.reports set created_at = '2025-07-08T09:00:00+03:00'
                         where reporter_id = any(${[a.userId, b.userId, gone.userId]}::uuid[]) and note <> 'Another week'`;
    await env.admin.sql`select private.delete_account(${gone.userId}, false)`;

    const { feedback, file } = await read();
    const item = (words: string, mood: string | null, app = "web 1.0.0") => ({ words, mood, app, day: "2025-07-08", picture: null });
    expect(feedback).toEqual([
      { screen: "Voting", items: expect.arrayContaining([item("Voting froze", "Not good"), item("Loved the vote", "Good")]) },
      { screen: "Explore", items: [item("The list is <slow> | [here]", null, "ios 1.0.0")] },
    ]);
    expect((feedback as { items: unknown[] }[])[0]!.items).toHaveLength(2);
    expect(file.text).toContain("### Voting (2)");
    expect(file.text).toContain('- "The list is \\<slow\\> \\| \\[here\\]" (ios 1.0.0; 2025-07-08)');
    for (const name of ["Zzyzxname", "I will leave", "Another week", a.userId, b.userId]) expect(file.text + JSON.stringify(feedback)).not.toContain(name);
  });

  it("reads the week's first pictures only, and every word", async () => {
    const t = await tester();
    // One with no picture first, then a few more pictures than are shown, in a week of their own.
    await env.admin.sql`
      insert into public.reports (reporter_id, target_table, target_id, reason, category, source, status, note, detail, created_at)
      select ${t.userId}, 'app', gen_random_uuid(), 'feedback', 'other', 'user', 'noted', 'n' || n,
             '{"screen":"event","platform":"web","version":"1"}'::jsonb || case when n = 0 then '{}'::jsonb else '{"picture":"AAAA"}'::jsonb end,
             timestamptz '2025-06-03T09:00:00+03:00' + n * interval '1 minute'
        from generate_series(0, ${PICTURES_SHOWN + 3}::int) n`;
    const rows = await env.deps.db.service(t.userId, (tx) => readFeedback(tx, weekOf("2025-06-02", new Date())!));
    expect(rows).toHaveLength(PICTURES_SHOWN + 4);
    expect(rows.map((r) => r.picture)).toEqual([null, ...Array(PICTURES_SHOWN).fill("AAAA"), null, null, null]);
  });

  it("shows the day in Nairobi, and says when there is nothing", () => {
    const row: FeedbackRow = { words: "x", screen: "plan", mood: null, platform: "web", version: "1", picture: null, createdAt: new Date("2025-07-08T22:30:00Z") };
    const [plan] = byScreen([row]);
    expect(plan!.items[0]!.day).toBe("2025-07-09"); // past midnight in Nairobi
    expect(feedbackLines([])).toEqual(["No feedback this week.", ""]);
  });
});
