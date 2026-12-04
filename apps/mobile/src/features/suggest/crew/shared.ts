/**
 * Shared ideas: what a crew or a plan screen may show from an Explore reply made `for: plan`.
 * Plain code, no model, no screen. Spec: docs/product/20-explore-and-things-to-do.md, parts 3 and 4.
 *
 * The rule, in short. A plan screen is shared, so:
 *  - only public reasons (time, price, "Takes groups of 6"); a personal or unknown code is dropped;
 *  - no face line ("Wanjiru went"), only a rating from a source;
 *  - no member's first name anywhere on a card, and no word about a diet, an allergy or an age limit;
 *  - hard limits are applied by the server and never named here, so the reply's `leftOut` (a count by
 *    reason, which would show whose limit it was) is never read;
 *  - at most 3 cards, with at most 2 reasons each.
 */
import { MAX_CARD_REASONS, shownReasons, type ExploreCardBuzz, type ExploreCardKind, type ExploreCardSocial, type ExploreCardWarning, type ExploreReason } from "@tonightly/ui-native/v2";

/** How many ideas a crew page and Tilly's picks show. */
export const SHARED_LIMIT = 3;

/** One card as the reply sends it. Loose on purpose: a bad reply must not get past the rules by its shape. */
export type RawIdeaCard = {
  kind?: unknown;
  id?: unknown;
  title?: unknown;
  subtitle?: unknown;
  category?: unknown;
  area?: unknown;
  price?: unknown;
  trust?: unknown;
  flags?: unknown;
  buzz?: unknown;
  reasons?: unknown;
  social?: unknown;
  photo?: unknown;
  /** Where the card came from. The reply drops a card with none; a shared card does not draw them. */
  sources?: unknown;
};

/** The reply to a `for: plan` request, as far as a shared screen reads it. Any other field is ignored. */
export type PlanIdeasReply = {
  window?: { label?: string } | null;
  cards?: readonly RawIdeaCard[] | null;
  /** The only left-out field a shared screen may read: ONE number for the whole group. See GROUP_LEFT_OUT_LINE. */
  leftOutForGroup?: unknown;
  empty?: { sentence?: unknown } | null;
  /** Never read on a shared screen, whatever it holds (spec part 3: a count by reason hints at one member). */
  leftOut?: unknown;
  /** Never read on a shared screen. */
  personalised?: unknown;
};

/** A card a shared screen may draw. Everything the card shows is in here and nothing else. */
export type SharedCard = {
  id: string;
  kind: ExploreCardKind;
  /** The kind the reply gave; `activity` is a thing to do. */
  rawKind: "place" | "event" | "activity";
  title: string;
  meta: string;
  photo: string | null;
  verified: boolean;
  unconfirmed: boolean;
  warning?: ExploreCardWarning;
  buzz: ExploreCardBuzz | null;
  reasons: ExploreReason[];
  social?: ExploreCardSocial;
};

export type SharedIdeas = {
  cards: SharedCard[];
  /** "Tonight, Sat 5 Dec, 17:00 to 05:00", when the reply gave one. */
  windowLabel: string | null;
  /** The one neutral line about what was left out, or null. */
  leftOutLine: string | null;
  /** The sentence for an empty list, from the reply or ours. */
  emptySentence: string;
};

/**
 * THE SWITCH for the line "N left out for the group's settings" (UI plan, crew ideas).
 *
 * OFF. The UI plan asks for the line; the spec (part 4, "Hard limits remove items silently") says a Plan
 * screen shows no left-out line and its reply has no `leftOut`, because in a small group a count would hint at
 * one member's diet or age. The two disagree, and that is Nilay's to settle. Until he does, the line is
 * built and tested but not drawn. To turn it on: set this to true, and make the server send `leftOutForGroup`
 * (one whole number for the group, never split by reason or by person). Nothing else changes.
 */
export const GROUP_LEFT_OUT_LINE = false;

/** The neutral words. They name no person and no reason. */
export function leftOutWords(n: number): string {
  return `${n} left out for the group's settings`;
}

/** The line to draw, or null. Only a whole number of 1 or more, only with the switch on. */
export function leftOutLine(count: unknown, on: boolean = GROUP_LEFT_OUT_LINE): string | null {
  if (!on) return null;
  return typeof count === "number" && Number.isInteger(count) && count >= 1 ? leftOutWords(count) : null;
}

export const EMPTY_SENTENCE = "Nothing fits the whole crew for this time. Try another day.";

const WARNINGS: Record<string, ExploreCardWarning> = {
  "sold out": "sold-out",
  cancelled: "cancelled",
  "not re-checked yet": "not-rechecked",
  "hours may be out of date": "hours-stale",
};

/** Words that point at a person's limits. A shared card never says them, even in a public reason. */
const LIMIT_WORDS = /\b(allerg\w*|diet\w*|halal|kosher|vegan|vegetarian|gluten\w*|lactose|nut[- ]?free|coeliac|celiac|minimum age|age limit|(under|over)[- ]?(18|21))|\b(18|21)\+/i;
/** Second person is personal ("near you", "your taste"). A shared screen speaks about the crew. */
const SECOND_PERSON = /\b(you|your|yours|you're|you've)\b/i;

const text = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A matcher for the members' first names (whole words, any case). Names under 2 letters are not matched. */
export function nameMatcher(names: readonly string[]): (s: string) => boolean {
  const list = [...new Set(names.map((n) => text(n)).filter((n) => n.length >= 2))].map(escape);
  if (!list.length) return () => false;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${list.join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu");
  return (s) => re.test(s);
}

function kindOf(raw: unknown): { kind: ExploreCardKind; rawKind: SharedCard["rawKind"] } | null {
  if (raw === "place") return { kind: "place", rawKind: "place" };
  if (raw === "event") return { kind: "event", rawKind: "event" };
  if (raw === "activity" || raw === "thing") return { kind: "thing", rawKind: "activity" };
  return null;
}

function reasonsOf(raw: unknown, mentionsMember: (s: string) => boolean): ExploreReason[] {
  if (!Array.isArray(raw)) return [];
  const given: ExploreReason[] = raw.filter((r): r is ExploreReason => !!r && typeof r === "object" && typeof (r as ExploreReason).text === "string");
  // `shared: true`: only the public codes pass; a personal, sensitive or unknown code is dropped.
  return shownReasons(given, { shared: true, personalised: false, locationOn: false })
    .map((r) => ({ code: r.code, text: text(r.text) }))
    .filter((r) => r.text !== "" && !mentionsMember(r.text) && !LIMIT_WORDS.test(r.text) && !SECOND_PERSON.test(r.text))
    .slice(0, MAX_CARD_REASONS);
}

function socialOf(raw: unknown): ExploreCardSocial | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const s = raw as { rating?: unknown; source?: unknown; count?: unknown };
  // Only a rating from a named source. The face form ("people") is about friends: personal, so never here.
  if (typeof s.rating !== "number" || !Number.isFinite(s.rating) || s.rating < 0 || s.rating > 5) return undefined;
  const source = text(s.source);
  if (!source) return undefined;
  return { rating: s.rating, source, count: typeof s.count === "number" && Number.isFinite(s.count) ? s.count : 0 };
}

/** One card, cleaned for a shared screen, or null when it cannot be drawn. */
export function sharedCard(raw: RawIdeaCard, memberNames: readonly string[] = []): SharedCard | null {
  if (!raw || typeof raw !== "object") return null;
  const k = kindOf(raw.kind);
  const id = text(raw.id);
  const title = text(raw.title);
  if (!k || !id || !title) return null;
  const mentionsMember = nameMatcher(memberNames);
  // A title or a meta word that names a member, or a limit, is not drawn: the card is dropped whole.
  const meta = [text(raw.category), text(raw.area), text(raw.price)].filter(Boolean).join(" · ");
  if ([title, meta].some((s) => mentionsMember(s) || LIMIT_WORDS.test(s))) return null;
  const flags = Array.isArray(raw.flags) ? raw.flags.map(text).filter(Boolean) : [];
  const known = flags.map((f) => WARNINGS[f.toLowerCase()]).find(Boolean);
  const buzzText = text(raw.buzz);
  const trust = text(raw.trust);
  const social = socialOf(raw.social);
  return {
    id,
    kind: k.kind,
    rawKind: k.rawKind,
    title,
    meta,
    photo: typeof raw.photo === "string" && /^https?:\/\//i.test(raw.photo) ? raw.photo : null,
    verified: trust === "Verified",
    // A flag this build has no words for still wins over buzz: show Unconfirmed instead of a lively tag.
    unconfirmed: trust === "Unconfirmed" || (flags.length > 0 && !known),
    ...(known ? { warning: known } : {}),
    buzz: buzzText && flags.length === 0 && !mentionsMember(buzzText) ? { pill: buzzText, spoken: buzzText } : null,
    reasons: reasonsOf(raw.reasons, mentionsMember),
    ...(social ? { social } : {}),
  };
}

/**
 * What a shared screen draws for a reply: at most 3 cards, cleaned, no repeats, in the reply's order.
 * `leftOut` and `personalised` are never read.
 */
export function sharedIdeas(reply: PlanIdeasReply | null | undefined, opts: { memberNames?: readonly string[]; limit?: number; leftOutOn?: boolean } = {}): SharedIdeas {
  const limit = Math.min(opts.limit ?? SHARED_LIMIT, SHARED_LIMIT);
  const seen = new Set<string>();
  const cards: SharedCard[] = [];
  for (const raw of Array.isArray(reply?.cards) ? reply.cards : []) {
    const c = sharedCard(raw, opts.memberNames ?? []);
    if (!c || seen.has(`${c.rawKind}:${c.id}`)) continue;
    seen.add(`${c.rawKind}:${c.id}`);
    cards.push(c);
    if (cards.length >= limit) break;
  }
  const sentence = text(reply?.empty?.sentence);
  const names = nameMatcher(opts.memberNames ?? []);
  return {
    cards,
    windowLabel: text(reply?.window?.label) || null,
    leftOutLine: cards.length ? leftOutLine(reply?.leftOutForGroup, opts.leftOutOn) : null,
    emptySentence: sentence && !names(sentence) && !LIMIT_WORDS.test(sentence) ? sentence : EMPTY_SENTENCE,
  };
}
