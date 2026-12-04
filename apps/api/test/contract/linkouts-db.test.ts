/**
 * Contract tests: link-outs against the real database (live listings only, links from the record,
 * counts kept in the database, reads for staff only).
 *
 * This is the real wiring: `testEnv` builds the app with `buildApp`, which mounts the link-out routes
 * with the database store, and the two tables come from the migration (test-db.sh applies it).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LINKOUT_MAX_KEYS_PER_NETWORK, linkoutDay } from "../../../../packages/analytics/src/linkouts";
import { mintVisitorToken, PgLinkoutStore } from "../../src/modules/linkouts";
import { LinkoutCounts } from "../../src/modules/linkouts/contract";
import { nairobi, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let staffAuth: Record<string, string>;
let staffId: string;
beforeAll(async () => {
  env = await testEnv();
  const staff = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'ops')`;
  staffId = staff.userId;
  staffAuth = { authorization: `Bearer ${staff.session.accessToken}` };
});
afterAll(async () => env.close());

const IP = "203.0.113.50";
const tap = (path: string, ip = IP) => env.app.request(path, { headers: { "x-forwarded-for": ip } });
const read = (path: string, headers: Record<string, string> = staffAuth) => env.app.request(path, { headers: { "x-forwarded-for": IP, ...headers } });
type Counts = { totals: Record<string, number>; days: { day: string; target: string; clicks: number }[] };

describe("link-outs read from live listings", () => {
  it("place and event links come from the record; hidden listings are not linked to", async () => {
    const [p1] = await seedPlaces(env, 1);
    const e1 = await seedEvent(env, p1!);
    const TICKET = `https://tickets.example/${randomUUID()}`;
    await env.admin.sql`update public.places set website = 'https://grill.example/' where id = ${p1!}`;
    await env.admin.sql`update public.events set ticket_url = ${TICKET} where id = ${e1}`;

    const site = await tap(`/out/place/${p1}/venue_site`);
    expect(site.status).toBe(302);
    expect(site.headers.get("location")).toBe("https://grill.example/");
    const ticket = await tap(`/out/event/${e1}/ticket`);
    expect(ticket.headers.get("location")).toBe(TICKET);
    const map = await tap(`/out/event/${e1}/directions`);
    expect(map.headers.get("location")).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-1\.29,36\.78$/);
    expect((await tap(`/out/event/${e1}/ticket?to=${encodeURIComponent("https://evil.example/")}`)).status).toBe(400);
    expect((await tap(`/out/event/${e1}/ticket?to=${encodeURIComponent(TICKET)}`)).status).toBe(400); // no `to` at all, not even the record's own

    // The answer has the shape the contract table promises.
    const counts = LinkoutCounts.parse(await (await read(`/events/${e1}/linkouts`)).json());
    expect(counts.subject).toEqual({ kind: "event", id: e1 });
    expect(counts.totals).toEqual({ ticket: 1, venue_site: 0, directions: 1, ride: 0 });

    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${p1!}`;
    expect((await tap(`/out/place/${p1}/venue_site`)).status).toBe(404);
    expect((await read(`/places/${p1}/linkouts`)).status).toBe(404);
  });

  it("an event with its own venue location and no place still gets directions and a ride", async () => {
    const city = await nairobi(env);
    const [e] = await env.admin.sql<{ id: string }[]>`
      insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, venue_location, price_from_minor, currency)
      values ('Park festival', 'events', now() + interval '1 day', now() + interval '1 day 4 hours', ${city}, 'live', 'verified',
              extensions.st_setsrid(extensions.st_makepoint(36.8, -1.3), 4326)::extensions.geography, 0, 'KES') returning id`;
    const r = await tap(`/out/event/${e!.id}/directions`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toContain("destination=-1.3,36.8");
    expect((await tap(`/out/event/${e!.id}/ride`)).status).toBe(302);
  });

  it("a place counts its days in its own city's time zone", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://zone.example/' where id = ${p!}`;
    const [c] = await env.admin.sql<{ id: string }[]>`
      insert into public.cities (slug, name, country, time_zone, currency, launched)
      values (${`zone-${randomUUID().slice(0, 6)}`}, 'Zone City', 'NZ', 'Pacific/Auckland', 'NZD', false) returning id`;
    await env.admin.sql`update public.places set city_id = ${c!.id} where id = ${p!}`;
    await tap(`/out/place/${p!}/venue_site`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const out = (await (await read(`/places/${p!}/linkouts?days=1`)).json()) as Counts & { to: string };
    expect(out.to).toBe(today);
    expect(out.days).toEqual([{ day: today, target: "venue_site", clicks: 1 }]);
  });
});

describe("counts are kept in the database", () => {
  it("counts survive a new store instance, two stores share one count, and one person counts once", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://shared.example/' where id = ${p!}`;
    const a = new PgLinkoutStore(env.deps.db);
    const b = new PgLinkoutStore(env.deps.db);
    const subject = { kind: "place" as const, id: p! };
    const day = "2026-12-02";
    expect(await a.record({ subject, target: "ticket", day, visitorKey: "k1", networkKey: "n1" })).toBe(true);
    expect(await b.record({ subject, target: "ticket", day, visitorKey: "k1", networkKey: "n1" })).toBe(false); // same person, other process
    expect(await b.record({ subject, target: "ticket", day, visitorKey: "k2", networkKey: "n1" })).toBe(true);
    const fresh = new PgLinkoutStore(env.deps.db); // a restart
    expect(await fresh.daily(subject, day, day)).toEqual([{ day, target: "ticket", clicks: 2 }]);
    expect(await a.daily(subject, day, day)).toEqual(await b.daily(subject, day, day));
    // Concurrent taps from many processes agree.
    await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? a : b).record({ subject, target: "directions", day, visitorKey: `c${i}`, networkKey: null })));
    expect((await fresh.daily(subject, day, day)).find((r) => r.target === "directions")?.clicks).toBe(10);
  });

  it("the network cap holds in the database; old visitor rows are dropped after two days", async () => {
    const [p] = await seedPlaces(env, 1);
    const store = new PgLinkoutStore(env.deps.db);
    const subject = { kind: "place" as const, id: p! };
    for (let i = 0; i < LINKOUT_MAX_KEYS_PER_NETWORK + 10; i++) await store.record({ subject, target: "ticket", day: "2026-12-02", visitorKey: `v${i}`, networkKey: "net-a" });
    expect((await store.daily(subject, "2026-12-02", "2026-12-02"))[0]!.clicks).toBe(LINKOUT_MAX_KEYS_PER_NETWORK + 1);
    await store.record({ subject, target: "ticket", day: "2026-12-05", visitorKey: "later", networkKey: null });
    const n = (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.linkout_seen where subject_id = ${p!} and day = '2026-12-02'`)[0]!.n;
    expect(n).toBe(0);
    const clicks = (await env.admin.sql<{ clicks: number }[]>`select clicks::int from public.linkout_daily where subject_id = ${p!} and day = '2026-12-02'`)[0]!.clicks;
    expect(clicks).toBe(LINKOUT_MAX_KEYS_PER_NETWORK + 1); // the counts stay
  });

  it("through the routes: 30 signed-in people on one IP count 30; 30 signed-out taps with made-up user agents from one IP count 21", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://crowd.example/' where id = ${p!}`;
    for (let i = 0; i < 30; i++) {
      const u = await signIn(env);
      await env.app.request(`/out/place/${p}/venue_site`, { headers: { "x-forwarded-for": "203.0.113.77", authorization: `Bearer ${u.session.accessToken}` } });
    }
    const sum = async (id: string) => (await env.admin.sql<{ clicks: number }[]>`select coalesce(sum(clicks),0)::int as clicks from public.linkout_daily where subject_id = ${id}`)[0]!.clicks;
    expect(await sum(p!)).toBe(30);
    const [q] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://crowd2.example/' where id = ${q!}`;
    // Signed out: one network, made-up user agents. Without a user agent change they would count once.
    for (let i = 0; i < 30; i++) await env.app.request(`/out/place/${q}/venue_site`, { headers: { "x-forwarded-for": "203.0.113.78", "user-agent": `Made-Up/${i}` } });
    expect(await sum(q!)).toBe(21);
  });

  it("through the routes: 4 people on one IP count 4 and the numbers are in the table", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://four.example/' where id = ${p!}`;
    for (let i = 0; i < 4; i++) await tap(`/out/place/${p}/venue_site?v=${mintVisitorToken(env.deps, randomUUID())}`);
    const clicks = (await env.admin.sql<{ clicks: number }[]>`select sum(clicks)::int as clicks from public.linkout_daily where subject_id = ${p!}`)[0]!.clicks;
    expect(clicks).toBe(4);
  });
});

describe("the two tables are for the API only", () => {
  it("row-level security is on, and the app roles (signed out, signed in) can neither read nor write them", async () => {
    const tables = ["linkout_daily", "linkout_seen"];
    const rows = await env.admin.sql<{ name: string; rls: boolean }[]>`
      select c.relname::text as name, c.relrowsecurity as rls from pg_class c
       where c.relnamespace = 'public'::regnamespace and c.relname in ${env.admin.sql(tables)} order by 1`;
    expect(rows.map((r) => ({ name: r.name, rls: r.rls }))).toEqual(tables.map((name) => ({ name, rls: true })));

    const member = await signIn(env);
    const refused = async (run: Promise<unknown>) => run.then(() => "ok", (e: { code?: string }) => e.code ?? "error");
    for (const t of tables) {
      for (const sql of [
        `select 1 from public.${t}`,
        `insert into public.${t} default values`,
        `update public.${t} set day = day`,
        `delete from public.${t}`,
      ]) {
        expect(await refused(env.deps.db.asAnon((tx) => tx.unsafe(sql))), `anon: ${sql}`).toBe("42501");
        expect(await refused(env.deps.db.asUser(member.userId, (tx) => tx.unsafe(sql))), `signed in: ${sql}`).toBe("42501");
      }
      // The API's own role can read them: the refusals above are about the role, not a missing table.
      expect(await refused(env.deps.db.service(null, (tx) => tx.unsafe(`select 1 from public.${t} limit 1`))), `service: ${t}`).toBe("ok");
    }
  });
});

describe("who may read the counts", () => {
  it("staff only: signed out, signed in without a role, and a revoked session are refused", async () => {
    const [p] = await seedPlaces(env, 1);
    expect((await read(`/places/${p}/linkouts`, {})).status).toBe(401);
    expect((await read(`/events/${randomUUID()}/linkouts`, {})).status).toBe(401);
    const member = await signIn(env);
    const asMember = { authorization: `Bearer ${member.session.accessToken}` };
    expect((await read(`/places/${p}/linkouts`, asMember)).status).toBe(403);
    expect((await read(`/events/${randomUUID()}/linkouts`, asMember)).status).toBe(403);
    expect((await read(`/places/${p}/linkouts`)).status).toBe(200);
    await env.admin.sql`update public.api_sessions set revoked_at = now() where user_id = ${staffId}`;
    expect((await read(`/places/${p}/linkouts`)).status).toBe(401);
  });

  it("a suspended staff account is told so (403); a deleted one is signed out (401)", async () => {
    const [p] = await seedPlaces(env, 1);
    const asStaff = async () => {
      const s = await signIn(env);
      await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops')`;
      return { id: s.userId, headers: { authorization: `Bearer ${s.session.accessToken}` } };
    };
    const a = await asStaff();
    expect((await read(`/places/${p}/linkouts`, a.headers)).status).toBe(200);
    await env.admin.sql`update public.users set status = 'suspended' where id = ${a.id}`;
    const suspended = await read(`/places/${p}/linkouts`, a.headers);
    expect(suspended.status).toBe(403);
    expect(JSON.stringify(await suspended.json())).toContain("This account is suspended.");
    const b = await asStaff();
    await env.admin.sql`update public.users set deleted_at = now() where id = ${b.id}`;
    expect((await read(`/places/${p}/linkouts`, b.headers)).status).toBe(401);
  });
});

describe("a count that cannot get its lock still redirects", () => {
  it("lock_timeout: the tap answers 302 and the count is skipped", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://locked.example/' where id = ${p!}`;
    const [zone] = await env.admin.sql<{ tz: string }[]>`select coalesce(c.time_zone, 'Africa/Nairobi') as tz from public.places p left join public.cities c on c.id = p.city_id where p.id = ${p!}`;
    const day = linkoutDay(new Date(), zone!.tz);
    const key = `linkout|${day}|place|${p}|venue_site`;
    const started = Date.now();
    // Another session holds the advisory lock of this listing, target and day while the tap arrives.
    const res = await env.admin.sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      return tap(`/out/place/${p}/venue_site?v=${mintVisitorToken(env.deps, randomUUID())}`);
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://locked.example/");
    expect(Date.now() - started).toBeGreaterThanOrEqual(400); // it did wait for the lock, then gave up
    const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.linkout_daily where subject_id = ${p!}`;
    expect(row!.n).toBe(0);
  });
});
