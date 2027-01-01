/**
 * Database test harness. Each test file opens one connection and one transaction, applies this
 * branch's migration inside it, builds a small made-up world, and rolls everything back at the
 * end. Each test runs inside a savepoint. Nothing is left in the shared local database.
 *
 * Needs the local stack (127.0.0.1:54422). Set ADMIN_TEST_DB_URL to point elsewhere.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { buildWorld, personId } from "@tonightly/fixtures";
import { runSqlAction } from "../../src/server/api/local.ts";
import type { AdminActionName, AdminResponse, StaffRole } from "../../src/contract/admin.ts";

export const DB_URL = process.env.ADMIN_TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres";
const MIGRATIONS = join(import.meta.dirname, "../../../../supabase/migrations");

export function b21Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_b21_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** ps2011 (Data quality by area, the hand check): its views, tables and two actions. Applied after B21. */
export function ps2011Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_ps2011_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** ps30 (area advisories): its table and two actions. Applied after ps2011. */
export function ps30Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_ps30_advisory\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pu2 (Data quality by source): two views and a helper function, on top of ps2011's area rows. It redefines idecide-phone's report decision, so it is applied last. */
export function pu2Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pu2_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/**
 * The things-to-do migration (pex20) redefines three of B21's and B08's functions so they take an
 * activities target. Re-applying B21 above puts the old definitions back, so the same three are
 * applied again afterwards (only where the activities table exists, as on a full local stack).
 */
export function pexRedefinitions(): string[] {
  const file = readdirSync(MIGRATIONS).find((f) => /_pex_01_activities\.sql$/.test(f));
  if (!file) return [];
  const sql = readFileSync(join(MIGRATIONS, file), "utf8");
  const out: string[] = [];
  for (const name of ["admin_takedown_targets", "admin_takedown_act", "optout_violations"]) {
    const m = new RegExp(`create or replace function private\\.${name}\\([\\s\\S]*?\\$\\$;`).exec(sql);
    if (m) out.push(m[0]);
  }
  return out;
}

/**
 * ps209 redefines two of B21's console functions (source.update passes its reason to the own-source
 * switch trigger; switch.set knows the own review-text switch), so they are applied again too.
 */
export function ps209Redefinitions(): string[] {
  const files = readdirSync(MIGRATIONS).filter((f) => /_ps209_.*\.sql$/.test(f)).sort();
  const sql = files.map((f) => readFileSync(join(MIGRATIONS, f), "utf8")).join("\n");
  return ["admin_source_update", "admin_switch_set"].flatMap((name) => {
    const m = new RegExp(`create or replace function private\\.${name}\\([\\s\\S]*?\\$\\$;`).exec(sql);
    return m ? [m[0]] : [];
  });
}

/**
 * pf25 (booking hand-offs) redefines B21's booking resolve and adds take-over and release, so it is
 * applied after everything above. The file is safe to run again.
 */
export function pf25Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pf25_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** optout-p1 redefines optout_violations after pex20, so it goes back on top. The file is safe to run again. */
export function optoutP1Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_optout_p1_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pxrep (reports): deciding a report needs the version staff read. Applied after B21; safe to run again. */
export function pxrepMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pxrep_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** idecide-phone: closing a report can take a guest's words out of the desk's copy. Redefines pxrep's decide, so it goes after it. */
export function idecidePhoneMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_idecide_phone_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pwfix-claims: a claim decision takes one more input. Replaces B21's function, so it goes after it; safe to run again. */
export function pwfixClaimsMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pwfix_claims_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pwfix-history: redefines B21's event edit and adds the place trail, so it goes after B21. Safe to run again. */
export function pwfixHistoryMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pwfix_history_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pwfix-takedowns: swapping a listing on an open request. Replaces B21's two takedown functions, so it goes last; safe to run again. */
export function pwfixTakedownsMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pwfix_takedowns_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pwfix-staffadd: staff added by work email, and the staff names view. Goes after B21; safe to run again. */
export function pwfixStaffaddMigrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pwfix_staffadd_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

/** pxread1: "last checked" stays the time of the read after a click. Redefines B21's publish and merge of a find and pwfix-history's event edit, so it goes after both; safe to run again. */
export function pxread1Migrations(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((f) => /_pxread1_.*\.sql$/.test(f))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));
}

export const fixtures = buildWorld();

export type Who = "curator" | "moderator" | "ops" | "founder" | "curator2" | "moderator2" | "member" | "suspended";

export interface World {
  users: Record<Who, string>;
  nairobi: string;
  vendor: string;
  page: string;
  place: string;
  place2: string;
  event: string;
  areaId: string | null;
}

export class Db {
  client: pg.Client;
  world!: World;
  constructor() {
    this.client = new pg.Client({ connectionString: DB_URL });
  }

  async open(): Promise<void> {
    await this.client.connect();
    await this.client.query("begin");
    for (const sql of b21Migrations()) await this.client.query(sql);
    if ((await this.client.query(`select to_regclass('public.activities') as t`)).rows[0].t) {
      for (const sql of pexRedefinitions()) await this.client.query(sql);
    }
    for (const sql of ps2011Migrations()) await this.client.query(sql);
    for (const sql of ps30Migrations()) await this.client.query(sql);
    for (const sql of ps209Redefinitions()) await this.client.query(sql);
    for (const sql of pf25Migrations()) await this.client.query(sql);
    for (const sql of pxrepMigrations()) await this.client.query(sql);
    for (const sql of idecidePhoneMigrations()) await this.client.query(sql);
    if ((await this.client.query(`select to_regprocedure('private.optout_url_key(text)') as f`)).rows[0].f) {
      for (const sql of optoutP1Migrations()) await this.client.query(sql);
    }
    for (const sql of pu2Migrations()) await this.client.query(sql);
    for (const sql of pwfixClaimsMigrations()) await this.client.query(sql);
    for (const sql of pwfixHistoryMigrations()) await this.client.query(sql);
    for (const sql of pwfixTakedownsMigrations()) await this.client.query(sql);
    for (const sql of pwfixStaffaddMigrations()) await this.client.query(sql);
    for (const sql of pxread1Migrations()) await this.client.query(sql);
    // As on a local stack (scripts/db-apply.sh); tests that need the second factor set it to true.
    await this.client.query(`insert into public.app_config (scope, key, value) values ('global', 'admin.require_aal2', 'false')
                             on conflict (scope, key) do update set value = 'false'`);
    this.world = await this.build();
  }

  async close(): Promise<void> {
    try {
      await this.client.query("rollback");
    } finally {
      await this.client.end();
    }
  }

  async q<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
    const r = await this.client.query(text, values);
    return r.rows as T[];
  }

  async one<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T> {
    const rows = await this.q<T>(text, values);
    if (rows.length !== 1) throw new Error(`expected one row, got ${rows.length}: ${text}`);
    return rows[0] as T;
  }

  async savepoint(): Promise<void> {
    await this.client.query("savepoint t");
  }
  async rollbackTo(): Promise<void> {
    await this.client.query("rollback to savepoint t");
    await this.client.query("reset role");
  }

  /** Runs an action as `who` exactly as the API would. */
  act(who: Who | string, name: AdminActionName, input: Record<string, unknown>): Promise<AdminResponse> {
    const actor = who in this.world.users ? this.world.users[who as Who] : who;
    return runSqlAction(this.client, actor, name, input, { inTransaction: true });
  }

  async ok(who: Who, name: AdminActionName, input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const r = await this.act(who, name, input);
    if (!r.ok) throw new Error(`${name} as ${who} failed: ${r.error.code} ${r.error.message}`);
    return (r.result ?? {}) as Record<string, unknown>;
  }

  /** Reads as a signed-in user under row-level security. */
  async asUser<T = Record<string, unknown>>(who: Who, text: string, values: unknown[] = [], aal: string | null = "aal1", iss: string | null = null): Promise<T[]> {
    const id = this.world.users[who];
    await this.client.query("savepoint as_user");
    try {
      await this.client.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [
        JSON.stringify({ sub: id, role: "authenticated", ...(aal ? { aal } : {}), ...(iss ? { iss } : {}) }),
        id,
      ]);
      await this.client.query("set local role authenticated");
      const r = await this.client.query(text, values);
      return r.rows as T[];
    } finally {
      await this.client.query("rollback to savepoint as_user");
      await this.client.query("reset role");
    }
  }

  private async user(name: string, role: StaffRole | null, status = "active"): Promise<string> {
    const id = randomUUID();
    await this.q(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@staff.example.test`]);
    await this.q(
      `insert into public.users (id, first_name, city_id, status)
       values ($1, $2, (select id from public.cities where slug = 'nairobi'), $3)`,
      [id, name, status],
    );
    if (role) await this.q(`insert into public.staff_roles (user_id, role) values ($1, $2)`, [id, role]);
    return id;
  }

  private async build(): Promise<World> {
    const people = fixtures.tables.users;
    const name = (key: string) => people.find((p) => p.id === personId(key))?.first_name ?? key;
    const users: Record<Who, string> = {
      curator: await this.user(name("rehema"), "curator"),
      curator2: await this.user(`${name("rehema")} (second)`, "curator"),
      moderator: await this.user(name("tom"), "moderator"),
      moderator2: await this.user(`${name("tom")} (second)`, "moderator"),
      ops: await this.user(name("wairimu"), "ops"),
      founder: await this.user(name("jabari"), "founder"),
      member: await this.user(name("amani"), null),
      suspended: await this.user("Suspended curator", "curator", "suspended"),
    };
    const nairobi = (await this.one<{ id: string }>(`select id from public.cities where slug = 'nairobi'`)).id;
    const vendor = (
      await this.one<{ id: string }>(
        `insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
         values ($1, 'vendor', 'Test vendor (fixture)', $2, 3, 0.6, 'vendor') returning id`,
        [`test-vendor-${randomUUID().slice(0, 8)}`, `https://vendor-${randomUUID().slice(0, 8)}.example.test`],
      )
    ).id;
    const page = (
      await this.one<{ id: string }>(
        `insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
         values ($1, 'site', 'Test listings page (fixture)', $2, 2, 0.75, 'public_page') returning id`,
        [`test-page-${randomUUID().slice(0, 8)}`, `https://listings-${randomUUID().slice(0, 8)}.example.test`],
      )
    ).id;
    const venues = fixtures.tables.places;
    const v1 = venues[0]!;
    const v2 = venues[1]!;
    const place = await this.placeFrom(vendor, v1.name, v1.category, v1.location.lat, v1.location.lng);
    const place2 = await this.placeFrom(vendor, `${v1.name} (duplicate)`, v1.category, v1.location.lat, v1.location.lng);
    void v2;
    const event = (
      await this.one<{ id: string }>(
        `insert into public.events (title, category, starts_at, place_id, listing_status, label, status, city_id)
         values ($1, 'nightlife', now() + interval '1 day', $2, 'live', 'found', 'scheduled', $3) returning id`,
        [fixtures.tables.events[0]!.title, place, nairobi],
      )
    ).id;
    const areaId = (await this.one<{ area_id: string | null }>(`select area_id from public.places where id = $1`, [place])).area_id;
    return { users, nairobi, vendor, page, place, place2, event, areaId };
  }

  /** A live place whose values come from `source` (as a loader writes it). */
  async placeFrom(source: string, name: string, category: string, lat: number, lng: number): Promise<string> {
    const key = (await this.one<{ key: string }>(`select key from public.sources where id = $1`, [source])).key;
    await this.q(`select set_config('tonightly.source', $1, true)`, [key]);
    const row = await this.one<{ id: string }>(
      `insert into public.places (name, category, location, listing_status, source_ids)
       values ($1, $2, extensions.st_setsrid(extensions.st_makepoint($4, $3), 4326)::extensions.geography, 'live', '{}')
       returning id`,
      [name, category, lat, lng],
    );
    await this.q(`select set_config('tonightly.source', '', true)`);
    return row.id;
  }

  /** A candidate and its queue item, as a discovery writer would add them. */
  async queueItem(opts: {
    kind: "place" | "event" | "venue_change" | "deal";
    fields: Record<string, unknown>;
    evidence?: Record<string, unknown>;
    source?: string;
    reasons?: string[];
    urgent?: boolean;
    confidence?: number;
    matchId?: string;
  }): Promise<{ item: string; candidate: string }> {
    const cand = await this.one<{ id: string }>(
      `insert into public.candidates (kind, fields, evidence, source_id, confidence, match_id, decision)
       values ($1, $2, $3, $4, $5, $6, 'queued') returning id`,
      [opts.kind, JSON.stringify(opts.fields), JSON.stringify(opts.evidence ?? {}), opts.source ?? this.world.page, opts.confidence ?? 0.75, opts.matchId ?? null],
    );
    const item = await this.one<{ id: string }>(
      `insert into public.verification_queue (candidate_id, reason_codes, urgent, due_by)
       values ($1, $2, $3, now() + interval '2 hours') returning id`,
      [cand.id, opts.reasons ?? ["mid_confidence"], opts.urgent ?? false],
    );
    return { item: item.id, candidate: cand.id };
  }

  /** When a report last changed, as the Moderation page gets it. */
  async seen(report: string): Promise<string> {
    return (await this.one<{ seen: string }>(`select to_json(updated_at) #>> '{}' as seen from public.reports where id = $1`, [report])).seen;
  }

  async audit(action: string, targetId: string): Promise<{ actor: string; detail: Record<string, unknown> }[]> {
    return this.q(`select actor, detail from public.audit_log where action = $1 and target_id = $2 order by seq`, [action, targetId]);
  }
}

export function expectOk(r: AdminResponse): Record<string, unknown> {
  if (!r.ok) throw new Error(`expected ok, got ${r.error.code}: ${r.error.message}`);
  return (r.result ?? {}) as Record<string, unknown>;
}

export function codeOf(r: AdminResponse): string {
  return r.ok ? "ok" : r.error.code;
}
