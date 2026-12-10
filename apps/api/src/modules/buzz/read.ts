import type { BuzzField } from "@tonightly/contracts";
import type { Deps } from "../../deps";
// B46's package, read from source (as places/trending.ts does): no package dependency.
import { buzzKey, readBuzzLabels, readBuzzSources } from "../../../../../packages/ranking/src/buzz";
import { rankingDb } from "../places/discovery";
import { buzzField, buzzReply } from "./map";

/**
 * Reads buzz for one place or event (pui41). The label comes from `ranking.buzz_labels`, which already
 * leaves out items that are held, opted out or no longer live. The sources are read only when a label
 * will be shown. Nothing here depends on who is asking: signed out and signed in see the same field.
 */

type Kind = "place" | "event";

/** The `buzz` field for a detail reply. A buzz failure never takes the page down: it shows no buzz. */
export async function buzzForDetail(deps: Deps, kind: Kind, id: string, flags: readonly string[]): Promise<BuzzField | null> {
  try {
    const labels = await readBuzzLabels(rankingDb(deps), [{ kind, id }]);
    return buzzField(labels.get(buzzKey(kind, id)), flags, new Date());
  } catch (e) {
    // IDs only in logs (plan/01 6.5): the error's class and database code, never its text.
    deps.log.warn("buzz: label not read", { kind, id, error: e instanceof Error ? e.name : "unknown", code: (e as { code?: string })?.code ?? null });
    return null;
  }
}

/** The `{ buzz, sheet }` reply of the buzz routes. */
export async function buzzForSheet(deps: Deps, kind: Kind, id: string, flags: readonly string[]) {
  const db = rankingDb(deps);
  const now = new Date();
  const label = (await readBuzzLabels(db, [{ kind, id }])).get(buzzKey(kind, id));
  // No label to show means no second read: the sources of an item without a label are never looked at.
  if (!buzzField(label, flags, now)) return { buzz: null, sheet: null };
  return buzzReply(label, await readBuzzSources(db, kind, id), flags, now);
}
