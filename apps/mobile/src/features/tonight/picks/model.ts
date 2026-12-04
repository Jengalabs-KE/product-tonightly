/** From a picks card to the kit's Explore card (UI plan 2.2). No rule is repeated here: the kit's card decides what shows. */
import type { ExploreCardKind, ExploreCardProps } from "@tonightly/ui-native/v2";
import type { PicksCard } from "./port";

export const cardKind = (c: PicksCard): ExploreCardKind => (c.kind === "activity" ? "thing" : c.kind);

/**
 * The one meta line (spec 2.2):
 *   place   "Rooftop grill · Westlands · KSh 1,800 a head"
 *   event   "Sat 20:00 · Lantern House · KSh 1,000"
 *   thing   "About 2 hours · Muthaiga · Free"
 */
export function metaLine(c: PicksCard): string {
  const parts = c.kind === "place" ? [c.subtitle, c.area, c.price] : c.kind === "event" ? [c.timeLine, c.subtitle, c.price] : [c.timeLine, c.area, c.price];
  return parts.filter((p): p is string => typeof p === "string" && p.trim() !== "").join(" · ");
}

/** The key a card is known by: the same id can be a place and an event. */
export const cardKey = (c: Pick<PicksCard, "kind" | "id">) => `${c.kind}:${c.id}`;

/** Where a tap on the card goes. A thing to do has no page yet (UI plan row pui34), so it does not open. */
export function cardHref(c: PicksCard): string | null {
  if (c.kind === "place") return `/place/${c.id}?from=feed`;
  if (c.kind === "event") return `/event/${c.id}?from=feed`;
  return null;
}

export type PicksAudience = { personalised: boolean; locationOn: boolean };

/** The card's own props. Always the person's own screen (`shared: false`); personal lines follow `personalised`. */
export function cardProps(c: PicksCard, a: PicksAudience): ExploreCardProps {
  return {
    kind: cardKind(c),
    title: c.title,
    verified: c.trust === "Verified",
    unconfirmed: c.trust === "Unconfirmed",
    photo: c.photo,
    meta: metaLine(c),
    reasons: c.reasons,
    shared: false,
    personalised: a.personalised,
    locationOn: a.locationOn,
    social: c.social,
    warning: c.flags[0],
    buzz: c.buzz,
    isNew: c.isNew,
  };
}
