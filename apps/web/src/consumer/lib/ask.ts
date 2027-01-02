// The Ask on the web: the call to Tilly (askTilly, below) and the shapes of her answer.
// `parseAsk` is the old page's own reading of an Ask. The page no longer uses it (Tilly reads the Ask now);
// it stays only because src/consumer/test/lib.test.ts still tests it. Delete both together.
// Pure apart from askTilly's network call, which a test replaces with a fixture.

export type AskWhen = "tonight" | "tomorrow" | "weekend" | null;

export interface AskQuery {
  text: string;
  /** Category for the place search. */
  category: string | null;
  /** Words matched against subcategories ("rooftop", "brunch"). */
  kinds: string[];
  /** A name to look for, when the Ask looks like one. */
  name: string | null;
  partySize: number | null;
  when: AskWhen;
  /** Area words found in the text ("westlands"). */
  areaWord: string | null;
  wantsEvents: boolean;
  /** Budget cap per head in minor units ("under 3k" = 300000). */
  budgetMinor: number | null;
}

const CATEGORY_WORDS: Array<[RegExp, string, string[]]> = [
  [/\b(rooftops?|terrace)\b/, "drinks", ["rooftop", "terrace"]],
  [/\b(bars?|drinks?|cocktails?|pub|wine|beer)\b/, "drinks", []],
  [/\b(clubs?|clubbing|dance|dancing|party|parties|night ?out)\b/, "nightlife", []],
  [/\b(live music|jazz|band|concerts?|gigs?)\b/, "nightlife", ["live-music", "music", "jazz"]],
  [/\b(brunch|breakfast)\b/, "food", ["brunch", "breakfast"]],
  [/\b(coffee|cafes?)\b/, "food", ["cafe", "coffee"]],
  [/\b(nyama|grill|bbq|street food)\b/, "food", ["grill", "street-food", "nyama"]],
  [/\b(dinner|lunch|food|eat|restaurants?|vegetarian|vegan|halal|pizza|sushi|indian|thai)\b/, "food", []],
  [/\b(comedy|theatre|art|gallery|museum|culture)\b/, "culture", []],
  [/\b(kids|family|children)\b/, "family", []],
  [/\b(spa|yoga|gym|wellness)\b/, "wellness", []],
  [/\b(business|networking|conference|expo|meetup)\b/, "business", []],
  [/\b(staycation|hotel|pool|day pass)\b/, "hospitality", []],
];

const EVENT_WORDS = /\b(events?|gigs?|concerts?|shows?|live music|tickets?|festival|quiz|open mic|what'?s on)\b/;
const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const FILLER = /\b(a|an|the|for|in|at|of|on|with|and|to|me|us|we|my|some|somewhere|place|places|spot|spots|good|nice|tonight|today|tomorrow|this|weekend|near|around|people|friends|crew|group|under|below|max|budget|ksh|kes|k|\d+)\b/g;

export function parseAsk(raw: string, isArea: (word: string) => boolean): AskQuery {
  const text = raw.trim().slice(0, 200);
  const t = text.toLowerCase();
  let category: string | null = null;
  const kinds: string[] = [];
  let matchedWords = t;
  for (const [re, cat, ks] of CATEGORY_WORDS) {
    if (re.test(t)) {
      category ??= cat;
      kinds.push(...ks);
      matchedWords = matchedWords.replace(new RegExp(re.source, "g"), " ");
    }
  }
  const sizeM = /\b(?:for|party of|group of|table for)\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/.exec(t) ?? /\b(\d{1,2})\s+(?:people|of us|friends)\b/.exec(t);
  const partySize = sizeM ? (Number(sizeM[1]) || NUMBER_WORDS[sizeM[1]!] || null) : null;
  const when: AskWhen = /\b(tonight|today|now)\b/.test(t) ? "tonight" : /\btomorrow\b/.test(t) ? "tomorrow" : /\b(weekend|saturday|sunday)\b/.test(t) ? "weekend" : null;
  const budget = /\b(?:under|below|max|less than)\s*(?:ksh|kes)?\s*([\d,.]+)\s*(k)?\b/.exec(t);
  const budgetMinor = budget ? Math.round(Number(budget[1]!.replace(/,/g, "")) * (budget[2] ? 1000 : 1) * 100) || null : null;
  let areaWord: string | null = null;
  const words = t.split(/[^a-z/]+/).filter(Boolean);
  for (let i = 0; i < words.length && !areaWord; i++) {
    const two = words.slice(i, i + 2).join(" ");
    if (i + 1 < words.length && isArea(two)) areaWord = two;
    else if (isArea(words[i]!)) areaWord = words[i]!;
  }
  if (areaWord) matchedWords = matchedWords.replace(areaWord, " ");
  const rest = matchedWords.replace(FILLER, " ").replace(/[^a-z0-9' &-]+/g, " ").replace(/\s+/g, " ").trim();
  const name = rest.length >= 2 && rest.split(" ").length <= 4 ? rest : null;
  return { text, category, kinds, name, partySize, when, areaWord, wantsEvents: EVENT_WORDS.test(t) || (!category && !name), budgetMinor };
}

/** Example Asks for the chips under the Ask bar. */
/** Four of them stand on the Ask page. */
export const ASK_EXAMPLES = ["Dinner for 6 tonight", "Something outdoors on Saturday", "Sunday brunch in Karen", "A day out with the kids", "Live music tonight"];

// ---------------------------------------------------------------------------------------------
// Tilly on the web (pex43). The Ask page no longer searches. It sends the words to Tilly's own
// call, `POST /ask` (apps/api/src/modules/ask), reads the stream of events it answers with, and
// draws the cards of the final answer. Each card shows its sources; a card with none is dropped.
// The shapes below mirror the API's stream (contract.ts) and the finder's answer
// (services/agents/src/finder/answer.ts). Nothing here makes a model call: the API decides that.
// ---------------------------------------------------------------------------------------------

export type AskTrust = "verified" | "found" | "unconfirmed";

export interface AskSource {
  url: string;
  /** "Venue page", "Ticket page", "Instagram post". */
  label: string;
  seenAt: string;
}

export type AskAction =
  | { kind: "plan_this" }
  | { kind: "request_table"; route: "whatsapp_request" }
  | { kind: "book"; route: "partner" }
  | { kind: "message_venue"; url: string }
  | { kind: "call_yourself" }
  | { kind: "tickets"; url: string }
  | { kind: "directions"; url: string }
  | { kind: "save" };

export interface AskOption {
  /** A place or event id, or "live:..." for a find from the web that is not in our records yet. */
  refId: string;
  origin: "database" | "live";
  kind: "place" | "event";
  title: string;
  category?: string;
  subtitle?: string;
  venueName?: string;
  area?: string;
  startsAt?: string;
  priceFromKes?: number;
  why: string;
  trust: AskTrust;
  freshness?: { checkedAt: string; label: string; seenOnly?: boolean };
  sources: AskSource[];
  cautions: string[];
  actions: AskAction[];
}

interface AnswerBase {
  runId: string;
}

export type AskAnswer =
  | (AnswerBase & { kind: "options"; intro: string; options: AskOption[]; notes: string[]; /** Quiet lines under the list, from the API. */ goodToKnow?: string[]; searched?: string; leftOut?: string; followUps: string[] })
  | (AnswerBase & { kind: "no_results"; message: string; closest: AskOption[]; notes: string[]; /** Quiet lines under the list, from the API. */ goodToKnow?: string[]; searched?: string; followUps: string[];
      /** This person's own saved food needs, when they are why nothing is left. Shown to them alone. */
      savedNeeds?: string[];
      /** Places that may fit but do not list a diet asked for. Never shown as a fit. */
      toCheck?: AskOption[] })
  | (AnswerBase & { kind: "clarify"; question: string; buttons: string[] })
  | (AnswerBase & { kind: "off_topic"; message: string })
  | (AnswerBase & { kind: "refused"; message: string })
  | (AnswerBase & { kind: "rate_limited"; message: string });

/** One line of the stream. The page only needs the last two kinds; the rest is progress. */
export type AskStreamLine =
  | { type: "answer"; answer: AskAnswer }
  | { type: "error"; message: string }
  | { type: "run" | "heard" | "understood" | "searching" | "options" };

/** What the page gets back. It never throws: the page shows a plain notice for "failed". "signed_out" means
 * the API did not take the sign-in that was sent; AskAnswer.tsx renews it, or asks again as a visitor. */
export type TillyResult = { status: "answer"; answer: AskAnswer } | { status: "failed"; message: string; /** This person said no to Tilly: the page links to where to turn it on. */ saidNo?: true; /** Asking again now will not help. */ final?: true } | { status: "signed_out" };

export const FAILED = "Tilly can't answer right now. Try again in a moment.";

export interface AskDeps {
  /** Where the API is, as the browser reaches it. */
  baseUrl: string;
  /** The network. The page passes the real one; tests pass a fixture. */
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  /** Keeps one Ask together on the API's side. */
  conversationId: string;
  /** The signed-in person's access token; none for a visitor. With it, the API uses their own limit and saved needs. */
  token?: string | null;
  /** This browser's device number, so people who share an address do not share one visitor limit. */
  deviceId?: string | null;
  signal?: AbortSignal;
  /** How the server read the question ("Near Westlands"), before its answer. */
  onUnderstood?: (summary: string[]) => void;
}

/** Reads newline-delimited JSON from a body. A line that is not JSON is skipped, not trusted. */
export async function* readNdjson(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (line: string): unknown[] => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        yield* parse(line);
      }
    }
    buffer += decoder.decode();
    yield* parse(buffer);
  } finally {
    reader.releaseLock();
  }
}

const isStr = (v: unknown): v is string => typeof v === "string";
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : []);

function readSource(v: unknown): AskSource | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (!isStr(s.label) || !s.label.trim()) return null;
  return { url: isStr(s.url) ? s.url : "", label: s.label.trim(), seenAt: isStr(s.seenAt) ? s.seenAt : "" };
}

function readOption(v: unknown): AskOption | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isStr(o.refId) || !isStr(o.title) || !o.title.trim()) return null;
  if (o.kind !== "place" && o.kind !== "event") return null;
  const trust: AskTrust = o.trust === "verified" || o.trust === "found" ? o.trust : "unconfirmed";
  const f = o.freshness as Record<string, unknown> | undefined;
  return {
    refId: o.refId,
    origin: o.origin === "live" ? "live" : "database",
    kind: o.kind,
    title: o.title.trim(),
    category: isStr(o.category) ? o.category : undefined,
    subtitle: isStr(o.subtitle) ? o.subtitle : undefined,
    venueName: isStr(o.venueName) ? o.venueName : undefined,
    area: isStr(o.area) ? o.area : undefined,
    startsAt: isStr(o.startsAt) ? o.startsAt : undefined,
    priceFromKes: typeof o.priceFromKes === "number" ? o.priceFromKes : undefined,
    why: isStr(o.why) ? o.why : "",
    trust,
    freshness: f && isStr(f.checkedAt) ? { checkedAt: f.checkedAt, label: isStr(f.label) ? f.label : "", ...(f.seenOnly === true ? { seenOnly: true } : {}) } : undefined,
    sources: (Array.isArray(o.sources) ? o.sources : []).map(readSource).filter((s): s is AskSource => s !== null),
    cautions: strs(o.cautions),
    actions: (Array.isArray(o.actions) ? o.actions : []).filter((a): a is AskAction => !!a && typeof a === "object" && isStr((a as { kind?: unknown }).kind)),
  };
}

const options = (v: unknown) => (Array.isArray(v) ? v.map(readOption).filter((o): o is AskOption => o !== null) : []);

/** Checks an answer that came off the wire. Anything that is not a known answer is refused. */
export function readAnswer(v: unknown): AskAnswer | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  if (!isStr(a.runId)) return null;
  const runId = a.runId;
  switch (a.kind) {
    case "options":
      return { runId, kind: "options", intro: isStr(a.intro) ? a.intro : "", options: options(a.options), notes: strs(a.notes), goodToKnow: strs(a.goodToKnow), searched: isStr(a.searched) ? a.searched : undefined, leftOut: isStr(a.leftOut) ? a.leftOut : undefined, followUps: strs(a.followUps) };
    case "no_results":
      return { runId, kind: "no_results", message: isStr(a.message) ? a.message : "", closest: options(a.closest), notes: strs(a.notes), goodToKnow: strs(a.goodToKnow), searched: isStr(a.searched) ? a.searched : undefined, followUps: strs(a.followUps), ...(strs(a.savedNeeds).length ? { savedNeeds: strs(a.savedNeeds) } : {}), ...(options(a.toCheck).length ? { toCheck: options(a.toCheck) } : {}) };
    case "clarify":
      return isStr(a.question) ? { runId, kind: "clarify", question: a.question, buttons: strs(a.buttons) } : null;
    case "off_topic":
    case "refused":
    case "rate_limited":
      return isStr(a.message) ? { runId, kind: a.kind, message: a.message } : null;
    default:
      return null;
  }
}

/**
 * Sends the Ask to Tilly and waits for the final answer. With a token the Ask is the
 * signed-in person's; without one it is a visitor's, within the signed-out cap.
 */
export async function askTilly(text: string, deps: AskDeps): Promise<TillyResult> {
  const words = text.trim().slice(0, 500);
  if (!words) return { status: "failed", message: FAILED };
  try {
    const res = await deps.fetch(`${deps.baseUrl.replace(/\/$/, "")}/ask`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/x-ndjson",
        ...(deps.token ? { authorization: `Bearer ${deps.token}` } : {}),
        ...(deps.deviceId ? { "x-device-id": deps.deviceId } : {}),
      },
      body: JSON.stringify({ text: words, mode: "text", conversationId: deps.conversationId, channel: "web" }),
      cache: "no-store",
      signal: deps.signal,
    });
    if (res.status === 401 && deps.token) return { status: "signed_out" };
    if (res.status === 429) return { status: "failed", message: "You have asked a lot today. Try again tomorrow, or explore by kind of place.", final: true };
    if (res.status === 403) {
      // A suspended account, for one: trying again will not help, so the API's own words are shown.
      const said = ((await res.json().catch(() => null)) as { error?: { message?: unknown } } | null)?.error?.message;
      return { status: "failed", message: isStr(said) && said ? said : FAILED, final: true };
    }
    if (!res.ok || !res.body) return { status: "failed", message: FAILED };
    let answer: AskAnswer | null = null;
    for await (const line of readNdjson(res.body)) {
      const l = line as { type?: unknown; answer?: unknown; message?: unknown; code?: unknown; summary?: unknown };
      if (l.type === "answer") answer = readAnswer(l.answer);
      else if (l.type === "understood") deps.onUnderstood?.(strs(l.summary));
      else if (l.type === "error") return { status: "failed", message: isStr(l.message) && l.message ? l.message : FAILED, ...(l.code === "consent_needed" ? { saidNo: true } : {}) };
    }
    return answer ? { status: "answer", answer } : { status: "failed", message: FAILED };
  } catch {
    return { status: "failed", message: FAILED };
  }
}
