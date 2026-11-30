// Turns an Ask ("rooftop for 6 tonight in Westlands") into searches of our own data.
// This is level 1 only (docs/product/17): Tilly's finder (B28) adds the live web later.
// Pure, so it runs and is tested anywhere; area matching is passed in.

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
export const ASK_EXAMPLES = ["Rooftop for 6 tonight", "Live music tonight", "Sunday brunch in Karen", "Dinner in Kilimani under 3k", "Coffee in Westlands"];
