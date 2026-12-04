/**
 * The port behind "Tilly's picks for tonight" (UI plan row pui13).
 *
 * The picks come from the one Explore request and reply (docs/product/20, part 3). `GET /explore` is row
 * pex35 and is not on main yet, so the shelf asks this port. Today the port is the fixture in `fixture.ts`.
 * When pex35 lands, one adapter implements `PicksPort` over `GET /explore` and is passed to
 * `PicksPortProvider`; nothing else in the shelf changes.
 *
 * The shapes are a thin slice of the spec's request and reply:
 *  - the request is the spec's request with `window: "tonight"`, `for: "me"`, `source: "today"` and `limit: 3`;
 *  - a card is the spec's card. The spec sends `flags` as sentences ("Sold out"); the adapter maps each to
 *    one of the ids below. `kind: "activity"` is the spec's name for a thing to do (the kit says "thing").
 *
 * The reply never holds a score, a weight, a position, a person's name or a sensitive fact. The shelf
 * still checks: a personal reason shows only when the person turned personalisation on AND the reply says
 * `personalised`, and a sensitive reason never shows.
 */
import { createContext, createElement, useContext, type ReactNode } from "react";
import type { ExploreCardBuzz, ExploreCardSocial } from "@tonightly/ui-native/v2";

export type PicksKind = "place" | "event" | "activity";

/** Warnings that win over everything else on a card. The adapter maps the spec's sentences to these. */
export type PicksFlag = "sold-out" | "cancelled" | "not-rechecked" | "hours-stale";

export type PicksWhere =
  /** Needs the location consent. Without it the reply falls back to the city and says so in `where`. */
  | "near_me"
  | "city"
  /** A picked area, by its name. */
  | { area: string };

export interface PicksRequest {
  city: string;
  window: "tonight";
  where: PicksWhere;
  for: "me";
  limit: 3;
  source: "today";
}

export interface PicksSource {
  name: string;
  href?: string;
  /** "2h ago". */
  checked?: string;
}

export interface PicksCard {
  kind: PicksKind;
  id: string;
  title: string;
  /** The spec's `subtitle`: the category for a place ("Rooftop grill"), the venue for an event. */
  subtitle?: string;
  area?: string;
  /** One line of time: "Starts 20:00", "Open till 23:00", "Open all day", "About 2 hours". */
  timeLine?: string;
  /** The price band: "KSh 1,800 a head", "Free". */
  price?: string;
  photo: string | null;
  /** `Verified` draws the seal. `Unconfirmed` draws the tag. */
  trust: "Verified" | "Found" | "Unconfirmed";
  flags: PicksFlag[];
  /** The buzz label in the shape `ranking.buzzText()` gives, or null. */
  buzz: ExploreCardBuzz | null;
  isNew?: boolean;
  /** Every reason, in order, each a code and its sentence. The card draws the first 2 it may show. */
  reasons: Array<{ code: string; text: string; personal?: boolean; sensitive?: boolean }>;
  /** A rating from one source, or friends ("2 friends are going", only those who allow it). */
  social?: ExploreCardSocial;
  /** A card with no source is dropped before the reply is sent. */
  sources: PicksSource[];
}

export interface PicksReply {
  /** True only when personalisation is on for this person (the server's answer, not the phone's). */
  personalised: boolean;
  /** What was used: "Near you", "Westlands" or "All of Nairobi", and `near` when it is the person's position. */
  where: { label: string; near: boolean };
  /** At most 3. An empty list is "nothing to suggest". */
  cards: PicksCard[];
}

export interface PicksPort {
  load(request: PicksRequest, signal?: AbortSignal): Promise<PicksReply>;
  /**
   * "Not for me": the person hid this card. Called once, when the 5 seconds of Undo end. A pick hidden here
   * stays out of later replies (the hidden list is row pui37).
   */
  notForMe?(card: { kind: PicksKind; id: string }): Promise<void> | void;
}

const Ctx = createContext<PicksPort | null>(null);

export function PicksPortProvider({ port, children }: { port: PicksPort; children: ReactNode }) {
  return createElement(Ctx.Provider, { value: port }, children);
}

/** The port the app was given; null when nobody gave one (the screen then uses the fixture). */
export const usePicksPortOverride = (): PicksPort | null => useContext(Ctx);
