"use client";
// Asks where each opened link stands now, and keeps the title and day this browser shows in step with it.
// Nothing is asked about a link that stopped working.
import { useEffect, useState } from "react";
import { guestClient, GuestCallError } from "../../../app/(guest)/_lib/guest/client";
import { heroTitle } from "../../../app/(guest)/_lib/guest/cardLines";
import { markLinkPlanGone, updateLinkPlan, type LinkPlan } from "../../../app/(guest)/_lib/linkPlans";
import { cardLine, failedLine, LINK_CHECKS_MAX } from "./linkState";

export function useLinkLines(links: readonly LinkPlan[]): Record<string, string> {
  const [lines, setLines] = useState<Record<string, string>>({});
  // Which links to ask about, as one string, so marking one gone does not ask about the others again.
  const codes = links.filter((p) => !p.gone).slice(0, LINK_CHECKS_MAX).map((p) => p.code).join(",");

  useEffect(() => {
    let stopped = false;
    for (const code of codes ? codes.split(",") : []) {
      void guestClient.card(code).then(
        (card) => {
          if (stopped) return;
          updateLinkPlan(code, { title: heroTitle(card), date: card.date });
          setLines((l) => ({ ...l, [code]: cardLine(card) }));
        },
        (e) => {
          if (stopped) return;
          const { line, gone } = failedLine(e instanceof GuestCallError ? e.code : undefined);
          setLines((l) => ({ ...l, [code]: line }));
          if (gone) markLinkPlanGone(code);
        },
      );
    }
    return () => { stopped = true; };
  }, [codes]);

  return lines;
}
