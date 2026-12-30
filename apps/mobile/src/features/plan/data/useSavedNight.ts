/**
 * While a plan's page has no answer (slow, failed, or no connection): is its night on, as far as this phone knows?
 * From the card the night page saved here, or from the row that was tapped in the list. So the page still leads to it.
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
    // Not read: the tapped row stands.
    loadCard(kv, me, planId, Date.now()).then((card) => live && setSaved({ key: `${me}:${planId}`, card })).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kv, me, planId]);
  if (!me || q.data || q.notFound) return false;
  const card = saved?.key === `${me}:${planId}` ? saved.card : null;
  return card ? isOn(phaseOf(card, now)) : !!tappedPlanRow(me, planId)?.on;
}
