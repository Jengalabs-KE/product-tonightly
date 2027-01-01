/**
 * The shapes the Ask screens read. They mirror B04's finder answer (`services/agents/src/finder/answer.ts`:
 * FinderAnswer, FinderOption, OptionAction) and add what a phone needs for streaming. B28 owns the real
 * routes; until `packages/contracts` has them, this file is the proposal (README "Routes for B28 and B09").
 *
 * Rules the screens rely on (plan/03, G1 and G8):
 * - Cards are drawn from records. `title`, times, prices and places come from data fields, never from
 *   model text. Tilly's own words are only `intro`, `why` and `message`.
 * - `trust` is "verified" only when the verification rules said so. A live find is "found" or "unconfirmed".
 */

export type TrustLabel = "verified" | "found" | "unconfirmed";

export type OptionAction =
  | { kind: "plan_this" }
  | { kind: "request_table"; route: "whatsapp_request" }
  | { kind: "book"; route: "partner" }
  /** A wa.me link the person sends from their own WhatsApp. */
  | { kind: "message_venue"; url: string }
  | { kind: "call_yourself" }
  | { kind: "tickets"; url: string }
  | { kind: "directions"; url: string }
  | { kind: "save" };

export interface SourceLink {
  url: string;
  /** "Venue page", "Ticket page", "Instagram post". */
  label: string;
  seenAt: string;
}

export interface AskOption {
  /** A place or event id, or "live:..." for a live find that is not in our records yet. */
  refId: string;
  origin: "database" | "live";
  kind: "place" | "event";
  title: string;
  /** Top-level category slug (food, drinks, nightlife, events ...). Picks the illustration. Proposed addition. */
  category?: string;
  /** "Rooftop bar" or "Comedy". Proposed addition. */
  subtitle?: string;
  area?: string;
  /** For events: the venue's name as listed. Proposed addition. */
  venueName?: string;
  startsAt?: string;
  priceFromKes?: number;
  /** One line on why this fits, built from facts in the record. */
  why: string;
  trust: TrustLabel;
  confidence: number;
  freshness: { checkedAt: string; label: string; seenOnly?: boolean };
  sources: SourceLink[];
  /** "Unconfirmed: check the link before you go", "18+, bring ID". */
  cautions: string[];
  actions: OptionAction[];
  level: 1 | 2 | 3;
}

export interface AskQuota {
  /** Asks left today (20 a day, plan/03 section 7). */
  asksLeft: number;
  asksPerDay: number;
  /** Live web searches left today (5 a day for free accounts, founder decision 18). */
  liveLeft: number;
  livePerDay: number;
}

interface Base {
  runId: string;
  levelReached: 0 | 1 | 2 | 3;
  cached: boolean;
}

export type AskAnswer =
  | (Base & {
      kind: "options";
      intro: string;
      options: AskOption[];
      /** Honest notes: "You have used today's live web searches, so these come from what we already know." */
      notes: string[];
      /** The quiet lines under the list, from the server: 18 and over with a ride home, and an allergy. Shown whole. */
      goodToKnow?: string[];
      feedback: string;
      /** "Searched our places and 2 venue sites · 4s". Proposed addition. */
      searched?: string;
      /** "Left out 2 places that don't serve halal." Proposed addition. */
      leftOut?: string;
      /** Short follow-ups Tilly offers ("Cheaper", "Tomorrow instead"). Proposed addition. */
      followUps: string[];
      followUp?: { via: "push" | "whatsapp"; notice: string };
    })
  | (Base & { kind: "no_results"; message: string; closest: AskOption[]; notes: string[]; goodToKnow?: string[]; offerAlert: true; feedback: string; followUps: string[];
      /** This person's own saved food needs, when they are why nothing is left. Shown to them alone. */
      savedNeeds?: string[];
      /** Places that may fit but do not list a diet asked for. Never shown as a fit. */
      toCheck?: AskOption[] })
  | (Base & { kind: "clarify"; question: string; buttons: string[] })
  | (Base & { kind: "off_topic"; message: string })
  | (Base & { kind: "refused"; message: string })
  | (Base & { kind: "rate_limited"; message: string });

/** What a phone sends. `conversationId` keeps the context of a Tilly chat. */
export interface AskRequest {
  text?: string;
  /** A voice note to turn into text first (English, Swahili, Sheng). */
  voice?: VoiceNote;
  mode: "text" | "voice";
  conversationId: string;
  /** The answer a follow-up refines (chip or typed). */
  followUpOf?: string;
  channel: "app";
}

export interface VoiceNote {
  /** A local file (native) or an object URL (web). Deleted on the phone once sent. */
  uri: string;
  mimeType: string;
  seconds: number;
}

/**
 * One line of the answer stream, in order: run → heard (voice only) → understood → searching(ours) →
 * options(1) → searching(web) → options(2) → answer. Proposed as newline-delimited JSON on `POST /ask`.
 */
export type AskStreamEvent =
  | { type: "run"; runId: string; quota: AskQuota }
  | { type: "heard"; text: string }
  | { type: "understood"; summary: string[] }
  | { type: "searching"; step: "ours" | "web"; detail?: string }
  | { type: "options"; level: 1 | 2 | 3; options: AskOption[]; goodToKnow?: string[] }
  | { type: "answer"; answer: AskAnswer; quota: AskQuota }
  /** `consent_needed`: the server has a no to Tilly from this person. The page asks again; nothing broke. */
  | { type: "error"; message: string; code?: "consent_needed" };

/** "Wrong or missing? Tell us." Goes to the verification queue (docs/product/17, step 8). */
export interface AskFeedback {
  runId: string;
  kind: "missing" | "wrong";
  /** The card that is wrong, when kind is "wrong". */
  refId?: string;
  /** What is wrong or missing, in the person's words (300 characters at most). */
  note: string;
}

export const TRUST_WORDS: Record<TrustLabel, string> = { verified: "Verified", found: "Found", unconfirmed: "Unconfirmed" };
