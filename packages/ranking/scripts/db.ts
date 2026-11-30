import pg from "pg";

/**
 * A connection to this workstream's own database (tonightly_b25 in the shared local stack).
 * RANKING_DB_URL overrides it; anything that does not name a tonightly_b25 database is refused,
 * so these scripts can never write to the shared database.
 */
export function databaseUrl(): string {
  const url = process.env.RANKING_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25";
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/^tonightly_b25(_[a-z0-9_]+)?$/.test(name)) {
    throw new Error(`refusing to use database "${name}": only tonightly_b25 databases (set RANKING_DB_URL)`);
  }
  return url;
}

export async function connect(): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: databaseUrl(), application_name: "b25-ranking" });
  await client.connect();
  return client;
}
