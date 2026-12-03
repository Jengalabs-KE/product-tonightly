import { classifyText } from '../flows/scope-guard.js';
import { parseVenueReply } from '../flows/venue-reply.js';
import type { InboundContent } from '../webhook/parse.js';
import { redact } from '../privacy/redact.js';
import { DEFAULT_TIME_ZONE } from '../util/clock.js';
import { decodeVenueTap, type ReplyContext } from './payload.js';

/**
 * The reply reader: what a venue's reply means (plan 03, 8.5). Buttons first; typed replies by
 * rules, in English and Swahili. No model, nothing sent, nothing stored.
 *
 * It only reads. What happens to the booking is decided in `apply.ts`. Rules that hold here:
 *  - A tap is exact. A typed reply is never read as a clear yes when it adds a condition, a
 *    question, a money ask, another time, day or head count.
 *  - Anything that cannot be read with confidence is `unclear`, and `unclear` goes to the desk.
 */
export type VenueAnswer =
  | 'yes' // a clear yes (typed: confidence 0.9 or more, nothing in it changes the booking)
  | 'yes_unsure' // "ok", a thumbs up: might only mean "seen"
  | 'no'
  | 'other_time' // names a different time the same day
  | 'question'
  | 'deposit' // asks for money, a pre-order, a card or a payment link
  | 'stop'
  | 'wait' // "let me check"
  | 'ack' // "thanks", "got it"
  | 'unclear';

export type UnclearReason = 'no_signal' | 'mixed' | 'other_day' | 'condition' | 'not_text' | 'bad_button';

export interface VenueReading {
  source: 'button' | 'text' | 'other';
  context: ReplyContext;
  answer: VenueAnswer;
  /** 1 for a tap; the rules' confidence for typed text. */
  confidence: number;
  /** For `other_time`: the time the venue offered, on the booked day. */
  time?: Date;
  /** For `question`: what is being asked about. */
  topic?: 'party_size' | 'time' | 'name' | 'other';
  reason?: UnclearReason;
  /** For a tap: the booking the button belongs to. */
  bookingId?: string;
  /** For a tap on "Another time": there is no time yet, ask for one. */
  needsTime?: boolean;
  /** The venue's words for the desk and the organiser: phone numbers removed, shortened. */
  quote: string;
}

export interface ReadInput {
  content: InboundContent;
  /** What the typed reply is about when there is no button to say. */
  context: ReplyContext;
  /** The booked time: typed times are read against it ("9" means 9pm for an 8pm table). */
  slot: Date;
  partySize?: number;
  timeZone?: string;
}

const QUOTE_MAX = 200;

export function quoteOf(text: string): string {
  const flat = redact(text).replace(/\s+/g, ' ').trim();
  return [...flat].length > QUOTE_MAX ? `${[...flat].slice(0, QUOTE_MAX - 1).join('')}…` : flat;
}

export function readVenueReply(input: ReadInput): VenueReading {
  const { content } = input;
  if (content.type === 'button' || content.type === 'list') {
    const tap = decodeVenueTap(content.id);
    // A tap we cannot decode (an old id, a forged one) is never a yes.
    if (!tap) return { source: 'button', context: input.context, answer: 'unclear', confidence: 0, reason: 'bad_button', quote: quoteOf(content.title) };
    const answer: VenueAnswer = tap.answer === 'yes' ? 'yes' : tap.answer === 'no' ? 'no' : tap.answer === 'ack' ? 'ack' : 'other_time';
    return {
      source: 'button',
      context: tap.context,
      answer,
      confidence: 1,
      bookingId: tap.bookingId,
      ...(tap.answer === 'alt' ? { needsTime: true } : {}),
      quote: quoteOf(content.title),
    };
  }
  if (content.type !== 'text') {
    // A photo, a voice note, a sticker, a document: nothing to read, a person looks.
    return { source: 'other', context: input.context, answer: 'unclear', confidence: 0, reason: 'not_text', quote: '' };
  }
  return readText(content.text, input);
}

// ---------------------------------------------------------------------------------------------
// Typed replies

/** Swahili clock time: "saa tatu" is 9 o'clock (the count starts at 6 in the morning). */
const SW_NUM: Record<string, number> = { moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, saba: 7, nane: 8, tisa: 9, kumi: 10, 'kumi na moja': 11, 'kumi na mbili': 12 };
const SW_TIME = /\bsaa\s+(kumi na moja|kumi na mbili|kumi|moja|mbili|tatu|nne|tano|sita|saba|nane|tisa)(?:\s+(na nusu|na robo|kasoro robo))?(?:\s+(asubuhi|mchana|jioni|usiku))?\b/g;

function swahiliTimes(t: string): string {
  return t.replace(SW_TIME, (_m, num: string, part: string | undefined, when: string | undefined) => {
    let h = (SW_NUM[num]! + 6) % 12 || 12; // 1..12 on the clock face
    let minutes = part === 'na nusu' ? 30 : part === 'na robo' ? 15 : 0;
    if (part === 'kasoro robo') {
      h = h === 1 ? 12 : h - 1;
      minutes = 45;
    }
    const mm = minutes ? `:${String(minutes).padStart(2, '0')}` : '';
    if (!when) return minutes ? `${h}${mm}` : `at ${h}`;
    if (when === 'asubuhi') return `${h}${mm}am`;
    if (when === 'usiku' && h === 12) return `12${mm}am`; // midnight
    return `${h}${mm}pm`;
  });
}

/** Swahili words the English rules in flows/venue-reply.ts do not know, turned into words they do. */
const SW_WORDS: Array<[RegExp, string]> = [
  [/\b(hakuna|hamna|hapana|no) (shida|tatizo|wasiwasi|issues?|problems?|worries)\b/g, 'no problem'],
  // "no change" is friendly only as the whole reply or before a positive word; "no changes possible" is not.
  [/^(hakuna|no) changes?[.!\s]*$|\b(hakuna|no) changes?(?=,? (needed|required|necessary|from us|on our side|at all|all good|see you|it'?s fine|fine|ok|okay|good)\b)/g, 'no problem'],
  // "No, it's fine" / "no it is ok" is a friendly yes, not a refusal. Only when it ends the reply (or is followed
  // by thanks), so "no, it's ok we will close early" still goes to a person.
  [/\bno,? (it'?s|its|it is|that'?s|thats|that is|all|everything'?s|everything is) (fine|ok|okay|good|all good|alright|all right)(?=[\s.!,]*(?:$|thanks|thank you|asante|see you))/g, 'no problem'],
  [/\b(hatuna|hakuna|hamna) (nafasi|meza)\b/g, 'no space'],
  [/\b(tuna|tunayo|zipo|ipo) (nafasi|meza)\b|\b(nafasi|meza) (ipo|zipo)\b|\b(tuko|tupo) tayari\b/g, 'we have a table'],
  [/\b(do not|don't|dont|didn't|cannot|can't|cant) have (any |a |enough )?(space|table|tables|room|seats?|availability)\b|\bnot enough (space|room|seats?)\b|\bno (room|availability)\b/g, 'no space'],
  [/\b(hatuwezi|haiwezekani|hatupokei)\b/g, 'we cannot'],
  [/\b(tumefunga|tumefungwa)\b/g, 'we are closed'],
  [/\btunaweza\b/g, 'we can do'],
];

/** Plainly positive replies that would otherwise read as "wait" or unclear. See friendlyPhrases(). */
const FRIENDLY = /\b(can'?t wait to (host|see|have) (you|them)|all good|still on|we'?re good|we are good)\b/g;
/** A negation word anywhere in a reply (English and Swahili: si, sio, siyo, hatu-, hamu-, hapana). */
const NEGATION = /\b(not|never|no|nothing|nobody|none|nope|nor|cannot|without|unable|aint|nt|si|sio|siyo|hapana|hatu\w*|hamu\w*|haiko|haitakuwa|haitawezekana|haiwezi|haiwezekani|hakuna)\b|n'?t\b|\bno longer\b/;

/**
 * "all good" and "still on" read as a yes, but only when nothing else in the reply is negative. One negation word
 * anywhere ("not quite all good", "it's not really all good", "doesn't look all good", "hatuko still on",
 * "not, all good") leaves the phrase alone, so the reply stays unclear and a person reads it.
 */
function friendlyPhrases(t: string): string {
  if (!FRIENDLY.test(t)) return t;
  FRIENDLY.lastIndex = 0;
  const rest = t.replace(FRIENDLY, ' ').replace(/\bno problem\b/g, ' ');
  return NEGATION.test(rest) ? t : t.replace(FRIENDLY, 'no problem');
}

const QUESTION = /\?|^(what|how|which|when|where|who|why|do you|can you|could you|will you|would you|is it|are you|is there|are there|does|did|kuna|je|vipi|nini|gani|lini|wapi|nani|ngapi|wangapi)\b/;
const DEPOSIT =
  /\b(deposit|prepay|pre pay|advance payment|pay (upfront|first|in advance|before|a)|payment|mpesa|m pesa|paybill|pay bill|till (number|no)|card|minimum spend|min spend|pre order|preorder|amana|malipo|lipa kwanza|tuma pesa|tuma mpesa)\b/;
/** A time that is a limit or opening hours ("until 10", "we close at 11"), not a table time on offer. */
const LIMIT_OR_HOURS = /\b(until|till|by|before|close|closes|closing|closed at|kitchen|last orders?|open|opens|opening|tunafunga|funga)\b/;
const POSITIVE_SHORT = /\b(works|work|is fine|is good|is ok|is okay|will do)\b/;
const NEGATIVE = /\b(not|no|never|unable|aint|nt|cannot)\b|n'?t\b/;
/** A cancel word next to a yes ("yes please cancel") means the reply is about something else: a person reads it. */
const CANCEL = /\b(cancel|cancelled|canceled|cancelling|ghairi|futa)\b/;
const THANKS = /^(thanks|thank you|thankyou|thx|asante( sana)?|shukrani|got it)[\s.!]*$/;
const OK_WORDS = /^(ok|okay|k|alright|fine|good|sure|noted|done|booked|confirm|confirmed|ndio|sawa|poa|welcome|karibu( sana)?|[\u{1F44D}\u{1F44C}\u{2705}\u{1F64F}\s]+)[\s.!]*$/u;

/** "ok 8pm" is an "ok" that names a time: the time was checked by the parser, so only the "ok" is left to judge. */
function withoutTimes(bare: string): string {
  return bare.replace(/\b\d{1,2}([:.h]\d{2})?\s*(am|pm)?\b/g, '').replace(/\s+/g, ' ').trim();
}

function topicOf(t: string): NonNullable<VenueReading['topic']> {
  if (/\b(how many|party size|number of (people|guests)|how big|ngapi watu|watu wangapi|wangapi)\b/.test(t)) return 'party_size';
  if (/\b(what time|which time|when|saa ngapi|lini)\b/.test(t)) return 'time';
  if (/\b(name|jina|under whose|who is (it|the booking|this for))\b/.test(t)) return 'name';
  return 'other';
}

function readText(raw: string, input: ReadInput): VenueReading {
  const tz = input.timeZone ?? DEFAULT_TIME_ZONE;
  const quote = quoteOf(raw);
  const base = { source: 'text' as const, context: input.context, quote };
  const unclear = (reason: UnclearReason): VenueReading => ({ ...base, answer: 'unclear', confidence: 0, reason });
  const t0 = raw.toLowerCase().replace(/[\u2018\u2019\u02BC\u00B4\u2032\u0060]/g, "'").replace(/\s+/g, ' ').trim();
  if (!t0) return unclear('no_signal');

  // STOP in booking talk: only a clear STOP word or opt-out phrase (see scope-guard).
  if (classifyText(raw, { venue: true }).kind === 'stop') return { ...base, answer: 'stop', confidence: 1 };

  let t = swahiliTimes(t0);
  for (const [re, to] of SW_WORDS) t = t.replace(re, to);
  t = friendlyPhrases(t);

  // Money first: the agent never agrees to a deposit, whatever else the reply says.
  if (DEPOSIT.test(t.replace(/-/g, ' '))) return { ...base, answer: 'deposit', confidence: 0.95 };

  const bare = t.replace(/[.!]+$/, '').trim();
  if (THANKS.test(bare)) return { ...base, answer: 'ack', confidence: 0.9 };
  if (CANCEL.test(t)) return unclear('mixed');

  const parsed = parseVenueReply(t, input.slot, tz, input.partySize);
  const asks = QUESTION.test(t);
  switch (parsed.kind) {
    case 'counter':
      // "yes but only until 10" and "we close at 11" are limits, not another table time: a person reads them.
      if (LIMIT_OR_HOURS.test(t)) return unclear('condition');
      return { ...base, answer: 'other_time', confidence: parsed.confidence, time: parsed.time };
    case 'wait':
      return { ...base, answer: 'wait', confidence: 0.9 };
    case 'no':
      return asks ? { ...base, answer: 'question', confidence: 0.7, topic: topicOf(t) } : { ...base, answer: 'no', confidence: parsed.confidence };
    case 'yes':
      if (asks) return { ...base, answer: 'question', confidence: 0.7, topic: topicOf(t) };
      if (parsed.confidence >= 0.9) return { ...base, answer: 'yes', confidence: parsed.confidence };
      // 0.8 is either a bare "ok" (might only mean "seen") or a yes with a condition attached.
      return OK_WORDS.test(withoutTimes(bare)) ? { ...base, answer: 'yes_unsure', confidence: parsed.confidence } : unclear('condition');
    case 'unclear':
      if (parsed.reason === 'no_signal') {
        // "8pm works": a short, positive reply that names our own time is a yes (the time check is the parser's).
        if (bare.split(' ').length <= 6 && POSITIVE_SHORT.test(bare) && !NEGATIVE.test(bare) && !asks) {
          const again = parseVenueReply(bare.replace(POSITIVE_SHORT, 'yes'), input.slot, tz, input.partySize);
          if (again.kind === 'yes' && again.confidence >= 0.9) return { ...base, answer: 'yes', confidence: 0.9 };
          if (again.kind === 'counter') return { ...base, answer: 'other_time', confidence: again.confidence, time: again.time };
        }
        if (OK_WORDS.test(withoutTimes(bare))) return { ...base, answer: 'yes_unsure', confidence: 0.8 };
        if (asks) return { ...base, answer: 'question', confidence: 0.7, topic: topicOf(t) };
      }
      return unclear(parsed.reason);
  }
}
