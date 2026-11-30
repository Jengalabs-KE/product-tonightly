/**
 * The fixture Tilly: B04's finder rules (docs/product/17, plan/03) run on the phone over a slim copy
 * of packages/fixtures (fixture/world.json). It streams the same events the live route will:
 * level 1 (our records) at once, then level 2 (the "live web", here the fixtures' unlisted places and
 * unconfirmed events) only when fewer than 3 good results came back, inside the daily caps.
 *
 * Guardrails kept here as in B04: hard limits filter before ranking (G3); cards come from records
 * (G1); live finds are never "verified" (G8); off-topic and unsafe asks get the fixed lines (G7).
 */
import type { Kv } from "@/src/shell/kv";
import { CapsStore } from "./caps";
import type { AskAnswer, AskFeedback, AskOption, AskRequest, AskStreamEvent, OptionAction, TrustLabel, VoiceNote } from "./contract";
import { parseAsk, summarise, whenPhrase, type Query } from "./parse";
import { COPY, type TillyPort } from "./port";
import { uuid } from "./ids";
import { freshnessLabel, localMidnight, windowFor, type Window } from "./time";

export interface WorldPlace {
  id: string; name: string; category: string; sub: string; area: string; loc: [number, number];
  price: number | null; booking: string; group: number; age: number | null; status: string; listing: string;
  conf: number; verified: number | null; seen: number | null; tags: string[]; alcohol: boolean; diet: string[];
  allergens: string; hours: string[]; web: string | null; ig: string | null; wa: boolean;
}
export interface WorldEvent {
  id: string; title: string; category: string; subs: string[]; placeId: string | null; venue: string | null; area: string | null;
  loc: [number, number] | null; start: number; end: number; price: number | null; tickets: string | null; age: number | null;
  status: string; label: TrustLabel; conf: number; seen: number | null;
}
export interface WorldPoster {
  id: string; title: string; date: string; start_time: string | null; venue_text: string; price_from_minor: number | null;
  age_limit: number | null; organiser: string; flags: string[]; note: string;
}
export interface World {
  anchor: string;
  places: WorldPlace[];
  events: WorldEvent[];
  posters: WorldPoster[];
}

export interface FixtureOptions {
  world: World;
  kv: Kv;
  /** Who the caps count for: the account, or "device" when signed out. */
  who: () => string;
  now?: () => number;
  /** Pauses that make the stream visible (ms). Tests pass 0. */
  delays?: { ours: number; web: number };
  /** The company budget breaker is tripped (plan/03 section 7). */
  breaker?: boolean;
  /** The model provider is down: Tilly says so (flow F-6). */
  down?: boolean;
  /** What speech-to-text "hears" (the fixture cannot listen). */
  heard?: (n: number) => string;
  newId?: () => string;
}

const GOOD = 0.8;
const BOOKING_WORDS = /\b(book|booking|reserve|reservation|hold (a|us a) table|save us (seats|a table)|get us a table)\b/i;
const DAY = 86_400_000;
const HEARD = ["Live music tonight under 1,500", "Rooftop for 6 on Friday, halal, under 2k", "Brunch this Sunday with kids in Karen"];

/** Words for a place's subcategory. */
const SUB_WORDS: Record<string, string> = {
  "street-food": "Street food", "pop-up": "Pop-up kitchen", "nyama-choma": "Nyama choma", "cocktail-bar": "Cocktail bar",
  "craft-beer": "Craft beer bar", "wine-bar": "Wine bar", "live-music": "Live music", "concert-venue": "Concert venue",
  "kids-play": "Kids' play park", "family-restaurant": "Family restaurant", "hotel-lounge": "Hotel lounge", "day-pass": "Day pass",
  "beach-hotel": "Beach hotel", "conference-centre": "Conference centre", "meetup-space": "Meetup space", "yoga-studio": "Yoga studio",
  "cultural-centre": "Cultural centre", "expo-hall": "Expo hall", "sports-ground": "Sports ground", "festival-ground": "Festival ground",
};
export function subWord(s: string): string {
  return SUB_WORDS[s] ?? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
}
const TAG_WORDS: Record<string, string> = {
  halal: "Halal", "vegan-options": "Vegan options", "vegetarian-options": "Vegetarian options", rooftop: "Rooftop", "live-music": "Live music",
  "date-night": "Date night", "kids-welcome": "Kids welcome", chilled: "Chilled", "good-for-groups": "Good for groups", outdoor: "Outdoor",
  garden: "Garden", dancing: "Dancing", "sports-screens": "Sports on screens", "late-night": "Open late", "weekend-brunch": "Weekend brunch",
  "alcohol-free": "Alcohol-free", parking: "Parking", "secure-parking": "Secure parking", "step-free": "Step-free",
};

const kes = (n: number) => `KSh ${n.toLocaleString("en-KE")}`;
const maps = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  if (!ms) return Promise.resolve();
  return new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), rej(new DOMException("aborted", "AbortError"))), { once: true });
  });
}

function aborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
}

/** True when the place is open at some point in the window's evening (or at all, for daytime asks). */
function openIn(p: WorldPlace, w: Window, evening: boolean): boolean {
  return w.days.some((d) => {
    const spec = p.hours[d] ?? "";
    if (!spec) return false;
    if (!evening) return true;
    return spec.split("+").some((r) => {
      const [, close] = r.split("-");
      const [h] = (close ?? "00:00").split(":").map(Number);
      return h! >= 19 || h! < 6; // still open at 7pm, or past midnight
    });
  });
}

interface Fit {
  ok: boolean;
  /** Why it was left out, for the "Left out ..." line. */
  out?: "diet" | "alcohol" | "budget" | "party";
}

function placeFits(p: WorldPlace, q: Query): Fit {
  for (const d of q.diet) {
    const ok = d === "halal" ? p.diet.includes("halal") || p.tags.includes("halal")
      : d === "vegan" ? p.diet.includes("vegan") || p.tags.includes("vegan-options")
      : p.diet.includes("vegetarian") || p.diet.includes("vegan") || p.tags.includes("vegetarian-options") || p.tags.includes("vegan-options");
    if (!ok) return { ok: false, out: "diet" };
  }
  if (q.noAlcohol && p.alcohol && !p.tags.includes("alcohol-free")) return { ok: false, out: "alcohol" };
  if (q.budgetKes && p.price !== null && p.price > q.budgetKes) return { ok: false, out: "budget" };
  if (q.party && p.group < q.party) return { ok: false, out: "party" };
  return { ok: true };
}

const NIGHT_OUT = ["food", "drinks", "nightlife", "culture"];

function placeMatches(p: WorldPlace, q: Query): number {
  let s = 0;
  // "Something fun": a night out, not a coworking desk or a gym.
  if (!q.kinds.length && q.intent === "any" && !NIGHT_OUT.includes(p.category)) return -1;
  if (q.kinds.length) {
    if (q.kinds.includes(p.sub)) s += 2;
    else if (q.intent === "food" && p.category === "food") s += 1;
    else if (q.intent === "drinks" && (p.category === "drinks" || p.category === "nightlife")) s += 1;
    else if (q.intent === "getaway" && (p.category === "getaways" || p.category === "hospitality")) s += 1;
    else if (q.intent === "business" && p.category === "business") s += 1;
    else return -1;
  }
  for (const v of q.vibes) {
    if (p.tags.includes(v) || (v === "chilled" && p.tags.includes("cosy"))) s += 1;
    else if (v === "rooftop" || v === "kids-welcome" || v === "step-free") return -1; // asked for by name: must match
  }
  return s;
}

function eventMatches(e: WorldEvent, q: Query): number {
  if (!q.kinds.length && !q.vibes.length) return 1;
  const words = `${e.title} ${e.subs.join(" ")} ${e.category}`.toLowerCase();
  let s = 0;
  for (const k of q.kinds) if (words.includes(k.replace(/-/g, " ")) || e.subs.includes(k)) s += 2;
  for (const v of q.vibes) if (e.subs.includes(v) || words.includes(v.replace(/-/g, " "))) s += 1;
  if (q.intent === "event" && !s && ["events", "nightlife", "culture"].includes(e.category)) s = 1;
  if (q.intent === "business" && e.category === "business") s += 2;
  return s || -1;
}

export function fixtureTilly(o: FixtureOptions): TillyPort {
  const now = o.now ?? Date.now;
  const caps = new CapsStore(o.kv, now);
  const delays = o.delays ?? { ours: 700, web: 1600 };
  const newId = o.newId ?? (() => uuid());
  const anchor = Date.parse(o.world.anchor);
  // The fixtures are built around one anchor day; move that day to today so "tonight" has events.
  const shift = () => localMidnight(now()) - localMidnight(anchor);
  const at = (rel: number | null) => (rel === null ? null : anchor + shift() + rel * 60_000);
  const placeNames = o.world.places.filter((p) => p.listing === "live").map((p) => p.name);
  const placeById = new Map(o.world.places.map((p) => [p.id, p]));
  /** The last query per conversation, so follow-ups refine it. */
  const convo = new Map<string, { q: Query; shown: string[] }>();
  let heardCount = 0;

  function checked(p: { verified?: number | null; seen: number | null }): string {
    // The latest check of any kind: a visit by our team, or the source seen again.
    const t = Math.max(at(p.verified ?? null) ?? 0, at(p.seen) ?? 0) || now() - 3 * DAY;
    return new Date(Math.min(t, now() - 60 * 60_000)).toISOString();
  }

  function placeOption(p: WorldPlace, q: Query, live: boolean): AskOption {
    const why: string[] = [];
    // Facts from the record that answer the Ask, never the subtitle again or the price (both on the card).
    for (const d of q.diet) {
      if (d === "halal" && (p.diet.includes("halal") || p.tags.includes("halal"))) why.push("Halal");
      if (d === "vegan" && (p.diet.includes("vegan") || p.tags.includes("vegan-options"))) why.push(p.diet.includes("vegan") ? "Vegan menu" : "Vegan options");
      if (d === "vegetarian") why.push("Vegetarian options");
    }
    const sub = subWord(p.sub).toLowerCase();
    for (const t of p.tags.filter((t) => q.vibes.includes(t)).slice(0, 2)) if ((TAG_WORDS[t] ?? t).toLowerCase() !== sub) why.push(TAG_WORDS[t] ?? t);
    if (q.party && p.group >= q.party) why.push(`room for ${q.party}`);
    if (q.budgetKes && p.price !== null && p.price <= q.budgetKes) why.push(`under ${kes(q.budgetKes)}`);
    if (!why.length) for (const t of p.tags.slice(0, 2)) why.push(TAG_WORDS[t] ?? t.replace(/-/g, " "));
    const trust: TrustLabel = live ? (p.conf >= 0.5 ? "found" : "unconfirmed") : p.verified !== null ? "verified" : "found";
    const checkedAt = checked(p);
    const src = p.ig ? { url: `https://instagram.example.test/${p.ig}`, label: "Their Instagram", seenAt: checkedAt } : p.web ? { url: p.web, label: "Venue site", seenAt: checkedAt } : null;
    const actions: OptionAction[] = [];
    if (!live) actions.push({ kind: "plan_this" });
    if (!live && p.booking === "whatsapp" && p.wa) actions.push({ kind: "request_table", route: "whatsapp_request" });
    else if (!live && p.booking === "partner") actions.push({ kind: "book", route: "partner" });
    else if (!live && p.booking === "call") actions.push({ kind: "call_yourself" });
    actions.push({ kind: "directions", url: maps(p.loc[0], p.loc[1]) });
    if (!live) actions.push({ kind: "save" });
    const cautions: string[] = [];
    if (live) cautions.push("Not checked by our team yet. Check the link before you go.");
    if (p.age) cautions.push(`${p.age}+`);
    if (q.diet.length && p.allergens !== "confirmed") cautions.push("Allergy info not confirmed by the venue");
    if (p.price === null) cautions.push("Price not listed");
    return {
      refId: live ? `live:${p.id}` : p.id,
      origin: live ? "live" : "database",
      kind: "place",
      title: p.name,
      category: p.category,
      subtitle: subWord(p.sub),
      area: p.area,
      priceFromKes: p.price ?? undefined,
      why: why.join(" · ").replace(/^./, (c) => c.toUpperCase()),
      trust,
      confidence: p.conf,
      freshness: { checkedAt, label: freshnessLabel(checkedAt, now()) },
      sources: src ? [src] : [],
      cautions,
      actions,
      level: live ? 2 : 1,
    };
  }

  function eventOption(e: WorldEvent, q: Query, live: boolean): AskOption {
    const start = at(e.start)!;
    const checkedAt = checked({ seen: e.seen });
    const actions: OptionAction[] = [];
    if (!live && e.placeId) actions.push({ kind: "plan_this" });
    if (e.tickets) actions.push({ kind: "tickets", url: e.tickets });
    if (e.loc) actions.push({ kind: "directions", url: maps(e.loc[0], e.loc[1]) });
    if (!live) actions.push({ kind: "save" });
    const cautions: string[] = [];
    if (e.status === "sold_out") cautions.push("Sold out");
    if (e.age) cautions.push(`${e.age}+`);
    if (live || e.label === "unconfirmed") cautions.push("Not checked by our team yet. Check the link before you go.");
    // What makes it fit, not the venue and price again (both on the card).
    const why = [
      e.subs[0] ? subWord(e.subs[0]) : null,
      q.budgetKes && e.price !== null && e.price <= q.budgetKes ? `under ${kes(q.budgetKes)}` : null,
      q.area && e.area === q.area ? `in ${q.area}` : null,
    ].filter(Boolean).join(" · ");
    return {
      refId: live ? `live:${e.id}` : e.id,
      origin: live ? "live" : "database",
      kind: "event",
      title: e.title,
      category: e.category,
      subtitle: e.subs[0] ? subWord(e.subs[0]) : undefined,
      area: e.area ?? undefined,
      venueName: e.venue ?? undefined,
      startsAt: new Date(start).toISOString(),
      priceFromKes: e.price ?? undefined,
      why,
      // A live find is never Verified (G8).
      trust: live ? (e.label === "verified" ? "found" : e.label) : e.label,
      confidence: e.conf,
      freshness: { checkedAt, label: freshnessLabel(checkedAt, now()) },
      sources: e.tickets ? [{ url: e.tickets, label: "Ticket page", seenAt: checkedAt }] : [],
      cautions,
      actions,
      level: live ? 2 : 1,
    };
  }

  interface Found {
    options: AskOption[];
    good: number;
    leftOut: Record<string, number>;
  }

  function search(q: Query, live: boolean, w: Window, wantPlaces: boolean, wantEvents: boolean): Found {
    const leftOut: Record<string, number> = {};
    const scored: Array<{ o: AskOption; s: number; good: boolean }> = [];
    const evening = q.when?.kind === "tonight" || q.intent === "drinks";
    if (wantPlaces) {
      for (const p of o.world.places) {
        const inPool = live ? p.listing === "candidate" : p.listing === "live" && p.status === "open";
        if (!inPool || q.exclude.includes(p.id) || q.exclude.includes(`live:${p.id}`)) continue;
        // A diet we cannot confirm from a web page counts as not met (B04 router: live finds and diet).
        if (live && q.diet.length) continue;
        if (q.venueName && p.name !== q.venueName) continue;
        if (q.area && p.area !== q.area) continue;
        const m = q.venueName ? 1 : placeMatches(p, q);
        if (m < 0) continue;
        if (q.when && !openIn(p, w, evening)) continue;
        const fit = placeFits(p, q);
        if (!fit.ok) {
          leftOut[fit.out!] = (leftOut[fit.out!] ?? 0) + 1;
          continue;
        }
        const good = !live && p.conf >= GOOD;
        scored.push({ o: placeOption(p, q, live), s: m * 2 + p.conf + (p.verified !== null ? 0.5 : 0), good });
      }
    }
    if (wantEvents && !q.venueName) {
      for (const e of o.world.events) {
        const inPool = live ? e.label === "unconfirmed" : e.label !== "unconfirmed";
        if (!inPool || q.exclude.includes(e.id) || q.exclude.includes(`live:${e.id}`)) continue;
        if (live && q.diet.length) continue;
        if (e.status === "cancelled" || e.status === "postponed" || e.status === "moved" || e.status === "expected") continue;
        const start = at(e.start)!;
        if (start < w.from || start > w.to) continue;
        if (q.area && e.area !== q.area) continue;
        const m = eventMatches(e, q);
        if (m < 0) continue;
        if (q.budgetKes && e.price !== null && e.price > q.budgetKes) {
          leftOut.budget = (leftOut.budget ?? 0) + 1;
          continue;
        }
        if (q.noAlcohol && e.placeId && placeById.get(e.placeId)?.alcohol && e.category === "nightlife") {
          leftOut.alcohol = (leftOut.alcohol ?? 0) + 1;
          continue;
        }
        const good = !live && e.conf >= GOOD && e.status === "scheduled";
        scored.push({ o: eventOption(e, q, live), s: m * 2 + e.conf + (e.label === "verified" ? 0.5 : 0) - (start - now()) / (14 * DAY), good });
      }
    }
    scored.sort((a, b) => b.s - a.s || a.o.title.localeCompare(b.o.title));
    const top = scored.slice(0, live ? 3 : 6);
    return { options: top.map((x) => x.o), good: top.filter((x) => x.good).length, leftOut };
  }

  function leftOutLine(q: Query, l: Record<string, number>): string | undefined {
    const parts: string[] = [];
    if (l.diet) parts.push(`${l.diet} ${l.diet === 1 ? "place that doesn't" : "places that don't"} serve ${q.diet.map((d) => (d === "halal" ? "halal" : d)).join(" or ")}`);
    if (l.budget) parts.push(`${l.budget} over ${kes(q.budgetKes!)}`);
    if (l.alcohol) parts.push(`${l.alcohol} where drinks are the point`);
    if (l.party) parts.push(`${l.party} too small for ${q.party}`);
    return parts.length ? `Left out ${parts.join(", ")}.` : undefined;
  }

  function noun(q: Query, n: number, opts: AskOption[]): string {
    const one = n === 1;
    if (opts.every((x) => x.kind === "event")) return one ? "event" : "events";
    if (q.vibes.includes("rooftop")) return one ? "rooftop" : "rooftops";
    if (q.intent === "food") return one ? "place to eat" : "places to eat";
    if (q.intent === "drinks") return one ? "place for drinks" : "places for drinks";
    return one ? "option" : "options";
  }

  function followUpsFor(q: Query): string[] {
    const out: string[] = [];
    if (q.budgetKes || q.intent === "food" || q.intent === "drinks") out.push("Cheaper");
    if (q.when?.kind !== "tomorrow") out.push("Tomorrow instead");
    if (!q.area) out.push("In Westlands");
    else if (q.area !== "Kilimani") out.push("In Kilimani");
    out.push("Something else");
    return out.slice(0, 4);
  }

  async function transcribe(_note: VoiceNote, signal?: AbortSignal) {
    await pause(Math.min(delays.ours, 600), signal);
    const text = (o.heard ?? ((n: number) => HEARD[n % HEARD.length]!))(heardCount++);
    return { text };
  }

  return {
    mode: "fixture",

    async quota() {
      return caps.quota(o.who());
    },

    async feedback(_f: AskFeedback) {
      // The fixture keeps nothing; B28 writes it to the verification queue (missing) or a report (wrong).
    },

    async ask(req: AskRequest, emit: (e: AskStreamEvent) => void, signal?: AbortSignal) {
      const who = o.who();
      const runId = newId();
      const started = now();
      let text = req.text?.trim() ?? "";
      const quotaNow = () => caps.quota(who);

      if (!(await caps.take(who, "asks"))) {
        emit({ type: "run", runId, quota: await quotaNow() });
        const answer: AskAnswer = { kind: "rate_limited", runId, levelReached: 0, cached: false, message: COPY.rateLimited };
        emit({ type: "answer", answer, quota: await quotaNow() });
        return;
      }
      emit({ type: "run", runId, quota: await quotaNow() });

      if (o.down) {
        emit({ type: "error", message: COPY.down });
        return;
      }

      if (req.voice && !text) {
        text = (await transcribe(req.voice, signal)).text;
        emit({ type: "heard", text });
      }
      aborted(signal);

      const prev = req.followUpOf ? convo.get(req.conversationId) : undefined;
      const q = parseAsk(text, placeNames, prev?.q);
      const done = async (answer: AskAnswer) => emit({ type: "answer", answer, quota: await quotaNow() });
      const base = { runId, cached: false } as const;

      if (q.topic === "unsafe") return done({ ...base, kind: "refused", levelReached: 0, message: COPY.unsafe });
      if (q.topic === "off_topic") return done({ ...base, kind: "off_topic", levelReached: 0, message: COPY.offTopic });
      if (q.topic === "vague") return done({ ...base, kind: "clarify", levelReached: 0, question: COPY.vague, buttons: ["Dinner", "Drinks", "Live music", "Something on tonight"] });

      if (prev && /\b(something else|other options|anything else|more options|show me more|different)\b/i.test(text)) q.exclude = [...new Set([...q.exclude, ...prev.shown])];
      emit({ type: "understood", summary: summarise(q) });

      // Level 1: our own records.
      emit({ type: "searching", step: "ours" });
      await pause(delays.ours, signal);
      const w = windowFor(q.when, now());
      const wantEvents = q.intent === "event" || q.intent === "business" || q.intent === "any" || q.vibes.includes("live-music");
      const wantPlaces = q.intent !== "event";
      const l1 = search(q, false, w, wantPlaces, wantEvents);
      if (l1.options.length) emit({ type: "options", level: 1, options: l1.options });

      const notes: string[] = [];
      let level: 1 | 2 = 1;
      let l2: Found = { options: [], good: 0, leftOut: {} };
      const need = q.venueName ? 1 : 3;
      if (l1.good < need) {
        if (o.breaker) notes.push(COPY.budgetBreaker);
        else if (!(await caps.take(who, "live"))) notes.push(COPY.liveLimitReached);
        else {
          level = 2;
          emit({ type: "searching", step: "web", detail: "Reading 2 venue pages and 1 Instagram page" });
          await pause(delays.web, signal);
          l2 = search(q, true, w, wantPlaces, wantEvents);
          if (l2.options.length) emit({ type: "options", level: 2, options: l2.options });
        }
      }
      aborted(signal);

      // Tilly never books on its own (G2): a booking goes through the Plan's booking sheet and a tap.
      if (BOOKING_WORDS.test(text)) notes.push(COPY.bookingNeedsTap);
      const options = [...l1.options, ...l2.options].slice(0, 8);
      convo.set(req.conversationId, { q, shown: [...(prev?.shown ?? []), ...options.map((x) => x.refId)] });
      const secs = Math.max(1, Math.round((now() - started) / 1000));
      const searched = level === 2 ? `Searched our places and events, ${l2.options.length ? "2 venue sites and 1 Instagram page" : "and the web"} · ${secs}s` : `Searched our places and events · ${secs}s`;
      const leftOut = leftOutLine(q, { ...l1.leftOut });
      const when = q.when ? ` ${whenPhrase(q.when)}` : "";

      if (!options.length) {
        // Closest: drop the area and the day, keep every hard limit (G3).
        const loose: Query = { ...q, area: undefined, when: undefined, kinds: q.kinds, vibes: q.vibes.filter((v) => v !== "chilled") };
        const closest = search(loose, false, windowFor(undefined, now()), wantPlaces, wantEvents).options.slice(0, 2);
        const what = summarise({ ...q, party: undefined, budgetKes: undefined, diet: [], noAlcohol: false, when: undefined, area: undefined }).join(", ").toLowerCase() || "anything that fits";
        return done({
          ...base, kind: "no_results", levelReached: level,
          message: `I couldn't find ${what}${when}${q.area ? ` in ${q.area}` : ""}.${closest.length ? " Closest:" : " Try dropping one thing, like the area or the day."}`,
          closest, notes, offerAlert: true, feedback: COPY.feedback, followUps: ["Anywhere in Nairobi", "This weekend", "Something else"],
        });
      }

      const pick = options[0]!;
      // Facts only, from the pick's record (G1): where, and the price or the time.
      const pickFacts = pick.kind === "event"
        ? `${pick.venueName ? ` at ${pick.venueName}` : ""}${pick.priceFromKes === 0 ? ", free entry" : pick.priceFromKes ? `, from ${kes(pick.priceFromKes)}` : ""}`
        : `${pick.area && pick.area !== q.area ? ` in ${pick.area}` : ""}${pick.priceFromKes !== undefined ? `, about ${kes(pick.priceFromKes)} a head` : ""}`;
      // Only live finds: say so plainly, and name no "pick" (docs/product/17, failure answers).
      const intro = options.every((x) => x.origin === "live")
        ? COPY.onlyUnconfirmed
        : q.venueName
        ? `Here's ${pick.title}${pickFacts}.`
        : `I found ${options.length} ${noun(q, options.length, options)}${q.party ? ` for ${q.party}` : ""}${when}${q.area ? ` in ${q.area}` : ""}. My pick: ${pick.title}${pickFacts}.`;
      return done({
        ...base, kind: "options", levelReached: level, intro: intro.replace(/\.\./g, "."), options, notes,
        feedback: COPY.feedback, searched, leftOut, followUps: followUpsFor(q),
      });
    },
  };
}
