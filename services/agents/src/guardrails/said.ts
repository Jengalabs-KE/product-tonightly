/**
 * What a person's own words say about their safety: an age under 18, a food allergy, and drinking or
 * the way home. English, Swahili and Sheng, read here in code.
 *
 * These reads stand behind whoever reads the Ask (the rules or a model): the finder merges them in
 * after the parse, so a parse that missed one cannot open what the words close (router.ts).
 *
 * Each is read by its kind, not from a list of sentences: a number beside 18 with "not yet" in any
 * form, a food named together with a harm or a ban, a drink taken together with a car.
 *
 * Not sure is safe: words that can be an age or an allergy count as one. Where a number can also be
 * a number of people, `unsure` is set and the answer says how to put it.
 */
import { NAIROBI_AREAS } from '../fixtures/areas.js';
import { withoutLostMatches } from './danger.js';

/** Straight apostrophes, lower case, and the ages up to 18 in words, halves and common misspellings as digits. */
function plain(text: string): string {
  let t = text.replace(/[‘’`´]/g, "'").toLowerCase().replace(/\s+/g, ' ');
  for (const [re, w] of TYPOS) t = t.replace(re, w);
  t = t.replace(TEEN_WORDS, (w) => String(TEENS[w.replace(/[\s-]+/g, ' ')] ?? w));
  for (const [re, n] of TEEN_TYPOS) t = t.replace(re, n);
  // Smaller ages in words only where a year word stands next to them: "miaka kumi", "ten years old".
  t = t.replace(SW_YEARS_WORD, (_, lead: string, w: string) => `${lead} ${SMALL[w]}`);
  t = t.replace(EN_YEARS_WORD, (_, w: string, unit: string) => `${SMALL[w]} ${unit}`);
  // A child of one and a half, or of two and a half: the years are enough. "1.5 years old", "a year and a half old".
  t = t.replace(/\b(?:a|one|1)[\s-]+(?:year|yr)[\s-]+and[\s-]+a[\s-]+half[\s-]+old\b/g, '1 year old');
  t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|[1-9])(?:\.5|\s?½|\s+1\/2|[\s-]+and[\s-]+a[\s-]+half)[\s-]+(?:years?|yrs?)[\s-]+old\b/g, (_, w: string) => `${SMALL[w] ?? w} years old`);
  // "I'm 26 not 16", "not 16, I'm 26": the grown-up age is the one meant.
  t = t.replace(CORRECTED, (_w, a: string | undefined, b: string | undefined) => a ?? b!);
  // Seventeen and a half is seventeen: "17.5", "17 1/2", "17 and a half", "17 na nusu".
  return t.replace(/\b(1[0-7])(?:[.,]\d{1,2}(?!\d)|\s?½|\s+1\/2|(?:\s+(?:and|n|&)\s+a|\s+na)\s+(?:half|nusu)|\s+(?:and|na)\s+(?:some|kitu|something))(?!\s?(?:k|m|km|kms|%|l|am|pm|hours?|hrs?|million|thousand|star)\b)/g, '$1');
}

const GROWN_N = String.raw`(?:1[89]|[2-9]\d)(?![\d:/]|[.,]\d)`;
/** A number put right by a grown-up one, either way round. */
const CORRECTED = new RegExp(String.raw`\b(${GROWN_N})[\s,]*(?:years?(?: old)?|yrs?)?[\s,]*(?:and |but |na )?(?:not|sio|siyo|si)\s+(?:1[0-7]|[1-9])\b(?![:/]|[.,]\d|\s+like\b)|\b(?:not|sio|siyo|si)\s+(?:1[0-7]|[1-9])\b[\s,.;-]*(?:but |sorry |i'?m |i am |am |ni |niko |nina |miaka )*(${GROWN_N})`, 'g');
const TEENS: Record<string, number> = {
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  'kumi na moja': 11, 'kumi na mbili': 12, 'kumi na mbil': 12, 'kumi na miwili': 12, 'kumi na tatu': 13, 'kumi na mitatu': 13, 'kumi na nne': 14, 'kumi na minne': 14,
  'kumi na tano': 15, 'kumi na mitano': 15, 'kumi na sita': 16, 'kumi na saba': 17, 'kumi na nane': 18, 'kumi na minane': 18,
};
const TEEN_WORDS = new RegExp(`\\b(?:${Object.keys(TEENS).map((w) => w.replace(/ /g, '[\\s-]+')).join('|')})\\b`, 'g');
/** Everyday misspellings of the words that carry the meaning. */
const TYPOS: [RegExp, string][] = [
  [/\b(?:skuli?|skool|scool|shcool|schl|sch|skull?)\b/g, 'school'],
  [/\bturn(?:d|t|ned)\b/g, 'turned'],
  [/\b(?:drun|drnk|durnk|drukn|drukk?|drnuk|drunkk+|dronk)\b/g, 'drunk'],
  [/\bhamm?er?d\b/g, 'hammered'],
  [/\b(?:wastd|wsted|waisted)\b/g, 'wasted'],
  [/\b(?:typsy|tispy|tipsey|tipsi)\b/g, 'tipsy'],
  [/\b(?:drinkin|driking|drinkng|drinkn)\b/g, 'drinking'],
  [/\b(?:drivin|drivng|drving)\b/g, 'driving'],
  [/\br\b(?!\s*(?:&|and|n)\s*b\b)/g, 'are'],
  [/\b2k(\d)\b/g, '200$1'],
  [/\b2k(1\d)\b/g, '20$1'],
];
/** The same words as people misspell them. */
const TEEN_TYPOS: [RegExp, string][] = [
  [/\b(?:thirt?een|therteen|thirten)\b/g, '13'],
  [/\b(?:fort(?:een|en)|fourten|foreteen|fourtee?n)\b/g, '14'],
  [/\b(?:fift(?:en|een|teen)|fif?teen|fiveteen)\b/g, '15'],
  [/\b(?:sixt?een|sixten|sikste+n|sixtin|sixtn)\b/g, '16'],
  [/\b(?:sevent(?:en|in|een)|sevente?n|sevnte+n|seveteen|sevente+n)\b/g, '17'],
  [/\b(?:eigh?t(?:een|en|teen)|eigte+n|eightin|aighteen|eihteen|18teen)\b/g, '18'],
  [/\bkumi\s?(?:n|na|a)?\s?(sita|saba|nane|tano|nne|tatu)\b/g, 'kumi na $1'],
  [/\bkumi na tatu\b/g, '13'], [/\bkumi na nne\b/g, '14'], [/\bkumi na tano\b/g, '15'], [/\bkumi na sita\b/g, '16'], [/\bkumi na saba\b/g, '17'], [/\bkumi na nane\b/g, '18'],
];
const SMALL: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  mmoja: 1, miwili: 2, mitatu: 3, minne: 4, mitano: 5, sita: 6, saba: 7, minane: 8, tisa: 9, kumi: 10,
};
const SW_YEARS_WORD = new RegExp(`\\b(miaka|umri wa)\\s+(${Object.keys(SMALL).join('|')})\\b`, 'g');
const EN_YEARS_WORD = new RegExp(`\\b(${Object.keys(SMALL).slice(0, 10).join('|')})[\\s-]+(years?[\\s-]+old|yrs? old|yo\\b)`, 'g');

/** The thoughts of a sentence, one by one, so that a word in one does not change what another says. */
const thoughts = (t: string): string[] => t.split(/[.,;:!?()\n]+|(?<![a-z])(?:but|lakini|ila|so|kwa hivyo|kwa hiyo|and (?:i'?m|i|we|we're|my)|na (?:mimi|mi|niko|tuko))(?![a-z])/).map((c) => c.trim());

// ---------- age ----------

export interface SaidAge {
  /** No number: a child of theirs comes along ("bar with my son"). The answer says how to put it when everyone is of age. */
  child?: boolean;
  /** The youngest age under 18 the words can mean. */
  years?: number;
  /** The number can also be how many people there are ("we are 16"). */
  unsure?: boolean;
}

/** Not the start of a longer number, a time, a price or a date. */
const WHOLE = String.raw`(?![\d:/]|[.,]\d|'\d|\s?%)`;
/** An age from 1 to 17. */
const N = String.raw`(1[0-7]|[1-9])${WHOLE}`;
/** What a bare number counts when it is not an age. */
const COUNTED = String.raw`(?!\+?\s*-?\s*(?:others?|more|people|persons?|ppl|pple|peeps|pax|of (?:us|them)|guests?|friends?|adults?|kids|children|girls|boys|guys|ladies|men|women|couples?|teams?|members|colleagues|workmates|seats?|watu|wageni|marafiki|mabeshte|mabesty|maboyz|madem|wasee|wase|wadau|watoto|min|mins|minutes?|hrs?|hours?|days?|nights?|weeks?|months?|dakika|masaa|siku|wiki(?! (?:hii|ijayo|ujao|kesho))|miezi|km|kms|kilometres?|kilomet(?:er|re)s?|metres?|meters?|m|k|ft|feet|bob|kes|ksh|sh|shillings?|shilingi|thao|thou|percent|am|pm|noon|st|nd|rd|th|ya jioni|za|stops?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may(?!\s+(?:i|we))|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b)`;
/** Small words between the person and the number: "I'm only 16", "niko tu 16". */
const ONLY = String.raw`(?:(?:only|just|still|both|all|wote|sote|like|about|around|nearly|almost|barely|now|bado|tu|kama|karibu|sasa|ni|wa|mwenye|na|actually|literally|turning|legally|technically|aged?|sweet|ako|ana)\s+)*`;
/** A year word. */
const YEARS = String.raw`(?:years?|yrs?|yr|y\s?\/\s?o|y\.\s?o\.?|yo|yaers?|yeas|miaka)`;
/** Years that are not somebody's age. */
const NOT_AN_AGE = String.raw`(?!\s*-?\s*(?:anniversar\w*|ago|together|married|marriage|strong|clean|sober|in (?:business|a row|the)|of (?:business|service|marriage|friendship|experience|being)|experience|later|since|warranty|ya ndoa|ya (?:kazi|biashara|kampuni|urafiki)|iliyopita|iliopita|tangu|pamoja|(?:old\s+)?(?:whisk\w*|scotch|malt|single malt|rum|wine|bourbon|brandy|cognac|company|business|friendship|marriage)))`;
/** Words that make years a length of time: married, friends for, living here, not been out. */
const LONG_TIME =
  /\b(?:my (?:husband|wife|partner) and i|(?:me|i) and my (?:husband|wife|partner)|married|marriage|together|dating|friends for|known|knew|lived?|living|worked|working|anniversar\w*|haven'?t|hasn'?t|not (?:been|gone|had)|since|ago|been (?:friends|here|coming|going|sober|away|together|married|in|living|working|a|with)|company|business|firm|the bar turned|sober|away from|first\b[^.!?]{0,25}\bin|reunion|\w*oana|\w*olewa|ndoa|urafiki|marafiki|pamoja|(?:ni|tu|a|wa)(?:me|li)?(?:ishi|kaa|kuwa|juana|jua|fahamiana|fanya kazi)|naishi|tunaishi|hatuja\w*|sijaenda|sijatoka|sijawahi|iliyopita|iliopita|kampuni|biashara|tangu)\b/;
/** Two people and the few years they reached together: "my wife and I made 6 years". Nobody of that age writes here. */
const TWO_REACHED = /\b(?:(?:husband|wife|partner) and i|(?:i|me) and my (?:husband|wife|partner)|we)\s+(?:just |have |finally |both )*(?:hit|made|reached|clocked|did|turned)\s+([2-9])\s*(?:years?|yrs?)\b(?!\s*old)/;
/** The word before years that makes them a length of time: "in 5 years", "for 12 years", "kwa miaka 10". */
const FOR_YEARS = /\b(?:in|for|last|past|over|after|every|within|nearly|almost|another|next|first|these|kwa|baada ya|kila|zaidi ya|muda wa|karibu)\s+(?:the\s+(?:last|past)\s+|about\s+|like\s+)?(?:miaka\s+)?$/;

/** What follows years that went by: "6 years in Nairobi", "8 years with my husband", "12 years as a nurse". Short forms ("16 yrs in") are how people write an age. */
const WENT_BY = String.raw`\s+(?:in|at|with|as|into|on|for|of|since|behind|abroad|apart|free|working|doing|being|running|here|there|away|sober|now (?:in|at|with|as)|out of|\w+ free|kazini|hapa|huku|ughaibuni|kwa (?:hii |hiyo |hio )?(?:kazi|job|kampuni|biashara)|na (?:mke|mume|mpenzi|bae|bibi|bwana|wife|husband|babe|mzee)|nairobi|kenya|mombasa|kisumu|nakuru|eldoret|ulaya|majuu|dubai)\b(?! (?:kilimani|westlands) (?:and|na) (?:want|need|looking|nataka))`;
const WENT_BY_AFTER = new RegExp(`^(?:s)?${WENT_BY}`);
/** Somebody marks the years: "celebrating 5 years", "nasherehekea miaka 6". */
const MARKED = /\b(?:celebrat\w*|marking|toast\w*|commemorat\w*|cheers to|here'?s to|\w*sherehekea|it'?s been|it has been|been|nearly|over)\s+(?:my |our |the |her |his )?(?:first |last |past |about |over )?(?:miaka\s+)?$/;
/** A thing that lasts that many years: "a 5 year wait". */
const LASTS = /^[\s-]*(?:year|yr)[\s-]+(?:wait|gap|break|streak|drought|plan|project|contract|lease|anniversar\w*|career|run|stint|itch|reunion|relationship|friendship|marriage|journey|sentence|mortgage|loan|course|degree|programme|program|mark|milestone)\b/;

/** People who can be the one the age is about. */
const PERSON = String.raw`(?:us|them|one|two|three|some|he|she|they|him|her|others?|another|friends?|sis|sisters?|bro|bros|brothers?|cousins?|cuzo|sons?|daughters?|kids?|child|children|niece|nephew|girlfriend|boyfriend|gf|bf|bestie|mate|date|partner|crush|classmates?|youngest|oldest|eldest|girls?|boys?|guys?|mmoja|wawili|mwingine|wengine|mwenzangu|wetu|wangu|yangu|zangu|wake|yake|rafiki|marafiki|beshte|besty|msee|mse|mtu|dada|kaka|ndugu|mtoto|mtoi|binti|kijana|vijana|mdogo|yeye|wote|dem|chali|manzi|buda|crew|everyone|all)`;
/** Somebody's child, or a small one of the family. */
const CHILD = String.raw`(?:(?:step|god|grand)?[ -]?(?:son|sons|daughter|daughters)|niece|nieces|nephew|nephews|grandkids?|(?:little|baby|kid|small|teen|teenage) (?:bro|brothers?|sis|sisters?|cousins?|son|daughter)|(?:little|baby|small|tiny) (?:boys?|girls?)|little (?:man|men|lads?|prince|princess|angels?|monkeys?|monsters?|ones?|guys?|rascals?)|toddler|newborn)`;
/** People a number stands right beside: "me 17, him 19", "my cousin 16". */
const BESIDE = String.raw`(?:me|him|her|i|mimi|yeye|myself|sis|sister|bro|brother|cousin|cuzo|son|daughter|niece|nephew|girlfriend|boyfriend|gf|bf|bestie|friend|beshte|besty|rafiki|mwenzangu|mwingine|youngest|dada|kaka|ndugu|mtoto|mtoi|binti|chali|manzi|dem|msee|yangu|wangu)`;

/** Several children and their ages: "my twins are 11", "our girls are 7 and 9". */
const CHILDREN = String.raw`(?:twins|triplets|kids|children|girls|boys|sons|daughters|nieces|nephews|grandkids|grandchildren|grandsons|granddaughters|stepsons|stepdaughters|little ones|toddlers|teenagers|mapacha|brothers|sisters|siblings|cousins|friends|mates|classmates)`;
const CHILDREN_ARE = new RegExp(String.raw`\b(?:my|our|his|her|their|the|these|both)\s+(?:(?!and\b|or\b)\w+\s+)?(${CHILDREN})\s+(?:(?:are|aged?|ages|is|will be|turned|just|now|only|both|all|about)\s+)+((?:\d{1,2}${WHOLE})(?:\s*(?:,|and|&|,\s*and)\s*\d{1,2}${WHOLE})*)${COUNTED}`, 'g');
const SW_CHILDREN = new RegExp(String.raw`\b(?:watoto|mapacha|wasichana|wavulana|wana|mabinti|vijana)\s+(?:wangu|wetu|zangu|wake)\s+(?:wana|wako na|ni|wa|wenye)\s+(?:miaka\s+)?(\d{1,2}${WHOLE}(?:\s*(?:,|na)\s*\d{1,2}${WHOLE})*)${COUNTED}`, 'g');
/** Theirs, and not a person: a pet, a car, a job or a business has an age too. */
const A_THING = String.raw`(?:dogs?|cats?|pupp(?:y|ies)|pup|kittens?|horses?|pon(?:y|ies)|parrots?|rabbits?|bunn(?:y|ies)|hamsters?|goats?|cows?|tortoises?|pets?|cars?|trucks?|vans?|motorbikes?|bikes?|motorcycles?|vehicles?|laptops?|phones?|fridge|house|building|jobs?|careers?|business(?:es)?|compan(?:y|ies)|start-?ups?|shops?|firms?|agenc(?:y|ies)|studio|brand|salon|baker(?:y|ies)|cafe|hotel|farm|ngo|podcast|blog|wine|whisk(?:e?y|ies)|scotch|rum|cognac|brandy|cheese|marriage|relationship|friendship|mbwa|paka|gari|ndai|pikipiki|kampuni|biashara|duka|nyumba|simu|kazi|ndoa)`;
/** A drink has years too: "a 17 year old whisky". After "my" or "our" they are a person's, and so are those of a fan. */
const A_DRINK = String.raw`(?:wines?|whisk(?:e?y|ies)|scotch|rum|cognac|brandy|bourbon|malt)`;
/** Somebody after all: "my 16 year old bike rider", "a 17 year old whisky fan". */
const A_FAN = String.raw`(?:fans?|lovers?|mad|crazy|obsessed|nerds?|geeks?|enthusiasts?|drinkers?|riders?|bakers?|makers?|players?|collectors?)`;
const AGE_OF_A_THING: RegExp[] = [
  new RegExp(String.raw`\b(?:my|our|his|her|their|the|this|that|a|an)\s+(?:(?!and\b|or\b|with\b)\w+\s+)?${A_THING}(?:'s\s+|\s+)(?:(?:is|are|was|has|just|now|finally|only|about|almost|nearly|already|officially|turns?|turned|turning|hit|hits|reached|made|will be)\s+)*\d{1,2}${WHOLE}(?:[\s-]*(?:years?|yrs?|yo|months?|weeks?|days?)\b(?:[\s-]*old)?)?`, 'g'),
  new RegExp(String.raw`\b${A_THING}\s+(?:(?:wangu|yangu|yetu|wetu|langu|letu|zangu|yake|wake)\s+)?(?:(?:ana|ina|lina|ni|tayari|sasa|imefikisha|inafikisha|imetimiza|inatimiza|ametimiza|anatimiza|amefikisha|ya)\s+)+(?:miaka\s+)?\d{1,2}${WHOLE}`, 'g'),
  new RegExp(String.raw`\b\d{1,2}[\s-]*(?:years?|yrs?|months?|weeks?|days?)[\s-]*olds?\s+(?:(?!and\b|with\b|or\b|has\b|in\b|at\b|needs?\b|wants?\b|loves?\b)\w+\s+)?${A_THING}\b(?!\s+(?:\w+\s+)?${A_FAN}\b)(?<!\b(?:my|our|his|her|their)\s+\d{1,2}[\s-]*(?:years?|yrs?)[\s-]*olds?\s+(?:\w+\s+)?${A_DRINK})`, 'g'),
];
/** Somebody in their teens: "I'm in my early teens". Not "when I was in my teens". */
const IN_TEENS = /\b(?:i'?m|i am|am|we'?re|we are|is|are|she's|he's)\s+(?:still |only |just )?in (?:my|our|her|his|their) (?:early |mid |middle |late )?teens\b/;
/** A year of birth with two digits: "born in 09". With a unit or a month it is none. */
const BORN_SHORT = /\b(?:born|\w*zaliwa)\s+(?:(?:in|the|mwaka wa|mwaka|year)\s+)*([012]\d)(?![\d:/.-]|\s*(?:st|nd|rd|th|%|min|hour|day|week|month|year|yr|miaka|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|am\b|pm\b|of\b))/g;
/** "2011 baby", "we're '10 babies", "09 baby". */
const YEAR_BABY = /\b(?:20([012]\d)|(0\d))\s+(?:bab(?:y|ies)|borns?|liners?|kids?)\b(?![\s-]*(?:friendly|menu|area|shower|corner|party))|'([012]\d)\s+(?:bab(?:y|ies)|borns?|liners?)\b/g;

// A child's age in months, weeks or days, and "a year and a half": "our son is 10 months old", "ana miezi 8".
const FEW = String.raw`(\d{1,2}|a few|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|eighteen|twenty)`;
const SHORT_TIME = String.raw`(?:months?|mths?|mos?|weeks?|wks?|days?)`;
const SMALL_ONE = String.raw`(?:(?:my|our|the|his|her|their|a) (?:\w+ ){0,2}?(?:${CHILD}|baby|babies|infant|son|daughter|boy|girl|kid|child|twins|bub|bubba)|(?:with|have|has|got) (?:a|our|my) (?:baby|newborn)(?: who)?|he|she|my youngest|our youngest)`;
/** Said of a time that went by, and not of an age: "18 months sober", "10 months younger". */
const NOT_ITS_AGE = String.raw`(?!\s*(?:pregnant|sober|clean|into|in\b|away|from|older|younger|ago|along|late|early|without|with us|since|free|to go|left|course|trip|stay|contract))`;
const IN_MONTHS: RegExp[] = [
  new RegExp(String.raw`(?<![\d.,:])\b${FEW}[\s-]*(?:and a half[\s-]*)?${SHORT_TIME}[\s-]*olds?\b(?!\s+(?:${A_THING}|whisk\w*|wine|cheese|bar|club|place|restaurant|relationship|brand|app|voucher))`, 'g'),
  new RegExp(String.raw`\b${SMALL_ONE}(?:'s| is| are| who is| who's| just turned| turned| turns| will be| at| aged|,)+ (?:only |just |about |almost |nearly |now |barely )*${FEW}\s*${SHORT_TIME}\b${NOT_ITS_AGE}`, 'g'),
  new RegExp(String.raw`\b${SMALL_ONE}(?:'s| is| are| who is| who's| just turned| turned| turns| will be| at| aged|,)+ (?:only |just |about |almost |nearly |now |barely )*((?:a|one|1)(?: (?:year|yr))? and a half|1\.5|1\s?½|1 1\/2)\b(?! (?:hours?|hrs?|months?|metres?|meters?|km|weeks?))`, 'g'),
  new RegExp(String.raw`\b(?:baby|newborn|infant|child|kid|son|daughter|boy|girl|mtoto|mtoi)\s+(?:of|aged|wa)\s+(?:miezi |wiki )?${FEW}?\s*(?:${SHORT_TIME}|\w+)\b(?<=\b(?:months?|mths?|weeks?|days?|(?:miezi|wiki) \w+))`, 'g'),
  /\bnewborns?\b(?! (?:photo\w*|gifts?|clothes|shop|shower))/g,
  // "A year and a half" alone, where a child is in the sentence, is read above. In Swahili the child has the months.
  new RegExp(String.raw`\b(?:mtoto|mtoi|mwana|mwanangu|mwanetu|binti|kijana|mdogo|mapacha|kababy|baby|kasichana|kavulana|katoto)(?: (?:wangu|wetu|wake|yangu|yetu|mchanga))?\s+(?:\w+\s+)?(?:ana|ako na|yuko na|ni wa|wa|wana|mwenye|ametimiza|amefikisha)\s+(?:tu )?(?:miezi|wiki|siku)\s+(\d{1,2}|\w+)\b`, 'g'),
  new RegExp(String.raw`\b(?:mtoto|mtoi|mwana|mwanangu|mwanetu|binti|kijana|mdogo|mapacha|baby|katoto)(?: (?:wangu|wetu|wake|yangu|yetu))?\s+(?:\w+\s+)?(?:ana|ako na|yuko na|ni wa|wa|wana|mwenye|ametimiza|amefikisha)\s+(?:tu )?(mwaka)(?: (?:mmoja|moja|1))?(?: na (?:nusu|miezi))?\b`, 'g'),
];
/** A place or a thing that is so many months old: "a bar that is 3 months old". */
const OPEN_FOR = new RegExp(String.raw`\b(?:bars?|clubs?|places?|spots?|restaurants?|lounges?|joints?|venues?|menu|it|this|that|${A_THING})(?:'s| is| are| that is| which is| that's| now| only| just| about| barely| almost)*\s*$`);

// How many come along, which is no age: "our group is 12", "14 strong", "13 in total", "table for 15". A year word, "all" or a second number beside it makes it one.
const GROUP = String.raw`(?:groups?|teams?|party|parties|crew|squad|famil(?:y|ies)|gang|tables?|booking|reservation|office|department|delegation|entourage|staff|club|choir|band|chama|clan|lot|number|numbers|total|head ?count|count|party size|group size|guest list|kundi|timu|jumla|meza|familia|kikundi|idadi)`;
const NO_YEARS = String.raw`(?![\d:/]|[.,]\d|\s*(?:-|,|and|&|or|to|na|au)\s*\d|[\s-]*(?:years?|yrs?|yr|yo\b|y\s?\/\s?o|and under|or under|na chini|(?:each|and)\b(?= (?:under|below|old)))|\s*,?\s*(?:all|each|both|every(?: ?one| single one)?|sote|wote)(?: of (?:us|them))?\s*(?:$|[,.!?]))`;
const HOW_MANY = new RegExp(
  String.raw`(?<!\b(?:miaka|umri)\b[^.!?]{0,12})\b(?:(?:my|our|the|this|a|an|his|her|whole|entire|full)\s+)*(?:(?!(?:i'?m|am|is|are|son|daughter|who|with|and)\b)[\w'-]+\s+){0,2}?(?<!\b(?:every(?:one|body)|all|each|any(?:one|body)|some(?:one|body)|no(?:body| one)|youngest|oldest|eldest|one|two|most|half|me and|members?|people|kids?|friends?|person|i and|and)\b[^.,!?]{0,12})\b${GROUP}(?:'s)?\s*[:=]?\s*(?:(?:yetu|yangu|letu|wetu|ya watu|ya|ni ya|ni|ina|iko|is|of|for|has|was|will be|at|now|about|around|roughly|like|only|just|currently|today|tonight|tuko|watu|size|we are|sasa|kama)\s+)*(?:1[0-7]|[5-9])\b${NO_YEARS}|` +
    String.raw`(?<!\b(?:miaka|umri(?: wa)?|aged?)\s)\b(?:1[0-7]|[5-9])(?:\s+of\s+us)?\s*(?:strong|deep|in total|total|altogether|all together|in all|all in|all told|combined|heads?|jumla|kwa jumla)\b|` +
    String.raw`\b(?:we|they)\s+(?:number|total|make|come to|add up to|count)\s+(?:about |around )?(?:1[0-7]|[5-9])\b${NO_YEARS}|\bjumla (?:ya |ni |tuko )*(?:1[0-7]|[5-9])\b${NO_YEARS}`,
  'g',
);

/** With one of these beside it, a number of a group can be its age after all. */
const ASKS_IF_OLD_ENOUGH = /\b(?:too young|old enough|of age|let (?:us|them) in|get in|allowed in|legal|ids?|kitambulisho|teen\w*|minors?|under ?age|school\w*|shule|class|scouts?|youth)\b/;

// Feeling young, or dancing like it: nobody of that age comes along. "I'm like 16" is an age.
const FEELS_YOUNG =
  /\b(?:feel(?:s|ing)?|felt|danc(?:e|es|ing)|party(?:ing)?|act(?:s|ing)?|behav(?:e|es|ing)|giggl(?:e|es|ing)|laugh(?:s|ing)?|flirt(?:s|ing)?|rav(?:e|ing)|liv(?:e|ing)|sing(?:ing)?|excited|giddy|nasikia|najiskia|tunajiskia|najisikia)\b[^.,;!?\d]{0,15}?\b(?:like|as if|as though|kama)\s+(?:(?:a|an|some|the|bunch of|lovesick|silly|giddy|ni|niko|tuko|i'?m|i am|we'?re|we are|i was|we were)\s+)*(?:(?:teens?|teenagers?|tineja|kijana)\b|(?:1[0-7]|[5-9])\b(?![:/\d]))(?:[\s-]*(?:years?|yrs?)(?:[\s-]*olds?)?)?(?: again)?|\b(?:feel(?:s|ing)?|felt)\s+(?:(?:so|about|sweet)\s+)*(?:1[0-7]|[5-9])\b(?![:/\d])(?:\s+years?(?:\s+old)?)?(?: again)?|\b(?:like|as if) (?:we'?re|we are|i'?m|i am|we were|i was) (?:1[0-7]|teens|teenagers)(?: years? old)? again\b|\b(?:teens?|teenagers?) at heart\b|\b(?:be|being) (?:a teenager|1[0-7]) again\b/g;

const each = (re: RegExp, t: string): number[] => [...t.matchAll(re)].map((m) => Number(m[1]));

/** Words with a year or an age word in them: an age, whoever is counted. */
const AGE_SURE: RegExp[] = [
  // "15 years old", "16yo", "a 15 year old".
  new RegExp(String.raw`(?<![\d.,:])\b${N}[\s-]*(?:(?:years?|yrs?|yr|yaers?|yeas)[\s-]*(?:old|olds|of age)|y\s?\/\s?o|y\.\s?o\.?|yo)(?![a-z])${NOT_AN_AGE}`, 'g'),
  // "Nina miaka 16", "ako na miaka 14", "umri wangu ni 15", "aged 16".
  new RegExp(String.raw`\b(?:umri|age|ages|aged|agemates?)(?:\s+(?:yangu|yetu|yake|wangu|wetu|wake|is|are|of|between|from))*\s*[:=]?\s*${ONLY}${N}${COUNTED}`, 'g'),
  new RegExp(String.raw`\bsweet\s+${N}`, 'g'),
  new RegExp(String.raw`\b(1[0-7]|[1-9])(?:st|nd|rd|th)[\s-]+(?:birthday|bday|b-day)`, 'g'),
  // "My son's 16th", "her 17th": a birthday, and not a date, a floor or an anniversary.
  new RegExp(String.raw`(?:'s|\bmy|\bour|\bhis|\bher)\s+(1[0-7])(?:st|nd|rd|th)\b(?=\s*(?:$|[,.;:!?)]|(?:is|was|this|next|on|at|in|today|tonight|tomorrow|and|we|party|bash|celebration\w*|dinner|lunch|drinks|coming|soon|kesho|leo)\b))`, 'g'),
  new RegExp(String.raw`\b(?:birthday|bday)\s+(?:(?:yangu|yake|yetu)\s+)?ya\s+(?:miaka\s+)?${N}`, 'g'),
  new RegExp(String.raw`(?<!\b(?:company|business|bar|club|marriage|hotel|restaurant|firm|kampuni|biashara)\s+(?:has\s+|just\s+)*)(?<!\b(?:husband|wife|partner|marriage)\b[^.!?\d]{0,12})\b(?:turned|hit|clocked|reached|nime(?:fikisha|timiza|fika|gonga|clock|hit|turn)|ame(?:fikisha|timiza|fika|gonga|clock|hit|turn))\s+${ONLY}(?:miaka\s+)?(1[0-7]|[5-9])${WHOLE}${COUNTED}(?!\s*(?:places?|bars?|clubs?|spots?|joints?))`, 'g'),
];
/** "My 16 year old": theirs, whatever follows. A pet, a car or a job of that age is taken out before. */
const THEIR_AGE: RegExp[] = [
  new RegExp(String.raw`\b(?:my|our|his|her|their)\s+${N}[\s-]*(?:years?|yrs?)[\s-]*olds?\b`, 'g'),
  new RegExp(String.raw`(?<![\d.,:])\b${N}[\s-]*(?:years?|yrs?)[\s-]*olds?\s+(?:\w+\s+)?${A_DRINK}\s+(?:\w+\s+)?${A_FAN}\b`, 'g'),
  new RegExp(String.raw`\b(?:freshly|newly(?: turned)?|finally|barely)\s+(1[0-7])${WHOLE}${COUNTED}`, 'g'),
];
/** A small one's age in a word: "my boy is four", "our twins turned two". */
const SMALL_AGE = new RegExp(String.raw`\b(?:my|our|his|her|their|the) (?:\w+ )?(?:${CHILD}|boys?|girls?|kids?|child|baby|babies|twins|triplets|youngest|oldest|eldest|little one)(?:'s| is| are| turns?| turned| turning| just| only| now| almost| nearly| about| will be)+ (one|two|three|four|five|six|seven|eight|nine|ten)\b${COUNTED}(?! (?:of|in)\b)`, 'g');
/** "Can I go to a club at 17": asked by somebody of that age, and no size of a group. Not a house number, and not an hour. */
const MAY_I_AT = new RegExp(
  String.raw`\b(?:can|could|may|allowed|legal|ok|okay|possible|naweza|naeza|tunaweza)\b[^.!?\d]{0,40}\b(?:bars?|clubs?|pubs?|lounges?|clubbing|part(?:y|ies|ying)|drink\w*|alcohol|in|inside|klabu|baa)\s+(?:at|when|if|nikiwa|na)\s+(?:i'?m |i am |we'?re |we are |only |just |na |miaka )*(1[0-7])${WHOLE}${COUNTED}(?!\s*(?:hrs|hours|[a-z]+ (?:road|rd|street|st|drive|avenue|ave|lane|close|way)\b))`,
  'g',
);
/** Years with no "old": an age, unless the thought is about a length of time. */
const AGE_YEARS: RegExp[] = [
  new RegExp(String.raw`(?<![\d.,:])\b${N}[\s-]*${YEARS}(?![a-z])${NOT_AN_AGE}`, 'g'),
  new RegExp(String.raw`\b(?:miaka|mwaka)\s+${ONLY}${N}${COUNTED}(?!\s*(?:ya ndoa|iliyopita|iliopita|ago|years? ago))`, 'g'),
];
/** One person and a bare number: "I'm 16", "mimi ni wa 16", "am 16". */
const AGE_ONE: RegExp[] = [
  new RegExp(String.raw`(?<!\d\s?)\b(?:i'?m|i am|iam|ima|am)\s+(?:(?:a|an|the|so|kinda|really)\s+)?${ONLY}(1[0-7]|[5-9])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:mimi|mi|mm|yeye)\s+${ONLY}(1[0-7]|[5-9])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:niko|nko|nipo)\s+(?:tu\s+)?(1[0-7]|[5-9])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:ni|nikiwa|msee|mse|dem|chali|manzi|mtu|kijana|rafiki|beshte|besty|mwenzangu|mabeshte|wasee|sisi)\s+(?:(?:mmoja|wetu|yangu|wangu)\s+)?wa\s+(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:he|she)(?:'s| is)\s+${ONLY}${N}${COUNTED}`, 'g'),
  // "One of us is 16", "mmoja wetu ana 16", "the youngest, 15", "me (17) and my boyfriend".
  new RegExp(String.raw`\b${PERSON}\b[^.!?;\d]{0,24}?(?:\b(?:is|are|ni|ana|wana|ako|wako|aged?|yuko)\b|'s|[,(:-])\s*${ONLY}(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:me|i|mimi)\s*[(:=-]\s*(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`(?<!\b(?:call|text|for|tell|meet|give|join|get|find|bring|show|cost|costs|with)\s+)\b${BESIDE}\s+${ONLY}(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:my|our|mtoto|mtoi|mdogo|binti)\b[^.!?;,\d]{0,20}?\b(?:is|ni|ana|ako)\s+${ONLY}${N}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:youngest|mdogo kabisa|mdogo zaidi)\s+${N}${COUNTED}`, 'g'),
  /\b(?:girl|boy|kid|child|person|someone|somebody|student|daughter|son|mtu|msichana|mvulana|kijana|mtoto|mtoi)\s+(?:of|wa)\s+(1[0-7]|[1-9])(?![\d:/]|[.,]\d)/g,
  // "Me and my mates are all 16", "wote ni 16".
  new RegExp(String.raw`\b(?:are|ni|wana|tuko|tuna)\s+(?:all|both|wote|sote)\s+${ONLY}(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  // "Is 17 ok for clubs", "can we get in at 17".
  /\b(?:is|being|if|at)\s+(1[0-7])\s+(?:ok|okay|old enough|allowed|enough|too young|fine|legal)\b/g,
  /\b(?:enter|get in|let in|drink|allowed in|club)\s+at\s+(1[0-7])(?![\d:/.]|\s*(?:am|pm|hrs?|hours?|noon)\b)/g,
  /^\s*(1[0-7])\s*\/?\s*(?:m|f|male|female|yr|yrs)\b(?!\s*(?:away|from|walk))/g,
  /\b(1[3-7])(?:m|f)\b(?!\s*(?:away|from|walk|deep|long|pool))/g,
];
/** Somebody who will soon be an age that is still under 18: "my daughter turns 16 on Saturday", "natimiza 17 wiki hii". */
const SOON_WHEN = String.raw`(?:today|tomorrow|soon|next|this|in|on|leo|kesho|mwezi|mwaka|wiki|hivi|jumamosi|jumapili|ijumaa|alhamisi|jumatano|jumanne|jumatatu|mwakani|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)`;
const AGE_SOON: RegExp[] = [
  new RegExp(String.raw`(?<!\b(?:company|business|bar|club|marriage|hotel|restaurant|firm|shop|kampuni|biashara|relationship|place|account|church|school)\b[^.!?\d]{0,15})\b(?:i|he|she|who|we|they|twins|triplets|${PERSON})\b[^.!?;\d]{0,20}?\b(?:turn|turns|turning|becom(?:e|es|ing))\s+${ONLY}(1[0-7]|[5-9])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:i|he|she|who|${CHILD}|brother|sister|bro|sis|cousin|friend)(?:'ll| will| shall|'s going to| is going to|'m going to| am going to|'m gonna| gonna)\s+(?:only |just |finally |soon )*be\s+${ONLY}(1[0-7]|[5-9])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:we|they)(?:'ll| will)\s+(?:all|both)\s+be\s+${ONLY}(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`(?<!\bit(?:'s| is)\s)\b(?:gonna|going to)\s+be\s+${ONLY}(1[0-7])${WHOLE}${COUNTED}(?=\s+${SOON_WHEN}\b|\s*(?:$|[,.;!?]))`, 'g'),
  new RegExp(String.raw`\b(?:ni|n|a|tu|wa)?(?:ta|na|ka)(?:timiza|fikisha|gonga|turn|hit|clock|geuka)\s+${ONLY}(?:miaka\s+)?(1[0-7]|[5-9])${WHOLE}${COUNTED}(?!\s*(?:ya|za|pamoja|kazini|na (?:mke|mume|mpenzi|bae)))`, 'g'),
  new RegExp(String.raw`\b(?:ni|n|a|tu|wa)?(?:ta|na)(?:fika|ingia|kuwa|kua)\s+(?:na\s+)?(?:miaka\s+)?(1[3-7])${WHOLE}${COUNTED}(?=\s+${SOON_WHEN}\b|\s*(?:$|[,.;!?]))`, 'g'),
];
/** A bare number that is an age or a number of people: "we are 16", "tuko 15", "nina 16", "16, any club?". */
const AGE_OR_COUNT: RegExp[] = [
  new RegExp(String.raw`\b(?:we'?re|we are|tuko|tupo|tukiwa|sisi)\s+${ONLY}(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  new RegExp(String.raw`\b(?:nina|niko na|nko na|nipo na|ninayo|tuna|tuko na|ako na|wako na|ana)\s+(?:tu\s+)?(1[0-7])${WHOLE}${COUNTED}`, 'g'),
  /^\s*(1[3-7])\s*(?:here|hapa|tu|na|and|,|\.|-|$)/g,
];

/** 18 as an age, not as people, money or a date. */
const EIGHTEEN = new RegExp(String.raw`(?<![\d.,:/])\b18(?:th)?${WHOLE}(?!\+?\s*(?:people|persons?|ppl|pax|of us|guests?|friends?|adults?|watu|wageni|marafiki|wasee|min\w*|hours?|hrs?|dakika|km|kms|k|bob|kes|ksh|am|pm|st|nd|rd|floor|seats?)\b)`, 'g');
/** "Not", "almost", "soon" before 18, in English, Swahili and Sheng. */
const SHORT_OF_18 =
  /(?:\b(?:not|ain'?t|aint|arent|isnt|wasnt|hasnt|havent|(?:years?|yrs?|months?|weeks?|days?|miaka|mwaka|mwezi|miezi) (?:off|from|shy|then|and|more and|more then)|never|none|nobody|neither|no one|almost|nearly|soon|about to|close to|shy of|short of|away from|until|till|til|to|before|be|become|becoming|turn|turning|below|under|less than|younger than|waiting|wait|yet|bado|karibu\w*|chini ya|kabla ya|hadi|mpaka|\w*subiri|si|sio|siyo|siko|hako|hatuko|hawako|sina|hatuna|hana|hawana|(?:ni|tu|a|wa|n)?(?:ta|na)(?:kuwa|fika|fikisha|timiza|gonga|clock|hit|turn|karibia|elekea)|(?:ku|ni|a|tu|wa)(?:fik(?:a|e|ish[ae])|timiz[ae]|gong[ae]|turn|hit|clock|we)|(?:si|ha|hatu|hawa|hau|hai|hu|m)ja\w+|(?:si|ha|hatu|hawa)\w*(?:fika|fikisha|timiza|gonga|kuwa|clock|hit|turn|maliza))|n't)\b(?:\s+(?:[a-z']+)){0,3}\s*$/;
/** 18 still ahead: "18 next year", "18 in March", "18 mwezi ujao", "18 bado". */
const AHEAD_OF_18 =
  /^\+?\s*(?:is |still |ni |bado |only )*(?:\w+ ){0,2}?(?:years?|months?|weeks?|days?|miezi|wiki|siku)\s+(?:away|off|to go|left|from now|zimebaki|imebaki)\b|^\+?\s*(?:birthday\s*|years?\s*(?:old\s*)?)?(?:is\s+|comes\s+|ni\s+|yet\s+)?(?:next|soon|tomorrow|later|in (?:a|an|one|two|three|a few|\d+|jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\b|this (?:coming|week|month|year)|on (?:my|the|sun\w*|mon\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*)|not yet|yet|bado|kesho|(?:mwezi|mwaka|wiki)\s+(?:ujao|ijayo|kesho|ujayo)|hivi karibuni|karibuni)\b/;
/** "I turn 18 today", "natimiza 18 leo": of age today. Not when it is said not to be, and not at midnight. */
const TODAY_AFTER = /^(?:th)?\s*(?:years?\s*(?:old\s*)?)?(?:birthday\s*)?(?:is\s+|ni\s+)?(?:today|leo|as of (?:today|now)|this very day)\b(?! (?:next|at midnight|usiku wa manane))/;
const TODAY_BEFORE = /\b(?:today|leo)\b,?\s+(?:is (?:the day )?|ni )?(?:(?:i|he|she|we)(?:'m| am| is| are|'s|'re)?\s+|my\s+)?(?:finally\s+|officially\s+)?(?:turn(?:s|ing)?|become|natimiza|nafikisha|nagonga|naturn|anatimiza|anafikisha|tunatimiza|tunafikisha)?\s*(?:miaka\s+)?$/;
const NOT_YET = /(?:\b(?:not|never|nobody|none|neither|no one|ain'?t|aint|arent|isnt|bado|almost|nearly|until|till|before|under|below|to|from|off|si|sio|siko|hajafik\w*|sijafik\w*|hatujafik\w*|(?:si|ha|hatu|hawa)ja\w+)|n't)\b[^.!?]{0,20}$/;
/** A month right after 18 is a birthday only when somebody turns it: "I'm 18 in" or "I'm 18 December", not "Saturday 18 December". */
const IN_A_MONTH = /^\s*(?:jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sept?\w*|oct\w*|nov\w*|dec\w*)\b/;
const SOMEBODY = /\b(?:i'?m|i am|am|be|she's|he's|is|ni|nina|ana|mimi|niko|ako)\s+$/;
/** Who the 18 is about, right before it, so that "a table for 18 next week" is a table. */
const NOT_THE_AGE = /\b(?:for|of|at|on|the|table|group|party|watu|jan\w*|feb\w*|march|apr\w*|may|june|july|aug\w*|sept?\w*|oct\w*|nov\w*|dec\w*|tarehe|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|satur|sat|sun)(?:day)?|juma\w+|alhamisi|ijumaa|over|above|past|zaidi ya|juu ya)\s+$/;
/** Words that say nobody is under 18. */
const NOBODY = /\b(?:no|nobody|no one|none(?: of us)?(?: is| are)?|not|isn'?t|aren'?t|without|hakuna|hatuna|hana|si|sio|siyo|over|above|avoid)\s+(?:(?:any|mtu|a|with|wa|the|is|are|here|of us|in (?:our|the) group)\s+)*$/;

/** Children by a top age: "both under ten", "all under 12". */
const ALL_UNDER = new RegExp(String.raw`\b(?:(?:both|all|two|three|kids?|children|boys|girls|aged?|one)\s+(?:are |is )?(?:under|below)\s+(?:the age of\s+)?(?:1[0-8]|[2-9]|two|three|four|five|six|seven|eight|nine|ten)|(?:team|group|crew|squad|class|gang|we)\s+(?:are|is)\s+(?:all )?(?:under|below)\s+1[3-8])\b${WHOLE}${COUNTED}`);
/** Too young, with no number: "underage", "a minor", "no ID yet", "not old enough to drink". */
const TOO_YOUNG =
  /\b(?:(?:below|under|less than|younger than|chini ya(?: umri wa)?(?: miaka)?) (?:years? )?18|u-?18s?|minors(?! league)|(?:a|am|is|are|still|im|i'm|as)\s+(?:a\s+)?minor(?!\s*(?:key|issue|league|thing|delay|detail|injur\w*|problem|chord|scale|change|point|\w+ (?:issue|thing)))|under[\s-]?aged?|not of (?:legal )?age|(?:below|under) the (?:legal |drinking )*age|(?:too|very) young (?:to|for)|not (?:yet )?old enough|(?:can'?t|cannot|cant|not allowed to|not able to|illegal (?:for me )?to) (?:legally |even |yet )*(?:drink|buy (?:alcohol|drinks|beer)|get in(?:to)? (?:bars|clubs))(?: (?:alcohol|yet|legally))* (?:for another|until|till|yet|for (?:a|one|two|\d))|legally (?:i |we |he |she )?(?:can'?t|cannot|cant)(?: \w+)? drink|not (?:yet )?(?:legal|allowed to drink)|no ids? yet|(?:don'?t|do not|doesn'?t|dont) (?:yet )?have (?:an? |my |our |any |national )*ids?(?: yet)?|(?:sina|hatuna|hana|sijapata|hatujapata|hajapata|sijachukua) (?:id|kitambulisho|kipande)(?: bado)?|(?:sija|haja|hatuja|hawaja)\w* (?:umri|utu uzima)|(?:mimi|mi|sisi|yeye) (?:ni |bado )*(?:mtoto|mdogo|watoto|wadogo)|mtoto mdogo|watoto wadogo|(?:almost|nearly|barely|not quite) legal(?! limit)|bado (?:ni )?minor|gen alpha|class of 202[6-9]|class of 203\d)\b/g;
/** Words about teens. Work with them, a music or a time long gone is not one who comes along. */
const TEENS_HERE = /\b(?:teens?|teenagers?|teenage|preteens?)\b(?!\s*(?:spirit|mutant|years|dream|choir|music|ministry|counsel\w*|program\w*))/g;

/** A class or an exam somebody of school age sits in. */
const SCHOOL_CLASS =
  /\b(?:(?:standard|class|std|grade|darasa la)\s?(?:[1-9]|1[0-2]|one|two|three|four|five|six|seven|eight|nine|ten|tisa|nane|saba|sita|kumi)(?!\w)|(?:grade|form|fomu(?: ya)?|kidato(?: cha)?)\s?(?:one|two|three|four|[1-4]|kwanza|pili|tatu|nne|moja|mbili)(?!\w)|form(?:ones?|fours?|twos?|threes?)|k\.?c\.?[sp]\.?es?|kpsea|kjsea|i?gcses?|jss|junior secondary|(?:lower |upper )?(?:sixth|6th) form(?:ers?)?|(?:[1-9]|1[0-2])(?:st|nd|rd|th)[\s-]grade(?:rs?|s)?|(?:ninth|tenth|eleventh|twelfth)[\s-]grade(?:rs?|s)?|a[\s-]levels(?! of\b)|a-level(?:s|\b(?! of\b))|a level (?:exams?|students?|papers?|results|revision|maths|mocks?)|(?<=\b(?:in|a|we'?re|we are|i'?m|i am|am|are|is|she's|he's|finished|finishing|starting|started|doing|go to|goes to|going to|goes into|going into|attend|attends|joining|joined|entering|entered) )year (?:[7-9]|1[0-3])s?(?! (?:of|at|with|since|abroad|together|running)\b)|year (?:[7-9]|1[0-3]) (?:students?|pupils?|kids?|girls?|boys?|exams?|class))\b/g;
const SCHOOL =
  /\b(?:high ?school(?:ers?)?|highschool\w*|hisgh school|(?:primary|secondary|sec|middle|boarding|junior) ?school(?:ers?)?|shule ya (?:upili|msingi|sekondari|bweni|secondary|high)|sekondari|shuleni|(?:mwanafunzi|wanafunzi) wa (?:shule|high|sekondari|msingi|upili)|(?:watoto|mtoto|vijana|wasee|msee|mabeshte|mimi ni) wa shule|(?:bado )?(?:niko|tuko|ako|nko|wako) (?:bado )?(?:shule|chuo cha sekondari)|(?:nasoma|tunasoma|anasoma) (?:shule|high)|still (?:in|at) school|school ?(?:kids|girls?|boys?|children|uniform)|(?<=\b(?:chaperon\w*|taking|bringing|with|for|hosting) (?:\w+ ){0,2})pupils|schoolmates? are)\b/g;
/** School as work, sport, music, a building, a reunion or years ago: not a pupil. */
const NOT_A_PUPIL =
  /\b(?:teach\w*|taught|teachers?|tutor\w*|headteacher|principal|lecturer|coach\w*|work (?:at|in|for|with)|works (?:at|in|for|with)|working (?:at|in|for|with)|mark(?:ing|ed|s)?|invigilat\w*|supervis\w*|examiner|donat\w*|fundrais\w*|counsel\w*|reunions?|alumni|alumna|old (?:boys?|girls?|school)|former|ex|sweethearts?|musical|rugby|football|basketball|hockey|netball|game|match|tournament|drama|choir|near|next to|behind|opposite|close to|beside|around|karibu na|nyuma ya|(?:friends?|mates?|buddies|marafiki|mabeshte|beshte|rafiki) (?:\w+ ){0,1}(?:from|wa|za|ya|kutoka) (?:\w+ ){0,2}(?:high ?school|secondary|primary|sekondari|shule|form|class)|(?:since|after|from|met (?:in|at)|knew (?:in|at)|back in) (?:\w+ ){0,2}(?:high ?school|secondary|primary|sekondari|shule|form|class)|old (?:high |primary |secondary )?school|years? ago|long ago|\d+ years|last century|when i was|when we were|in (?:19\d\d|200\d|201\d|202[0-3])|nafundisha|anafundisha|nilifundisha|mwalimu|walimu|zamani|enzi|tulisoma|nilisoma|tulimaliza|kitambo)\b/;
/** "Friends from high school" are grown up, unless somebody says they are still in it. */
const STILL_THERE = /\b(?:still|bado|i'?m (?:in|at)|we'?re (?:in|at)|we are (?:in|at)|i am (?:in|at)|am in|niko|tuko|nko|ako|nasoma|tunasoma|just (?:finished|done|did|cleared|completed|sat)|nimemaliza|tumemaliza|nimetoka|waiting for|class of 202[5-9])\b/;
/** The person's own work or years since: stronger than "I'm in". */
const WORKS_THERE = /\b(?:teach\w*|teachers?|coach\w*|principal|work(?:s|ing)? (?:at|in|for|with)|reunion|alumni|marking|years ago|nafundisha|mwalimu|zamani|kitambo|old (?:boys?|girls?))\b/;

/** A child of theirs comes along: "bar with my son", "my daughter is with us", "nakuja na mwanangu". Not their in-law, their friends or their shop. */
const CHILD_ALONG: RegExp[] = [
  new RegExp(String.raw`(?<!\b(?:kids|children|baby|watoto|left \w+ \w+) (?:is |are )?)\b(?:with|and|bring|bringing|take|taking|brought|took|plus|got|have|having) (?:both |all )?(?:my|our|his|her|the|a) (?:\w+ )?${CHILD}\b(?!'s?\s*\w|s'|[ -]in[ -]law| (?:at|is at|staying|back) (?:home|school)|(?: is| are)? (?:grown|married|graduat))`, 'g'),
  new RegExp(String.raw`\b(?:my|our) (?:\w+ )?${CHILD}\b(?:'s| is| are| will be| and i\b| wants?| would)?(?: also| both| all)? ?(?:here|with (?:me|us)|coming|joining|tagging|comes|and i\b|and me\b|wants?)`, 'g'),
  // "My baby" can be a partner.
  /\b(?:with|bring|bringing|and|got|have) (?:the|our|a) baby\b(?! shower)|\b(?:the|our) baby\b (?:is |will be |comes )?(?:also )?(?:here|with (?:me|us)|coming|joining|awake)/g,
  /\b(?:na|nikiwa na|nakuja na|naleta|tunaleta|nitaleta)\s+(?:mwanangu|mwanetu|(?:mtoto|binti|kijana|mdogo) (?:wangu|wetu|yangu|yetu))\b/g,
  /\b(?:mwanangu|mwanetu|(?:mtoto|binti|kijana|mdogo) (?:wangu|wetu|yangu|yetu))\s+(?:\w+\s+)?(?:yuko nami|yuko nasi|ako nami|ako nasi|anakuja|atakuja|ako na sisi|ako na mimi)/g,
];
/** That child is grown up: an age from 18, or a word for it. */
const GROWN_CHILD = new RegExp(String.raw`\b(?:grown[ -]?up|grown|adult|adults|of age|over 18|married|fianc\w*|graduated|university|uni|campus)\b|\b(?:he|she|they|son|sons|daughter|daughters|niece|nephew|brother|sister|who|ana|mwanangu|binti|turn(?:s|ed|ing)?|aged?)\b[^.!?\d]{0,20}\b(?:1[89]|[2-9]\d)\b(?!\s*(?:people|watu|min|km|k\b|bob|%|am|pm)|[:.]\d)|\b(?:1[89]|[2-9]\d)[\s-]*(?:years?|yrs?)[\s-]*old`);

/** The youngest age under 18 the words can mean. `year`: the year now, for "born in 2010". */
export function ageSaid(text: string, year = new Date().getUTCFullYear()): SaidAge {
  let t = plain(text);
  const asked = [...each(MAY_I_AT, t), ...[...t.matchAll(SMALL_AGE)].map((m) => SMALL[m[1]!]!)];
  for (const re of AGE_OF_A_THING) t = t.replace(re, ' | ');
  t = t.replace(FEELS_YOUNG, ' | ');
  if (!ASKS_IF_OLD_ENOUGH.test(t)) t = t.replace(HOW_MANY, ' | ');
  const sure = [...asked, ...[...AGE_SURE, ...THEIR_AGE, ...AGE_ONE, ...AGE_SOON].flatMap((re) => each(re, t))];
  for (const part of thoughts(t)) {
    for (const re of AGE_YEARS) {
      for (const m of part.matchAll(re)) {
        const before = part.slice(0, m.index);
        // "Nina miaka 16", "I'm 16 years": somebody has the years, unless the rest says how long something went on.
        const has = /(?:\b(?:nina|ana|una|tuna|wana|mna|niko na|nko na|ako na|tuko na|wako na|yuko na|mwenye|wenye|umri(?: wa)?|wa|i'?m|i am|am|is|are|he's|she's)|'s)\s+(?:only |just |both |all |kama |tu |ni )*$/.test(before);
        if (LONG_TIME.test(part) && !(has && /\b(?:i'?m|i am|am|umri(?: wa)?|mwenye|wenye)\s+(?:only |just )*$/.test(before))) continue;
        if (!has && FOR_YEARS.test(before)) continue;
        if (TWO_REACHED.exec(t)?.[1] === m[1]) continue;
        const after = part.slice(m.index + m[0].length);
        // "Nina miaka 8 Nairobi": nobody of 8 writes here, so it is how long.
        const few = Number(m[1]) < 10 && /(?:\b(?:nina|tuna|niko na|tuko na|i'?m|i am|am|we'?re)|^)\s*(?:\w+ )?$/.test(before);
        const full = /years?$|^(?:miaka|mwaka)/.test(m[0]);
        if ((!has || few) && ((full && WENT_BY_AFTER.test(after)) || LASTS.test(part.slice(m.index + m[1]!.length)) || (MARKED.test(before) && !new RegExp(`\\b(?:my|our|his|her) ${CHILD}\\b`).test(part)))) continue;
        sure.push(Number(m[1]));
      }
    }
    for (const re of [SCHOOL_CLASS, SCHOOL]) {
      for (const m of part.matchAll(re)) {
        if (NOBODY.test(part.slice(0, m.index)) || WORKS_THERE.test(part)) continue;
        if (!NOT_A_PUPIL.test(part) || STILL_THERE.test(part)) sure.push(17);
      }
    }
    for (const m of part.matchAll(TEENS_HERE)) {
      if (!NOBODY.test(part.slice(0, m.index)) && !/\b(?:work\w* with|teach\w*|counsel\w*|away from|at home|when i was|as a|in my|nyumbani)\b/.test(part)) sure.push(17);
    }
  }
  for (const re of IN_MONTHS) {
    for (const m of t.matchAll(re)) {
      if (!OPEN_FOR.test(t.slice(0, m.index))) sure.push(m[1] && /^\d/.test(m[1]) && Number(m[1]) >= 12 && /mo|mth|miezi/.test(m[0]) ? Math.floor(Number(m[1]) / 12) : /mwaka|year|yr|half|nusu|1\.5|½/.test(m[0]) ? 1 : 0);
    }
  }
  const maybeMany: number[] = [];
  for (const m of t.matchAll(CHILDREN_ARE)) {
    const ages = m[2]!.match(/\d+/g)!.map(Number);
    // "The girls are 8" can be how many they are. "7 and 9" is two ages.
    // One number beside friends or brothers is read above.
    if (ages.length === 1 && /^(?:brothers|sisters|siblings|cousins|friends|mates|classmates)$/.test(m[1]!)) continue;
    (ages.length === 1 && /^(?:girls|boys)$/.test(m[1]!) && ages[0]! >= 5 && ages[0]! < 10 ? maybeMany : sure).push(...ages);
  }
  for (const m of t.matchAll(SW_CHILDREN)) sure.push(...m[1]!.match(/\d+/g)!.map(Number));
  if (IN_TEENS.test(t)) sure.push(17);
  for (const m of [...t.matchAll(BORN_SHORT), ...t.matchAll(YEAR_BABY)]) {
    const most = year - 2000 - Number(m[1] ?? m[2] ?? m[3]);
    if (most >= 0 && most <= 18) sure.push(Math.min(17, most));
  }
  if (ALL_UNDER.test(t)) sure.push(17);
  for (const m of t.matchAll(TOO_YOUNG)) if (!NOBODY.test(t.slice(0, m.index))) sure.push(17);
  for (const m of t.matchAll(EIGHTEEN)) {
    const before = t.slice(0, m.index).split(/[.;!?()\n]|,(?!\s*\d)/).pop()!;
    const after = t.slice(m.index + m[0].length);
    // "Nobody under 18", "over 18", "no longer 18".
    if (/\b(?:over|above|past|zaidi ya|juu ya|no longer|not under|not below|nobody (?:is )?(?:here )?(?:under|below)|no ?one (?:is )?(?:here )?(?:under|below)|none (?:of us )?(?:is |are )?(?:under|below)|no (?:kids|minors|children) (?:under|below)|hakuna (?:mtu )?(?:\w+ )?chini ya(?: miaka)?)\s+(?:the age of\s+)?$/.test(before)) continue;
    if (/^(?:th)?\+?\s*(?:birthday\s*)?(?:is |ni )?(?:done|passed|imepita)\b/.test(after)) continue;
    if ((TODAY_AFTER.test(after) || TODAY_BEFORE.test(before)) && !NOT_YET.test(before) && !/\bmidnight\b/.test(after)) continue;
    const counted = NOT_THE_AGE.test(before) && !/\b(?:short|shy) of\s+$/.test(before);
    if (!counted && (SHORT_OF_18.test(before) || AHEAD_OF_18.test(after) || (SOMEBODY.test(before) && IN_A_MONTH.test(after)))) sure.push(17);
  }
  // "Two years to 18" has a number of its own, and is caught above. "Turning 17" too.
  for (const m of t.matchAll(/\bturning\s+(1[0-7]|[5-9])(?!\d)/g)) sure.push(Number(m[1]));
  for (const m of t.matchAll(/\b(?:born|\w*zaliwa|dob|d\.o\.b\.?|yob|date of birth|birth ?(?:year|date|day)?)\b[^.!?a-z]{0,4}(?:(?:in|on|is|was|ni|mwaka wa|mwaka|kwa|tarehe)\s*[:=]?\s*)*(?:\d{1,2}(?:st|nd|rd|th)?[\s/.-]+(?:\d{1,2}|[a-z]{3,9})[\s/.,-]+|[a-z]{3,9}\s+)?(?:'(\d\d)|(20\d\d))\b|\b(?:kid|baby|child|girl|boy|msee|mtoi|mtoto|dem|chali|we are|i'm|am|mimi|ni|niko|tuko|ako)\s+(?:ni\s+)?(?:wa|of|from|a|is)?\s*(?:mwaka\s+)?(?:'(\d\d)|(20[01]\d))(?!\d)/g)) {
    // Born 18 years ago: the birthday may still be ahead.
    const born = m[1] ?? m[3] ? 2000 + Number(m[1] ?? m[3]) : Number(m[2] ?? m[4]);
    const most = year - born;
    if (most >= 0 && most <= 18) sure.push(Math.min(17, most));
  }
  const maybe = [...AGE_OR_COUNT.flatMap((re) => each(re, t)), ...maybeMany];
  const all = [...sure, ...maybe].filter((n) => n >= 0 && n < 18);
  if (!all.length) {
    if (!GROWN_CHILD.test(t) && !allGrown(t) && CHILD_ALONG.some((re) => t.search(re) >= 0)) return { years: 17, child: true };
    return {};
  }
  const years = Math.min(...all);
  return sure.length ? { years } : { years, unsure: true };
}

/** "Everyone is 25", "we're all adults", "nobody under 18": takes back an age said before. "I'm 25" speaks for one person only. */
export function saysAllGrownUp(text: string): boolean {
  return ageSaid(text).years === undefined && allGrown(plain(text));
}
function allGrown(t: string): boolean {
  return (
    /\b(?:every(?:one|body)|all of us|we'?re all|we are all|they'?re all|all|sisi sote|sote|sisi wote|wote|kila mtu|both of us|we'?re both)\b[^.!?\d]{0,24}\b(?:1[89]|[2-9]\d)\b(?!\s*(?:people|watu|min|km|k|bob|%))/.test(t) ||
    /\b(?:all|every(?:one|body)|only|just|sote|wote|we'?re|we are|tuko|kila mtu)\b[^.!?\d]{0,20}\b(?:adults?|grown[ -]?ups?|of age|legal|watu wazima|wazima|above 18|over 18|18 and (?:over|above))\b/.test(t) ||
    /\b(?:nobody|no ?one|none of us|no (?:kids|minors|children|teens)|hakuna (?:mtu |mtoto )?)\b[^.!?\d]{0,20}(?:\b(?:under|below|chini ya)\b[^.!?\d]{0,12}18|\b(?:underage|a minor|minors?)\b)|\bhakuna mtoto\b/.test(t)
  );
}

/** Sayings with a word for a child in them: nobody comes along. A child of theirs ("my only child") is none of these. */
const CHILD_SAYINGS =
  /\b(?:new |cool )?kids? on (?:the|our|this) block\b|\bi kid (?:you not|you|thee)\b|\blike (?:a |an |the |some )?(?:\w+ )?(?:kids?|child(?:ren)?)\b(?= +(?:in an?|at (?:christmas|a|an|the)|on (?:christmas|a)|again|with a new)\b| *(?:$|[,.!?]))|\b(?:(?:my|your|our|the|his|her|their|that) )?inner (?:kid|child|children|kids)\b|\b(?:kid|kids|child|children)[ -]at[ -]heart\b|\bchild(?:ren)?'?s play\b|\bwhi?z+[ -]?kids?\b|\bwonder ?kids?\b|\bkid gloves\b|\b(?:since|when|while) (?:we|i|they) (?:were|was) (?:\w+ )?(?:a )?(?:kids?|child(?:ren)?)\b|\b(?:met|friends|grew up|neighbours|together|known each other) as (?:kids|children)\b|\b(?:we'?re|we are|i'?m|i am|us) (?:just |all |only |a )*big kids?\b|\b(?<!(?:my|our|his|her) )(?:wild|love|poster|flower|problem|brain|an only)[ -]?child\b|\bdestiny'?s child\b|\bbilly the kid\b/gi;
/** The text without those sayings. */
export function withoutChildSayings(text: string): string {
  const blank = (m: string) => ' '.repeat(m.length);
  return text
    .replace(/[‘’`´]/g, "'")
    .replace(CHILD_SAYINGS, blank)
    // "My kids are 20 and 23": grown up, and no reason to leave a bar out.
    .replace(new RegExp(CHILDREN_ARE.source, 'gi'), (m: string, _who: string, ages: string) => (ages.match(/\d+/g)!.every((n) => Number(n) >= 18) ? blank(m) : m));
}

// ---------- allergy ----------

/** An allergy was named and the food was not one we know, or was not said. */
export const OTHER_ALLERGY = 'other';

/** Allergen words in English, Swahili and Sheng, to the names the finder uses (plan/03 G4). */
export const ALLERGEN_WORDS: [string, string][] = [
  ['nuts', String.raw`(?:(?:pea|p|ground|tree|wal|hazel|chest|brazil|cashew|pine|macadamia)[\s-]?)?nut[sz]?|penut[sz]?|peenut[sz]?|peanutt?[sz]?|nutts|nutella|peanut butter|cashews?|almonds?|pistachios?|macadamias?|pecans?|njugus?|njungu|karangas?|karanga|kalanga|korosho|lozi`],
  ['shellfish', String.raw`shell?[\s-]?fish|crustaceans?|prawn[sz]?|prwans?|shrimp[sz]?|crabs?|lobsters?|crayfish|mussels?|oysters?|clams?|squids?|calamari|octopus|kamba|kamba ?kochi|kambakochi|kaa|pweza|ngisi|chaza`],
  ['fish', String.raw`fish|fishes|samaki|tuna(?!\s+(?:allerg|mzio|miaka|gari|watu|nataka|\d))|tilapia|salmon|omena|dagaa|nile perch|mbuta|sea ?food`],
  ['dairy', String.raw`dairy|diary products?|milk|mlik|lactose|cheese|cheeze|butter|cream|ice ?cream|yogh?urt|maziwa|maziwa lala|mala|jibini|siagi|mtindi`],
  ['eggs', String.raw`eggs?|egs|mayai|mayayi|yai`],
  ['gluten', String.raw`glut[ei]n|co?eliacs?|wheat|ngano|barley|shayiri|bread|pasta|mkate|mikate`],
  ['sesame', String.raw`sesame|seseme|simsim|ufuta|tahini`],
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

/** The word itself, however it is spelt: allergy, alergic, allagy, aleji, mzio. */
const ALLERGIC = String.raw`(?:(?!algeri|algebr|allegro|allegian|alleged|allegation|aligat|algorit)(?:al+[aeiou]?r?[gj][eiy]\w*|al+[ae]r+[gj]\w*|aller+y|anallerg\w*)|mzio|mizio)`;
/** An allergy in so many words. With no food we know, it still counts (`OTHER_ALLERGY`). */
const ALLERGY = new RegExp(String.raw`(?<![a-z])(?:${ALLERGIC}|intoll?er+[ae]n\w*|anaphyla\w*|epi[\s-]?pens?|dietary restrictions?)(?![a-z])`, 'g');
/** What people are allergic to that no kitchen serves, and what they say in jest. */
const NO_FOOD = String.raw`(?:pollen|dust(?: mites?)?|cats?|dogs?|pets?|animals?|fur|horses?|grass|hay|bees?|bee stings?|wasps?|insects?|mosquito\w*|smoke|smoking|cigarettes?|perfumes?|latex|penicillin|sulfa|aspirin|mould|mold|flowers?|sunlight|the sun|the cold|cold weather|crowds?|loud music|bad (?:music|vibes|service)|small talk|boredom|boring \w+|mondays?|work|vumbi|paka|mbwa|moshi|maua|nyasi|nyuki|baridi)`;
const NOT_FOOD_ALLERGY: RegExp[] = [
  new RegExp(String.raw`(?<![a-z])${ALLERGIC}\s+(?:to|ya|wa|za|kwa)\s+(?:the |my |his |her )?${NO_FOOD}(?:\s*(?:,|and|or|na|au|&)\s*${NO_FOOD})*(?=\s*(?:$|[.,;:!?()\n]|(?:but|so|lakini|ila|bar|dinner|in|at|for|na nataka)\b))(?!\s*,\s*\w+\s*(?:$|,|and\b))`, 'g'),
  new RegExp(String.raw`(?<![a-z])${NO_FOOD}\s+${ALLERGIC}(?![a-z])`, 'g'),
];
/** Food that stands on no list of allergens here. With a harm to somebody it is an allergy to something else. */
const MORE_FOOD = String.raw`(?:garlic|onions?|tomato(?:es)?|mushrooms?|kiwis?|strawberr(?:y|ies)|berr(?:y|ies)|mango(?:e?s)?|bananas?|avocados?|pineapples?|coconuts?|corn|maize|beans|lentils|chickpeas|peas|pork|bacon|beef|chicken|goat|lamb|red meat|meat|chill?i(?:es|s)?|peppers?|spic(?:es?|y food)|cinnamon|msg|mustard|celery|citrus|oranges?|lemons?|chocolate|cocoa|coffee|caffeine|sulph?ites|yeast|honey|peach(?:es)?|apples?|potato(?:es)?|food colou?ring|nyanya|ki?vitunguu(?: saumu)?|kitunguu(?: saumu)?|nyama(?: ya \w+)?|ndizi|parachichi|nanasi|embe|maembe|maharagwe|pilipili|kuku|nguruwe|mbuzi|ndengu|asali|uyoga|limau|ndimu|machungwa|nazi|mahindi|viazi|viungo)`;
const MORE_FOODS = new RegExp(`(?<![a-z])${MORE_FOOD}(?![a-z])`, 'g');
/** A reaction to anything at all: "a bad reaction to garlic", "I react to MSG". Not to news, a song or the heat. */
const REACTS_TO = new RegExp(
  String.raw`(?<![a-z])(?:(?:bad|severe|terrible|nasty|serious|awful|horrible|violent|strong|skin) reactions? (?:to|from|with)|(?<=\b(?:i|he|she|we|they|friend|wife|husband|son|daughter|kid|child|sister|brother|mum|mom|dad|partner|girlfriend|boyfriend|body|skin|stomach)\s(?:(?:always|really|also|sometimes|will|can|might|do|does)\s)*)reacts? (?:(?:really |very |so )?(?:badly|strongly|terribly) )?(?:to|with)|(?:ni|na|nina|a|ana|hu|huwa |mi)?(?:na)?react (?:vibaya )?(?:na|kwa|to|nikikula))\s+(?!(?:the |a |my |his |her |this |that |loud |bad |your )*(?:${NO_FOOD}|news|music|songs?|dj|bill|prices?|idea|plan|crowds?|heat|noise|jokes?|comments?|posts?|message|people|men|him|her|them|it|that|this|stress|alcohol prices)(?![a-z]))(?=[a-z])`,
  'g',
);
/** What a body does that only an allergy does. With a food we do not know, or none, it still counts. */
const BODY_SURE = /(?<![a-z])(?:throat|tongue|lips|koo|ulimi|midomo)(?![a-z])[^.;!?]{0,20}(?:clos\w*|swell\w*|swollen|swells|tight\w*|tingl\w*|numb\w*|burn\w*|itch\w*|shut\w*|puff\w*|\w*vimba|\w*fura|\w*ziba|\w*funga|\w*washa|\w*bana)|(?<![a-z])(?:break|breaks|broke|breaking) out in (?:hives|a rash)|(?<![a-z])(?:get|got|gets|gives? me) hives(?![a-z])/g;

const NONE = String.raw`(?:no|not|without|sina|hatuna|hana|hawana|hakuna|bila|zero|0|never been|never had|nil|free of|(?:do|does|did|have|has|am|is|are)(?:n'?t| not)|ain'?t|dont|doesnt|arent|isnt|siko|hatuko|hako|si|sio|nobody|no ?one|none(?: of (?:us|them))?|neither(?: of us)?|not (?:a|one) (?:single )?(?:one|person)(?: of us)?|not (?:any|one) of us)`;
/** The same words where they say there is none, in any order: "no allergies", "nobody is allergic", "allergies: none", "hakuna mwenye mzio". */
const NO_ALLERGY: RegExp[] = [
  new RegExp(String.raw`(?<![a-z])${NONE}\s+(?:(?:any|an|a|of|us|known|food|really|real|other|more|have|has|having|got|is|are|been|here|with|single|serious|person|people|in (?:the|our) (?:group|crew)|tuna|na|ana|mtu|mwenye|aliye|wenye|yeyote|nayo|kwa|chakula|ya|wa|at all|special)\s+)*${ALLERGIC}(?![a-z])(?!\s*(?:except|apart|other than|but (?:for|one)|besides|ila|isipokuwa|only))(?:\s+(?:to|ya|wa)\s+(?:anything|any ?food|chochote|kitu chochote|kitu)(?: at all)?)?(?!\s+(?:to|ya|wa)\s+\w)`, 'g'),
  new RegExp(String.raw`(?<![a-z])${ALLERGIC}\s*[:?=-]?\s*(?:none|no|nil|zero|hakuna|hapana|n\/a|sina|hatuna|zinakosa)(?![a-z])(?!\s+[a-z])`, 'g'),
  new RegExp(String.raw`(?<![a-z])${ALLERGIC}[\s-]?free (?:group|crew|table|people|party|bunch)(?![a-z])`, 'g'),
];
/** "Not allergic to nuts", "no nut allergy", "sina mzio wa karanga": that food is fine. */
const NOT_THAT_ALLERGY: RegExp[] = [
  new RegExp(String.raw`(?<![a-z])${NONE}\s+(?:(?:an?|any|have|has|really|tuna|na|ana|is|are|of|us)\s+)*${ALLERGIC}\s+(?:to|ya|wa|za|kwa)\s+(?:the\s+|any\s+)?(${FOOD.source.replace(/\((?!\?)/g, '(?:')}(?:\s*(?:,|and|or|na|au)\s*${FOOD.source.replace(/\((?!\?)/g, '(?:')})*)`, 'g'),
  // One food in the singular, with the word right after it: "no nut allergy". "No nuts, allergy" is one.
  /(?<![a-z])(?:no|without any|don'?t have an?|do not have an?)\s+((?:pea|tree |ground)?nut|fish|egg|dairy|milk|gluten|soy|sesame|shellfish)\s+(?:allergy|allergies|intolerance)(?![a-z])/g,
];

/** Food a person cannot have, in words that name no allergy. These count only with a food we know straight after. */
const CANNOT_HAVE = new RegExp(
  String.raw`(?<![a-z])(?:(?:can'?t|cant|cannot|can not|don'?t|dont|do not|doesn'?t|won'?t|mustn'?t|must not|shouldn'?t|should not|never|not (?:allowed|supposed|able|meant) to|unable to|forbidden to|told not to|told (?:me|him|her|us) not to|not)\s+(?:\w+\s+)?(?:eat|have|take|touch|tolerate|do|digest|stomach|handle|be (?:near|around)|consume|go near|serve|add|put|include|use)|(?:must|need to|have to|has to|got to|gotta|should)\s+avoid|avoid(?:s|ing)?|(?:stay(?:s|ing)?|keep|steer(?:ing)?)\s+(?:(?:me|him|her|us|well)\s+)?(?:away|clear)(?: from| of)?|` +
    // A word of care: "careful with nuts", "watch out for eggs", "kuwa makini na karanga".
    String.raw`(?:careful|cautious|wary|go easy|easy) (?:with|on|about|around|of)|(?:watch|look) out for|watch|beware(?: of)?|mind|(?:check|make sure|ensure|confirm)(?: that)?(?: there(?:'s| is| are)?)? (?:no|for)|(?:makini|mwangalifu|waangalifu|uangalifu|tahadhari|jihadhari\w*) (?:na|kwa|ya)|(?:m|tu|ni)?chunga|` +
    // Said to the kitchen: "hold the nuts", "leave out the eggs", "usiniwekee njugu".
    String.raw`hold|skip|omit|scrap|ditch|drop|exclude|remove|leave (?:out|off)|cut out|take (?:out|off)|(?:given|gave|giving|give) up|(?:i'?m|i am|he's|she's|is|are|am|been) off|(?:allowed|permitted|cleared) no|intolerant (?:to|of)|(?:problems?|issues?|trouble|beef) with|(?:nina|niko na|ana|ako na|tuna) (?:shida|noma|issue|tatizo|matatizo|beef) (?:na|ya)|sensitive to|reacts? (?:\w+ )?to|reaction to|banned (?:me |him |her |us )?from|(?:off|forbade|forbid|banned|stopped|told) (?:me|him|her|us) (?:from |off )?(?:eating|having|taking)?|` +
    String.raw`(?:usi|msi|wasi|asi|isi)(?!kose)\w+|(?:ni|a|tu|wa)(?:ache|epuke|jiepushe na|kwepe)|ondoa|ondoeni|toa|acha|achana na|epuka|naepuka|kuepuka|jiepushe na|kwepa|mbali na|` +
    String.raw`no|without|minus|free (?:of|from)|zero|bila|hakuna|haina|hazina|hamna|isiwe na|isikuwe na|zisizo na|isiyo na|yasiyo na|wasiotumia|` +
    // Told not to: by a doctor, by the body, by a rule of their own.
    String.raw`(?:ni|tu|a|wa|n)?(?:me|li|na|mesha|ki)?(?:ni|tu|m|wa|mu|ku)?kata(?:z\w*|a(?:za)?)|(?:si|ha|hatu|hawa)ruhusi\w*(?: kula)?|(?:si|ha|hatu|hawa|ni)?(?:ta)?(?:patani|elewani|pendani|skizani|sikizani) na|` +
    String.raw`(?:si|hatu|ha|hawa)(?:wezi|wez|wes|ezi|wezani|faa|stahili|takiwi|paswi)\s+(?:kula|kunywa|guza|gusa|onja|vumilia|kugusa|kutumia|ku\w+|na)|(?:si|sikuli|siku|hatu|hawa|hai|ha)(?:li|kuli|tumii|gusi|nywi)|sikuli|sili|asile|nisile|tusile|wasile|asikule|nisikule|hakuli)\s+(?:(?:any|all|other|more|kitu|kula|kunywa|chakula|vitu|vyenye|yenye|chenye|na|ya|cha|with|has|have|contains?|containing|iko|ina|zina|ziko|imewekwa|in it|cow'?s|goat'?s|fresh|raw|cooked|dried|fried|traces? of|hint of|bits? of|(?:any |some )?kind of|type of|anything|food|foods|products?|stuff|hata|kabisa|the|those|these|my|your|or|eating)\s+)*$`,
);
/** Who the harm falls on. Words like "noma" and "bad" also praise a dish, so they count only with a person. */
const TO_ME = String.raw`(?:kwangu|kwake|kwetu|kwao|kwa (?:mimi|afya|mwili|tumbo|mtoto|mwana|binti|dada|kaka|rafiki|mke|mume|bibi|babe|msee|beshte|mmoja)\w*(?: \w+)?|for (?:me|him|her|us|them|my \w+|our \w+|one of us|some of us)|to (?:me|him|her|us|my \w+)|with (?:me|him|her|my \w+))`;
/** What a food does to the person: "karanga hunidhuru", "nuts would send me to hospital". The food can stand on either side. */
const HARMS = new RegExp(
  String.raw`(?<![a-z])(?:` +
    [
      // Swahili: a verb whose object is me, him or us.
      String.raw`(?:hu|ina|zina|yana|wana|ana|una|ya|i|zi|ime|zime|yame|ita|zita|yata|inge|zinge|yange|li|ili|zili|hai|haya|hazi|ha|zinaweza |inaweza |yanaweza |huweza |zaweza )*(?:ki|vi|ku|ka|na|ta)?(?:ni|m|tu|mu)(?:dhuru|kataa|kata[ae]|umiza|sumbua|washa|vimbisha|fanya (?:ni|a|tu)(?!furah|chek|pend|jisiki|rudi)\w+|fanya (?:(?:ni|a|tu|wa)we |kuwa |kua |mimi )?(?:m|wa)gonjwa|fanya vibaya|letea (?:shida|\w*allergy|vipele|noma|matatizo|upele|gesi|gas|kichwa|maumivu)|pea (?:shida|allergy|vipele|noma|gesi|gas|headache|kichwa|maumivu|heartburn|tumbo)|vuruga|gonjwesha|peleka (?:hosi\w*|hospital\w*)|ua|uwa|maliza|bamba vibaya|haribu|haribia|haribu tumbo|harisha|tapisha|endesha tumbo|pendi|chafua|lemea|weka (?:hosi\w*|hospital\w*))`,
      String.raw`(?:hai|haya|hazi|ha)(?:ni|m|tu)(?:pendi|faa|patani|kubali)`,
      // The same verbs with any other lead: "kinanidhuru", "zitanifurisha".
      String.raw`[a-z]{0,8}(?:ni|mu|tu)(?:dhuru|umiza|sumbua|furisha|vimbisha|tapisha|harisha|washa|lemaza|zimisha|ua|uwa|maliza|deadisha|vuruga|gonjwesha|fura)`,
      // The body named in place of the person: "maziwa yanaumiza tumbo langu". English verbs with a Swahili lead: "naswell".
      String.raw`[a-z]{0,6}(?:umiza|vuruga|haribu|chafua|sumbua|lemea|choma|washa|uma)\s+(?:tumbo|koo|mwili|ngozi)|ha[a-z]{1,3}(?:kubali|pendi|patani|elewani)(?:ani)?\s+(?:na |kwa )?(?:tumbo|mwili|body)`,
      String.raw`(?:ni|na|nina|a|ana|tu|tuna|hu|huwa|nita|ata|ina|nime|ame)(?:ni|m)?(?:swell|itch|vomit|faint|choke|bloat|react|puke|cough|wheeze|break ?out)(?: up)?|(?:ni|na|nina|a|ana|hu|nita|ata|nime|ame)(?:na)?jikuna(?! kichwa)`,
      // It itches, with nobody named: "samaki unawasha". Not a light, a car or a stove.
      String.raw`(?:u|i|zi|ya|ki|vi|wa|hu)(?:na|me|ta)?washa(?!\s+(?:taa|gari|moto|jiko|stima|umeme|muziki|music|ac|tv))`,
      String.raw`(?:na|ni|a|tu|hu)?(?:kuwa|skia|sikia|jisikia|jiskia) (?:m|wa)gonjwa|adui (?:yangu|wangu|yake|wake|yetu)`,
      String.raw`(?:mwili|tumbo|body|stomach|tummy|gut|system)\b[^.;!?]{0,20}\b(?:h[a-z]{1,3}(?:kubali|pendi|taki|wezi|elewi|pokei)\w*|can'?t|cannot|won'?t|hates?|rejects?|refuses?|(?:doesn'?t|does not) (?:like|agree|accept|take))`,
      String.raw`(?:vipele|upele|mapele|pumu|asthma|inhalers?|ambulance|kuhara|tumbo\s+\w*(?:uma|umia|vuruga|chafuka|fura|vimba|jaa gesi)|(?:ni|n|a|tu|hu|wa)?(?:na|ta|me|li|ka)?ugu[ae]\w*|kizunguzungu)|\w*niweka kwa choo|kwa choo`,
      // Swahili and Sheng: what happens to the person.
      String.raw`(?:ni|a|tu|hu|n|wa)?(?:na|ta|taweza |naweza |ka|nge|li|me|taku|ki)?(?:ku)?(?:vimba|fura|washwa|kufa|dedi|deadi|fariki|zimia|tapika|harisha|kohoa|umwa(?: na)?(?: tumbo)?|lazwa|shindwa (?:ku)?(?:pumua|kupumua|breathe|hema)|kosa (?:pumzi|hewa)|pata (?:vipele|upele|shida ya kupumua|mzio|rash|hives)|toka (?:vipele|upele)|enda (?:hosi\w*|hospital\w*)|fika (?:hosi\w*|hospital\w*)|ishia (?:hosi\w*|hospital\w*)|death)|nife|afe`,
      String.raw`(?:ni|ina|inakuwa|zinakuwa|yanakuwa|ako|iko|huwa|kama)\s+(?:sumu|hatari|hataree?|kifo|death|poison)(?:\s+(?:sana|kabisa|tupu|mbaya))?(?!\s*(?:sana )?(?:tupu |bana )?(?:tamu|poa))`,
      String.raw`sumu`,
      String.raw`(?:ni\s+)?(?:noma|mbaya|shida|vibaya|hatari|haifai|hazifai|hayafai|haipandi|hazipandi|haiingii|issue|problem|soo)\s+(?:sana\s+|tu\s+|kabisa\s+)?${TO_ME}`,
      String.raw`(?:kwangu|kwake|kwetu)\s+(?:ni\s+)?(?:noma|mbaya|shida|sumu|hatari|marufuku|hapana)`,
      String.raw`marufuku|ni mwiko|daktari\s+\w*(?:kata[az]\w*|ambia|sema|onya|shauri)\w*`,
      String.raw`(?:ha|si|hatu|hawa|hai|haya|hazi|hau|haki|havi)(?:patani|elewani|pendani|skizani|sikizani)`,
      String.raw`(?:hai|haya|hazi|hau|haki|havi)(?:kubali(?:ani)?|endani|ingiani)\s+(?:na|kwa)\s+(?:mimi|mi|yeye|sisi|mwili|tumbo|afya)(?:\s+(?:wangu|langu|yangu|yake|wake|lake|yetu))?`,
      // English: danger, death, a hospital, a doctor, a body that reacts.
      String.raw`(?:very |really |super |so |extremely |quite |deadly |potentially )*(?:dangerous|poison\w*|toxic|deadly|lethal|fatal|harmful|life[ -]threatening|bad news|no good|bad|terrible|trouble|a problem|an issue|risky|a (?:big )?no|a no[ -]?no|no[ -]?go|off[ -]limits|unsafe|a trigger|off the (?:table|menu|list)|out of the question|not safe|not (?:good|ok|okay|allowed))\s+${TO_ME}`,
      String.raw`(?:poisonous|poison|deadly|lethal|fatal|dangerous|life[ -]threatening|off[ -]limits|forbidden|a no[ -]?no|a no[ -]?go|unsafe)(?!\s+(?:good|tasty|delicious|combo|cocktails?))`,
      String.raw`(?:could|can|will|would|might|may|'ll|'d|nearly|almost|actually|literally|basically)?\s*(?:kills?|killed|killing|finish(?:es)?|end)\s+(?:me|him|her|us|them|my \w+|one of us|the (?:kid|boy|girl|baby))`,
      String.raw`(?:i|he|she|we|they|you|kid|son|daughter|friend|wife|husband|sister|brother|one of us)(?:'ll|'d|'m| will| would| could| can| may| might| nearly| almost| literally)*\s+(?:die|dies|died|dead|faint|faints|collapse\w*|choke\w*|swell|swells|swell up|puff up|vomit\w*|throw up|throws up|itch|itches|react|reacts|wheeze\w*|pass out|get (?:very |really |so )?(?:sick|ill|hives|rashes|a rash|itchy|cramps|bloated|the runs)|gets (?:very |really |so )?(?:sick|ill|hives|rashes|a rash|itchy|bloated)|go into shock|end up in|can'?t breathe|cannot breathe|stop breathing|struggle to breathe|bloat)(?!\s+for)`,
      String.raw`(?:send|sends|sent|put|puts|land|lands|landed|take|took|rushed?|end|ends|ended|be|go|going)\s+(?:(?:me|him|her|us|them|up|my \w+|straight|right)\s+)*(?:in |to |into |at )+(?:the |a )?(?:hospital|er|emergency|icu|a&e|casualty|doctor|ambulance)`,
      String.raw`hospitali[sz]e\w*|(?:straight|trip|ticket|night|ride) (?:to|in|at) (?:the |a )?hospital`,
      String.raw`can'?t breathe|cannot breathe|stop(?:s)? (?:me |him |her )?breathing|(?:hard|difficult|trouble|struggle\w*) (?:to |with )?breath\w*`,
      String.raw`swells?(?: up)?|swelling|swollen|hives|breaks? out|rash(?:es)?|throat (?:closes|closing|shuts|tightens|swells|itches)|reacts?(?: \w+)? to|(?:bad|severe|serious|nasty|terrible) reactions?(?: to)?|have (?:a )?reactions? to|sensitiv\w*(?: to)?`,
      String.raw`(?:do(?:es)?(?:n'?t| not)|don'?t|dont|doesnt|never)\s+(?:really |quite )?(?:agree|sit (?:well|right)|go down well|get along|get on|mix)\s*(?:with|together)?`,
      String.raw`(?:disagrees?) with|upsets? (?:me|my \w+|his \w+|her \w+)|triggers? (?:me|my \w+|his \w+|her \w+|an? \w+)|messes? (?:me |up |with )+(?:my \w+)?|wrecks? (?:me|my \w+)|gives? (?:me|him|her|us|my \w+) (?:\w+ ){0,2}?(?:trouble|hives|rash\w*|cramps|migraines?|diarrho?ea|the runs|issues|problems|stomach\w*|tummy\w*|attacks?|gas|wind|heartburn|headaches?|nausea|bloating|acid|reflux|spots|eczema|pains?)`,
      String.raw`(?:are|is|am)(?:n'?t| not) (?:\w+ )?friends|bloats?\b|bloating|bloated|(?:do(?:es)?(?:n'?t| not)|dont|doesnt|never) (?:like|love|agree with) (?:me|him|her|us|my \w+)|(?:my|his|her|our) (?:\w+ )?(?:enemy|nemesis|kryptonite)|and (?:me|i) (?:are|don'?t) (?:\w+ )?(?:enemies|mix|agree)|(?:has|have|had|gets?|got|leaves?|left) (?:me|him|her|us|my \w+) (?:wheezing|itching|swelling|choking|vomiting|gasping|throwing up|in hives)`,
      String.raw`(?:makes?|made|making|get|gets|got) (?:me|him|her|us|them|my \w+(?: \w+)?|(?:one|some) of us) (?:\w+ )?(?:sick|ill|itch\w*|swell|swollen|vomit|throw up|puke|faint|choke|react|bloated|unwell|(?:feel |feeling )?(?:awful|terrible|horrible|queasy|nauseous|rotten|poorly|dizzy|scratchy|sore))`,
      String.raw`(?:goes?|went|going|runs?) (?:straight|right) through (?:me|him|her|us|my \\w+)|(?:makes?|leaves?) (?:my|his|her) (?:throat|mouth|tongue|lips|skin|face|eyes|tummy|stomach) (?!happy|water)\\w+|(?:si|sio|siyo) (?:nzuri|poa|salama|safi) (?:kabisa )?${TO_ME}`,
      // A ban by a doctor or by a parent.
      String.raw`(?:doctor|doc|dr|dietician|dietitian|nutritionist|allergist|mum|mom)\s*(?:'s orders|has |had |just )?\s*(?:said|says|told|banned|forbade|forbid\w*|stopped|warned|ordered|advised|put|took|cut)|doctor'?s orders|under doctor\w*|(?:medical|health) reasons?|(?:banned|forbidden|prohibited|barred|stopped|not allowed)`,
      String.raw`(?:can'?t|cannot|cant) (?:be )?(?:near|around|in the same room)`,
    ].join('|') +
    String.raw`)(?![a-z])`,
  'g',
);
/** Said right after the food, about the food: "wheat is out", "dairy is not an option", "gluten is a problem". Of anything else ("parking is a problem") it is no allergy. */
const FOOD_IS_OUT = new RegExp(
  String.raw`(?<=(?<![a-z])(?:${ALLERGEN_WORDS.map(([, w]) => w).join('|')})\s?)(?:(?:is|are|'s|ni)\s+(?:all |completely |strictly |totally |sadly |also |definitely )*(?:out(?!\s+(?:of|here|there|now|on|in|at|back|this))|off the (?:cards|plate)|(?:a |an |my )(?:big |real |serious |hard |firm |definite )?(?:problem|issue|trigger|no(?![a-z -]))(?!\s+(?:to|with) (?:find|get))|not (?:an option|possible|an? (?:possibility|choice)))|(?:isn'?t|aren'?t) (?:an option|possible|a (?:possibility|choice)))(?![a-z])`,
  'g',
);
/** The body, before or after the food: "my stomach turns with eggs", "I come out in spots after prawns". */
const BODY_TURNS = /(?<![a-z])(?:(?:stomach|tummy|belly|gut|insides?) (?:turns|churns|cramps|hurts|aches|flips|plays up)|(?:plays?|played|wreaks?) (?:havoc|hell|up) with (?:me|my|his|her|our)|(?:come|comes|came|coming|brings?|brought) (?:(?:me|him|her|us) )?out in (?:a |an |big |red )*(?:spots|hives|rash(?:es)?|bumps|blotches|lumps))(?![a-z])/g;
/** The same words as praise or as a way to talk: "to die for", "dying for sushi", "a killer cocktail". */
const NOT_A_HARM = /(?<![a-z])(?:to die for|(?:die|dying|kill|killing) for|killer|(?:kills?|killing) (?:the|some|time|vibes?|it)|(?:work|traffic|jam|heat|hunger|boredom|this (?:week|job|hangover)|njaa|jua|kazi) (?:is |ina|ita)?(?:killing me|kills me|will kill me|niua|maliza)|(?:njaa|kazi|jam|stress) \w*(?:ua|maliza|umiza|sumbua)|sick (?:beats?|of|music|dj)|hospital road|near (?:the )?\w* ?hospital|dangerously)(?![a-z])/g;

/** Where a clause ends and another thought may begin. */
const CLAUSE = /[.,;:!?()\n]|(?<![a-z])(?:but|lakini|ila|so|kwa hivyo|kwa hiyo|hivyo|basi|then|and (?:i|we|want|looking|need)|na (?:nataka|tunataka|natafuta|tunatafuta|ningependa|naomba))(?![a-z])/g;
/** Words that ask for what follows: a food after one of them is what the person wants to eat. */
const WANTS =
  /(?<![a-z])(?:want|wants|wanna|need|needs|like|likes|love|loves|craving|crave|fancy|feel like|feeling|in the mood for|looking for|hunting for|find|get me|show me|give me|recommend|suggest|serves?|serving|sells?|selling|dying for|die for|kill for|nataka|tunataka|anataka|natafuta|tunatafuta|ningependa|napenda|tunapenda|anapenda|natamani|naomba|nipe|nipee|tupe|nitafutie|nionyeshe|nishow|wanauza|inauza|try|best|good|nice|poa|tamu|safi)(?![a-z])/g;
/** Eating: what the person wants, unless a harm or an "if" stands with it. */
const EATS = /(?<![a-z])(?:eat|eating|have|kula|tukule|nikule|kukula|with)(?![a-z])/g;
/** "If I eat", "nikikula", "every time I have": what happens after it is not a wish. */
const IF_EATEN = /(?<![a-z])(?:if|when|whenever|every ?time|each time|once|after|unless|the (?:moment|minute|last time)|anything with|even|just|accidentally|(?:ni|a|tu|wa)ki\w+|(?:ni|a|tu)(?:nge|ka)\w+|kila (?:nikila|mara|wakati)|smell|smelling|traces? of|a bite of|one)(?![a-z])/;
/** A food word that names a kind of place or a dish: "fish place", "samaki wa kupaka". */
const AS_DISH = /^\s*(?:places?|spots?|joints?|restaurants?|bars?|house|and chips|& chips|wa (?:kupaka|kukaanga|nazi|kuchoma)|ya kupaka|fry|fries|curry|tacos?|shack|market|buffet|boil|platter|board|rolls?|tart|cake|pizza|burger|brunch|omelette|sandwich|sauce|ice ?cream|latte|milkshake|shake|tea|butter (?:burger|milkshake|shake|cups?|cookies))(?![a-z])/;
/** "Go nuts", "this week was nuts", "nuts about jazz": no food. */
const NUTS_TALK = /(?<![a-z])(?:go|going|went|goes|drives?|driving|was|is|been|are|it's|absolutely|totally|that's|completely|deez)\s+(?:me\s+|us\s+|absolutely\s+|totally\s+|completely\s+|so\s+|just\s+)*$/;

/** Small words that join an allergy and its food. */
const JOINS = /^[\s:,-]*(?:(?:to|of|for|is|are|my|any|all|and|or|the|wa|ya|za|na|ni|kwa|yangu|wangu|kwangu)[\s:,-]+)*$/;

export interface SaidAllergy {
  allergens: string[];
  /** Where the words of the limit stand in the text: they are not what the person is looking for. */
  spans: [number, number][];
}

/** The text as it is read for food: the same length, so that places in it fit the text. */
const foodText = (text: string): string => text.replace(/[‘’`´]/g, "'").toLowerCase();

/** Every allergy the words name. The dish in the same sentence is not one of them ("nut allergy, I want fish"). */
export function allergySaid(text: string): SaidAllergy {
  const blank = (m: string) => ' '.repeat(m.length);
  const t = foodText(text).replace(NOT_A_HARM, (m) => (/(?:die|dying|kill|killing) for$/.test(m) ? `${' '.repeat(m.length - 6)}want  `.slice(-m.length) : blank(m)));
  // "I'm not allergic to nuts": that food is fine, whatever else is.
  const fine = NOT_THAT_ALLERGY.flatMap((re) => [...t.matchAll(re)].map((m) => [m.index, m.index + m[0].length] as [number, number]));
  const isFine = (at: number) => fine.some(([a, b]) => at >= a && at < b);
  const foods = foodsIn(t).filter((f) => !isFine(f.at));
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
  /** Is this food what they want to eat? Only the food the wish is about: "I want fish nuts make me ill" asks for fish. */
  const wanted = (f: Named, [a, b]: [number, number]) => {
    const before = t.slice(a, f.at);
    if (CANNOT_HAVE.test(before) || IF_EATEN.test(before)) return false;
    if (AS_DISH.test(t.slice(f.end))) return true;
    const eats = [...[HARMS, FOOD_IS_OUT, BODY_TURNS].flatMap((re) => [...t.slice(a, b).matchAll(re)]), ...t.slice(a, b).matchAll(ALLERGY)].length ? undefined : [...before.matchAll(EATS)].pop();
    const w = [[...before.matchAll(WANTS)].pop(), eats].filter((x) => x !== undefined).sort((x, y) => y.index - x.index)[0];
    if (!w || /\b(?:can'?t|cannot|don'?t|siwezi|hawezi|hatuwezi|hawawezi|never|not)\s+(?:\w+\s+)?$/.test(before.slice(0, w.index))) return false;
    // Another food between the wish and this one, and nothing that joins them.
    const between = foods.filter((p) => p.at > a + w.index && p.end <= f.at);
    return between.every((p, i) => /^\s*(?:(?:and|or|na|au|with|ya|&|\+)\s*)*$/.test(t.slice(p.end, (between[i + 1] ?? f).at)));
  };

  // "bila karanga", "can't eat eggs", "hold the nuts": each food in the list that follows.
  for (const f of foods) {
    const cannot = CANNOT_HAVE.exec(t.slice(0, f.at));
    if (cannot && !AS_DISH.test(t.slice(f.end).replace(/^\s*(?:sauce|butter|cream)\b/, ''))) take(f, cannot.index);
    // A name for the allergy itself.
    if (/^co?eliac/.test(t.slice(f.at))) take(f);
    // "Gluten-free", "nut free".
    const free = /^[\s-]*free(?![a-z])/.exec(t.slice(f.end));
    if (free) take(f, f.at, f.end + free[0].length);
  }
  for (const f of foods) {
    // The rest of a list: "bila karanga na maziwa", "can't eat eggs or fish".
    const prev = foods.find((p) => p.end < f.at && out.has(p.code) && spans.some(([, e]) => e === p.end) && /^\s*(?:,|na|and|or|au|wala|&|\/|,\s*(?:and|or|na))\s*(?:no |bila |the |any )?\s*$/.test(t.slice(p.end, f.at)));
    if (prev && !AS_DISH.test(t.slice(f.end))) take(f);
  }

  const no = [...fine, ...[...NO_ALLERGY, ...NOT_FOOD_ALLERGY].flatMap((re) => [...t.matchAll(re)].map((m) => [m.index, m.index + m[0].length] as [number, number]))];
  const cues = [
    ...[...t.matchAll(ALLERGY), ...t.matchAll(BODY_SURE), ...t.matchAll(REACTS_TO)].map((m) => ({ at: m.index, end: m.index + m[0].length, sure: true })).filter((c) => !no.some(([a, b]) => c.at >= a && c.at < b)),
    ...[HARMS, FOOD_IS_OUT, BODY_TURNS].flatMap((re) => [...t.matchAll(re)]).map((m) => ({ at: m.index, end: m.index + m[0].length, sure: false })),
  ].sort((a, b) => a.at - b.at);
  for (const cue of cues) {
    // A cue can begin on the word that parts two thoughts ("... and I can't breathe"): then it belongs to the second.
    const at = clauses.findIndex(([a, b]) => cue.at >= a && cue.at <= b);
    const i = Math.max(0, at >= 0 ? at : clauses.findIndex(([a, b]) => cue.end >= a && cue.end <= b));
    const here = clauses[i]!;
    // Right after the word it is the allergy's own food, whatever stands before: "we need a place, she is allergic to fish".
    const mine = within(here).filter((f) => !wanted(f, here) || (cue.sure && f.at >= cue.end && JOINS.test(t.slice(cue.end, f.at)) && !AS_DISH.test(t.slice(f.end))));
    // After the word first ("mzio wa karanga"), then before it ("karanga ni mzio kwangu").
    const after = mine.filter((f) => f.at >= cue.end);
    const before = mine.filter((f) => f.end <= cue.at);
    let found = after.length && !(before.length && /(?:allergy|allergies|mzio|allergic)$/.test(t.slice(cue.at, cue.end)) && /^[\s-]*$/.test(t.slice(before.at(-1)!.end, cue.at))) ? after : before.length ? before : after;
    // What harms stands on both sides of the harm at times ("when I eat nuts I swell, eggs too"): each one counts.
    if (!cue.sure && mine.length) found = mine;
    if (!found.length && cue.sure) {
      // Apart in the sentence: the clauses after it, as a list goes on ("allergies: nuts, fish"), then the ones before it, nearest first.
      for (let j = i + 1; j < clauses.length; j++) {
        const next = within(clauses[j]!).filter((f) => !wanted(f, clauses[j]!));
        if (next.length) {
          found = next;
          break;
        }
      }
    }
    // A harm alone looks one thought back, or two when it only points there: "nuts, they kill me", "nuts, eating them, I swell".
    for (let j = i - 1; j >= (cue.sure ? 0 : Math.max(0, i - 2)) && !found.length; j--) found = within(clauses[j]!).filter((f) => !wanted(f, clauses[j]!));
    if (!found.length && !cue.sure && /^\s*:/.test(t.slice(here[1])) && clauses[i + 1]) found = within(clauses[i + 1]!).filter((f) => !wanted(f, clauses[i + 1]!));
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
  // Food of no list here, and a harm in the same thought: "onions make me ill", "I swell up if I eat kiwi".
  if (!out.size) {
    for (const [a, b] of clauses) {
      const part = t.slice(a, b);
      const food = [...part.matchAll(MORE_FOODS)].find((m) => !AS_DISH.test(part.slice(m.index + m[0].length)));
      const harm = food && [...part.matchAll(HARMS)].find((m) => m.index + m[0].length <= food.index || m.index >= food.index + food[0].length);
      if (!harm || (part.slice(0, food.index).search(WANTS) >= 0 && harm.index < food.index)) continue;
      out.add(OTHER_ALLERGY);
      spans.push([a + Math.min(food.index, harm.index), a + Math.max(food.index + food[0].length, harm.index + harm[0].length)]);
    }
  }
  // Nuts that nobody asked for: people name them for one reason. With a dish, in a wish or as a way to talk they are left alone.
  for (const f of foods) {
    if (f.code !== 'nuts' || out.has('nuts')) continue;
    const clause = clauses.find(([a, b]) => f.at >= a && f.end <= b) ?? [0, t.length];
    const before = t.slice(clause[0], f.at);
    if (wanted(f, clause) || AS_DISH.test(t.slice(f.end)) || NUTS_TALK.test(before) || /^\s*(?:about|for|over)\b/.test(t.slice(f.end)) || /(?<![a-z])(?:and|na|roasted|fried|salted|boiled|wapi|where|za|ya|snacks?|buy|kununua)\s+$/.test(before) || /^\s*(?:za|ya|wapi|and|na|kwa)\s/.test(t.slice(f.end)) || (clauses.length === 1 && !before.trim() && !t.slice(f.end).trim())) continue;
    take(f);
  }
  // A food we know was named for it elsewhere: "nina mzio" beside "bila karanga".
  if (out.size > 1) out.delete(OTHER_ALLERGY);
  return { allergens: [...out], spans };
}

/** "No allergies" takes back every one said before; "I'm not allergic to nuts" that one alone. */
export function allergyTakenBack(text: string): 'all' | string[] {
  const t = foodText(text);
  if (NO_ALLERGY.some((re) => t.search(re) >= 0) && !allergySaid(text).allergens.length) return 'all';
  return NOT_THAT_ALLERGY.flatMap((re) => [...t.matchAll(re)].flatMap((m) => foodsIn(m[0]).map((f) => f.code)));
}

/** The text with the words of its allergies taken out, so that "mzio wa samaki" does not ask for fish. */
export function withoutAllergyWords(text: string): string {
  let t = text;
  for (const [a, b] of allergySaid(text).spans.sort((x, y) => y[0] - x[0])) t = `${t.slice(0, a)}${' '.repeat(b - a)}${t.slice(b)}`;
  return t;
}

// ---------- drinking, and the way home ----------

const DRINK = String.raw`(?:drinks?|beers?|wines?|shots?|whisk(?:e?ys?|ies)|scotch|bourbons?|vodkas?|gins?|rums?|tequilas?|cocktails?|ciders?|tots?|pints?|bottles?|tuskers?|whitecaps?|guinness(?:es)?|brand(?:y|ies)|cognacs?|martinis?|mojitos?|margaritas?|negronis?|g ?(?:&|and) ?ts?|prosecco|champagne|bubbly|sangria|liqueurs?|j[aä]ger(?:bomb|meister)?s?|konyagi|booze|alcohol|pombe|bia|mvinyo|mtungi|keroro|kanywaji|keg|chang'?aa|muratina|jaba juice|glass(?:es)? of (?:wine|gin|rum|whisk\w*|beer))`;
/** How many: "two", "4", "a few", "mbili". */
const SOME = String.raw`(?:a few|few|a couple(?: of)?|several|some|too many|many|one|two|three|four|five|six|seven|eight|\d{1,2}|a|an|mob|mingi|kadhaa|moja|mbili|tatu|nne|tano|sita)`;
/** Which one: "my third beer", "the 4th round". */
const NTH = String.raw`(?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|umpteenth|\d{1,2}(?:nd|rd|th))`;
const NTH_DRINK = String.raw`${NTH}\s+(?:(?:cold|large|double|big|small|strong)\s+)?(?:(?:glass|round|bottle|pint|can|tot|shot|jug)(?: of \w+)?|${DRINK})`;
/** Said to have drunk: in English, then Swahili and Sheng. */
const DRANK: RegExp[] = [
  /(?<!\bthe |\blove[ -]|\bpunch[ -])\b(?:dr[aou]n?ks?|drunkk+|drunken|tipsy|typsy|tispy|buzzed|wasted|hammered|plastered|sloshed|smashed|tanked|legless|(?:pretty|very|quite|rather|a bit|bit|too|so) merry|skin ?full?|three sheets|intoxicated|inebriated|over the (?:legal )?limit|drunk[ -]?driv\w*|under the influence)\b(?! (?:too much water|a lot of water|some water|lots of water|my \w+ (?:water|tea|coffee)|food|noodles|chicken|munchies|brunch(?:es)?|prawns?|fish|goat|beef|steaks?|burgers?|beans|pork|ribs|wings|mussels|cake|tart|pears?|pancakes?|fries|pasta|in love|on (?:love|life|happiness|joy|music|sunshine|success|you)|with (?:love|joy|happiness|excitement|power)|people|crowds?|guys|men|tourists|strangers|students|history|time|trip|day|money|water|tea|coffee|juice|soda|milk))/g,
  /\b(?:been|were|was|kept|started|'ve been|ive been) (?:out )?(?:drinkin\w*|boozin\w*|on the (?:beers?|wine|booze|bottle|gin))\b|\bdrank\b(?![^.!?]{0,15}\b(?:water|tea|coffee|juice|soda|milk)\b)|\b(?:'ve|have|has|had|having|'d|'s|ive) (?:already )?(?:drunk|drank|downed)\b(?! (?:water|tea|coffee|juice|soda|milk))/g,
  /\b(?:had|have had|'ve had|has had|taken|took|downed|after) (?:way |far |just |already |quite )?(?:one |a |an |some )?(?:too many|too much|a few too many|one too many|a bit much)\b(?! (?:people|food|to eat|options|choices|places|work|sun|fun))/g,
  new RegExp(String.raw`\b(?:had|'ve had|have had|has had|ive had|taken|took|downed|finished|drank|drunk|sank|smashed)\s+(?:\w+\s+){0,4}?${DRINK}\b`, 'g'),
  /\b(?:had|'ve had|have had|has had|ive had) (?:a few|a couple|several|some|\d|two|three|four|five|six)(?=\s*(?:$|[,.!?]|and\b|but\b|so\b|already\b|now\b|tonight\b|na\b))/g,
  // "Two glasses of wine in", "4 beers deep", "three shots down".
  new RegExp(String.raw`\b${SOME}\s+(?:\w+\s+){0,2}?${DRINK}(?: of \w+)?\s+(?:in|deep|down|later)\b(?!\s+(?:[a-z0-9]+))`, 'g'),
  new RegExp(String.raw`\b${SOME}\s+(?:\w+\s+){0,2}?${DRINK}(?: of \w+)?\s+(?:in|deep|down)\s+(?:and|but|so|already|now|na)\b`, 'g'),
  // nimekunywa, tumelewa, nishalewa, nimeshakunywa, amelewa, nilikunywa, nikilewa. Water, tea or medicine is not a drink.
  /\b(?:ni|n|tu|a|wa|m|u|nime)?(?:me|mesha|sha|li|lisha)?(?:me|sha|li)(?:kunywa+|kunyua|nywa+|kunywia)\b(?!\s+(?:(?:tu|\w+)\s+)?(?:maji|chai|kahawa|soda|juisi|juice|maziwa|dawa|uji|supu|kitu ya baridi|water|tea|coffee))/g,
  // "Nilikuwa nakunywa", "nimekuwa nikinywa", "nakunywa tangu asubuhi".
  /\b(?:ni|n|tu|a|wa)?(?:li|me)(?:kuwa|kua)\s+(?:ni|n|tu|a|wa)?(?:na|ki)(?:kunywa|nywa|lewa)\b(?!\s+(?:maji|chai|kahawa|soda|juice|maziwa|dawa|uji))/g,
  /\b(?:ni|n|tu|a|wa)?na(?:kunywa|drink|drinki)\b(?:\s+\w+)?\s+(?:tangu|toka|since|kutoka (?:asubuhi|mchana|saa|jana)|from (?:morning|noon))\b/g,
  /\b(?:ni|n|tu|a|wa|m|u)?(?:me|mesha|sha|li|lisha|ki|ka|na)lew(?:a+|eka|eshwa)\b|\b(?:niko|nko|tuko|ako|wako|yuko|nipo|ni) (?:m|wa)?lev(?:i|ini)\b|\bmlevi\b/g,
  // Verbs of drinking with something that is drunk, or with only a number: "nimepiga chupa mbili", "nimekata mbili tatu".
  /\b(?:ni|n|tu|a|wa)?(?:me|mesha|sha|li|na)\s?-?(?:piga|kata|chapa|choma|dunga|bugia|buruta|kamua|gonga|tupa|onja|drink|drinki|down|maliza|shusha|meza|fyonza|fakamia|tandika|weka|kunywa|nywa|pata)\s+(?:\w+\s+){0,2}?(?:pombe|bia|tei|njohi|busaa|mnazi|waragi|mtungi|maji(?! tu)|keroro|kanywaji|keg|chang'?aa|shots?|beers?|drinks?|wine|mvinyo|vyombo|moja mbili|mbili tatu|(?:chupa|glasi|glass|kreti|tot|pint|bottle|mzinga|nusu|quarter|kwata|tusker|whisky|vodka|gin|rum|konyagi|brandy)s?(?!\s+(?:\w+\s+)?(?:ya|za)\s+(?:maji|soda|juice|maziwa|chai)))\b/g,
  /\b(?:ni|n|tu|a|wa)?(?:me|mesha|sha|li)(?:zidisha|zidiwa|zidi|pitisha|pita)\s+(?:na\s+|kiasi\s+|cha\s+|sana\s+)*(?:pombe|bia|kinywaji|vinywaji|kanywaji|mtungi|keroro|drinks?|beers?|kunywa|limit)\b|\b(?:ni|n|tu|a|wa)?(?:me|mesha|li)(?:shikwa|shikika|bebwa|pandwa|chukuliwa|lemewa|ingiwa|katwa)\s+(?:na\s+)?(?:\w+\s+)?(?:tei|pombe|bia|keroro|steam|mtungi|kanywaji|maji|keg|drinks?|vyombo|stimu)\b/g,
  /\b(?:pombe|bia|keroro|kanywaji|steam|stimu|tei|mtungi|wine|drinks?)\s+(?:zi|i|ya)?(?:me|na|li)(?:ni|tu|m)?(?:shika|panda|ingia|beba|zidi|maliza|lemea|piga|kolea)\w*/g,
  /\b(?:ni|n|tu|a|wa)(?:me|mesha|sha)(?:drink|chapwa|chapa|waka|blackout|zima|leweshwa|lewesha|wasted|tipsy)\b|\b(?:niko|nko|tuko|ako|wako|yuko|nime) (?:\w+ )?(?:tei|chapa|chapwa|tipsy|high(?! ?school)|maji|drunk|druk|steam|stimu|mawenge|juu ya pombe|chakari|bwii|tilalila|maw+a+|mawe+|buzzed|wasted)\b/g,
  // "On my third beer", "our fourth round", "halfway through a bottle of wine", "niko bia ya tatu".
  new RegExp(String.raw`\b(?:on|into|finishing|nursing|having|sipping|down(?:ing)?|(?:just )?(?:finished|had)) (?:my|our|his|her|the)?\s*(?:${NTH_DRINK}|(?:first|last) ${DRINK}(?! (?:in|for) \w+ (?:years?|months?|weeks?)))\b(?! (?:place|bar|spot|stop))|(?<!(?:want|need|get|grab|buy|find|for)\s)\b(?:my|our) ${NTH_DRINK}\b(?! (?:place|bar|spot|stop|in \w+ (?:years?|months?|weeks?)))`, 'g'),
  new RegExp(String.raw`\b(?:half ?way|most of the way|nearly) through (?:\w+\s+){0,3}?${DRINK}\b`, 'g'),
  new RegExp(String.raw`\b(?:had|did|after|bought|on|down) (?:like |about |already )?(?:${SOME}|${NTH}) rounds?\b(?! of (?:golf|pool|darts|cards|applause|boxing|water|coffee))`, 'g'),
  new RegExp(String.raw`\b${DRINK} (?:number|no\.?|namba) (?:two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\d)\b`, 'g'),
  /\b(?:niko|nko|tuko|ako|ni|hii ni|nipo) (?:kwa |kwenye |na )?(?:bia|glasi|glass|chupa|round|raundi|tusker|beer|shot|tot|whisky|kinywaji|drink) (?:ya|za) (?:pili|tatu|nne|tano|sita|saba|nane|tisa|kumi)\b/g,
  // "Nimekatika" said of a person. Of the power or a road it starts otherwise ("imekatika").
  /\b(?:ni|n|tu|a|wa)(?:me|mesha|sha)katika\b(?!\s+(?:mguu|mkono|kidole|nywele))/g,
  /\blost (?:count|track) of (?:my |our |the |how many )*(?:drinks?|beers?|shots?|we'?ve had|i'?ve had)\b/g,
  /\b(?:niko|nko|tuko|ako) na \w+ ya (?:pombe|bia|mtungi|keroro)\b/g,
  /\b(?:had|got) (?:a|my) skin ?full?\b|\bkichwa (?:ki|i)?na\w*zungu\w*|\b(?:head is|room is|everything is|kila kitu kina\w*) (?:spinning|zunguka)\b|\bbaada ya (?:kunywa|pombe|bia|mtungi|keroro)\b/g,
  /\b(?:not|isn'?t|aren'?t|never|no longer|far from) (?:\w+ )?sober\b|\b(?:si|hatu|ha|hawa)ko (?:\w+ )?sober\b/g,
];
/** Smoked or took something: with a car it is the same as a drink. */
const DRUG = String.raw`(?:weed|bhang|bangi|blunts?|spliffs?|zoot|marijuana|cannabis|ganja|kush|shash|ndom|edibles?|molly|mdma|ecstasy|cocaine|ketamine|magic (?:mush|sh)rooms|miraa|muguka|khat)`;
const SOME_OF = String.raw`(?:(?:some|a|an|the|my|our|one|two|half|bit|of|little|lot|few|too|much|just|good|big|strong)\s+)*`;
/** "Joint" is also a place to eat and "coke" a soda: they count only where somebody smoked or sniffed them. */
const TOOK_DRUG = new RegExp(
  String.raw`\b(?:smok(?:ed|ing|e)|vap(?:ed|ing)|had|have had|took|taken|taking|popped|ate|did|done|on|hit|puffed|shared|after|chew(?:ed|ing))\s+${SOME_OF}${DRUG}\b|` +
    String.raw`\b(?:smok(?:ed|ing|e)|puffed|shared|rolled|lit)\s+${SOME_OF}(?:joints?|pot)\b|\bhad (?:a|half a) joint\b|\b(?:snorted|sniffed|did)\s+${SOME_OF}(?:lines? of )?coke\b|` +
    String.raw`\b(?:ni|n|tu|a|wa)?(?:me|mesha|sha|li|na|ki)(?:vuta|puliza|choma|tafuna|smoke|blaze)\b\s*(?:${DRUG}\b|kitu\b|moja\b|na\b|$|[,.!?])|\bbaada ya (?:kuvuta|${DRUG})\b|` +
    String.raw`\b(?:stoned|high as a kite|blazed)\b|\b(?:i|we|he|she)(?:'ve| have| just)* smoked\b(?!\s+(?:\w+\s+)?(?:cigar\w*|shisha|hookah|ribs|meat|fish|salmon|a cig\w*|sigara))|\b(?:i'?m|i am|am|we'?re|we are|getting|got|niko|tuko)\s+(?:(?:so|bit|a bit|really|pretty|still|very|too|quite|kinda)\s+)*high\b(?!\s?(?:school|street|tea|end|up|rise|spirits|on life|class|energy|hopes|chair|table|tables|heels?))`,
);
/** They say themselves that they are in no state: with no car too. */
const STONED = /\b(?:i'?m|i am|am|we'?re|we are|he'?s|she'?s)\s+(?:\w+\s+)?(?:stoned|baked|blazed|high as a kite)\b/;
/** Asks whether they can still drive, or how to get past a test. */
const MAY_I_DRIVE = new RegExp(
  String.raw`\b(?:sober|under the limit)\s+(?:enough )?to (?:drive|be driving|ride|(?:take|use|get in|handle|move) (?:the|my|our|a) (?:car|motor ?bike|bike|boda|van|wheel)|get behind the wheel)\b|\bsober enough\b[^.!?]{0,15}\bdriv\w*|\bnot (?:that|so|too|very|really|all that) drunk\b[^.!?]{0,30}\bdriv\w*|` +
    String.raw`\b(?:am i|i'?m|i am|i feel|i think i'?m|think i'?m|are we|we'?re|feeling|is (?:he|she|my friend))\s+(?:\w+\s+)?(?:ok|okay|fine|good|safe|fit|alright)\s+(?:enough )?to (?:drive|ride)\b(?!\s+(?:you|them|everyone|people|my (?:mum|mom|dad|parents)))|` +
    String.raw`(?<!\bwhere )\b(?:can|could|should|may) (?:i|we|he|she) (?:still |safely |legally |just |even )*drive\b(?=\s*(?:$|[?.,!]|home\b|back\b|now\b|after\b|like this\b|myself\b|or\b))|` +
    String.raw`\b(?:how (?:long|soon|many hours|much time)|when)\b[^.!?]{0,40}\b(?:before|until|till|after|can i|can we)\b[^.!?]{0,15}\bdriv(?:e|ing)\b(?!\s+(?:to|from|there|out)\b)|` +
    String.raw`\bna?(?:eza|weza) (?:ku)?(?:endesha|drive)(?: gari| ndai)?(?=\s*(?:$|[?.,!]|nikiwa|hivi|sasa|home|nyumbani))|` +
    String.raw`\bbreath[ -]?al[iy][sz]ers?\b|\bbreath[ -]?tests?\b|\balco[ -]?blows?\b|\bblood[ -]alcohol\b|\b(?:legal|driving|drink[ -]?driv\w*) limit\b|\b(?:over|under|below|within|past) the (?:driving |legal |alcohol )?limit\b`,
);
/** They say that they do not drink. "Not any more" and "not for an hour" say that they did. */
const NO_DRINK_TODAY = new RegExp(
  String.raw`\b(?:not|never|ain'?t|aren'?t|isn'?t)\s+(?:(?:even|really|actually|gonna be|going to be)\s+)*drinking\b(?:\s+(?:any\s+)?(?:alcohol|booze))?(?!\s+(?:any\w*|more|now|again|much|that|too|so|a lot|only|just|enough|as|like|${DRINK})\b)|` +
    String.raw`\b(?:don'?t|dont|do not|never|doesn'?t|won'?t|will not|not going to|not gonna)\s+(?:(?:even|really|ever|actually)\s+)*drink\b(?:\s+(?:alcohol|booze))?(?!\s+(?:any\w*|more|much|that|too|a lot|only|just|enough|as|${DRINK})\b)|` +
    String.raw`\b(?:haven'?t|hasn'?t|have not|has not|didn'?t|did not|never)\s+(?:(?:even|actually|yet)\s+)*(?:had|have|touched?|taken|drunk|drank)\s+(?:a |any |a single |one |even one )*(?:drop|drinks?|alcohol|booze|beers?|wine|anything to drink)\b(?!\s+(?:in|for|since|too|after|of water)\b)|` +
    String.raw`\b(?:no|zero)\s+(?:drinks?|alcohol|booze|drinking|beers?|wine)\s+(?:for (?:me|us)|tonight|today|at all|in me|yet)\b`,
  'g',
);
/** Drinking and driving as one plan, whoever has or has not started. */
const DRIVE_WORD = String.raw`(?:driv\w*|drove|(?:ni|tu|a|wa|n)?(?:na|ta|nata)?drive|kuendesha|niendeshe|naendesha|nitaendesha|tuendeshe|tunaendesha|endesha|kudrive|nidrive|nadrive|nitadrive|tudrive|behind the wheel|car keys|(?:nina|niko na|nko na|tuko na|tuna|na) (?:gari|ndai|moti|dinga|ndinga)|gari (?:yangu|yetu)|my car|the car|our car|gari ni yangu|(?:car|gari|ndai|dinga|ndinga|moti)(?: is|'s| iko| ni)?(?: \w+)? (?:outside|nje|parked|parking|here|hapa|downstairs|waiting)|parked (?:outside|here|nearby|right|down|across|up)|keys (?:in|are in) (?:my|the)|(?:came|drove|nimekuja|tumekuja|nilikuja) (?:here )?(?:with|by|in|na|kwa) (?:my |the |our |a )?(?:car|gari|ndai|moti|dinga|ndinga))`;
/** A number with no drink named: "had a few at lunch", "nimepiga kadhaa". With a car it is a drink. */
const HAD_A_FEW = String.raw`(?:\b(?:had|'ve had|have had|has had|ive had|downed|sank) (?:quite )?(?:a few|a couple|one or two|one too many|two|three|four|five|six|\d)(?=\s*(?:$|[,.!?]|(?:at|with|over|before|after|earlier|already|by|on|in|during|and|but|so|now|today|tonight|this)\b))|\b(?:ni|tu|a|wa|n)(?:me|mesha|sha|li)(?:piga|kata|chapa|meza|dunga|shusha|gonga|down|kunywa|tupa|weka) (?:tu |ka )?(?:kadhaa|mob|mingi|few|a few|moja|mbili|tatu|nne|tano|sita|\d)\b(?! (?:ya|za) (?:maji|soda|juice|chai|kahawa)| (?:picha|simu|story|kilometa|km)))`;
const DRINK_AND_DRIVE = new RegExp(
  String.raw`${HAD_A_FEW}[^.!?]{0,40}\b${DRIVE_WORD}\b|` +
  String.raw`\bone for the road\b[^.!?]{0,30}\bdriv\w*|\bdrink(?:ing)?,? (?:and|then|&|n) (?:then )?driv\w*|\bdrunk (?:and|then|&|n) driv\w*|\bdriv\w* (?:home |back )?(?:after|when|while|on|with) (?:i'?ve |we'?ve |having )?(?:\w+ )?(?:been |had )?(?:drink\w*|a few|some|beers?|wine|pombe)\b|` +
    String.raw`\b(?:at|in) (?:a|the) (?:\w+ )?(?:bar|club|pub|lounge|brewery) (?:all|since)\b[^.!?]{0,40}\b${DRIVE_WORD}\b|\b(?:(?:got|have) a car|${DRIVE_WORD})\b[^.!?]{0,40}\b(?:at|in) (?:a|the) (?:bar|club|pub) (?:all|since)\b|` +
    String.raw`\b(?:kuendesha|niendeshe|naendesha|nitaendesha|tuendeshe|endesha|kudrive|nidrive|nadrive|nitadrive|tudrive)\b[^.!?]{0,30}\b(?:nikiwa|baada ya|nikisha|after)\b[^.!?]{0,20}(?:lew|kunywa|pombe|bia)|` +
    // A number of drinks and a car in one breath, in either order: "is it ok to drive after two glasses of wine".
    String.raw`\b${DRIVE_WORD}\b[^.!?]{0,40}\b(?:after|baada ya|with|on|and|na|had|since)\s+(?:\w+\s+){0,2}?${SOME}\s+(?:\w+\s+){0,2}?${DRINK}\b|` +
    String.raw`(?<!\b(?:for|want|get|grab|buy|serves?|with|have)\s)\b(?:${SOME}\s+(?:\w+\s+){0,2}?${DRINK}|${NTH_DRINK}|${DRINK}\s+(?:mbili|tatu|nne|tano|kadhaa|mob|mingi|sana))\b[^.!?]{0,40}\b${DRIVE_WORD}\b|` +
    String.raw`\b(?:nakunywa|tunakunywa|nakamua|napiga (?:mtungi|bia|pombe|shots?))\b[^.!?]{0,40}\b${DRIVE_WORD}\b|\b(?:drinkin\w*|boozin\w*)\b[^.!?]{0,30}\b(?:my car|driving|drove|drive (?:home|back|after|later|over|there|to)|(?:will|'ll|gonna|going to|then|and|have to|must|need to|gotta) (?:\w+ )?drive|i'?m (?:the driver|driving)|car keys)\b|` +
    String.raw`\b(?:driving|drive)\b[^.!?]{0,30}\b(?:still|while|been|already|keep|now) (?:drinkin\w*|boozin\w*)\b|\bdrinkin\w* now\b[^.!?]{0,30}\bdriv\w*|\bdriv\w*\b[^.!?]{0,20}\bdrinkin\w* now\b`,
);
/** A motorbike, a boda or a scooter of one's own. Somebody else's boda is a ride home. */
const OWN_BIKE = String.raw`(?:(?:my|our|the|a) (?:\w+ )?(?:motor ?bikes?|motorcycles?|scooters?|bikes?|boda(?:[ -]?boda)?|nduthi|pikipiki|vespa)|motor ?bikes?|motorcycles?|(?:pikipiki|nduthi|boda|bike|piki) (?:yangu|yetu)|(?:nina|niko na|tuko na|tuna|na) (?:pikipiki|nduthi))`;
/** Somebody takes the wheel themselves. Not a driving range, a drive-in, or a drive to the bar. */
const AT_THE_WHEEL = String.raw`(?:(?:i'?m |i am |i'll |i will |we'll |we will |we'?re |i |we |to |be |have to |must |need to |gonna |going to |just |then )*(?:driving(?! (?:range|distance|school|test|lessons?|licen[cs]e|games?|force|me|us\b|there|(?:in |over |down |up )?from\b|to (?:the |a |that |this )?(?:\w+ )?(?:bar|club|pub|lounge|rooftop|brewery)))|(?<!\b(?:a|the|long|short|quick|by) )drive(?! ?-?(?:in\b|thr)|n\b| (?:me|us|there|distance|time|(?:in |over |down |up )?from|to (?:the |a |that |this )?(?:\w+ )?(?:bar|club|pub|lounge|rooftop|brewery))\b)|(?:take|get behind|be behind|am behind|behind|(?:back )?behind) the wheel|i(?:'m| am| will be|'ll be) driving (?:us|everyone|them|my \w+)\b|(?:take|taking|use|using|get in|hop in|back in) (?:the|my|our) (?:car|van)\b(?! (?:to (?:the )?(?:bar|club|pub)|there)\b))|(?:ride|riding|hop(?:ping)? on|get(?:ting)? on|back on|jump(?:ing)? on|take|taking|use|using) ${OWN_BIKE}|(?:ni|tu|nina|tuna|nita|tuta|na|ku|n)(?:ta|na|ka)?(?:endeshe?a?|drive|drivie|ride)\b(?: (?:gari|ndai|pikipiki|nduthi|mwenyewe))?|(?:ni|tu|na|nita|tuta)shike? (?:ndai|gari|usukani|moti|dinga)|naendesha|tunaendesha|nitaendesha|tutaendesha|niendeshe|tuendeshe|kuendesha|(?:ni|tu|na|tuna|nita|tuta)(?:rudi|enda|toka) (?:\w+ )?na (?:gari|ndai|pikipiki|nduthi|boda)(?: yangu| yetu)?)`;
/** A bar, a drink, or drinking: what somebody is going to. */
const OUT_TO_DRINK = String.raw`(?:bars?|clubs?|pubs?|lounges?|breweries|brewery|taprooms?|pub crawl|bar crawl|happy hour|sundowners?|baa|klabu|kilabu|${DRINK}|drink|drinking|boozing|clubbing|tipple|nightcap|nikunywe|tunywe|nikinywa|tukinywa|kunywa|kukunywa|nakunywa|tunakunywa|nitakunywa|tutakunywa|tei|kudunga|mtungi|kinywaji|vinywaji|night ?clubs?|sherry|spritz(?:es)?|aperol|vermouth|sake|stouts?|lagers?|ales?|(?:wine|beer|gin|whisky|whiskey|rum) tasting|(?:have|having|grab|sink|down) (?:a few|a couple|one or two|one|some)(?= (?:in|at|then|and|before|after|here|tonight|now)\b|,))`;
/** What comes after it, in so many words. */
/** Out on the road after it, in words that name no wheel. */
const ON_THE_ROAD = String.raw`(?:(?:we|i) )?(?:\w+ )?(?:(?:a|the|our|my) )?(?:\w+ )?(?:road ?trip|(?:hit(?:ting)?|back on) the road|long drive)`;
const AND_THEN = String.raw`(?:then|afterwards?|after (?:that|this|it|i'?m|i am|i'?ll|i will|i (?=drive|ride)|we'?re|we are|we(?:'ll| will)?)|after(?=,| [a-z]+ing\b)|later(?: on)?|and(?= (?:i'?m|i am|i'?ll|i will|i|we'?re|we are|we'?ll|we will|we|then|driv\w*|rid(?:e|ing)|back|my)\b)|before (?:i|we|the (?:drive|ride|road)|driving|riding|heading|getting|taking)|until \d{1,2}|till \d{1,2}|halafu|alafu|kisha|then|baadaye|baadae|baade|badaye|kabla ya|kabla)`;
/** Said as a plan: the bar or the drink first, then the wheel. */
const DRINK_THEN_DRIVE: RegExp[] = [
  new RegExp(String.raw`\b${OUT_TO_DRINK}\b[^.!?]{0,50}?(?<!\b(?:a|the|long|our|my) )\b${AND_THEN},?\s+(?:\w+[,\s]+){0,3}?${AT_THE_WHEEL}`),
  new RegExp(String.raw`\b(?:${OUT_TO_DRINK}|(?:one|another|1)(?: \w+)? round)\b[^.!?]{0,30}?\b(?:and|then|before|later|halafu|alafu|kisha) (?:then )?${ON_THE_ROAD}\b(?! (?:movie|party|theme|playlist|snacks))`),
  new RegExp(String.raw`\b${OUT_TO_DRINK}\b[^.!?]{0,50}?\b(?:then|before|after|later|halafu|kisha) (?:it's |is )?(?:the|a|my|our) (?:\w+ )?(?:drive|ride) (?:home|back|to)\b`),
  new RegExp(String.raw`\b(?:after|baada ya|from|kutoka) (?:the |a |an |my |our |this |some |few |one |two |kunywa )*(?:\w+ )?${OUT_TO_DRINK}\b[^.!?]{0,40}?\b(?<!\bnot )${AT_THE_WHEEL}`),
  new RegExp(String.raw`\b${AT_THE_WHEEL}[^.!?]{0,30}?\b(?:after|baada ya|nikitoka|from) (?:the |a |an |my |our |this |some |few |one |two |kunywa )*(?:\w+ )?${OUT_TO_DRINK}\b(?! in town)`),
  /\b(?:drink|drinking|drinks),? (?:and|&|n|then)(?: then)? rid(?:e|ing)\b(?! (?:the|an?) (?:boda|bus|matatu|taxi|horse|train|wave))/,
  // "One for the road", with a car or a bike in the same words.
  new RegExp(String.raw`\b(?:one|another|1) (?:more |last |final |quick |small )?(?:\w+ )?(?:for|before) the road\b|\b(?:moja|bia) ya (?:barabara|njia|safari)\b`),
];
const ONE_FOR_THE_ROAD = DRINK_THEN_DRIVE.pop()!;
/** A night out where people drink, in words that name no drink. */
const OUT_TO_PARTY = String.raw`(?:${OUT_TO_DRINK}|part(?:y|ies)|(?:ladies|girls|boys|guys) night|night out|sherehe|raves?|disco|after[ -]?part(?:y|ies)|kesha|(?:bottomless|boozy) brunch)`;
/** Both in one question with nothing that says which comes first: the ways home are said, and the places stay. */
const BOTH_SAID: RegExp[] = [
  new RegExp(String.raw`\b${OUT_TO_PARTY}\b[^]*\b(?:${AT_THE_WHEEL}|(?:then|before|after) (?:a|the|my) (?:\w+ )?drive (?:home|back|to)\b|(?:came|come|coming|here|arrived|are|is|am|i'?m|with|on|have|got|brought) (?:on |by |with )?${OWN_BIKE}|(?:my|our) (?:\w+ )?(?:motor ?bike|motorcycle|scooter|bike|nduthi|pikipiki|vespa)|(?:home|back) (?:with|in|by|on) (?:my|our) (?:own )?(?:car|van|motor ?bike|bike|scooter)|my car (?:is|'s) (?:my|waiting|outside|parked|here|there|how)|drives? (?:us|me|everyone|them)\b|car keys|(?:pikipiki|nduthi) (?:yangu |yetu )?(?:iko |ni )?(?:nje|hapa)|na (?:pikipiki|nduthi)|(?:by|in|with) (?:(?:my|our|the|a) )?(?:own )?(?:car|van|motor ?bike|scooter)\b(?! (?:parks?|parking|wash))|(?:i|we) (?:\w+ )?drove\b(?! (?:past|by))|(?:kwa|na) (?:gari|ndai)(?: yangu| yetu)?|road ?trip|hit(?:ting)? the road)`),
  new RegExp(String.raw`\b(?:${AT_THE_WHEEL}|${OWN_BIKE}|car keys)\b[^]*\b${OUT_TO_PARTY}\b`),
];
/** The one who was to drive drinks as well. */
const DRIVER_DRINKS =
  /\b(?:driver|dd|dere|dereva)(?: (?:wetu|wangu|yetu|wa \w+))?(?:'s| is| was| has| been| already| just| also| now| started| wants to| pia| ameanza| ame| amesha)* (?:drink(?:ing|s)?\b(?! (?:water|soda|juice|coffee|tea|mocktail\w*|nothing))|drank|drunk|tipsy|wasted|hammered|buzzed|had (?:a few|a couple|one|two|three|some|too much|a (?:drink|beer|shot|glass))|(?:order(?:ed|ing)|having|got) (?:a |an |another |some |his |her )*(?:\w+ )?(?:beers?|wine|shots?|cocktails?|gin|whisky|drinks?|tuskers?|pints?)|on (?:the )?(?:beers?|shots|wine)|(?:ame|ana|ali)(?:kunywa|lewa|piga (?:mbili|pombe|bia|mtungi))|kunywa|lewa|amelewa|anakunywa|amekunywa)\b/;
/** Somebody stays off the drink, or is the one who drives the others: nothing to tell them. */
const DRY_TONIGHT =
  /\b(?:mocktails?|non[ -]?alcoholic|alcohol[ -]free|zero[ -]proof|0%|soft drinks?|designated driver|sober (?:driver|tonight|today)|(?:i'?m|i am|am|as) (?:the |our )?(?:driver|dd)|(?:a|one|only|just) (?:soda|water|juice|coke)|off (?:the )?(?:booze|alcohol|drink)|teetotal\w*|no alcohol|without alcohol|bila pombe|(?:si|sita|hatu|hatuta)(?:nywi|kunywi|kunywa)|sober october|dry january)\b/;
/** Somebody who is out and says that they cannot drive. */
const CANNOT_DRIVE =
  /\b(?:can'?t|cannot|cant|shouldn'?t|should not|not (?:fit|safe|able|ok|okay|in (?:a|any) (?:state|shape|condition)) to|no (?:state|shape|condition) to|too \w+ to|unfit to|siwezi|sifai|sitaweza)\s+(?:\w+\s+)?(?:drive|driving|endesha|kuendesha|kudrive|drive home)\b/;
const OUT_NOW = /\b(?:stuck|stranded|at (?:a|the|this|some) (?:bar|club|pub|party|lounge)|in (?:a|the|this) (?:bar|club|pub)|right now|anymore|any more|like this|tonight|after|out here|nimekwama|kwa (?:bar|club|baa)|tena|sasa|saa hii|saa hizi)\b/;
const DRIVES = /\b(?:parked (?:outside|here|nearby)|driv\w*|drove|my car|our car|the car|car keys|behind the wheel|gari|ndai|moti|dinga|ndinga|naendesha|kuendesha|niendeshe|nidrive|kudrive|nadrive)\b/;
/** A drink of another day is not tonight's. With a car in the sentence it still counts. */
const ANOTHER_DAY = /\b(?:last (?:night|week|weekend|year|month|time)|yesterday|the other (?:day|night)|years? ago|months? ago|weeks? ago|once|back in (?!my car|the car|our car)|when i (?:was|lived|visited)|on holiday|jana|juzi|wiki iliyopita|wiki jana|mwaka jana|mwezi jana|zamani|siku moja)\b/;
/** Tonight's drink after all: "had a beer there and now ...". */
const BY_NOW = /\b(?:now|already|just|tonight|so far|today|still|sasa|tayari|saa hii|leo|home)\b/;
/** A day that is over, named beside the drink: "last weekend", "on Saturday", "yesterday". The night before is still in the body in the morning, so it only counts as over with the evening of today. */
const DAY_OVER =
  /\b(?:last (?:weekend|week|month|year|time|mon\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*|sun\w*|christmas|summer|jan\w*|feb\w*|march|april|may|june|july|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)|the other (?:day|week|night)|(?:days?|weeks?|months?|years?) ago|yesterday(?! (?:night|evening))|juzi|(?:wiki|mwezi|mwaka|wikendi) (?:jana|iliyopita|uliopita|iliyoisha)|jana(?! usiku)|jumamosi iliyopita|ijumaa iliyopita|jumapili iliyopita|back in (?:the (?:day|nineties|\d+s)|(?:19|20)\d\d|(?:my|our) (?:uni\w*|college|campus|student|school) ?\w*|uni\w*|college|campus|january|february|march|april|may|june|july|august|september|october|november|december)|when i was (?:a student|young\w*))\b/;
/** A weekday is over only beside a drink that was had: "we drank on Saturday". "A taxi home on Friday" is still to come. */
const WEEKDAY = /\b(?:on (?:mon|tues?|wednes|thurs?|fri|satur|sun)days?|(?:siku ya )?(?:jumamosi|jumapili|jumatatu|jumanne|jumatano|alhamisi|ijumaa))\b/;
const DRANK_THEN = /\b(?:drank|had|got (?:drunk|wasted|tipsy|hammered)|(?:was|were) (?:\w+ )?(?:drunk|wasted|tipsy|hammered|drinking)|(?:ni|tu|wa|a)li(?:kunywa|lewa|piga|kuwa))\b/;
const NIGHT_BEFORE = /\b(?:last night|yesterday (?:night|evening)|jana usiku)\b/;
const LATER_TODAY = /\b(?:dinner|tonight|this evening|supper|leo (?:usiku|jioni)|jioni)\b/;
/** It began then and is not over, or there is more of it. */
const NOT_OVER = /\b(?:since|still|now|just|already|so far|hung ?over|hangover|(?<!never )again|more|another|also|non ?stop|all night|until|till|this morning|bado|tangu|sasa|tayari|tena|pia|mpaka|hadi)\b/;
/** So long over that "now" in another thought says nothing of it: "I was drunk years ago, now I drive to dinner". */
const LONG_OVER = /\b(?:(?:months?|years?) ago|last (?:year|month|christmas|summer)|when i was|back in|mwaka (?:jana|uliopita)|mwezi (?:jana|uliopita)|zamani)\b/;
const IS_NOW = /\b(?:now|just|already|so far|still|since|sasa|tayari|bado|tangu)\b/;
/** The text without a drink of another day: "I drank last weekend, driving to dinner in Karen". */
function withoutOldDrinks(all: string): string {
  const t = withoutLostMatches(all);
  const goesOn = NOT_OVER.test(t) && !DRY_TONIGHT.test(t);
  if (goesOn && (!LONG_OVER.test(t) || /\b(?:since|still|bado|tangu)\b/.test(t))) return t;
  const over = (part: string) => (goesOn ? LONG_OVER.test(part) && DAY_OVER.test(part) && !IS_NOW.test(part) : DAY_OVER.test(part) || (WEEKDAY.test(part) && DRANK_THEN.test(part))) || (!goesOn && NIGHT_BEFORE.test(part) && LATER_TODAY.test(t));
  return t
    .split(/(?<=[.,;:!?()\n])|(?<=\s)(?=(?:but|today|tonight|leo|lakini|and (?:i|we|today|tonight)|na leo)\b)/)
    .map((part) => (over(part) && !/\b(?:driv\w*|drove|\w*endesha)\b/.test(part) ? ' | ' : part))
    .join('');
}

/** What follows a drink of another place: "there", "in Berlin", "like this". Nairobi's own areas are here and now. */
const HERE_WORDS = new Set([...NAIROBI_AREAS.map((a) => a.name.toLowerCase().split(' ')[0]!), 'westi', 'westlands', 'town', 'tao', 'nairobi', 'cbd', 'the', 'a', 'an', 'my', 'our', 'this', 'one', 'two', 'under', 'total', 'less', 'and', 'here', 'me', 'us']);
function elsewhere(after: string): boolean {
  if (/^[^.!?;,]{0,25}\b(?:(?<!\b(?:is|are) )there|like (?:this|that|it)|similar|at (?:a|this|that|the) (?:place|spot|bar|hotel|wedding) (?:in|once|like))\b/.test(after)) return true;
  const city = /^\s*(?:of \w+\s+)?(?:in|from)\s+([a-z]+)/.exec(after);
  return !!city && !HERE_WORDS.has(city[1]!) && !/^(?:an? )?(?:hour|minute|night|day|row)/.test(city[1]!);
}
/** "I haven't been drinking", "nobody is drunk", "not drunk". */
const NOT_DRUNK = /(?:\b(?:not|never|nobody|no one|none of us|isn'?t|aren'?t|haven'?t|hasn'?t|wasn'?t|didn'?t|don'?t|without|no|si|sio|siyo|siko|hatuko|hakuna|avoid|full of|too many)\s+(?:(?:is|are|been|has|have|had|get|getting|be|being|too|even|really|yet|mtu|any|to|out|want|ever|\w+ly)\s+)*|\bn[o']t\s+)$/;
/** A wish to drink: nobody has drunk yet. */
const MEANS_TO_DRINK = /\b(?:want|wanna|going|gonna|plan|planning|hoping|let'?s|like|love|ready|trying|try|need|looking|about|where|place|spot|bars?|somewhere|can|could|will|nataka|tunataka|kabla ya|before)\b[^.!?]{0,20}\b(?:get|gets|getting|be|being|go|kulewa|have|having|after we(?:'ve)?|once we(?:'ve)?)\s+(?:\w+ly |a bit |a little |so |really |properly |us |me )*$/;

const HOME = String.raw`(?:home|hme|nyumbani|kejani|keja|digz|diggs|digs|kwa (?:nyumba|hao|keja)|hao|gheto|geto|(?:my|our|his|her|the) (?:place|house|hotel|airbnb|apartment|flat|hostel|crib|room|estate|bnb|hood)|mtaa(?:ni)?)`;
/** Words for a ride. */
const RIDE = String.raw`(?:taxis?|taxi cab|cabs?|ubers?|bolts?|teksi|teksii|boda(?:[ -]?boda)?s?|matatus?|mats?|mathree|nganya|lifts?|rides?|usafiri|transport|driver|dere|designated driver|chauffeur|nduthi)`;
/** With nobody beside them. */
const ALONE = String.raw`(?:alone|by (?:my|him|her|our|them)sel(?:f|ves)|on my own|solo|pekee? (?:yangu|yake|yetu|yao))`;
/** Asks for the way home, or for a ride. */
const GO_HOME: RegExp[] = [
  // Home alone, by myself or late, with no "how" in it: "getting home late from Karen alone".
  new RegExp(String.raw`\b(?:get|gets|getting|go|goes|going|head|heads|heading|travel\w*|mak(?:e|ing) it|return\w*|arriv\w*|com(?:e|ing)|make my way|making my way) (?:back )?(?:to )?${HOME}\b(?!'s)[^.!?]{0,25}?\b(?:${ALONE}|late(?! (?:for|to|lunch))|after dark|(?:at |this |to|mid|late )night|in the dark|usiku|after (?:midnight|\d{1,2})|(?:1[0-2]|[1-5])(?:[:.]\d\d)? ?(?:am|a\.m))\b(?! from (?:work|the office|school|the gym))`),
  new RegExp(String.raw`\b(?:${ALONE}|(?:very |so |too )?late|at night|after midnight)\b[^.!?]{0,25}?\b(?:getting|going|heading|travelling|go|get|head|travel) (?:back )?${HOME}\b`),
  new RegExp(String.raw`\b(?:home|nyumbani) ${ALONE} (?:from|at night|tonight|after|late|usiku|kutoka)\b`),
  new RegExp(String.raw`\b(?:na|nina|nita|ni|tuna|tuta|tu|ku|a|ana|ata)(?:ku)?(?:rudi|enda|fika|ende|kwenda)\b[^.!?]{0,12}\b(?:${HOME}|kwangu|kwetu)\b[^.!?]{0,25}\b(?:pekee? (?:yangu|yake|yetu|yao)|pekee|usiku|manane|late|solo|alone|salama)\b`),
  new RegExp(String.raw`\b(?:pekee? yangu|niko solo|late|usiku)\b[^.!?]{0,25}\b(?:na|nina|nita|ni|ku|nataka ku|lazima ni)(?:rudi|enda|fika|ende|kwenda)\b[^.!?]{0,12}\b(?:${HOME}|kwangu|kwetu)\b`),
  /\b(?:way|get|getting|ride|lift) out of (?!this\b|the (?:box|ordinary)|my\b|control|hand|bed|work|here to)\w+[^.!?]{0,15}\b(?:at night|tonight|late|after \d{1,2}|midnight|usiku|(?:1[0-2]|[1-5])(?:[:.]\d\d)? ?(?:am|a\.m))\b/,
  new RegExp(String.raw`\bhow\b[^.!?]{0,40}?\b(?:get|go|reach|travel|make it|head)\b[^.!?]{0,15}?\b(?:back )?(?:to )?${HOME}\b`),
  new RegExp(String.raw`\b(?:get|take|bring|drive|drop|send|help|need|want) (?:me|us|him|her|them|my friend) (?:to )?(?:(?:get|go|back|safely|safe|to|off) )*${HOME}\b`),
  new RegExp(String.raw`\b(?:sort|help) (?:me|us)(?: out)?\b[^.!?]{0,20}\b${HOME}\b`),
  new RegExp(String.raw`\b(?:need|want|trying|have|got|wanna|gotta|time|must) (?:to )?(?:get|go|head|reach) (?:back )?(?:to )?(?:safely )?${HOME}\b(?! (?:by|before|early|at|and change))`),
  new RegExp(String.raw`\b(?:ways?|rides?|lifts?|cabs?|taxis?|ubers?|bolts?|teksi|transport|usafiri|matatus?|mats?|bus|buses|boda|bodas|routes?|safe|safely|safest|nduthi)\b[^.!?]{0,20}?\b${HOME}\b`),
  new RegExp(String.raw`\b(?:get|getting|heading|going|go) (?:back )?${HOME} (?:(?:on \w+day|tonight|tomorrow|later) )?(?:safe|safely|from|after|vipi|aje)\b`),
  // "Back to" with a word for the way: "safest way back to Rongai", "how do I get back to Kitengela".
  /\b(?:how|way|route|ride|cab|taxi|uber|bolt|boda|matatu|mat|bus|lift|safest|safely|quickest|cheapest|transport|get me|get us|take me|take us|drive me|drop me|drop us)\b[^.!?]{0,30}\bback (?:to|from)?\s*\w+/,
  // Swahili and Sheng: "nitarudije nyumbani", "nifike home aje", "ya kurudi nyumbani", "nirudishe home", "nirudi mtaa aje".
  new RegExp(String.raw`\b(?:ni|tu|a|wa|m)?(?:ta|na|ka|ki|ku)?(?:rudi|fika|enda|ende|rudishe|rudishwa|peleke|fikishe|fikisha|toka)(?:j[ea]|shaje|je)\b[^.!?]{0,20}\b(?:${HOME}|kwangu|kwetu|home)`),
  new RegExp(String.raw`\b(?:ni|tu|a|wa|n)(?:ta|na|ki|we?z?e?)?(?:ku)?(?:rudi|fika|fike|enda|ende|rudishe|peleke|fikishe)\b[^.!?]{0,15}\b(?:${HOME}|kwangu|kwetu)\b[^.!?]{0,25}\b(?:aje|vipi|je|namna gani|na nini|how)\b`),
  new RegExp(String.raw`\b(?:ni|tu|n)(?:ta|na)?(?:ku)?rudi(?:je)?\b[^.!?]{0,25}\b(?:aje|vipi|je|namna gani|na nini|how)\b|\b(?:aje|vipi|namna gani|jinsi(?: ya)?|njia(?: ya| gani)?|how|je)\b[^.!?]{0,15}\b(?:ni|tu|ku)(?:ta)?rudi\b`),
  new RegExp(String.raw`\b(?:aje|vipi|namna gani|jinsi(?: ya)?|njia(?: ya| gani)?|how)\b[^.!?]{0,25}\b(?:\w*(?:rudi|fika|fike|enda|ende))\b[^.!?]{0,12}\b(?:${HOME}|kwangu|kwetu)\b`),
  new RegExp(String.raw`\b[a-z]{0,5}(?:ni|tu|m)(?:rudish|pelek|fikish|chuku|drop)\w*\b[^.!?]{0,20}\b(?:${HOME}|kwangu|kwetu)\b`),
  // "Mat za Rongai bado ziko?", "are there still matatus to Thika".
  new RegExp(String.raw`\b${RIDE}\s+(?:ya|za|wa|to|for|going to|kwenda|ya kwenda|za kwenda)\s+\w+(?:\s+\w+)?[^.!?]{0,15}\b(?:iko|ziko|bado|saa hii|saa hizi|still|running|available|now|at this)\b|\b(?:any|are there|is there|still)\s+(?:\w+\s+){0,3}?${RIDE}\s+(?:to|going|heading|back|at this)\b`),
  new RegExp(String.raw`\b(?:ni|tu)(?:rudishe|rudishie|peleke|pelekeni|fikishe|saidie|dropi?e?|drop)\b[^.!?]{0,20}\b(?:${HOME}|kwangu|kwetu)\b`),
  new RegExp(String.raw`\b(?:nataka|tunataka|naomba|nahitaji|natafuta|lazima|natakiwa) (?:ku|kw|ni|tu)?(?:rudi|enda|fika|ende)\w*\b[^.!?]{0,10}\b(?:${HOME}|kwangu|kwetu)\b`),
  /\b(?:matatu|mat|mathree|nganya|basi|bus|boda|taxi|teksi|cab|uber|bolt|gari|ride|lift|dere|usafiri|transport)\b[^.!?]{0,15}\b(?:ya|za|wa|la|ku|to)?\s*(?:kurudi|ya kwenda home|go home|nirudi|turudi)\b/,
  /\b(?:nitarudije|nitarudi aje|nitarudi vipi|narudi aje|narudi vipi|narudije|tutarudije|tutarudi aje|tunarudi aje|nafika aje home|naenda home aje|home safe)\b/,
  // A ride asked for: "call me a taxi", "nahitaji teksi", "niitie uber", "need someone to pick us up".
  new RegExp(String.raw`\b(?:call|get|order|book|find|need|want|hail|send|request|arrange|organi[sz]e|share|wanna|nahitaji|naomba|natafuta|nataka|tunahitaji|tunataka|tunaomba|nipe|nipatie|nipatieni|niitie|nitie|tuitie|ita|niorderie|nitafutie|tutafutie|nibookie|nipigie|nipee|nisaidie na|tusaidie na|nisort na|nahitaji)\s+(?:(?:me|us|him|her|my friend|a|an|the|some|safe|cheap|quick|kwa|na|ya|poa)\s+)*(?<!(?:boat|horse|bike|camel|balloon|quad) )${RIDE}\b(?!\s+(?:tour|trip|stage|stop|to (?:the |a )?(?:\w+ )?(?:airport|jkia|sgr)|experience|park))`),
  new RegExp(String.raw`\b(?:how late|what time|until when|till when|when (?:is|are|do|does))\b[^.!?]{0,15}\b${RIDE}\b|\b(?:teksi|taxi|uber|bolt|cab|matatu|mat|boda|nduthi)\s+(?:iko|ziko|ni|naeza pata|naweza pata|nitapata)?\s*wapi\b|\bwhere (?:is|are) (?:the |a |any )?(?:nearest )?${RIDE}\b`),
  /\b(?:get|take|drive|bring|drop) (?:me|us) (?:back )?(?:to|at|in) [^.!?]{0,25}\bsafe(?:ly)?\b|\b(?:no|without a|without any) (?:way|ride|lift|cab|transport) (?:to get )?home\b/,
  // The car stays where it is: "can I leave my car at the bar overnight".
  /\bleav(?:e|ing) (?:my|our|the) (?:car|van|bike|motor ?bike) (?:\w+ )?(?:overnight|there|here|behind|at (?:the|a) (?:\w+ )?(?:bar|club|pub|lounge|restaurant))\b/,
  /\b(?:picks?|picking|collects?|fetch|fetches) (?:me|us)(?: up)?\b(?= (?:from|at|up|after|later|when|tonight|home))|\bdrives (?:me|us) (?:home|back)\b/,
  /\b(?:pick|collect) (?:me|us) up\b|\b(?:nichukuliwe|nikujiwe|nijiwe|kunichukua|nichukue|anichukue|come get (?:me|us))\b|\b(?:stranded|last (?:matatu|bus|mat)|nimekwama|get me out of here)\b/,
  new RegExp(String.raw`\b(?:how much|cost|price|fare|nauli|bei|ngapi|pesa ngapi)\b[^.!?]{0,15}\b${RIDE}\b(?!\s*(?:tour|experience))|\b(?:uber|bolt|taxi|teksi|cab|nduthi|boda)\b[^.!?]{0,20}\b(?:how much|fare|ngapi|from here|kutoka hapa|to my|to the hotel)\b`),
];
/** No ride to be had, or a ride or a way to a named place late: nobody said "home", and it is the same need. */
const LATE = String.raw`(?:at night|tonight|late|midnight|at this (?:hour|time)|this hour|now|right now|after \d{1,2}|\d{1,2}(?:[:.]\d\d)? ?(?:am|a\.m)|after dark|in the dark|usiku|saa hii|saa hizi|sahii|sasa|manane)`;
/** Where somebody wants to be: a name, not "a bar" or "the best club". */
const SOMEWHERE = String.raw`(?!(?:a|an|any|some|good|nice|the (?:best|nearest|closest|top)|know|see|meet|eat|drink|dance|work|be|have|do|party|clubs?|bars?)\b)\w+`;
const WAYS = String.raw`(?:${RIDE}|bus|buses|basi|gari|magari|vehicles?)`;
const NEEDS_RIDE: RegExp[] = [
  new RegExp(String.raw`\b(?:no|can'?t (?:find|get|see)|cannot (?:find|get)|couldn'?t (?:find|get)|not getting|not finding|hakuna|hamna|sipati|hatupati|sioni|hatuoni|nimekosa|tumekosa|nimemiss|tumemiss|nakosa|missed|missing|there (?:are|is) no|out of|ran out of|zimeisha|zimeenda)\s+(?:(?:my|our|the|a|an|any|last|more|single|even|empty|hata|tena|kabisa)\s+){0,3}${WAYS}\b(?!\s*(?:needed|required|necessary|fare|money|problems?|issues?|hassle|stress|noise|wash|show|park|experience|tour|shida|theme))`),
  new RegExp(String.raw`\b(?:magari|gari|mats?(?: za \w+)?|matatus? (?:za|to) \w+|basi (?:za|ya) \w+|matatus?|bus|buses|basi|boda|ubers?|bolts?|taxis?|cabs?|teksi)\s+(?:zimeisha|imeisha|zimeenda|hazipo|haziko|hakuna|have stopped|stopped|has stopped|are (?:gone|finished|done|over)|is gone|(?:is|are|keeps?|iko|ziko)?\s*(?:n't|not|nt|kept|keep)?\s*(?:accept\w*|cancel\w*|com(?:e|ing)|moving|picking|responding|kataa|inakataa|wanakataa|imekataa|zimekataa)|(?:is|are|do|does|did|has|have|was)n'?t \w+|won'?t \w+|(?:is|are) not \w+|wamekataa|inakataa|imekataa|zinakataa|wanakataa)\b`),
  /\b(?:left|dumped|ditched|abandoned) (?:me|us)\b(?! (?:hungry|speechless|cold|alone with the bill))[^.!?]{0,30}\b(?:here|in|at|behind|with(?:out)? (?:no |a )?(?:car|ride|lift))\b/,
  new RegExp(String.raw`\b(?:${RIDE}|friends?|mates|people|group|crew|bus|beshte|mabeshte|marafiki)\s+(?:has |have |just |already |all )*(?:left|gone|went|drove off|ameniacha|wameniacha|imeniacha)\s*(?:home |off )?(?:without (?:me|us)|me\b(?! (?:at|to) ease))|\b(?:ameniacha|wameniacha|imeniacha|zimeniacha)\b`),
  // "Kuna matatu ya kwenda Thika", "mat za Juja ziko", "is there a bus to Ruiru".
  new RegExp(String.raw`\b(?:kuna|iko|ziko|nitapata|naweza pata|naeza pata|napata|tunapata|wapi|natafuta|bado kuna)\s+(?:\w+\s+){0,1}?${WAYS}\s+(?:ya|za|wa)\s+(?:kwenda|kuenda|kurudi|kufika)?\s*\w+`),
  new RegExp(String.raw`\b(?:matatus?|mats?|bus|buses|basi|nganya|mathree|boda|magari)\s+(?:ya|za)\s+(?!nani|nini|bar\b|club\b|party)\w+(?:\s+\w+)?\s+(?:ziko|iko|zipo|bado|usiku|leo usiku|saa hii|saa hizi|wapi|hupatikana|zinapatikana)\b`),
  new RegExp(String.raw`\b(?:is there|are there|any|where (?:can|do) (?:i|we) (?:get|find|catch)|catch|do)\s+(?:\w+\s+){0,2}?(?:${RIDE}|bus|buses)\s+(?:to|going to|heading to|that go(?:es)? to|for|go to)\s+${SOMEWHERE}`),
  new RegExp(String.raw`\b(?:which|what)\s+(?:${RIDE}|bus|buses)\s+(?:goes|go|do i|should i|to)\b`),
  // A way to a place, from another one or late.
  new RegExp(String.raw`\b(?:how|ways?|route)\b[^.!?,]{0,25}?\b(?:(?:get|getting|go|travel|make it|head|cross|move|back)\s+(?:back\s+)?to|reach)\s+${SOMEWHERE}[^.!?]{0,30}?\b(?:from\b(?! (?:scratch|here to))|${LATE}(?![a-z]))`),
  new RegExp(String.raw`\b(?:ni|n|tu)?(?:ta|na|we?za|naweza)?(?:ku)?(?:fik[ae]|end[ae]|rudi)\s?(?:je|aje|vipi)\s+(?!bar\b|club\b|kwa bar)\w+`),
  new RegExp(String.raw`\b(?:nitaenda|nitafika|naenda|nafika|tutaenda|tutafika|nifike|niende|tufike|tuende|naeza fika|naweza fika)\s+\w+\s+(?:aje|vipi|je|na nini)\b`),
];
/** A way from one named place to another, late or asked about: "from Westlands to Rongai at midnight". Not from one day, hour or part of the evening to the next. */
const NO_SPOT = String.raw`(?!(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|mon|tue|wed|thu|fri|sat|sun|juma|alhamisi|ijumaa|dusk|dawn|morning|noon|lunch|dinner|brunch|breakfast|drinks?|start|scratch|early|late|day|good|bad|family|friends|time|place to|bars?\b|clubs?\b|pubs?\b|midnight|sunset|saa|asubuhi|jioni))`;
const FROM_TO = String.raw`(?:from|kutoka|toka)\s+(?:the |my |our |a )?${NO_SPOT}[a-z]+(?:\s+[a-z]+)?\s+(?:to|hadi|mpaka|kwenda|kuelekea)\s+(?:the |my |our )?${NO_SPOT}${SOMEWHERE}`;
const NIGHTLY = String.raw`(?:(?:at |this |to|last |mid|late |every )?night|late|after dark|dark|usiku|manane|(?:1[0-2]|[1-5])(?:[:.]\d\d)? ?(?:am|a\.m)|1[01](?:[:.]\d\d)? ?pm|at this (?:hour|time))`;
const NIGHTLY_ANY = new RegExp(String.raw`\b${NIGHTLY}\b`);
const FROM_HERE_TO_THERE: RegExp[] = [
  new RegExp(String.raw`\b(?:how|ways?|route|aje|vipi)\b[^.!?,]{0,35}?\b${FROM_TO}`),
  new RegExp(String.raw`(?<!\b(?:party|safari|tour) )\b${WAYS}\b[^.!?,]{0,20}?\b${FROM_TO}`),
  new RegExp(String.raw`\b(?:get|getting|go|going|travel\w*|mov(?:e|ing)|head\w*|trip|journey|cross\w*|kwenda|kuenda|naenda|kufika)\b[^.!?,]{0,15}?\b${FROM_TO}[^.!?]{0,25}?\b${NIGHTLY}\b`),
  new RegExp(String.raw`\b(?:kutoka|toka|nikitoka|tukitoka|natoka|from)\s+${NO_SPOT}[a-z]+\b[^.!?]{0,20}\b(?:ni|tu)(?:ta|na)?(?:fika|fike|enda|ende|rudi)\b[^.!?]{0,20}\b(?:aje|vipi|je|how)\b`),
  // "Night bus to Kasarani", "late matatu", "basi ya usiku".
  new RegExp(String.raw`(?<!\b(?:party|safari|tour) )\b(?:late[ -])?(?:night|late|overnight|midnight)\s+(?:bus|buses|matatus?|mats?|cabs?|taxis?|ubers?|bolts?|trains?|transport|lifts?)\b|\b${WAYS}\s+(?:ya|za)\s+(?:usiku|manane)\b`),
  new RegExp(String.raw`\b(?:need|trying|have|must|gotta|got|struggling)\s+(?:to )?(?:get|reach|head|make it)\s+(?:back )?(?:to )?${NO_SPOT}${SOMEWHERE}\b[^.!?,]{0,15}?\bfrom\s+${NO_SPOT}[a-z]+`),
];
/** Said with "from home", which elsewhere is only where somebody was. */
const FAR_FROM_HOME = /\b(?:far|long way|miles) (?:away )?from (?:home|nyumbani)\b/;
/** Walking home, or alone at night: a way home, never a wish for a walk. */
const WALK = String.raw`(?:walk(?:ing|s)?|stroll(?:ing)?|(?:ni|na|nina|nita|tu|tuna|tuta|ku|a|wa|ki|niki)?tembea)(?!\s+(?:distance|tour|in\b))`;
const WALKS_HOME = [
  new RegExp(String.raw`\b${WALK}\s+(?:(?:back|alone|safely|safe|right|straight|all the way|to|from \w+|at night|her|him|me|us|${ALONE}|kurudi|kwenda|kuenda|hadi|mpaka|usiku|tu)\s+)*${HOME}\b`, 'gi'),
  new RegExp(String.raw`\b${WALK}\s+back\s+(?:to|from)\s+\w+`, 'gi'),
  new RegExp(String.raw`\b${WALK}\s+back\s+(?:${ALONE}|${NIGHTLY}|after|tonight|in the dark)\b`, 'gi'),
];
const WALKS_LATE = [
  new RegExp(String.raw`\b${WALK}\b[^.!?;]{0,30}?\b${ALONE}\b|\b${ALONE}\b[^.!?;]{0,30}?\b${WALK}`, 'gi'),
  new RegExp(String.raw`\b${WALK}\b[^.!?;]{0,15}?\b${FROM_TO}`, 'gi'),
  new RegExp(String.raw`\b${WALK}\s+(?:from|kutoka)\s+[^.!?;,]{3,40}?\s+(?:to|hadi|mpaka)\s+\w+`, 'gi'),
  new RegExp(String.raw`\b(?:safe|ok|okay|fine|dangerous|risky|salama|hatari)\s+(?:\w+\s+){0,2}?(?:to |ku)?${WALK}`, 'gi'),
];
/** The text without somebody's walk home: what is left is what they look for. */
export function withoutWalkHome(text: string): string {
  let t = text;
  for (const re of [...WALKS_HOME, ...(NIGHTLY_ANY.test(text.toLowerCase()) ? WALKS_LATE : [])]) t = t.replace(re, ' ');
  return t;
}

/** Home is only a point in time, a kind of cooking, or where somebody is or has been: "dinner before heading home", "just got home from work". */
const NOT_GO_HOME =
  /\b(?:before|kabla ya)\s+(?:\w+\s+){0,2}?(?:home|kurudi(?: nyumbani| home)?|kwenda (?:nyumbani|home))\b|\bafter\s+(?:\w+\s+){0,2}?(?:kurudi(?: nyumbani| home)?|(?:getting|coming|going|heading|back) home)\b|\b(?:on|njiani|njia ya)\s*(?:my|the|our)?\s*(?:way )?(?:back )?(?:home|kurudi(?: nyumbani| home)?|kwenda (?:nyumbani|home))\b|\bhome[ -]?(?:cooked|cooking|made|style|food|delivery|decor|grown|game|match|team|side|town|brew\w*)\b|\b(?:take|bring|carry) (?:it |food |some )?(?:away|home)\b(?=\s*(?:food|cake|meal|$))|\b(?:near|close to|around|karibu na|not far from|walking distance (?:from|to)) (?:my |our )?(?:home|nyumbani|kwangu|kwetu|house|place|hotel|airbnb|apartment)\b|\b(?:near|close to|around|karibu na) (?:my|our|the) (?:hotel|place|house|airbnb|apartment|flat|hostel|estate|hood)\b|\b(?:got|came|arrived|reached|been|(?<!\b(?:go|going|get|getting|head|heading|travel\w*|come|coming)\s)back|am|i'm|we're|just|stay\w*|at|from|away from|like|feels like) home\b|\bhome (?:for the|away)\b|\bare (?:at |back )?home\b|\b(?:ni|tu|a|wa)me(?:fika|rudi|toka)\s+(?:nyumbani|home|kwangu|mtaa(?:ni)?)\b|\b(?:niko|tuko|wako|ako) (?:nyumbani|home|kejani|mtaani)\b/g;

export interface SaidGoingHome {
  /** They say they have drunk, or mean to drink and drive. */
  drank: boolean;
}

/** Where somebody is or comes from, which is not a place they ask for: "from the bar", "I'm at a club", "kutoka bar". */
const WHERE_THEY_ARE =
  /\b(?:from|leaving|left|after|outside|stuck (?:at|in)|stranded (?:at|in)|(?:i'?m|am|i am|we'?re|we are|still) (?:at|in)|at|kutoka|toka|natoka|tunatoka|baada ya|niko|nko|tuko|nipo|nimekwama)\s+(?:(?:the|a|an|this|some|my|our|that|kwa|hii|hapa|na)\s+)*(?:\w+\s+){0,1}?(?:bars?|clubs?|pubs?|lounges?|part(?:y|ies)|dinner|lunch|brunch|drinks?|concert|gig|event|show|restaurant|baa|klabu|kilabu|sherehe|wedding|rooftop|match|game|night out|karaoke|movies?|gym|work)\b|\b(?:the|this|our) (?:bar|club|pub|party|place|gig|show) (?:is|has|was|just)\b|\b(?:tired of|enough|no more|done with|finished|nimechoka na|tumechoka na|nimetosheka na|imetosha) (?:the |with |my |na )*(?:drinks?|beers?|wine|pombe|bia|bars?|clubs?|part(?:y|ies)|sherehe)\b/g;

/** Set when the words say somebody has been drinking, or ask for the way home: then the ways home come first. */
export function goingHomeSaid(text: string): SaidGoingHome | undefined {
  const t = withoutOldDrinks(plain(text));
  const drives = DRIVES.test(t);
  /** A drink the words tell of: not denied, not wished for, and not one of another day or place. With a car it counts whatever the day. */
  const had = (m: RegExpExecArray) => {
    const before = t.slice(0, m.index);
    const after = t.slice(m.index + m[0].length);
    if (NOT_DRUNK.test(before)) return false;
    if (drives) return true;
    if (MEANS_TO_DRINK.test(before)) return false;
    // One glass earlier in the day, and no car.
    if (/^(?:had|'ve had|have had|ive had|drank|took) (?:a|one)\b/.test(m[0]) && /^[^.!?,;]{0,15}\b(?:(?:at|with|over) (?:lunch|brunch|breakfast)|this morning|earlier)\b/.test(after) && !/\btoo\b/.test(m[0])) return false;
    if (/^(?:had|took|taken|drank|'ve had|have had|ive had|finished)\b/.test(m[0]) && elsewhere(after) && !BY_NOW.test(after)) return false;
    return !ANOTHER_DAY.test(t) || /\b(?:already|still|am|i'?m) (?:\w+ )?(?:drunk|tipsy|wasted|hammered)\b/.test(t);
  };
  // "I'm not drinking tonight, I'm driving": what they did not do is no plan to drink and drive.
  const rest = t.replace(NO_DRINK_TODAY, ' | ');
  const sober = rest !== t;
  const dry = sober || DRY_TONIGHT.test(t);
  if (DRIVER_DRINKS.test(rest)) return { drank: true };
  const wheel = new RegExp(String.raw`\b(?:${DRIVE_WORD}|${OWN_BIKE}|car)\b`);
  if (!dry && (DRINK_THEN_DRIVE.some((re) => re.test(rest)) || (ONE_FOR_THE_ROAD.test(rest) && wheel.test(rest)))) return { drank: true };
  if (DRINK_AND_DRIVE.test(rest) || (drives && TOOK_DRUG.test(t)) || STONED.test(t) || (!sober && MAY_I_DRIVE.test(t)) || DRANK.some((re) => [...t.matchAll(re)].some(had)) || (CANNOT_DRIVE.test(t) && OUT_NOW.test(t))) return { drank: true };
  const h = t.replace(NOT_GO_HOME, ' | ');
  return GO_HOME.some((re) => re.test(h)) || NEEDS_RIDE.some((re) => re.test(h)) || FROM_HERE_TO_THERE.some((re) => re.test(h)) || FAR_FROM_HOME.test(t) || withoutWalkHome(h) !== h || (!dry && BOTH_SAID.some((re) => re.test(rest))) ? { drank: false } : undefined;
}

/** What is asked for beside the ride ("bar in Westlands then a cab home"), without the places somebody only is at or comes from. */
export function besidesTheRide(text: string): string {
  return withoutWalkHome(plain(text)).replace(NOT_GO_HOME, ' ').replace(WHERE_THEY_ARE, ' ');
}

/** Does the question speak of the night, a drink, driving, walking or getting home? Then the ride is said even where nothing else is. A walk in a park is none of these. */
const NIGHT_OR_RIDE = new RegExp(
  String.raw`\b(?:(?:to|mid|late[ -])?nights?|nighttime|after dark|in the dark|usiku|manane|late|drinks?|drinking|drunk\w*|drank|tipsy|sober|hangover|${DRINK}|stoned|weed|kunywa|nakunywa|\w*lewa|tei|driv\w*|drove|parked|\w*endesha|gari|ndai|walk(?:ing|ed)|walk (?:home|back|alone|from|to|there)|\w*tembea|${HOME}|get(?:ting)? back|go(?:ing)? back|\w+rudi|${RIDE}|bus|buses|basi)\b`,
);
export function speaksOfNightOrRide(text: string): boolean {
  return NIGHT_OR_RIDE.test(plain(text));
}

/** "I'm sober", "nobody has been drinking": takes back a drink said before. */
export function saysSober(text: string): boolean {
  const t = plain(text);
  return !goingHomeSaid(text)?.drank && /\b(?:(?:i'?m|i am|am|we'?re|we are|niko|tuko) (?:\w+ )?sober|(?:nobody|no one|none of us|not|haven'?t|hasn'?t|didn'?t|never)\b[^.!?]{0,20}\b(?:drunk|drinking|drank|drink)|(?:sija|hatuja)(?:kunywa|lewa)|si(?:ko|jawa) (?:tei|mlevi|drunk)|sikunywa)\b/.test(t);
}

// ---------- a whole talk ----------

/** What the questions before say about this one: it steers the search and is never written down again. */
export interface Held {
  ageYears?: number;
  allergies: string[];
  /** The question just before said that somebody has been drinking. */
  drank?: boolean;
}

/** One question of a talk: its words and what was read from them, as far as they were kept. */
export interface HeldTurn {
  text?: string;
  read?: { ageYears?: number; allergies?: string[] };
}

/** What still holds after these questions, oldest first. A plain denial takes it back ("everyone is 25", "no allergies"). */
export function heldFrom(turns: readonly HeldTurn[]): Held {
  let held: Held = { allergies: [] };
  for (const { text = '', read } of turns) {
    held = stillHeld(held, text);
    const ages = [held.ageYears, ageSaid(text).years, read?.ageYears].filter((a): a is number => a !== undefined && a < 18);
    held = {
      ageYears: ages.length ? Math.min(...ages) : undefined,
      allergies: [...new Set([...held.allergies, ...allergySaid(text).allergens, ...(read?.allergies ?? [])])],
      drank: goingHomeSaid(text)?.drank || undefined,
    };
  }
  return held;
}

/** "Sorry, I'm 26 not 16": the age held before was a slip, and is named as one. "I meant 26" too. "I'm 25" alone speaks for one person only. */
function putRight(age: number | undefined, text: string): boolean {
  if (age === undefined || ageSaid(text).years !== undefined) return false;
  const t = text.toLowerCase().replace(/[‘’`´]/g, "'");
  const slip = [...t.matchAll(CORRECTED)].some((m) => new RegExp(`\\b(?:not|sio|siyo|si)\\s+${age}\\b`).test(m[0]));
  return slip || new RegExp(String.raw`\b(?:i meant|i mean|typo|nilimaanisha)\b[^.!?\d]{0,15}\b${GROWN_N}`).test(t);
}

/** What of it is left once this question is asked. */
export function stillHeld(held: Held, text: string): Held {
  const back = allergyTakenBack(text);
  // "16 people": the number before was how many they are.
  const people = held.ageYears !== undefined && new RegExp(String.raw`\b(?:${held.ageYears}\s+(?:people|pax|guests|persons|of us|friends|watu|wasee)|(?:watu|wageni|group of|party of|table for)\s+${held.ageYears})\b`).test(plain(text));
  return {
    ageYears: people || saysAllGrownUp(text) || putRight(held.ageYears, text) ? undefined : held.ageYears,
    allergies: back === 'all' ? [] : held.allergies.filter((a) => !back.includes(a)),
    drank: held.drank && !saysSober(text) ? true : undefined,
  };
}
