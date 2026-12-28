/**
 * The line that says how a Plan was decided starts with, or holds, one person's first name ("Wanjiru picked
 * this."). Somebody who shares a block with that person reads "The organiser" in its place. Everybody else
 * reads the line as it is.
 *
 * The line is stored once for the group, so the name is taken out when it is read: that also covers lines
 * written before the block. It is found by the shape of the line, not by the name the person has today,
 * because they may have changed it since. The shapes are the engine's (packages/huddle-engine/src/v2:
 * decide.ts, plan.ts) and `lockedWhy`'s in loop.ts: a new line with a name in it needs its shape here
 * (test/decided-by.test.ts).
 */
import type { Tx } from "../../lib/db";

/** Whose act the words are: the person who locked, or the organiser of that time. */
type Whose = "locker" | "organiser";

interface Shape {
  /** The codes of the lines it is in. None: any line. */
  codes?: string[];
  whose: Whose;
  /** The words before, the name and the words after, as three groups. `n` is the pattern for the name. */
  at: (n: string) => RegExp;
  instead: string;
}

const ANY = ".+?";
const SHAPES: Shape[] = [
  { codes: ["organiser_pick"], whose: "locker", at: (n) => new RegExp(`^()(${n})( picked )`), instead: "The organiser" },
  { codes: ["concierge_pick"], whose: "locker", at: (n) => new RegExp(`^(Plansy's pick, confirmed by )(${n === ANY ? ".+" : n})(\\.)$`), instead: "the organiser" },
  { codes: ["no_votes", "no_picks_default"], whose: "locker", at: (n) => new RegExp(`^(.*(?:stands|group|can't)\\. )(${n})( confirmed it\\.)`), instead: "The organiser" },
  { codes: ["no_picks_default"], whose: "organiser", at: (n) => new RegExp(`^(.*stands\\. )(${n})( is asked to confirm\\.)`), instead: "The organiser" },
  { codes: ["organiser_tiebreak"], whose: "locker", at: (n) => new RegExp(`^(A full tie between .*\\. )(${n})( locked it on )`), instead: "The organiser" },
  { codes: ["organiser_tiebreak"], whose: "organiser", at: (n) => new RegExp(`^(A full tie between .*\\. )(${n})( picks\\.)`), instead: "The organiser" },
  { codes: ["tie_organiser_pick"], whose: "organiser", at: (n) => new RegExp(`^(.*A tie, \\d+ each\\. )(${n})('s pick, )`), instead: "The organiser" },
  { codes: ["coin_flip"], whose: "organiser", at: (n) => new RegExp(`^(A full tie and no pick from )(${n})(, so Plansy flipped a coin)`), instead: "the organiser" },
  { whose: "organiser", at: (n) => new RegExp(`^(.*[.!] )(${n})( kept this place although \\d+ )`), instead: "The organiser" },
];

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Puts "The organiser" where `hide` says so. `names` are tried first, so a name with a full stop in it is taken whole. */
export function withoutNames(line: string, code: string | null, names: string[], hide: (name: string, whose: Whose) => boolean): string {
  const known = names.length ? `(?:${[...names].sort((a, b) => b.length - a.length).map(escaped).join("|")})` : null;
  let out = line;
  for (const s of SHAPES) {
    if (s.codes && !(code !== null && s.codes.includes(code))) continue;
    const m = (known && s.at(known).exec(out)) || s.at(ANY).exec(out);
    if (m && hide(m[2]!, s.whose)) out = `${m[1]}${s.instead}${out.slice(m[1]!.length + m[2]!.length)}`;
  }
  return out;
}

/** Who locked, for one stored line. Null: the timer, or an account that is gone. */
export type Quiet = (line: string, code: string | null, lockedBy: string | null) => string;

/**
 * How `reader` reads the decision lines of this Plan. Null when they share a block with nobody who ran or
 * decided it, so nothing changes. `now`: the line is worked out now, so its organiser is today's.
 * Service key only.
 */
export async function quietFor(tx: Tx, planId: string, reader: string, now = false): Promise<Quiet | null> {
  // The organiser of an older line may have left since. Whoever started the Plan or changed it is in its log.
  const people = await tx<{ id: string; name: string; across: boolean; organises: boolean }[]>`
    select u.id, coalesce(u.first_name, 'Someone') as name, private.is_blocked_between(u.id, ${reader}::uuid) as across,
           u.id = p.organiser_id as organises
      from public.plans p
      join public.users u on u.id in (select p.organiser_id union select c.by_user from public.plan_changes c where c.plan_id = p.id)
     where p.id = ${planId}`;
  if (!people.some((p) => p.across)) return null;
  const names = [...new Set(people.map((p) => p.name))];
  return (line, code, lockedBy) =>
    withoutNames(line, code, names, (name, whose) => {
      const one = whose === "locker" ? people.find((p) => p.id === lockedBy) : now ? people.find((p) => p.organises) : undefined;
      if (one) return one.across;
      const called = people.filter((p) => p.name === name);
      return (called.length ? called : people).some((p) => p.across);
    });
}

/**
 * Who locked, and by which rule, for the results or the chat lines given. A lock writes its result, its chat
 * line and its row in the Plan's log in one transaction: the first two carry the same time, the log a moment later.
 */
export async function locksOf(tx: Tx, planId: string, from: "plan_results" | "plan_messages", ids: string[]): Promise<Map<string, { code: string | null; by: string | null }>> {
  const rows = await tx<{ id: string; code: string | null; by: string | null }[]>`
    select x.id, r.why ->> 'code' as code, c.by_user as by
      from public.${tx(from)} x
      left join lateral (select why from public.plan_results
                          where plan_id = x.plan_id and created_at = x.created_at limit 1) r on true
      left join lateral (select by_user from public.plan_changes
                          where plan_id = x.plan_id and what in ('lock', 'place') and created_at >= x.created_at
                          order by created_at limit 1) c on true
     where x.plan_id = ${planId} and x.id = any(${ids}::uuid[])`;
  return new Map(rows.map((r) => [r.id, { code: r.code, by: r.by }]));
}
