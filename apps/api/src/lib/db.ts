import postgres from "postgres";

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;

/**
 * Database access. Every query runs inside a short transaction with an explicit role:
 *
 * - `service(actor, fn)`: as the service key (`service_role`), for writes that carry a rule. The
 *   API checks the rule in code first. `actor` is the person the API acts for; history and audit
 *   rows record it (supabase/README, "Who is acting").
 * - `asUser(userId, fn)`: as the signed-in person (`authenticated`), under row-level security.
 *   Reads that return people's data use this, so a bug in the API cannot show more than the
 *   database's own policies allow (private needs, votes, hidden pitchers).
 * - `asAnon(fn)`: as a signed-out visitor (`anon`).
 *
 * The connection's own login is used only to switch role. In production it is a dedicated login
 * that is a member of service_role, authenticated and anon, and nothing else.
 */
export class Db {
  constructor(readonly sql: Sql) {}

  service<T>(actor: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ role: "service_role" })}, true),
                      set_config('tonightly.actor', ${actor ?? ""}, true)`;
      return fn(tx);
    }) as Promise<T>;
  }

  asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      const claims = JSON.stringify({ sub: userId, role: "authenticated", aud: "authenticated" });
      await tx`select set_config('request.jwt.claims', ${claims}, true),
                      set_config('request.jwt.claim.sub', ${userId}, true),
                      set_config('request.jwt.claim.role', 'authenticated', true)`;
      return fn(tx);
    }) as Promise<T>;
  }

  asAnon<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) => {
      await tx.unsafe("set local role anon");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ role: "anon" })}, true)`;
      return fn(tx);
    }) as Promise<T>;
  }

  /** Signed in: as that person; signed out: as a visitor. */
  asCaller<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return userId ? this.asUser(userId, fn) : this.asAnon(fn);
  }

  close(): Promise<void> {
    return this.sql.end({ timeout: 5 });
  }
}

export function connect(url: string, opts: { max?: number } = {}): Db {
  const sql = postgres(url, {
    max: opts.max ?? 10,
    idle_timeout: 30,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => {},
    transform: { column: { from: postgres.toCamel }, undefined: null },
    types: {
      // bigint and numeric as plain numbers: money is in minor units, well inside 2^53.
      bigint: { to: 20, from: [20, 1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
    connection: { application_name: "tonightly-api" },
  });
  return new Db(sql);
}

/** ISO string for a timestamp column (or null). */
export function iso(d: Date | string | null | undefined): string | null {
  if (d === null || d === undefined) return null;
  return (d instanceof Date ? d : new Date(d)).toISOString();
}

export function isoReq(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString();
}
