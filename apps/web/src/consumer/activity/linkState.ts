// One line saying where a plan opened from a link stands, for someone with no account.
import { closesLine, guestStage } from "../../../app/(guest)/_lib/guest/cardLines";
import { isPast } from "../lib/night";
import { LINK_PLANS_MAX } from "../../../app/(guest)/_lib/linkPlans";
import type { GuestCard } from "../../../app/(guest)/_lib/guest/contract";

/** How many links a page asks about: all that are kept, so no listed day or time is an old one. */
export const LINK_CHECKS_MAX = LINK_PLANS_MAX;

export const LINK_GONE_LINE = "This link is not working any more";

export function cardLine(card: Pick<GuestCard, "status" | "cutoff" | "winner" | "date" | "window">, now = Date.now()): string {
  switch (card.status) {
    case "gathering":
      return ["Picking places", closesLine(card, now)].filter(Boolean).join(" · ");
    case "voting":
      if (card.cutoff && Date.parse(card.cutoff) <= now) return "Vote closed · Waiting for the organiser";
      return ["Voting is open", closesLine(card, now)].filter(Boolean).join(" · ");
    case "locked":
    case "booking":
    case "booked":
    case "happened": {
      // On until 6am, or the planned end in the day, as on every other page; with no day on the card a night that has been is done.
      const stage = guestStage(card, now);
      return [stage === "started" || isPast(stage) ? "Done" : "It's on", card.winner?.name].filter(Boolean).join(" · ");
    }
    case "cancelled":
      return "This plan was called off";
    default:
      return LINK_GONE_LINE;
  }
}

/** What a failed look-up means. `gone` links are not asked about again. */
export function failedLine(code: string | undefined): { line: string; gone: boolean } {
  if (code === "link_gone") return { line: LINK_GONE_LINE, gone: true };
  if (code === "guest_token_invalid") return { line: "Open the link to see it", gone: false };
  return { line: "Couldn't check just now", gone: false };
}
