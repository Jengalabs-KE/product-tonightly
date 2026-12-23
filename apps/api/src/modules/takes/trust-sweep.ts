import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { takeWeight, trustScore, weightConfigFrom, type VerificationLevel } from "../../../../../services/trust/src";
import { configValue } from "./shared";

interface SignalRow {
  id: string;
  kind: "member" | "guest";
  suspended: boolean;
  ageDays: number;
  trustScore: number;
  takes: number;
  verified: number;
  helpfulFrom: number;
  upheld: number;
  fraud: number;
  flags: number;
  repActioned: number;
  repDismissed: number;
}

/**
 * Recomputes trust scores (v0, services/trust) for some people, or everyone, and then the weight
 * of their Takes. Returns how many scores changed. Runs as the service key inside the caller's
 * transaction: right after a moderator removes a Take for fraud, and nightly for everyone.
 */
export async function refreshTrust(tx: Tx, userIds: string[] | null): Promise<{ scoresChanged: number; weightsChanged: number }> {
  const rows = await tx<SignalRow[]>`
    with u as (
      select id, kind, status, created_at, trust_score from public.users
       where deleted_at is null and (${userIds}::uuid[] is null or id = any (${userIds}::uuid[]))
    ),
    acts as (
      select ma.id, ma.action, ma.category, ma.target_table,
             coalesce(ma.target_author, case ma.target_table
               when 'takes' then (select author_id from public.takes where id = ma.target_id)
               when 'take_comments' then (select author_id from public.take_comments where id = ma.target_id)
               when 'venue_replies' then (select staff_user_id from public.venue_replies where id = ma.target_id)
               when 'users' then ma.target_id end) as who
        from public.moderation_actions ma
       where ma.created_at > now() - interval '365 days' and ma.action in ('remove', 'warn', 'suspend')
         and not exists (select 1 from public.moderation_notices n where n.moderation_action_id = ma.id and n.appeal_state = 'overturned')
    )
    select u.id, u.kind, u.status = 'suspended' as suspended, extract(epoch from now() - u.created_at) / 86400 as age_days,
           u.trust_score,
           (select count(*)::int from public.takes k where k.author_id = u.id and k.status = 'live' and k.deleted_at is null) as takes,
           (select count(*)::int from public.takes k where k.author_id = u.id and k.status = 'live' and k.deleted_at is null
               and k.verification_level <> 'v0') as verified,
           (select count(distinct r.user_id)::int from public.take_reactions r join public.takes k on k.id = r.take_id
             where k.author_id = u.id and r.kind in ('helpful', 'found_it') and r.user_id <> u.id) as helpful_from,
           (select count(*)::int from acts a where a.who = u.id
               and not (a.action = 'remove' and a.category = 'fraud' and a.target_table = 'takes')) as upheld,
           (select count(*)::int from acts a where a.who = u.id
               and a.action = 'remove' and a.category = 'fraud' and a.target_table = 'takes') as fraud,
           (select count(*)::int from public.reports r join public.takes k on k.id = r.target_id
             where r.target_table = 'takes' and r.source = 'pattern' and r.status in ('open', 'reviewing') and k.author_id = u.id
               and k.deleted_at is null) as flags,
           (select count(*)::int from public.reports r where r.reporter_id = u.id and r.status = 'actioned'
               and r.created_at > now() - interval '365 days') as rep_actioned,
           (select count(*)::int from public.reports r where r.reporter_id = u.id and r.status = 'dismissed'
               and r.decision = 'dismiss' and r.created_at > now() - interval '365 days') as rep_dismissed
      from u`;
  const changedIds: string[] = [];
  const changedScores: number[] = [];
  for (const r of rows) {
    const { score } = trustScore({
      kind: r.kind,
      suspended: r.suspended,
      accountAgeDays: Number(r.ageDays),
      takes: r.takes,
      verifiedTakes: r.verified,
      helpfulFrom: r.helpfulFrom,
      upheldAgainst: r.upheld,
      removedForFraud: r.fraud,
      openPatternFlags: r.flags,
      reportsActioned: r.repActioned,
      reportsDismissed: r.repDismissed,
    });
    if (Math.abs(score - Number(r.trustScore)) > 0.0005) {
      changedIds.push(r.id);
      changedScores.push(score);
    }
  }
  if (changedIds.length) {
    await tx`update public.users u set trust_score = v.s
               from (select unnest(${changedIds}::uuid[]) as id, unnest(${changedScores}::real[]) as s) v where u.id = v.id`;
    // The rating applies trust when it is worked out, so the places these people reviewed refresh.
    await tx`select private.b30_refresh_place_stats(x.place_id)
               from (select distinct place_id from public.takes where author_id = any (${changedIds}::uuid[]) and place_id is not null) x`;
  }
  const weightsChanged = await refreshWeights(tx, userIds);
  return { scoresChanged: changedIds.length, weightsChanged };
}

/**
 * Recomputes Take weights from level and account age (a new account's Takes count fully after 30
 * days). Trust is not in the stored weight; the place stats apply it, and they refresh on this write.
 */
export async function refreshWeights(tx: Tx, userIds: string[] | null): Promise<number> {
  const cfg = weightConfigFrom(await configValue(tx, "takes.weight"));
  const takes = await tx<{ id: string; level: VerificationLevel; weight: number; ageDays: number }[]>`
    select k.id, k.verification_level as level, k.weight, extract(epoch from now() - u.created_at) / 86400 as age_days
      from public.takes k join public.users u on u.id = k.author_id
     where k.deleted_at is null and (${userIds}::uuid[] is null or k.author_id = any (${userIds}::uuid[]))`;
  const ids: string[] = [];
  const ws: number[] = [];
  for (const t of takes) {
    const w = takeWeight({ level: t.level, accountAgeDays: Number(t.ageDays) }, cfg);
    if (Math.abs(w - Number(t.weight)) > 0.0005) {
      ids.push(t.id);
      ws.push(w);
    }
  }
  if (ids.length) {
    await tx`update public.takes k set weight = v.w
               from (select unnest(${ids}::uuid[]) as id, unnest(${ws}::real[]) as w) v where k.id = v.id`;
  }
  return ids.length;
}

/**
 * The nightly Takes job: trust and weights for everyone, B30's retention rules and the 90-day
 * removal counts. The worker runs it every night (schedule row `takes_nightly`, kind `takes.nightly`).
 */
export async function runTakesNightly(deps: Deps): Promise<Record<string, unknown>> {
  return deps.db.service(null, async (tx) => {
    const trust = await refreshTrust(tx, null);
    const [r] = await tx<{ rep: Record<string, unknown> }[]>`select private.b30_nightly() as rep`;
    return { ...trust, ...r!.rep };
  });
}
