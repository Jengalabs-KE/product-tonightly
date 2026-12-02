import { normalise, readWhen, type WhenReading } from './time.js';

/**
 * Reads what people type in the 1:1 chat, by fixed rules, in English, Swahili and Sheng. No model
 * (plan 03 section 5: the number is a narrow business service). The text is read once and never
 * stored or logged. Taps are the normal path; typed words are the fallback, and when a rule is not sure
 * the answer is "other", which does nothing.
 */

// ---- Starting a plan ---------------------------------------------------------------------------------

const OCCASIONS: Array<[RegExp, string]> = [
  [/\b(nyama choma|choma|kuchoma|kuchoma nyama|nyamachoma)\b/, 'nyama choma'],
  [/\b(brunch)\b/, 'brunch'],
  [/\b(breakfast|kiamsha kinywa|kifungua kinywa|breaky)\b/, 'breakfast'],
  [/\b(lunch|chakula cha mchana|lanchi|lunchi|mchana)\b/, 'lunch'],
  [/\b(dinner|supper|chakula cha jioni|chakula cha usiku|dina|dinna|dinneri|chakula)\b/, 'dinner'],
  [/\b(drinks?|vinywaji|kunywa|kupiga drinks?|pombe|mapombe|kuna pombe|piga drinks?|happy hour|bar)\b/, 'drinks'],
  [/\b(party|sherehe|bash|gig|birthday|bday|besdei)\b/, 'party'],
  [/\b(coffee|kahawa|chai|tea)\b/, 'coffee'],
  [/\b(night out|nightout|usiku nje|kutoka usiku|kutoka|clubbing|club|tuchill usiku)\b/, 'night out'],
  [/\b(hangout|hang out|hang|outing|chill|kuchill|tuchill|kutembea|kutoka pamoja|catch ?up|link ?up|tushikane)\b/, 'hangout'],
];

const START_STRONG: RegExp[] = [
  // "start our planning session for dinner Friday at 8", "start a plan", "begin planning"
  /\b(start|begin|open|create|set up|setup|kick ?off|launch|run)\b.{0,30}\b(plan|plans|planning|session|outing|night)\b/,
  // "let's plan dinner", "can we plan", "help me organise", "we want to plan"
  /\b(let'?s|lets|let us|can we|could we|help me|help us|we want to|i want to|i'?d like to|we need to|i need to|we'?re|were|i'?m|im)\b.{0,20}\b(plan|planning|organi[sz]e|organi[sz]ing|sort out|arrange)\b/,
  /\b(plan|organi[sz]e|arrange|sort out)\b.{0,12}\b(a |an |our |the |my |some |us )?(dinner|lunch|brunch|breakfast|drinks?|night out|party|outing|hangout|evening|coffee|nyama choma|birthday)\b/,
  // Swahili: "tupange", "tunataka kupanga", "nisaidie kupanga", "anzisha mpango"
  /\b(tupange|tuweke mpango|tunapanga|tunataka kupanga|nataka kupanga|nisaidie kupanga|tusaidie kupanga|tuanze kupanga|anzisha mpango|anzisha plan|tuanzishe|tuanze mpango|tupange pamoja|panga|kupanga)\b/,
  // Sheng: "tuplan", "tuseti", "tuweke plan", "tuset"
  /\b(tuplan|tuplani|tuseti|tuset|tuweke plan|tuwekee plan|weka plan|tuanze plan|plan ya|tushikane|tuset up|tuseti)\b/,
];

const TAKE_SUGGESTIONS =
  /\b(take|collect|gather|get|ask for|open to|want|welcome)\b.{0,20}\b(suggestions?|ideas?|input|picks?|options)\b|\b(everyone'?s|everybody'?s|all)\b.{0,12}\b(suggestions?|ideas?|input)\b|\b(suggestions?|ideas?) from (everyone|everybody|all|the crew|the group|friends)\b|\b(mapendekezo|maoni|mawazo|pendekezo)\b|\b(kila mtu|wote|marafiki)\b.{0,20}\b(apendekeze|wapendekeze|pendekeze|waulize|toa mawazo)\b|\b(waambie|waulize|wacha)\b.{0,15}\b(wapendekeze|wapendekezee|wachague|waongeze)\b|\bchukua (mapendekezo|mawazo)\b/;

const TILLY_PICK =
  /\b(let tilly (pick|choose|decide)|tilly (pick|choose|decide)s?|you (pick|choose|decide)|pick (for|one for) (us|me)|choose for (us|me)|surprise (us|me))\b|\b(chagua wewe|wewe chagua|tilly achague|achague tilly|tilly aamue|chagulia (sisi|mimi)|tuchagulie|tuchagulie wewe)\b/;

export interface StartReading {
  kind: 'start';
  occasion: string;
  /** The message named an occasion (dinner, drinks...) and not just "plan". */
  occasionNamed: boolean;
  when: WhenReading;
  takeSuggestions: boolean;
  letTillyPick: boolean;
}

export function detectOccasion(t: string): string | undefined {
  for (const [re, name] of OCCASIONS) if (re.test(t)) return name;
  return undefined;
}

/** A message that starts a plan: a plan word with a verb, or an occasion with a day or time. Not a question about Plansy and not a place. */
export function readStart(text: string, now: Date, tz: string): StartReading | { kind: 'none' } {
  const t = normalise(text);
  if (t.length < 6 || t.length > 400) return { kind: 'none' };
  const strong = START_STRONG.some((re) => re.test(t));
  if (!strong) return { kind: 'none' };
  const named = detectOccasion(t);
  const occasion = named ?? 'night out';
  return {
    kind: 'start',
    occasion,
    occasionNamed: named !== undefined,
    when: readWhen(text, now, tz, occasion),
    takeSuggestions: TAKE_SUGGESTIONS.test(t),
    letTillyPick: TILLY_PICK.test(t),
  };
}

// ---- Typed answers inside a plan ---------------------------------------------------------------------

const YES = /^(yes|yeah|yep|yup|ya|yea|ok|okay|sure|go ahead|yes please|yes let'?s plan|yes lets plan|let'?s plan|lets plan|ndio|ndiyo|sawa|poa|fiti|safi|twende|nimekubali|nakubali|nimeelewa na nakubali|kubali|sawa sawa|iko poa|bomba)[.! ]*$/;
const NO = /^(no|nope|nah|no thanks|no thank you|not now|hapana|la|siwezi|sitaki|hapana asante|sitaki asante|aki hapana|nay)[.! ]*$/;

/** A typed yes or no to the consent question: the whole message must be a clear yes or no. */
export function readConsentAnswer(text: string): 'yes' | 'no' | undefined {
  const t = normalise(text).replace(/[.!,]+$/, '');
  if (YES.test(t)) return 'yes';
  if (NO.test(t)) return 'no';
  return undefined;
}

const OUT =
  /\b(can'?t make it|cant make it|cannot make it|can'?t come|cant come|cannot come|can'?t do it|won'?t make it|wont make it|not coming|i'?m out|im out|am out|count me out|i'?ll pass|ill pass|not able to come|unable to come|have to skip)\b|\b(sitaweza|siwezi (kuja|kufika|kuwa|kwenda|make it)|sitakuja|sitafika|siji|sikuji|sitaji|sitoweza|nimeshindwa( kuja)?|nitashindwa|hatuwezi|hatutaweza|siko ndani|niko out|nipo out|nimedrop|nimejitoa|nimeacha|jitoa|niondoe kwa plan|niondoe kwa mpango)\b|^(out|pass)[.! ]*$/;

const IN =
  /\b(i'?m in|im in|i am in|am in|count me in|i'?ll come|ill come|i will come|i'?m coming|im coming|i can come|i can make it|i'?ll be there|ill be there|i'?m back in|im back in|back in|put me down)\b|\b(niko ndani|nipo ndani|niko|nipo|nimo|nimo ndani|nitakuja|nitafika|nakuja|nitakuwepo|tuko|tupo|tutakuja|niko kwa hio|niko kwa hii|niko sawa|niko fiti|niko poa|niko kwa plan|niingize|niweke|nihesabu|niko tayari|tuko ndani)\b|^(in|count me in|yes|yeah|ndio|ndiyo|sawa|poa|fiti)[.! ]*$/;

const LATE = /\b(running late|i'?m late|im late|will be late|be late|a bit late|little late|late by|nitachelewa|nimechelewa|nachelewa|nitafika baadaye|nimekwama|tumechelewa|tutachelewa)\b/;

const STATUS_Q =
  /\b(who'?s (coming|in|going)|who is (coming|in|going)|whos (in|coming)|who all|how many( are| of us| in| coming)?|status|any updates?|nani (wanakuja|yuko|wako|ndani|amekubali)|wangapi|tuko wangapi|ni wangapi|nani anakuja|nani wameconfirm|nani wamesema)\b/;

const CHITCHAT = /^(ok(ay)?|thanks?|thank you|thx|asante( sana)?|cool|nice|great|awesome|lol|haha+|hello|hi|hey|habari|mambo|niaje|sasa|vipi|bye|sawa|poa|fiti|safi|noted|good|fine|alright|ndio|yes|yeah|no|👍|🙏|😂|🔥|\W+)[.! ]*$/;

export type FriendReading =
  | { kind: 'in' }
  | { kind: 'out' }
  | { kind: 'late' }
  | { kind: 'status' }
  | { kind: 'number'; n: number }
  | { kind: 'idea'; name: string }
  | { kind: 'other' };

const AREAS = ['westlands', 'kilimani', 'kileleshwa', 'lavington', 'karen', 'parklands', 'cbd', 'town', 'ngong rd', 'ngong road', 'gigiri', 'runda', 'kiambu rd', 'kiambu road', 'thika rd', 'thika road', 'langata', "lang'ata", 'south b', 'south c', 'eastlands', 'roysambu', 'ruaka', 'muthaiga', 'upper hill', 'hurlingham', 'riverside', 'rongai', 'syokimau', 'kasarani', 'donholm', 'buruburu', 'umoja', 'githurai', 'ngara', 'westy', 'kilimani', 'kile', 'lavi'];

const IDEA_PREFIX = /^(add|ongeza|weka|suggest|suggestion|idea|try|what about|how about|vipi kuhusu|nini kuhusu|je|twende|tuende|tuanze|let'?s (go|try|do|head)|lets (go|try|do|head)|i suggest|my idea|pendekeza|napendekeza|nipendekezo|mimi napendekeza|naomba|nataka)\b[:,.\s-]*/;
const IDEA_CUE = /\b(at|in|kwa|pale|huko|hapo|ile|that|the)\s+(?=[A-Z])/;

/** A place name cleaned for the list: no links, phone numbers or email, plain text, 50 letters at most. */
export function cleanPlaceName(raw: string): string | undefined {
  let s = raw
    .replace(/https?:\/\/\S+|www\.\S+/gi, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, ' ')
    .replace(/[\p{C}‎‏]/gu, ' ')
    .replace(/[^\p{L}\p{N} '&.,()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,;:]+$/g, '')
    .trim();
  if (s.length > 50) s = s.slice(0, 50).replace(/\s+\S*$/, '').trim();
  if ((s.match(/\p{L}/gu) ?? []).length < 2) return undefined;
  return s
    .split(' ')
    .map((w) => (w === w.toLowerCase() && w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** What a friend who is in a plan typed. */
export function readFriendText(text: string): FriendReading {
  const raw = text.trim();
  const t = normalise(raw);
  if (!t) return { kind: 'other' };
  const num = /^(\d{1,2})[.)!]?$/.exec(t);
  if (num) return { kind: 'number', n: Number(num[1]) };
  if (OUT.test(t)) return { kind: 'out' };
  if (LATE.test(t)) return { kind: 'late' };
  if (STATUS_Q.test(t)) return { kind: 'status' };
  const prefixed = IDEA_PREFIX.exec(t);
  if (prefixed) {
    // Keep the original letters (names are case sensitive for the eye): cut the same number of characters.
    const rest = raw.slice(raw.length - (t.length - prefixed[0].length)).trim();
    const name = cleanPlaceName(rest);
    if (name && !CHITCHAT.test(normalise(name))) return { kind: 'idea', name };
  }
  if (IN.test(t)) return { kind: 'in' };
  if (CHITCHAT.test(t)) return { kind: 'other' };
  // A place named with a cue: "that rooftop on Ngong Rd", "kwa Mama Rocks", "at Cultiva".
  const words = t.split(' ').length;
  if (words <= 8 && (IDEA_CUE.test(raw) || AREAS.some((a) => new RegExp(`\\b${a}\\b`).test(t)))) {
    const name = cleanPlaceName(raw.replace(/^(that|the|ile|hiyo|pale|huko|hapo)\s+/i, '').replace(/^(at|in|kwa)\s+/i, ''));
    if (name) return { kind: 'idea', name };
  }
  return { kind: 'other' };
}

// ---- The organiser's typed commands ---------------------------------------------------------------------

export type OrganiserReading =
  | { kind: 'cancel' }
  | { kind: 'lock_now' }
  | { kind: 'book' }
  | { kind: 'walk_in' }
  | { kind: 'pick_another' }
  | { kind: 'tilly_pick' }
  | { kind: 'change_time'; when: WhenReading }
  | FriendReading;

const CANCEL = /\b(cancel( it| the plan| this| everything)?|call it off|call off|scrap (it|this|the plan)|forget (it|the plan)|abort)\b|\b(ghairi|futa( mpango| plan| hii)?|tuachane na|hakuna tena|tusahau|tuache)\b|^no plan$/;
const LOCK = /\b(lock( it)?( in| now)?|close( the)? (vote|voting|it|ideas)|count( the)? votes|pick now|decide now|finali[sz]e|that'?s enough|enough ideas)\b|\b(funga( kura| sasa| hii)?|hesabu kura|maliza|amua sasa)\b/;
const BOOK = /^(yes[, ]*)?(please )?(book|book it|book now|book a table|book table|reserve|reserve a table|go ahead and book|go ahead book|yes book)( please| tafadhali| now)?[.! ]*$|\b(weka booking|weka meza|hifadhi meza|book meza|book tafadhali|tafadhali book|booking tafadhali|reserve tafadhali)\b/;
const WALK = /\bwalk[- ]?in\b|\bwe'?ll walk\b|\bno (need for )?(booking|reservation)\b|\b(tutaenda tu|tutaingia tu|tutapitia tu|hatuhitaji booking|hakuna booking|bila booking|tutaenda bila)\b/;
const OTHER_PLACE = /\b(pick another|pick a different|another (one|place|spot)|different (one|place|spot)|something else|next one|choose another|not that one|other options?)\b|\b(chagua nyingine|nyingine|ingine|badilisha (mahali|place)|mahali pengine|sio hiyo|si hiyo|tuangalie nyingine)\b/;
const CHANGE_TIME = /\b(change|move|shift|make it|push|reschedule|bring forward|badilisha|sogeza|ahirisha|hamisha)\b.{0,25}\b(time|to|at|saa|siku|day|for)\b|\b(change|move|shift|reschedule|badilisha|sogeza)\b.{0,8}\b(time|saa|wakati)\b|\b(make it|push it|move it)\b/;

export function readOrganiserText(text: string, now: Date, tz: string, occasion: string): OrganiserReading {
  const t = normalise(text);
  if (!t) return { kind: 'other' };
  if (CANCEL.test(t)) return { kind: 'cancel' };
  if (BOOK.test(t)) return { kind: 'book' };
  if (WALK.test(t)) return { kind: 'walk_in' };
  if (CHANGE_TIME.test(t)) return { kind: 'change_time', when: readWhen(text, now, tz, occasion) };
  if (TILLY_PICK.test(t)) return { kind: 'tilly_pick' };
  if (OTHER_PLACE.test(t)) return { kind: 'pick_another' };
  if (LOCK.test(t)) return { kind: 'lock_now' };
  return readFriendText(text);
}
