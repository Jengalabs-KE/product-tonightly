import type { InboundContent } from '../webhook/parse.js';
import { decodePayload, type Payload } from './payloads.js';

/**
 * Keeps the number a narrow business service (Meta WhatsApp Business Solution Terms, in force
 * since 15 Jan 2026, bar general-purpose AI assistants). Every inbound message is sorted into
 * one of a few known intents by fixed rules; nothing here calls a language model, and nothing
 * outside plans, votes, bookings and posters gets an answer beyond a pointer to the app.
 */
export type Intent =
  | { kind: 'stop' }
  | { kind: 'start' }
  | { kind: 'help' }
  | { kind: 'join'; code: string }
  /** "CLAIM ABC123" from a venue's own WhatsApp: proves the claimant controls the listed number. */
  | { kind: 'claim'; code: string }
  | { kind: 'tap'; payload: Payload }
  | { kind: 'vote_word' }
  | { kind: 'cant_make_it' }
  | { kind: 'running_late' }
  | { kind: 'poster'; mediaId: string; mimeType: string; sha256?: string; caption?: string }
  | { kind: 'not_a_photo' }
  | { kind: 'find' }
  | { kind: 'off_topic' }
  | { kind: 'unsupported' }
  | { kind: 'stale_tap' };

const STOP = new Set(['stop', 'stopp', 'stp', 'unsubscribe', 'opt out', 'optout', 'opt me out', 'stop all', 'acha', 'quit', 'end', 'not interested', 'leave me alone', 'block me', 'sitaki tena', 'hatutaki tena']);
/**
 * Longer ways of saying stop, in English, Swahili and Sheng (plan 03, 8.5: "Stop", "don't
 * message", "remove us"). Each needs a stop word next to a messaging word, so "the bus stop" or
 * "can't stop dancing" are not opt-outs.
 */
const STOP_PHRASE = new RegExp(
  [
    "^(please |pls |kindly )?(stop|unsubscribe)( me| us)?( please| now| pls)?$",
    "\\b(stop|quit|cease) (messaging|texting|sending|contacting|writing to|spamming|receiving)\\b",
    "\\b(don'?t|do not|dont|never) (message|text|contact|write to|whatsapp|send messages to)( (me|us|again|any ?more))?$",
    "\\b(don'?t|do not|dont|never) (message|text|contact|write to|whatsapp|send messages to) (me|us|again|any ?more)\\b",
    "\\b(don'?t|do not|dont) want (these|your|any|this|the) (messages|texts|whatsapps?|updates|spam)\\b",
    "\\b(no more) (messages|texts|whatsapps?)\\b",
    "\\bremove (me|us|my number|our number)\\b(?! from (the |this |that |our |my |tonight'?s )?(plan|booking|group|table|dinner|night|list|tonight))",
    "\\b(take|delete) (me|us|my number|our number) (off|from)\\b(?! (the |this |tonight'?s |our )?(plan|dinner|night|list|booking))",
    "\\b(unsubscribe|opt) (me|us)( out)?\\b",
    "\\bleave (me|us) alone\\b",
    "\\b(acha|wacha|ache) (kunitumia|kututumia|kutuma|kuniandikia|kutuandikia|messages|meseji|jumbe)\\b",
    "\\b(msinitumie|usinitumie|msitutumie|usitutumie|msiniandikie|msituandikie)\\b",
    "\\b(niondoe|mtuondoe|tuondoe|niondoeni)\\b",
    "\\b(sitaki|hatutaki)( tena)? (messages|meseji|jumbe|ujumbe)\\b|\\b(sitaki|hatutaki) (hizi|hii) (messages|meseji|jumbe)\\b|^(sitaki|hatutaki)$",
    "\\b(ondoa|toa|futa|delete|remove) (namba|nambari|my number|our number)( yangu| yetu)?\\b",
    "\\bopt ?out\\b",
    "\\bstop (these|your|the|all|this) (messages|texts|whatsapps?|updates|notifications|spam)\\b",
    "\\b(don'?t|do not|dont) want to (receive|get) (any |these |your )?(messages|texts|whatsapps?|updates)\\b",
    "\\bno more (promos|promotions|ads)\\b",
    "\\b(acheni|wacheni|achana na) (kunitumia|kututumia|kutuma|kuniandikia|kutuandikia|messages|meseji|jumbe|mimi|sisi)\\b",
    "\\b(acha|acheni|wacheni) (kunisumbua|kutusumbua)\\b",
    "\\b(usiniandikie|msiniandikie|msiniletee|usiniletee)\\b",
    "\\b(mniondoe|naomba mniondoe)\\b",
    "^((i'?m good|we'?re good|no),? )?(thanks,? |thank you,? )?(i'?m |we'?re |we are |i am )?not interested( thanks| thank you| asante)?$",
  ].join('|'),
);
const START = new Set(['start', 'unstop', 'resume', 'subscribe']);
const HELP = new Set(['help', 'menu', 'hi', 'hello', 'hey', 'habari', 'niaje', 'mambo', 'sasa', 'info', '?']);
const VOTE_WORDS = new Set(['vote', 'votes', 'in', "i'm in", 'im in', 'maybe', 'pass', 'poll']);
/**
 * A message that starts or ends with "stop" or "unsubscribe" is a STOP, whatever its length ("I
 * said stop", "STOP!!! who gave you my number", "stop it"): missing a STOP is worse than one extra
 * "Reply START to come back". Not when stop means a place or a time ("the matatu stop", "stop by
 * later", "we stop serving at 10", the venue's everyday words). "acha" counts only alone or with a
 * messaging word: "acha niangalie" (let me check) is a venue's normal reply.
 */
const STOP_EDGE = /^(please |pls |kindly |ok |okay |no |just )?(stop|unsubscribe|opt out|optout)\b|\b(stop|unsubscribe|opt out|optout)( it| now| please| pls| asap| already| this)?$/;
const NOT_A_STOP =
  /\b(bus|pit|one|non|full|last|next|first|matatu|nearest|which|that|this|the|a|my|our|your|we|we'?ll|then|will|kitchen|music|it'?ll|doesn'?t|didn'?t|never) stop$|\bstop sign\b|\bstop (the plan|the vote|voting|the booking|the request)\b|\bstop (by|over|there|here|for|playing|serving|taking|food|orders|the kitchen|kitchen|cooking|at the|at my|at your|in at)\b|\b(can'?t|cannot|don'?t|won'?t|never) stop\b|\bnon-?stop\b/;
/**
 * "Can't make it" and "running late" act at once for a plan member, so they must be short and
 * about the plan: "I'm out of ideas for my essay" or "running late on my assignment, can you help"
 * are not.
 */
const CANT =
  /\b(take|remove) me (off|from) (the |this |tonight'?s |our )?(plan|dinner|night|list)\b|\b(can'?t|cannot|can not|won'?t|will not|wont) (make it|come|be there|join)\b(?! (work|at \d))|^sitaweza( kuja| leo| kuja leo)?$|\bsitaweza kuja\b|\bsiwezi kuja\b|\bsitakuja\b|^(sorry,? |guys,? )?(i'?m out|im out|count me out)\b(?!\s+(of|at|shopping|for|with|in|on|to)\b)/;
const LATE = /\b(running late|i'?ll be late|late kidogo|nimechelewa|nitachelewa|stuck in traffic|running \d+ ?(mins?|minutes) late|be \d+ ?(mins?|minutes) late|\d+ ?(mins?|minutes) late)\b/;
const SHORT_PLAN_WORDS = 8;
const OFF_PLAN = /\b(help|assignment|essay|homework|hospital|exam|school|class|doctor|rent|chama|what do i do|how do i|for work|to work|for class)\b|\?/;
/**
 * Plan codes: the 6-letter keycode said out loud, or the share link's 10-character code (case
 * kept). A word is not a code: a letters-only keycode has no I or O (the keycode alphabet), and a
 * mixed code needs a digit, so "join dinner" does not use a guess. A letters-only keycode in small
 * letters counts only when the message is just JOIN and the code, and is not a common word, so
 * "join please" does not use a guess either. "JOIN: ABCDEF" and "join code ABCDEF" work.
 */
const JOIN = /\bjoin(?:\s*:|\s+code:?|\s+plan:?)?\s+([A-Za-z0-9_-]{6}|[A-Za-z0-9_-]{10})(?![A-Za-z0-9_-])/i;
const JOIN_ONLY = /^\s*join(?:\s*:|\s+code:?|\s+plan:?)?\s+([A-HJ-NP-Z]{6})(?:\s+please)?\s*[.!]*\s*$/i;
/** Six-letter words with no I or O that follow "join" in ordinary talk. */
const NOT_CODES = new Set(['PLEASE', 'THANKS', 'ASANTE', 'BRUNCH', 'SUPPER', 'PLANSY', 'SUNDAY', 'EVENTS', 'TABLES', 'MEMBER', 'MYSELF', 'ALWAYS', 'BAADAE', 'NAKURU']);
const PLAN_LINK = /\/p\/([A-Za-z0-9_-]{6,16})(?![A-Za-z0-9_-])/;

function looksLikeCode(c: string): boolean {
  if (c.length === 10) return /\d/.test(c) || /[A-Z]/.test(c) && /[a-z]/.test(c);
  if (/^[A-HJ-NP-Z]{6}$/.test(c)) return true; // a keycode as written on the invite
  return /^[A-Za-z0-9]{6}$/.test(c) && /\d/.test(c) && /[A-Za-z]/.test(c);
}
/** A venue claim code: CLAIM and 6 to 8 letters or digits, on its own. */
const CLAIM = /^\s*claim\s+([A-Za-z0-9]{6,8})\s*[.!]?\s*$/i;

/** A 6-character code is a keycode (letters, said out loud): upper case. Longer link codes keep their case. */
function planCode(raw: string): string {
  return raw.length === 6 ? raw.toUpperCase() : raw;
}

/** Going-out words. A message with these is a "find" request: we point to Tilly in the app. */
const GOING_OUT =
  /\b(restaurant|restaurants|bar|bars|club|clubs|lounge|brunch|breakfast|lunch|dinner|supper|drinks?|cocktails?|party|parties|event|events|gig|concert|live music|karaoke|rooftop|nyama choma|food|eat|tonight|weekend|night out|table|reservation|book|booking|tickets?|happy hour|date night|birthday|venue|dj|amapiano|afrobeats|salsa|comedy)\b/;

export function normaliseText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/(\p{L})-(\p{L})/gu, '$1 $2')
    .replace(/[^\p{L}\p{N}' ?:/.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const POSTER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function classify(content: InboundContent): Intent {
  switch (content.type) {
    case 'button':
    case 'list': {
      const payload = decodePayload(content.id);
      return payload ? { kind: 'tap', payload } : { kind: 'stale_tap' };
    }
    case 'image':
      return POSTER_TYPES.has(content.mimeType)
        ? { kind: 'poster', mediaId: content.mediaId, mimeType: content.mimeType, ...(content.sha256 ? { sha256: content.sha256 } : {}), ...(content.caption ? { caption: content.caption } : {}) }
        : { kind: 'not_a_photo' };
    case 'document':
      return POSTER_TYPES.has(content.mimeType)
        ? { kind: 'poster', mediaId: content.mediaId, mimeType: content.mimeType, ...(content.caption ? { caption: content.caption } : {}) }
        : { kind: 'not_a_photo' };
    case 'other':
      return { kind: 'unsupported' };
    case 'text':
      return classifyText(content.text);
  }
}

/**
 * Does this message ask us to stop? The one rule for it: the host reads a message by it when it comes in, before
 * the gateway handles it. `asVenue`: it is read as a venue's booking talk.
 */
export function asksToStop(content: InboundContent, asVenue: boolean): boolean {
  if (asVenue) return content.type === 'text' && classifyText(content.text, { venue: true }).kind === 'stop';
  const intent = classify(content);
  return intent.kind === 'stop' || (intent.kind === 'tap' && intent.payload.action === 'stop');
}

/**
 * `venue: true` for messages from a venue in the middle of a booking: only a clear STOP word or
 * opt-out phrase counts there ("Stop, we only have space at 9" or "the kitchen will stop" are
 * booking talk, and a STOP from a venue closes every open booking).
 */
export function classifyText(raw: string, opts: { venue?: boolean } = {}): Intent {
  const link = PLAN_LINK.exec(raw);
  const t = normaliseText(raw);
  const bare = t.replace(/[.!?]+$/, '').trim();
  const words = bare.split(' ').filter(Boolean).length;
  if (STOP.has(bare) || STOP_PHRASE.test(bare)) return { kind: 'stop' };
  if (!opts.venue && STOP_EDGE.test(bare) && !NOT_A_STOP.test(bare)) return { kind: 'stop' };
  if (START.has(bare)) return { kind: 'start' };
  const claim = CLAIM.exec(raw);
  if (claim) return { kind: 'claim', code: claim[1]!.toUpperCase() };
  // A plan code is said in a short message ("JOIN K7Q2XD", "join: ABCDEF"), not in a question.
  const join = words <= 6 ? JOIN.exec(raw) : null;
  if (join && looksLikeCode(join[1]!)) return { kind: 'join', code: planCode(join[1]!) };
  if (link) return { kind: 'join', code: planCode(link[1]!) };
  const small = JOIN_ONLY.exec(raw)?.[1]?.toUpperCase();
  if (small && !NOT_CODES.has(small)) return { kind: 'join', code: small };
  if (HELP.has(bare) || HELP.has(t)) return { kind: 'help' };
  const aboutThePlan = words <= SHORT_PLAN_WORDS && !OFF_PLAN.test(t);
  if (aboutThePlan && CANT.test(bare)) return { kind: 'cant_make_it' };
  if (aboutThePlan && LATE.test(t)) return { kind: 'running_late' };
  if (VOTE_WORDS.has(bare)) return { kind: 'vote_word' };
  if (GOING_OUT.test(t)) return { kind: 'find' };
  return { kind: 'off_topic' };
}
