/**
 * The fixture behind the picks port, until `GET /explore` (pex35) is on main. Every venue and line here is
 * made up (UI plan 2.2 sample words); no real person, phone number or venue contact (repo rule 2).
 * Friends are never named: "2 friends are going".
 */
import { SAMPLE_PHOTOS } from "@tonightly/ui-native/v2";
import type { PicksCard, PicksPort, PicksReply, PicksRequest } from "./port";

export const FIXTURE_CARDS: readonly PicksCard[] = [
  {
    kind: "place",
    id: "fx-lantern-house",
    title: "Lantern House",
    subtitle: "Rooftop grill",
    area: "Westlands",
    timeLine: "Open till 23:00",
    price: "KSh 1,800 a head",
    photo: SAMPLE_PHOTOS.lantern,
    trust: "Verified",
    flags: [],
    buzz: null,
    reasons: [
      { code: "time.open_till", text: "Open till 23:00" },
      { code: "taste.rooftop", text: "Like the rooftop bars you saved", personal: true },
      { code: "group.fits", text: "Takes groups of up to 8" },
    ],
    social: { rating: 4.6, source: "Plansy", count: 58 },
    sources: [{ name: "Lantern House's own page", checked: "2h ago" }, { name: "Plansy reviews", checked: "1h ago" }],
  },
  {
    kind: "event",
    id: "fx-jazz-terrace",
    title: "Jazz on the Terrace",
    subtitle: "Lantern House",
    area: "Westlands",
    timeLine: "Sat 20:00",
    price: "KSh 1,000",
    photo: SAMPLE_PHOTOS.mercato,
    trust: "Found",
    flags: [],
    buzz: { pill: "Selling fast", spoken: "Selling fast: the ticket site shows few tickets left." },
    reasons: [
      { code: "time.starts_at", text: "Starts at 20:00" },
      { code: "friends.going", text: "2 friends are going", personal: true },
      { code: "price.under_budget", text: "Under KSh 1,500 a head" },
    ],
    social: { people: [], text: "2 friends are going", personal: true },
    sources: [{ name: "The ticket page", checked: "3h ago" }],
  },
  {
    kind: "activity",
    id: "fx-kart-arena",
    title: "Kart Arena night laps",
    subtitle: "Go-karting",
    area: "Kilimani",
    timeLine: "About 45 minutes",
    price: "KSh 2,000 a head",
    photo: SAMPLE_PHOTOS.kiko,
    trust: "Found",
    flags: [],
    buzz: null,
    isNew: true,
    reasons: [
      { code: "time.open_till", text: "Open till 22:00" },
      { code: "taste.games", text: "Like the games nights you saved", personal: true },
      { code: "weather.dry", text: "Dry evening, good for outdoors" },
    ],
    social: { rating: 4.5, source: "Google", count: 860 },
    sources: [{ name: "Kart Arena's own page", checked: "5h ago" }],
  },
];

export interface FixtureOptions {
  /** How long a load takes. Default 0. */
  delayMs?: number;
  /** "ready" (default), "empty" (nothing to suggest), "error" (the load fails), "loading" (never answers). */
  mode?: "ready" | "empty" | "error" | "loading";
  /** What the reply says about personalisation. Default true: the phone's consent still decides what shows. */
  personalised?: boolean;
  cards?: readonly PicksCard[];
}

/** The fixture port. It records every "Not for me" in `hidden`, and leaves those cards out of later loads. */
export function fixturePicksPort(options: FixtureOptions = {}): PicksPort & { hidden: string[]; requests: PicksRequest[] } {
  const { delayMs = 0, mode = "ready", personalised = true, cards = FIXTURE_CARDS } = options;
  const hidden: string[] = [];
  const requests: PicksRequest[] = [];
  return {
    hidden,
    requests,
    async load(request, signal) {
      requests.push(request);
      if (mode === "loading") return new Promise<PicksReply>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted"))));
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      if (mode === "error") throw new Error("The picks could not load.");
      const where =
        request.where === "near_me" ? { label: "Near you", near: true } : request.where === "city" ? { label: "All of Nairobi", near: false } : { label: request.where.area, near: false };
      const list = mode === "empty" ? [] : cards.filter((c) => !hidden.includes(`${c.kind}:${c.id}`)).slice(0, request.limit);
      return { personalised, where, cards: list };
    },
    notForMe(card) {
      hidden.push(`${card.kind}:${card.id}`);
    },
  };
}
