// The one Explore request and reply (docs/product/20-explore-and-things-to-do.md, part 3), as types.
// These belong in packages/contracts/src/explore.ts, which does not exist yet: the Explore route (pex35)
// is not built. When it lands, import its types here (or delete this file) and change load.ts; nothing
// else in this folder names the shape.

/** The windows of the request. There is no "tomorrow": it is `day` with tomorrow's city date. */
export type RequestWindow = "now" | "today" | "tonight" | "day" | "weekend";
export type CardKind = "place" | "event" | "activity";

export type ExploreRequest = {
  city: string;
  window: RequestWindow;
  /** Only with `window: day`: the city date, "2026-12-06". */
  date?: string;
  /** Any mix of the three kinds of card. Left out: all three. */
  kinds?: CardKind[];
  /** Categories or thing-to-do kinds, such as "outdoors". Left out: all. */
  categories?: string[];
  /** The web sends `city` only in this part: no device position, no picked area. */
  where: "city";
  /** For counts only; never changes the order. */
  source: "web";
};

export type ReplyWindow = {
  /** With the city's offset. */
  start: string;
  end: string;
  timeZone: string;
  /** "Tonight, Sat 5 Dec, 17:00 to 05:00" */
  label: string;
};

/** One reason: a code and its exact sentence (spec part 4). The code can be missing in bad data; such a reason is never drawn. */
export type ReplyReason = { code?: string; text: string };

/** One source of a card: its name, link and when it was checked. */
export type ReplySource = { name: string; link?: string | null; checkedAt?: string | null; seenOnly?: boolean };

export type ReplyBooking = { how: "walk_in" | "link" | "call" | "partner" | "tickets"; link?: string | null };

export type ReplyCard = {
  kind: CardKind;
  id: string;
  title: string;
  subtitle: string | null;
  category: string;
  area: string | null;
  /** One line of time: "Starts 20:00", "Open till 23:00", "Open all day", "About 2 hours". */
  timeLine: string | null;
  dayParts: string[];
  /** The band: "Under KES 1,000 a head", "Free". */
  price: string | null;
  booking: ReplyBooking | null;
  trust: "Verified" | "Found" | "Unconfirmed";
  /** A card with none is dropped before sending; the page drops one too, if it ever arrives. */
  sources: ReplySource[];
  /** Warnings that win over everything else: "Sold out", "Hours may be out of date". */
  flags: string[];
  buzz: string | null;
  /** Every reason, in order. The card shows the first 2; "Why this?" shows them all. */
  reasons: ReplyReason[];
  actions: string[];
  /**
   * NOT in the spec's card: where the pin goes on the map. The fixture carries it so the map view can be
   * built; the real reply needs it (or the map needs another read). A question for pex35.
   */
  location?: { lat: number; lng: number } | null;
};

/**
 * Only when there are no cards. The spec says "the closest things (another day, another area, or the next
 * window) and the sentence to show" and no more; this shape (a sentence, and other windows or days to try,
 * each with its words) is this part's reading of it. A question for pex35.
 */
export type ReplyEmpty = {
  sentence: string;
  closest: Array<{ label: string; window: RequestWindow; date?: string }>;
};

export type ExploreReply = {
  window: ReplyWindow;
  /** False on the web in this part: nothing here is personal. */
  personalised: boolean;
  /** "All of Nairobi" */
  where: string;
  /** One line with its credit, or none without a fresh forecast. */
  weather: string | null;
  /** The city's sunset on that day, "18:32". */
  sunset: string | null;
  cards: ReplyCard[];
  /** Only with `for: me`; never sent here. */
  leftOut?: Record<string, number>;
  empty?: ReplyEmpty;
  nextCursor: string | null;
};
