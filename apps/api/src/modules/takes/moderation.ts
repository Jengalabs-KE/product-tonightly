import type { Deps } from "../../deps";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, forbidden, notFound } from "../../lib/errors";
import { staffRolesOf } from "../../lib/http";
import {
  ACTIONS_FOR,
  FOUNDER_ONLY,
  TAKE_RULES,
  hasPhoneNumber,
  type ModerationAction,
  type ModerationCategory,
  type ModerationTarget,
} from "../../../../../services/trust/src";
import { takeHandler, type TakeHandlers } from "./binder";
import { autoHide, categoryOf, configValue, dueTimes } from "./shared";
import { refreshTrust } from "./trust-sweep";
import { visibleTake } from "./views";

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

/** What a moderator sees of the reported item. */
async function snapshot(tx: Tx, table: string, id: string) {
  const empty = { status: null, text: null, overall: null, authorId: null, placeId: null, eventId: null, takeId: null, isSafetyReport: false, verificationLevel: null, flags: [] as string[] };
  if (table === "takes") {
    const [k] = await tx<{ status: string; body: string | null; overall: number; authorId: string | null; placeId: string | null; eventId: string | null; isSafetyReport: boolean; verificationLevel: "v0" | "v1" | "v2" | "v3"; flags: string[] | null; deletedAt: Date | null }[]>`
      select k.status, k.body, k.overall::float8 as overall, k.author_id, k.place_id, k.event_id, k.is_safety_report, k.verification_level,
             s.flags, k.deleted_at
        from public.takes k left join public.take_signals s on s.take_id = k.id where k.id = ${id}`;
    if (!k) return null;
    const flags = [...(k.flags ?? []), ...(hasPhoneNumber(k.body) ? ["phone_number"] : [])];
    return { ...empty, status: k.deletedAt ? "deleted" : k.status, text: k.body, overall: Number(k.overall), authorId: k.authorId, placeId: k.placeId, eventId: k.eventId, takeId: id, isSafetyReport: k.isSafetyReport, verificationLevel: k.verificationLevel, flags };
  }
  if (table === "take_comments") {
    const [c] = await tx<{ status: string; body: string; authorId: string; takeId: string }[]>`
      select status, body, author_id, take_id from public.take_comments where id = ${id}`;
    if (!c) return null;
    return { ...empty, status: c.status, text: c.body, authorId: c.authorId, takeId: c.takeId, flags: hasPhoneNumber(c.body) ? ["phone_number"] : [] };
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
 * Puts a hidden or removed item back. Returns false when there is nothing to put back. A Take or
 * comment whose text still holds a phone number stays hidden (and keeps an open phone-number
 * report) unless a person has just ruled the number is not one (`phoneCleared`).
 */
async function putBack(tx: Tx, table: ModerationTarget, id: string, opts: { phoneCleared?: boolean } = {}): Promise<boolean> {
  if (table === "takes" || table === "take_comments") {
    const extra = table === "takes" ? "and deleted_at is null" : "";
    const [row] = (await tx.unsafe(`select body, status from public.${table} where id = $1 ${extra}`, [id])) as unknown as { body: string | null; status: string }[];
    if (!row || row.status === "live") return false;
    if (!opts.phoneCleared && hasPhoneNumber(row.body)) {
      // It would come back with a phone number in it: it stays hidden as the automatic hide, with
      // its report and a notice to the author that says so.
      await tx.unsafe(`update public.${table} set status = 'live' where id = $1`, [id]);
      await autoHide(tx, { table, id, authorId: await authorOf(tx, table, id) });
      return false;
    }
    const rows = await tx.unsafe(`update public.${table} set status = 'live' where id = $1 and status <> 'live' returning id`, [id]);
    return rows.length > 0;
  }
  if (table === "users") {
    const rows = await tx`update public.users set status = 'active' where id = ${id} and status = 'suspended' returning id`;
    return rows.length > 0;
  }
  return false; // a removed venue reply is deleted; the venue may post a new one
}

async function rolesOf(deps: Deps, userId: string) {
  return staffRolesOf(deps, userId);
}

export const takeModerationHandlers: TakeHandlers = {
  createReport: takeHandler("createReport", async ({ deps, user, body }) => {
    if (body.targetType === "place" || body.targetType === "event") {
      const listing = body.targetType === "place" ? "places" : "events";
      const report = await deps.db.service(user.userId, async (tx) => {
        // Only a listing the reporter can see: live ones.
        const [l] = await tx.unsafe(`select 1 from public.${listing} where id = $1 and listing_status = 'live'`, [body.targetId]);
        if (!l) throw notFound("We couldn't find that.");
        const category = categoryOf(body.reason);
        const { dueBy, firstLookBy } = await dueTimes(tx, category);
        const [r] = await tx<{ id: string; status: "open"; createdAt: Date }[]>`
          insert into public.reports (reporter_id, target_table, target_id, reason, category, source, note, due_by, first_look_by)
          values (${user.userId}, ${listing}, ${body.targetId}, ${body.reason}, ${category}, 'user', ${body.note ?? null}, ${dueBy}, ${firstLookBy})
          on conflict (reporter_id, target_table, target_id) where status in ('open', 'reviewing') and reporter_id is not null
          do update set reason = excluded.reason, category = excluded.category, due_by = excluded.due_by,
                        first_look_by = excluded.first_look_by, note = coalesce(excluded.note, public.reports.note)
            where excluded.due_by < public.reports.due_by
          returning id, status, created_at`;
        return (
          r ??
          (await tx<{ id: string; status: "open"; createdAt: Date }[]>`
            select id, status, created_at from public.reports where reporter_id = ${user.userId} and target_table = ${listing}
               and target_id = ${body.targetId} and status in ('open', 'reviewing')`)[0]!
        );
      });
      return { report: { id: report.id, status: report.status, createdAt: isoReq(report.createdAt) } };
    }
    const table = TABLE_OF[body.targetType];
    // The reporter must be able to see what they report.
    if (body.targetType === "take") {
      const t = await visibleTake(deps, user.userId, body.targetId);
      if (!t) throw notFound("We couldn't find that.");
    } else if (body.targetType === "comment") {
      const [c] = await deps.db.asUser(user.userId, (tx) => tx<{ takeId: string }[]>`
        select take_id from public.take_comments where id = ${body.targetId} and (status = 'live' or author_id = ${user.userId})`);
      if (!c || !(await visibleTake(deps, user.userId, c.takeId))) throw notFound("We couldn't find that.");
    } else if (body.targetType === "reply") {
      const [v] = await deps.db.asUser(user.userId, (tx) => tx<{ takeId: string }[]>`select take_id from public.venue_replies where id = ${body.targetId}`);
      if (!v) throw notFound("We couldn't find that.");
    } else {
      const [u] = await deps.db.service(null, (tx) => tx`select 1 from public.users where id = ${body.targetId} and deleted_at is null`);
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
      const [r] = await tx<{ id: string; status: "open"; createdAt: Date }[]>`
        insert into public.reports (reporter_id, target_table, target_id, reason, category, source, note, due_by, first_look_by)
        values (${user.userId}, ${table}, ${body.targetId}, ${body.reason}, ${category}, ${source}, ${body.note ?? null}, ${dueBy}, ${firstLookBy})
        on conflict (reporter_id, target_table, target_id) where status in ('open', 'reviewing') and reporter_id is not null
        -- Reporting again with a more urgent reason moves the report up; a less urgent one changes nothing.
        do update set reason = excluded.reason, category = excluded.category, due_by = excluded.due_by,
                      first_look_by = excluded.first_look_by, note = coalesce(excluded.note, public.reports.note)
          where excluded.due_by < public.reports.due_by
        returning id, status, created_at`;
      const row =
        r ??
        (await tx<{ id: string; status: "open"; createdAt: Date }[]>`
          select id, status, created_at from public.reports where reporter_id = ${user.userId} and target_table = ${table}
             and target_id = ${body.targetId} and status in ('open', 'reviewing')`)[0]!;
      // Personal details: a phone number is the clear case, hidden at once until a person checks.
      if ((body.reason === "personal_data" || body.reason === "doxxing") && (table === "takes" || table === "take_comments")) {
        const [t] = await tx.unsafe(`select body from public.${table} where id = $1`, [body.targetId]) as unknown as { body: string | null }[];
        if (hasPhoneNumber(t?.body)) await autoHide(tx, { table, id: body.targetId, authorId: author });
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
      const rows = await tx<{ reportId: string; targetTable: ModerationTarget; targetId: string; reason: string; category: ModerationCategory; source: "user" | "auto" | "pattern" | "venue"; note: string | null; createdAt: Date; firstLookBy: Date | null; dueBy: Date; openReports: number }[]>`
        select r.id as report_id, r.target_table, r.target_id, r.reason, coalesce(r.category, 'other') as category, r.source, r.note,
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
      const [r] = await tx<{ id: string; reporterId: string | null; targetTable: ModerationTarget; targetId: string; status: string; reason: string; category: ModerationCategory | null }[]>`
        select id, reporter_id, target_table, target_id, status, reason, category from public.reports where id = ${params.reportId} for update`;
      if (!r) throw notFound("No such report.");
      if (!(r.targetTable in ACTIONS_FOR)) throw bad("Decide reports on places, events and parties in their own queues.");
      if (r.status !== "open" && r.status !== "reviewing") throw conflict("conflict", `This report is already ${r.status}.`);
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
             and (id = ${r.id} or ((coalesce(category, 'other') <> 'legal' or ${founder}) and reason <> 'safety_report'))
          returning id`;
        await tx`select private.log('moderation.decide', 'reports', ${r.id}, ${tx.json({ action: "item_gone", closed: closed.length })})`;
        return { reportId: r.id, action: body.action, closedReports: closed.length };
      }
      if (action === "restore" && (snap.status === "live" || snap.status === "active")) throw conflict("conflict", "That is not hidden.");
      if (action === "hide" && snap.status === "removed") throw conflict("conflict", "That is removed already.");

      // A restore changes the item first, so the notice trigger can tell whether it really came back
      // (a phone number left in the text keeps it hidden).
      if (action === "restore") {
        await putBack(tx, r.targetTable, r.targetId, { phoneCleared: r.reason === "auto_phone_number" });
      }
      // The decision next: the notice trigger reads the author from the item as it stands.
      const [ma] = await tx<{ id: string }[]>`
        insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, category)
        values (${r.targetTable}, ${r.targetId}, ${action}, ${body.reason}, ${user.userId}, ${category}) returning id`;
      // Which open reports this decision settles. Always this one. A removal or suspension settles
      // the others too; a dismissal or warning only reports of the same kind. A hide is not the end
      // of a case: its reports stay in the queue as "reviewing" until someone removes, restores or
      // dismisses ("hidden within 1 hour, reviewed within 24 hours"). Never settled by another
      // decision: legal notices, safety follow-ups, and the automatic phone-number report (only a
      // person ruling on the number itself closes it).
      const settlesAll = action === "remove" || action === "suspend";
      const nextStatus = action === "dismiss" ? "dismissed" : action === "hide" ? "reviewing" : "actioned";
      const touched = await tx<{ id: string }[]>`
        update public.reports set status = ${nextStatus}, decided_by = ${user.userId},
               decision = ${action}, moderation_action_id = ${ma!.id}, category = coalesce(category, ${category}),
               -- A hide is the first look.
               first_look_by = case when ${nextStatus} = 'reviewing' then null else first_look_by end
         where target_table = ${r.targetTable} and target_id = ${r.targetId} and status in ('open', 'reviewing')
           and (id = ${r.id}
                or (coalesce(category, 'other') <> 'legal' and reason not in ('safety_report', 'auto_phone_number')
                    and (${settlesAll} or ${action === "hide"} or coalesce(category, 'other') = ${stored})))
        returning id`;
      const closed = action === "hide" ? [] : touched;
      await tx`update public.moderation_notices set report_id = ${r.id} where moderation_action_id = ${ma!.id} and report_id is null`;

      if (r.targetTable === "takes" || r.targetTable === "take_comments") {
        if (action === "hide" || action === "remove") {
          await tx.unsafe(`update public.${r.targetTable} set status = $1 where id = $2`, [action === "hide" ? "hidden_pending" : "removed", r.targetId]);
        } else if (action === "dismiss" && snap.status === "hidden_pending") {
          // Unfounded: the item comes back once no case holds it any more (no hide still under
          // review, no open harm or phone-number report). putBack keeps it hidden while a phone
          // number is left, unless this dismissal was the ruling on the number.
          const [h] = await tx<{ held: boolean; open: boolean }[]>`
            select private.b30_held(${r.targetTable}, ${r.targetId}::uuid) as held,
                   exists (select 1 from public.reports where target_table = ${r.targetTable} and target_id = ${r.targetId}
                            and status = 'open' and (category = 'harm' or reason = 'auto_phone_number')) as open`;
          if (!h!.held && !h!.open && (await putBack(tx, r.targetTable, r.targetId, { phoneCleared: r.reason === "auto_phone_number" }))) {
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
      if (body.outcome === "overturned") {
        // Put the item back only if nothing was decided against it since: a later removal (for
        // fraud, say) stands even when an earlier hide is overturned.
        const [later] = await tx`
          select 1 from public.moderation_actions
           where target_table = ${n.targetTable} and target_id = ${n.targetId} and action in ('hide', 'remove', 'suspend')
             and (${n.moderationActionId}::uuid is null or id <> ${n.moderationActionId}::uuid)
             and created_at > coalesce(${decidedAt}::timestamptz, ${n.createdAt}::timestamptz)`;
        if (!later && (n.action === "hide" || n.action === "remove" || n.action === "suspend")) {
          // Overturning the automatic hide is a person ruling on the number itself.
          await putBack(tx, n.targetTable, n.targetId, { phoneCleared: n.auto });
        }
        // The hide's case is over: its reports leave the queue.
        await tx`update public.reports set status = 'dismissed', decision = 'appeal_overturned'
                  where moderation_action_id = ${n.moderationActionId}::uuid and status = 'reviewing'`;
        if (n.auto) {
          await tx`update public.reports set status = 'dismissed', decision = 'appeal_overturned', decided_by = ${user.userId}
                    where target_table = ${n.targetTable} and target_id = ${n.targetId} and reason = 'auto_phone_number'
                      and status in ('open', 'reviewing')`;
        }
      } else if (n.auto) {
        // The number stays out of sight: an upheld automatic hide becomes a moderator's hide.
        await tx`update public.reports set status = 'actioned', decision = 'hide', decided_by = ${user.userId}
                  where target_table = ${n.targetTable} and target_id = ${n.targetId} and reason = 'auto_phone_number'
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
