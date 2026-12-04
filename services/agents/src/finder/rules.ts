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
import type { Category, Diet, ThingKind } from '../types.js';
import { WEEKDAYS } from '../util/clock.js';
import { EXPLORE_KINDS, type ExploreKind } from './explore.js';
import type { RuleTopic } from './level1.js';
import type { AskFilters, Intent, StructuredQuery, When } from './query.js';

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
  { tag: 'live_music', words: ['live music', 'live band', 'gig', 'gigs', 'bendi', 'mziki live', 'mziki wa live', 'muziki live', 'muziki wa live'], category: 'events', intent: 'event' },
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

const AGE_PATTERNS: RegExp[] = [
  /\b(?:i'?m|i am|we'?re|we are|nina miaka|tuko na miaka|(?:my|our) (?:son|daughter|kid|child|brother|sister|cousin) is|aged?)\s+(1[0-7]|[5-9])\b(?!\s*(?:people|of us|guests|watu|min|minutes|km|k\b))/i,
  /\b(1[0-7]|[5-9])[ -]?(?:years?[ -]?old|yrs?[ -]?old|y\/o|yo)\b/i,
];

/** "I'm 17", "we are 16", "nina miaka 17": an age under 18 typed into the Ask. */
export function ageFromText(text: string): number | undefined {
  const ages = AGE_PATTERNS.map((re) => re.exec(text)?.[1]).filter((x): x is string => !!x).map(Number);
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
  tao: 'CBD',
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
    if ((alias === 'town' || alias === 'tao' || alias === 'mjini') && /\b(?:out\s+of|outside(?:\s+of)?|away\s+from|nje\s+ya)\s+(?:the\s+)?(?:town|tao|mjini|mji)\b/.test(lower)) continue;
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

/** Everyday and Sheng names for the days ("Sato", "Furahiday", "Fri"). */
const SHORT_WEEKDAYS: [string, (typeof WEEKDAYS)[number]][] = [
  ['mon', 'monday'],
  ['tue', 'tuesday'],
  ['tues', 'tuesday'],
  ['wed', 'wednesday'],
  ['thur', 'thursday'],
  ['thurs', 'thursday'],
  ['fri', 'friday'],
  ['furahiday', 'friday'],
  ['sat', 'saturday'],
  ['sato', 'saturday'],
  ['jmosi', 'saturday'],
  ['sunde', 'sunday'],
  ['jpili', 'sunday'],
];

/**
 * The part of the day an Ask names, in English, Swahili and Sheng. The five Explore day parts, plus
 * "day" (daytime) and "night". "Night out" and "nightlife" are not a time; "late lunch" is not late.
 */
export function partOfDayFromText(text: string): When['partOfDay'] | undefined {
  const t = text
    .toLowerCase()
    .replace(/\b(?:nights? out|night ?life|late (?:lunch|breakfast|brunch)|(?:running|a bit|am|is|are|we'?re|i'?m) late)\b/g, ' ');
  if (/\b(late[ -]night|after midnight|after hours|usiku sana|usiku wa manane|manane|late|leit)\b/.test(t)) return 'late';
  if (/\b(sundowners?|sunset|machweo|jua likizama|jua ikizama|magharibi)\b/.test(t)) return 'sundowner';
  if (/\b(jioni|evening)\b/.test(t)) return 'evening';
  if (/\b(night|nite|usiku)\b/.test(t)) return 'night';
  if (/\b(asubuhi|morning|mapema)\b/.test(t)) return 'morning';
  if (/\b(daytime|day time|during the day|in the day|by day|mchana kutwa|wakati wa mchana)\b/.test(t)) return 'day';
  if (/\b(mchana|afternoon|alasiri|arvo)\b/.test(t)) return 'afternoon';
  return undefined;
}

const KESHO_KUTWA = /\b(?:kesho\s+kutwa|keshokutwa)\b/;

function whenFromText(text: string): When | undefined {
  const t = text.toLowerCase();
  const pod = partOfDayFromText(t);
  const withPod = (w: When): When => (pod ? { ...w, partOfDay: pod } : w);
  if (/\b(right now|now|sasa hivi|saa hii|saa hizi|sahii|sai)\b/.test(t)) return { kind: 'now' };
  // "Tonight" is already the night: only a narrower part ("late tonight") is kept.
  if (/\b(tonight|leo usiku|usiku wa leo|usiku huu|tonite|2nyt|leo night)\b/.test(t)) return pod === 'late' || pod === 'sundowner' ? { kind: 'tonight', partOfDay: pod } : { kind: 'tonight' };
  // "Kesho kutwa" is the day after tomorrow, and must be read before "kesho".
  if (KESHO_KUTWA.test(t)) return withPod({ kind: 'date', daysAhead: 2 });
  if (/\b(tomorrow|kesho|tmrw|tomoro)\b/.test(t)) return withPod({ kind: 'tomorrow' });
  if (/\b(this weekend|long weekend|weekend|wikendi|weekendi|wiikend|mwishoni mwa wiki|mwisho wa wiki)\b/.test(t)) return { kind: 'this_weekend' };
  if (/\b(next week|wiki ijayo)\b/.test(t)) return { kind: 'next_week' };
  if (/\b(today|leo|this (?:morning|afternoon|evening))\b/.test(t)) return withPod({ kind: 'today' });
  for (const wd of WEEKDAYS) if (new RegExp(`\\b${wd}\\b`).test(t)) return withPod({ kind: 'weekday', weekday: wd });
  for (const [word, wd] of [...SW_WEEKDAYS, ...SHORT_WEEKDAYS]) if (new RegExp(`\\b${word}\\b`).test(t)) return withPod({ kind: 'weekday', weekday: wd });
  // "usiku" on its own is tonight ("quiz night" is not: that is the name of a thing).
  if (/\busiku\b/.test(t)) return pod === 'late' ? { kind: 'tonight', partOfDay: 'late' } : { kind: 'tonight' };
  // A late, sundowner or daytime Ask with no day is today's.
  if (pod === 'late') return { kind: 'tonight', partOfDay: 'late' };
  if (pod === 'sundowner' || pod === 'day') return { kind: 'today', partOfDay: pod };
  return undefined;
}

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  wawili: 2, watatu: 3, wanne: 4, watano: 5, sita: 6, saba: 7, wanane: 8, tisa: 9, kumi: 10,
};
const NUMBER_WORD = Object.keys(NUMBER_WORDS).join('|');

const PARTY_DIGITS: RegExp[] = [/\b(?:for|group of|table for|we are|tuko|watu)\s+(\d{1,3})\b/i, /\b(\d{1,3})\s+(?:people|pax|guests|of us|watu)\b/i];
const PARTY_WORDS: RegExp[] = [
  new RegExp(`\\b(${NUMBER_WORD})\\s+(?:of us|people|guests|pax|friends|adults)\\b`, 'i'),
  new RegExp(`\\b(?:table for|group of|party of|we are|we're|tuko|sisi|watu|tukiwa)\\s+(${NUMBER_WORD})\\b`, 'i'),
];

function partySizeFromText(text: string): number | undefined {
  const m = PARTY_DIGITS[0]!.exec(text) ?? PARTY_DIGITS[1]!.exec(text);
  const n = m ? Number(m[1]) : NaN;
  if (Number.isInteger(n) && n > 0 && n <= 500) return n;
  // "four of us", "table for six", "tuko wanne", "sisi watano".
  const w = PARTY_WORDS[0]!.exec(text) ?? PARTY_WORDS[1]!.exec(text);
  return w ? NUMBER_WORDS[w[1]!.toLowerCase()] : undefined;
}

// ---------- Explore words: kids, outdoors, free, date idea, things to do ----------

const KIDS = /\b(kids?|children|child|toddlers?|little ones|watoto|mtoto|watoi|mtoi|kid[ -]friendly|child[ -]friendly|family[ -]friendly)\b/i;
const NOT_KIDS = /\b(?:no|without|bila|hakuna|sitaki)\s+(?:kids?|children|watoto|watoi)\b|\badults?[ -]only\b|\b(?:kid|child)[ -]free\b/i;

const OUTDOOR = /\b(outdoors?|outside|open[ -]air|al ?fresco|fresh air|nje|hewa safi)\b/i;
/** "Out of town" and "nje ya mji" are a trip away, not outdoors. */
const NOT_OUTDOOR = /\b(?:out\s+of|outside(?:\s+of)?|nje\s+ya)\s+(?:the\s+)?(?:town|city|mji|mjini|nairobi|tao)\b/gi;
const INDOOR = /\b(indoors?|inside|under a roof|rainy day|if it rains|kwa ndani|ndani|mvua ikinyesha)\b/i;
/** "Ndani ya Westlands" is "in Westlands", not indoors. */
const NOT_INDOOR = /\b(?:ndani\s+ya|inside\s+(?:of\s+)?(?:the\s+)?(?:cbd|town|city|mall))\b/gi;

const FREE = /\b(free|bure|bila malipo|bila kulipa|haina malipo|hakuna malipo|no charge|no entry fee|zero bob|bila doh|bila pesa)\b/i;
/** "Gluten-free", "free wifi", "I'm free on Saturday" and "feel free" are not a price. */
const NOT_FREE = /\b[a-z]+-free\b|\b(?:gluten|alcohol|nut|dairy|sugar|smoke|meat|lactose|wheat|egg|soy|pork|kid|child|hands|duty|tax|stress|car|traffic)\s+free\b|\bfree[ -](?:wi-?fi|parking|delivery|time|range|style|flow|will|day|days|refills?)\b|\b(?:i'?m|i am|we'?re|we are|are you|niko|tuko|uko)\s+free\b|\bfeel free\b/gi;

const DATE_IDEA = /\b(date (?:ideas?|nights?|spots?|places?|plans?)|first date|second date|for a date|on a date|idea ya date|date na|deti|mahaba|kimapenzi|ya wapenzi|na mpenzi|na bae|na dem wangu|na boyie)\b/i;

const NEAR_ME = /\b(near me|around me|nearby|close to me|close by|near here|around here|karibu na mimi|karibu nami|karibu na hapa|hapa karibu|hapa tu|mtaani)\b/i;

/** "Something to do": things to do and places, no kind named. */
const SOMETHING_TO_DO = /\b(something (?:fun )?to do|things? to do|stuff to do|activit(?:y|ies)|cha kufanya|kitu ya kufanya|kitu cha kufanya|vitu vya kufanya|mambo ya kufanya|(?:ya|za|cha|vya) kudo|shughuli|(?:take|taking|entertain|kupeleka|nipeleke|tupeleke) (?:the |my |our )?(?:kids|children|little ones|watoto|watoi))\b/i;
/** "What's on" and "form ni gani": everything, events included. */
const WHATS_ON = /\b(what'?s on|what is on|what'?s happening|what is happening|what'?s going on|what is going on|anything (?:on|happening|going on)|happening|nini kinaendelea|kuna nini|nini iko|ni nini iko|form (?:ni )?gani|form ya|plan (?:ni )?gani)\b/i;

const EVENTS_WORD = /\b(events?|matukio|tukio)\b/i;

export interface ThingWord {
  kind: ThingKind;
  tag: string;
  words: string[];
  /** A class or a show can also be a dated event. */
  alsoEvent?: boolean;
}

/** Things-to-do words in English, Swahili and Sheng, to the ten kinds and a tag. */
export const THING_WORDS: ThingWord[] = [
  { kind: 'outdoors', tag: 'walk', words: ['walk', 'walks', 'walking', 'stroll', 'nature trail', 'matembezi', 'kutembea', 'tembea'] },
  { kind: 'outdoors', tag: 'hike', words: ['hike', 'hikes', 'hiking', 'trek', 'trekking', 'kupanda mlima', 'hiko'] },
  { kind: 'outdoors', tag: 'picnic', words: ['picnic', 'picnics', 'pikniki'] },
  { kind: 'outdoors', tag: 'cycling', words: ['cycling', 'bike ride', 'biking', 'baiskeli'] },
  { kind: 'outdoors', tag: 'park', words: ['park', 'arboretum', 'forest', 'msitu', 'bustani'] },
  { kind: 'wildlife', tag: 'wildlife', words: ['wildlife', 'safari', 'game drive', 'animals', 'wanyama', 'giraffe', 'giraffes', 'twiga', 'elephants', 'ndovu', 'national park', 'mbuga'] },
  { kind: 'sights_and_culture', tag: 'museum', words: ['museum', 'museums', 'makumbusho'] },
  { kind: 'sights_and_culture', tag: 'gallery', words: ['gallery', 'galleries', 'exhibition', 'maonyesho'] },
  { kind: 'sights_and_culture', tag: 'heritage', words: ['heritage', 'historic', 'historical', 'city tour', 'sightseeing', 'utalii', 'kihistoria'] },
  { kind: 'active_and_sport', tag: 'go_karting', words: ['go-karting', 'go karting', 'gokarting', 'karting', 'go-kart', 'go kart', 'go-karts', 'go karts'] },
  { kind: 'active_and_sport', tag: 'climbing', words: ['climbing', 'bouldering'] },
  { kind: 'active_and_sport', tag: 'swimming', words: ['swimming', 'swim', 'kuogelea'] },
  { kind: 'active_and_sport', tag: 'skating', words: ['skating', 'ice skating', 'roller skating'] },
  { kind: 'active_and_sport', tag: 'paintball', words: ['paintball'] },
  { kind: 'active_and_sport', tag: 'horse_riding', words: ['horse riding', 'horseback', 'farasi'] },
  { kind: 'games_and_fun', tag: 'bowling', words: ['bowling'] },
  { kind: 'games_and_fun', tag: 'arcade', words: ['arcade', 'arcades', 'video games', 'game zone'] },
  { kind: 'games_and_fun', tag: 'escape_room', words: ['escape room', 'escape rooms'] },
  { kind: 'games_and_fun', tag: 'mini_golf', words: ['mini golf', 'mini-golf', 'putt putt'] },
  { kind: 'games_and_fun', tag: 'trampoline', words: ['trampoline', 'trampolines', 'trampolining'] },
  { kind: 'games_and_fun', tag: 'board_games', words: ['board games', 'board game'] },
  { kind: 'classes_and_making', tag: 'pottery', words: ['pottery', 'ceramics', 'ufinyanzi'] },
  { kind: 'classes_and_making', tag: 'painting', words: ['paint and sip', 'sip and paint', 'painting class', 'kuchora'] },
  { kind: 'classes_and_making', tag: 'cooking_class', words: ['cooking class', 'cooking classes', 'baking class', 'darasa la mapishi'] },
  { kind: 'classes_and_making', tag: 'dance', words: ['dance class', 'dance classes', 'dance lesson', 'dance lessons', 'darasa la densi', 'darasa la kudance', 'class ya kudance', 'class ya densi'], alsoEvent: true },
  { kind: 'classes_and_making', tag: 'workshop', words: ['workshop', 'workshops', 'warsha'], alsoEvent: true },
  { kind: 'wellness', tag: 'spa', words: ['spa', 'massage', 'masaji', 'sauna', 'steam bath'] },
  { kind: 'wellness', tag: 'yoga', words: ['yoga', 'pilates', 'meditation'] },
  { kind: 'family_and_kids', tag: 'playground', words: ['playground', 'play area', 'play park', 'bouncing castle', 'bouncing castles', 'soft play', 'michezo ya watoto'] },
  { kind: 'shows_and_screens', tag: 'cinema', words: ['cinema', 'movie', 'movies', 'film', 'sinema', 'muvi', 'filamu'] },
  { kind: 'shows_and_screens', tag: 'theatre', words: ['theatre', 'theater', 'stage play', 'tamthilia'] },
  { kind: 'views_and_sundowners', tag: 'viewpoint', words: ['viewpoint', 'view point', 'lookout', 'mandhari'] },
  { kind: 'views_and_sundowners', tag: 'sundowner', words: ['sundowner', 'sundowners', 'sunset', 'machweo'] },
];

export function kidsFromText(text: string): boolean {
  return KIDS.test(text) && !NOT_KIDS.test(text);
}

export function settingFromText(text: string): 'indoor' | 'outdoor' | undefined {
  const outdoor = OUTDOOR.test(text.replace(NOT_OUTDOOR, ' '));
  const indoor = INDOOR.test(text.replace(NOT_INDOOR, ' '));
  return outdoor === indoor ? undefined : outdoor ? 'outdoor' : 'indoor';
}

export function freeFromText(text: string): boolean {
  return FREE.test(text.replace(NOT_FREE, ' '));
}

export function dateIdeaFromText(text: string): boolean {
  return DATE_IDEA.test(text);
}

/** What the words say for the Explore request beyond the older parse: filters, kinds, things to do, "near me". */
export interface ExploreWords {
  filters: AskFilters;
  kinds: ExploreKind[];
  thingKinds: ThingKind[];
  tags: string[];
  nearMe: boolean;
}

export function exploreWordsFromText(text: string): ExploreWords {
  // "Walk-in" is how you book, and a car park is not a park.
  const lower = text.toLowerCase().replace(/\bwalk[ -]ins?\b|\bwalking distance\b|\bcar park\b/g, ' ');
  const things = THING_WORDS.filter((t) => t.words.some((w) => hasWord(lower, w)));
  const kinds = new Set<ExploreKind>();
  for (const t of things) {
    kinds.add('activity');
    kinds.add(t.alsoEvent ? 'event' : 'place');
  }
  if (!things.length && SOMETHING_TO_DO.test(lower)) {
    kinds.add('activity');
    kinds.add('place');
  }
  if (!things.length && WHATS_ON.test(lower)) for (const k of EXPLORE_KINDS) kinds.add(k);
  // "Events tomorrow night" names a kind and nothing else: that is enough to search on.
  if (!kinds.size && EVENTS_WORD.test(lower)) kinds.add('event');
  const filters: AskFilters = {};
  if (kidsFromText(text)) filters.kids = true;
  const setting = settingFromText(text);
  if (setting) filters.setting = setting;
  if (freeFromText(text)) filters.free = true;
  return {
    filters,
    kinds: EXPLORE_KINDS.filter((k) => kinds.has(k)),
    thingKinds: [...new Set(things.map((t) => t.kind))].slice(0, 4),
    tags: [...new Set([...things.map((t) => t.tag), ...(dateIdeaFromText(text) ? ['date_idea'] : [])])],
    nearMe: NEAR_ME.test(lower),
  };
}

/**
 * The Explore words, merged into a parse whoever made it (the model does not know these fields).
 * Filters only ever get stricter; kinds and things to do are added when the parse has none.
 */
export function withExploreWords(q: StructuredQuery, text: string): StructuredQuery {
  const w = exploreWordsFromText(text);
  const filters: AskFilters = { ...w.filters, ...q.filters };
  if (w.filters.kids) filters.kids = true;
  if (w.filters.free) filters.free = true;
  const tags = [...new Set([...q.tags, ...w.tags])].slice(0, 6);
  const out: StructuredQuery = { ...q, tags };
  if (Object.keys(filters).length) out.filters = filters;
  if (!q.kinds?.length && w.kinds.length) out.kinds = w.kinds;
  if (!q.thingKinds?.length && w.thingKinds.length) out.thingKinds = w.thingKinds;
  if (w.nearMe && !q.area) out.nearMe = true;
  if (w.tags.includes('date_idea') && out.partySize === undefined) out.partySize = 2;
  // The model's prompt knows morning, afternoon, evening and night; the newer parts are read here.
  const pod = partOfDayFromText(text);
  // A model that read "kesho kutwa" as tomorrow gets the date two days on; a date it already has stays.
  if (q.when?.kind === 'tomorrow' && KESHO_KUTWA.test(text.toLowerCase())) out.when = { ...q.when, kind: 'date', daysAhead: 2 };
  if (out.when && !out.when.partOfDay && (pod === 'late' || pod === 'sundowner' || pod === 'day') && out.when.kind !== 'now') out.when = { ...out.when, partOfDay: pod };
  return out;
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
  // The Explore words: things to do, "with kids", outdoors, free, a date idea, "near me".
  const words = exploreWordsFromText(withoutLimitPhrases(text));
  const out: StructuredQuery = {
    topic: 'going_out',
    intent: intent ?? (categories[0] === 'food' ? 'food' : categories.length ? 'venue' : undefined),
    categories,
    tags: [...new Set([...tags.map((t) => t.tag), ...words.tags])].slice(0, 6),
    area,
    near: !/\b(only in|exactly in|right in)\b/.test(lower),
    when: whenFromText(text),
    budgetMaxKes: budgetFromText(text),
    // A date is for two unless the Ask says otherwise.
    partySize: partySizeFromText(text) ?? (words.tags.includes('date_idea') ? 2 : undefined),
    diet: dietsFromText(text),
    allergies: allergiesFromText(text),
    noAlcohol: noAlcoholFromText(text),
    ageYears: ageFromText(text),
    forGroup: /\b(group|we|us|friends|marafiki|crew|squad)\b/.test(lower),
    language: /\b(leo|kesho|chakula|pombe|marafiki|tuko|wapi|nataka)\b/.test(lower) ? 'mixed' : 'en',
  };
  if (words.kinds.length) out.kinds = words.kinds;
  if (words.thingKinds.length) out.thingKinds = words.thingKinds;
  if (Object.keys(words.filters).length) out.filters = words.filters;
  if (words.nearMe && !area) out.nearMe = true;
  return out;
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

/** Tags that say what an Ask is for, not what a record must be: they order results and never narrow them. */
export const SOFT_TAGS: readonly string[] = ['date_idea'];

/**
 * A query has enough to search on: a tag, a venue name, a category or an area; or, for the Explore
 * request, a kind of thing ("something to do", "what's on", a museum) or a filter (with kids,
 * outdoors, free).
 */
export function searchable(q: StructuredQuery): boolean {
  return (
    q.tags.length > 0 ||
    Boolean(q.venueName) ||
    q.categories.length > 0 ||
    Boolean(q.area) ||
    (q.kinds?.length ?? 0) > 0 ||
    (q.thingKinds?.length ?? 0) > 0 ||
    Object.keys(q.filters ?? {}).length > 0
  );
}

// ---------- Are the rules sure? (plan row pbp74, decision 41) ----------

/**
 * Why the rules are not sure, in the order the checks run. A plain label, never the person's words,
 * so it can be counted and logged.
 */
export type NotSureWhy = 'off_topic_with_place_or_day' | 'nothing_to_search' | 'too_long' | 'too_many_tags' | 'unread_words';

export type SureVerdict = { sure: true; reading: 'search' | 'off_topic' } | { sure: false; why: NotSureWhy };

/** Words that carry no meaning of their own in an Ask: English, Swahili and Sheng. None is a limit, a name or a negation. */
export const SURE_FILLERS: readonly string[] = [
  // English
  'a', 'an', 'the', 'and', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'with', 'near', 'nearby', 'around', 'by', 'about',
  'me', 'my', 'us', 'our', 'we', 'i', 'you', 'your', 'please', 'pls', 'any', 'some', 'good', 'best', 'top',
  'spots', 'spot', 'places', 'place', 'options', 'ideas', 'idea', 'find', 'get', 'looking', 'look', 'want', 'need', 'like',
  'where', 'what', 'whats', 'which', 'can', 'could', 'would', 'do', 'is', 'are', 'be', 'there', 'here', 'have', 'has',
  'show', 'shows', 'live', 'open', 'this', 'each', 'per', 'person', 'head', 'all', 'ok', 'okay', 'hi', 'hey', 'nairobi',
  // Swahili and Sheng
  'nataka', 'tunataka', 'tunatafuta', 'naweza', 'niko', 'na', 'mood', 'ya', 'wa', 'za', 'cha', 'kwa', 'kuna', 'rada',
  'wapi', 'pata', 'karibu', 'hii', 'huu', 'hapa', 'ni',
];

/** Day and time words the rules read into a `when` (see `whenFromText` and `partOfDayFromText`). */
export const SURE_WHEN_WORDS: readonly string[] = [
  'right now', 'now', 'sasa hivi', 'saa hii', 'saa hizi', 'sahii', 'sai',
  'tonight', 'leo usiku', 'usiku wa leo', 'usiku huu', 'tonite', '2nyt', 'leo night',
  'kesho kutwa', 'keshokutwa', 'tomorrow', 'kesho', 'tmrw', 'tomoro',
  'this weekend', 'long weekend', 'weekend', 'wikendi', 'weekendi', 'wiikend', 'mwishoni mwa wiki', 'mwisho wa wiki',
  'next week', 'wiki ijayo', 'today', 'leo',
  ...WEEKDAYS,
  ...SW_WEEKDAYS.map(([w]) => w),
  ...SHORT_WEEKDAYS.map(([w]) => w),
  'late night', 'late-night', 'after midnight', 'after hours', 'usiku sana', 'usiku wa manane', 'manane', 'late', 'leit',
  'sundowner', 'sundowners', 'sunset', 'machweo', 'jua likizama', 'jua ikizama', 'magharibi',
  'jioni', 'evening', 'night', 'nite', 'usiku', 'asubuhi', 'morning', 'mapema',
  'daytime', 'day time', 'during the day', 'in the day', 'by day', 'mchana kutwa', 'wakati wa mchana', 'mchana', 'afternoon', 'alasiri', 'arvo',
];

const CATEGORY_WORDS: Record<string, RegExp> = {
  drinks: /\b(bar|drinks?|pub|beer|wine|pombe|bia|vinywaji|kunywa|mtungi)\b/gi,
  nightlife: /\b(club|clubbing|night out|nightlife|klabu|kilabu|disco)\b/gi,
  food: /\b(eat|food|restaurant|dinner|lunch|chakula|kula|mgahawa|hoteli)\b/gi,
};

/** Longest first, so "nyama choma" goes before "nyama". Matches whole words only. */
function wordsRegex(words: readonly string[]): RegExp | undefined {
  const parts = [...new Set(words.map((w) => w.toLowerCase().trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return parts.length ? new RegExp(`(?<![a-z0-9])(?:${parts.join('|')})(?![a-z0-9])`, 'gi') : undefined;
}

function globally(re: RegExp): RegExp {
  return new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
}

/** Longest Ask the rules will call sure. A long Ask has more in it than the rules can see. */
const SURE_MAX_WORDS = 24;
const SURE_MAX_TAGS = 4;

/**
 * **Are the rules sure?** The one function that decides whether the finder may skip the model
 * (decision 41, order (a): rules first, the model only when the rules are not sure).
 *
 * The rules are sure when they have read every word of the Ask:
 * - the Ask is plainly off-topic by a refusal pattern (`topic`), or
 * - the rules found something to search on (a tag, a category, a kind of thing), and
 * - every other word is one they read (an area, a day, a diet, an allergy, a budget, a party size, a
 *   filter) or a plain filler word. A word nobody read ("craft", "romantic", "Skyline", "month"),
 *   a number nobody read, a negation or a limit the rules could not type, makes them not sure.
 *
 * Not sure means: ask the model. A vague Ask, an Ask that names a place or a thing the rules have no
 * word for, and an off-topic Ask with no refusal pattern all go to the model. Safe for the hard
 * limits: a limit typed into the Ask is applied in code whoever read the Ask (`withTypedLimits`), and
 * a limit word the rules cannot read leaves an unread word behind, so the model reads it too.
 *
 * `topic` is the answer of `ruleTopic` (level1.ts). It is passed in, not called here, so this file
 * does not import level1.ts at run time.
 */
export function rulesAreSure(text: string, parsed: StructuredQuery, topic: RuleTopic, vocab: RuleVocabulary = DEFAULT_VOCABULARY): SureVerdict {
  if (topic === 'off_topic') {
    // A refusal is the one answer a person sees as a wall, so the rules refuse alone only when the Ask
    // names no place and no day ("write me a poem"). "Poems night in Westlands" goes to the model.
    return parsed.area || parsed.when ? { sure: false, why: 'off_topic_with_place_or_day' } : { sure: true, reading: 'off_topic' };
  }
  const hasWhat = parsed.tags.some((t) => !SOFT_TAGS.includes(t)) || parsed.categories.length > 0 || (parsed.kinds?.length ?? 0) > 0 || (parsed.thingKinds?.length ?? 0) > 0;
  if (!hasWhat || parsed.venueName || parsed.clarify) return { sure: false, why: 'nothing_to_search' };
  if (text.trim().split(/\s+/).length > SURE_MAX_WORDS) return { sure: false, why: 'too_long' };
  if (parsed.tags.length > SURE_MAX_TAGS) return { sure: false, why: 'too_many_tags' };

  // Take out, one by one, everything the rules read. What is left must be filler words only.
  let t = withoutLimitPhrases(text).toLowerCase();
  const strip = (re: RegExp | undefined) => {
    if (re) t = t.replace(re, ' ');
  };
  for (const [, re] of DIET_WORDS) strip(globally(re));
  if (budgetFromText(text) !== undefined) for (const re of [BUDGET_SURE, BUDGET_CUED, BUDGET_TRAILING]) strip(globally(re));
  if (ageFromText(text) !== undefined) for (const re of AGE_PATTERNS) strip(globally(re));
  if (parsed.partySize !== undefined) {
    for (const re of [...PARTY_DIGITS, ...PARTY_WORDS]) strip(globally(re));
    // "4 people" loses its "4" to "for 4" first; the word that counted the group goes with it.
    strip(/(?<![a-z])(?:people|persons?|pax|guests|friends|adults|of us|watu)(?![a-z])/gi);
  }

  strip(wordsRegex(vocab.tags.filter((tw) => parsed.tags.includes(tw.tag)).flatMap((tw) => tw.words)));
  if (parsed.area) {
    const area = parsed.area;
    strip(wordsRegex([area, ...Object.entries(AREA_ALIASES).filter(([, name]) => name === area).map(([alias]) => alias)]));
  }
  strip(wordsRegex(THING_WORDS.filter((tw) => parsed.tags.includes(tw.tag)).flatMap((tw) => tw.words)));
  for (const [category, re] of Object.entries(CATEGORY_WORDS)) if (parsed.categories.includes(category as Category)) strip(re);

  if (parsed.filters?.kids) strip(globally(KIDS));
  if (parsed.filters?.setting === 'outdoor') strip(globally(OUTDOOR));
  if (parsed.filters?.setting === 'indoor') strip(globally(INDOOR));
  if (parsed.filters?.free) strip(globally(FREE));
  if (parsed.tags.includes('date_idea')) strip(globally(DATE_IDEA));
  if (parsed.nearMe) strip(globally(NEAR_ME));
  if (parsed.kinds?.length) for (const re of [SOMETHING_TO_DO, WHATS_ON, EVENTS_WORD]) strip(globally(re));
  if (parsed.when) strip(wordsRegex(SURE_WHEN_WORDS));

  const left = t
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((w) => !SURE_FILLER_SET.has(w));
  return left.length === 0 ? { sure: true, reading: 'search' } : { sure: false, why: 'unread_words' };
}

const SURE_FILLER_SET: ReadonlySet<string> = new Set(SURE_FILLERS);
