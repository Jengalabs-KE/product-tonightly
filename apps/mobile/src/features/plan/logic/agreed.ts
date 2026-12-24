/**
 * Did everyone pick the same place? Read from the totals a person is allowed to see; it decides nothing.
 * The vote rules are the server's.
 */
import type { PitchTotals } from "./types";

/**
 * The pitch every voter is in for, when at least two voted and nobody the plan is waiting for is missing:
 * mine must be in for it too. Null when there is none.
 */
export function agreedPitch(o: { totals: readonly PitchTotals[]; voters: number; expected: number; mine: ReadonlyMap<string, string>; votable: readonly string[] }): string | null {
  if (o.voters < 2 || o.voters < o.expected) return null;
  const yes = o.totals.find((t) => o.votable.includes(t.pitchId) && t.in + t.love === o.voters && ["in", "love"].includes(o.mine.get(t.pitchId) ?? ""));
  return yes?.pitchId ?? null;
}
