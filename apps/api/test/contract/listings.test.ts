/**
 * pf22: "Report a problem" and "Claim this page".
 *
 * Both only open a case for a person. Nothing here changes a listing, and a claim request gives
 * nobody access to anything. Signed-out people, web guests, repeats and floods are turned away.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LISTING_REPORTS_PER_DAY, PAGE_CLAIMS_PER_DAY, VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { caller, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

// "Claim this page" as it runs once the venue terms are final.
VENUE_TERMS.final = true;

let env: TestEnv;
let places: string[];
let event: string;

beforeAll(async () => {
  env = await testEnv();
  places = await seedPlaces(env, LISTING_REPORTS_PER_DAY + 8);
  event = await seedEvent(env, places[0]!);
});
afterAll(async () => env.close());

const reports = (userId: string, id: string) =>
  env.admin.sql<{ reason: string; category: string; status: string; targetTable: string; targetField: string | null; note: string | null; dueBy: Date }[]>`
    select reason, category, status, target_table as "targetTable", target_field as "targetField", note, due_by as "dueBy"
      from public.reports where reporter_id = ${userId} and target_id = ${id} order by created_at`;
const signals = (userId: string, id: string) =>
  env.admin.sql<{ claim: string; field: string | null }[]>`select claim, field from public.field_reports where user_id = ${userId} and target_id = ${id} order by created_at`;
const claims = (userId: string) =>
  env.admin.sql<{ id: string; placeId: string; status: string; method: string; role: string; venueLink: string; termsVersion: string; whatsappBookings: boolean }[]>`
    select id, place_id as "placeId", status, method, role, venue_link as "venueLink", terms_version as "termsVersion", whatsapp_bookings as "whatsappBookings"
      from public.venue_claims where user_id = ${userId} order by created_at`;

const claimBody = { role: "owner", link: "https://saffron.example.com/about", termsVersion: VENUE_TERMS_VERSION } as const;

describe("signed out and web guests", () => {
  it("can neither report nor claim, and nothing is filed", async () => {
    const guest = await signIn(env, { guest: "Test Guest" });
    const before = await env.admin.sql<{ n: number }[]>`select (select count(*) from public.reports)::int + (select count(*) from public.venue_claims)::int as n`;

    const out = caller(env);
    expect((await out.raw("POST", "/listing-reports", { kind: "place", id: places[0], reason: "closed" })).status).toBe(401);
    expect((await out.raw("POST", `/places/${places[0]}/claim-requests`, claimBody)).status).toBe(401);
    expect((await guest.raw("POST", "/listing-reports", { kind: "place", id: places[0], reason: "closed" })).status).toBe(403);
    expect((await guest.raw("POST", `/places/${places[0]}/claim-requests`, claimBody)).status).toBe(403);

    const after = await env.admin.sql<{ n: number }[]>`select (select count(*) from public.reports)::int + (select count(*) from public.venue_claims)::int as n`;
    expect(after[0]!.n).toBe(before[0]!.n);
  });
});

describe("report a problem", () => {
  it("files one report and one freshness signal, and leaves the place as it was", async () => {
    const me = await signIn(env);
    const res = await me.client.call("reportListing", { body: { kind: "place", id: places[0]!, reason: "wrong_hours", note: "Shut on Mondays now" } });
    expect(res).toEqual({ received: true, repeat: false });

    expect(await reports(me.userId, places[0]!)).toEqual([expect.objectContaining({
      reason: "wrong_hours", category: "other", status: "open", targetTable: "places", targetField: "hours", note: "Shut on Mondays now",
    })]);
    expect(await signals(me.userId, places[0]!)).toEqual([{ claim: "wrong_hours", field: "hours" }]);
    const [p] = await env.admin.sql<{ listingStatus: string }[]>`select listing_status as "listingStatus" from public.places where id = ${places[0]!}`;
    expect(p!.listingStatus).toBe("live");
  });

  it("takes an event report too", async () => {
    const me = await signIn(env);
    await me.client.call("reportListing", { body: { kind: "event", id: event, reason: "cancelled" } });
    expect(await reports(me.userId, event)).toEqual([expect.objectContaining({ targetTable: "events", reason: "cancelled", targetField: "status" })]);
    expect(await signals(me.userId, event)).toEqual([{ claim: "cancelled", field: "status" }]);
  });

  it("files no freshness signal for 'something else'", async () => {
    const me = await signIn(env);
    await me.client.call("reportListing", { body: { kind: "place", id: places[0]!, reason: "other", note: "The photo is of another building" } });
    expect(await reports(me.userId, places[0]!)).toHaveLength(1);
    expect(await signals(me.userId, places[0]!)).toHaveLength(0);
  });

  it("keeps one report when the same person sends again, and moves it up for a safety concern", async () => {
    const me = await signIn(env);
    const send = (reason: "closed" | "safety") => me.client.call("reportListing", { body: { kind: "place", id: places[1]!, reason } });
    expect(await send("closed")).toEqual({ received: true, repeat: false });
    const [first] = await reports(me.userId, places[1]!);
    expect(await send("closed")).toEqual({ received: true, repeat: true });
    expect(await send("safety")).toEqual({ received: true, repeat: true });

    const rows = await reports(me.userId, places[1]!);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reason: "safety", category: "safety", targetField: null });
    expect(rows[0]!.dueBy.getTime()).toBeLessThanOrEqual(first!.dueBy.getTime());
  });

  it("takes no new report for a day after one is decided, and one again after that", async () => {
    const me = await signIn(env);
    const send = () => me.client.call("reportListing", { body: { kind: "place", id: places[2]!, reason: "closed" } });
    await send();
    await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${me.userId}`;
    expect(await send()).toEqual({ received: true, repeat: true, checked: true });
    await env.admin.sql`update public.reports set created_at = now() - interval '25 hours' where reporter_id = ${me.userId}`;
    expect(await send()).toEqual({ received: true, repeat: false });
    expect(await reports(me.userId, places[2]!)).toHaveLength(2);
    // The same fact from the same person counts once a month, so one person can't stack signals.
    expect(await signals(me.userId, places[2]!)).toHaveLength(1);
  });

  it("files one report when several arrive at once", async () => {
    const me = await signIn(env);
    const all = await Promise.all([0, 1, 2, 3].map(() => me.client.call("reportListing", { body: { kind: "place", id: places[3]!, reason: "moved" } })));
    expect(all.filter((r) => !r.repeat)).toHaveLength(1);
    expect(await reports(me.userId, places[3]!)).toHaveLength(1);
    expect(await signals(me.userId, places[3]!)).toHaveLength(1);
  });

  it("stops a person at the daily limit", async () => {
    const me = await signIn(env);
    const send = (i: number) => me.raw("POST", "/listing-reports", { kind: "place", id: places[i], reason: "closed" });
    for (let i = 0; i < LISTING_REPORTS_PER_DAY; i++) expect((await send(i)).status).toBe(201);
    expect((await send(LISTING_REPORTS_PER_DAY)).status).toBe(429);
    expect(await reports(me.userId, places[LISTING_REPORTS_PER_DAY]!)).toHaveLength(0);
    // A repeat of one already sent is answered, not counted.
    expect((await send(0)).status).toBe(201);
  });

  it("refuses places that aren't listed, reasons that don't fit and extra fields", async () => {
    const me = await signIn(env);
    const [hidden] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden!}`;
    const send = async (body: unknown) => (await me.raw("POST", "/listing-reports", body)).status;
    expect(await send({ kind: "place", id: hidden, reason: "closed" })).toBe(404);
    expect(await send({ kind: "place", id: randomUUID(), reason: "closed" })).toBe(404);
    expect(await send({ kind: "event", id: places[0], reason: "cancelled" })).toBe(404);
    expect(await send({ kind: "event", id: event, reason: "wrong_hours" })).toBe(400);
    expect(await send({ kind: "place", id: places[0], reason: "cancelled" })).toBe(400);
    expect(await send({ kind: "place", id: places[0], reason: "closed", note: "x".repeat(501) })).toBe(400);
    expect(await send({ kind: "place", id: places[0], reason: "closed", status: "actioned" })).toBe(400);
    expect(await send({ kind: "user", id: me.userId, reason: "safety" })).toBe(400);
  });
});

describe("pf22-fix1: nothing a person sends is lost", () => {
  const report = (me: Awaited<ReturnType<typeof signIn>>, id: string, reason: "closed" | "wrong_hours" | "safety", note?: string) =>
    me.client.call("reportListing", { body: { kind: "place", id, reason, ...(note ? { note } : {}) } });

  it("lets two people who reported the same thing both delete their accounts in the nightly job", async () => {
    const [place] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    await report(a, place!, "closed");
    await report(b, place!, "closed");
    await env.admin.sql`update public.users set deleted_at = now() where id in ${env.admin.sql([a.userId, b.userId])}`;
    await env.admin.sql`select private.delete_due_accounts()`;

    const left = await env.admin.sql`select id from public.users where id in ${env.admin.sql([a.userId, b.userId])}`;
    expect(left).toHaveLength(0);
    const open = await env.admin.sql<{ reporterId: string | null }[]>`
      select reporter_id as "reporterId" from public.reports where target_id = ${place!} and status = 'open'`;
    expect(open.map((r) => r.reporterId)).toEqual([null, null]);
  });

  it("files a safety concern although an earlier report was decided today", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await report(me, place!, "wrong_hours");
    await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${me.userId}`;
    expect(await report(me, place!, "safety", "Drinks are being spiked")).toEqual({ received: true, repeat: false });
    const rows = await reports(me.userId, place!);
    expect(rows.map((r) => [r.reason, r.status])).toEqual([["wrong_hours", "dismissed"], ["safety", "open"]]);
    expect(rows[1]).toMatchObject({ category: "safety", note: "Drinks are being spiked" });

    // The same concern again, once that one is decided too, is a repeat that says it was checked.
    await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${me.userId}`;
    expect(await report(me, place!, "safety", "Drinks are being spiked")).toEqual({ received: true, repeat: true, checked: true });
    // Without words nobody can tell that it is the same one: it is filed.
    expect(await report(me, place!, "safety")).toEqual({ received: true, repeat: false });
  });

  it("never loses a safety concern sent at the same moment as another report", async () => {
    const spots = await seedPlaces(env, 8);
    const me = await signIn(env);
    for (const id of spots.slice(0, 4)) {
      await Promise.all([report(me, id, "closed"), report(me, id, "safety")]);
      const rows = await reports(me.userId, id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ reason: "safety", category: "safety" });
    }
  });

  it("keeps later details on the open report and writes the signal", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await report(me, place!, "wrong_hours", "Shut on Mondays");
    await report(me, place!, "closed", "Boarded up since Friday");
    let [row] = await reports(me.userId, place!);
    expect(row).toMatchObject({ reason: "wrong_hours", note: "Shut on Mondays\nAlso: It has closed. Boarded up since Friday" });

    await report(me, place!, "safety", "The stairs are broken");
    await report(me, place!, "safety", "Someone fell today");
    [row] = await reports(me.userId, place!);
    expect(row!.reason).toBe("safety");
    for (const words of ["Shut on Mondays", "Boarded up since Friday", "The stairs are broken", "Someone fell today"]) expect(row!.note).toContain(words);
    expect((await signals(me.userId, place!)).map((x) => x.claim)).toEqual(["wrong_hours", "closed", "safety"]);
  });

  it("keeps both notes whole when the old note is long", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await report(me, place!, "closed", "x".repeat(500));
    await report(me, place!, "safety", "Fire exit is locked");
    const [row] = await reports(me.userId, place!);
    expect(row!.note).toBe(`Also: It has closed. ${"x".repeat(500)}\nFire exit is locked`);
  });

  it("keeps two long safety notes, and says so when the report can't hold more", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    for (let i = 1; i <= 7; i++) await report(me, place!, "safety", `${i}`.repeat(500));
    await expect(report(me, place!, "safety", "8".repeat(500))).rejects.toMatchObject({ status: 409 });
    const [row] = await reports(me.userId, place!);
    for (let i = 1; i <= 7; i++) expect(row!.note).toContain(`${i}`.repeat(500));
  });

  it("never makes a report due later when it moves up to safety", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await report(me, place!, "wrong_hours");
    await env.admin.sql`update public.reports set due_by = now() + interval '8 hours' where reporter_id = ${me.userId}`;
    await report(me, place!, "safety", "The stairs are broken");
    const [row] = await env.admin.sql<{ due: number }[]>`
      select round(extract(epoch from due_by - now()) / 3600)::int as due from public.reports where reporter_id = ${me.userId}`;
    expect(row!.due).toBe(8);
  });

  it("takes a note with a zero character, without it", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    expect(await report(me, place!, "closed", "a\u0000b\u202Ec")).toEqual({ received: true, repeat: false });
    expect((await reports(me.userId, place!))[0]!.note).toBe("abc");
  });

  it("refuses a link that grows too long when cleaned, without using up the day's requests", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    const send = (link: string) => me.raw("POST", `/places/${place}/claim-requests`, { ...claimBody, link });
    for (let i = 0; i < PAGE_CLAIMS_PER_DAY; i++) expect((await send(`https://saffron.example.com/${"é".repeat(90)}`)).status).toBe(400);
    expect((await send(claimBody.link)).status).toBe(201);
  });
});

describe("pxrep: a decision only settles the words staff read", () => {
  const send = (me: Awaited<ReturnType<typeof signIn>>, id: string, reason: "closed" | "wrong_hours" | "safety" | "other", note?: string) =>
    me.client.call("reportListing", { body: { kind: "place", id, reason, ...(note ? { note } : {}) } });
  /** The open report as the Moderation page loads it: its ID and when it last changed. */
  const load = async (userId: string) =>
    (await env.admin.sql<{ id: string; seen: string }[]>`
      select id, to_json(updated_at) #>> '{}' as seen from public.reports where reporter_id = ${userId} and status in ('open', 'reviewing')`)[0]!;
  const moderator = async () => {
    const m = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${m.userId}, 'moderator')`;
    return m.userId;
  };
  const decide = (staff: string, id: string, seen: string) =>
    env.admin.sql`select private.admin_report_decide(${staff}, ${id}, 'dismiss', 'Hours are right', ${seen}::text::timestamptz)`;

  it("refuses a decision when a safety concern was added after staff loaded the report", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    const staff = await moderator();
    await send(me, place!, "wrong_hours");
    const before = await load(me.userId);
    await send(me, place!, "safety", "Drinks are being spiked");

    await expect(decide(staff, before.id, before.seen)).rejects.toMatchObject({ code: "55000" });
    expect(await reports(me.userId, place!)).toEqual([expect.objectContaining({ reason: "safety", status: "open" })]);
    // Loaded again, with the new words on screen, it can be decided.
    await decide(staff, before.id, (await load(me.userId)).seen);
    expect((await reports(me.userId, place!))[0]!.status).toBe("dismissed");
  });

  it("refuses a decision that does not say which version was read", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await send(me, place!, "closed");
    const { id } = await load(me.userId);
    await expect(env.admin.sql`select private.admin_report_decide(${await moderator()}, ${id}, 'dismiss', 'Not so', null)`).rejects.toMatchObject({ code: "55000" });
    expect((await reports(me.userId, place!))[0]!.status).toBe("open");
  });

  it("files a new report when the old one is decided while the safety concern is being saved", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    const staff = await moderator();
    await send(me, place!, "wrong_hours");
    const { id, seen } = await load(me.userId);
    let sent!: ReturnType<typeof send>;
    await env.admin.sql.begin(async (tx) => {
      await tx`select private.admin_report_decide(${staff}, ${id}, 'dismiss', 'Hours are right', ${seen}::text::timestamptz)`;
      sent = send(me, place!, "safety", "Drinks are being spiked");
      // Commit only once the safety concern is waiting for the row this decision holds.
      for (let i = 0; ; i++) {
        const [w] = await env.admin.sql<{ n: number }[]>`
          select count(*)::int as n from pg_locks where not granted and pid in (select pid from pg_stat_activity where datname = current_database())`;
        if (w!.n > 0) break;
        if (i > 200) throw new Error("the report never waited for the decision");
        await new Promise((r) => setTimeout(r, 20));
      }
    });
    expect(await sent).toEqual({ received: true, repeat: false });
    const rows = await reports(me.userId, place!);
    expect(rows.map((r) => [r.reason, r.status])).toEqual([["wrong_hours", "dismissed"], ["safety", "open"]]);
    expect(rows[1]!.note).toBe("Drinks are being spiked");
  });

  it("files new safety words sent after a safety report was decided, but not the same ones", async () => {
    const [place] = await seedPlaces(env, 1);
    const me = await signIn(env);
    await send(me, place!, "safety", "The stairs are broken");
    await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${me.userId}`;
    expect(await send(me, place!, "safety", "The stairs are broken")).toEqual({ received: true, repeat: true, checked: true });
    expect(await send(me, place!, "safety", "Drinks are being spiked")).toEqual({ received: true, repeat: false });
    expect((await reports(me.userId, place!)).map((r) => [r.status, r.note])).toEqual([["dismissed", "The stairs are broken"], ["open", "Drinks are being spiked"]]);
  });

  it("files a new safety concern after a decided one unless its exact words were read already", async () => {
    // Part of the old words, and no words at all: neither was said before, so staff must see it.
    for (const words of ["fire", undefined]) {
      const [place] = await seedPlaces(env, 1);
      const me = await signIn(env);
      await send(me, place!, "safety", "The fire exit is locked\nNo light on the stairs");
      await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${me.userId}`;
      expect(await send(me, place!, "safety", words), `${words}`).toEqual({ received: true, repeat: false });
      expect((await reports(me.userId, place!)).map((r) => [r.reason, r.status, r.note])).toEqual([
        ["safety", "dismissed", "The fire exit is locked\nNo light on the stairs"], ["safety", "open", words ?? null],
      ]);
      // Sent again while it is open, it stays one report.
      expect(await send(me, place!, "safety", words)).toEqual({ received: true, repeat: true });
      expect(await reports(me.userId, place!)).toHaveLength(2);
    }
  });

  it("keeps the first fact when a report without a note moves up to safety", async () => {
    const [a, b, c] = await seedPlaces(env, 3);
    const me = await signIn(env);
    await send(me, a!, "closed");
    await send(me, a!, "safety");
    expect((await reports(me.userId, a!))[0]).toMatchObject({ reason: "safety", note: "Also: It has closed." });

    await send(me, b!, "closed", "x".repeat(500));
    await send(me, b!, "safety", "Fire exit is locked");
    expect((await reports(me.userId, b!))[0]!.note).toBe(`Also: It has closed. ${"x".repeat(500)}\nFire exit is locked`);

    // "Something else" is no fact of its own: nothing to add.
    await send(me, c!, "other", "The photo is of another building");
    await send(me, c!, "safety", "Broken glass");
    expect((await reports(me.userId, c!))[0]!.note).toBe("The photo is of another building\nBroken glass");
  });
});

describe("claim this page", () => {
  it("files a request for a person to check, and gives no access", async () => {
    const me = await signIn(env);
    const res = await me.client.call("requestPageClaim", { params: { placeId: places[4]! }, body: claimBody });
    expect(res).toEqual({ received: true, status: "waiting", repeat: false });

    const rows = await claims(me.userId);
    expect(rows).toEqual([expect.objectContaining({
      placeId: places[4], status: "pending", method: "site_link", role: "owner",
      venueLink: claimBody.link, termsVersion: VENUE_TERMS_VERSION, whatsappBookings: false,
    })]);
    const [access] = await env.admin.sql<{ staff: number; codes: number; claimedBy: string | null; isClaimed: boolean }[]>`
      select (select count(*) from public.venue_staff where user_id = ${me.userId})::int as staff,
             (select count(*) from public.whatsapp_claim_codes where claim_id = ${rows[0]!.id})::int as codes,
             claimed_by as "claimedBy", is_claimed as "isClaimed"
        from public.places where id = ${places[4]!}`;
    expect(access).toEqual({ staff: 0, codes: 0, claimedBy: null, isClaimed: false });
  });

  it("gives access only when a staff member says yes in the admin console", async () => {
    const me = await signIn(env);
    await me.client.call("requestPageClaim", { params: { placeId: places[5]! }, body: { ...claimBody, role: "manager" } });
    const [claim] = await claims(me.userId);
    const staff = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'curator')`;
    // The claimant can't decide their own request.
    await expect(env.admin.sql`select private.admin_claim_decide(${me.userId}, ${claim!.id}, 'verify')`).rejects.toThrow();
    await env.admin.sql`select private.admin_claim_decide(${staff.userId}, ${claim!.id}, 'verify')`;
    const [s] = await env.admin.sql<{ role: string }[]>`select role from public.venue_staff where user_id = ${me.userId} and place_id = ${places[5]!}`;
    expect(s?.role).toBe("manager");
  });

  it("keeps one waiting request however often it is sent", async () => {
    const me = await signIn(env);
    const send = () => me.client.call("requestPageClaim", { params: { placeId: places[6]! }, body: claimBody });
    const all = await Promise.all([send(), send(), send()]);
    expect(all.filter((r) => !r.repeat)).toHaveLength(1);
    expect(await send()).toEqual({ received: true, status: "waiting", repeat: true });
    expect(await claims(me.userId)).toHaveLength(1);
  });

  it("stops a person at the daily limit", async () => {
    const me = await signIn(env);
    const send = (i: number) => me.raw("POST", `/places/${places[7 + i]}/claim-requests`, claimBody);
    for (let i = 0; i < PAGE_CLAIMS_PER_DAY; i++) expect((await send(i)).status).toBe(201);
    expect((await send(PAGE_CLAIMS_PER_DAY)).status).toBe(429);
    expect(await claims(me.userId)).toHaveLength(PAGE_CLAIMS_PER_DAY);
  });

  it("makes a turned-down person wait before asking for that page again", async () => {
    const me = await signIn(env);
    const send = () => me.raw("POST", `/places/${places[11]}/claim-requests`, claimBody);
    expect((await send()).status).toBe(201);
    await env.admin.sql`update public.venue_claims set status = 'rejected', ended_at = now() where user_id = ${me.userId}`;
    expect((await send()).status).toBe(409);
    await env.admin.sql`update public.venue_claims set ended_at = now() - interval '8 days' where user_id = ${me.userId}`;
    expect((await send()).status).toBe(201);
    expect(await claims(me.userId)).toHaveLength(2);
  });

  it("refuses a page that is already claimed", async () => {
    const owner = await signIn(env);
    const other = await signIn(env);
    await env.admin.sql`update public.places set claimed_by = ${owner.userId} where id = ${places[12]!}`;
    const res = await other.raw("POST", `/places/${places[12]}/claim-requests`, claimBody);
    expect(res.status).toBe(409);
    expect(await claims(other.userId)).toHaveLength(0);
  });

  it("refuses bad links, other terms, extra fields and places that aren't listed", async () => {
    const me = await signIn(env);
    const send = async (body: unknown, placeId = places[13]!) => (await me.raw("POST", `/places/${placeId}/claim-requests`, body)).status;
    for (const link of ["javascript:alert(1)", "http://localhost/me", "http://10.0.0.1/x", "https://user:pass@example.com", "saffron.example.com", ""])
      expect(await send({ ...claimBody, link }), link).toBe(400);
    expect(await send({ ...claimBody, termsVersion: "VT-0" })).toBe(400);
    expect(await send({ role: "owner", link: claimBody.link })).toBe(400);
    expect(await send({ ...claimBody, status: "verified" })).toBe(400);
    expect(await send({ ...claimBody, role: "founder" })).toBe(400);
    expect(await send(claimBody, randomUUID())).toBe(404);
    expect(await claims(me.userId)).toHaveLength(0);
  });
});
