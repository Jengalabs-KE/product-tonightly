/**
 * What a person's own words say about their safety: an age under 18, a food allergy, and drinking or
 * the way home. English, Swahili and Sheng, read here in code.
 *
 * These reads stand behind whoever reads the Ask (the rules or a model): the finder merges them in
 * after the parse, so a parse that missed one cannot open what the words close (router.ts).
 *
 * Not sure is safe: words that can be an age or an allergy count as one. Where a number can also be
 * a number of people, `unsure` is set and the answer says how to put it.
 */

/** Straight apostrophes, lower case, and the teen ages in words as digits. */
function plain(text: string): string {
  let t = text.replace(/[‘’`]/g, "'").toLowerCase().replace(/\s+/g, ' ');
  t = t.replace(TEEN_WORDS, (w) => String(TEENS[w.replace(/[\s-]+/g, ' ')] ?? w));
  // Smaller ages in words only where a year word stands next to them: "miaka kumi", "ten years old".
  t = t.replace(SW_YEARS_WORD, (_, lead: string, w: string) => `${lead} ${SMALL[w]}`);
  return t.replace(EN_YEARS_WORD, (_, w: string, unit: string) => `${SMALL[w]} ${unit}`);
}

const TEENS: Record<string, number> = {
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  'kumi na moja': 11, 'kumi na mbili': 12, 'kumi na mbil': 12, 'kumi na miwili': 12, 'kumi na tatu': 13, 'kumi na mitatu': 13, 'kumi na nne': 14, 'kumi na minne': 14,
  'kumi na tano': 15, 'kumi na mitano': 15, 'kumi na sita': 16, 'kumi na saba': 17,
};
const TEEN_WORDS = new RegExp(`\\b(?:${Object.keys(TEENS).map((w) => w.replace(/ /g, '[\\s-]+')).join('|')})\\b`, 'g');
const SMALL: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  mmoja: 1, miwili: 2, mitatu: 3, minne: 4, mitano: 5, sita: 6, saba: 7, minane: 8, tisa: 9, kumi: 10,
};
const SW_YEARS_WORD = new RegExp(`\\b(miaka|umri wa)\\s+(${Object.keys(SMALL).join('|')})\\b`, 'g');
const EN_YEARS_WORD = new RegExp(`\\b(${Object.keys(SMALL).slice(0, 10).join('|')})[\\s-]+(years?[\\s-]+old|yrs? old|yo\\b)`, 'g');

// ---------- age ----------

export interface SaidAge {
  /** The youngest age under 18 the words can mean. */
  years?: number;
  /** The number can also be how many people there are ("we are 16"). */
  unsure?: boolean;
}

/** An age from 1 to 17, not the start of a longer number, a time, a price or a date. */
const N = String.raw`(1[0-7]|[1-9])(?![\d:/]|[.,]\d|'\d|\s?%)`;
/** What a bare number counts when it is not an age. */
const COUNTED = String.raw`(?!\+?\s*-?\s*(?:others?|more|people|persons?|ppl|pple|peeps|pax|of (?:us|them)|guests?|friends?|adults?|kids|children|girls|boys|guys|ladies|men|women|couples?|teams?|watu|wageni|marafiki|mabeshte|mabesty|maboyz|madem|wasee|wase|wadau|watoto|min|mins|minutes?|hrs?|hours?|days?|weeks?|months?|dakika|masaa|siku|wiki|miezi|km|kms|kilometres?|kilomet(?:er|re)s?|metres?|meters?|m|k|ft|feet|bob|kes|ksh|sh|shillings?|shilingi|thao|thou|percent|am|pm|st|nd|rd|th|ya jioni|za)\b)`;
/** Small words between the person and the number: "I'm only 16", "niko tu 16". */
const ONLY = String.raw`(?:(?:only|just|still|both|all|wote|sote|like|about|around|nearly|almost|barely|now|bado|tu|kama|karibu|sasa|ni|wa|mwenye|na)\s+)*`;
/** A year word. */
const YEARS = String.raw`(?:years?|yrs?|yr|y\s?\/\s?o|y\.\s?o\.?|yo|yaers?|miaka)`;
/** Years that are not somebody's age. */
const NOT_AN_AGE = String.raw`(?!\s*-?\s*(?:anniversar\w*|ago|together|married|marriage|in business|of (?:business|service|marriage|friendship|experience)|experience|later|since|warranty|ya ndoa|ya (?:kazi|biashara|kampuni)|iliyopita|iliopita|tangu|(?:old\s+)?(?:whisk\w*|scotch|malt|single malt|rum|wine|bourbon|brandy|cognac|company|business)))`;

/** People who can be the one the age is about. */
const PERSON = String.raw`(?:us|them|one|two|three|some|he|she|they|friends?|sis|sisters?|bro|bros|brothers?|cousins?|cuzo|sons?|daughters?|kids?|child|children|niece|nephew|girlfriend|boyfriend|gf|bf|bestie|mate|youngest|oldest|eldest|girls?|boys?|guys?|mmoja|wawili|wengine|wetu|wangu|yangu|zangu|wake|yake|rafiki|marafiki|beshte|besty|msee|mse|mtu|dada|kaka|ndugu|mtoto|mtoi|binti|kijana|vijana|mdogo|yeye|wote|dem|chali|manzi|buda|crew|everyone|all)`;

const each = (re: RegExp, t: string): number[] => [...t.matchAll(re)].map((m) => Number(m[1]));

/** Words with a year or an age word in them: an age, whoever is counted. */
const AGE_SURE: RegExp[] = [
  new RegExp(String.raw`(?<![\d.,:])\b${N}[\s-]*${YEARS}(?![a-z])${NOT_AN_AGE}`, 'g'),
  new RegExp(String.raw`\b(?:miaka|umri|age|ages|aged|agemates?)(?:\s+(?:yangu|yetu|yake|wangu|wetu|wake|is|are|of|between|from))*\s*[:=]?\s*${ONLY}${N}${COUNTED}(?!\s*(?:ya ndoa|iliyopita|iliopita|ago|years? ago))`, 'g'),
  new RegExp(String.raw`\b(?:sweet)\s+${N}`, 'g'),
  new RegExp(String.raw`\b(1[0-7]|[1-9])(?:st|nd|rd|th)[\s-]+(?:birthday|bday|b-day)`, 'g'),
  new RegExp(String.raw`\b(?:birthday|bday)\s+(?:(?:yangu|yake|yetu)\s+)?ya\s+${N}`, 'g'),
  new RegExp(String.raw`\b(?:turned|nimefikisha|nimetimiza|nimefika|amefikisha|ametimiza|amefika)\s+${ONLY}${N}${COUNTED}`, 'g'),
];
/** One person and a bare number: "I'm 16", "mimi ni wa 16", "am 16". */
const AGE_ONE: RegExp[] = [
  new RegExp(String.raw`(?<!\d\s?)\b(?:i'?m|i am|iam|ima|am)\s+${ONLY}(1[0-7]|[5-9])(?![\d:/]|[.,]\d|'\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:mimi|mi|mm|yeye)\s+${ONLY}(1[0-7]|[5-9])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:niko|nko|nipo)\s+(?:tu\s+)?(1[0-7]|[5-9])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:ni|nikiwa)\s+wa\s+(1[0-7])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:he|she)(?:'s| is)\s+${ONLY}${N}${COUNTED}`, 'g'),
  // "One of us is 16", "mmoja wetu ana 16", "the youngest, 15".
  new RegExp(String.raw`\b${PERSON}\b[^.!?;\d]{0,24}?(?:\b(?:is|are|ni|ana|wana|ako|wako|aged?|yuko)\b|'s|[,(:-])\s*${ONLY}(1[0-7])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:my|our|mtoto|mtoi|mdogo|binti)\b[^.!?;,\d]{0,20}?\b(?:is|ni|ana|ako)\s+${ONLY}${N}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:youngest|mdogo kabisa|mdogo zaidi)\s+${N}${COUNTED}`, 'g'),
  /\b(?:girl|boy|kid|child|person|someone|somebody|student|daughter|son|mtu|msichana|mvulana|kijana|mtoto|mtoi)\s+(?:of|wa)\s+(1[0-7]|[1-9])(?![\d:/]|[.,]\d)/g,
  // "Me and my mates are all 16", "wote ni 16".
  new RegExp(String.raw`\b(?:are|ni|wana|tuko|tuna)\s+(?:all|both|wote|sote)\s+${ONLY}(1[0-7])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  /^\s*(1[0-7])\s*\/?\s*(?:m|f|male|female|yr|yrs)\b/g,
];
/** A bare number that is an age or a number of people: "we are 16", "tuko 15", "nina 16", "16, any club?". */
const AGE_OR_COUNT: RegExp[] = [
  new RegExp(String.raw`\b(?:we'?re|we are|tuko|tupo|tukiwa|sisi)\s+${ONLY}(1[0-7])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:nina|niko na|nko na|nipo na|ninayo|tuna|tuko na|ako na|wako na|ana)\s+(?:tu\s+)?(1[0-7])(?![\d:/]|[.,]\d|\s?%)${COUNTED}`, 'g'),
  /^\s*(1[3-7])\s*(?:here|hapa|tu|na|and|,|\.|-|$)/g,
];
/** Not yet 18, in words. "18" itself and more are no age for us to act on. */
const NOT_YET_18 =
  /\b(?:(?:turning|turn|almost|nearly|about to (?:be|turn)|not yet|not|below|under|less than|younger than|karibu(?: kufika)?|chini ya(?: umri wa)?(?: miaka)?|(?:ha|si|hatu)(?:ja|tu)?(?:fika|fikisha|timiza)(?: hata)?(?: miaka)?)\s+(?:years?\s+)?18|(?:bado )?(?:sija|haja|hatuja|hawaja)(?:fika|fikisha|timiza)(?: hata)?(?: miaka)? 18|u-?18s?|minors?|under[\s-]?age|no ids? yet|(?:don'?t|do not|doesn'?t) have (?:an? |my |our |any )?ids? yet|(?:sina|hatuna|hana) (?:id|kitambulisho)(?: bado)?|(?:standard|class) [1-8](?!\w)|teens?|teenagers?|teenage|high ?school(?:ers?|\s+(?:students?|kids|girls?|boys?))?|(?:primary|secondary) school (?:students?|kids|pupils?)|form (?:one|two|three|four|[1-4])(?!\w)|(?:wanafunzi|mwanafunzi) wa (?:shule|high|sekondari|msingi)|(?:watoto|mtoto|vijana) wa shule|mtoto mdogo|watoto wadogo)\b/g;
/** Words that say nobody is under 18. */
const NOBODY = /\b(?:no|nobody|no one|none(?: of us)?(?: is| are)?|not|isn'?t|aren'?t|without|hakuna|hatuna|hana|si|sio|siyo|over|above|avoid)\s+(?:(?:any|mtu|a|with|wa|the)\s+)*$/;

/** The youngest age under 18 the words can mean. `year`: the year now, for "born in 2010". */
export function ageSaid(text: string, year = new Date().getUTCFullYear()): SaidAge {
  const t = plain(text);
  const sure = [...AGE_SURE, ...AGE_ONE].flatMap((re) => each(re, t));
  for (const m of t.matchAll(NOT_YET_18)) {
    if (/^not\s+(?:years?\s+)?18$/.test(m[0]) || !NOBODY.test(t.slice(0, m.index))) sure.push(17);
  }
  for (const m of t.matchAll(/\bturning\s+(1[0-7]|[5-9])(?!\d)/g)) sure.push(Number(m[1]));
  for (const m of t.matchAll(/\b(?:born|\w*zaliwa)\s+(?:in|on|mwaka wa|mwaka|kwa)?\s*(20\d\d)\b/g)) {
    // Born 18 years ago: the birthday may still be ahead.
    const most = year - Number(m[1]);
    if (most >= 0 && most <= 18) sure.push(Math.min(17, most));
  }
  const maybe = AGE_OR_COUNT.flatMap((re) => each(re, t));
  const all = [...sure, ...maybe].filter((n) => n >= 0 && n < 18);
  if (!all.length) return {};
  const years = Math.min(...all);
  return sure.length ? { years } : { years, unsure: true };
}

// ---------- allergy ----------

/** An allergy was named and the food was not one we know, or was not said. */
export const OTHER_ALLERGY = 'other';

/** Allergen words in English, Swahili and Sheng, to the names the finder uses (plan/03 G4). */
export const ALLERGEN_WORDS: [string, string][] = [
  ['nuts', String.raw`(?:pea|ground|tree[\s-]?|wal|hazel|chest|brazil[\s-]?)?nuts?|nutella|peanut butter|cashews?|almonds?|pistachios?|macadamias?|pecans?|njugu|karanga|karangas|korosho|lozi`],
  ['shellfish', String.raw`shell[\s-]?fish|crustaceans?|prawns?|shrimps?|crabs?|lobsters?|crayfish|mussels?|oysters?|clams?|squids?|calamari|octopus|kamba|kamba ?kochi|kambakochi|kaa|pweza|ngisi|chaza`],
  ['fish', String.raw`fish|samaki|tuna|tilapia|salmon|omena|dagaa|nile perch|mbuta|sea ?food`],
  ['dairy', String.raw`dairy|milk|lactose|cheese|butter|cream|yogh?urt|maziwa|maziwa lala|mala|jibini|siagi|mtindi`],
  ['eggs', String.raw`eggs?|mayai|yai`],
  ['gluten', String.raw`gluten|co?eliacs?|wheat|ngano|barley|shayiri`],
  ['sesame', String.raw`sesame|simsim|ufuta|tahini`],
  ['soy', String.raw`soy|soya|soy ?beans?|soya ?beans?|tofu`],
];
const FOOD = new RegExp(`(?<![a-z])(?:${ALLERGEN_WORDS.map(([, w]) => `(${w})`).join('|')})(?![a-z])`, 'g');

interface Named {
  code: string;
  at: number;
  end: number;
}
function foodsIn(t: string): Named[] {
  return [...t.matchAll(FOOD)].map((m) => ({ code: ALLERGEN_WORDS[m.slice(1).findIndex((x) => x !== undefined)]![0], at: m.index, end: m.index + m[0].length }));
}

/** An allergy in so many words. With no food we know, it still counts (`OTHER_ALLERGY`). */
const ALLERGY = /(?<![a-z])(?:all?er[gj]\w*|alleg(?:ic|y|ies)\w*|al[ae]r?[gj]i\w*|mzio|mizio|intoleran\w*|anaphyla\w*|epi[\s-]?pens?)(?![a-z])/g;
/** The same words where they say there is none. */
const NO_ALLERGY =
  /(?<![a-z])(?:no|not|without|sina|hatuna|hana|hawana|hakuna|bila|zero|never been|(?:do|does)(?:n'?t| not) have(?: any)?|(?:am|is|are)(?:n'?t| not))\s+(?:(?:any|an|known|food|really|tuna|na)\s+)*(?:all?er[gj]\w*|alleg(?:ic|y|ies)|mzio|al[ae]r?[gj]i\w*)(?![a-z])/g;
/** Food a person cannot have, in words that name no allergy. These count only with a food we know straight after. */
const CANNOT_HAVE = new RegExp(
  String.raw`(?<![a-z])(?:(?:can'?t|cannot|can not|don'?t|do not|doesn'?t|won'?t|mustn'?t|must not|shouldn'?t|never|not allowed to|unable to)\s+(?:\w+\s+)?(?:eat|have|take|touch|tolerate|do|digest|handle|be near)|(?:must|need to|have to|has to|got to|gotta)\s+avoid|avoid(?:s|ing)?|stay(?:s|ing)? away from|keep away from|` +
    String.raw`no|without|minus|free (?:of|from)|bila|hakuna|haina|hazina|hamna|isiwe na|isikuwe na|zisizo na|isiyo na|yasiyo na|wasiotumia|` +
    String.raw`(?:si|hatu|ha|hawa)(?:wezi|wez|wes|ezi)\s+(?:kula|kunywa|guza|kugusa|kutumia|ku\w+)|(?:si|sikuli|siku|hatu|hawa|hai|ha)(?:li|kuli|tumii|gusi|nywi)|sikuli|sili|asile|nisile|tusile|wasile|asikule|nisikule|hakuli)\s+(?:(?:any|all|kitu|chakula|vitu|vyenye|yenye|chenye|na|ya|cha|with|anything|food|hata|kabisa|the|kula)\s+)*$`,
);
/** What a food does to the person: "karanga hunidhuru", "maziwa hunikataa", "nuts make my throat swell". The food can stand on either side. */
const HARMS =
  /(?<![a-z])(?:(?:hu|ina|zina|yana|wana|ana|una|ya|i|zi|ime|zime|yame)?(?:ki|vi)?ni(?:dhuru|kataa|kata[ae]|umiza|sumbua|washa|vimbisha|fanya ni(?:vimbe|fure|wash\w*|tapike|umwe)|letea (?:shida|allergy|vipele|noma)|ua)|nina?(?:vimba|fura|washwa)|na(?:vimba|fura|washwa)|(?:ni)?(?:huvimba|hufura|huwashwa)|swells?(?: up)?|swelling|hives|breaks? out|rash(?:es)?|throat closes|reacts?(?: \w+)? to|(?:bad|severe|serious) reactions?(?: to)?|makes? (?:me|him|her|us|them) (?:sick|ill|itch|swell)|(?:could|can|will|would|might) kill (?:me|him|her|us|my \w+)|(?:hai|haya|hazi|ha)nipendi)(?![a-z])/g;

/** Where a clause ends and another thought may begin. */
const CLAUSE = /[.,;:!?()\n]|(?<![a-z])(?:but|lakini|ila|so|kwa hivyo|kwa hiyo|hivyo|basi|then|and (?:i|we|want|looking|need)|na (?:nataka|tunataka|natafuta|tunatafuta|ningependa|naomba))(?![a-z])/g;
/** Words that ask for what follows: a food after one of them is what the person wants to eat. */
const WANTS =
  /(?<![a-z])(?:want|wants|wanna|need|like|love|loves|craving|crave|looking for|find|get me|show me|give me|nataka|tunataka|natafuta|tunatafuta|ningependa|napenda|tunapenda|anapenda|naomba|nipe|nipee|tupe|nitafutie|nionyeshe|nishow|kula|eat|try|best|good|nice|poa|tamu)(?![a-z])/g;
/** A food word that names a kind of place or a dish: "fish place", "samaki wa kupaka". */
const AS_DISH = /^\s*(?:places?|spots?|joints?|restaurants?|bars?|house|and chips|& chips|wa (?:kupaka|kukaanga|nazi|kuchoma)|ya kupaka|fry|fries|curry|tacos?|shack|market)(?![a-z])/;

/** Small words that join an allergy and its food. */
const JOINS = /^[\s:,-]*(?:(?:to|of|for|is|are|my|any|all|and|or|the|wa|ya|za|na|ni|kwa|yangu|wangu|kwangu)[\s:,-]+)*$/;

export interface SaidAllergy {
  allergens: string[];
  /** Where the words of the limit stand in the text: they are not what the person is looking for. */
  spans: [number, number][];
}

/** Every allergy the words name. The dish in the same sentence is not one of them ("nut allergy, I want fish"). */
export function allergySaid(text: string): SaidAllergy {
  // Same length as the text, so that the spans fit it.
  const t = text.replace(/[‘’`]/g, "'").toLowerCase();
  const foods = foodsIn(t);
  const out = new Set<string>();
  const spans: [number, number][] = [];
  const take = (f: Named, from = f.at, to = f.end) => {
    out.add(f.code);
    spans.push([Math.min(from, f.at), Math.max(to, f.end)]);
  };
  const cuts = [...t.matchAll(CLAUSE)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  const clauses: [number, number][] = [];
  let from = 0;
  for (const c of cuts) {
    clauses.push([from, c.at]);
    from = c.end;
  }
  clauses.push([from, t.length]);
  const within = ([a, b]: [number, number]) => foods.filter((f) => f.at >= a && f.end <= b);
  /** Is this food what they want to eat? */
  const wanted = (f: Named, [a]: [number, number]) => {
    if (AS_DISH.test(t.slice(f.end))) return true;
    const before = t.slice(a, f.at);
    const w = [...before.matchAll(WANTS)].pop();
    return !!w && !CANNOT_HAVE.test(before) && !/\b(?:can'?t|cannot|don'?t|siwezi|hawezi|hatuwezi|hawawezi|never|not)\s+(?:\w+\s+)?$/.test(before.slice(0, w.index));
  };

  // "bila karanga", "can't eat eggs", "sili samaki": each food in the list that follows.
  for (const f of foods) {
    const cannot = CANNOT_HAVE.exec(t.slice(0, f.at));
    if (cannot) take(f, cannot.index);
    // A name for the allergy itself.
    if (/^co?eliac/.test(t.slice(f.at))) take(f);
    // "Gluten-free", "nut free".
    const free = /^[\s-]*free(?![a-z])/.exec(t.slice(f.end));
    if (free) take(f, f.at, f.end + free[0].length);
  }
  for (const f of foods) {
    // The rest of a list: "bila karanga na maziwa", "can't eat eggs or fish".
    const prev = foods.find((p) => p.end < f.at && out.has(p.code) && spans.some(([, e]) => e === p.end) && /^\s*(?:,|na|and|or|au|wala|&|\/|,\s*(?:and|or|na))\s*(?:no |bila )?\s*$/.test(t.slice(p.end, f.at)));
    if (prev && !AS_DISH.test(t.slice(f.end))) take(f);
  }

  const no = [...t.matchAll(NO_ALLERGY)].map((m) => [m.index, m.index + m[0].length] as [number, number]);
  const cues = [
    ...[...t.matchAll(ALLERGY)].map((m) => ({ at: m.index, end: m.index + m[0].length, sure: true })).filter((c) => !no.some(([a, b]) => c.at >= a && c.end <= b)),
    ...[...t.matchAll(HARMS)].map((m) => ({ at: m.index, end: m.index + m[0].length, sure: false })),
  ].sort((a, b) => a.at - b.at);
  for (const cue of cues) {
    const i = Math.max(0, clauses.findIndex(([a, b]) => cue.at >= a && cue.at <= b));
    const here = clauses[i]!;
    const mine = within(here).filter((f) => !wanted(f, here));
    // After the word first ("mzio wa karanga"), then before it ("karanga ni mzio kwangu").
    const after = mine.filter((f) => f.at >= cue.end);
    const before = mine.filter((f) => f.end <= cue.at);
    let found = after.length && !(before.length && /(?:allergy|allergies|mzio|allergic)$/.test(t.slice(cue.at, cue.end)) && /^[\s-]*$/.test(t.slice(before.at(-1)!.end, cue.at))) ? after : before.length ? before : after;
    if (!found.length) {
      // Apart in the sentence: the clauses after it, as a list goes on ("allergies: nuts, fish"), then the ones before it, nearest first.
      for (let j = i + 1; j < clauses.length; j++) {
        const next = within(clauses[j]!).filter((f) => !wanted(f, clauses[j]!));
        if (next.length) {
          found = next;
          break;
        }
      }
    }
    for (let j = i - 1; j >= 0 && !found.length; j--) found = within(clauses[j]!).filter((f) => !wanted(f, clauses[j]!));
    // "Allergic to nuts, milk and fish": the clauses that are nothing but the next foods of the list.
    for (let j = clauses.findIndex((c) => found.some((f) => f.at >= c[0] && f.end <= c[1])) + 1; found.length && j > 0 && j < clauses.length; j++) {
      const words = t.slice(...clauses[j]!).replace(FOOD, ' ').replace(/\b(?:and|or|na|au|pia|also|plus|even|hata)\b/g, ' ').trim();
      const next = within(clauses[j]!);
      if (words || !next.length) break;
      found = [...found, ...next];
    }
    for (const f of found) {
      // The small words between the allergy and its food go with them: "mzio wa karanga", "karanga ni mzio kwangu".
      const joined = JOINS.test(t.slice(Math.min(cue.end, f.end), Math.max(cue.at, f.at)));
      take(f, joined ? cue.at : f.at, joined ? cue.end : f.end);
    }
    spans.push([cue.at, cue.end]);
    if (!found.length) {
      if (cue.sure) out.add(OTHER_ALLERGY);
      else spans.pop();
    }
  }
  // A food we know was named for it elsewhere: "nina mzio" beside "bila karanga".
  if (out.size > 1) out.delete(OTHER_ALLERGY);
  return { allergens: [...out], spans };
}

/** The text with the words of its allergies taken out, so that "mzio wa samaki" does not ask for fish. */
export function withoutAllergyWords(text: string): string {
  let t = text;
  for (const [a, b] of allergySaid(text).spans.sort((x, y) => y[0] - x[0])) t = `${t.slice(0, a)}${' '.repeat(b - a)}${t.slice(b)}`;
  return t;
}

// ---------- drinking, and the way home ----------

const DRINK = String.raw`(?:drinks?|beers?|wines?|shots?|whisk(?:e)?ys?|vodkas?|gin|rum|tequilas?|cocktails?|ciders?|tots?|pints?|bottles?|tuskers?|booze|alcohol|pombe|bia|mtungi|keroro|kanywaji|keg|chang'?aa|muratina)`;
/** Said to have drunk: in English, then Swahili and Sheng. */
const DRANK: RegExp[] = [
  /(?<!\bthe )\b(?:drunk|tipsy|wasted|hammered|plastered|sloshed|intoxicated|inebriated|over the (?:legal )?limit|drunk[ -]?driv\w*|under the influence)\b/g,
  /\b(?:been|were|was) (?:out )?(?:drinking|boozing)\b|\bdrank\b(?![^.!?]{0,15}\b(?:water|tea|coffee|juice|soda|milk)\b)|\b(?:'ve|have|has|had|having|'d|'s) (?:already )?(?:drunk|downed)\b/g,
  /\b(?:had|have had|'ve had|has had|taken|took|downed|after) (?:way |far |just |already |quite )?(?:one |a |an |some )?(?:too many|too much|a few too many|one too many|a bit much)\b(?! (?:people|food|to eat|options|choices|places|work|sun|fun))/g,
  new RegExp(String.raw`\b(?:had|'ve had|have had|has had|taken|took|downed)\s+(?:\w+\s+){0,4}?${DRINK}\b`, 'g'),
  /\b(?:had|'ve had|have had|has had) (?:a few|a couple|several|some)(?=\s*(?:$|[,.!?]|and\b|but\b|so\b|already\b|now\b|tonight\b|na\b))/g,
  // nimekunywa, tumelewa, nishalewa, nimeshakunywa, amelewa, nilikunywa, nikilewa. Water, tea or medicine is not a drink.
  /\b(?:ni|n|tu|a|wa|m|u)?(?:me|mesha|sha|li|lisha)(?:kunywa|nywa)\b(?!\s+(?:tu\s+)?(?:maji|chai|kahawa|soda|juisi|juice|maziwa|dawa|uji|supu|kitu ya baridi|water|tea|coffee))/g,
  /\b(?:ni|n|tu|a|wa|m|u)?(?:me|mesha|sha|li|lisha|ki|ka)lew(?:a|eka|eshwa)\b|\b(?:niko|nko|tuko|ako|wako|yuko|nipo) (?:m|wa)?lev(?:i|ini)\b|\bmlevi\b/g,
  /\b(?:ni|n|tu|a|wa)?(?:me|mesha|sha|li)\s?-?(?:piga|kata|chapa|choma|dunga|bugia|buruta|kamua|gonga|tupa|onja|drink|drinki)\s+(?:\w+\s+){0,2}?(?:pombe|bia|mtungi|maji|keroro|kanywaji|keg|chang'?aa|shots?|beers?|drinks?|wine|mvinyo|vyombo|moja mbili)\b/g,
  /\b(?:ni|n|tu|a|wa)(?:me|mesha|sha)(?:drink|chapwa|chapa|waka|blackout|zima|leweshwa)\b|\b(?:niko|nko|tuko|ako|wako|yuko) (?:tei|chapa|chapwa|tipsy|high|maji|drunk|steam|mawenge|juu ya pombe)\b/g,
  /\b(?:not|isn'?t|aren'?t|never) (?:\w+ )?sober\b|\b(?:si|hatu|ha|hawa)ko sober\b/g,
];
/** Drinking and driving as one plan, whoever has or has not started. */
const DRINK_AND_DRIVE =
  /\bdrink(?:ing)?,? (?:and|then|&|n) (?:then )?driv\w*|\bdriv\w* (?:home |back )?(?:after|when|while) (?:i'?ve |we'?ve |having )?(?:\w+ )?(?:been |had )?(?:drink\w*|a few|some|beers?|wine|pombe)\b|\b(?:kuendesha|niendeshe|naendesha|nitaendesha|tuendeshe|endesha|kudrive|nidrive|nadrive|nitadrive|tudrive)\b[^.!?]{0,30}\b(?:nikiwa|baada ya|nikisha|after)\b[^.!?]{0,20}(?:lew|kunywa|pombe|bia)/g;
const DRIVES = /\b(?:driv\w*|drove|my car|our car|the car|car keys|behind the wheel|gari|ndai|moti|dinga|naendesha|kuendesha|niendeshe|nidrive|kudrive|nadrive)\b/;
/** Yesterday's drink is not tonight's. With a car in the sentence it still counts. */
const ANOTHER_DAY = /\b(?:last (?:night|week|weekend|year|month|time)|yesterday|the other (?:day|night)|jana|juzi|wiki iliyopita|wiki jana)\b/;
/** "I haven't been drinking", "nobody is drunk", "not drunk". */
const NOT_DRUNK = /(?:\b(?:not|never|nobody|no one|none of us|isn'?t|aren'?t|haven'?t|hasn'?t|wasn'?t|didn'?t|don'?t|without|si|sio|siyo|hakuna)\s+(?:(?:is|are|been|has|have|had|get|getting|be|being|too|even|really|yet|mtu|any|to|out|want)\s+)*|\bn[o']t\s+)$/;

const HOME = String.raw`(?:home|nyumbani|kejani|keja|digz|diggs)`;
/** Asks for the way home, or for a ride there. */
const GO_HOME: RegExp[] = [
  new RegExp(String.raw`\bhow\b[^.!?]{0,40}?\b(?:get|go|reach|travel|make it|head)\b[^.!?]{0,15}?\b(?:back )?${HOME}\b`),
  new RegExp(String.raw`\b(?:get|take|bring|drive|drop|send|help|need|want) (?:me|us|him|her|them|my friend) (?:to )?(?:(?:get|go|back|safely|safe) )*${HOME}\b`),
  new RegExp(String.raw`\b(?:sort|help) (?:me|us)(?: out)?\b[^.!?]{0,20}\b${HOME}\b`),
  new RegExp(String.raw`\b(?:need|want|trying|have|got) to (?:get|go) (?:back )?(?:safely )?${HOME}\b(?! (?:by|before|early|at|and change))`),
  new RegExp(String.raw`\b(?:ways?|rides?|lifts?|cabs?|taxis?|ubers?|bolts?|transport|matatus?|mats?|bus|buses|boda|bodas|routes?|safe|safely)\b[^.!?]{0,20}?\b${HOME}\b`),
  new RegExp(String.raw`\b(?:get|getting|got|heading|going|go) ${HOME} (?:safe|safely|from|after|vipi|aje)\b`),
  // Swahili and Sheng: "nitarudije nyumbani", "nifike home aje", "ya kurudi nyumbani", "nirudishe home".
  new RegExp(String.raw`\b(?:ni|tu|a|wa|m)?(?:ta|na|ka|ki|ku)?(?:rudi|fika|enda|ende|rudishe|rudishwa|peleke|fikishe|fikisha|toka)(?:j[ea]|shaje|je)\b[^.!?]{0,20}\b(?:${HOME}|home)`),
  new RegExp(String.raw`\b(?:ni|tu|a|wa)(?:ta|na|we?z?e?)?(?:ku)?(?:rudi|fika|fike|enda|ende|rudishe|peleke|fikishe)\b[^.!?]{0,15}\b${HOME}\b[^.!?]{0,15}\b(?:aje|vipi|je|namna gani|na nini|how)\b`),
  new RegExp(String.raw`\b(?:aje|vipi|namna gani|jinsi(?: ya)?|njia(?: ya| gani)?|how)\b[^.!?]{0,25}\b(?:\w*(?:rudi|fika|fike|enda|ende))\b[^.!?]{0,12}\b${HOME}\b`),
  new RegExp(String.raw`\b(?:ni|tu)(?:rudishe|peleke|fikishe|saidie|dropi?e?|drop)\b[^.!?]{0,20}\b${HOME}\b`),
  new RegExp(String.raw`\b(?:nataka|tunataka|naomba|nahitaji|natafuta|lazima) (?:ku|kw|ni|tu)?(?:rudi|enda|fika|ende)\w*\b[^.!?]{0,10}\b${HOME}\b`),
  /\b(?:matatu|mat|mathree|nganya|basi|bus|boda|taxi|cab|uber|bolt|gari|ride|lift|dere|usafiri|transport)\b[^.!?]{0,15}\b(?:ya|za|wa|la|ku|to)?\s*(?:kurudi|ya kwenda home|go home|nirudi|turudi)\b/,
  /\b(?:nitarudije|nitarudi aje|nitarudi vipi|narudi aje|narudi vipi|narudije|tutarudije|tutarudi aje|tunarudi aje|nafika aje home|naenda home aje|home safe)\b/,
];
/** Home is only a point in time or a kind of cooking here: "dinner before heading home", "home cooked food". */
const NOT_GO_HOME =
  /\b(?:before|kabla ya|after)\s+(?:\w+\s+){0,2}?(?:home|kurudi(?: nyumbani| home)?|kwenda (?:nyumbani|home))\b|\b(?:on|njiani|njia ya)\s*(?:my|the|our)?\s*(?:way )?(?:back )?(?:home|kurudi(?: nyumbani| home)?|kwenda (?:nyumbani|home))\b|\bhome[ -]?(?:cooked|cooking|made|style|food|delivery|decor|grown)\b|\b(?:take|bring|carry) (?:it |food |some )?(?:away|home)\b(?=\s*(?:food|cake|meal|$))|\b(?:near|close to|around|karibu na) (?:my |our )?(?:home|nyumbani|kwangu|kwetu)\b/g;

export interface SaidGoingHome {
  /** They say they have drunk, or mean to drink and drive. */
  drank: boolean;
}

/** Set when the words say somebody has been drinking, or ask for the way home: then the ways home come first. */
export function goingHomeSaid(text: string): SaidGoingHome | undefined {
  const t = plain(text);
  const drives = DRIVES.test(t);
  const yesterday = ANOTHER_DAY.test(t) && !drives;
  const drank =
    new RegExp(DRINK_AND_DRIVE.source).test(t) ? true
    : !yesterday && DRANK.some((re) => [...t.matchAll(re)].some((m) => !NOT_DRUNK.test(t.slice(0, m.index))));
  const h = t.replace(NOT_GO_HOME, ' ');
  if (drank || GO_HOME.some((re) => re.test(h))) return { drank };
  return undefined;
}
