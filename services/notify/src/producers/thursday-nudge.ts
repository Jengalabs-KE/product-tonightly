import type { Tx } from "../db";
// "../producers" is the sibling file src/producers.ts (the B24 schedule), not this folder.
import { rankingIdeas, type Idea, type ProducerEnv } from "../producers";
import { queueNotification } from "../service";
import { DEFAULT_TZ } from "../time";
import { loadSwitches } from "./people";
import { optOutReason, thursdayKey, thursdayWindow } from "./rules";

const DAY = 86_400_000;

export interface ThursdayNudgeResult {
  queued: number;
  /** Organisers left out, by reason (opted out, no ideas, already nudged this week). */
  skipped: Record<string, number>;
}

/**
 * The Thursday weekend-plan nudge (docs/product/03 Q8, plan/13 row AL). On Thursday afternoon, for
 * each active Crew with no plan for the coming weekend, one nudge to the Crew's organiser: "3 ideas
 * for Saturday with <Crew>. Start a plan?". At most one a week per organiser: the dedupe key is the
 * ISO week, and an organiser of several quiet Crews hears about the most active one only.
 *
 * It only queues; the drain decides the channel (push, or WhatsApp for people who chose it while
 * `notify.thursday_whatsapp` is on), quiet hours and the alert limits, as for every message.
 *
 * The organiser is the person who made the Crew while they are still in it, otherwise its first
 * owner. A Crew counts as active when it was made, or had a plan made, in the last
 * `schedule.activeCrewDays` days. A plan for the weekend is any plan of the Crew, not called off or
 * expired, dated Friday to Sunday or with a time in that span.
 */
export async function produceThursdayNudge(tx: Tx, env: ProducerEnv): Promise<ThursdayNudgeResult> {
  const tz = env.tz ?? DEFAULT_TZ;
  const result: ThursdayNudgeResult = { queued: 0, skipped: {} };
  const skip = (why: string) => {
    result.skipped[why] = (result.skipped[why] ?? 0) + 1;
  };
  const w = thursdayWindow(env.now, tz);
  if (!w) return result;
  const since = new Date(env.now.getTime() - env.cfg.schedule.activeCrewDays * DAY);
  const only = env.onlyUserId ?? null;

  const rows = await tx<{ userId: string; crewId: string; nudgedThisWeek: boolean }[]>`
    with org as (
      select c.id as crew_id, c.created_at,
             coalesce(
               (select cm.user_id from public.crew_members cm where cm.crew_id = c.id and cm.user_id = c.created_by),
               (select cm.user_id from public.crew_members cm where cm.crew_id = c.id and cm.role = 'owner'
                 order by cm.joined_at, cm.user_id limit 1)) as organiser_id,
             (select max(p.created_at) from public.plans p where p.crew_id = c.id) as last_plan
        from public.crews c
       where c.deleted_at is null
         and (select count(*) from public.crew_members x where x.crew_id = c.id) >= 2)
    select o.organiser_id as user_id, o.crew_id,
           exists (select 1 from public.notifications n
                    where n.user_id = o.organiser_id and n.type = 'thursday_plan'
                      and (n.dedupe_key in (${thursdayKey(w.week)}, ${"dry:" + thursdayKey(w.week)})
                           or n.created_at > ${new Date(env.now.getTime() - 6 * DAY)})) as nudged_this_week
      from org o
      join public.users u on u.id = o.organiser_id and u.status = 'active' and u.deleted_at is null and u.kind = 'member'
     where (o.last_plan >= ${since} or o.created_at >= ${since})
       and not exists (
             select 1 from public.plans p
              where p.crew_id = o.crew_id and p.status not in ('cancelled', 'expired')
                and (p.plan_date between ${w.friday}::date and ${w.sunday}::date
                     or coalesce(p.agreed_window, p.proposed_window) && tstzrange(${w.weekendStart}, ${w.weekendEnd}, '[)')))
       and (${only}::uuid is null or o.organiser_id = ${only}::uuid)
     order by o.organiser_id, o.last_plan desc nulls last, o.created_at desc, o.crew_id`;
  if (rows.length === 0) return result;

  const switches = await loadSwitches(tx, rows.map((r) => r.userId), "thursday_plan");
  const ideas = env.ideas ?? rankingIdeas;
  const done = new Set<string>();
  for (const r of rows) {
    if (done.has(r.userId)) continue; // one nudge a week: the organiser's most active quiet Crew
    if (r.nudgedThisWeek) {
      done.add(r.userId);
      skip("already this week");
      continue;
    }
    const s = switches.get(r.userId);
    const why = s
      ? optOutReason({
          notificationsGranted: s.notificationsGranted,
          notificationsWording: s.notificationsWording,
          alertWordings: env.cfg.alertWordings,
          all: s.all,
          own: s.own,
          whatsappPossible: env.cfg.thursdayWhatsApp && s.marketingGranted === true,
          crewId: r.crewId,
        })
      : "unknown person";
    if (why) {
      // A muted Crew: the organiser's next quiet Crew may still be nudged.
      if (why !== "crew muted") done.add(r.userId);
      skip(why);
      continue;
    }
    done.add(r.userId);
    let picks: Idea[] = [];
    try {
      picks = await ideas.forUser(tx, r.userId, w.ideasAt);
    } catch {
      picks = [];
    }
    // The message is "3 ideas for this weekend": without ideas there is nothing worth a lock screen.
    if (picks.length === 0) {
      skip("no ideas");
      continue;
    }
    const id = await queueNotification(tx, {
      userId: r.userId,
      type: "thursday_plan",
      payload: {
        crewId: r.crewId,
        organiser: true,
        ideas: picks.slice(0, 3).map((p) => ({ kind: p.kind, id: p.id, title: p.title.slice(0, 60) })),
        expiresAt: w.expiresAt.toISOString(),
      },
      dedupeKey: thursdayKey(w.week),
    }, env.now);
    if (id) result.queued++;
    else skip("already this week");
  }
  return result;
}
