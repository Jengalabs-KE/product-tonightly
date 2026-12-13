import "server-only";
import { errorCodeFromSqlState, type AdminResponse } from "../contract/admin.ts";
import { env } from "../server/env.ts";
import { localPool } from "../server/api/local.ts";
import type { SqlRunner } from "../server/api/local.ts";
import type { Staff } from "../server/session.ts";
import { authClient } from "../server/supabase.ts";
import { canRunCollection, collectionActions, type CollectionActionName } from "./contract.ts";

/** The SQL call for a collection action: actor first, then the inputs in the function's order. */
export function buildCollectionCall(name: CollectionActionName, input: Record<string, unknown>): { text: string; values: unknown[] } {
  const spec = collectionActions[name].sql;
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

/** Runs one collection action the way the admin stand-in runs the others: service role, one transaction, errors mapped. */
export async function runCollectionSql(
  db: SqlRunner,
  actorId: string,
  name: CollectionActionName,
  input: Record<string, unknown>,
  opts: { inTransaction?: boolean } = {},
): Promise<AdminResponse> {
  const call = buildCollectionCall(name, input);
  const own = !opts.inTransaction;
  try {
    if (own) await db.query("begin");
    await db.query("savepoint collection_action");
    await db.query("set local role service_role");
    const { rows } = await db.query(call.text, [actorId, ...call.values]);
    await db.query("reset role");
    await db.query("release savepoint collection_action");
    if (own) await db.query("commit");
    return { ok: true, result: rows[0]?.result ?? null };
  } catch (err) {
    const e = err as { code?: string; message?: string };
    try {
      await db.query("rollback to savepoint collection_action");
      await db.query("reset role");
      if (own) await db.query("rollback");
    } catch {
      // The connection is broken; the pool drops it.
    }
    const code = errorCodeFromSqlState(e.code);
    if (code === "unavailable") {
      console.error(`collection action ${name} failed`, e.code, e.message);
      const hint = process.env.NODE_ENV === "test" ? ` (${e.code}: ${e.message})` : "";
      return { ok: false, error: { code, message: `The database could not do that. Try again.${hint}` } };
    }
    return { ok: false, error: { code, message: e.message ?? "Refused" } };
  }
}

/**
 * The door for the collections screen: the role is checked here, the input against the contract,
 * and the database checks the role and every rule again. Same transport choices as the console's
 * other actions: the API (B09) when ADMIN_API_URL is set, else the local stand-in.
 */
export async function runCollectionAction(staff: Staff, name: string, rawInput: unknown): Promise<AdminResponse> {
  if (!Object.hasOwn(collectionActions, name)) return { ok: false, error: { code: "invalid", message: "Unknown action." } };
  const action = name as CollectionActionName;
  if (!canRunCollection(action, staff.roles)) return { ok: false, error: { code: "forbidden", message: "Your role cannot do that." } };
  const parsed = collectionActions[action].input.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: { code: "invalid", message: parsed.error.issues[0]?.message ?? "Check the form." } };
  const input = parsed.data as Record<string, unknown>;
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") return { ok: false, error: { code: "unauthenticated", message: "Confirm your second factor first." } };

  if (e.apiUrl) {
    try {
      const res = await fetch(`${e.apiUrl.replace(/\/$/, "")}/admin/actions/${action}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${staff.accessToken}`,
          ...(e.staffGatewaySecret ? { "x-staff-gateway": e.staffGatewaySecret } : {}),
        },
        body: JSON.stringify(input),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await res.json().catch(() => null)) as AdminResponse | null;
      if (body && typeof body === "object" && "ok" in body) return body;
      return { ok: false, error: { code: "unavailable", message: `The API answered ${res.status} without a usable body.` } };
    } catch {
      return { ok: false, error: { code: "unavailable", message: "The API could not be reached." } };
    }
  }

  if (e.localDbUrl) {
    if (process.env.NODE_ENV === "production") return { ok: false, error: { code: "unavailable", message: "The local stand-in is off in production." } };
    const { data, error } = await authClient().auth.getUser(staff.accessToken);
    if (error || !data.user || data.user.id !== staff.userId) return { ok: false, error: { code: "unauthenticated", message: "Sign in again." } };
    const client = await localPool(e.localDbUrl).connect();
    try {
      return await runCollectionSql(client, data.user.id, action, input);
    } finally {
      client.release();
    }
  }
  return { ok: false, error: { code: "unavailable", message: "No API is set (ADMIN_API_URL)." } };
}
