/**
 * Delete my account and download my data (B37r, docs/product/12 "Data rights").
 *
 * Deletion: the request marks the account (`users.deleted_at`, DELETION_GRACE_DAYS ahead), records a
 * `data_requests` row and signs the person out on every other device; the asking session can undo for
 * UNDO_MINUTES, and signing in again works for the rest of the grace days. Asking is also a no to WhatsApp
 * (consents/deletion.ts): it stays off if the person keeps the account, until they turn it on again. The nightly `system.retention_sweep` job then runs `private.delete_account` (B08), which
 * removes the account and everything that names it, keeps Takes only as "former user" if the person
 * asked, and leaves no raw identifier behind.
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
import { lockAnsweredParties, sendHeldPartyNews } from "../parties/jobs";
import { noByDeletion } from "../consents/deletion";
import { retrying } from "../consents/retry";
import { shownRequest } from "../plans/from-request";
import { queueOrganiserGone } from "../plans/organiser-gone";
import { buildZip } from "./zip";

/**
 * Cap on how long the session that asked for deletion lives (a refresh never stretches it). After that
 * the person signs in again within the grace days to keep the account (README).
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
  "purge_runs.requested_by", "payer_pauses.lifted_by", "booking_desk_requests.handled_by",
  "place_photos.consent_by", "place_photos.removed_by",
]);

/**
 * Sections where the person acted on a record that is someone else's: why another member can't come
 * (the organiser never sees who or why), the organiser's booking that a member checked in to, a booking under
 * their name that somebody else asked for, whose note may still be in it. Only the
 * columns that say what the caller did are kept.
 */
export const ACTION_ONLY_SECTIONS: ReadonlyMap<string, readonly string[]> = new Map([
  ["plan_cants.overridden_by", ["id", "plan_id", "override", "overridden_at"]],
  ["bookings.checked_in_by", ["id", "plan_id", "arrived_at"]],
  ["bookings.name_by", ["id", "plan_id", "table_name"]],
]);

/** History sections: `<table>_history.changed_by` holds the OLD row of a record the caller only changed. */
const HISTORY_SECTION = /_history\.changed_by$/;

/**
 * Takes out of the export document what is about other people's cases: the staff-decision sections
 * (all dropped), the action-only sections (trimmed to the caller's own action) and every `<table>_history.changed_by` section (kept only for rows whose old row is the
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
    } else if (ACTION_ONLY_SECTIONS.has(name)) {
      const keep = ACTION_ONLY_SECTIONS.get(name)!;
      tables[name] = rows.map((r) => Object.fromEntries(Object.entries(r as object).filter(([k]) => keep.includes(k))));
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
 * A plan made from an Ask keeps the request it came from, with the links of its cards as they were that day. The file
 * gives it as the plan's page does: by the same rule (shownRequest), in every section that holds a plan's settings.
 */
export async function withShownRequests(tx: Tx, doc: Record<string, unknown>): Promise<Record<string, unknown>> {
  const shown = async (row: unknown): Promise<unknown> => {
    if (!row || typeof row !== "object") return row;
    const r = row as { settings?: unknown; row_data?: unknown };
    const out: Record<string, unknown> = { ...r };
    if (r.settings && typeof r.settings === "object" && "request" in r.settings) {
      const settings = r.settings as Record<string, unknown>;
      out.settings = { ...settings, request: await shownRequest(tx, settings) };
    }
    if (r.row_data) out.row_data = await shown(r.row_data);
    return out;
  };
  const tables: Record<string, unknown> = {};
  for (const [name, rows] of Object.entries((doc.tables as Record<string, unknown> | undefined) ?? {})) {
    if (!Array.isArray(rows)) { tables[name] = rows; continue; }
    const list: unknown[] = [];
    for (const r of rows) list.push(await shown(r)); // one connection: one after the other
    tables[name] = list;
  }
  return { ...doc, tables };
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

/**
 * What stays of an approval after its account is deleted. The same sentence, word for word, on the privacy and
 * delete-account pages and in docs/legal (apps/web/app/(consumer)/_lib/site-pages.test.tsx holds them together).
 */
export const APPROVALS_AFTER_DELETION =
  "After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out.";

/** Breaks a sentence into lines of at most 100 characters, as the rest of the README. */
const wrap = (text: string): string[] =>
  text.split(" ").reduce<string[]>((lines, w) => {
    const last = lines.at(-1);
    if (last !== undefined && last.length + w.length < 100) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
    return lines;
  }, []);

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
    "Where you only acted on someone else's record (such as checking in to their booking), it shows",
    "what you did and nothing more.",
    "",
    "What you approved, such as a table booking, is in user_approvals as we showed it to you.",
    ...wrap(APPROVALS_AFTER_DELETION),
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
    return retrying(() => deps.db.service(user.userId, async (tx) => {
      // It is a no to WhatsApp too, from now on. Its lock comes before the account's.
      await noByDeletion(tx, user.userId);
      const [u] = await tx<{ deletedAt: Date | null }[]>`select deleted_at from public.users where id = ${user.userId} for update`;
      if (!u) throw new ApiError(401, "session_ended", "This account no longer exists.");
      // Asked twice: the first date stands (the database refuses to push a deletion back).
      if (u.deletedAt) return readStatus(tx, user.userId);
      const [d] = await tx<{ deleteAt: Date }[]>`
        update public.users set deleted_at = now() + make_interval(days => ${DELETION_GRACE_DAYS}), updated_at = now()
         where id = ${user.userId} returning deleted_at as delete_at`;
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
      // No push to any phone while deletion is pending; a phone registers its token again after "Keep my account".
      await tx`delete from public.devices where user_id = ${user.userId}`;
      // Plans they organise get their next organiser now, not when the account goes (plans/organiser-gone.ts).
      await queueOrganiserGone(tx);
      await tx`select private.log('account_deletion_requested', 'users', ${user.userId}, ${tx.json({ keep_takes: keepTakes })})`;
      return readStatus(tx, user.userId);
    }));
  },

  cancelAccountDeletion: async ({ deps, user }) =>
    // Again when the database broke a deadlock with somebody at one of their parties. Nothing was written.
    retrying(() => deps.db.service(user.userId, async (tx) => {
      // WhatsApp stays off after a deletion that is taken back. The no was saved with the request; one made before
      // that was so gets it now.
      const [asked] = await tx<{ at: Date }[]>`
        select created_at as at from public.data_requests
         where user_id = ${user.userId} and type = 'delete' and status in ('received', 'in_progress') order by created_at desc limit 1`;
      if (asked) await noByDeletion(tx, user.userId, asked.at);
      // Before the account row, as whoever answers or decides at a party does.
      await lockAnsweredParties(tx, user.userId);
      const [u] = await tx<{ deletedAt: Date | null; due: boolean; askedAt: Date | null }[]>`
        select deleted_at, coalesce(deleted_at <= clock_timestamp(), false) as due,
               deleted_at - make_interval(days => ${DELETION_GRACE_DAYS}) as asked_at
          from public.users where id = ${user.userId} for no key update`;
      if (!u) throw new ApiError(401, "session_ended", "This account no longer exists.");
      // Its day has come: their places at parties are free by now, and the next sweep takes the account.
      if (u.due) throw new ApiError(403, "forbidden", "This account has been deleted.");
      if (u.deletedAt) {
        await tx`update public.users set deleted_at = null, updated_at = now() where id = ${user.userId}`;
        await tx`
          update public.data_requests
             set status = 'rejected', done_date = current_date, updated_at = now(),
                 detail = detail || ${tx.json({ cancelled_by_user: true })}
           where user_id = ${user.userId} and type = 'delete' and status in ('received', 'in_progress')`;
        await sendHeldPartyNews(tx, user.userId, u.askedAt!);
        await tx`select private.log('account_deletion_cancelled', 'users', ${user.userId}, '{}'::jsonb)`;
      }
      return readStatus(tx, user.userId);
    })),

  downloadMyData: async ({ deps, user, c }) => {
    const { data, others } = await deps.db.service(user.userId, async (tx) => {
      const [row] = await tx<{ doc: Record<string, unknown> }[]>`select private.export_user_data(${user.userId}) as doc`;
      const doc = await withShownRequests(tx, withoutStaffDecisions(row!.doc, user.userId));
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
