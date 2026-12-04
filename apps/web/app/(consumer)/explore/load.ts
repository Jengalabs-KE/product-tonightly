// One Explore read, as the page shows it. THE ONE PLACE TO CHANGE when the real route lands (pex35):
// swap `fixtureReply` below for a call to POST /explore, and take the types from @tonightly/contracts.
// Everything else in this folder reads the reply through loadExplore().
import { windowRange } from "@/src/consumer/lib/windows";
import { fixtureReply } from "./fixture";
import { toCard, type CardView } from "./model";
import type { ExploreReply, ExploreRequest, RequestWindow } from "./types";

/** Where a reply comes from: the fixture today, the route later. */
export type ExploreSourceFn = (request: ExploreRequest, now: Date) => ExploreReply | Promise<ExploreReply>;

export type Loaded =
  | {
      status: "ready";
      /** "Tonight, Sat 5 Dec, 17:00 to 05:00" */
      label: string;
      /** "All of Nairobi" */
      where: string;
      weather: string | null;
      sunset: string | null;
      cards: CardView[];
      /** Only when there are no cards: the reply's sentence and the closest things to try. */
      empty: { sentence: string; closest: Array<{ label: string; window: RequestWindow; date?: string }> } | null;
    }
  /** Today was asked for after 17:00 or before 05:00: the daytime is over, and nothing is read. */
  | { status: "day-over" }
  | { status: "failed" };

export async function loadExplore(request: ExploreRequest, now: Date = new Date(), read: ExploreSourceFn = fixtureReply): Promise<Loaded> {
  if (request.window === "today" && !windowRange("today", now)) return { status: "day-over" };
  try {
    const reply = await read(request, now);
    // A card with no source is never shown, whatever the reply holds.
    const cards = reply.cards.map((c) => toCard(c, now)).filter((c): c is CardView => c !== null);
    return {
      status: "ready",
      label: reply.window.label,
      where: reply.where,
      weather: reply.weather ?? null,
      sunset: reply.sunset ?? null,
      cards,
      empty: cards.length ? null : {
        sentence: reply.empty?.sentence || "Nothing is listed for this time yet.",
        closest: reply.empty?.closest ?? [],
      },
    };
  } catch {
    return { status: "failed" };
  }
}
