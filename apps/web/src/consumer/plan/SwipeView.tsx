"use client";
// The full vote's swipe view: one card at a time. Drawn only after "Swipe" is picked.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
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
  // Each pitch is a card of its own, so the keyboard would fall back to the page when the card changes. It goes on to
  // the new card when it was on the old one. React sends no blur for a card it takes away, so this stays true then.
  const onCard = useRef(false);
  useLayoutEffect(() => {
    // No card left: a pitch that comes later must not take the keyboard from the page.
    if (!top?.id) onCard.current = false;
    if (onCard.current && document.activeElement === document.body) box.current?.querySelector<HTMLElement>(".tn-swipe-top")?.focus({ preventScroll: true });
  }, [top?.id]);
  if (!top) return <Notice tone="success">You&apos;ve voted on every pitch. Switch to List to change a vote.</Notice>;
  return (
    <div className="plw-swipe" ref={box} onFocus={(e) => (onCard.current = e.target.classList.contains("tn-swipe-top"))} onBlur={() => (onCard.current = false)}>
      <SwipeCard
        key={top.id}
        name={top.target?.name ?? "A pitch"}
        meta={pitchMeta(top)}
        art={artFor(top.target?.category ?? "food")}
        artVariant={artVariant(top.placeId ?? top.eventId ?? top.id)}
        badge={top.byTilly ? <Tag kind="tilly" icon="sparkle">Tilly&apos;s pick</Tag> : undefined}
        reasons={[
          ...(top.reason ? [{ icon: "check-circle" as const, text: top.reason }] : []),
          ...top.flags.map((f) => ({ icon: "warning" as const, text: f.charAt(0).toUpperCase() + f.slice(1), tone: "warning" as const })),
          ...(top.tableStatus ? [{ icon: "clock" as const, text: TABLE_STATUS_TEXT[top.tableStatus] }] : []),
        ]}
        onVote={(v: Vote) => onVote(top.id, v)}
      />
      <RoundVoteButtons placeName={top.target?.name ?? "this pitch"} onVote={(v) => onVote(top.id, v)} />
      <Text variant="footnote" color="muted" as="p">{left} left to vote on</Text>
    </div>
  );
}
