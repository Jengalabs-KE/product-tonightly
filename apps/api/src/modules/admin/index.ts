/**
 * `POST /admin/actions/{name}`: every staff action of the admin console, and
 * `GET /admin/weekly-summary`, the weekly summary of the test groups (pt5a), which takes steps 1 to
 * 4 below and then asks for the ops or founder role.
 *
 * In order, each refusal changing nothing:
 *   1. closed unless ADMIN_AUTH_URL and ADMIN_AUTH_ANON_KEY are set (auth.ts);
 *   2. the staff gateway header, if STAFF_GATEWAY_SECRET is set (as on every staff route);
 *   3. the bearer token, checked with the auth server; the actor is its user, never the body;
 *   4. an active account with a staff role, and a second factor outside local and test runs;
 *   5. an action from the fixed table, the role it needs, and input that fits its contract;
 *   6. `private.admin_<action>(staff ID, …)` in one transaction as service_role. The database
 *      checks the role again and writes the audit row. Tester codes are the API's own work
 *      (auth/testers.ts), with its own audit row, and so is Trending's "Run now" (the hourly job).
 * Every answer is an AdminResponse: `{ ok: true, result }` or `{ ok: false, error }`.
 */
import { Hono, type Context } from "hono";
import type { Deps } from "../../deps";
import { safeEqual } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { callerIp } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { checkStaffToken, loadAdminAuth, type AdminAuth } from "./auth";
import {
  adminActionRoutes,
  collectionActions,
  errorCodeFromSqlState,
  type AdminErrorCode,
  type AdminResponse,
  testerActions,
  type ActionSpec,
  type CollectionActionName,
  type TesterActionName,
  WEEKLY_SUMMARY_ROLES,
} from "./contract";
import { consoleActions, trendingRunAction } from "./console";
import { cancelTesterCode, createTesterCode, listTesterCodes } from "../auth/testers";
import { sendHeldPartyNews } from "../parties/jobs";
import { runTrendingNow } from "../places/trending";
import { weekOf, weeklyReport } from "../weekly";

export { adminActionRoutes } from "./contract";

export interface AdminOptions {
  /** Default: from the environment. Null closes the route. */
  auth?: AdminAuth | null;
  fetch?: typeof fetch;
}

const STATUS: Record<AdminErrorCode, 400 | 401 | 403 | 404 | 409 | 503> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unavailable: 503,
};

/** Shown when the database refused with its own words, which can name tables and constraints. */
const PLAIN: Record<AdminErrorCode, string> = {
  invalid: "That value is not allowed.",
  unauthenticated: "Sign in again.",
  forbidden: "You can't do that.",
  not_found: "We couldn't find that.",
  conflict: "That clashes with what is there now. Reload and try again.",
  unavailable: "The database could not do that. Try again.",
};

class Refusal extends Error {
  constructor(
    readonly code: AdminErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Every action a database function runs. */
const sqlActions = { ...collectionActions, ...consoleActions } as const satisfies Record<string, ActionSpec>;
export type SqlActionName = CollectionActionName | keyof typeof consoleActions;

type SqlValue = string | number | boolean | null;

/** The SQL call for an action: the staff ID first, then the inputs in the function's order. */
export function buildAdminCall(name: SqlActionName, actorId: string, input: Record<string, unknown>): { text: string; values: SqlValue[] } {
  const spec: ActionSpec["sql"] = sqlActions[name].sql;
  const values: SqlValue[] = [actorId];
  const params = ["$1::uuid"];
  for (const arg of spec.args) {
    const [key, cast] = arg.split(":") as [string, string | undefined];
    const v = input[key];
    const at = `$${values.length + 1}`;
    const json = cast === "jsonb" || cast === "text[]";
    // A cast value travels as text, so the driver leaves it alone: it would encode a list or an object a
    // second time, and cut a time to the millisecond (a report's `seen` must match to the microsecond).
    if (cast === "text[]") params.push(`array(select jsonb_array_elements_text(${at}::text::jsonb))`);
    else params.push(cast ? `${at}::text::${cast}` : at);
    values.push(v === undefined || v === null ? null : json ? JSON.stringify(v) : cast ? String(v) : (v as SqlValue));
  }
  // The function name comes from the fixed table, never from the request.
  return { text: `select private.${spec.fn}(${params.join(", ")}) as result`, values };
}

async function runTesterAction(deps: Deps, name: TesterActionName, actor: string, input: unknown): Promise<unknown> {
  try {
    if (name === "tester.list") return await listTesterCodes(deps);
    if (name === "tester.make") return await createTesterCode(deps, { ...testerActions[name].input.parse(input), actor });
    return await cancelTesterCode(deps, { ...testerActions[name].input.parse(input), actor });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    const code = ({ 400: "invalid", 403: "forbidden", 404: "not_found", 409: "conflict" } as const)[e.status];
    throw new Refusal(code ?? "unavailable", e.message);
  }
}

/** Steps 1 to 4 above: who is asking, and the staff roles they hold. Every console route starts here. */
async function staffCaller(deps: Deps, c: Context, auth: AdminAuth | null, fetchFn: typeof fetch | undefined): Promise<{ userId: string; roles: string[] }> {
  if (!auth) throw new Refusal("unavailable", "Staff actions are not switched on here.");
  const secret = deps.config.staffGatewaySecret;
  if (secret && !safeEqual(c.req.header("x-staff-gateway") ?? "", secret)) throw new Refusal("forbidden", "Staff tools open only through the staff gateway.");

  const token = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
  if (!token) throw new Refusal("unauthenticated", "Sign in with a staff account.");
  await deps.limiter.hit(CLASS_LIMITS.staff, `admin:ip:${ipKey(callerIp(c, deps.config.trustProxy))}`);
  const who = await checkStaffToken(auth, token, fetchFn);
  if (who.kind === "unavailable") throw new Refusal("unavailable", "Sign-in could not be checked. Try again.");
  if (who.kind === "refused") throw new Refusal("unauthenticated", "Sign in again.");

  const rows = await deps.db.service(null, (tx) => tx<{ role: string }[]>`
    select s.role from public.staff_roles s join public.users u on u.id = s.user_id
     where s.user_id = ${who.userId} and u.status = 'active' and u.deleted_at is null`);
  const roles = rows.map((r) => r.role);
  if (roles.length === 0) throw new Refusal("forbidden", "Only staff can do that.");
  const local = deps.config.env === "local" || deps.config.env === "test";
  if (!local && who.aal !== "aal2") throw new Refusal("unauthenticated", "Confirm your second factor first.");
  return { userId: who.userId, roles };
}

async function readWeekly(deps: Deps, c: Context, auth: AdminAuth | null, fetchFn: typeof fetch | undefined): Promise<unknown> {
  const who = await staffCaller(deps, c, auth, fetchFn);
  if (!who.roles.some((r) => WEEKLY_SUMMARY_ROLES.includes(r))) throw new Refusal("forbidden", "Your role cannot do that.");
  const week = weekOf(c.req.query("week"), new Date());
  if (!week) throw new Refusal("invalid", "Give the week as a date, like 2027-01-25.");
  return weeklyReport(deps, who.userId, week);
}

/** An account that this action gave back hears what the hosts of its parties did while it was paused. In the action's own transaction. */
async function afterGivenBack(tx: Tx, name: string, input: Record<string, unknown>): Promise<void> {
  if (!(name === "report.decide" && input.action === "restore") && !(name === "report.appeal" && input.outcome === "overturned")) return;
  const [u] = await tx<{ id: string }[]>`
    select u.id from public.reports r join public.users u on r.target_table = 'users' and u.id = r.target_id
     where r.id = ${String(input.reportId)} and u.status = 'active'`;
  if (u) await sendHeldPartyNews(tx, u.id);
}

async function runAction(deps: Deps, c: Context, auth: AdminAuth | null, fetchFn: typeof fetch | undefined): Promise<unknown> {
  const who = await staffCaller(deps, c, auth, fetchFn);
  const name = c.req.param("name") ?? "";
  const tester = Object.hasOwn(testerActions, name);
  const trendingRun = name === "trending.refresh";
  if (!tester && !trendingRun && !Object.hasOwn(sqlActions, name)) throw new Refusal("invalid", "Unknown action.");
  const spec = tester ? testerActions[name as TesterActionName] : trendingRun ? trendingRunAction : sqlActions[name as SqlActionName];
  const allowed: readonly string[] = spec.roles;
  if (!who.roles.some((r) => allowed.includes(r))) throw new Refusal("forbidden", "Your role cannot do that.");

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new Refusal("invalid", "Send a JSON body.");
  }
  const parsed = spec.input.safeParse(body);
  if (!parsed.success) throw new Refusal("invalid", parsed.error.issues[0]?.message ?? "Check the form.");

  if (tester) return runTesterAction(deps, name as TesterActionName, who.userId, parsed.data);
  if (trendingRun) return runTrendingNow(deps);
  const call = buildAdminCall(name as SqlActionName, who.userId, parsed.data as Record<string, unknown>);
  const [row] = await deps.db.service(who.userId, async (tx) => {
    const rows = await tx.unsafe(call.text, call.values);
    await afterGivenBack(tx, name, parsed.data as Record<string, unknown>);
    return rows;
  });
  return (row as { result?: unknown } | undefined)?.result ?? null;
}

function refusalOf(deps: Deps, c: Context, e: unknown): { code: AdminErrorCode; message: string } {
  if (e instanceof Refusal) return { code: e.code, message: e.message };
  // The rate limiter's own refusal: its words are written for the caller.
  if (e instanceof ApiError) return { code: "unavailable", message: e.message };
  const pg = e as { code?: string; message?: string; routine?: string };
  const code = errorCodeFromSqlState(pg.code);
  // Only a sentence one of our functions raised on purpose goes back to the staff member.
  if (code !== "unavailable" && pg.routine === "exec_stmt_raise" && pg.message) return { code, message: pg.message };
  if (code === "unavailable") deps.log.error("admin action failed", { action: c.req.param("name")?.slice(0, 60), code: pg.code, error: pg.message?.slice(0, 300) });
  return { code, message: PLAIN[code] };
}

export function mountAdmin(app: Hono, deps: Deps, opts: AdminOptions = {}): void {
  const auth = opts.auth === undefined ? loadAdminAuth() : opts.auth;
  const answer = (run: typeof runAction) => async (c: Context) => {
    try {
      const result = await run(deps, c, auth, opts.fetch);
      return c.json({ ok: true, result } satisfies AdminResponse, 200);
    } catch (e) {
      const error = refusalOf(deps, c, e);
      if (e instanceof ApiError && e.retryAfterSeconds) c.header("retry-after", String(e.retryAfterSeconds));
      return c.json({ ok: false, error } satisfies AdminResponse, STATUS[error.code]);
    }
  };
  app.post(adminActionRoutes.adminAction.path, answer(runAction));
  app.get(adminActionRoutes.adminWeeklySummary.path, answer(readWeekly));
}

/** The route on an app of its own, for tests outside this package. */
export function adminApp(deps: Deps, opts: AdminOptions = {}): Hono {
  const app = new Hono();
  mountAdmin(app, deps, opts);
  return app;
}
