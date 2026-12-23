/**
 * The time people are told for a plan: the table's own time once a table is confirmed, else the time
 * the group agreed, else the one proposed.
 *
 * A venue can say yes to another time than the plan's. The booking holds that time (`confirmed_slot`);
 * the plan's own window stays as the group set it, so when the table is cancelled the old time is back
 * by itself. Everything that shows a time to a person reads it through here.
 */
import type { Tx } from "../../lib/db";

/** A plan can still have, or have had, its table in these. */
const WITH_TABLE = ["locked", "booking", "booked", "happened"];

/**
 * SQL: the plan's window as people are told it (a `tstzrange`, or null). `a` is the name
 * `public.plans` goes by in the query. Needs the service role: it reads bookings.
 *
 * The night still ends when the plan said, unless that leaves less than an hour after the table (or
 * the table is on another day): then it runs as long as planned, up to 3 hours.
 */
export const toldWindow = (tx: Tx, a: "p") => tx`coalesce(
  (select tstzrange(t.slot,
            case when t.until - t.slot between interval '1 hour' and interval '18 hours' then t.until
                 else t.slot + least(coalesce(t.until - t.since, interval '3 hours'), interval '3 hours') end, '[)')
     from (select bk.confirmed_slot as slot,
                  lower(coalesce(${tx(`${a}.agreed_window`)}, ${tx(`${a}.proposed_window`)})) as since,
                  upper(coalesce(${tx(`${a}.agreed_window`)}, ${tx(`${a}.proposed_window`)})) as until
             from public.bookings bk
            where bk.plan_id = ${tx(`${a}.id`)} and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
              and ${tx(`${a}.status`)} = any(${WITH_TABLE}::text[])
            order by bk.updated_at desc limit 1) t),
  ${tx(`${a}.agreed_window`)}, ${tx(`${a}.proposed_window`)})`;

/** The confirmed table's window, or null while the plan has no table. Service key only. */
export async function bookedWindow(tx: Tx, planId: string): Promise<{ start: Date; end: Date } | null> {
  const [r] = await tx<{ start: Date | null; end: Date | null }[]>`
    select lower(w.told) as start, upper(w.told) as "end"
      from public.plans p cross join lateral (select ${toldWindow(tx, "p")} as told) w
     where p.id = ${planId} and p.status = any(${WITH_TABLE}::text[]) and exists (
       select 1 from public.bookings b where b.plan_id = p.id and b.state in ('confirmed', 'completed') and b.confirmed_slot is not null)`;
  return r?.start && r.end ? { start: r.start, end: r.end } : null;
}
