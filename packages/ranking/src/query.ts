import type { ParsedQuery, Uuid } from "./types.js";

/**
 * The search bar's light parser (B1–B4). It picks out what plain words already say: an area
 * ("Westlands", "Kili"), a price cap ("under 2k"), "open now", "tonight", tags ("rooftop", "live
 * music"), diets and categories, and corrects near-misses of known words ("resturant"). Everything
 * it does not recognise stays as text for full-text, trigram and vector search. Tilly's finder
 * (B28) does the deeper reading with a model; this needs none.
 */

export interface Vocabulary {
  areas: { id: Uuid; slug: string; name: string; aliases: string[] }[];
  tags: { slug: string; label: string; group: string }[];
  categories: { slug: string; name: string }[];
  subcategories: string[];
}

/** Lower case, no accents, words of letters and digits only (same as ranking.norm in SQL). */
export function norm(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const DIET_WORDS: Record<string, string> = {
  vegetarian: "vegetarian",
  veggie: "vegetarian",
  veg: "vegetarian",
  vegan: "vegan",
  "plant based": "vegan",
  halal: "halal",
  kosher: "kosher",
  jain: "jain",
  pescatarian: "pescatarian",
  "no pork": "no_pork",
  "pork free": "no_pork",
  "alcohol free": "no_alcohol",
  "no alcohol": "no_alcohol",
};

/** Category words people type. Only an exact category word becomes a filter. */
const CATEGORY_WORDS: Record<string, string> = {
  food: "food",
  drinks: "drinks",
  nightlife: "nightlife",
  business: "business",
  family: "family",
  culture: "culture",
  wellness: "wellness",
  getaways: "getaways",
  getaway: "getaways",
  stays: "hospitality",
  staycation: "hospitality",
  staycations: "hospitality",
};

/** Words that lean to a category without naming it. */
const LEAN_WORDS: Record<string, string> = {
  dinner: "food", lunch: "food", breakfast: "food", eat: "food", eats: "food", meal: "food", meals: "food",
  hungry: "food", munchies: "food", drink: "drinks", sundowner: "drinks", sundowners: "drinks",
  clubbing: "nightlife", dancing: "nightlife",
};

const EVENT_WORDS = new Set(["event", "events", "concert", "concerts", "gig", "gigs", "show", "shows", "festival", "party", "parties", "quiz", "comedy", "match"]);

/** Filler that only adds noise to text search. Removed after tags are matched. */
const FILLER = new Set([
  "a", "an", "the", "in", "at", "near", "around", "with", "for", "and", "or", "of", "to", "me", "my", "us", "our",
  "find", "show", "want", "looking", "somewhere", "some", "any", "place", "places", "spot", "spots", "best",
  "good", "nice", "great", "please", "where", "can", "i", "we", "go", "get", "is", "are", "something",
]);

/** Common words that are not in the vocabulary tables but are worth correcting towards. */
const EXTRA_WORDS = [
  "restaurant", "cafe", "coffee", "bar", "club", "rooftop", "brunch", "breakfast", "lunch", "dinner", "sushi", "pizza",
  "burger", "indian", "ethiopian", "chinese", "italian", "japanese", "nyama", "choma", "seafood", "steak", "cocktail",
  "cocktails", "wine", "beer", "karaoke", "comedy", "music", "live", "jazz", "amapiano", "quiz", "gallery", "theatre",
  "cinema", "spa", "gym", "yoga", "hotel", "lounge", "garden", "terrace", "romantic", "quiet", "kids", "family",
];

/** Damerau-Levenshtein distance, capped (returns cap + 1 when over). */
export function editDistance(a: string, b: string, cap = 2): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > cap) return cap + 1;
  }
  return d[a.length]![b.length]!;
}

function allowedEdits(word: string): number {
  return word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;
}

/**
 * Price caps: "under 2k", "below KES 1,500", "less than 3000", "< 2500", "2k max". Returns minor units.
 * A number counts only with a currency word or "k", or when it is 100 or more and not followed by a
 * unit ("up to 100 guests", "50% off" and "under 60 minutes" are not prices).
 */
export function parsePrice(text: string): { maxPriceMinor: number; matched: string } | null {
  const t = text.toLowerCase().replace(/,(?=\d{3}\b)/g, "");
  const unit = /^\s*(%|percent|people|persons|pax|guests|ppl|min|mins|minutes|hrs?|hours|km|kms|m\b|metres|meters|years|yrs|seats|tables|pm|am)/;
  const pats = [
    /(?:under|below|less than|max(?:imum)?|up to|<)\s*(kes|ksh|ksh\.|sh|bob)?\s*(\d+(?:\.\d+)?)\s*(k(?![a-z])|000)?/g,
    /\b(kes|ksh|bob)?\s*(\d+(?:\.\d+)?)\s*(k(?![a-z]))?\s*(?:kes|ksh|bob)?\s*(?:max|or less)\b/g,
  ];
  for (const re of pats) {
    for (const m of t.matchAll(re)) {
      const currency = Boolean(m[1]) || /kes|ksh|bob/.test(m[0].slice(m[0].indexOf(m[2]!)));
      let n = Number(m[2]);
      if (!Number.isFinite(n) || n <= 0) continue;
      const k = m[3] === "k" || m[3] === "000";
      if (k) n *= 1000;
      const after = t.slice((m.index ?? 0) + m[0].length);
      if (!currency && !k && (n < 100 || unit.test(after))) continue;
      if (n < 50 || n > 1_000_000) continue;
      return { maxPriceMinor: Math.round(n * 100), matched: m[0] };
    }
  }
  return null;
}

interface Phrase {
  words: string[];
  kind: "area" | "tag" | "diet" | "category";
  value: string;
}

function buildPhrases(v: Vocabulary): Phrase[] {
  const out: Phrase[] = [];
  for (const a of v.areas) {
    for (const s of new Set([a.name, a.slug.replace(/-/g, " "), ...a.aliases])) {
      const w = norm(s).split(" ").filter(Boolean);
      if (w.length) out.push({ words: w, kind: "area", value: a.id });
    }
  }
  for (const t of v.tags) {
    for (const s of new Set([t.label, t.slug.replace(/-/g, " ")])) {
      const w = norm(s).split(" ").filter(Boolean);
      // A tag of one short common word ("new", "free") only matches exactly.
      if (w.length) out.push({ words: w, kind: "tag", value: t.slug });
    }
  }
  for (const [word, diet] of Object.entries(DIET_WORDS)) out.push({ words: word.split(" "), kind: "diet", value: diet });
  for (const [word, cat] of Object.entries(CATEGORY_WORDS)) out.push({ words: [word], kind: "category", value: cat });
  // Longest phrases first, so "south b" wins over "south".
  return out.sort((a, b) => b.words.length - a.words.length);
}

function wordsMatch(have: string[], want: string[], fuzzy: boolean): boolean {
  if (have.length !== want.length) return false;
  return have.every((h, i) => {
    const w = want[i]!;
    if (h === w) return true;
    if (h.length >= 4 && w.length >= 4 && (h + "s" === w || w + "s" === h)) return true;
    return fuzzy && Math.min(allowedEdits(w), allowedEdits(h)) > 0 && editDistance(h, w, allowedEdits(w)) <= allowedEdits(w);
  });
}

export function parseQuery(input: string, vocab: Vocabulary): ParsedQuery {
  const out: ParsedQuery = { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] };
  let raw = input.slice(0, 200);
  const price = parsePrice(raw);
  if (price) {
    out.maxPriceMinor = price.maxPriceMinor;
    raw = raw.toLowerCase().replace(/,(?=\d{3}\b)/g, "").replace(price.matched, " ");
  }
  let words = norm(raw).split(" ").filter(Boolean);
  // Time words.
  const joined = ` ${words.join(" ")} `;
  if (/ (open now|right now|now) /.test(joined)) out.openNow = true;
  if (/ (tonight|this evening|leo usiku) /.test(joined)) out.tonight = true;
  words = norm(joined.replace(/ (open now|right now|this evening|leo usiku) /g, " ").replace(/ (now|tonight|open) /g, " "))
    .split(" ")
    .filter(Boolean);
  if (words.some((w) => EVENT_WORDS.has(w))) out.kinds = ["event", "place"];
  for (const w of words) {
    const lean = LEAN_WORDS[w];
    if (lean && !out.boostCategories.includes(lean)) out.boostCategories.push(lean);
  }

  const phrases = buildPhrases(vocab);
  const subNorm = [...new Set(vocab.subcategories.map((s) => norm(s)))].filter(Boolean);
  const keep: string[] = [];
  const used = new Array<boolean>(words.length).fill(false);
  for (const fuzzy of [false, true]) {
    for (let i = 0; i < words.length; i++) {
      if (used[i]) continue;
      for (const ph of phrases) {
        const slice = words.slice(i, i + ph.words.length);
        if (slice.some((_, k) => used[i + k])) continue;
        // Near-misses only for longer words: "town" must not catch "down", nor "ngara" catch "ngala".
        const fz = fuzzy && ph.words.every((w) => w.length >= 6) && ph.kind !== "category";
        if (!wordsMatch(slice, ph.words, fz)) continue;
        if (ph.kind === "area") {
          if (!out.areaIds.includes(ph.value)) {
            out.areaIds.push(ph.value);
            out.areas.push(vocab.areas.find((a) => a.id === ph.value)?.name ?? ph.value);
          }
          slice.forEach((_, k) => (used[i + k] = true));
        } else if (ph.kind === "category") {
          // A category word alone ("nightlife") is a filter; inside a longer query ("business lunch",
          // "comedy events tonight") it only leans the results.
          // (Its word stays in the text, where it matches the category's own name.)
          const alone = words.filter((w) => !FILLER.has(w)).length === 1;
          if (alone && !out.categories.includes(ph.value)) out.categories.push(ph.value);
          if (alone) slice.forEach((_, k) => (used[i + k] = true));
        } else if (ph.kind === "diet") {
          if (!out.diets.includes(ph.value)) out.diets.push(ph.value);
          // Diet words stay in the text too: they are in tag labels and descriptions.
        } else if (!out.tags.includes(ph.value)) {
          out.tags.push(ph.value);
        }
        if (fz && slice.join(" ") !== ph.words.join(" ")) out.corrections.push({ from: slice.join(" "), to: ph.words.join(" ") });
        break;
      }
    }
  }
  // Diet words point at the diet tags that exist ("vegetarian" → "vegetarian-options").
  for (const d of out.diets) {
    const key = d.replace(/_/g, "-");
    for (const t of vocab.tags) {
      if (t.group === "diet" && (t.slug === key || t.slug.startsWith(`${key}-`)) && !out.tags.includes(t.slug)) out.tags.push(t.slug);
    }
  }
  // Subcategories named in the text ("nyama choma", "sushi").
  const text = words.filter((_, i) => !used[i]).join(" ");
  for (const s of subNorm) {
    if (s.length >= 3 && ` ${text} `.includes(` ${s} `) && !out.subcategories.includes(s)) out.subcategories.push(s);
  }
  // Near-misses of known words are added next to the original (the original may be a name).
  const known = new Set<string>([...EXTRA_WORDS, ...subNorm.flatMap((s) => s.split(" ")), ...phrases.flatMap((p) => p.words)]);
  for (let i = 0; i < words.length; i++) {
    if (used[i]) continue;
    const w = words[i]!;
    if (FILLER.has(w)) continue;
    keep.push(w);
    if (known.has(w) || w.length < 5 || /\d/.test(w)) continue;
    let best: string | undefined;
    let bestD = Infinity;
    for (const k of known) {
      if (Math.abs(k.length - w.length) > 2 || k.length < 4) continue;
      const dist = editDistance(w, k, allowedEdits(w));
      if (dist <= allowedEdits(w) && dist < bestD) {
        best = k;
        bestD = dist;
      }
    }
    if (best) {
      keep.push(best);
      out.corrections.push({ from: w, to: best });
    }
  }
  out.text = keep.join(" ");
  return out;
}
