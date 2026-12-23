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

const NO_ALCOHOL = /\b(no[ -]alcohol|zero[ -]alcohol|alcohol[ -]free|non[ -]?alcoholic|(?:without|no|bila|hakuna|zero)\s+(?:alcohol|booze|pombe|drinks?)|sober|teetotal(?:ler)?|dry night|mocktails? only|only mocktails?|(?:i|we) (?:don'?t|do not|never) drink|not drinking|no drinking|none of us drinks?|nobody drinks|no one drinks|non[ -]?drinkers?|sitaki pombe|mbali na pombe|(?:sinywi|sikunywi|hatunywi|sitakunywi|sitakunywa)(?:\s+(?:pombe|bia))?)\b/i;

const NUM = String.raw`(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)(?![\d.,]\d)(?!\d)`;
const NOT_MONEY = String.raw`(?!\s*(?:people|persons?|guests?|pax|watu|seats?|capacity|m\b|metres?|meters?|km|kms|kilometres?|min|mins|minutes?|hrs?|hours?|years?|yrs?|%))`;
const SUFFIX = String.raw`(?:\s*(k|thao|thou|bob|\/=)\b)?`;
/**
 * Money cues that are always a budget ("under 1,500", "chini ya 2000", "budget: 2000", "no more
 * than 2000"), and cues that are a budget only with a money word ("up to KSh 2,000", "max 1.5k",
 * "1500 max each"): "up to 80" and "max 200 capacity" are not money.
 */
const BUDGET_SURE = new RegExp(String.raw`\b(?:under|below|less than|(?:budget|bajeti)(?:\s+(?:of|ni|is|ya|yangu(?:\s+ni)?|yetu(?:\s+ni)?))?\s*:?|(?:no|not)\s+more\s+than|chini ya|isizidi|isiyozidi|si zaidi ya)\s*(?:ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}`, 'i');
/** "Niko na 800 bob" (I have 800): a budget only with a currency or a money word, so "tuko na 10" stays a count. */
const BUDGET_HAVE = new RegExp(String.raw`\b(?:niko na|tuko na|nina|tuna)\s+(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}`, 'i');
const BUDGET_CUED = new RegExp(String.raw`\b(?:up to|max(?:imum)?|within|at most|tops)\s*(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}(\s*(?:each|per person|a head|pp|kila mtu))?`, 'i');
const BUDGET_TRAILING = new RegExp(String.raw`(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}\s*(?:max(?:imum)?|tops|at most)\b${NOT_MONEY}`, 'i');

const globally = (re: RegExp) => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);

function money(n: string, suffix: string | undefined): number | undefined {
  let v = Number(n.replace(/[,\s]/g, ''));
  if (suffix && /^(k|thao|thou)$/i.test(suffix)) v *= 1000;
  if (!Number.isFinite(v) || v < 50) return undefined; // "under 5" is not a budget in shillings
  return Math.round(v);
}

/**
 * Every phrase that reads as a budget is looked at, and the lowest value wins: "niko na 5k, max 1k
 * each" is 1,000. `phrase` is the first cap phrase; `have` says money on hand was named without one.
 */
function budgetMatch(text: string): { kes: number; phrase: string; have?: true } | undefined {
  const read = (re: RegExp, n: number, suffix: number, isMoney: (m: RegExpMatchArray) => unknown) =>
    [...text.matchAll(globally(re))].flatMap((m) => {
      const kes = isMoney(m) ? money(m[n]!, m[suffix]) : undefined;
      return kes === undefined ? [] : [{ kes, phrase: m[0] }];
    });
  const sure = read(BUDGET_SURE, 1, 2, () => true);
  const have = read(BUDGET_HAVE, 2, 3, (m) => m[1] || m[3]);
  const cued = read(BUDGET_CUED, 2, 3, (m) => m[1] || m[3] || m[4]);
  const trailing = read(BUDGET_TRAILING, 2, 3, (m) => m[1] || m[3] || /\b(?:each|per person|a head|budget|bob|ksh|kes)\b/i.test(text));
  const all = [...sure, ...have, ...cued, ...trailing];
  if (!all.length) return undefined;
  const kes = Math.min(...all.map((b) => b.kes));
  const phrase = (sure[0] ?? have[0] ?? all[0]!).phrase;
  return !sure.length && have.length ? { kes, phrase, have: true } : { kes, phrase };
}

export function budgetFromText(text: string): number | undefined {
  return budgetMatch(text)?.kes;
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

/**
 * The words of a limit ("fish allergy", "sili nyama", "bila pombe") are not what the person is looking for.
 * With `onlyApplied`, a "no meat"-style phrase is taken out only when it became a diet or an allergy: the
 * confident-read check must not count "bila nyama" or "no pork" as understood when no limit came of it.
 */
function withoutLimitPhrases(text: string, onlyApplied = false): string {
  let t = text.replace(ALLERGY_LISTS, (whole, list: string) => (list.split(/[\s,&/]+/).some((w) => allergenOf(w)) ? ' ' : whole));
  for (const re of ALLERGY_PHRASES) t = t.replace(re, (whole, w: string) => (allergenOf(w) ? ' ' : whole));
  return t
    .replace(NO_ALCOHOL, ' ')
    .replace(/\b(sili|sikuli|hatuli|no|without|bila)\s+(nyama|meat|samaki|fish|pork|beef)\b/gi, (whole) =>
      !onlyApplied || dietsFromText(whole).length > 0 || allergiesFromText(whole).length > 0 ? ' ' : whole,
    );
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

/** A date the rules cannot read: "tarehe 31", a month or a holiday, "mwezi ujao", "siku ya ...". */
const OTHER_DATE = /\b(?:tarehe|mwezi|wiki|mwaka|siku\s+ya|january|february|march|april|june|july|august|september|october|november|december|januari|februari|machi|aprili|mei|juni|julai|agosti|septemba|oktoba|novemba|desemba|christmas|krismasi|xmas|easter|pasaka|eid|new year|valentine'?s?)\b/;

/**
 * Whether "jioni", "mchana" or "alasiri" stands on its own, so that it means today's. It does not
 * when the Ask has a date the rules cannot read or a number beside the word. A meal ("chakula cha
 * mchana", lunch) or a greeting ("mchana mwema") is not a time.
 */
function bareDayPart(lower: string): boolean {
  const t = lower
    .replace(/\b(?:chakula|chai|habari)\s+(?:cha|ya|za)\s+(?:mchana|jioni|alasiri)\b/g, ' ')
    .replace(/\b(?:mchana|jioni|alasiri)\s+(?:mwema|njema)\b/g, ' ');
  if (!/\b(?:jioni|mchana|alasiri)\b/.test(t)) return false;
  if (OTHER_DATE.test(t)) return false;
  // A clock time ("saa 12 jioni") or a head count ("watu 4 jioni") is not a date.
  const n = t.replace(/\b(?:saa|watu|tuko|tukiwa|sisi|for)\s+\d{1,3}\b|\b\d{1,3}\s+(?:watu|people|pax|guests)\b/g, ' x ');
  return !/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:ya\s+)?(?:jioni|mchana|alasiri)\b|\b(?:jioni|mchana|alasiri)\s+(?:ya\s+)?\d{1,2}(?:st|nd|rd|th)?\b(?![:.]\d|\s*(?:am|pm))/.test(n);
}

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
  // "Jioni hii", "mchana" with no day word is today's.
  if (bareDayPart(t)) return withPod({ kind: 'today' });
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

function partySizeFromText(text: string): number | undefined {
  const m = /\b(?:for|group of|table for|we are|tuko|watu)\s+(\d{1,3})\b/i.exec(text) ?? /\b(\d{1,3})\s+(?:people|pax|guests|of us|watu)\b/i.exec(text);
  const n = m ? Number(m[1]) : NaN;
  if (Number.isInteger(n) && n > 0 && n <= 500) return n;
  // "four of us", "table for six", "tuko wanne", "sisi watano".
  const w =
    new RegExp(`\\b(${NUMBER_WORD})\\s+(?:of us|people|guests|pax|friends|adults)\\b`, 'i').exec(text) ??
    new RegExp(`\\b(?:table for|group of|party of|we are|we're|tuko|sisi|watu|tukiwa)\\s+(${NUMBER_WORD})\\b`, 'i').exec(text);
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

// ---------- "not this" and "after the club" ----------

/**
 * Words that take away the thing named right after them: "sio rooftop", "not a club", "no sushi",
 * "bila karaoke". "Why not" and "if not" ask for it. "Si" is left out: in Sheng "si tuende karaoke"
 * means "why don't we". "Don't need" is not here: it does not say the thing is unwelcome.
 */
const NOT_CUE = String.raw`(?<!\b(?:why|if)\s)\b(?:sio|siyo|sitaki|hatutaki|bila|not|no|without|except|hate|avoid|skip|anything but|instead of|(?:don'?t|do not) (?:want|like))`;
const NOT_BETWEEN = String.raw`(?:\s+(?:a|an|the|any|another|more|some|to|go|going|kuenda|kwenda|ya|za|cha|wa|kwa|in|on|at))*?`;
/** Venue words that are a category, not a tag: taken out of the read, nothing to leave out of the results. */
const NOT_VENUES = ['bar', 'club', 'clubbing', 'pub', 'klabu', 'kilabu', 'disco'];
/** "No kids" and "no wifi needed" drop the word; they are not a reason to hide every place that has it. */
const NEVER_AVOIDED = new Set(['kids', 'work_friendly']);

const notCache = new WeakMap<RuleVocabulary, RegExp>();
function notPhrase(vocab: RuleVocabulary): RegExp {
  let re = notCache.get(vocab);
  if (!re) {
    const words = [...vocab.tags.flatMap((t) => t.words), ...THING_WORDS.flatMap((t) => t.words), ...NOT_VENUES];
    const any = [...new Set(words.map((w) => w.toLowerCase().trim()).filter(Boolean))]
      .sort((a, b) => b.length - a.length)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    // Not "no walk-ins": a hyphen that goes on makes it another word.
    const thing = String.raw`(?:${any})s?(?![a-z]|-[a-z])`;
    re = new RegExp(String.raw`${NOT_CUE}${NOT_BETWEEN}\s+${thing}(?:\s*,?\s*(?:or|nor|wala|au)\s+(?:an?\s+)?${thing})*`, 'gi');
    notCache.set(vocab, re);
  }
  return re;
}

/** A word earlier in the clause that turns "without", "skip" or "avoid" back into a wish. */
const NEGATOR = /\b(?:no|not|never|nobody|nothing|none|cannot|can'?t|won'?t|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|wouldn'?t|couldn'?t|shouldn'?t|hakuna|hamna|sio|siyo|sitaki|hatutaki|siwezi|huwezi|hawezi|hatuwezi|haiwezi|haiwezekani)\b/;

/** A cue that only refuses when no other negation comes before it: "no party without jazz" wants jazz. */
const TURNED_BY_NEGATION = /^(?:without|bila|except|hate|avoid|skip|anything but|instead of)\b/;

const CLAUSE_END = /[.,;:!?\n]|\bbut\b|\blakini\b/;

/**
 * Whether the words around a cue make it something other than a clear refusal ("can't say no to
 * sushi", "don't skip the comedy", "is there no rooftop bar?"). Nothing is hidden then: a wrong hide
 * takes away the very thing asked for. The negation words still send the Ask to the model.
 */
function unclearRefusal(phrase: string, before: string, after: string): boolean {
  const head = before.split(CLAUSE_END).pop() ?? '';
  const tail = after.split(CLAUSE_END)[0] ?? '';
  if (TURNED_BY_NEGATION.test(phrase)) return NEGATOR.test(head);
  // "Say no to", "is there no", "no X without Y", "with no" after another negation.
  if (/^(?:no|not)\b/.test(phrase)) {
    if (/\b(?:say|says|said|saying|sema|kusema)\s+$/.test(head)) return true;
    if (/\b(?:is|are|was|were|isn'?t|aren'?t)\s+there\s+(?:really\s+)?$/.test(head)) return true;
    if (/\bwith\s+$/.test(head) && NEGATOR.test(head)) return true;
  }
  return /\b(?:without|bila)\b(?!\s+(?:alcohol|booze|pombe|bia|drinks?)\b)/.test(tail);
}

/** The text without the things the person said they do not want, and the tags of those things. */
function readNot(text: string, vocab: RuleVocabulary): { rest: string; avoid: string[] } {
  const all = [...vocab.tags, ...THING_WORDS];
  const tagsIn = (s: string) => all.filter((t) => t.words.some((w) => hasWord(s, w) || hasWord(s, `${w}s`))).map((t) => t.tag);
  const taken: string[] = [];
  const normal = text.replace(/[‘’]/g, "'");
  const lower = normal.toLowerCase();
  const rest = normal.replace(notPhrase(vocab), (phrase: string, at: number) => {
    if (unclearRefusal(phrase.toLowerCase(), lower.slice(0, at), lower.slice(at + phrase.length))) return phrase;
    taken.push(phrase.toLowerCase());
    return ' ';
  });
  if (!taken.length) return { rest: text, avoid: [] };
  // Named again elsewhere in the same Ask: wanted after all.
  const wanted = new Set(tagsIn(rest.toLowerCase()));
  const avoid = [...new Set(taken.flatMap(tagsIn))].filter((t) => !wanted.has(t) && !NEVER_AVOIDED.has(t));
  return { rest, avoid: avoid.slice(0, 6) };
}

/** "Food after the club" asks for food: the club is when, not what. Only when food or drink is named. */
function withoutTheNightBefore(text: string): string {
  const rest = text.replace(/\b(?:after|baada\s+ya)\s+(?:(?:the|a|our)\s+(?:club|party|disco)|club|clubbing|partying|disco|klabu|kilabu)\b/gi, ' ');
  return /\b(?:food|eat|eats|chakula|kula|drinks?|kunywa|vinywaji|breakfast|brunch|lunch|dinner|snacks?)\b/i.test(rest) ? rest : text;
}

/** Swahili and Sheng for "cheap". */
const CHEAP_SW = /\b(?:bei\s+(?:poa|nafuu|rahisi|chee|ya\s+chini)|(?:si|sio|siyo)\s+ghali)\b/i;

/**
 * The Explore words, merged into a parse whoever made it (the model does not know these fields).
 * Filters only ever get stricter; kinds and things to do are added when the parse has none. What the
 * words say they do not want is taken out of the tags, whoever put it there.
 */
export function withExploreWords(q: StructuredQuery, text: string, vocab: RuleVocabulary = DEFAULT_VOCABULARY): StructuredQuery {
  const not = readNot(text, vocab);
  const w = exploreWordsFromText(not.rest);
  const filters: AskFilters = { ...w.filters, ...q.filters };
  if (w.filters.kids) filters.kids = true;
  if (w.filters.free) filters.free = true;
  const avoid = [...new Set([...(q.avoidTags ?? []), ...not.avoid])].slice(0, 6);
  const tags = [...new Set([...q.tags, ...w.tags])].filter((t) => !avoid.includes(t)).slice(0, 6);
  const out: StructuredQuery = { ...q, tags };
  if (avoid.length) out.avoidTags = avoid;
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
  const not = readNot(withoutTheNightBefore(text), vocab);
  const lower = withoutLimitPhrases(not.rest).toLowerCase();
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
  const words = exploreWordsFromText(withoutLimitPhrases(not.rest));
  // "Chakula cha bei poa" is cheap eats. Only when food is all that is asked: a named dish keeps its own tag.
  const cheap = CHEAP_SW.test(lower) && !tags.length && !words.tags.length && categories.length === 1 && categories[0] === 'food';
  const out: StructuredQuery = {
    topic: 'going_out',
    intent: intent ?? (categories[0] === 'food' ? 'food' : categories.length ? 'venue' : undefined),
    categories,
    tags: [...new Set([...tags.map((t) => t.tag), ...words.tags, ...(cheap ? ['cheap_eats'] : [])])].slice(0, 6),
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
  if (not.avoid.length) out.avoidTags = not.avoid;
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

// ---------- Confident reads: when the rules are enough and the model is not asked ----------

/** More words than this and the Ask is long: the model reads it. */
export const CONFIDENT_MAX_WORDS = 14;

/** Small words that carry nothing to search on, in English, Swahili and Sheng. */
const FILLER = new Set(
  `the and for with from into onto our your their his her its this that these those there here
   please pls plz thanks thank you me my mine we us i im ill ive id lets let some any all
   want wanna need needs looking look find show give get got take go going come eat eating have has had
   where what which can could would should will is are was were be been am do does did
   best good great nice top popular decent awesome amazing cool lovely tasty yummy
   place places spot spots joint joints restaurant restaurants bar bars pub pubs club clubs
   near nearby around close tonight today now late live
   food foods eats dinner lunch drink drinks beer beers wine pombe bia vinywaji kunywa chakula kula mgahawa hoteli
   clubbing nightlife night out event events show shows watch ideas idea suggestions suggest recommend
   each person head
   people persons guests pax friends adults group table
   nataka tunataka naomba tafadhali nipe nitafute tafuta tupatie nipatie
   wapi kuna ya za wa na kwa katika hapa hii huu yenye ni mimi sisi tuko niko tukiwa naweza pata kupata nipate karibu
   rada mood tunatafuta natafuta kutafuta
   sehemu mahali pahali poa mzuri bora nzuri safi kubwa
   very really just also too only maybe about around like
   one two three four five six seven eight nine ten
   i'm i'd i'll i've we're we'd we'll we've you're it's that's there's here's what's let's who's where's how's`.split(/\s+/).filter(Boolean),
);

/**
 * Words that turn what follows into its opposite ("no sushi", "not in Westlands", "si pizza"). The limit
 * phrases the rules really applied ("no meat", "no alcohol", "without nuts") are taken out first; any
 * negation still left means the rules would read the opposite, so the model reads the Ask.
 */
const NEGATION = new Set(
  `no not non nope never none nothing nobody neither nor except excluding besides instead without outside away avoid skip hate
   dont don't cant can't wont won't isnt isn't arent aren't wasnt wasn't doesnt doesn't didnt didn't shouldnt shouldn't
   si sio siyo sitaki hatutaki hataki hakuna bila wala isipokuwa nje`.split(/\s+/).filter(Boolean),
);

/** Time words and clock times: what the day and time of an Ask say. Read by `whenFromText`; here they only count as understood. */
const TIME_WORDS = new RegExp(
  String.raw`\b(?:tonight|tonite|2nyt|today|tomorrow|tmrw|tomoro|kesho(?:\s+kutwa)?|keshokutwa|leo(?:\s+usiku)?|usiku(?:\s+(?:wa|huu|sana|wa manane))?|jioni|asubuhi|mchana|alasiri|arvo|mapema|machweo|magharibi|sasa(?:\s+hivi)?|saa\s+hii|saa\s+hizi|sahii|sai|right\s+now|now|` +
    String.raw`weekends?|wikendi|weekendi|wiikend|mwishoni\s+mwa\s+wiki|mwisho\s+wa\s+wiki|long\s+weekend|this\s+weekend|next\s+week|wiki\s+ijayo|` +
    String.raw`morning|afternoon|evening|night|late|early|sundowners?|sunset|daytime|day\s+time|` +
    String.raw`monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thurs?|fri|sat|sun|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili|furahiday|sato|sunde|jmosi|jpili|` +
    String.raw`this|next|on|at|by|after|before|until|till|from|around|about|noon|midnight)\b|` +
    String.raw`\b(?:at|around|by|from|till|until|saa)\s+\d{1,2}(?::\d{2})?\b|\b\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm))(?![a-z\d])`,
  'gi',
);

/**
 * A time the person typed: a clock time ("6pm", "8:30", "saa 3") or a limit word before a time ("before",
 * "after", "till", "until"). TIME_WORDS counts these as understood; that holds only when the parse set `when`.
 */
const TIME_GIVEN = /\b(?:before|after|until|till|til|by|from|at|around|saa)\s+\d{1,2}\b|\b\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm))(?![a-z\d])|\b(?:before|after|until|till|til)\s+(?:noon|midnight|late|dark|sunset|\w+day)\b/i;

/** Asks about one place or about booking it: the model reads these, never the rules alone. */
const ABOUT_ONE_PLACE = /\b(?:open(?:s|ing)?|clos(?:e|es|ed|ing)|hours|reserve|reservation|reservations|booking|book|menu|price list|phone|address|directions?|contact|reviews?|ratings?|dress ?code|parking|policy|cancel|deposit|wait ?list|available|availability|saa ngapi|inafunguliwa|inafungwa|nafasi|meza|weka|reserv(?:e|ation))\b/i;

/** Words that join two requests into one: the model reads these. */
const MIXED_REQUEST = /\b(?:then|after that|afterwards|also|plus|followed by|before that|or maybe|either|halafu|kisha|baadaye|pia|au)\b/i;

const regexCache = new WeakMap<RuleVocabulary, RegExp>();
function vocabularyWords(vocab: RuleVocabulary): RegExp {
  let re = regexCache.get(vocab);
  if (!re) {
    const phrases = [...vocab.tags.flatMap((t) => t.words), ...vocab.areas, ...Object.keys(AREA_ALIASES), ...THING_WORDS.flatMap((t) => t.words)]
      .map((p) => p.toLowerCase().trim())
      .filter((p) => p.length > 0)
      .sort((a, b) => b.length - a.length)
      .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, String.raw`[\s-]+`));
    re = new RegExp(String.raw`(?<![a-z])(?:${[...new Set(phrases)].join('|')})(?![a-z])`, 'gi');
    regexCache.set(vocab, re);
  }
  return re;
}

// Budget phrases are not here: one counts as understood only when it was read as a budget (`budgetMatch`).
const UNDERSTOOD_PHRASES: RegExp[] = [
  ...DIET_WORDS.map(([, re]) => re),
  KIDS,
  NOT_KIDS,
  OUTDOOR,
  INDOOR,
  FREE,
  DATE_IDEA,
  NEAR_ME,
  SOMETHING_TO_DO,
  WHATS_ON,
  EVENTS_WORD,
  /\b(?:for|group of|table for|we are|we're|tuko|watu|sisi|party of)\s+(?:\d{1,3}|[a-z]+)\b/i,
  /\b(?:i'?m|i am|we'?re|we are|nina miaka|tuko na miaka|aged?)\s+\d{1,2}\b/i,
  /\b\d{1,3}\s+(?:people|persons?|pax|guests|of us|watu|friends|adults)\b/i,
].map(globally);

/**
 * The words of an Ask the rules did not understand: neither a place, a thing, a day or time, a limit,
 * a budget, a party size nor a small filler word. An empty list means every word was accounted for.
 */
export function unexplainedWords(text: string, vocab: RuleVocabulary = DEFAULT_VOCABULARY): string[] {
  let t = withoutLimitPhrases(text.replace(/[‘’]/g, "'"), true).toLowerCase();
  const budget = budgetMatch(t);
  // "Niko na 500 bob" is read as a limit, but does not by itself skip the model: an Ask said that way
  // goes on to say things the model reads better than these rules.
  if (budget && !budget.have) t = t.replace(budget.phrase, ' ');
  // "outside Westlands", "nje ya Kilimani": not the outdoors and not that area, but anywhere else.
  const areaNames = [...vocab.areas, ...Object.keys(AREA_ALIASES)].map((a) => a.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (areaNames.length) {
    t = t.replace(new RegExp(String.raw`\b(?:outside|nje\s+ya|far\s+from|out\s+of)\s+(?:of\s+)?(?:the\s+)?(?=(?:${areaNames.join('|')})\b)`, 'g'), ' not ');
  }
  for (const re of UNDERSTOOD_PHRASES) t = t.replace(re, ' ');
  t = t.replace(vocabularyWords(vocab), ' ').replace(TIME_WORDS, ' ');
  // A number nothing above accounts for (a venue called "Club 1824") is not understood either.
  const numbers = (t.match(/\d+/g) ?? []).map(() => '#number');
  // A leftover "'s" means a name was taken out in front of it ("Karen's Pizza"): not understood either.
  const words = (t.match(/[\p{L}']+/gu) ?? [])
    .map((w) => (/^'s$/.test(w) ? '[name]' : w.replace(/^'+|'+$/g, '')))
    .filter((w) => w === '[name]' || NEGATION.has(w) || (w.length >= 3 && !FILLER.has(w) && !/^(?:ll|ve|re)$/.test(w)));
  return [...words, ...numbers];
}

/**
 * Whether the rules read this Ask well enough that the model is not needed. Conservative on purpose:
 * all of these must hold, and any doubt sends the Ask to the model.
 *
 * - there is something to search on: a tag, a category, a kind of thing or a filter (an area alone is not enough);
 * - no significant word is left unexplained (a venue's name, "romantic", "cheap", "quiet" all are);
 * - it is not about one place (opening hours, a booking, a menu) and not two requests in one (then, also, plus);
 * - it is short (CONFIDENT_MAX_WORDS, 14 words or fewer), names one category at most, and no more than two tags;
 * - a clock time or a "before / after / till / until" time counts only when the parse set the time from it.
 *
 * Limits typed into the Ask (diet, allergy, no alcohol, age, budget) are read by the rules whoever
 * parses, so they do not make an Ask less confident.
 */
export function confidentRead(text: string, q: StructuredQuery, vocab: RuleVocabulary = DEFAULT_VOCABULARY): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > CONFIDENT_MAX_WORDS) return false;
  if (q.topic !== 'going_out' || q.venueName || q.clarify) return false;
  const somethingToSearch = q.tags.length > 0 || q.categories.length > 0 || (q.kinds?.length ?? 0) > 0 || (q.thingKinds?.length ?? 0) > 0 || Object.keys(q.filters ?? {}).length > 0;
  if (!somethingToSearch) return false;
  if (q.categories.length > 1 || q.tags.length > 2) return false;
  if (ABOUT_ONE_PLACE.test(text) || MIXED_REQUEST.test(text)) return false;
  if (!q.when && TIME_GIVEN.test(text)) return false;
  return unexplainedWords(text, vocab).length === 0;
}
