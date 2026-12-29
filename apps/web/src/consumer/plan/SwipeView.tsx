"use client";
// The full vote's swipe view: one card at a time. Drawn only after "Swipe" is picked.
import { useEffect, useRef, type RefObject } from "react";
import { TABLE_STATUS_TEXT } from "./lightContract";
import { Tag, Text } from "@tonightly/ui-web/v2";
import { artFor, artVariant } from "../lib/format";
import { Notice, RoundVoteButtons, SwipeCard, type Vote } from "./kit";
import { pitchMeta } from "./Pitches";
import type { Pitch } from "./usePlan";

/** `toCardRef`: the tab that asked for this view. The keyboard goes from it to the card, unless the person has moved on. */
export function SwipeView({ top, left, onVote, toCardRef }: { top: Pitch | undefined; left: number; onVote: (pitchId: string, v: Vote) => void; toCardRef?: RefObject<Element | null> }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tab = toCardRef?.current;
    if (!tab) return;
    toCardRef.current = null;
    // A browser that does not focus a tapped button leaves the keyboard on the page itself.
    if (document.activeElement === tab || document.activeElement === document.body) box.current?.querySelector<HTMLElement>(".tn-swipe-top")?.focus();
  }, [toCardRef]);
  if (!top) return <Notice tone="success">You&apos;ve voted on every pitch. Switch to List to change a vote.</Notice>;
  return (
    <div className="plw-swipe" ref={box}>
      <SwipeCard
        key={top.id}
        name={top.target?.name ?? "A pitch"}
        meta={pitchMeta(top)}
        art={artFor(top.target?.category ?? "food")}
        artVariant={artVariant(top.placeId ?? top.eventId ?? top.id)}
        badge={top.byTilly ? <Tag kind="tilly" icon="sparkle">Tilly&apos;s pick</Tag> : undefined}
        reasons={[
          ...(top.reason ? [{ icon: "check-circle" as const, text: top.reason }] : []),
          ...top.flags.map((f) => ({ icon: "warning" as const, text: f, tone: "warning" as const })),
          ...(top.tableStatus ? [{ icon: "clock" as const, text: TABLE_STATUS_TEXT[top.tableStatus] }] : []),
        ]}
        onVote={(v: Vote) => onVote(top.id, v)}
      />
      <RoundVoteButtons placeName={top.target?.name ?? "this pitch"} onVote={(v) => onVote(top.id, v)} />
      <Text variant="footnote" color="muted" as="p">{left} left to vote on</Text>
    </div>
  );
}
