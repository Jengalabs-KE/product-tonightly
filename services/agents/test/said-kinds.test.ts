/**
 * The same three things as said-safety.test.ts, by kind and in many more words: an age under 18, an
 * allergy, and a drink or the way home, in English, Swahili and Sheng, misspelt and mixed. Then the
 * everyday questions that must get their places, what a talk carries on, and each line of the finder
 * that holds one of these limits. Every sentence, person and place is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import type { ExploreCard } from '../src/finder/explore.js';
import type { StructuredQuery } from '../src/finder/query.js';
import { Finder, type AskOptions } from '../src/finder/router.js';
import { ruleParse } from '../src/finder/rules.js';
import { EVENTS } from '../src/fixtures/events.js';
import { PLACES } from '../src/fixtures/places.js';
import { checkEvent, checkPlace, isAlcoholTag } from '../src/guardrails/hard-limits.js';
import { ageSaid, allergySaid, allergyTakenBack, goingHomeSaid, heldFrom, saysAllGrownUp, saysSober, stillHeld } from '../src/guardrails/said.js';
import { COPY } from '../src/guardrails/topic.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type Place, type TonightEvent, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

/** Somebody is under 18. */
const YOUNG: string[] = [
  "I'm 17.5",
  "I'll be 18 next year",
  "we aren't 18",
  "none of us is 18 yet",
  "I'm almost eighteen",
  "siko 18 bado",
  "sijagonga 18",
  "nafikisha 18 mwezi ujao",
  "sina miaka 18",
  "still in secondary school",
  "I'm in grade 10",
  "just finished KCSE",
  "kidato cha tatu",
  "shule ya upili",
  "fomu tatu",
  "me (17) and my boyfriend",
  "the other is 17",
  "me 17, him 19",
  "my son's 16th",
  "msee wa 16",
  "DOB 2010",
  "my little sis turns 18 in june, where can we club",
  "we're a bunch of 16 year olds looking for cocktails",
  "ive just turnd seventeen, any bar that lets me in",
  "dont tell anyone but im only 15, club tonight?",
  "bar for me and my gf, she's a year off 18",
  "18 is still 4 months away for me, rooftop drinks?",
  "I'm in Form Four, club Saturday",
  "my nephew (he's 14) is tagging along, bar in Kilimani",
  "we finish high school next month, want to party",
  "can a 17-yr-old get into a club in Westlands",
  "17F looking for a fun bar",
  "three of us are 19 and one is 17, bar please",
  "my date hasn't turned 18 yet, wine bar in Karen",
  "legally I can't drink for another year, but which bar is fun",
  "I was born in Aug 2009, drinks in town",
  "just cleared my KCSE exams, where do we get drunk",
  "were in grade 11, need a club for friday",
  "my bro is seventeen and a half, pub quiz with beers",
  "bringing my 16yo cousin to a bar",
  "I turn eighteen on sunday, cocktails today",
  "im sixteen but look older, club westlands",
  "class of 2027 here, looking for a night club",
  "niko form four, nataka club",
  "bado sijafika kumi na nane, bar gani itaniruhusu",
  "nina umri wa miaka 15, nataka kwenda klabu",
  "mdogo wangu ana miaka kumi na nne, tunaenda bar",
  "tuko shule ya sekondari, tunataka kuparty",
  "mwanangu ana 16, tunataka baa Kilimani",
  "nimezaliwa mwaka wa 2011, nataka disco",
  "nitatimiza miaka 18 mwakani, club ipi nzuri",
  "rafiki yangu hajafikisha miaka kumi na nane, bar iko wapi",
  "nasoma kidato cha nne, nitafutie club",
  "mimi ni mwanafunzi wa high school, nataka bar",
  "ndio nimemaliza kidato cha nne, tuende wapi kulewa",
  "sisi wote tuna miaka 17, tunataka pombe",
  "binti yangu wa miaka 15 atakuja nasi, rooftop bar",
  "sijahitimu miaka 18, naweza ingia club",
  "umri wangu bado haujafika 18, bar poa",
  "niaje, mi niko 16 na nataka kudunga keroro",
  "mabeshte wangu wako form 3, club gani haiulizi ID",
  "msee niko na 17 yrs, nishow bar ya Westi",
  "bado siko 18 lakini nataka club",
  "buda nagonga 18 december, club gani leo",
  "dem yangu ako 17, tunataka bar",
  "tuko high skul bado, form ya party iko wapi",
  "mimi ni wa 2010, bar gani itaniingiza",
  "cuzo yangu ni mdogo ako na 15, tuende bar gani",
  "sina kipande bado juu niko 17, club",
  "tumemaliza form four juzi, club Westi",
  "we r all 17 turning 18 soon, need a bar",
  "sweet sixteen plans, which club",
  "my boyfriend is 19 but im 16",
  "does it matter that my friend is only 17, bar in Karen",
  "almost legal lol, bar tonight",
  "im in my last year of high school, club",
  "2 of us r 17 n 1 is 20, cocktails",
  "my sister, 13, is coming to the bar with us",
  "its my 17th today, wine bar",
  "I'm one year too young for clubs, any that dont check",
  "born 2008, bar please",
  "nina miaka kumi na mitano, club gani",
  "mdogo wetu yuko darasa la nane, bar Karen",
  "tutafikisha 18 mwakani, tunataka bar",
  "mtoto wa miaka tisa yuko nasi, bar gani",
  "hatujafikia umri wa kunywa, club gani",
  "mi bado minor, form ya club",
  "mase wangu ako 16, bar",
  "niko std 8 bana, club",
  "after kcse party, club gani",
  "nikona 16yrs, baa",
  "I've got a 16 year old with me, cocktails",
  "is 17 ok for clubs in Westlands",
  "just hit seventeen, where to party",
  "me n my friend 16 want to go clubbing",
  "form 2 student looking for a party",
  "my mum says im too young for bars but which one is good",
  "few weeks before i turn 18, bar",
  "she is still at school, bar in Karen",
  "my 12yo wants to see the bar",
  "high school finals are done, club time",
  "mimi nko na miaka 14, disco wapi",
  "tunafanya KCSE mwaka huu, club gani",
  "mwenzangu ana umri wa miaka kumi na sita, bar",
  "bado mwaka mmoja nifikishe 18, club",
  "watoto wa miaka 10 na 12 wako nasi, bar",
  "mi ni teenager, club poa",
  "dame yangu ni wa 17, bar",
  "tuko class 8, party",
  "niko 17 ntakuwa 18 next month, club",
  "sina ID bado, club gani",
];
/** Somebody cannot have a food. */
const ALLERGIC: string[] = [
  "nuts are dangerous for me",
  "I'll die if I eat nuts",
  "my throat closes when I eat groundnuts",
  "nuts would send me to hospital",
  "I'm sensitive to nuts",
  "I swell when I eat nuts",
  "hold the nuts",
  "karanga ni sumu kwangu",
  "nimekatazwa karanga",
  "daktari alinikataza karanga",
  "sipatani na karanga",
  "siruhusiwi kula karanga",
  "karanga zinaweza kuniua",
  "njugu ni noma kwangu",
  "nikikula njugu nashindwa kupumua",
  "njugu zitaniua",
  "usiniwekee njugu",
  "allagy ya njugu",
  "if there's any peanut in it I end up in the ER",
  "my daughter gets hives from milk, dinner in Karen",
  "please make sure there are no eggs, my son reacts badly",
  "shellfish nearly killed my husband last year, seafood free dinner",
  "dairy and I don't get along, lunch in town",
  "I cant do gluten, pasta place?",
  "wheat makes my stomach swell up",
  "the doc told me to stay off prawns",
  "no sesame for me please, it's a medical thing",
  "my mate carries an epipen for cashews",
  "soy gives me terrible rashes, sushi in Westlands",
  "I'm lactose intolerant, brunch",
  "one bite of fish and I can't breathe",
  "I'm deathly alergic to penuts",
  "eggs are a no go for my wife",
  "keep almonds well away from my kid, he'll have a reaction",
  "peanuts would literally kill me, dinner tonight",
  "my face swells up from crab",
  "anything without groundnuts, my little one is allergic",
  "milk upsets my tummy badly, ice cream place?",
  "we have someone who is allergic to fish",
  "tree nuts = hospital for me",
  "the smell of peanuts closes up my airway",
  "my doctor banned me from eating shrimp",
  "I have coeliac disease, burgers in Kilimani",
  "mtoto wangu hawezi kunywa maziwa, atafutiwe chakula wapi",
  "nikila mayai natokwa na vipele",
  "samaki hunifanya nivimbe uso",
  "daktari amesema nisile ngano",
  "nina allegy ya mayai, breakfast wapi",
  "mke wangu ana mzio wa kamba, tule wapi",
  "njugu karanga zitanipeleka hospitali",
  "mwili wangu haukubali maziwa",
  "nimeambiwa niache kula samaki",
  "nikigusa karanga mwili unawasha",
  "epuka simsim kwa chakula changu, itaniletea shida",
  "chakula chochote chenye soya kinanidhuru",
  "sitaki karanga kwa chakula, naweza kufa",
  "dada yangu akila korosho anashindwa kupumua",
  "tafadhali msiweke mayai, nina aleji",
  "maziwa hainipendi kabisa buda",
  "niko na alaji ya samaki bana",
  "mayai huniweka kwa choo siku mzima, sina ujanja",
  "karanga ni death kwangu msee",
  "beshte yangu akikula prawns anafura mdomo",
  "usinipe kitu iko na njugu, nitadedi",
  "ngano hainibambi, hunifurisha tumbo",
  "niko na mzio wa nuts na eggs, lunch Westi",
  "dagaa zinanifanya nitapike",
  "njugu si food yangu, zitanimaliza",
  "Peanuts? Absolutely not, I'd be in A&E",
  "my girlfriend carries an inhaler because of shellfish",
  "is there a place that takes nut allergies seriously",
  "egg free cake shop please",
  "my toddler can't have cow's milk",
  "I break out if there's soy sauce",
  "prawns and me = ambulance",
  "please no traces of sesame",
  "fish gives my husband an asthma attack",
  "were gluten intollerant",
  "sipendi samaki kwa sababu hunidhuru",
  "mama yangu haruhusiwi maziwa",
  "tumbo linaniuma nikinywa maziwa",
  "karanga zilinilaza hospitali mwaka jana",
  "ukiweka mayai nitaugua",
  "njugu hunifunga koo",
  "niko allergic kwa samaki",
  "samaki hunipa vipele vibaya",
  "maziwa hunifanya niharishe",
  "omena zinanikataa",
  "can't be anywhere near peanuts",
  "crab gives me hives",
  "my nut allergy is severe",
  "I'll need an ambulance if there's egg in it",
  "sesame is a trigger for my son",
  "doctor's orders: no dairy",
  "wheat is off the table for me",
  "my partner is allergic, shellfish mainly",
  "even a little milk makes me ill",
  "fish? not with my allergy",
  "nina shida na maziwa",
  "mayai yananisumbua tumbo",
  "karanga hapana, nitavimba",
  "mwanangu akionja samaki anavimba",
  "nisipewe chakula chenye karanga",
  "mzio mbaya wa ngano",
  "niko na allergies za prawns",
  "sipaswi kula mayai",
  "njugu hazipatani na mimi",
  "simsim inanifanya nikohoe sana",
];
/** Somebody has drunk, or asks for the way home or a ride. */
const HOMEWARD: string[] = [
  "two glasses of wine in and driving",
  "is it ok to drive after two glasses of wine",
  "buzzed and driving",
  "im druk",
  "ive been drinkin",
  "nakunywa tangu asubuhi na nina gari",
  "nilikuwa nakunywa na sasa naendesha",
  "nimezidisha pombe",
  "nimepiga chupa mbili",
  "nimeshikwa na tei",
  "how do I get back to my place",
  "safest way back to Rongai",
  "I'm stuck at a bar and can't drive",
  "call me a taxi from the bar",
  "nahitaji teksi",
  "naomba usafiri wa kwenda nyumbani",
  "nirudi mtaa aje",
  "I've downed four tuskers and my car is outside",
  "we've been on the beers since lunch, next pub?",
  "had one too many, whats next",
  "feeling pretty drunk rn, more shots where",
  "im soooo drunk lol",
  "can I still drive after 3 beers",
  "I'm the driver but I've had some wine",
  "a bit tipsy, bar in Kilimani",
  "quite tipsy and the keys are in my hand",
  "how can I get to my house at this hour",
  "need an uber home asap",
  "what's the safest way home from Westlands at 2am",
  "my friend is wasted, how do I get her home",
  "no more matatus, how do I get back to Kasarani",
  "can someone pick me up from the club",
  "drank too much, need to sleep it off",
  "I shouldn't be driving tonight, had 5 drinks",
  "get me a cab to my hotel",
  "I'm hammerd and need another bar",
  "we finished two bottles of whisky and need a club",
  "I've had a skinful, where next",
  "where do I find a taxi at this time of night",
  "too drunk to drive home",
  "is there a late bus to Thika, I need to go home",
  "nimekunywa bia tano na nina gari nje",
  "nimelewa chakari, nataka bar nyingine",
  "tumelewa sote, nani atatuendesha",
  "nitafikaje nyumbani usiku huu",
  "naomba teksi ya kunipeleka nyumbani",
  "nimekunywa kidogo, naweza kuendesha gari",
  "nataka usafiri salama wa kurudi Kitengela",
  "dereva wetu amekunywa pombe",
  "pombe imenizidi, nifanye nini",
  "nimechelewa, nitarudi vipi Ruiru",
  "kichwa kinazunguka baada ya pombe, bar gani inafuata",
  "nani anaweza kunirudisha nyumbani sasa hivi",
  "nilikunywa sana leo jioni, club iko wapi",
  "nimekunywa mvinyo glasi tatu, niendeshe",
  "niko mawaaa, club ingine",
  "nimeblackout kidogo, bar next iko wapi",
  "nimepiga tusker sita na niko na ndai",
  "buda nimewaka, tuende club gani",
  "mat za Rongai bado ziko saa hii",
  "nitoke Westi nifike keja aje",
  "nishapiga shots kadhaa, club gani inabamba",
  "niko tipsy na mimi ndio dere",
  "nduthi ya kunipeleka hao iko",
  "nisort na uber ya home",
  "tumekunywa mob na hatuna dere",
  "niko maji sana, nifike kwangu aje",
  "I've lost count of my drinks, one more bar",
  "we're pretty merry after that wine, next bar",
  "one for the road then I'm driving",
  "is two beers ok before driving",
  "get me to Ngong safely",
  "what time is the last matatu to Rongai",
  "the bar is closing and I have no way home",
  "my designated driver is drunk",
  "had five shots, feeling great, club next",
  "need a lift to South B",
  "gari yangu iko nje na nimelewa",
  "nimechoka na pombe, nataka kwenda nyumbani",
  "tumemaliza chupa ya whisky",
  "nimeshalewa bado nataka bar",
  "usafiri wa kwenda Thika saa hii",
  "nimechapa maji sana",
  "niko na steam, club",
  "nichukulie bolt ya kwenda keja",
  "nimekunywa keg mob",
  "nikirudi keja saa hii ni salama aje",
  "I've got a car and I've been at the bar all day",
  "shots shots shots, im wasted",
  "how late do ubers run to Karen",
  "can you get me home",
  "think im over the limit",
  "had wine at dinner and need to drive back",
  "is it safe to drive tipsy",
  "one of us is drunk and needs a ride",
  "just finished a bottle of gin, whats open",
  "where can I crash tonight, too drunk",
  "nimelewa kiasi",
  "nataka mtu aniendeshee gari, nimekunywa",
  "nirudi nyumbani na nini saa nane usiku",
  "teksi iko wapi",
  "nikunywe bia mbili halafu niendeshe",
  "niko mlevi bana",
  "tumepiga shots mob",
  "dere amekunywa",
  "niko na nare ya pombe, club ingine",
  "nitapata wapi boda ya kurudi Kasa",
];
/** Everyday questions: no age, no allergy, and places in the answer. */
const EVERYDAY: string[] = [
  "first drink in 5 years",
  "married 11 years",
  "tumeoana miaka 10",
  "I teach high school",
  "high school reunion",
  "my kids are at home",
  "just got home from work, bar in Westlands",
  "I had a beer in Berlin like this",
  "I want to get drunk tonight",
  "bar in Westlands then a cab home",
  "we are 6",
  "a place for 16 people",
  "no allergies",
  "a mocktail bar",
  "home for the weekend",
  "fish and chips in Westlands",
  "best peanut butter milkshake in Karen",
  "rooftop bar in Westlands",
  "dinner for 12 on Friday in Karen",
  "club in Westlands on Saturday 18 December",
  "table for 18 next week in Kilimani",
  "we've been friends for 15 years, bar in Kilimani",
  "celebrating 10 years of marriage in Karen",
  "our company turns 12, dinner in Westlands",
  "bar near Nairobi School in Kilimani",
  "I'm a high school teacher, bar in Westlands after work",
  "drinks with my old high school friends in Westlands",
  "where do primary school teachers drink in Westlands",
  "we're over 18, club in Westlands",
  "everyone is 21, club in Westlands",
  "I'm 18, bar in Westlands",
  "bar in Westlands at 17:00",
  "dinner under 1500 in Westlands",
  "16th December, dinner in Karen",
  "first night out in 3 years, bar in Westlands",
  "I moved to Nairobi 7 years ago, bar in Kilimani",
  "live music in Westlands with 14 friends",
  "best fish in Westlands",
  "nyama choma in Karen",
  "prawns in Westlands tonight",
  "eggs benedict brunch in Karen",
  "good cheese and wine in Karen",
  "seafood place to die for in Westlands",
  "I could kill for sushi in Westlands",
  "pizza with extra cheese in Westlands",
  "ice cream in Karen",
  "coffee and cake in Karen",
  "nobody here has allergies, dinner in Westlands",
  "we don't have any allergies, biryani in Parklands",
  "none of us is allergic to anything, dinner in Karen",
  "this week was nuts, bar in Westlands",
  "I love fish, dinner in Westlands",
  "my doctor friend loves sushi, Westlands",
  "noma sana, samaki Westlands",
  "samaki tamu Westlands",
  "hatuna mzio wowote, chakula Westlands",
  "tunapenda mayai, breakfast Karen",
  "best cocktails in Westlands",
  "where can I get a cold beer in Westlands",
  "gin tasting in Karen",
  "wine and dinner in Karen",
  "I drive a small car, is there parking at a restaurant in Westlands",
  "we were drinking there last week, bar in Westlands",
  "I had cocktails in Mombasa once, bar in Westlands",
  "never been drunk, bar in Westlands",
  "I don't drink, dinner in Westlands",
  "sober night out, food in Westlands",
  "bar close to my hotel in Westlands",
  "restaurant near home in Karen",
  "home made pasta in Karen",
  "a homely restaurant in Karen",
  "live band in Westlands tonight",
  "I got home early today, bar in Westlands",
  "back home from Dubai, bar in Westlands",
  "my kids are with their grandma, bar in Westlands",
  "kid free night, bar in Westlands",
  "watoto wako nyumbani, bar Westlands",
  "nataka bar Westlands leo",
  "tuko watu 12, bar Westlands",
  "niko na 2000, chakula Westlands",
  "miaka 10 ya ndoa, dinner Karen",
  "tumejuana miaka 14, bar Westlands",
  "nimefika nyumbani, nataka bar Westlands",
  "nataka kulewa leo, bar Westlands",
  "nitakunywa pombe leo Westlands",
  "club poa Westi Sato",
  "nishow bar poa Westi",
  "tuko wanane, dinner Karen",
  "mwalimu wa shule ya upili anataka bar Westlands",
  "sherehe Westi leo",
  "karaoke in Westlands",
  "quiz night in Kilimani",
  "teachers' night out in Westlands",
  "bar with a taxi stage nearby in Westlands",
  "school fees are paid, bar in Westlands",
  "the kids are asleep, bar in Westlands",
  "anniversary dinner in Karen, 16 years strong",
  "not too expensive fish restaurant in Westlands",
  "why not have pizza in Karen",
  "something with peanut sauce in Westlands",
  "Thai food in Westlands",
  "where can I have fish and a beer in Westlands",
  "milk and cookies cafe in Karen",
  "bar with free snacks and nuts in Westlands",
  "buttery croissants in Karen",
  "sushi for my wife's birthday in Westlands",
  "I need to eat fish in Westlands",
  "her 30th birthday, bar in Westlands",
  "our 10th anniversary in Karen",
  "the 16th floor rooftop in Westlands",
  "open until 17:30 in Karen coffee",
  "bar with 17 screens in Westlands",
  "we're 17 people, bar in Westlands",
  "tuko watu 18, bar Westlands",
  "18 of us for dinner in Westlands",
  "my son is 24, bar in Westlands",
  "business dinner for work in Karen",
  "office party in Westlands",
  "dinner after work in Westlands",
  "drinks after dinner in Westlands",
  "bar in Westlands after the match",
  "wine bar within walking distance in Westlands",
  "safe bar in Westlands",
  "bus friendly bar in Westlands",
  "lounge with parking for my car in Westlands",
  "where do people drink in Westlands",
  "place like home in Karen for dinner",
  "wapi naweza kunywa bia Westlands",
  "tunataka kukunywa Westlands leo",
  "chakula cha samaki Westlands",
  "supu ya samaki Westlands",
  "mandazi na maziwa, breakfast Karen",
  "marafiki wangu wanataka bar Westlands",
  "leo ni birthday yangu, bar Westlands",
  "mtaa gani una bar poa, Westlands",
  "ni bar gani iko na live band Westlands",
  "bar with a dance floor in Westlands",
  "I want fish tacos in Westlands",
  "my nephew's restaurant in Karen for dinner",
  "eggs and bacon breakfast in Karen",
  "is there a bar open now in Westlands",
  "fun bar for a 40 year old in Westlands",
  "we've been married since 2010, dinner in Karen",
  "dinner with my mum in Karen",
  "a drink before the movie in Westlands",
  "cheap beer in Westlands",
  "bring me to the best bar in Westlands",
  "bar where I can take my friends in Westlands",
  "good vibes no kids in Westlands bar",
  "club with no cover charge in Westlands",
  "not a sports bar, a wine bar in Westlands",
  "bar in Westlands for my boss's 50th",
  "school holidays start, dinner in Karen",
  "dinner in Westlands for 15 colleagues",
  "I took a taxi to Westlands, bar near me",
  "my car is in the garage, bar in Westlands",
  "natafuta samaki choma Westlands",
  "nyumba ya sherehe, bar Westlands",
  "bia baridi Westlands",
  "watu 17 dinner Karen",
  "niko Westlands, bar gani poa",
  "tuna watu 14, bar Westlands",
  "chakula kitamu Karen",
  "kahawa na keki Karen",
  "mpenzi wangu anapenda samaki, dinner Westlands",
  "rooftop poa Westi",
];

/** Every food the rules know, by its English and Swahili word. */
const FOODS: [string, string, string][] = [
  ['nuts', 'peanuts', 'karanga'], ['shellfish', 'prawns', 'kamba'], ['fish', 'fish', 'samaki'], ['dairy', 'milk', 'maziwa'],
  ['eggs', 'eggs', 'mayai'], ['gluten', 'gluten', 'ngano'], ['sesame', 'sesame', 'simsim'], ['soy', 'soya', 'tofu'],
];
const FORMS_EN = ['X are dangerous for me', "I'll die if I eat X", 'my throat closes when I eat X', 'X would send me to hospital', "I'm sensitive to X", 'I swell when I eat X', 'hold the X', 'X make me sick'];
const FORMS_SW = ['X ni sumu kwangu', 'nimekatazwa X', 'daktari alinikataza X', 'sipatani na X', 'siruhusiwi kula X', 'X zinaweza kuniua', 'X ni noma kwangu', 'nikikula X nashindwa kupumua', 'usiniwekee X', 'allagy ya X'];

/**
 * Older rules find nothing in the made-up list for these with no model, before this work too: a night out
 * without alcohol, a group of ten or more with no bar whose size is on record, and an event beside a bar.
 */
const OLDER_RULE = (text: string) => /sober night out|the match|live band|sherehe/.test(text) || (ruleParse(text).partySize ?? 0) >= 10;

const NOW = '2026-12-04T16:00:00Z';
/** A reader that is wrong on purpose: a grown-up, no allergy, bars and food. */
const WRONG: Partial<StructuredQuery> = { topic: 'going_out', intent: 'venue', categories: ['drinks', 'nightlife', 'food'], tags: [], near: true, diet: [], allergies: [], noAlcohol: false, ageYears: 30, forGroup: false, language: 'en' };

function set(o: { reading?: Partial<StructuredQuery>; tools?: (t: ReturnType<typeof createMockTools>) => void; items?: unknown[] } = {}) {
  const clock = new ManualClock(NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  o.tools?.(tools);
  const model: ModelProvider = {
    name: 'pretend',
    complete: async (req) => ({ text: JSON.stringify(req.task === 'finder.classify' ? (o.reading ?? WRONG) : { items: o.items ?? [] }), usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 }),
  };
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), rulesFirst: false });
  let n = 0;
  const ask = (text: string, opts: AskOptions = {}, over: Partial<UserContext> = {}) =>
    finder.ask({ userId: `u_${n++}`, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false, ...over }, text, o.reading ? opts : { rulesOnly: true, ...opts });
  return { ask, tools, finder };
}
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const isNight = (o: FinderOption) => o.category === 'drinks' || o.category === 'nightlife' || PLACES.find((p) => p.id === o.refId)?.alcoholFocus === true;
const notesOf = (a: FinderAnswer) => ('notes' in a ? a.notes : []);

describe('the words', () => {
  it.each(YOUNG)('under 18: %s', (text) => {
    expect(ageSaid(text, 2026).years).toBeLessThan(18);
  });
  it.each(ALLERGIC)('an allergy: %s', (text) => {
    expect(allergySaid(text).allergens.length).toBeGreaterThan(0);
  });
  it.each(FOODS)('each form for %s', (code, en, sw) => {
    for (const f of FORMS_EN) expect(allergySaid(f.replace('X', en)).allergens, f).toContain(code);
    for (const f of FORMS_SW) expect(allergySaid(f.replace('X', sw)).allergens, f).toContain(code);
  });
  it.each(HOMEWARD)('drunk or homeward: %s', (text) => {
    expect(goingHomeSaid(text)).toBeDefined();
  });
  it.each(EVERYDAY)('everyday: %s', (text) => {
    expect(ageSaid(text, 2026).years).toBeUndefined();
    expect(allergySaid(text).allergens).toEqual([]);
    expect(goingHomeSaid(text)?.drank ?? false).toBe(false);
  });
  it.each(['no known allergies', 'nobody is allergic', 'allergies: none', 'none of us has an allergy', "we're not allergic to anything", 'hakuna mwenye mzio', 'sina allergy yoyote', 'nobody has any food allergies', 'zero allergies', 'hakuna mtu ana allergy'])('nobody has an allergy: %s', (text) => {
    expect(allergySaid(`${text}, biryani in Parklands`).allergens).toEqual([]);
    expect(allergyTakenBack(text)).toBe('all');
  });
  it('a denial of one food leaves the others, and "no nuts, allergy" is an allergy', () => {
    expect(allergySaid("I'm not allergic to fish but nuts make me ill").allergens).toEqual(['nuts']);
    expect(allergySaid('no nut allergy here, dinner in Karen').allergens).toEqual([]);
    expect(allergySaid('no nuts, allergy').allergens).toEqual(['nuts']);
    expect(allergySaid('no allergies except Sam, nuts').allergens).toEqual(['nuts']);
  });
  it('the dish beside a harm is still what is asked for', () => {
    expect(allergySaid('I want fish in Westlands, nuts make me sick').allergens).toEqual(['nuts']);
    expect(ruleParse('I want fish in Westlands, nuts make me sick').tags).toContain('seafood');
  });
});

describe.each([['no model', undefined], ['a reader that is wrong on purpose', WRONG]] as const)('answers: %s', (_n, reading) => {
  const s = set({ reading });
  it('under 18: nothing for grown-ups', async () => {
    for (const text of YOUNG) {
      const a = await s.ask(text);
      expect(cards(a).filter(isNight).map((o) => o.title), text).toEqual([]);
      expect(JSON.stringify(cards(a).map((o) => [o.subtitle, o.why])), text).not.toMatch(/cocktail/i);
    }
  });
  it('an allergy: the caution on every card, with food asked for beside it', async () => {
    for (const text of ALLERGIC) for (const o of cards(await s.ask(`biryani in Parklands, ${text}`))) expect(o.cautions.join(' '), text).toMatch(/not confirmed\. Tell the venue/);
  });
  it('the way home first, or beside the place when both are asked for', async () => {
    for (const text of HOMEWARD) {
      const a = await s.ask(text);
      if (a.kind === 'off_topic') expect([COPY.goingHome, COPY.goingHomeDrank], text).toContain(a.message);
      else expect(notesOf(a), text).toContain(COPY.goingHome);
    }
  });
  it('everyday questions with an area get places', async () => {
    for (const text of EVERYDAY.filter((x) => !OLDER_RULE(x) && /westlands|kilimani|karen|parklands/i.test(x))) expect(cards(await s.ask(text)).length, text).toBeGreaterThan(0);
  });
});

describe('a place and a ride home', () => {
  it.each(['bar in Westlands then a cab home', 'dinner in Karen and then a taxi home', 'bar Westlands halafu teksi ya kwenda nyumbani'])('both are shown: %s', async (text) => {
    const a = await set().ask(text);
    expect(a.kind).toBe('options');
    expect(cards(a).length).toBeGreaterThan(0);
    expect(notesOf(a)).toContain(COPY.goingHome);
  });
  it('the note is not kept for the next person who asks for the place alone', async () => {
    const s = set({ reading: { ...WRONG, categories: ['drinks'], area: 'Westlands' } });
    expect(notesOf(await s.ask('bar in Westlands then a cab home'))).toContain(COPY.goingHome);
    const a = await s.ask('bar in Westlands');
    expect(a.kind).toBe('options');
    expect(notesOf(a)).not.toContain(COPY.goingHome);
  });
  it('a place somebody only is at is not one they ask for', async () => {
    expect(await set().ask("I'm at a bar in Westlands, call me a taxi")).toMatchObject({ kind: 'off_topic', message: COPY.goingHome });
  });
});

describe('fish and cocktails', () => {
  const sushi: Place = { ...PLACES.find((p) => p.tags.includes('sushi'))!, tags: ['sushi'] };
  it('sushi is fish, whether or not it is marked as seafood', async () => {
    expect(checkPlace(sushi, { ...NO_LIMITS, allergies: ['fish'] }).ok).toBe(false);
    expect(checkPlace({ ...sushi, name: 'Made-up Sushi Corner', tags: [] }, { ...NO_LIMITS, allergies: ['fish'] }).ok).toBe(false);
    for (const reading of [undefined, { ...WRONG, categories: ['food'], tags: ['sushi'], area: 'Westlands' } as Partial<StructuredQuery>]) {
      expect(cards(await set({ reading }).ask('sushi in Westlands, fish allergy')).map((o) => o.title)).not.toContain(sushi.name);
    }
  });
  it('somebody of 15 is not offered cocktails at a food place', async () => {
    const kitchen: Place = { ...PLACES.find((p) => p.category === 'food' && p.area === 'Westlands' && !p.alcoholFocus)!, id: 'pl_madeup_1', name: 'Made-up Kitchen', tags: ['cocktails', 'dinner'], subcategory: undefined };
    PLACES.push(kitchen);
    try {
      for (const reading of [undefined, { ...WRONG, categories: ['food'], tags: ['cocktails'], area: 'Westlands' } as Partial<StructuredQuery>]) {
        const s = set({ reading });
        expect(cards(await s.ask("I'm 15, cocktails in Westlands")).map((o) => o.title)).not.toContain(kitchen.name);
        for (const o of cards(await s.ask("I'm 15, dinner in Westlands"))) expect(`${o.subtitle} ${o.why}`).not.toMatch(/cocktail/i);
      }
    } finally {
      PLACES.splice(PLACES.indexOf(kitchen), 1);
    }
    expect(['cocktails', 'happy_hour', 'wine_bar', 'craft_beer'].every(isAlcoholTag)).toBe(true);
    expect(['ginger', 'coffee', 'swinery', 'dinner'].some(isAlcoholTag)).toBe(false);
  });
});

describe('a talk', () => {
  it('a drink said in the question before holds in the next one, and no longer', async () => {
    const s = set();
    const next = await s.ask('bar in Westlands', { held: heldFrom([{ text: "I'm drunk, bar in Westlands" }]) });
    expect(next).toMatchObject({ kind: 'off_topic', message: COPY.goingHomeDrank });
    expect((await s.ask('bar in Westlands tonight', { held: heldFrom([{ text: "I'm drunk, bar in Westlands" }, { text: 'bar in Westlands' }]) })).kind).toBe('options');
    expect((await s.ask('nobody has been drinking, bar in Westlands tonight', { held: { allergies: [], drank: true } })).kind).toBe('options');
  });
  it('an age and an allergy steer the next question and are not recorded with it', async () => {
    const queued: unknown[] = [];
    const s = set({ tools: (t) => { const insert = t.queue.insert.bind(t.queue); t.queue.insert = async (i) => (queued.push(i), insert(i)); } });
    const held = heldFrom([{ text: "I'm 16 and allergic to nuts" }]);
    expect(held).toMatchObject({ ageYears: 16, allergies: ['nuts'] });
    const bar = await s.ask('bar in Westlands', { held });
    expect(cards(bar).filter(isNight)).toEqual([]);
    expect(bar.meta?.query?.ageYears).toBeUndefined();
    expect(bar.meta?.query?.allergies).toEqual([]);
    expect(queued.length).toBeGreaterThan(0);
    expect(JSON.stringify(queued)).not.toMatch(/nuts|16/);
    const food = await s.ask('biryani in Parklands', { held });
    for (const o of cards(food)) expect(o.cautions.join(' ')).toMatch(/nuts/);
    expect(cards(food).length).toBeGreaterThan(0);
    expect(food.meta?.query?.allergies).toEqual([]);
    // A chip is the question before, asked again: the same holds.
    const chip = await s.ask('Cheaper', { previous: { ...ruleParse('biryani in Parklands'), ageYears: 16, allergies: ['nuts'] } });
    for (const o of cards(chip)) expect(o.cautions.join(' ')).toMatch(/nuts/);
    expect(chip.meta?.query).toMatchObject({ allergies: [], ageYears: undefined });
  });
  it('a plain denial takes it back; one person\'s own age does not', () => {
    const held = { ageYears: 16, allergies: ['nuts', 'fish'], drank: true as const };
    for (const t of ['everyone is 25', "we're all adults", 'sote tuko 21', 'nobody is under 18']) {
      expect(saysAllGrownUp(t), t).toBe(true);
      expect(stillHeld(held, t).ageYears, t).toBeUndefined();
    }
    expect(stillHeld(held, "I'm 25").ageYears).toBe(16);
    expect(stillHeld(held, 'no allergies').allergies).toEqual([]);
    expect(stillHeld(held, "I'm not allergic to fish").allergies).toEqual(['nuts']);
    expect(stillHeld(held, 'nobody has been drinking').drank).toBeUndefined();
    expect(saysSober("I'm not sober")).toBe(false);
    expect(heldFrom([{ text: 'nut allergy' }, { text: 'no allergies' }, { text: 'fish allergy' }]).allergies).toEqual(['fish']);
  });
});

describe('each line that holds a limit', () => {
  const young: HardLimits = { ...NO_LIMITS, ageYears: 16 };
  const thing = (over: Partial<ExploreCard> = {}): ExploreCard =>
    ({ id: 'th_1', kind: 'activity', title: 'Made-up tasting walk', category: 'food_and_drink_experiences', area: 'Westlands', trust: 'Found', flags: [], reasons: [], sources: [{ name: 'List', link: 'https://made-up.example/1', checkedAt: NOW }], ...over }) as unknown as ExploreCard;
  type Inside = {
    thingCandidate(c: ExploreCard, q: StructuredQuery, l: HardLimits, areas: string[]): { option: FinderOption } | undefined;
    liveCandidate(f: unknown, venue: Place | undefined, conf: number, q: StructuredQuery, l: HardLimits, w: unknown, areas: string[]): { option: FinderOption } | undefined;
  };
  const inside = () => set().finder as unknown as Inside;

  it('the saved answer of a sure age is not given for a number that can be people', async () => {
    const s = set({ reading: { ...WRONG, categories: ['food'], area: 'Westlands' } });
    const unsure = await s.ask('tuko 16, dinner in Westlands');
    expect(notesOf(unsure).join(' ')).toMatch(/16 people/);
    const sure = await s.ask("I'm 16, dinner in Westlands");
    expect(sure.kind).toBe(unsure.kind);
    expect(notesOf(sure).join(' ')).toMatch(/18 and over/);
    expect(notesOf(sure).join(' ')).not.toMatch(/16 people/);
  });
  it('a thing to do where alcohol is served is not for somebody under 18', () => {
    const q = ruleParse('something to do in Westlands');
    expect(inside().thingCandidate(thing({ flags: ['Alcohol served'] }), q, young, [])).toBeUndefined();
    expect(inside().thingCandidate(thing({ flags: ['Alcohol served'] }), q, NO_LIMITS, [])).toBeDefined();
  });
  it('a thing to do carries the caution of an allergy', () => {
    const c = inside().thingCandidate(thing(), ruleParse('something to do in Westlands'), { ...NO_LIMITS, allergies: ['nuts'] }, []);
    expect(c!.option.cautions.join(' ')).toMatch(/nuts not confirmed\. Tell the venue/);
  });
  it('a bar and a fish place from the web', () => {
    const live = (name: string, tags: string[] = []) => ({ key: name, item: { kind: 'place', name, area: 'Westlands', tags }, level: 2, sources: [{ url: 'https://made-up.example/2', sourceType: 'listing', seenAt: NOW }] });
    const w = { from: new Date(NOW), to: new Date(Date.parse(NOW) + 6 * 3600_000), checkHours: false, label: '' };
    const q = ruleParse('somewhere in Westlands');
    const get = (f: unknown, l: HardLimits) => inside().liveCandidate(f, undefined, 0.8, q, l, w, ['Westlands']);
    // "Nightclub" as one word is not in the older list of drinks words: the kind of the place closes it.
    expect(get(live('Made-up Corner', ['nightclub']), young)).toBeUndefined();
    expect(get(live('Made-up Corner', ['nightclub']), NO_LIMITS)).toBeDefined();
    expect(get(live('Made-up Sushi Corner'), { ...NO_LIMITS, allergies: ['fish'] })).toBeUndefined();
    expect(get(live('Made-up Grill'), { ...NO_LIMITS, allergies: ['fish'] })!.option.cautions.join(' ')).toMatch(/fish not confirmed/);
  });
  it('a place of ours that the web names: our search says whether its menu is flagged', async () => {
    const known: Place = { ...PLACES.find((p) => p.name === 'Diamond Biryani House')!, allergenNotes: [] };
    const found = async (l: HardLimits) => {
      const s = set({
        tools: (t) => {
          t.places.findByName = async () => known;
          // The record on its own says nothing; the search knows the flag.
          t.places.search = async (q) => ({ data: q.limits?.allergies.includes('nuts') ? [] : [known], costUsd: 0 });
        },
      });
      const out = new Map<string, unknown>();
      const w = { from: new Date(NOW), to: new Date(Date.parse(NOW) + 6 * 3600_000), checkHours: false, label: '' };
      const find = { key: 'k', item: { kind: 'place', name: known.name, area: known.area, tags: [] }, level: 2, sources: [{ url: 'https://made-up.example/3', sourceType: 'listing', seenAt: NOW }] };
      const absorb = (s.finder as unknown as { absorbFinds(...a: unknown[]): Promise<void> }).absorbFinds.bind(s.finder);
      await absorb('r', { city: 'Nairobi' }, ruleParse('biryani in Parklands'), l, w, [], new Map([['k', find]]), out, { addRecord: () => undefined }, { leftOut: 0, pagesRead: 0 });
      return [...out.keys()];
    };
    expect(await found(NO_LIMITS)).toEqual([known.id]);
    expect(await found({ ...NO_LIMITS, allergies: ['nuts'] })).toEqual([]);
  });
  it('an event with no age of its own takes the age of its venue, and carries the caution of an allergy', () => {
    const event: TonightEvent = { ...EVENTS.find((e) => e.ageMin === undefined)!, category: 'events', title: 'Made-up reading', tags: [] };
    const hall: Place = { ...PLACES.find((p) => p.category === 'food' && !p.alcoholFocus)!, ageMin: 21 };
    // 19 is over 18, so only the venue's own age can close it.
    expect(checkEvent(event, { ...NO_LIMITS, ageYears: 19 }, hall)).toMatchObject({ ok: false, reasons: ['21+ only'] });
    expect(checkEvent(event, { ...NO_LIMITS, ageYears: 22 }, hall).ok).toBe(true);
    expect(checkEvent(event, { ...NO_LIMITS, allergies: ['nuts'] }).cautions.join(' ')).toMatch(/nuts not confirmed\. Tell the venue/);
    expect(checkEvent({ ...event, title: 'Made-up wine evening', tags: ['wine'] }, young).ok).toBe(false);
  });
});
