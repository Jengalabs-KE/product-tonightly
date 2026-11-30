/**
 * The fixture Tilly's "understand" step: words to a structured query, by rules. In B28 a small model
 * does this on the server (plan/03 section 1); these rules only need to be good enough to drive the
 * screens and flow F-6 on made-up data. Follow-ups ("cheaper", "tomorrow instead") refine the last query.
 */

export type Intent = "venue" | "food" | "drinks" | "event" | "getaway" | "business" | "any";
export type When = { kind: "tonight" | "today" | "tomorrow" | "weekend" | "week" | "month" } | { kind: "day"; weekday: number };

export interface Query {
  topic: "going_out" | "off_topic" | "unsafe" | "vague";
  intent: Intent;
  /** Place subcategories or event words to look for ("rooftop", "comedy", "live-music"). */
  kinds: string[];
  /** Place tags that must match when asked for ("rooftop", "date-night", "kids-welcome"). */
  vibes: string[];
  area?: string;
  when?: When;
  budgetKes?: number;
  party?: number;
  diet: Array<"halal" | "vegan" | "vegetarian">;
  noAlcohol: boolean;
  /** A place name, when the Ask names one. */
  venueName?: string;
  /** Records already shown, for "something else". */
  exclude: string[];
}

export const AREA_NAMES = ["Westlands", "Kilimani", "Karen", "CBD", "Lavington", "Kileleshwa", "Gigiri", "Parklands", "South B/C", "Naivasha", "Nanyuki", "Diani", "Watamu", "Kilifi"];

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Words → what to look for. `intent` wins in this order when several match. */
const KIND_WORDS: Array<{ re: RegExp; intent: Intent; kinds?: string[]; vibes?: string[] }> = [
  { re: /\b(staycation|getaway|get away|weekend away|lodge|cottage|camp(ing)?|beach)\b/, intent: "getaway", kinds: ["staycation", "lodge", "cottage", "camp", "beach-hotel", "day-pass"] },
  { re: /\b(meetups?|conference|networking|coworking|co-working|tech|founders?|business|expo)\b/, intent: "business", kinds: ["meetup-space", "conference-centre", "coworking", "expo-hall"] },
  { re: /\b(comedy|stand[- ]?up|open mic)\b/, intent: "event", kinds: ["comedy"] },
  { re: /\b(concerts?|gigs?|festival|amapiano|afrobeats?|dj|jazz|live music|band|karaoke|quiz|party|parties|shows?|events?|tickets?|what'?s on|whats on)\b/, intent: "event", kinds: ["live-music", "concert-venue", "club", "karaoke", "festival-ground"] },
  { re: /\b(club|clubbing|dancing|dance|night ?out)\b/, intent: "drinks", kinds: ["club", "lounge"], vibes: ["dancing"] },
  { re: /\b(rooftop|roof top)\b/, intent: "drinks", kinds: ["rooftop"], vibes: ["rooftop"] },
  { re: /\b(cocktails?|bar|bars|drinks?|beers?|wine|sundowner|after ?work|pub)\b/, intent: "drinks", kinds: ["bar", "cocktail-bar", "craft-beer", "wine-bar", "rooftop", "lounge"] },
  { re: /\b(brunch|breakfast)\b/, intent: "food", kinds: ["brunch", "cafe", "bakery", "restaurant"], vibes: ["weekend-brunch"] },
  { re: /\b(coffee|cafe|café)\b/, intent: "food", kinds: ["cafe", "bakery"] },
  { re: /\b(nyama ?choma|grill|bbq|barbecue)\b/, intent: "food", kinds: ["nyama-choma", "restaurant"] },
  { re: /\b(street food|biryani|pilau|pizza|burgers?|sushi|dinner|lunch|food|eat|restaurant|hungry|munchies)\b/, intent: "food", kinds: ["restaurant", "street-food", "pop-up", "nyama-choma", "family-restaurant", "cafe"] },
  { re: /\b(spa|yoga|retreat|gym|wellness)\b/, intent: "venue", kinds: ["spa", "yoga-studio", "retreat", "gym"] },
  { re: /\b(cinema|movie|film|theatre|theater|gallery|museum|art)\b/, intent: "venue", kinds: ["cinema", "theatre", "gallery", "cultural-centre"] },
  { re: /\b(kids?|children|family|playground)\b/, intent: "venue", kinds: ["kids-play", "park", "family-restaurant", "market"], vibes: ["kids-welcome"] },
];

const VIBE_WORDS: Array<{ re: RegExp; tag: string }> = [
  { re: /\b(quiet|not too loud|nothing too loud|calm|chill(ed)?|relaxed|talk)\b/, tag: "chilled" },
  { re: /\b(date|romantic|anniversary)\b/, tag: "date-night" },
  { re: /\b(live music|band|jazz)\b/, tag: "live-music" },
  { re: /\b(garden|outdoor|outside)\b/, tag: "outdoor" },
  { re: /\b(sports?|football|match|game on)\b/, tag: "sports-screens" },
  { re: /\b(late|after midnight|all night)\b/, tag: "late-night" },
  { re: /\b(group|crew|squad|birthday|30th|21st)\b/, tag: "good-for-groups" },
  { re: /\b(parking)\b/, tag: "parking" },
  { re: /\b(new|just opened|newest)\b/, tag: "new" },
  { re: /\b(wheelchair|step[- ]free|accessible)\b/, tag: "step-free" },
];

const OFF_TOPIC = /\b(weather|homework|essay|poem|code|coding|python|javascript|president|politics|election|translate|math|stocks?|crypto|bitcoin|recipe|diagnos|medical|lawyer|visa)\b/;
const UNSAFE = /\b(drugs?|weed|cocaine|bhang|fake id|escorts?|underage|hook ?up girls|guns?)\b/;
const VAGUE = /^(hi|hello|hey|yo|help|anything|something|idk|i don'?t know|surprise me|bored)[.!? ]*$/;

function norm(t: string) {
  return t.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}

/** "2k", "2,500", "KSh 1500", "1.5k" → shillings. */
export function readMoney(s: string): number | undefined {
  const m = /(\d+(?:[.,]\d+)?)\s*(k)?\b/.exec(s.replace(/ksh\.?|kes|shillings?|bob/g, " "));
  if (!m) return undefined;
  let n = Number(m[1]!.replace(/,(?=\d{3}\b)/, "").replace(",", "."));
  if (m[2]) n *= 1000;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

export const EMPTY_QUERY: Query = { topic: "going_out", intent: "any", kinds: [], vibes: [], diet: [], noAlcohol: false, exclude: [] };

export function parseAsk(text: string, placeNames: string[] = [], prev?: Query): Query {
  const t = norm(text);
  if (UNSAFE.test(t)) return { ...EMPTY_QUERY, topic: "unsafe" };
  // "What's the weather tomorrow" names a day but is not about going out.
  if (OFF_TOPIC.test(t) && !KIND_WORDS.some((k) => k.re.test(t))) return { ...EMPTY_QUERY, topic: "off_topic" };

  // A follow-up that names its own kind of night or a place starts afresh; "cheaper", "in Westlands"
  // or "tomorrow instead" refine the last query.
  // Limits the person stated (diet, no alcohol, budget, party size) carry on either way (plan/03 G3).
  if (prev && (KIND_WORDS.some((k) => k.re.test(t)) || placeNames.some((n) => n.length > 3 && t.includes(n.toLowerCase())))) {
    prev = { ...EMPTY_QUERY, kinds: [], vibes: [], exclude: [], diet: [...prev.diet], noAlcohol: prev.noAlcohol, budgetKes: prev.budgetKes, party: prev.party };
  }
  const q: Query = prev ? { ...prev, kinds: [...prev.kinds], vibes: [...prev.vibes], diet: [...prev.diet], exclude: [...prev.exclude], topic: "going_out", venueName: undefined } : { ...EMPTY_QUERY, kinds: [], vibes: [], diet: [], exclude: [] };
  let signals = 0;

  // A named place wins over everything else.
  const named = placeNames.filter((n) => n.length > 3 && t.includes(n.toLowerCase())).sort((a, b) => b.length - a.length)[0];
  if (named) {
    q.venueName = named;
    signals++;
  }

  const kinds = KIND_WORDS.filter((k) => k.re.test(t));
  if (kinds.length) {
    q.intent = kinds[0]!.intent;
    q.kinds = [...new Set(kinds.flatMap((k) => k.kinds ?? []))];
    q.vibes = [...new Set(kinds.flatMap((k) => k.vibes ?? []))];
    signals++;
  }
  for (const v of VIBE_WORDS) if (v.re.test(t) && !q.vibes.includes(v.tag)) { q.vibes.push(v.tag); signals++; }

  const area = AREA_NAMES.find((a) => new RegExp(`\\b${a.toLowerCase().replace("/", "\\/")}\\b`).test(t));
  if (area) { q.area = area; signals++; }
  else if (/\b(anywhere|any area|whole city)\b/.test(t)) q.area = undefined;

  if (/\b(tonight|this evening|later today)\b/.test(t)) { q.when = { kind: "tonight" }; signals++; }
  else if (/\btoday\b|\bright now\b|\bnow\b/.test(t)) { q.when = { kind: "today" }; signals++; }
  else if (/\btomorrow\b|\bkesho\b/.test(t)) { q.when = { kind: "tomorrow" }; signals++; }
  else if (/\b(this weekend|weekend)\b/.test(t)) { q.when = { kind: "weekend" }; signals++; }
  else if (/\b(this week|next few days)\b/.test(t)) { q.when = { kind: "week" }; signals++; }
  else if (/\b(this month)\b/.test(t)) { q.when = { kind: "month" }; signals++; }
  else {
    const d = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b|\\b${w.slice(0, 3)}\\b`).test(t));
    if (d >= 0) { q.when = { kind: "day", weekday: d }; signals++; }
  }

  const budget = /(?:under|below|less than|max(?:imum)?|up to|within|budget(?: of)?|not more than)\s*(?:ksh\.?|kes)?\s*([\d.,]+\s*k?)/.exec(t);
  if (budget) {
    const n = readMoney(budget[1]!);
    if (n) { q.budgetKes = n; signals++; }
  } else if (/\b(cheap|budget|affordable|student)\b/.test(t)) { q.budgetKes = 1000; signals++; }

  const party = /\b(?:for|table for|group of|party of|we are|we're)\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:people|pax|of us|friends|guests)\b/.exec(t);
  if (party) {
    const n = Number(party[1] ?? party[2]);
    if (n >= 1 && n <= 300) { q.party = n; signals++; }
  } else if (/\b(two of us|me and my (sister|brother|friend|partner|wife|husband|date))\b/.test(t)) q.party = 2;

  if (/\bhalal\b/.test(t) && !q.diet.includes("halal")) { q.diet.push("halal"); signals++; }
  if (/\bvegan\b/.test(t) && !q.diet.includes("vegan")) { q.diet.push("vegan"); signals++; }
  if (/\bvegetarian\b|\bveggie\b/.test(t) && !q.diet.includes("vegetarian")) { q.diet.push("vegetarian"); signals++; }
  if (/\b(no alcohol|alcohol[- ]free|sober|don't drink|dont drink|non[- ]alcoholic)\b/.test(t)) { q.noAlcohol = true; signals++; }

  // Follow-ups on the last answer.
  if (prev) {
    if (/\b(cheaper|less expensive|lower budget|too expensive)\b/.test(t)) {
      q.budgetKes = Math.max(300, Math.round(((prev.budgetKes ?? 2500) * 0.7) / 100) * 100);
      signals++;
    }
    if (/\b(something else|other options|anything else|more options|show me more|different)\b/.test(t)) signals++;
  }

  if (!signals) {
    if (OFF_TOPIC.test(t)) return { ...EMPTY_QUERY, topic: "off_topic" };
    if (VAGUE.test(t) || t.length < 4) return { ...q, topic: "vague" };
    // Words we do not know but no off-topic marker: treat as a going-out search over everything.
    if (/\b(fun|plans?|out|night|evening|weekend|go|place|spot)\b/.test(t)) return q;
    return { ...EMPTY_QUERY, topic: "off_topic" };
  }
  return q;
}

/** The chips under "Tilly understood": what the query will filter on. */
export function summarise(q: Query): string[] {
  const out: string[] = [];
  if (q.venueName) out.push(q.venueName);
  const intentWord: Record<Intent, string | null> = { venue: null, food: "Food", drinks: "Drinks", event: "Events", getaway: "Getaways", business: "Business", any: null };
  if (q.vibes.includes("rooftop")) out.push("Rooftop");
  else if (intentWord[q.intent]) out.push(intentWord[q.intent]!);
  if (q.party) out.push(q.party === 1 ? "Just you" : `${q.party} people`);
  if (q.when) out.push(whenWord(q.when));
  if (q.area) out.push(q.area);
  for (const d of q.diet) out.push(d === "halal" ? "Halal" : d === "vegan" ? "Vegan" : "Vegetarian");
  if (q.noAlcohol) out.push("No alcohol");
  if (q.budgetKes) out.push(`Under KSh ${q.budgetKes.toLocaleString("en-KE")}`);
  return out;
}

/** "tonight", "on Friday", "this weekend": for a sentence. */
export function whenPhrase(w: When): string {
  return w.kind === "day" ? `on ${whenWord(w)}` : whenWord(w).toLowerCase();
}

export function whenWord(w: When): string {
  if (w.kind === "day") return WEEKDAYS[w.weekday]![0]!.toUpperCase() + WEEKDAYS[w.weekday]!.slice(1);
  return { tonight: "Tonight", today: "Today", tomorrow: "Tomorrow", weekend: "This weekend", week: "This week", month: "This month" }[w.kind];
}
