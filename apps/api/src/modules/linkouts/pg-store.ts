import {
  LINKOUT_MAX_KEYS_PER_NETWORK,
  overflowKey,
  type LinkoutClick,
  type LinkoutDayCount,
  type LinkoutStore,
  type LinkoutSubject,
  type LinkoutTarget,
} from "../../../../../packages/analytics/src/linkouts";
import type { Db } from "../../lib/db";

/** How long a count may wait for a lock, and run in all, before it is given up (the tap still redirects). */
export const LINKOUT_LOCK_TIMEOUT_MS = 500;
export const LINKOUT_STATEMENT_TIMEOUT_MS = 1500;

/**
 * Link-out counts in the database (tables in linkouts.sql). Counts survive restarts and are shared
 * by every API process. The same rules as MemoryLinkoutStore:
 *   - one count per visitor key, listing, target and day (insert ... on conflict do nothing);
 *   - one network gets at most LINKOUT_MAX_KEYS_PER_NETWORK distinct keys a day, then its taps share one;
 *   - visitor rows older than today and the two days before it are deleted when a later tap arrives
 *     (keepSeenDays = 2). A daily clean-up job is not set up yet.
 */
export class PgLinkoutStore implements LinkoutStore {
  constructor(private readonly db: Db, private readonly keepSeenDays = 2) {}

  async record(click: LinkoutClick): Promise<boolean> {
    const { kind, id } = click.subject;
    return this.db.service(null, async (tx) => {
      // A tap never waits long for the count: past these limits the count fails, and the caller
      // still redirects (see mountLinkouts). Keeps a busy listing from holding the pool.
      await tx`select set_config('lock_timeout', ${`${LINKOUT_LOCK_TIMEOUT_MS}ms`}, true), set_config('statement_timeout', ${`${LINKOUT_STATEMENT_TIMEOUT_MS}ms`}, true)`;
      if (click.visitorKey !== null) {
        // One visitor's first tap of the day at a time, so the network cap and the de-duplication agree.
        await tx`select pg_advisory_xact_lock(hashtextextended(${`linkout|${click.day}|${kind}|${id}|${click.target}`}, 0))`;
        await tx`delete from public.linkout_seen where day < ${click.day}::date - ${this.keepSeenDays}::int`;
        let key = click.visitorKey;
        if (click.networkKey) {
          const [r] = await tx<{ known: boolean; n: number }[]>`
            select bool_or(key_hash = ${key}) as known, count(*)::int as n
              from public.linkout_seen
             where day = ${click.day}::date and network_hash = ${click.networkKey}
               and subject_kind = ${kind} and subject_id = ${id} and target = ${click.target}
               and key_hash not like 'net:%'`;
          if (!r?.known && (r?.n ?? 0) >= LINKOUT_MAX_KEYS_PER_NETWORK) key = overflowKey(click.networkKey);
        }
        const fresh = await tx`
          insert into public.linkout_seen (day, key_hash, subject_kind, subject_id, target, network_hash)
          values (${click.day}::date, ${key}, ${kind}, ${id}, ${click.target}, ${click.networkKey ?? null})
          on conflict do nothing returning 1`;
        if (fresh.length === 0) return false;
      }
      await tx`
        insert into public.linkout_daily (subject_kind, subject_id, target, day, clicks)
        values (${kind}, ${id}, ${click.target}, ${click.day}::date, 1)
        on conflict (subject_kind, subject_id, target, day) do update set clicks = public.linkout_daily.clicks + 1`;
      return true;
    });
  }

  async daily(subject: LinkoutSubject, fromDay: string, toDay: string): Promise<LinkoutDayCount[]> {
    const rows = await this.db.service(null, (tx) => tx<{ day: string; target: LinkoutTarget; clicks: number }[]>`
      select to_char(day, 'YYYY-MM-DD') as day, target, clicks
        from public.linkout_daily
       where subject_kind = ${subject.kind} and subject_id = ${subject.id}
         and day between ${fromDay}::date and ${toDay}::date
       order by day, target`);
    return rows.map((r) => ({ day: r.day, target: r.target, clicks: Number(r.clicks) }));
  }
}
