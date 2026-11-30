import postgres from "postgres";

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;

/**
 * What services/notify needs from the database: a short transaction as the service key.
 * apps/api's `Db` (src/lib/db.ts) has exactly this method, so the API and the worker pass their own.
 *
 * Queries here expect the API's column transform (snake_case in, camelCase out) and bigint as a
 * plain number; `connect` below builds a connection with the same options for scripts and tests.
 */
export interface NotifyDb {
  service<T>(actor: string | null, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export class ServiceDb implements NotifyDb {
  constructor(readonly sql: Sql) {}

  service<T>(actor: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ role: "service_role" })}, true),
                      set_config('tonightly.actor', ${actor ?? ""}, true)`;
      return fn(tx);
    }) as Promise<T>;
  }

  close(): Promise<void> {
    return this.sql.end({ timeout: 5 });
  }
}

export function connect(url: string, opts: { max?: number; application?: string } = {}): ServiceDb {
  const sql = postgres(url, {
    max: opts.max ?? 5,
    idle_timeout: 30,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => {},
    transform: { column: { from: postgres.toCamel }, undefined: null },
    types: {
      bigint: { to: 20, from: [20, 1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
    connection: { application_name: opts.application ?? "tonightly-notify" },
  });
  return new ServiceDb(sql);
}

/**
 * Scripts and tests may only touch this workstream's own databases, never the shared `postgres`
 * one (plan/05 section 4).
 */
export function ownDatabaseUrl(envName = "NOTIFY_DB_URL"): string {
  const url = process.env[envName] ?? "postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b24";
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/^tonightly_b24(_[a-z0-9_]+)?$/.test(name)) {
    throw new Error(`refusing to use database "${name}": only tonightly_b24 databases (set ${envName})`);
  }
  return url;
}
