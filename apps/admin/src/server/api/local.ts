/**
 * Stand-in for the API's admin module (B09) on a developer machine, until B09 serves
 * `/admin/actions/*`. It does what that module must do, and nothing more:
 *   1. checks the staff member's access token with the auth server and takes their ID from it;
 *   2. opens one transaction with only the service role's rights (`set local role service_role`);
 *   3. calls `private.admin_<action>(staff id, …)`, which checks the role again and writes the
 *      audit row in the same transaction.
 * It is refused when NODE_ENV=production. B09 can lift `runSqlAction` as it is.
 */
import pg from "pg";
import { adminActions, errorCodeFromSqlState, type AdminActionName, type AdminResponse } from "../../contract/admin.ts";

export interface SqlRunner {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/** Builds the SQL call for an action: actor first, then the inputs in the function's order. */
export function buildCall(name: AdminActionName, input: Record<string, unknown>): { text: string; values: unknown[] } {
  const spec = adminActions[name].sql;
  const values: unknown[] = [];
  const params: string[] = ["$1::uuid"];
  spec.args.forEach((arg, i) => {
    const [key, cast] = arg.split(":") as [string, string | undefined];
    const v = input[key];
    values.push(v === undefined ? null : cast === "jsonb" ? JSON.stringify(v) : v);
    params.push(cast ? `$${i + 2}::${cast}` : `$${i + 2}`);
  });
  // The function name comes from the fixed table above, never from the request.
  return { text: `select private.${spec.fn}(${params.join(", ")}) as result`, values };
}

/** Runs one action in its own transaction with the service role's rights. */
export async function runSqlAction(
  db: SqlRunner,
  actorId: string,
  name: AdminActionName,
  input: Record<string, unknown>,
  opts: { inTransaction?: boolean } = {},
): Promise<AdminResponse> {
  const call = buildCall(name, input);
  const own = !opts.inTransaction;
  try {
    if (own) await db.query("begin");
    await db.query("savepoint admin_action");
    await db.query("set local role service_role");
    const { rows } = await db.query(call.text, [actorId, ...call.values]);
    await db.query("reset role");
    await db.query("release savepoint admin_action");
    if (own) await db.query("commit");
    return { ok: true, result: rows[0]?.result ?? null };
  } catch (err) {
    const e = err as { code?: string; message?: string };
    try {
      await db.query("rollback to savepoint admin_action");
      await db.query("reset role");
      if (own) await db.query("rollback");
    } catch {
      // The connection is broken; the pool drops it.
    }
    const code = errorCodeFromSqlState(e.code);
    if (code === "unavailable") {
      // Not shown to staff (it can name tables and columns); kept in the server log.
      console.error(`admin action ${name} failed`, e.code, e.message);
      const hint = process.env.NODE_ENV === "test" ? ` (${e.code}: ${e.message})` : "";
      return { ok: false, error: { code, message: `The database could not do that. Try again.${hint}` } };
    }
    return { ok: false, error: { code, message: e.message ?? "Refused" } };
  }
}

let pool: pg.Pool | null = null;

export function localPool(url: string): pg.Pool {
  if (!pool) pool = new pg.Pool({ connectionString: url, max: 4, idleTimeoutMillis: 10_000 });
  return pool;
}

export async function runLocal(
  url: string,
  verifiedActorId: string,
  name: AdminActionName,
  input: Record<string, unknown>,
): Promise<AdminResponse> {
  if (process.env.NODE_ENV === "production") {
    return { ok: false, error: { code: "unavailable", message: "The local stand-in is off in production." } };
  }
  const client = await localPool(url).connect();
  try {
    return await runSqlAction(client, verifiedActorId, name, input);
  } finally {
    client.release();
  }
}
