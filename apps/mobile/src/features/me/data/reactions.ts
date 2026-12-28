/**
 * A reaction shows the moment it is tapped (M8-06): what was asked for is drawn over the counts until the server has
 * answered with the true ones. One Take's taps are sent in order, so an older answer never lands after a newer one.
 */
import { useSends } from "./sends";
import type { ReactionKind, ReactionSummary, Take } from "./types";

export function useReactions(send: (takeId: string, kind: ReactionKind, on: boolean) => Promise<ReactionSummary>, o: {
  /** Put the server's counts into what was read. */
  saved: (takeId: string, summary: ReactionSummary) => void;
  failed: (e: unknown) => void;
}) {
  const sends = useSends("reactions");
  const react = (take: Take, kind: ReactionKind, on: boolean) => {
    void sends.send(`${take.id}:${kind}`, on, () => send(take.id, kind, on), { queue: take.id, ok: (summary) => o.saved(take.id, summary), fail: o.failed });
  };
  /** The Take as it will be once everything on its way has landed. */
  const shown = (take: Take): Take => {
    const counts = { ...take.reactions.counts };
    const mine = new Set<ReactionKind>(take.reactions.mine);
    let changed = false;
    for (const [field, on] of sends.wanted) {
      const [id, kind] = field.split(":") as [string, ReactionKind];
      if (id !== take.id || on === mine.has(kind)) continue;
      changed = true;
      if (on) mine.add(kind);
      else mine.delete(kind);
      counts[kind] = Math.max(0, (counts[kind] ?? 0) + (on ? 1 : -1));
    }
    return changed ? { ...take, reactions: { ...take.reactions, counts, mine: [...mine] } } : take;
  };
  return { react, shown, slow: sends.slow };
}
