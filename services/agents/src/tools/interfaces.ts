/**
 * Tool interfaces. Agents only touch the outside world through these.
 * Each has a mock in `tools/mocks/` backed by made-up Nairobi fixtures.
 *
 * Shapes follow the vendors named in doc 17 (Brave or Serper for search,
 * Firecrawl or Jina for page reading, an Apify-type vendor for social), so a
 * real adapter is a thin mapping.
 */
import type { ExploreReply, ExploreRequest } from '../finder/explore.js';
import type { Category, HardLimits, Place, TonightEvent } from '../types.js';

/** Every tool call reports its own cost so the cost ledger can add it up. */
export interface Costed<T> {
  data: T;
  costUsd: number;
}

// ---------- Our database (level 1) ----------

export interface PlaceQuery {
  city: string;
  categories?: Category[];
  tags?: string[]; // any-of match
  areas?: string[]; // any-of; empty = whole city
  /** Free-text name search, used when a request names a venue. */
  nameContains?: string;
  /** The hard limits for this Ask, so a real search can drop clear fails early. The finder checks every record again. */
  limits?: HardLimits;
  /** False when nobody asked for a bar or a club: the search leaves them out, so the page is full of what may be shown. */
  nightlife?: boolean;
  limit?: number;
}

export interface PlacesSearch {
  search(q: PlaceQuery): Promise<Costed<Place[]>>;
  get(id: string): Promise<Place | undefined>;
  /** Exact-ish name match, used to match live finds to known places. */
  findByName(city: string, name: string): Promise<Place | undefined>;
  /** Is this plan for drinks or a night out? Then bars and clubs are asked for, whatever the words say. */
  planAsksNightlife?(planId: string): Promise<boolean>;
}

export interface EventQuery {
  city: string;
  from: string; // ISO
  to: string; // ISO
  categories?: Category[];
  tags?: string[];
  areas?: string[];
  venueId?: string;
  /** As in PlaceQuery. */
  nightlife?: boolean;
  limit?: number;
}

export interface EventsSearch {
  search(q: EventQuery): Promise<Costed<TonightEvent[]>>;
  /** The full record behind an event card, so the finder can check it against the hard limits. */
  get(id: string): Promise<TonightEvent | undefined>;
  findByTitle(city: string, title: string, onDay: string): Promise<TonightEvent | undefined>;
}

// ---------- find_things: the one Explore request ----------

export interface FindThingsOptions {
  /**
   * The hard limits for this Ask (diet, allergies, no alcohol, age, budget), so the search can drop
   * clear fails before it counts to the limit. Not part of the request and never stored with it.
   * The finder checks every record again.
   */
  limits?: HardLimits;
  /** Kinds of place the Ask refuses (`StructuredQuery.avoid`), so they do not fill the few cards sent. */
  avoid?: readonly string[];
}

/**
 * `find_things`: the one Explore request in, the Explore reply out (finder/explore.ts).
 *
 * - Input: the request with `source: tilly`, `limit` at most 8, `for` set to `me` or the Plan.
 *   It has no free-text field; an implementation must refuse a request that carries one.
 * - Output: places, events and things to do as cards, each with its sources. A card with no source
 *   is never returned. With nothing found: `empty`, with the closest things and a sentence.
 * - A Plan (`for: { plan }`) never gets a personal reason.
 * - Cost: none. It counts as part of the one Ask.
 */
export interface ThingsSearch {
  findThings(request: ExploreRequest, opts?: FindThingsOptions): Promise<ExploreReply>;
}

// ---------- Live web (level 2) ----------

/** Brave / Serper result shape, reduced to what we use. */
export interface WebResult {
  title: string;
  url: string;
  snippet: string;
  /** Publication or crawl date when the API gives one. */
  age?: string;
}

export interface WebSearch {
  search(q: { query: string; count: number; country: string }): Promise<Costed<WebResult[]>>;
}

/** Firecrawl / Jina Reader shape: URL in, clean markdown out. */
export interface ExtractedPage {
  url: string;
  title: string;
  markdown: string;
  fetchedAt: string;
  /** What kind of site this is, judged by the domain list in the adapter. */
  sourceType: 'venue_site' | 'ticketing' | 'listing' | 'blog' | 'news' | 'social' | 'unknown';
}

export interface PageExtract {
  /** `pasted`: a person gave this address (not a search or a listing), so it is counted by its path (live/page-reads.ts). */
  fetch(url: string, opts: { timeoutMs: number; pasted?: boolean }): Promise<Costed<ExtractedPage>>;
}

// ---------- Social (level 3, V1) ----------

/** Apify-type vendor: public posts of public business accounts, logged out. */
export interface SocialPost {
  url: string;
  platform: 'instagram' | 'facebook' | 'tiktok';
  account: string; // business handle, never a private person
  postedAt: string;
  caption: string;
  /** Text read off a poster image by the vendor or our vision step. */
  imageText?: string;
}

export interface SocialSearch {
  search(q: { query: string; city: string; maxPosts: number }): Promise<Costed<SocialPost[]>>;
}

// ---------- Maps ----------

export interface MapsTravel {
  travelMinutes(q: { fromArea: string; toArea: string; mode: 'drive' | 'walk' | 'matatu'; at: string }): Promise<Costed<number>>;
  directionsUrl(placeName: string, area: string): string;
  rideLink(toArea: string): string;
}

// ---------- Booking routes ----------

export interface Slot {
  start: string; // ISO
  partySize: number;
}

export interface AvailabilityCheck {
  /** Partner reservation systems only. */
  slots(q: { venueRef: string; from: string; to: string; partySize: number }): Promise<Costed<Slot[]>>;
  book(q: { venueRef: string; slot: Slot; guestFirstName: string; approvalId: string }): Promise<Costed<{ ok: boolean; reference?: string }>>;
}

/** A business message to a venue that has opted in. */
export interface WhatsAppMessage {
  to: string; // venueRef or opted-in member ref, never a raw number in agent code
  kind: 'template' | 'service';
  template?: { name: string; params: Record<string, string> };
  text?: string;
  /** Booking or plan this message belongs to, for audit and caps. */
  subjectId: string;
  /** The tap that allowed this message, when one is needed. */
  approvalId?: string;
  /**
   * Booking, step and sequence (plan 03, 8.4). The gateway must refuse a
   * second message with the same key, so a retry can never send twice.
   */
  idempotencyKey: string;
}

/**
 * Adapters throw errors with `temporary: true` for network trouble, 5xx and
 * rate limits (worth a retry), and `temporary: false` for permanent failures
 * (number not on WhatsApp, template paused, blocked).
 */
export interface ToolFailure extends Error {
  temporary: boolean;
}

export interface WhatsAppSend {
  send(msg: WhatsAppMessage): Promise<Costed<{ messageId: string }>>;
  /** Whether the recipient has opted in and not said stop. */
  canMessage(to: string): Promise<boolean>;
  /** Records that the recipient said stop. We never message them again. */
  recordStop(to: string): Promise<void>;
  /** A wa.me link with the request pre-written, for venues that have not opted in. */
  deepLink(venueRef: string, text: string): string;
}

/** M-Pesa STK push: asks the payer's phone to show the PIN prompt. We never hold the PIN or money. */
export interface MpesaStkPush {
  request(q: {
    payerRef: string;
    amountKes: number;
    payeeTill: string; // the venue's own till or paybill
    reference: string;
    approvalId: string;
  }): Promise<Costed<{ checkoutRequestId: string }>>;
}

export interface CalendarEvent {
  title: string;
  start: string;
  end: string;
  location: string;
}

export interface Calendar {
  invite(q: { userRef: string; event: CalendarEvent }): Promise<Costed<{ ok: boolean }>>;
}

// ---------- Write-back ----------

export type QueueItem =
  | {
      kind: 'place' | 'event';
      name: string;
      fields: Record<string, unknown>;
      sources: { url: string; seenAt: string }[];
      confidence: number;
      foundBy: string; // request id
    }
  | {
      kind: 'demand';
      query: string;
      structured: Record<string, unknown>;
      foundBy: string;
    }
  | {
      kind: 'correction';
      subjectId: string;
      note: string;
      foundBy: string;
    };

export interface VerificationQueue {
  insert(item: QueueItem): Promise<{ queueId: string }>;
}

/** Notifications to users inside the app (push). */
export interface Notifier {
  notify(q: { userRef: string; text: string; buttons?: string[]; subjectId: string }): Promise<void>;
}

/** The full tool belt handed to agents. */
export interface Tools {
  places: PlacesSearch;
  events: EventsSearch;
  /** `find_things`: places, events and things to do through the one Explore request. */
  things: ThingsSearch;
  web: WebSearch;
  pages: PageExtract;
  social: SocialSearch;
  maps: MapsTravel;
  availability: AvailabilityCheck;
  whatsapp: WhatsAppSend;
  mpesa: MpesaStkPush;
  calendar: Calendar;
  queue: VerificationQueue;
  notifier: Notifier;
}
