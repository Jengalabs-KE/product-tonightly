/**
 * Delete my account and download my data (B37r, docs/product/12 "Data rights").
 *
 * Deletion: the request marks the account (`users.deleted_at`, DELETION_GRACE_DAYS ahead), records a
 * `data_requests` row and signs the person out on every other device; the asking session can undo until its
 * access token runs out (about 15 minutes; see UNDO_MINUTES). The nightly `system.retention_sweep` job then runs `private.delete_account` (B08), which
 * removes the account and everything that names it, keeps Takes only as "former user" if the person
 * asked, and leaves no raw identifier behind.
 *
 * A pending deletion also drops the person's open Square up at once (cancelled, M-Pesa number cleared), so
 * the Plan does not see the number for the grace week. Keeping the account does not restore it.
 *
 * Download: `private.export_user_data` (B08) collects every row that is the caller's own; we add a
 * plain-English README and send both as a zip. Nobody else's rows can be in it: the function selects
 * by the caller's ID only, and leaves out rows where the caller is merely named by someone else
 * (blocks, contact matches, payments to an organiser).
 */
import type { Tx } from "../../lib/db";
import { iso } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { DELETION_GRACE_DAYS, type DeletionStatus, type PrivacyRouteName } from "./contract";
import type { PrivacyCtx } from "./binder";
import { buildZip } from "./zip";

/**
 * Cap on how long the session that asked for deletion lives. In practice the person can undo until that
 * session's access token runs out (about 15 minutes), because sign-in and refresh do not yet accept an
 * account whose deletion is pending (README, "Needs the auth owner").
 */
export const UNDO_MINUTES = 30;

export type PrivacyHandler = (ctx: PrivacyCtx) => Promise<unknown>;
export type PrivacyHandlers = Record<PrivacyRouteName, PrivacyHandler>;

async function readStatus(tx: Tx, userId: string): Promise<DeletionStatus> {
  const [u] = await tx<{ deletedAt: Date | null }[]>`select deleted_at from public.users where id = ${userId}`;
  if (!u) throw new ApiError(401, "session_ended", "This account no longer exists.");
  if (!u.deletedAt) return { scheduled: false, deleteAt: null, keepTakes: false, dueBy: null };
  const [req] = await tx<{ keepTakes: boolean | null; dueDate: string }[]>`
    select (detail ->> 'keep_takes')::boolean as keep_takes, to_char(due_date, 'YYYY-MM-DD') as due_date
      from public.data_requests where user_id = ${userId} and type = 'delete' and status in ('received', 'in_progress')
     order by created_at desc limit 1`;
  return { scheduled: true, deleteAt: iso(u.deletedAt), keepTakes: req?.keepTakes ?? false, dueBy: req?.dueDate ?? null };
}

/** Values we keep only as hashes or sealed boxes. They mean nothing outside our systems, so the file says so. */
const SEALED = /(_hash|_enc|_hmac)$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export const OTHER_PERSON = "[another person]";

/**
 * Sections where the person is only named as the staff member who decided something (a report, a
 * takedown, a queue item). The rows are other people's cases and hold their free text, so the
 * download leaves them out and says how many there were.
 */
export const STAFF_DECISION_SECTIONS: ReadonlySet<string> = new Set([
  "moderation_actions.staff_id", "reports.decided_by", "verification_queue.assigned_to",
  "verification_queue.decided_by", "takedown_requests.decided_by", "venue_changes.checked_by",
  "spot_checks.checked_by", "merges.by_staff", "agent_pauses.set_by", "staff_roles.granted_by",
  "purge_runs.requested_by", "payer_pauses.lifted_by",
]);

/** History sections: `<table>_history.changed_by` holds the OLD row of a record the caller only changed. */
const HISTORY_SECTION = /_history\.changed_by$/;

/**
 * Takes out of the export document what is about other people's cases: the staff-decision sections
 * (all dropped) and every `<table>_history.changed_by` section (kept only for rows whose old row is the
 * caller's own, i.e. `row_data.author_id` is the caller). Counts of what was left out go in `staff_decisions`.
 */
export function withoutStaffDecisions(doc: Record<string, unknown>, userId: string): Record<string, unknown> {
  const tables = { ...((doc.tables as Record<string, unknown[]> | undefined) ?? {}) };
  const counts: Record<string, number> = {};
  for (const name of Object.keys(tables)) {
    const rows = Array.isArray(tables[name]) ? tables[name]! : [];
    if (STAFF_DECISION_SECTIONS.has(name)) {
      counts[name] = rows.length;
      delete tables[name];
    } else if (HISTORY_SECTION.test(name)) {
      const own = rows.filter((r) => {
        const data = (r as { row_data?: { author_id?: unknown } } | null)?.row_data;
        return typeof data?.author_id === "string" && data.author_id.toLowerCase() === userId.toLowerCase();
      });
      if (rows.length > own.length) counts[name] = rows.length - own.length;
      if (own.length) tables[name] = own;
      else delete tables[name];
    }
  }
  return Object.keys(counts).length ? { ...doc, tables, staff_decisions: counts } : { ...doc, tables };
}

/**
 * The file as the person gets it: sealed values marked as such, and every other person's account ID
 * replaced (a row about you can name someone else: who follows you, who invited you).
 */
export function plainExport(value: unknown, others: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) return value.map((v) => plainExport(v, others));
  if (typeof value === "string") return others.has(value.toLowerCase()) ? OTHER_PERSON : value;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SEALED.test(k) && v !== null ? "[stored sealed; we cannot read it back]" : plainExport(v, others);
    }
    return out;
  }
  return value;
}

/** Account IDs in the document that are not the caller's. */
async function otherPeople(tx: Tx, userId: string, doc: unknown): Promise<Set<string>> {
  const ids = [...new Set((JSON.stringify(doc).match(UUID) ?? []).map((x) => x.toLowerCase()))].filter((x) => x !== userId);
  if (ids.length === 0) return new Set();
  const rows = await tx<{ id: string }[]>`
    select id::text from public.users where id = any(${ids}::uuid[])`;
  return new Set(rows.map((r) => r.id));
}

function readme(exportedAt: string, sections: string[]): string {
  return [
    "Your Plansy data",
    "================",
    "",
    `Made on ${exportedAt} (UTC), at your request.`,
    "",
    "This file and data.json hold everything we keep that is yours: your account, profile, consents,",
    "plans you are in, your votes and messages, your Takes, saves, follows and bookings.",
    "Other people's data is not in it, even when you planned with them: where a row about you names",
    "someone else (who follows you, who invited you), it says \"[another person]\".",
    "",
    "Phone numbers and some contact details are stored sealed (encrypted or hashed). We cannot read",
    "them back, so the file shows them as \"stored sealed\". Photos and voice notes are listed by their",
    "file path; ask us for the files themselves if you need them.",
    "",
    "Cases other people decided or records you only changed (reports, takedowns, edits to other people's",
    "Takes or places) are not included; \"staff_decisions\" in data.json only counts how many we left out.",
    "",
    "Sections in data.json (table.column that links the row to you):",
    ...sections.map((s) => `  - ${s}`),
    "",
    "Your rights under the Kenya Data Protection Act 2019: correct anything wrong in Settings, delete",
    "your account in Settings > Privacy, or complain to the Office of the Data Protection Commissioner.",
    "",
  ].join("\n");
}

export const privacyHandlers: PrivacyHandlers = {
  getAccountDeletion: async ({ deps, user }) => deps.db.service(user.userId, (tx) => readStatus(tx, user.userId)),

  requestAccountDeletion: async ({ deps, user, body }) => {
    const { keepTakes } = body as { confirm: "DELETE"; keepTakes: boolean };
    return deps.db.service(user.userId, async (tx) => {
      const [u] = await tx<{ deletedAt: Date | null }[]>`select deleted_at from public.users where id = ${user.userId} for update`;
      if (!u) throw new ApiError(401, "session_ended", "This account no longer exists.");
      // Asked twice: the first date stands (the database refuses to push a deletion back).
      if (u.deletedAt) return readStatus(tx, user.userId);
      const [d] = await tx<{ deleteAt: Date }[]>`
        update public.users set deleted_at = now() + make_interval(days => ${DELETION_GRACE_DAYS}), updated_at = now()
         where id = ${user.userId} returning deleted_at as delete_at`;
      // A pending deletion drops the person's open Square up now: it is cancelled and the M-Pesa number
      // cleared, so the Plan sees none and a member can make a new one. Keeping the account does not bring it back.
      await tx`
        update public.square_ups
           set status = case when status = 'open' then 'cancelled' else status end,
               pay_to_number = null, updated_at = now()
         where created_by = ${user.userId} and (status = 'open' or pay_to_number is not null)`;
      await tx`
        insert into public.data_requests (user_id, type, status, detail, due_date)
        values (${user.userId}, 'delete', 'received',
                ${tx.json({ keep_takes: keepTakes, grace_days: DELETION_GRACE_DAYS, delete_at: iso(d!.deleteAt) })},
                (${d!.deleteAt}::timestamptz)::date + 1)`;
      // Signed out everywhere else at once. This session stays for UNDO_MINUTES so "Keep my account"
      // works on the spot (the rest of the API already treats it as signed out); then it ends too.
      await tx`update public.api_sessions set revoked_at = now(), revoked_reason = 'account', updated_at = now()
                where user_id = ${user.userId} and id <> ${user.sessionId} and revoked_at is null`;
      await tx`update public.api_sessions set expires_at = least(expires_at, now() + make_interval(mins => ${UNDO_MINUTES})), updated_at = now()
                where id = ${user.sessionId}`;
      await tx`select private.log('account_deletion_requested', 'users', ${user.userId}, ${tx.json({ keep_takes: keepTakes })})`;
      return readStatus(tx, user.userId);
    });
  },

  cancelAccountDeletion: async ({ deps, user }) =>
    deps.db.service(user.userId, async (tx) => {
      const [u] = await tx<{ deletedAt: Date | null }[]>`select deleted_at from public.users where id = ${user.userId} for update`;
      if (!u) throw new ApiError(401, "session_ended", "This account no longer exists.");
      if (u.deletedAt) {
        await tx`update public.users set deleted_at = null, updated_at = now() where id = ${user.userId}`;
        await tx`
          update public.data_requests
             set status = 'rejected', done_date = current_date, updated_at = now(),
                 detail = detail || ${tx.json({ cancelled_by_user: true })}
           where user_id = ${user.userId} and type = 'delete' and status in ('received', 'in_progress')`;
        await tx`select private.log('account_deletion_cancelled', 'users', ${user.userId}, '{}'::jsonb)`;
      }
      return readStatus(tx, user.userId);
    }),

  downloadMyData: async ({ deps, user, c }) => {
    const { data, others } = await deps.db.service(user.userId, async (tx) => {
      const [row] = await tx<{ doc: Record<string, unknown> }[]>`select private.export_user_data(${user.userId}) as doc`;
      const doc = withoutStaffDecisions(row!.doc, user.userId);
      const others = await otherPeople(tx, user.userId, doc);
      await tx`
        insert into public.data_requests (user_id, type, status, done_date)
        values (${user.userId}, 'export', 'done', current_date)`;
      return { data: doc, others };
    });
    const exportedAt = new Date().toISOString();
    const sections = Object.keys((data.tables as Record<string, unknown> | undefined) ?? {}).sort();
    const zip = buildZip([
      { name: "plansy-data/README.txt", data: readme(exportedAt, ["account", ...sections]) },
      { name: "plansy-data/data.json", data: JSON.stringify(plainExport(data, others), null, 2) },
    ]);
    const day = exportedAt.slice(0, 10);
    return c.body(new Uint8Array(zip), 200, {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="plansy-data-${day}.zip"`,
      "content-length": String(zip.length),
    });
  },
};
