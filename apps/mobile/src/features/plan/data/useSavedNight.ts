/**
 * While a plan's page has no answer (slow, failed, or no connection): is its night on, as far as this phone knows?
 * From the row that was tapped in the list, or from the card the night page saved here. So the page still leads to it.
 * The row is newer than the card: when it says that the night is on, it is, whatever an old card says, until the next 6am.
 */
import { useEffect, useState } from "react";
import { useSession, useShell } from "@/src/shell/Shell";
import { loadCard } from "../../night/data/store";
import { isOn, phaseOf, type NightCard } from "../../night/logic/card";
import { tappedPlanRow } from "../ui/sharedTitle";
import { useNow } from "./useNightStage";
import type { UsePlan } from "./usePlan";

export function useSavedNight(q: UsePlan, planId: string): boolean {
  const { kv } = useShell();
  const s = useSession();
  const now = useNow();
  const me = s.status === "signedIn" ? s.user.id : null;
  const [saved, setSaved] = useState<{ key: string; card: NightCard | null } | null>(null);
  useEffect(() => {
    if (!me) return;
    let live = true;
    // Not read: only the tapped row counts.
    loadCard(kv, me, planId, Date.now()).then((card) => live && setSaved({ key: `${me}:${planId}`, card })).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kv, me, planId]);
  if (!me || q.data || q.notFound) return false;
  const card = saved?.key === `${me}:${planId}` ? saved.card : null;
  const row = tappedPlanRow(me, planId);
  return (!!row?.on && now < (row.until ?? Infinity)) || (!!card && isOn(phaseOf(card, now)));
}
