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
import { ageSaid, allergySaid, withoutAllergyWords, withoutChildSayings, withoutWalkHome } from '../guardrails/said.js';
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

const NO_ALCOHOL = /\b(no[ -]alcohol|zero[ -]alcohol|alcohol[ -]free|non[ -]?alcoholic|(?:without|no|bila|hakuna|zero)\s+(?:alcohol|booze|pombe|drinks?)|sober|teetotal(?:ler)?|dry night|mocktails? only|only mocktails?|(?:i|we) (?:don'?t|do not|never) drink|not drinking|no drinking|none of us drinks?|nobody drinks|no one drinks|non[ -]?drinkers?|sitaki pombe|mbali na pombe|sinywi|sikunywi|hatunywi|sitakunywi|sitakunywa)\b/i;

const NUM = String.raw`(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)(?![\d.,]\d)(?!\d)`;
const NOT_MONEY = String.raw`(?!\s*(?:people|persons?|guests?|pax|watu|seats?|capacity|m\b|metres?|meters?|km|kms|kilometres?|min|mins|minutes?|hrs?|hours?|years?|yrs?|%))`;
const SUFFIX = String.raw`(?:\s*(k|thao|thou|bob|\/=)\b)?`;
/**
 * Money cues that are always a budget ("under 1,500", "chini ya 2000", "budget: 2000", "no more
 * than 2000"), and cues that are a budget only with a money word ("up to KSh 2,000", "max 1.5k",
 * "1500 max each"): "up to 80" and "max 200 capacity" are not money.
 */
const BUDGET_SURE = new RegExp(String.raw`\b(?:under|below|less than|budget(?:\s+(?:of|ni|is|ya|yangu|yetu|yangu ni|yetu ni|ni ya))?\s*:?|(?:no|not)\s+more\s+than|chini ya|isizidi|si zaidi ya)\s*(?:ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}`, 'i');
const BUDGET_CUED = new RegExp(String.raw`\b(?:up to|max(?:imum)?|within|at most|tops)\s*(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}${NOT_MONEY}(\s*(?:each|per person|a head|pp|kila mtu))?`, 'i');
const BUDGET_TRAILING = new RegExp(String.raw`(ksh\.?|kes|sh\.?)?\s*${NUM}${SUFFIX}\s*(?:max(?:imum)?|tops|at most)\b${NOT_MONEY}`, 'i');

/** "Niko na 500 bob", "I have 1,000 shillings": what somebody has, with a money word. */
const BUDGET_HAVE = new RegExp(String.raw`\b(?:niko na|nko na|nina|tuko na|tuna|i have|i've got|i only have|we have)\s+(?:(?:kama|only|just|about)\s+)?(ksh\.?|kes|sh\.?|shilingi)?\s*${NUM}${SUFFIX}(\s*(?:shillings?|shilingi)\b)?${NOT_MONEY}`, 'i');
const SW_DIGIT: Record<string, number> = { moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, saba: 7, nane: 8, tisa: 9, kumi: 10 };
/** "Mia tano" is 500 and "elfu mbili" 2,000, with nothing that says it is people, metres or "more than". */
const SW_MONEY = new RegExp(String.raw`(?<!\b(?:watu|wageni|mita|zaidi ya|juu ya|kuanzia)\s)\b(?:(elfu|ngiri|thao)|mia|soo)\s+(${Object.keys(SW_DIGIT).join('|')})\b(?:\s+na\s+(?:mia|soo)\s+(${Object.keys(SW_DIGIT).join('|')})\b)?(?!\s+(?:na|watu|mita)\b)`, 'i');

function money(n: string, suffix: string | undefined): number | undefined {
  let v = Number(n.replace(/[,\s]/g, ''));
  if (suffix && /^(k|thao|thou)$/i.test(suffix)) v *= 1000;
  if (!Number.isFinite(v) || v < 50) return undefined; // "under 5" is not a budget in shillings
  return Math.round(v);
}

/**
 * The budget phrase that was read as a budget, and its value; nothing when no phrase gave a budget. `loose`: what
 * somebody has, or a sum in Swahili words. It limits the picks, and does not make the Ask one the rules read alone.
 */
function budgetMatch(text: string): { kes: number; phrase: string; loose?: true } | undefined {
  const found = (m: RegExpExecArray, n: string, suffix: string | undefined) => {
    const kes = money(n, suffix);
    return kes === undefined ? undefined : { kes, phrase: m[0] };
  };
  const sure = BUDGET_SURE.exec(text);
  if (sure) return found(sure, sure[1]!, sure[2]);
  const have = BUDGET_HAVE.exec(text);
  if (have && (have[1] || have[3] || have[4])) {
    const f = found(have, have[2]!, have[3]);
    return f && { ...f, loose: true };
  }
  const sw = SW_MONEY.exec(text);
  if (sw) return { kes: SW_DIGIT[sw[2]!.toLowerCase()]! * (sw[1] ? 1000 : 100) + (sw[3] ? SW_DIGIT[sw[3].toLowerCase()]! * 100 : 0), phrase: sw[0], loose: true };
  const cued = BUDGET_CUED.exec(text);
  if (cued && (cued[1] || cued[3] || cued[4])) return found(cued, cued[2]!, cued[3]);
  const trailing = BUDGET_TRAILING.exec(text);
  if (trailing && (trailing[1] || trailing[3] || /\b(?:each|per person|a head|budget|bob|ksh|kes)\b/i.test(text))) return found(trailing, trailing[2]!, trailing[3]);
  return undefined;
}

export function budgetFromText(text: string): number | undefined {
  return budgetMatch(text)?.kes;
}

/** An age under 18 the words can mean: "I'm 17", "niko na miaka 16", "one of us is 15" (guardrails/said.ts). */
export function ageFromText(text: string): number | undefined {
  return ageSaid(text).years;
}

export function dietsFromText(text: string): Diet[] {
  // "not vegan", "non vegetarian", "si vegan" are not diets.
  const t = text.replace(/\b(?:not|non|si|sio)[\s-]+(?:a\s+)?(vegan|vegetarian|veggie|halal|kosher)\b/gi, ' ');
  return DIET_WORDS.filter(([, re]) => re.test(t)).map(([d]) => d);
}

/** The allergies the words name, in English, Swahili and Sheng (guardrails/said.ts). */
export function allergiesFromText(text: string): string[] {
  return allergySaid(text).allergens;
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
  const all = withoutWalkHome(withoutChildSayings(withoutAllergyWords(text)));
  return (kidsStayHome(all) ? all.replace(KIDS_AT_HOME, ' ') : NOT_KIDS.test(all) ? all.replace(NOT_KIDS, ' ') : all)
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

export function partySizeFromText(text: string): number | undefined {
  const m = /\b(?:for|group of|table for|party of|we are|we're|tuko|watu|tukiwa)\s+(\d{1,3})\b(?!\s*-?\s*(?:years?|yrs?|miaka|minutes?|mins?|hours?|hrs?|days?|weeks?|months?)\b)/i.exec(text.replace(/[‘’]/g, "'")) ?? /\b(\d{1,3})\s+(?:people|pax|guests|of us|watu)\b/i.exec(text);
  const n = m ? Number(m[1]) : NaN;
  // "We are 16" can be an age: then it is held as one, and is not a number of people as well.
  const age = ageSaid(text);
  if (age.unsure && age.years === n) return undefined;
  if (Number.isInteger(n) && n > 0 && n <= 500) return n;
  // "four of us", "table for six", "tuko wanne", "sisi watano".
  const w =
    new RegExp(`\\b(${NUMBER_WORD})\\s+(?:of us|people|guests|pax|friends|adults)\\b`, 'i').exec(text) ??
    new RegExp(`\\b(?:table for|group of|party of|we are|we're|tuko|sisi|watu|tukiwa)\\s+(${NUMBER_WORD})\\b`, 'i').exec(text);
  return w ? NUMBER_WORDS[w[1]!.toLowerCase()] : undefined;
}

// ---------- Explore words: kids, outdoors, free, date idea, things to do ----------

const KIDS = /\b(kids?|children|child|toddlers?|little ones|watoto|mtoto|watoi|mtoi|kid[ -]friendly|child[ -]friendly|family[ -]friendly)\b/i;
const NOT_KIDS =
  /\b(?:no|without|minus|bila|hakuna|sitaki)\s+(?:(?:the|my|our|any|ya)\s+)*(?:kids?|children|little ones|watoto|watoi)\b|\badults?[ -]only\b|\b(?:kid|child)[ -]free\b|\b(?:kids|children|little ones)\s+(?:are|will|is|were)?\s*(?:not|n't|aren'?t|won'?t|never)\s+(?:be\s+)?(?:coming|joining|there|around|invited|with (?:me|us))\b|\b(?:kids|children)\s+(?:are|is)\s+(?:all\s+|now\s+)*(?:grown|adults?|over 18|(?:at|in) (?:uni\w*|campus|college))\b|\b(?:grown[ -]?up|adult|grown)\s+(?:kids|children)\b|\b(?:watoto|watoi)\s+(?:\w+\s+)?(?:hawaji|hawakuji|hawatakuja|hawako nasi|hawako nami)\b/i;

/** Who a child stays with: a named sitter or relative, never "me" or "us". */
const MINDER = String.raw`(?:nann(?:y|ies)|baby ?sitters?|sitter|child ?minder|grand(?:ma|mother|parents|pa|father|dad)|gran|granny|nana|mums?|moms?|mother|dad|father|parents|aunt\w*|uncle|sister|brother|cousins?|in[ -]laws|neighbou?rs?|husband|wife|ex|shosho|shosh|cucu|guka|nyanya|babu|bibi|mama|baba|yaya|dada|shangazi|househelp|house help)`;
/** Where a child stays behind. */
const AT_HOME = String.raw`(?:(?:back |still |safe |safely )*(?:at |in |back at |kwa )?(?:home|nyumbani|school|shuleni|shule|bed|daycare|boarding school)|(?:at |with |na |kwa )(?:the |my |our |their |his |her |a )*${MINDER}(?:'s)?)`;
/**
 * "My kids are at home", "watoto wako nyumbani", "I left the kids with their gran": they do not come along.
 * It needs the home, the school or somebody who minds them: "the kids are with us" and "with my kids at 6" come along.
 */
const KIDS_AT_HOME = new RegExp(
  String.raw`\b(?:(?:the |my |our |his |her )?(?:kids?|children|child|toddlers?|little ones|son|daughter|baby|watoto|mtoto|watoi|mtoi)(?: (?:wangu|wetu|yangu))?\s+(?:(?:(?:is|are|will be|stay(?:s|ing)?|wako|yuko|ako|wamebaki|amebaki|wanabaki|remain|sleep\w*)\s+)+${AT_HOME}|(?:(?:is|are|will be|wako|yuko)\s+)*(?:asleep|sleeping|in bed|wamelala|amelala)(?!\s+(?:in the car|here|next to|over|with|on (?:me|us))))|` +
    String.raw`(?:left|leaving|leave|leaves|dropped|dropping|got|have|with) (?:the |my |our )?(?:kids|children|baby|little ones) (?:behind|(?:off )?${AT_HOME})|(?:left|leaving|leave|dropped) (?:the |my |our )?(?:kids|children|baby|little ones) with (?!me\b|us\b|you\b)\w+|` +
    String.raw`(?:away|break|night off|escape|free|rest) from (?:the |my |our )?(?:kids|children|little ones)|(?:have|got|with) (?:a |the )?(?:babysitter|sitter|nanny)(?: (?:for|with) (?:the |my |our )?(?:kids|children|baby|little ones))?|nime(?:acha|wacha) watoto(?: nyumbani| na \w+)?)(?![a-z])`,
  'gi',
);
/** "... and they are coming too": then they do. */
const THEY_COME = /\b(?:they(?:'re| are| will|'ll)?|wote|all of us) (?:all |also |both )?(?:coming|come|joining|join|wanakuja)\b|\b(?:but|and|then|lakini) (?:are |will be |wanakuja )?(?:coming|joining|wanakuja)\b/i;

/** Do the words say the children stay behind, and name no others who come along? */
export function kidsStayHome(text: string): boolean {
  const rest = text.replace(KIDS_AT_HOME, ' ');
  return rest !== text && !THEY_COME.test(rest) && !(KIDS.test(rest) && !NOT_KIDS.test(rest));
}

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

export function kidsFromText(words: string): boolean {
  const text = withoutChildSayings(words);
  return KIDS.test(text) && !NOT_KIDS.test(text) && !kidsStayHome(text);
}

/** Do the words themselves name a bar, a club or drinks that are wanted? Beside "with my kids" the parse reads a family day only. */
export function namesBars(text: string): boolean {
  const { rest, avoid } = refusedFromText(text);
  const night = withoutLimitPhrases(rest).toLowerCase().replace(NOT_NIGHTLIFE, ' ');
  return (!avoid.includes('drinks') && DRINKS_WORDS.test(night)) || (!avoid.includes('nightlife') && NIGHTLIFE_WORDS.test(night));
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

/** `wanted`: the Ask without what it refuses ("not a museum"), when the caller has read that already. */
export function exploreWordsFromText(text: string, wanted = refusedFromText(text).rest): ExploreWords {
  // "Walk-in" is how you book, and a car park is not a park.
  const lower = withoutWalkHome(wanted.toLowerCase()).replace(/\bwalk[ -]ins?\b|\bwalking distance\b|\bcar park\b/g, ' ');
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
  // Somebody's walk home is no wish for a walk, whoever read it.
  const walksHome = withoutWalkHome(text) !== text && !w.tags.includes('walk');
  const tags = [...new Set([...q.tags.filter((t) => !(walksHome && t === 'walk')), ...w.tags])].slice(0, 6);
  const out: StructuredQuery = { ...q, tags };
  // A model that missed the "no" is put right: what is refused is never what is asked for.
  const avoid = [...new Set([...(q.avoid ?? []), ...refusedFromText(text).avoid])].slice(0, 12);
  if (avoid.length) {
    out.avoid = avoid;
    out.categories = q.categories.filter((c) => !avoid.includes(c));
    out.tags = tags.filter((t) => !avoid.includes(t));
  }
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

/** Plain words for a bar and for a club, one or many. With no model these are all that asks for one. */
const DRINKS_WORDS =
  /\b(?:bars?|drinks?|pubs?|beers?|wines?|whisk(?:e)?ys?|gin|vodka|rum|tequila|brewery|breweries|taprooms?|taverns?|pombe|bia|vinywaji|kunywa|mtungi)\b/;
const NIGHTLIFE_WORDS = /\b(?:clubs?|clubbing|night ?clubs?|nights? out|nightlife|klabu|kilabu|disco|lounges?|shisha|hookah|dancing|djs?)\b/;
/** The same words where they name something else. */
const NOT_NIGHTLIFE =
  /\b(?:juice|smoothie|milkshake|salad|sushi|snack|coffee|espresso|dessert|noodle)[ -]bars?\b|\b(?:book|golf|country|sports|chess|running|kids'?|youth) clubs?\b|\b(?:airport|business) lounges?\b|\bdancing (?:class(?:es)?|lessons?|school)\b|\b(?:soft|hot|cold|fresh) drinks?\b/g;

const NIGHT_CATEGORIES: readonly string[] = ['drinks', 'nightlife'];
/** Words that name a night out, a show or a match: a bar that has it is an answer, not a default. */
const NIGHT_WORDS = new Set<string>([...NIGHT_CATEGORIES, 'views_and_sundowners', ...DEFAULT_TAGS.filter((t) => t.category === 'events' || NIGHT_CATEGORIES.includes(t.category)).map((t) => t.tag)]);

// ---------- Refusals: "no bars", "not a club", "anything but sushi" ----------

/** The words that refuse what comes straight after them, in English and Swahili. "Not just bars" and "nothing but bars" refuse nothing. */
const REFUSES = new RegExp(
  String.raw`(?<![\p{L}'])(?<!\b(?:why|whether or)\s)(?:` +
    String.raw`(?:any|every)(?:thing|where|one|\s+(?:place|where|spot))?\s+but|(?:some(?:thing|where)|all)\s+but|` +
    String.raw`(?:instead|sick|tired)\s+of|away\s+from|(?:rather|other)\s+than|(?:apart|aside)\s+from|badala\s+ya|mbali\s+na|` +
    String.raw`no|not|non|never|neither|nor|without|except(?:\s+for)?|excluding|besides?|minus|avoid(?:ing)?|skip(?:ping)?|hates?|` +
    String.raw`nobody|no\s+one|none\s+of\s+us|(?:do|does|did|is|are|was|ca|wo|would|should)n'?t|cannot|` +
    String.raw`bila|si|sio|siyo|sitaki|hatutaki|hataki|hakuna|isipokuwa|wala)(?![\p{L}'])`,
  'giu',
);
/** Small words that may stand between the refusal and the kind of place ("not in the mood for a", "don't want to go to"). */
const REFUSAL_GAP =
  /(?:[\s-]+(?:a|an|the|any|some|another|more|other|to|in|at|into|for|of|on|go|going|come|be|been|want|wants|wanna|need|like|likes|love|feel|feeling|big|fan|keen|mood|really|visit|do|kwa|kwenda|ya|loud|noisy|rowdy|crowded|smoky|sports?|local|strip)(?![\p{L}']))*[\s-]+/iuy;
/** What carries a refusal on to the next kind: "bars or clubs", "bars, pubs and clubs". */
const REFUSAL_JOIN = /\s*(?:(,?\s*(?:or|nor|au|wala)(?=\s)|\/)|(,?\s*(?:and|na)(?=\s)|&)|(,))/iuy;
const JOIN_GAP = /(?:\s+(?:no|not|a|an|the|any|in|at|to)(?![\p{L}']))*\s*/iuy;

/** Words for a bar and for a club as places, not as what is drunk or done there. */
const BAR_PLACE = /\b(?:bars?|pubs?|brewery|breweries|taprooms?|taverns?)\b/;
const CLUB_PLACE = /\b(?:clubs?|night ?clubs?|klabu|kilabu|disco|lounges?)\b/;
const FOOD_WORDS = /\b(?:eat|food|restaurants?|dinner|lunch|chakula|kula|mgahawa|hoteli)\b/;
const EVENTS_PLAIN = /\b(?:events?|matukio|tukio)\b/;
const HOTELS = /\b(?:hotels?|resorts?|lodges?)\b/;
/** Tags that say who comes or what it is like, not a kind of place: refusing one asks for nothing and rules nothing out. */
const NOT_A_KIND: readonly string[] = ['kids', 'work_friendly', 'cheap_eats', 'date_idea'];
/** A night out on no named kind of place. */
const NIGHT_OUT = /\b(?:nights? out|nightlife)\b/;

interface RefusedKind {
  /** The categories and tags it rules out; none for "juice bars". */
  words: string[];
  family: 'night' | 'food' | 'other';
  /** A bar or a club named as a place. */
  place?: boolean;
}

const kindsCache = new WeakMap<readonly TagWord[], { at: RegExp; of: (phrase: string) => RefusedKind }>();
function kindWords(tags: readonly TagWord[]) {
  let hit = kindsCache.get(tags);
  if (hit) return hit;
  const byPhrase = new Map<string, RefusedKind>();
  const add = (phrase: string, kind: RefusedKind) => {
    const key = phrase.toLowerCase().trim().replace(/[\s-]+/g, ' ');
    if (key && !byPhrase.has(key)) byPhrase.set(key, kind);
  };
  for (const t of tags) for (const w of t.words) add(w, { words: NOT_A_KIND.includes(t.tag) ? [] : [t.tag], family: t.category === 'food' ? 'food' : 'other' });
  for (const t of THING_WORDS) for (const w of t.words) add(w, { words: [t.tag], family: 'other' });
  const phrases = [...byPhrase.keys()]
    .sort((a, b) => b.length - a.length)
    .map((k) => `${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, String.raw`[\s-]+`)}s?`);
  const plain = [NOT_NIGHTLIFE, DRINKS_WORDS, NIGHTLIFE_WORDS, FOOD_WORDS, EVENTS_PLAIN, HOTELS].map((re) => `(?:${re.source})`);
  const at = new RegExp(`(?:${[plain[0], ...phrases, ...plain.slice(1)].join('|')})(?![\\p{L}'])`, 'iuy');
  const whole = (re: RegExp, p: string) => new RegExp(`^(?:${re.source})$`).test(p);
  const of = (raw: string): RefusedKind => {
    const p = raw.toLowerCase().replace(/[\s-]+/g, ' ');
    if (whole(NOT_NIGHTLIFE, p)) return { words: [], family: 'other' };
    const known = byPhrase.get(p) ?? byPhrase.get(p.replace(/s$/, ''));
    if (known) return known;
    if (whole(DRINKS_WORDS, p)) return { words: ['drinks'], family: 'night', place: BAR_PLACE.test(p) };
    if (whole(NIGHTLIFE_WORDS, p)) return { words: ['nightlife'], family: 'night', place: CLUB_PLACE.test(p) };
    if (whole(FOOD_WORDS, p)) return { words: ['food'], family: 'food' };
    if (whole(HOTELS, p)) return { words: ['hospitality'], family: 'other' };
    return { words: ['events'], family: 'other' };
  };
  hit = { at, of };
  kindsCache.set(tags, hit);
  return hit;
}

function matchAt(re: RegExp, text: string, pos: number): RegExpExecArray | null {
  re.lastIndex = pos;
  return re.exec(text);
}

/**
 * The kinds of place an Ask refuses, and the Ask with those words taken out, so that "dinner, no bars"
 * reads as dinner. A kind the rest of the Ask still names is not refused ("a bar, not a loud bar").
 */
export function refusedFromText(text: string, tags: readonly TagWord[] = DEFAULT_TAGS): { rest: string; avoid: string[] } {
  const t = text.replace(/[‘’]/g, "'");
  const { at, of } = kindWords(tags);
  /** One kind with the kinds that describe it: "sushi restaurants" refuses sushi, "rooftop bars" both. */
  const kindAt = (pos: number): { end: number; kinds: RefusedKind[] } | undefined => {
    const kinds: RefusedKind[] = [];
    let end = pos;
    for (let m = matchAt(at, t, pos); m; ) {
      const k = of(m[0]);
      end = m.index + m[0].length;
      if (!(kinds.length && k.words[0] === 'food')) kinds.push(k);
      const gap = matchAt(/[\s-]+/y, t, end);
      m = gap ? matchAt(at, t, end + gap[0].length) : null;
    }
    return kinds.length ? { end, kinds } : undefined;
  };

  const refused: RefusedKind[] = [];
  const cuts: [number, number][] = [];
  for (const m of t.matchAll(REFUSES)) {
    const from = m.index;
    if (cuts.length && from < cuts[cuts.length - 1]![1]) continue;
    const gap = matchAt(REFUSAL_GAP, t, from + m[0].length);
    const first = gap && kindAt(gap.index + gap[0].length);
    if (!first) continue;
    let end = first.end;
    const kinds = [...first.kinds];
    const family = first.kinds.at(-1)!.family;
    // After a comma the next kind may be what is wanted ("no sushi, pizza please"): it waits for an "or", or for a list that had begun.
    const waiting: RefusedKind[] = [];
    let waitingEnd = end;
    for (let j = matchAt(REFUSAL_JOIN, t, waitingEnd); j; j = matchAt(REFUSAL_JOIN, t, waitingEnd)) {
      const pos = j.index + j[0].length;
      const next = kindAt(pos + (matchAt(JOIN_GAP, t, pos)?.[0].length ?? 0));
      if (!next || (!j[1] && next.kinds.at(-1)!.family !== family)) break;
      waitingEnd = next.end;
      waiting.push(...next.kinds);
      if (j[3]) continue;
      kinds.push(...waiting.splice(0));
      end = waitingEnd;
    }
    if (waiting.length && family === 'night' && /\p{L}/u.test(t.slice(0, from))) {
      kinds.push(...waiting);
      end = waitingEnd;
    }
    refused.push(...kinds);
    cuts.push([from, end]);
  }
  if (!cuts.length) return { rest: text, avoid: [] };

  let rest = t;
  for (const [a, b] of [...cuts].reverse()) rest = `${rest.slice(0, a)} ${rest.slice(b)}`;
  const lower = rest.toLowerCase();
  const night = lower.replace(NOT_NIGHTLIFE, ' ');
  const asked = tags.filter((x) => x.words.some((w) => hasWord(lower, w)));
  const askedCategory = (c: Category) => asked.some((x) => x.category === c);
  // "Dinner with wine, no bars" still refuses bars: only a bar named as a place takes it back.
  const named = (word: string, place: RegExp, any: RegExp) => {
    const asPlace = refused.some((k) => k.place && k.words.includes(word));
    return asPlace ? place.test(night) : any.test(night) || askedCategory(word as Category);
  };
  const stillAsked = (word: string): boolean => {
    if (word === 'drinks') return named(word, BAR_PLACE, DRINKS_WORDS);
    if (word === 'nightlife') return named(word, CLUB_PLACE, NIGHTLIFE_WORDS);
    if (word === 'food') return FOOD_WORDS.test(lower) || askedCategory('food');
    if (word === 'events') return EVENTS_PLAIN.test(lower);
    if (word === 'hospitality') return HOTELS.test(lower);
    return asked.some((x) => x.tag === word) || THING_WORDS.some((x) => x.tag === word && x.words.some((w) => hasWord(lower, w)));
  };
  return { rest, avoid: [...new Set(refused.flatMap((k) => k.words))].filter((w) => !stillAsked(w)).slice(0, 12) };
}

/** What `isRefused` looks at: a place, an event or a thing to do, from our list or from the web. */
export interface RefusalTarget {
  kind: 'place' | 'event' | 'activity';
  title: string;
  category?: string;
  subcategory?: string;
  tags?: readonly string[];
}

/** Is this of a kind the Ask refuses (`avoid`)? A wine bar filed under stays is a bar. */
export function isRefused(x: RefusalTarget, avoid: readonly string[] | undefined): boolean {
  if (!avoid?.length) return false;
  const plain = (w: string) => w.toLowerCase().replace(/[_-]+/g, ' ');
  const type = plain(x.subcategory ?? '').replace(NOT_NIGHTLIFE, ' ');
  const about = [x.title, x.subcategory ?? '', ...(x.tags ?? [])].map(plain).join(' | ');
  return avoid.some((w) => {
    if (w === 'events') return x.kind === 'event';
    if (x.category === w) return true;
    if (w === 'drinks') return BAR_PLACE.test(type);
    if (w === 'nightlife') return CLUB_PLACE.test(type);
    if (w === 'food' || w === 'hospitality') return false;
    return hasWord(about, plain(w)) || hasWord(about, `${plain(w)}s`);
  });
}

/**
 * Were bars and clubs asked for: by the Ask's own words, or by what its plan is for? Someone who says
 * "no bars" gets clubs only when they name them (or their plan is a night out), whatever else they ask.
 */
export function wantsNightlife(words: readonly string[], avoid: readonly string[] = [], planNight = false): boolean {
  if (avoid.includes('drinks')) return !avoid.includes('nightlife') && (planNight || words.includes('nightlife'));
  return planNight || asksNightlife(words);
}

/**
 * Did the Ask's own words (categories, tags, thing kinds) ask for bars, clubs or something they put on?
 * If not, none is offered (the founder's rule, packages/ranking engine/nightlife.ts).
 */
export function asksNightlife(words: readonly string[]): boolean {
  return words.some((w) => NIGHT_WORDS.has(w));
}

/**
 * A StructuredQuery from the words alone. Never off-topic or a clarify: the caller has already
 * passed the unsafe backstop, and a rules answer is a best effort shown with a plain note.
 */
export function ruleParse(text: string, vocab: RuleVocabulary = DEFAULT_VOCABULARY): StructuredQuery {
  // What the person refuses ("no bars") is taken out first: the rest says what they want.
  const { rest, avoid } = refusedFromText(text, vocab.tags);
  const lower = withoutLimitPhrases(rest).toLowerCase();
  const tags = vocab.tags.filter((t) => t.words.some((w) => hasWord(lower, w)));
  const area = areaFromText(lower, vocab);
  // Events sit in their own category (a jazz night can be "nightlife" or "food"), so a tag that
  // finds events is not narrowed by a category guess: the tag is the match.
  const categories = [...new Set(tags.filter((t) => t.intent !== 'event' && t.intent !== 'business_event').map((t) => t.category))].filter((c) => !avoid.includes(c));
  const intent: Intent | undefined = tags.find((t) => t.intent === 'event')?.intent ?? tags[0]?.intent ?? (/\b(event|events|what's on|whats on)\b/.test(lower) ? 'event' : undefined);
  if (!categories.length) {
    const night = lower.replace(NOT_NIGHTLIFE, ' ');
    // "A night out, no clubs" is a night out in bars.
    const noClubs = avoid.includes('nightlife');
    if (!avoid.includes('drinks') && (DRINKS_WORDS.test(night) || (noClubs && NIGHT_OUT.test(night)))) categories.push('drinks');
    if (!noClubs && NIGHTLIFE_WORDS.test(night)) categories.push('nightlife');
    if (categories.length) {
      // Asked for: bars, clubs or both.
    } else if (!avoid.includes('food') && /\b(eat|food|restaurant|dinner|lunch|chakula|kula|mgahawa|hoteli)\b/.test(lower)) categories.push('food');
  }
  // The Explore words: things to do, "with kids", outdoors, free, a date idea, "near me".
  const words = exploreWordsFromText(withoutLimitPhrases(text), withoutLimitPhrases(rest));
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
  if (avoid.length) out.avoid = avoid;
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
 * request, a kind of thing ("something to do", "what's on", a museum), a filter (with kids,
 * outdoors, free) or something refused ("anything but clubs").
 */
export function searchable(q: StructuredQuery): boolean {
  return (
    q.tags.length > 0 ||
    Boolean(q.venueName) ||
    q.categories.length > 0 ||
    Boolean(q.area) ||
    (q.kinds?.length ?? 0) > 0 ||
    (q.thingKinds?.length ?? 0) > 0 ||
    (q.avoid?.length ?? 0) > 0 ||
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
   nightclub nightclubs nights near nearby around close tonight today now late live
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

const globally = (re: RegExp) => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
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
  if (budget && !budget.loose) t = t.replace(budget.phrase, ' ');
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
