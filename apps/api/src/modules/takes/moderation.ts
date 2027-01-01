import type { Deps } from "../../deps";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, forbidden, notFound } from "../../lib/errors";
import { staffRolesOf } from "../../lib/http";
import { hasLines, joinNotes } from "../../lib/report-note";
import {
  ACTIONS_FOR,
  AUTO_HOLD_REASONS,
  FOUNDER_ONLY,
  TAKE_RULES,
  hasAbusiveText,
  hasPhoneNumber,
  type AutoHoldReason,
  type ModerationAction,
  type ModerationCategory,
  type ModerationTarget,
} from "../../../../../services/trust/src";
import { sendHeldPartyNews } from "../parties/jobs";
import { stillHere } from "../parties/read";
import { takeHandler, type TakeHandlers } from "./binder";
import { autoHide, autoHoldsFor, categoryOf, configValue, dueTimes } from "./shared";
import { refreshTrust } from "./trust-sweep";
import { commentAcrossBlock, visibleTake } from "./views";

const TABLE_OF = { take: "takes", comment: "take_comments", reply: "venue_replies", user: "users" } as const;
const TYPE_OF: Record<ModerationTarget, "take" | "comment" | "reply" | "user"> = {
  takes: "take",
  take_comments: "comment",
  venue_replies: "reply",
  users: "user",
};

interface NoticeRow {
  id: string;
  userId: string;
  targetTable: ModerationTarget;
  targetId: string;
  action: "hide" | "remove" | "warn" | "suspend";
  category: ModerationCategory;
  auto: boolean;
  message: string;
  moderationActionId: string | null;
  reportId: string | null;
  appealState: "none" | "requested" | "upheld" | "overturned" | "closed";
  appealText: string | null;
  appealUntil: Date;
  appealDecidedAt: Date | null;
  createdAt: Date;
}
const NOTICE_COLS = `id, user_id, target_table, target_id, action, category, auto, message, moderation_action_id, report_id,
  appeal_state, appeal_text, appeal_until, appeal_decided_at, created_at`;

function noticeView(n: NoticeRow) {
  return {
    id: n.id,
    targetType: TYPE_OF[n.targetTable],
    targetId: n.targetId,
    action: n.action,
    category: n.category,
    auto: n.auto,
    message: n.message,
    createdAt: isoReq(n.createdAt),
    appeal: {
      state: n.appealState,
      canAppeal: n.appealState === "none" && n.appealUntil.getTime() > Date.now(),
      until: isoReq(n.appealUntil),
      text: n.appealText,
      decidedAt: iso(n.appealDecidedAt),
    },
  };
}

/** Who wrote the item (for "you can't report yourself" and "not about your own posts"). */
async function authorOf(tx: Tx, table: ModerationTarget, id: string): Promise<string | null> {
  const [r] = await tx<{ who: string | null }[]>`select private.b30_author_of(${table}, ${id}::uuid) as who`;
  return r?.who ?? null;
}

/** What the automatic checks found in a text, by kind (never the words themselves). */
function textFlags(text: string | null): string[] {
  return [...(hasPhoneNumber(text) ? ["phone_number"] : []), ...(hasAbusiveText(text) ? ["abusive_text"] : [])];
}

/** What a moderator sees of the reported item. */
async function snapshot(tx: Tx, table: string, id: string) {
  const empty = { status: null, text: null, overall: null, authorId: null, placeId: null, eventId: null, takeId: null, isSafetyReport: false, verificationLevel: null, flags: [] as string[] };
  if (table === "takes") {
    const [k] = await tx<{ status: string; body: string | null; overall: number; authorId: string | null; placeId: string | null; eventId: string | null; isSafetyReport: boolean; verificationLevel: "v0" | "v1" | "v2" | "v3"; flags: string[] | null; deletedAt: Date | null }[]>`
      select k.status, k.body, k.overall::float8 as overall, k.author_id, k.place_id, k.event_id, k.is_safety_report, k.verification_level,
             s.flags, k.deleted_at
        from public.takes k left join public.take_signals s on s.take_id = k.id where k.id = ${id}`;
    if (!k) return null;
    const flags = [...(k.flags ?? []), ...textFlags(k.body)];
    return { ...empty, status: k.deletedAt ? "deleted" : k.status, text: k.body, overall: Number(k.overall), authorId: k.authorId, placeId: k.placeId, eventId: k.eventId, takeId: id, isSafetyReport: k.isSafetyReport, verificationLevel: k.verificationLevel, flags };
  }
  if (table === "take_comments") {
    const [c] = await tx<{ status: string; body: string; authorId: string; takeId: string }[]>`
      select status, body, author_id, take_id from public.take_comments where id = ${id}`;
    if (!c) return null;
    return { ...empty, status: c.status, text: c.body, authorId: c.authorId, takeId: c.takeId, flags: textFlags(c.body) };
  }
  if (table === "venue_replies") {
    const [v] = await tx<{ body: string; staffUserId: string | null; placeId: string; takeId: string }[]>`
      select body, staff_user_id, place_id, take_id from public.venue_replies where id = ${id}`;
    if (!v) return null;
    return { ...empty, status: "live", text: v.body, authorId: v.staffUserId, placeId: v.placeId, takeId: v.takeId };
  }
  const [u] = await tx<{ status: string }[]>`select status from public.users where id = ${id}`;
  return u ? { ...empty, status: u.status, authorId: id } : null;
}

/**
 * Automatic holds a person has already ruled on for the text as it stands: the latest report of
 * that reason was dismissed, restored or overturned on appeal by a person. (An edit that still
 * holds the number or the words files a new report, so an old ruling never covers new text.)
 */
async function ruledOn(tx: Tx, table: string, id: string): Promise<string[]> {
  const rows = await tx<{ reason: string }[]>`
    select reason from (
      select distinct on (reason) reason, decided_by, decision from public.reports
       where target_table = ${table} and target_id = ${id} and reason = any (${[...AUTO_HOLD_REASONS]}::text[])
       order by reason, created_at desc) latest
     where decided_by is not null and decision in ('dismiss', 'restore', 'appeal_overturned')`;
  return rows.map((r) => r.reason);
}

/**
 * Puts a hidden or removed item back. Returns false when there is nothing to put back. A Take or
 * comment whose text still holds a phone number, or listed abusive or sexual words, stays hidden
 * (and keeps an open automatic report for each) unless a person has just ruled on that very
 * report (`cleared`: the automatic reason they ruled on).
 */
async function putBack(tx: Tx, table: ModerationTarget, id: string, opts: { cleared?: string } = {}): Promise<boolean> {
  if (table === "takes" || table === "take_comments") {
    const extra = table === "takes" ? "and deleted_at is null" : "";
    const [row] = (await tx.unsafe(`select body, status from public.${table} where id = $1 ${extra}`, [id])) as unknown as { body: string | null; status: string }[];
    if (!row || row.status === "live") return false;
    const found = autoHoldsFor(row.body).filter((h) => h !== opts.cleared);
    const ruled = found.length ? await ruledOn(tx, table, id) : [];
    const holds = found.filter((h) => !ruled.includes(h));
    if (holds.length) {
      // It would come back with a phone number or listed words in it: it stays hidden as the
      // automatic hide, with its report and a notice to the author that says so.
      await tx.unsafe(`update public.${table} set status = 'live' where id = $1`, [id]);
      const author = await authorOf(tx, table, id);
      for (const reason of holds) await autoHide(tx, { table, id, authorId: author, reason });
      return false;
    }
    const rows = await tx.unsafe(`update public.${table} set status = 'live' where id = $1 and status <> 'live' returning id`, [id]);
    return rows.length > 0;
  }
  if (table === "users") {
    const rows = await tx`update public.users set status = 'active' where id = ${id} and status = 'suspended' returning id`;
    // What the hosts of their parties did meanwhile was held for them.
    if (rows.length) await sendHeldPartyNews(tx, id);
    return rows.length > 0;
  }
  return false; // a removed venue reply is deleted; the venue may post a new one
}

/** A report's version for the queue: when it last changed. As text, because a JavaScript date drops the microseconds. */
export const versionOf = (tx: Tx) => tx`to_char(r.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

interface OpenReport {
  id: string;
  status: "open" | "reviewing";
  createdAt: Date;
  reason: string;
  category: ModerationCategory | null;
  note: string | null;
}

/**
 * How serious a kind of report is. A legal notice stays the founder's whatever is added to it, so
 * nothing ranks above it.
 */
const SERIOUS: Record<ModerationCategory, number> = { dispute: 0, fraud: 1, spam: 2, other: 2, safety: 3, harm: 4, legal: 5 };

/** A reason and its words, as a line in the note of a report that carries another reason. */
const also = (reason: string, words: string | null) => `Also: ${reason.replaceAll("_", " ")}${words ? `: ${words}` : ""}`;

/**
 * Adds a second report by the same person to the one still open, so that nothing they said is lost.
 * A more serious reason becomes the report's reason, by its kind and never by the clock: an old spam
 * report is due sooner than a new safety concern. The other reason and its words go into the note.
 * Due times only ever get earlier. Nobody has decided on the new words, so a hide under review no
 * longer counts as this report's decision (`decision` is empty): an appeal against it can't close them.
 */
async function addToReport(
  tx: Tx,
  open: OpenReport,
  add: { reason: string; category: ModerationCategory; words: string | null; dueBy: Date; firstLookBy: Date | null },
): Promise<void> {
  const sameReason = add.reason === open.reason;
  const line = also(add.reason, add.words);
  // The report's own reason and words come first in the note, without a label.
  const repeat = sameReason
    ? !add.words || `${open.note ?? ""}\n`.startsWith(`${add.words}\n`) || hasLines(open.note, line)
    : hasLines(open.note, line);
  if (repeat) return;

  if (SERIOUS[add.category] > SERIOUS[open.category ?? "other"]) {
    const note = joinNotes(also(open.reason, open.note), add.words ?? "", { moveUp: true, addedFirst: true });
    await tx`update public.reports set reason = ${add.reason}, category = ${add.category}, note = ${note}, decided_by = null, decision = null,
                    due_by = least(due_by, ${add.dueBy}::timestamptz), first_look_by = least(first_look_by, ${add.firstLookBy}::timestamptz)
              where id = ${open.id}`;
    return;
  }
  const note = joinNotes(open.note, sameReason && !open.note ? add.words! : line, { harm: add.category === "harm" });
  // New words about harm get their first look within the hour, also on a report of another kind.
  await tx`update public.reports set note = ${note}, decided_by = null, decision = null, first_look_by = least(first_look_by, ${add.firstLookBy}::timestamptz)
            where id = ${open.id}`;
}

async function rolesOf(deps: Deps, userId: string) {
  return staffRolesOf(deps, userId);
}

/**
 * May this person report the Take (or a comment on it)? If they can see it, or if it is live and the only thing
 * between them is a block they made themself: blocking somebody must not take away the report. Somebody who was
 * blocked gets the same "not found" as for a Take that is gone, so the answer never shows there is a block.
 */
async function canReportTake(deps: Deps, userId: string, takeId: string): Promise<boolean> {
  if (await visibleTake(deps, userId, takeId)) return true;
  const [k] = await deps.db.service(null, (tx) => tx`
    select 1 from public.takes k join public.blocks b on b.blocker_id = ${userId} and b.blocked_id = k.author_id
     where k.id = ${takeId} and k.status = 'live' and k.deleted_at is null and private.take_listed(k.place_id, k.event_id)`);
  return !!k;
}

export const takeModerationHandlers: TakeHandlers = {
  createReport: takeHandler("createReport", async ({ deps, user, body }) => {
    const table = TABLE_OF[body.targetType];
    // The reporter must be able to see what they report.
    if (body.targetType === "take") {
      if (!(await canReportTake(deps, user.userId, body.targetId))) throw notFound("We couldn't find that.");
    } else if (body.targetType === "comment") {
      // Read as the service: blocking its author hides the comment, and it can still be reported.
      const [c] = await deps.db.service(null, (tx) => tx<{ takeId: string; hidden: boolean; iBlocked: boolean }[]>`
        select c.take_id, ${commentAcrossBlock(tx, "c", user.userId)} as hidden,
               exists (select 1 from public.blocks b where b.blocker_id = ${user.userId}
                         and (b.blocked_id = c.author_id or b.blocked_id = (select up.author_id from public.take_comments up where up.id = c.parent_id))) as i_blocked
          from public.take_comments c where c.id = ${body.targetId} and (c.status = 'live' or c.author_id = ${user.userId})`);
      if (!c || (c.hidden && !c.iBlocked) || !(await canReportTake(deps, user.userId, c.takeId))) throw notFound("We couldn't find that.");
    } else if (body.targetType === "reply") {
      const [v] = await deps.db.asUser(user.userId, (tx) => tx<{ takeId: string }[]>`select take_id from public.venue_replies where id = ${body.targetId}`);
      if (!v) throw notFound("We couldn't find that.");
    } else {
      const [u] = await deps.db.service(null, (tx) => tx`select 1 from public.users u where u.id = ${body.targetId} and ${stillHere(tx)}`);
      if (!u) throw notFound("We couldn't find that.");
    }
    const report = await deps.db.service(user.userId, async (tx) => {
      const author = await authorOf(tx, table, body.targetId);
      if (author === user.userId) throw bad("You can't report your own post or account. Edit or delete it instead.");
      let source: "user" | "venue" = "user";
      if (table === "takes") {
        const [s] = await tx`select 1 from public.takes k join public.venue_staff v on v.place_id = k.place_id
                              where k.id = ${body.targetId} and v.user_id = ${user.userId}`;
        if (s) source = "venue";
      }
      const category = categoryOf(body.reason);
      const { dueBy, firstLookBy } = await dueTimes(tx, category);
      // One report at a time from this person on this item, so two sent at once are handled one by one.
      await tx`select pg_advisory_xact_lock(hashtextextended(${`report|${user.userId}|${table}|${body.targetId}`}, 0))`;
      // Locked: staff can't decide it while words are added; one decided first is no longer found.
      const [open] = await tx<OpenReport[]>`
        select id, status, created_at, reason, category, note from public.reports
         where reporter_id = ${user.userId} and target_table = ${table} and target_id = ${body.targetId}
           and status in ('open', 'reviewing') for update`;
      let row: Pick<OpenReport, "id" | "status" | "createdAt">;
      if (open) {
        await addToReport(tx, open, { reason: body.reason, category, words: body.note || null, dueBy, firstLookBy });
        row = open;
      } else {
        const [r] = await tx<OpenReport[]>`
          insert into public.reports (reporter_id, target_table, target_id, reason, category, source, note, due_by, first_look_by)
          values (${user.userId}, ${table}, ${body.targetId}, ${body.reason}, ${category}, ${source}, ${body.note || null}, ${dueBy}, ${firstLookBy})
          returning id, status, created_at`;
        row = r!;
      }
      // Personal details: a phone number is the clear case, hidden at once until a person checks.
      // Abuse: listed abusive or sexual words are the clear case (a post from before the check, say).
      const personal = body.reason === "personal_data" || body.reason === "doxxing";
      const abuse = body.reason === "hate" || body.reason === "sexual" || body.reason === "threat";
      if ((personal || abuse) && (table === "takes" || table === "take_comments")) {
        const [t] = await tx.unsafe(`select body from public.${table} where id = $1`, [body.targetId]) as unknown as { body: string | null }[];
        if (personal && hasPhoneNumber(t?.body)) await autoHide(tx, { table, id: body.targetId, authorId: author });
        if (abuse && hasAbusiveText(t?.body)) await autoHide(tx, { table, id: body.targetId, authorId: author, reason: "auto_abusive_text" });
      }
      return row;
    });
    return { report: { id: report.id, status: report.status, createdAt: isoReq(report.createdAt) } };
  }),

  listMyNotices: takeHandler("listMyNotices", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) =>
      tx.unsafe(`select ${NOTICE_COLS} from public.moderation_notices where user_id = $1 order by created_at desc limit 200`, [user.userId]) as unknown as Promise<NoticeRow[]>,
    );
    return { notices: rows.map(noticeView) };
  }),

  appealNotice: takeHandler("appealNotice", async ({ deps, user, params, body }) => {
    const n = await deps.db.service(user.userId, async (tx) => {
      const [n] = (await tx.unsafe(`select ${NOTICE_COLS} from public.moderation_notices where id = $1 and user_id = $2 for update`, [params.noticeId, user.userId])) as unknown as NoticeRow[];
      if (!n) throw notFound("No such notice.");
      if (n.appealState !== "none") throw conflict("conflict", n.appealState === "closed" ? "This was sorted already; there is nothing to appeal." : "You have appealed this decision already. Each decision has one appeal.");
      if (n.appealUntil.getTime() < Date.now()) throw conflict("conflict", `Appeals are open for ${TAKE_RULES.appealDays} days after a decision.`);
      await tx`update public.moderation_notices set appeal_state = 'requested', appeal_text = ${body.text}, appealed_at = now() where id = ${n.id}`;
      await tx`update public.reports set appeal_state = 'requested'
                where (moderation_action_id = ${n.moderationActionId}::uuid
                       or (${n.moderationActionId}::uuid is null and id = ${n.reportId}::uuid))`;
      await tx`select private.log('moderation.appeal', 'moderation_notices', ${n.id}, '{}'::jsonb)`;
      return (await tx.unsafe(`select ${NOTICE_COLS} from public.moderation_notices where id = $1`, [n.id]) as unknown as NoticeRow[])[0]!;
    });
    return { notice: noticeView(n) };
  }),

  staffModerationQueue: takeHandler("staffModerationQueue", async ({ deps, user, query }) => {
    const roles = await rolesOf(deps, user.userId);
    const items = await deps.db.service(user.userId, async (tx) => {
      const rows = await tx<{ reportId: string; version: string; targetTable: ModerationTarget; targetId: string; reason: string; category: ModerationCategory; source: "user" | "auto" | "pattern" | "venue"; note: string | null; createdAt: Date; firstLookBy: Date | null; dueBy: Date; openReports: number }[]>`
        select r.id as report_id, ${versionOf(tx)} as version, r.target_table, r.target_id, r.reason, coalesce(r.category, 'other') as category, r.source, r.note,
               r.created_at, r.first_look_by, coalesce(r.due_by, r.created_at + interval '48 hours') as due_by,
               (select count(*)::int from public.reports o where o.target_table = r.target_table and o.target_id = r.target_id
                  and o.status in ('open', 'reviewing')) as open_reports
          from public.reports r
         where r.status in ('open', 'reviewing') and r.target_table in ('takes', 'take_comments', 'venue_replies', 'users')
           and (${query.category ?? null}::text is null or coalesce(r.category, 'other') = ${query.category ?? null}::text)
         order by coalesce(r.first_look_by, r.due_by, r.created_at + interval '48 hours'), r.created_at
         limit ${query.limit}`;
      const out = [];
      for (const r of rows) {
        out.push({
          reportId: r.reportId,
          version: r.version,
          targetType: TYPE_OF[r.targetTable],
          targetId: r.targetId,
          reason: r.reason,
          category: r.category,
          source: r.source,
          note: r.note,
          createdAt: isoReq(r.createdAt),
          firstLookBy: iso(r.firstLookBy),
          dueBy: isoReq(r.dueBy),
          overdue: r.dueBy.getTime() < Date.now(),
          firstLookMissed: !!r.firstLookBy && r.firstLookBy.getTime() < Date.now(),
          openReports: r.openReports,
          canDecide: !FOUNDER_ONLY.includes(r.category) || roles.includes("founder"),
          target: await snapshot(tx, r.targetTable, r.targetId),
        });
      }
      return out;
    });
    return { items };
  }),

  staffDecideReport: takeHandler("staffDecideReport", async ({ deps, user, params, body }) => {
    const roles = await rolesOf(deps, user.userId);
    const founder = roles.includes("founder");
    return deps.db.service(user.userId, async (tx) => {
      const [r] = await tx<{ id: string; reporterId: string | null; targetTable: ModerationTarget; targetId: string; status: string; reason: string; category: ModerationCategory | null; same: boolean }[]>`
        select id, reporter_id, target_table, target_id, status, reason, category, updated_at = ${body.version}::text::timestamptz as same from public.reports where id = ${params.reportId} for update`;
      if (!r) throw notFound("No such report.");
      if (!(r.targetTable in ACTIONS_FOR)) throw bad("Decide reports on places, events and parties in their own queues.");
      if (r.status !== "open" && r.status !== "reviewing") throw conflict("conflict", `This report is already ${r.status}.`);
      // Words may have been added since it was read (a safety concern, say): never close those unread.
      if (!r.same) throw conflict("conflict", "This report has changed since you opened it. Load it again and read it before you decide.");
      // Another report on the item was read only when it was on screen exactly as it is now. The time
      // the queue was read can't tell: words still being saved then carry an earlier time.
      const wasRead = tx`exists (
        select 1 from unnest(${body.alsoRead.map((x) => x.reportId)}::uuid[], ${body.alsoRead.map((x) => x.version)}::text[]) as seen (id, version)
         where seen.id = reports.id and seen.version::timestamptz = reports.updated_at)`;
      const stored: ModerationCategory = r.category ?? "other";
      const category: ModerationCategory = body.category ?? stored;
      // Founder only: by what the report is, and by what a moderator would turn it into.
      if ((FOUNDER_ONLY.includes(stored) || FOUNDER_ONLY.includes(category)) && !founder)
        throw forbidden("Legal notices are decided by the founder with the legal adviser.");
      const action = body.action as ModerationAction;
      if (!ACTIONS_FOR[r.targetTable].includes(action))
        throw bad(`On a ${TYPE_OF[r.targetTable]} the actions are: ${ACTIONS_FOR[r.targetTable].join(", ")}.`);
      const author = await authorOf(tx, r.targetTable, r.targetId);
      if (author === user.userId && !founder) throw forbidden("Another moderator must decide a report about your own post or account.");
      if (r.reporterId === user.userId && !founder) throw forbidden("Another moderator must decide a report you filed.");
      if (r.targetTable === "users" && action === "suspend" && !founder) {
        const [s] = await tx`select 1 from public.staff_roles where user_id = ${r.targetId}`;
        if (s) throw forbidden("Only the founder can suspend a staff account.");
      }
      const snap = await snapshot(tx, r.targetTable, r.targetId);
      if (!snap || snap.status === "deleted") {
        // Nothing left to act on: the reports can still be closed, so they leave the queue.
        if (action !== "dismiss") throw new ApiError(410, "gone", "The reported item is gone. Dismiss the report to close it.");
        // Legal notices stay for the founder and safety follow-ups for the team, item or not.
        const closed = await tx`
          update public.reports set status = 'dismissed', decided_by = ${user.userId}, decision = 'item_gone'
           where target_table = ${r.targetTable} and target_id = ${r.targetId} and status in ('open', 'reviewing')
             and (id = ${r.id} or ((coalesce(category, 'other') <> 'legal' or ${founder}) and reason <> 'safety_report' and ${wasRead}))
          returning id`;
        await tx`select private.log('moderation.decide', 'reports', ${r.id}, ${tx.json({ action: "item_gone", closed: closed.length })})`;
        return { reportId: r.id, action: body.action, closedReports: closed.length };
      }
      if (action === "restore" && (snap.status === "live" || snap.status === "active")) throw conflict("conflict", "That is not hidden.");
      if (action === "hide" && snap.status === "removed") throw conflict("conflict", "That is removed already.");

      // A restore changes the item first, so the notice trigger can tell whether it really came back
      // (a phone number or listed words left in the text keep it hidden).
      if (action === "restore") {
        await putBack(tx, r.targetTable, r.targetId, { cleared: r.reason });
      }
      // The decision next: the notice trigger reads the author from the item as it stands.
      const [ma] = await tx<{ id: string }[]>`
        insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, category)
        values (${r.targetTable}, ${r.targetId}, ${action}, ${body.reason}, ${user.userId}, ${category}) returning id`;
      // Which open reports this decision settles. Always this one. A removal or suspension settles
      // the others too; a dismissal or warning only reports of the same kind. A hide is not the end
      // of a case: its reports stay in the queue as "reviewing" until someone removes, restores or
      // dismisses ("hidden within 1 hour, reviewed within 24 hours"). Never settled by another
      // decision: legal notices, safety follow-ups, and the automatic phone-number and listed-words
      // reports (only a person ruling on that report itself closes it), and any report that was not on
      // screen as it is now.
      const settlesAll = action === "remove" || action === "suspend";
      const nextStatus = action === "dismiss" ? "dismissed" : action === "hide" ? "reviewing" : "actioned";
      const touched = await tx<{ id: string }[]>`
        update public.reports set status = ${nextStatus}, decided_by = ${user.userId},
               decision = ${action}, moderation_action_id = ${ma!.id}, category = coalesce(category, ${category}),
               -- A hide is the first look.
               first_look_by = case when ${nextStatus} = 'reviewing' then null else first_look_by end
         where target_table = ${r.targetTable} and target_id = ${r.targetId} and status in ('open', 'reviewing')
           and (id = ${r.id}
                or (${wasRead}
                    and coalesce(category, 'other') <> 'legal' and reason not in ('safety_report', 'auto_phone_number', 'auto_abusive_text')
                    and (${settlesAll} or ${action === "hide"} or coalesce(category, 'other') = ${stored})))
        returning id`;
      const closed = action === "hide" ? [] : touched;
      await tx`update public.moderation_notices set report_id = ${r.id} where moderation_action_id = ${ma!.id} and report_id is null`;

      if (r.targetTable === "takes" || r.targetTable === "take_comments") {
        if (action === "hide" || action === "remove") {
          await tx.unsafe(`update public.${r.targetTable} set status = $1 where id = $2`, [action === "hide" ? "hidden_pending" : "removed", r.targetId]);
        } else if (action === "dismiss" && snap.status === "hidden_pending") {
          // Unfounded: the item comes back once no case holds it any more (no hide still under
          // review, no open harm or automatic report). putBack keeps it hidden while a phone number
          // or listed words are left, unless this dismissal was the ruling on that report.
          const [h] = await tx<{ held: boolean; open: boolean }[]>`
            select private.b30_held(${r.targetTable}, ${r.targetId}::uuid) as held,
                   exists (select 1 from public.reports where target_table = ${r.targetTable} and target_id = ${r.targetId}
                            and status = 'open' and (category = 'harm' or reason in ('auto_phone_number', 'auto_abusive_text'))) as open`;
          if (!h!.held && !h!.open && (await putBack(tx, r.targetTable, r.targetId, { cleared: r.reason }))) {
            await tx`update public.moderation_notices set appeal_state = 'closed'
                      where target_table = ${r.targetTable} and target_id = ${r.targetId} and appeal_state in ('none', 'requested')`;
          }
        }
      } else if (r.targetTable === "venue_replies" && action === "remove") {
        await tx`delete from public.venue_replies where id = ${r.targetId}`;
      } else if (r.targetTable === "users") {
        if (action === "suspend") await tx`update public.users set status = 'suspended' where id = ${r.targetId} and status = 'active'`;
      }
      await tx`select private.log('moderation.decide', 'reports', ${r.id},
                 ${tx.json({ action, category, target_table: r.targetTable, target_id: r.targetId, closed: closed.length })})`;
      // A removal for fraud, a warning or a suspension changes the author's trust now, not tonight.
      if (author && (action === "remove" || action === "suspend" || action === "warn" || action === "restore")) await refreshTrust(tx, [author]);
      return { reportId: r.id, action: body.action, closedReports: closed.length };
    });
  }),

  staffAppeals: takeHandler("staffAppeals", async ({ deps, user }) => {
    const items = await deps.db.service(user.userId, async (tx) => {
      const rows = (await tx.unsafe(
        `select ${NOTICE_COLS} from public.moderation_notices where appeal_state = 'requested' order by appealed_at asc limit 200`,
      )) as unknown as NoticeRow[];
      const out = [];
      for (const n of rows) {
        const [ma] = n.moderationActionId ? await tx<{ staffId: string }[]>`select staff_id from public.moderation_actions where id = ${n.moderationActionId}` : [];
        out.push({ notice: noticeView(n), decidedBy: ma?.staffId ?? null, target: await snapshot(tx, n.targetTable, n.targetId) });
      }
      return out;
    });
    return { items };
  }),

  staffDecideAppeal: takeHandler("staffDecideAppeal", async ({ deps, user, params, body }) => {
    const founder = (await rolesOf(deps, user.userId)).includes("founder");
    const n = await deps.db.service(user.userId, async (tx) => {
      const [n] = (await tx.unsafe(`select ${NOTICE_COLS} from public.moderation_notices where id = $1 for update`, [params.noticeId])) as unknown as NoticeRow[];
      if (!n) throw notFound("No such notice.");
      if (n.appealState !== "requested") throw conflict("conflict", "There is no open appeal on this notice.");
      if (n.userId === user.userId) throw forbidden("You can't decide your own appeal.");
      if (FOUNDER_ONLY.includes(n.category) && !founder) throw forbidden("Legal decisions are the founder's.");
      let decidedAt: Date | null = null;
      if (n.moderationActionId) {
        const [ma] = await tx<{ staffId: string; createdAt: Date }[]>`
          select staff_id, created_at from public.moderation_actions where id = ${n.moderationActionId}`;
        if (ma?.staffId === user.userId && !founder) throw forbidden("Another moderator must judge this appeal.");
        decidedAt = ma?.createdAt ?? null;
      }
      const [filed] = await tx`select 1 from public.reports where reporter_id = ${user.userId}
                                and (moderation_action_id = ${n.moderationActionId}::uuid or id = ${n.reportId}::uuid)`;
      if (filed && !founder) throw forbidden("Another moderator must judge an appeal on a report you filed.");
      if (body.outcome === "overturned" && n.targetTable === "users" && n.action === "suspend" && !founder) {
        const [s] = await tx`select 1 from public.staff_roles where user_id = ${n.targetId}`;
        if (s) throw forbidden("Only the founder can lift a staff account's suspension.");
      }
      // An automatic notice is about one automatic report: a phone number, or listed words.
      const autoReason: AutoHoldReason | null = n.auto
        ? ((await tx<{ reason: AutoHoldReason }[]>`select reason from public.reports where id = ${n.reportId}::uuid`)[0]?.reason ?? "auto_phone_number")
        : null;
      if (body.outcome === "overturned") {
        // Put the item back only if nothing was decided against it since: a later removal (for
        // fraud, say) stands even when an earlier hide is overturned.
        const [later] = await tx`
          select 1 from public.moderation_actions
           where target_table = ${n.targetTable} and target_id = ${n.targetId} and action in ('hide', 'remove', 'suspend')
             and (${n.moderationActionId}::uuid is null or id <> ${n.moderationActionId}::uuid)
             and created_at > coalesce(${decidedAt}::timestamptz, ${n.createdAt}::timestamptz)`;
        if (!later && (n.action === "hide" || n.action === "remove" || n.action === "suspend")) {
          // Overturning the automatic hide is a person ruling on the number (or the words) itself.
          await putBack(tx, n.targetTable, n.targetId, { cleared: autoReason ?? undefined });
        }
        // The hide's case is over: its reports leave the queue. One that got new words since the hide
        // (`addToReport` empties its decision) is no part of that case: it is open again, for staff to read.
        // In this order: words that arrive before the first update leave their report to the second.
        await tx`update public.reports set status = 'dismissed', decision = 'appeal_overturned'
                  where moderation_action_id = ${n.moderationActionId}::uuid and status = 'reviewing' and decision is not null`;
        await tx`update public.reports set status = 'open', moderation_action_id = null, appeal_state = 'none'
                  where moderation_action_id = ${n.moderationActionId}::uuid and status = 'reviewing' and decision is null`;
        if (autoReason) {
          await tx`update public.reports set status = 'dismissed', decision = 'appeal_overturned', decided_by = ${user.userId}
                    where target_table = ${n.targetTable} and target_id = ${n.targetId} and reason = ${autoReason}
                      and status in ('open', 'reviewing')`;
        }
      } else if (autoReason) {
        // The number (or the words) stays out of sight: an upheld automatic hide becomes a moderator's hide.
        await tx`update public.reports set status = 'actioned', decision = 'hide', decided_by = ${user.userId}
                  where target_table = ${n.targetTable} and target_id = ${n.targetId} and reason = ${autoReason}
                    and status in ('open', 'reviewing')`;
      }
      // The trigger settles exactly this notice (named here), and tells the author.
      await tx`select set_config('tonightly.appeal_notice', ${n.id}, true)`;
      await tx`insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, category, appeal_of)
               values (${n.targetTable}, ${n.targetId}, ${"appeal_" + body.outcome}, ${body.reason}, ${user.userId}, ${n.category},
                       ${n.moderationActionId}::uuid)`;
      await tx`select set_config('tonightly.appeal_notice', '', true)`;
      await tx`update public.reports set appeal_state = ${body.outcome}
                where (moderation_action_id = ${n.moderationActionId}::uuid
                       or (${n.moderationActionId}::uuid is null and id = ${n.reportId}::uuid))`;
      await tx`select private.log('moderation.appeal_decide', 'moderation_notices', ${n.id}, ${tx.json({ outcome: body.outcome })})`;
      if (body.outcome === "overturned") await refreshTrust(tx, [n.userId]);
      return (await tx.unsafe(`select ${NOTICE_COLS} from public.moderation_notices where id = $1`, [n.id]) as unknown as NoticeRow[])[0]!;
    });
    return { notice: noticeView(n) };
  }),

  staffPendingTags: takeHandler("staffPendingTags", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, async (tx) => {
      const need = (await configValue<{ users?: number }>(tx, "tags.custom_join"))?.users ?? TAKE_RULES.customTagUsers;
      const tags = await tx<{ id: string; slug: string; label: string; users: number; createdAt: Date }[]>`
        select t.id, t.slug, t.label, (select count(*)::int from public.tag_uses u where u.tag_id = t.id) as users, t.created_at
          from public.tags t where t.status = 'pending' order by users desc, t.created_at limit 200`;
      return tags.map((t) => ({ ...t, ready: t.users >= need }));
    });
    return { tags: rows.map((t) => ({ id: t.id, slug: t.slug, label: t.label, users: t.users, ready: t.ready, createdAt: isoReq(t.createdAt) })) };
  }),

  staffDecideTag: takeHandler("staffDecideTag", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const [t] = await tx<{ id: string; slug: string; status: string }[]>`select id, slug, status from public.tags where id = ${params.tagId} for update`;
      if (!t) throw notFound("No such tag.");
      if (t.status !== "pending") throw conflict("conflict", `That tag is already ${t.status}.`);
      let updated = 0;
      if (body.decision === "approve") {
        const need = (await configValue<{ users?: number }>(tx, "tags.custom_join"))?.users ?? TAKE_RULES.customTagUsers;
        const [u] = await tx<{ n: number }[]>`select count(*)::int as n from public.tag_uses where tag_id = ${t.id}`;
        if (u!.n < need) throw conflict("conflict", `A tag joins the shared list after ${need} different people use it (${u!.n} so far).`);
        await tx`update public.tags set status = 'shared', tag_group = ${body.group ?? "other"} where id = ${t.id}`;
        const moved = await tx`
          update public.takes set tags = case when ${t.slug} = any (tags) or cardinality(tags) >= ${TAKE_RULES.maxTags} then tags
                                              else array_append(tags, ${t.slug}::text) end,
                                  custom_tags = array_remove(custom_tags, ${t.slug}::text)
           where ${t.slug} = any (custom_tags) returning id`;
        updated = moved.length;
      } else {
        await tx`update public.tags set status = 'rejected' where id = ${t.id}`;
        const dropped = await tx`update public.takes set custom_tags = array_remove(custom_tags, ${t.slug}::text)
                                  where ${t.slug} = any (custom_tags) returning id`;
        updated = dropped.length;
      }
      await tx`select private.log(${"tag." + body.decision}, 'tags', ${t.id}, ${tx.json({ slug: t.slug })})`;
      return { id: t.id, status: body.decision === "approve" ? ("shared" as const) : ("rejected" as const), takesUpdated: updated };
    });
  }),
};
