import type { Participant, PlanOption, WinnerReason } from './types.js';

/**
 * The cutoff pick, by the group-loop rules (plan/12, Simple mode and GD-2): the option with the most
 * picks wins. A tie goes to the option the organiser picked; if the organiser picked none of the tied
 * options, to the better fit score, then to the one added first. Nobody picked: the first option
 * stands and the organiser is asked (T4). "Let Tilly pick" makes one pick by fit and the organiser's
 * tap locks it. There is no quorum and no extension.
 */
export interface Pick {
  winner: PlanOption;
  reason: WinnerReason;
  /** Picks per option id (people who are in and said yes to Plansy's notice). */
  counts: Record<string, number>;
  /** Everyone else, best first, for "Pick another". */
  runnersUp: PlanOption[];
}

const byFit = (a: PlanOption, b: PlanOption) => b.fit - a.fit || a.order - b.order;

export function countedParticipants(participants: Record<string, Participant>): Participant[] {
  return Object.values(participants).filter((p) => p.consent === 'yes' && p.rsvp === 'in' && !p.stopped);
}

export function pickWinner(options: PlanOption[], participants: Record<string, Participant>, organiser: string, letTillyPick: boolean): Pick | undefined {
  if (!options.length) return undefined;
  const counts: Record<string, number> = Object.fromEntries(options.map((o) => [o.id, 0]));
  for (const p of countedParticipants(participants)) if (p.vote && p.vote in counts) counts[p.vote]!++;

  const rest = (w: PlanOption) =>
    options
      .filter((o) => o.id !== w.id)
      .sort((a, b) => (counts[b.id]! - counts[a.id]!) || byFit(a, b));

  if (letTillyPick) {
    const w = [...options].sort(byFit)[0]!;
    return { winner: w, reason: 'tilly_pick', counts, runnersUp: rest(w) };
  }

  const max = Math.max(...Object.values(counts));
  if (max === 0) {
    const w = [...options].sort((a, b) => a.order - b.order)[0]!;
    return { winner: w, reason: 'first_nobody_picked', counts, runnersUp: rest(w) };
  }
  const top = options.filter((o) => counts[o.id] === max);
  if (top.length === 1) return { winner: top[0]!, reason: 'most_picks', counts, runnersUp: rest(top[0]!) };

  // The organiser's own pick breaks a tie only while they are counted (in, and said yes to the notice).
  const orgVote = countedParticipants(participants).find((p) => p.hash === organiser)?.vote;
  const orgPick = orgVote ? top.find((o) => o.id === orgVote) : undefined;
  if (orgPick) return { winner: orgPick, reason: 'organiser_pick', counts, runnersUp: rest(orgPick) };
  const w = [...top].sort(byFit)[0]!;
  return { winner: w, reason: 'best_fit', counts, runnersUp: rest(w) };
}
