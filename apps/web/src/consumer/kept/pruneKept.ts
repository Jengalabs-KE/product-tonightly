"use client";
// Plans kept in this browser, and listings that were removed (a takedown, say): the name must not stay here. A file of
// its own, so that only the pages that show the list load it.
import { useEffect } from "react";
import type { Client } from "@tonightly/contracts";
import { browserStore, type KeptStore } from "../session/browserKept";
import { useSession } from "../session/SessionProvider";
import { readKeptPlans, writeKeptPlans } from "./browserPlans";

/**
 * Takes the name and the pick off each kept plan whose place, event or thing to do is no longer listed. The plan and
 * the person's own title stay. Stops at the first other failure (offline, too many calls); what was not checked stays.
 */
export async function pruneBrowserPlans(api: Pick<Client, "call">, s: KeptStore | null = browserStore()): Promise<void> {
  if (!s) return;
  const gone = new Set<string>();
  asking: for (const p of readKeptPlans(s)) {
    for (const c of p.cards) {
      const id = (c.placeId ?? c.eventId ?? c.activityId)!;
      try {
        if (c.placeId) await api.call("getPlace", { params: { placeId: id } });
        else if (c.eventId) await api.call("getEvent", { params: { eventId: id } });
        else await api.call("getActivity", { params: { activityId: id } });
      } catch (e) {
        const { status, code } = e as { status?: number; code?: string };
        // Only our API's own "not found": a wrong address or a proxy also answers 404.
        if (status === 404 && code === "not_found") gone.add(id);
        else break asking;
      }
    }
  }
  if (!gone.size) return;
  // Read again: a plan may have been kept, moved or removed while we were asking.
  writeKeptPlans(s, readKeptPlans(s).map((p) => {
    const cards = p.cards.filter((c) => !gone.has((c.placeId ?? c.eventId ?? c.activityId)!));
    return cards.length === p.cards.length ? p : { ...p, cards, targetName: undefined };
  }));
}

/** Put on every screen that shows the kept plans. Draws nothing. */
export function PruneKeptPlans(): null {
  const { api } = useSession();
  useEffect(() => void pruneBrowserPlans(api), [api]);
  return null;
}
