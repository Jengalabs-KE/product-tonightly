/**
 * Reading an Ask with rules, no model.
 *
 * Two jobs:
 * 1. **Data-only answers.** When the tier S breaker has tripped, or the model host is down, the
 *    finder still answers from our data: these rules turn the words into a StructuredQuery
 *    (plan/03 section 7: "Finder answers from data and cache").
 * 2. **Hard-limit backstop.** Limits typed into an Ask ("vegan", "nut allergy", "under 1,500",
 *    "no alcohol") are hard (G3). They must not depend on the model's parse alone, so the words are
 *    read here too and merged in: the stricter one wins.
 *
 * The vocabulary is small and Nairobi-first; the API passes B25's city vocabulary (areas and tags
 * from the database) when it has one.
 */
import { NAIROBI_AREAS } from '../fixtures/areas.js';
import type { Category, Diet } from '../types.js';
import { WEEKDAYS } from '../util/clock.js';
import type { Intent, StructuredQuery, When } from './query.js';

export interface TagWord {
  tag: string;
  words: string[];
  category: Category;
  intent?: Intent;
}

export interface RuleVocabulary {
  areas: string[];
  tags: TagWord[];
}

/** Built-in tags with English, Swahili and Sheng words. Slugs follow the Plansy tag list. */
export const DEFAULT_TAGS: TagWord[] = [
  { tag: 'nyama_choma', words: ['nyama choma', 'nyama', 'choma', 'roast meat', 'mishkaki', 'kuchoma'], category: 'food', intent: 'food' },
  { tag: 'biryani', words: ['biryani', 'biriani', 'pilau'], category: 'food', intent: 'food' },
  { tag: 'pizza', words: ['pizza'], category: 'food', intent: 'food' },
  { tag: 'sushi', words: ['sushi'], category: 'food', intent: 'food' },
  { tag: 'seafood', words: ['seafood', 'fish', 'samaki'], category: 'food', intent: 'food' },
  { tag: 'ethiopian', words: ['ethiopian'], category: 'food', intent: 'food' },
  { tag: 'indian', words: ['indian', 'curry'], category: 'food', intent: 'food' },
  { tag: 'italian', words: ['italian', 'pasta'], category: 'food', intent: 'food' },
  { tag: 'brunch', words: ['brunch'], category: 'food', intent: 'food' },
  { tag: 'breakfast', words: ['breakfast', 'chai na mandazi'], category: 'food', intent: 'food' },
  { tag: 'coffee', words: ['coffee', 'cafe', 'café', 'kahawa'], category: 'food', intent: 'venue' },
  { tag: 'cheap_eats', words: ['cheap eats', 'cheap food', 'kibanda', 'budget food'], category: 'food', intent: 'food' },
  { tag: 'fine_dining', words: ['fine dining', 'fancy dinner'], category: 'food', intent: 'food' },
  { tag: 'rooftop', words: ['rooftop', 'roof top'], category: 'drinks', intent: 'venue' },
  { tag: 'cocktails', words: ['cocktail', 'cocktails', 'mocktail', 'mocktails'], category: 'drinks', intent: 'venue' },
  { tag: 'happy_hour', words: ['happy hour'], category: 'drinks', intent: 'deal' },
  { tag: 'karaoke', words: ['karaoke'], category: 'nightlife', intent: 'venue' },
  { tag: 'afrobeats', words: ['afrobeats', 'afrobeat'], category: 'nightlife', intent: 'event' },
  { tag: 'amapiano', words: ['amapiano', 'piano'], category: 'nightlife', intent: 'event' },
  { tag: 'jazz', words: ['jazz'], category: 'events', intent: 'event' },
  { tag: 'live_music', words: ['live music', 'live band', 'gig', 'gigs', 'bendi', 'mziki live', 'mziki wa live'], category: 'events', intent: 'event' },
  { tag: 'comedy', words: ['comedy', 'stand up', 'standup', 'vichekesho', 'komedi'], category: 'events', intent: 'event' },
  { tag: 'open_mic', words: ['open mic', 'poetry'], category: 'events', intent: 'event' },
  { tag: 'salsa', words: ['salsa'], category: 'events', intent: 'event' },
  { tag: 'rugby', words: ['rugby'], category: 'events', intent: 'event' },
  { tag: 'screening', words: ['screening', 'watch the game', 'match', 'mechi'], category: 'events', intent: 'event' },
  { tag: 'party', words: ['party', 'parties', 'sherehe', 'bash', 'turn up', 'kuparty', 'pati', 'kupiga sherehe'], category: 'nightlife', intent: 'event' },
  { tag: 'networking', words: ['networking'], category: 'business', intent: 'business_event' },
  { tag: 'tech', words: ['tech meetup', 'tech event', 'developers'], category: 'business', intent: 'business_event' },
  { tag: 'conference', words: ['conference', 'summit'], category: 'business', intent: 'business_event' },
  { tag: 'staycation', words: ['staycation'], category: 'getaways', intent: 'getaway' },
  { tag: 'day_pass', words: ['day pass', 'pool day'], category: 'hospitality', intent: 'venue' },
  { tag: 'work_friendly', words: ['work from', 'laptop', 'wifi'], category: 'food', intent: 'venue' },
  { tag: 'kids', words: ['kids', 'children', 'watoto', 'family'], category: 'family', intent: 'venue' },
];

export const DEFAULT_VOCABULARY: RuleVocabulary = { areas: NAIROBI_AREAS.map((a) => a.name), tags: DEFAULT_TAGS };

const DIET_WORDS: [Diet, RegExp][] = [
  ['vegan', /\b(vegans?|plant[ -]based)\b/i],
  ['vegetarian', /\b(vegetarians?|veggies?|veg only|sili nyama|sikuli nyama|hatuli nyama|no meat|without meat|(?:i|we) (?:don'?t|do not|never) eat meat|meat[ -]free)\b/i],
  ['halal', /\bhalal\b/i],
  ['gluten_free', /\b(gluten[ -]?free|coeliac|celiac)\b/i],
  ['kosher', /\bkosher\b/i],
];

/** Allergen words to the names the data uses (plan/03 G4). */
const ALLERGENS: [string, RegExp][] = [
  ['nuts', /^(nuts?|peanuts?|groundnuts?|cashews?|almonds?|walnuts?|hazelnuts?|pistachios?|macadamias?|njugu|karanga)$/],
  ['shellfish', /^(shellfish|prawns?|shrimps?|crabs?|lobsters?|crayfish|mussels?|oysters?)$/],
  ['fish', /^(fish|samaki|tuna|tilapia|omena)$/],
  ['dairy', /^(dairy|milk|lactose|cheese|maziwa)$/],
  ['eggs', /^(eggs?|mayai)$/],
  ['gluten', /^(gluten|wheat|ngano)$/],
  ['sesame', /^(sesame|simsim)$/],
  ['soy', /^(soy|soya|soybeans?)$/],
];

function allergenOf(word: string): string | undefined {
  const w = word.toLowerCase();
  return ALLERGENS.find(([, re]) => re.test(w))?.[0];
}

/** "nut allergy", "allergic to cashews", "no peanuts please", "gluten intolerant", "mzio wa karanga". */
const ALLERGY_PHRASES: RegExp[] = [
  /\b([a-z]+)[\s-]*(?:allergy|allergies|allergic|intoleran(?:t|ce)|free)\b/gi,
  /\ballerg(?:ic|y|ies)\s+(?:to\s+)?(?:any\s+|all\s+)?([a-z]+)/gi,
  /\b(?:no|without|bila|hakuna)\s+([a-z]+)\b/gi,
  /\bmzio\s+wa\s+([a-z]+)/gi,
];

/** A list after a cue: "allergic to nuts and shellfish", "allergies: peanuts, shellfish", "can't eat nuts or dairy". */
const ALLERGY_LISTS = /\b(?:allerg(?:ic|y|ies)(?:\s+to)?|can'?t\s+(?:eat|have)|cannot\s+(?:eat|have)|mzio\s+wa)\s*:?\s*([a-z ,&/-]{2,80})/gi;

const NO_ALCOHOL = /\b(no[ -]alcohol|zero[ -]alcohol|alcohol[ -]free|non[ -]?alcoholic|(?:without|no|bila|hakuna|zero)\s+(?:alcohol|booze|pombe|drinks?)|sober|teetotal(?:ler)?|dry night|mocktails? only|only mocktails?|(?:i|we) (?:don'?t|do not|never) drink|not drinking|no drinking|none of us drinks?|nobody drinks|no one drinks|non[ -]?drinkers?|sitaki pombe|mbali na pombe|sinywi|sikunywi|hatunywi|sitakunywi|sitakunywa)\b/i;

const NUM = String.raw`(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)(?![\d.,]\d)(?!\d)`;
const NOT_MONEY = String.raw`(?!\s*(?:people|persons?|guests?|pax|watu|seats?|capacity|m\b|metres?|meters?|km|kms|kilometres?|min|mins|minutes?|hrs?|hours?|years?|yrs?|%))`;
const SUFFIX = String.raw`(?:\s*(k|thao|thou|bob|\/=)\b)?`;
/**
 * Money cues that are always a budget ("under 1,500", "chini ya 2000", "budget: 2000", "no more
 * than 2000"), and cues that are a budget only with a money word ("up to KSh 2,000", "max 1.5k",
 * "1500 max each"): "up to 80" and "max 200 capacity" are not money.
 */
const BUDGET_SURE = new RegExp(String.raw`\b(?:under|below|less than|budget(?:\s+(?:of|ni|is))?\s*:?|(?:no|not)\s+more\s+than|chini ya|isizidi|si zaidi ya)\s*(?:ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}`, 'i');
const BUDGET_CUED = new RegExp(String.raw`\b(?:up to|max(?:imum)?|within|at most|tops)\s*(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}(\s*(?:each|per person|a head|pp|kila mtu))?`, 'i');
const BUDGET_TRAILING = new RegExp(String.raw`(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}\s*(?:max(?:imum)?|tops|at most)\b${NOT_MONEY}`, 'i');

function money(n: string, suffix: string | undefined): number | undefined {
  let v = Number(n.replace(/[,\s]/g, ''));
  if (suffix && /^(k|thao|thou)$/i.test(suffix)) v *= 1000;
  if (!Number.isFinite(v) || v < 50) return undefined; // "under 5" is not a budget in shillings
  return Math.round(v);
}

export function budgetFromText(text: string): number | undefined {
  const sure = BUDGET_SURE.exec(text);
  if (sure) return money(sure[1]!, sure[2]);
  const cued = BUDGET_CUED.exec(text);
  if (cued && (cued[1] || cued[3] || cued[4])) return money(cued[2]!, cued[3]);
  const trailing = BUDGET_TRAILING.exec(text);
  if (trailing && (trailing[1] || trailing[3] || /\b(?:each|per person|a head|budget|bob|ksh|kes)\b/i.test(text))) return money(trailing[2]!, trailing[3]);
  return undefined;
}

/** "I'm 17", "we are 16", "nina miaka 17": an age under 18 typed into the Ask. */
export function ageFromText(text: string): number | undefined {
  const patterns = [
    /\b(?:i'?m|i am|we'?re|we are|nina miaka|tuko na miaka|(?:my|our) (?:son|daughter|kid|child|brother|sister|cousin) is|aged?)\s+(1[0-7]|[5-9])\b(?!\s*(?:people|of us|guests|watu|min|minutes|km|k\b))/i,
    /\b(1[0-7]|[5-9])[ -]?(?:years?[ -]?old|yrs?[ -]?old|y\/o|yo)\b/i,
  ];
  const ages = patterns.map((re) => re.exec(text)?.[1]).filter((x): x is string => !!x).map(Number);
  return ages.length ? Math.min(...ages) : undefined;
}

export function dietsFromText(text: string): Diet[] {
  // "not vegan", "non vegetarian", "si vegan" are not diets.
  const t = text.replace(/\b(?:not|non|si|sio)[\s-]+(?:a\s+)?(vegan|vegetarian|veggie|halal|kosher)\b/gi, ' ');
  return DIET_WORDS.filter(([, re]) => re.test(t)).map(([d]) => d);
}

export function allergiesFromText(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(ALLERGY_LISTS)) {
    for (const w of (m[1] ?? '').split(/[\s,&/]+|\band\b|\bor\b|\bna\b/i)) {
      const a = allergenOf(w.trim());
      if (a) out.add(a);
    }
  }
  for (const re of ALLERGY_PHRASES) {
    for (const m of text.matchAll(re)) {
      const a = allergenOf(m[1] ?? '');
      // "no fish" is an allergy only when it is a food word we know; "no space" is not.
      if (a) out.add(a);
    }
  }
  return [...out];
}

export function noAlcoholFromText(text: string): boolean {
  return NO_ALCOHOL.test(text);
}

/** The words of a limit ("fish allergy", "sili nyama", "bila pombe") are not what the person is looking for. */
function withoutLimitPhrases(text: string): string {
  let t = text.replace(ALLERGY_LISTS, (whole, list: string) => (list.split(/[\s,&/]+/).some((w) => allergenOf(w)) ? ' ' : whole));
  for (const re of ALLERGY_PHRASES) t = t.replace(re, (whole, w: string) => (allergenOf(w) ? ' ' : whole));
  return t.replace(NO_ALCOHOL, ' ').replace(/\b(sili|sikuli|hatuli|no|without|bila)\s+(nyama|meat|samaki|fish|pork|beef)\b/gi, ' ');
}


/** Everyday and Sheng names for the areas, to the name the data uses. Used only when that area is in the vocabulary. */
export const AREA_ALIASES: Record<string, string> = {
  westi: 'Westlands',
  westis: 'Westlands',
  kili: 'Kilimani',
  town: 'CBD',
  mjini: 'CBD',
  'city centre': 'CBD',
  'city center': 'CBD',
  'upperhill': 'Upper Hill',
};

function areaFromText(lower: string, vocab: RuleVocabulary): string | undefined {
  const direct = vocab.areas.find((a) => hasWord(lower, a));
  if (direct) return direct;
  for (const [alias, name] of Object.entries(AREA_ALIASES)) {
    if (!hasWord(lower, alias) || !vocab.areas.includes(name)) continue;
    // "out of town", "outside (of) town" and "nje ya town" mean a trip away, not the city centre.
    if ((alias === 'town' || alias === 'mjini') && /\b(?:out\s+of|outside(?:\s+of)?|away\s+from|nje\s+ya)\s+(?:the\s+)?(?:town|mjini|mji)\b/.test(lower)) continue;
    return name;
  }
  return undefined;
}

const SW_WEEKDAYS: [string, (typeof WEEKDAYS)[number]][] = [
  ['jumatatu', 'monday'],
  ['jumanne', 'tuesday'],
  ['jumatano', 'wednesday'],
  ['alhamisi', 'thursday'],
  ['ijumaa', 'friday'],
  ['jumamosi', 'saturday'],
  ['jumapili', 'sunday'],
];

function partOfDayFromText(t: string): When['partOfDay'] | undefined {
  if (/\b(jioni|evening)\b/.test(t)) return 'evening';
  if (/\b(asubuhi|morning)\b/.test(t)) return 'morning';
  if (/\b(mchana|afternoon)\b/.test(t)) return 'afternoon';
  return undefined;
}

function whenFromText(text: string): When | undefined {
  const t = text.toLowerCase();
  const pod = partOfDayFromText(t);
  const withPod = (w: When): When => (pod ? { ...w, partOfDay: pod } : w);
  if (/\b(right now|now|sasa hivi|saa hii)\b/.test(t)) return { kind: 'now' };
  if (/\b(tonight|leo usiku|usiku wa leo|tonite)\b/.test(t)) return { kind: 'tonight' };
  if (/\b(tomorrow|kesho)\b/.test(t)) return withPod({ kind: 'tomorrow' });
  if (/\b(this weekend|weekend|wikendi|wiikend|mwishoni mwa wiki)\b/.test(t)) return { kind: 'this_weekend' };
  if (/\b(next week|wiki ijayo)\b/.test(t)) return { kind: 'next_week' };
  if (/\b(today|leo)\b/.test(t)) return withPod({ kind: 'today' });
  for (const wd of WEEKDAYS) if (new RegExp(`\\b${wd}\\b`).test(t)) return withPod({ kind: 'weekday', weekday: wd });
  for (const [word, wd] of SW_WEEKDAYS) if (new RegExp(`\\b${word}\\b`).test(t)) return withPod({ kind: 'weekday', weekday: wd });
  // "usiku" on its own is tonight.
  if (/\busiku\b/.test(t)) return { kind: 'tonight' };
  return undefined;
}

function partySizeFromText(text: string): number | undefined {
  const m = /\b(?:for|group of|table for|we are|tuko|watu)\s+(\d{1,3})\b/i.exec(text) ?? /\b(\d{1,3})\s+(?:people|pax|guests|of us|watu)\b/i.exec(text);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 500 ? n : undefined;
}

function hasWord(text: string, w: string): boolean {
  const esc = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${esc}([^a-z]|$)`, 'i').test(text);
}

/**
 * A StructuredQuery from the words alone. Never off-topic or a clarify: the caller has already
 * passed the unsafe backstop, and a rules answer is a best effort shown with a plain note.
 */
export function ruleParse(text: string, vocab: RuleVocabulary = DEFAULT_VOCABULARY): StructuredQuery {
  const lower = withoutLimitPhrases(text).toLowerCase();
  const tags = vocab.tags.filter((t) => t.words.some((w) => hasWord(lower, w)));
  const area = areaFromText(lower, vocab);
  // Events sit in their own category (a jazz night can be "nightlife" or "food"), so a tag that
  // finds events is not narrowed by a category guess: the tag is the match.
  const categories = [...new Set(tags.filter((t) => t.intent !== 'event' && t.intent !== 'business_event').map((t) => t.category))];
  const intent: Intent | undefined = tags.find((t) => t.intent === 'event')?.intent ?? tags[0]?.intent ?? (/\b(event|events|what's on|whats on)\b/.test(lower) ? 'event' : undefined);
  if (!categories.length) {
    if (/\b(bar|drinks?|pub|beer|wine|pombe|bia|vinywaji|kunywa|mtungi)\b/.test(lower)) categories.push('drinks');
    else if (/\b(club|clubbing|night out|nightlife|klabu|kilabu|disco)\b/.test(lower)) categories.push('nightlife');
    else if (/\b(eat|food|restaurant|dinner|lunch|chakula|kula|mgahawa|hoteli)\b/.test(lower)) categories.push('food');
  }
  return {
    topic: 'going_out',
    intent: intent ?? (categories[0] === 'food' ? 'food' : categories.length ? 'venue' : undefined),
    categories,
    tags: tags.map((t) => t.tag).slice(0, 6),
    area,
    near: !/\b(only in|exactly in|right in)\b/.test(lower),
    when: whenFromText(text),
    budgetMaxKes: budgetFromText(text),
    partySize: partySizeFromText(text),
    diet: dietsFromText(text),
    allergies: allergiesFromText(text),
    noAlcohol: noAlcoholFromText(text),
    ageYears: ageFromText(text),
    forGroup: /\b(group|we|us|friends|marafiki|crew|squad)\b/.test(lower),
    language: /\b(leo|kesho|chakula|pombe|marafiki|tuko|wapi|nataka)\b/.test(lower) ? 'mixed' : 'en',
  };
}

/** Hard limits read from the words, merged into a model parse: the stricter value always wins (G3). */
export function withTypedLimits(q: StructuredQuery, text: string): StructuredQuery {
  const ruleBudget = budgetFromText(text);
  const budgets = [q.budgetMaxKes, ruleBudget].filter((b): b is number => b !== undefined);
  return {
    ...q,
    diet: [...new Set([...q.diet, ...dietsFromText(text)])],
    allergies: [...new Set([...(q.allergies ?? []), ...allergiesFromText(text)])],
    noAlcohol: (q.noAlcohol ?? false) || noAlcoholFromText(text),
    ageYears: [q.ageYears, ageFromText(text)].filter((a): a is number => a !== undefined).sort((a, b) => a - b)[0],
    budgetMaxKes: budgets.length ? Math.min(...budgets) : undefined,
  };
}

/** A query has enough to search on: a tag, a venue name, a category or an area. */
export function searchable(q: StructuredQuery): boolean {
  return q.tags.length > 0 || Boolean(q.venueName) || q.categories.length > 0 || Boolean(q.area);
}
