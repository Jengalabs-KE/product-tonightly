import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Deps } from "../../../deps";
import type { Tx } from "../../../lib/db";
import { loadWhatsappConfig } from "../config";
import { WA_TEST_KEYS } from "../../../../test/wa-keys";
import { AgentOutbox } from "../adapters";
import { DbBookingPort, diffPeople, loadPeople, PEOPLE_KIND, writePeople } from "../people";
import { whatsappHandlers } from "../routes";
import { API_CONFIG, FRIEND, ORGANISER, simGateway } from "./support";

/**
 * The same SQL, against a real Postgres. Set PEOPLE_TEST_PG_URL to a throwaway server (for example
 * postgresql://postgres@127.0.0.1:54499/postgres); the test makes its own database, builds the tables from
 * the migration files themselves (whatsapp_state, whatsapp_agent_events, then people.migration.sql) and drops it.
 * Without the variable these tests are skipped and say so.
 */
const PG_URL = process.env.PEOPLE_TEST_PG_URL;
const migration = (f: string) => readFileSync(new URL(`../../../../../../supabase/migrations/${f}`, import.meta.url), "utf8");
const tableSql = (sql: string, name: string) => {
  const start = sql.indexOf(`create table public.${name} (`);
  if (start < 0) throw new Error(`no ${name} in the migration`);
  return sql.slice(start, sql.indexOf("\n);", start) + 3);
};

describe.skipIf(!PG_URL)("the people SQL on a real Postgres", () => {
  const dbName = `people_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let deps: Deps;

  beforeAll(async () => {
    admin = postgres(PG_URL!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database ${dbName}`);
    const u = new URL(PG_URL!);
    u.pathname = `/${dbName}`;
    // The same settings as lib/db.ts: column names come back in camelCase, and undefined becomes null.
    sql = postgres(u.toString(), { max: 2, onnotice: () => {}, transform: { column: { from: postgres.toCamel }, undefined: null } });
    const b22 = migration("20261202140000_b22_01_whatsapp.sql");
    await sql.unsafe(tableSql(b22, "whatsapp_state"));
    await sql.unsafe(tableSql(b22, "whatsapp_agent_events"));
    await sql.unsafe(readFileSync(new URL("../people.migration.sql", import.meta.url), "utf8"));
    // The tables the routes only read, as small as their columns we use (the real ones carry foreign keys to users).
    await sql.unsafe(`
      create table public.whatsapp_contacts (phone_hash text primary key, user_id uuid);
      create table public.whatsapp_member_links (member_ref text primary key, phone_hash text not null);
      create table public.jobs (id bigint generated always as identity primary key, kind text not null, payload jsonb not null, run_at timestamptz not null,
        priority int not null, max_attempts int not null, dedupe_key text, state text not null default 'queued');
      create unique index jobs_dedupe on public.jobs (dedupe_key) where state = 'queued';
      create schema private;
      create table public.paused_city (slug text);
      -- Stands in for the real pause switches: one paused city, or none.
      create function private.agent_pauses_on(text, uuid default null, text default null) returns table (agent boolean, venue boolean, city boolean)
        language sql as 'select false, false, $1 = ''plan_manager'' and $3 = (select slug from public.paused_city)';`);
    deps = {
      config: {},
      db: { service: async (_actor: unknown, fn: (tx: Tx) => unknown) => sql.begin((tx) => fn(tx as unknown as Tx) as never) },
      log: { warn() {}, info() {}, error() {} },
      limiter: { hit: async () => {} },
    } as unknown as Deps;
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists ${dbName} with (force)`);
    await admin?.end();
  });

  it("the migration lets the new kind in, twice, and still refuses an unknown kind", async () => {
    await sql.unsafe(readFileSync(new URL("../people.migration.sql", import.meta.url), "utf8"));
    await expect(sql`insert into public.whatsapp_state (kind, key, value) values ('peopleSession', 'x', '{}')`).resolves.toBeDefined();
    await expect(sql`insert into public.whatsapp_state (kind, key, value) values ('somethingElse', 'x', '{}')`).rejects.toThrow(/check/);
    await sql`delete from public.whatsapp_state`;
  });

  it("plans are written, read back equal, updated in place and deleted", async () => {
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    const rows = a.gw.people.store.exportRows();
    await sql.begin((tx) => writePeople(tx as unknown as Tx, diffPeople(new Map(), rows)));
    const back = await sql.begin((tx) => loadPeople(tx as unknown as Tx));
    expect(JSON.parse(JSON.stringify([...back]))).toEqual(JSON.parse(JSON.stringify([...rows])));
    // an update changes the one row
    a.clock.set("2026-12-04T09:00:00Z");
    await a.gw.tick();
    const next = a.gw.people.store.exportRows();
    await sql.begin((tx) => writePeople(tx as unknown as Tx, diffPeople(rows, next)));
    const [row] = await sql<{ value: { status: string }; n: number }[]>`select value, (select count(*)::int from public.whatsapp_state where kind = ${PEOPLE_KIND}) as n from public.whatsapp_state where key = ${s.id}`;
    expect(row!.value.status).toBe("deciding");
    expect(row!.n).toBe(1);
    // a removed plan is deleted
    await sql.begin((tx) => writePeople(tx as unknown as Tx, diffPeople(next, new Map())));
    expect(await sql`select 1 from public.whatsapp_state where kind = ${PEOPLE_KIND}`).toHaveLength(0);
  });

  it("a second worker loads what the first saved and the plan goes on", async () => {
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    await sql.begin((tx) => writePeople(tx as unknown as Tx, diffPeople(new Map(), a.gw.people.store.exportRows())));
    const b = simGateway();
    b.gw.people.store.importRows(await sql.begin((tx) => loadPeople(tx as unknown as Tx)));
    b.clock.set("2026-12-04T09:00:00Z");
    await b.gw.tick(); // the cutoff: decided
    expect(b.gw.people.store.get(s.id)!.status).toBe("deciding");
    b.clock.set("2026-12-04T09:20:00Z");
    await b.gw.tick(); // 15 minutes later: locked
    expect(b.gw.people.store.get(s.id)!.status).toBe("on");
    await sql`delete from public.whatsapp_state`;
  });

  it("the hand-off is one agent-outbox row that the booking agent can read", async () => {
    const outbox = new AgentOutbox();
    const r = await new DbBookingPort(outbox).handOff({ sessionId: "pabc234def", code: "ABC234", organiserRef: "wa:ph_0123", placeName: "Saffron Yard", slot: new Date("2026-12-04T17:00:00Z"), partySize: 4, occasion: "dinner", requestedAt: new Date("2026-12-04T09:05:00Z") });
    expect(r.ok).toBe(true);
    await sql.begin((tx) => outbox.write(tx as unknown as Tx));
    const [e] = await sql<{ stream: string; type: string; planRef: string; payload: Record<string, unknown>; consumedAt: Date | null }[]>`select stream, type, plan_ref, payload, consumed_at from public.whatsapp_agent_events`;
    expect(e).toMatchObject({ stream: "booking", type: "book_requested", planRef: "pabc234def", consumedAt: null });
    expect(e!.payload).toMatchObject({ placeName: "Saffron Yard", partySize: 4, slot: "2026-12-04T17:00:00.000Z" });
    await sql`delete from public.whatsapp_agent_events`;
  });

  describe("the routes", () => {
    const wa = loadWhatsappConfig(API_CONFIG, WA_TEST_KEYS);
    const h = whatsappHandlers(wa);
    const user = (userId: string) => ({ userId, sessionId: "s", kind: "member" as const });
    let planId = "";
    const organiserId = randomUUID();
    const other = randomUUID();

    beforeAll(async () => {
      const a = simGateway();
      await a.say(ORGANISER, "start planning dinner Friday at 8, take everyone's suggestions");
      const s = a.gw.people.store.all()[0]!;
      planId = s.id;
      await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
      await a.say(FRIEND, `JOIN ${s.code}`, "Brian Demo");
      await a.tap(FRIEND, `v1:pp:cy:${s.id}`);
      await sql.begin((tx) => writePeople(tx as unknown as Tx, diffPeople(new Map(), a.gw.people.store.exportRows())));
      // The organiser's account is linked to their WhatsApp number; the friend's account is linked to theirs.
      await sql`insert into public.whatsapp_contacts (phone_hash, user_id) values (${a.gw.ctx.hasher.hash(ORGANISER)}, ${organiserId}), (${a.gw.ctx.hasher.hash(FRIEND)}, ${other})`;
    });

    const call = <K extends keyof ReturnType<typeof whatsappHandlers>>(name: K, userId: string, args: Record<string, unknown> = {}) =>
      (h[name] as unknown as (c: unknown) => Promise<unknown>)({ deps, user: user(userId), auth: user(userId), ip: "127.0.0.1", params: {}, query: {}, body: undefined, ...args });

    it("the organiser lists their plan: counts, options and the join link; no hash, no number, no names", async () => {
      const r = (await call("listMyWhatsappPlans", organiserId)) as { plans: Array<Record<string, unknown>> };
      expect(r.plans).toHaveLength(1);
      expect(r.plans[0]).toMatchObject({ id: planId, status: "collecting", occasion: "dinner", in: 2, out: 0, waiting: 0, takeSuggestions: true });
      expect(r.plans[0]!.joinLink).toMatch(/^https:\/\/wa\.me\/\d+\?text=JOIN%20[A-Z0-9]{6}$/);
      const text = JSON.stringify(r);
      expect(text).not.toMatch(/ph_[0-9a-f]{8}|Brian|Wanjiru/);
      expect(text).not.toContain(ORGANISER);
      expect(text).not.toContain(FRIEND);
    });

    it("a friend's account, an account with no WhatsApp number and a stranger see nothing, and get 'not found' for the plan", async () => {
      expect(await call("listMyWhatsappPlans", other)).toEqual({ plans: [] });
      expect(await call("listMyWhatsappPlans", randomUUID())).toEqual({ plans: [] });
      await expect(call("getMyWhatsappPlan", other, { params: { planId } })).rejects.toMatchObject({ status: 404 });
      await expect(call("commandMyWhatsappPlan", other, { params: { planId }, body: { action: "cancel" } })).rejects.toMatchObject({ status: 404 });
      expect(await sql`select 1 from public.jobs`).toHaveLength(0);
    });

    it("the organiser reads one plan; a plan id that is not theirs is 'not found'", async () => {
      expect(((await call("getMyWhatsappPlan", organiserId, { params: { planId } })) as { plan: { id: string } }).plan.id).toBe(planId);
      await expect(call("getMyWhatsappPlan", organiserId, { params: { planId: "pnoplan12345" } })).rejects.toMatchObject({ status: 404 });
    });

    it("a command is queued once for the worker, with the plan, the account and the action", async () => {
      expect(await call("commandMyWhatsappPlan", organiserId, { params: { planId }, body: { action: "lock" } })).toEqual({ queued: true });
      const jobs = await sql<{ kind: string; payload: Record<string, unknown> }[]>`select kind, payload from public.jobs`;
      expect(jobs).toHaveLength(1);
      expect(jobs[0]).toMatchObject({ kind: "whatsapp.command", payload: { name: "people_command", planId, userId: organiserId, action: "lock" } });
    });

    it("while Tilly is paused in the city a command is refused with a line, not queued and dropped; calling it off is taken", async () => {
      await sql`delete from public.jobs`;
      await sql`insert into public.paused_city values ('nairobi')`;
      for (const action of ["lock", "walk_in", "book"])
        await expect(call("commandMyWhatsappPlan", organiserId, { params: { planId }, body: { action } })).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/^Tilly is off for now/) });
      expect(await sql`select 1 from public.jobs`).toHaveLength(0);
      expect(await call("commandMyWhatsappPlan", organiserId, { params: { planId }, body: { action: "cancel" } })).toEqual({ queued: true });
      await sql`delete from public.paused_city`;
    });

    it("a command for a plan that has ended is refused", async () => {
      await sql`update public.whatsapp_state set value = jsonb_set(value, '{status}', '"cancelled"') where key = ${planId}`;
      await expect(call("commandMyWhatsappPlan", organiserId, { params: { planId }, body: { action: "book" } })).rejects.toMatchObject({ status: 409 });
    });
  });
});
