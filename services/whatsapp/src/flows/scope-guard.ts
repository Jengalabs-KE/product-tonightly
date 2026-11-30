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

const STOP = new Set(['stop', 'unsubscribe', 'opt out', 'optout', 'stop all', 'acha', 'quit', 'end']);
/**
 * Longer ways of saying stop, in English, Swahili and Sheng (plan 03, 8.5: "Stop", "don't
 * message", "remove us"). Each needs a stop word next to a messaging word, so "the bus stop" or
 * "can't stop dancing" are not opt-outs.
 */
const STOP_PHRASE = new RegExp(
  [
    "^(please |pls |kindly )?(stop|unsubscribe)( me| us)?( please| now| pls)?$",
    "\\b(stop|quit|cease) (messaging|texting|sending|contacting|writing to|spamming)\\b",
    "\\b(don'?t|do not|dont|never) (message|text|contact|write to|whatsapp|send messages to) (me|us|again|any ?more)\\b",
    "\\b(no more) (messages|texts|whatsapps?)\\b",
    "\\bremove (me|us|my number|our number)\\b(?! from (the|this|that|our|my) (plan|booking|group|table))",
    "\\b(take|delete) (me|us|my number|our number) (off|from)\\b",
    "\\bunsubscribe (me|us)\\b",
    "\\b(acha|wacha|ache) (kunitumia|kututumia|kutuma|kuniandikia|kutuandikia|messages|meseji|jumbe)\\b",
    "\\b(msinitumie|usinitumie|msitutumie|usitutumie|msiniandikie|msituandikie)\\b",
    "\\b(niondoe|mtuondoe|tuondoe|niondoeni)\\b",
  ].join('|'),
);
const START = new Set(['start', 'unstop', 'resume', 'subscribe']);
const HELP = new Set(['help', 'menu', 'hi', 'hello', 'hey', 'habari', 'niaje', 'mambo', 'sasa', 'info', '?']);
const VOTE_WORDS = new Set(['vote', 'votes', 'in', "i'm in", 'im in', 'maybe', 'pass', 'poll']);
/**
 * A short message with a stop word is a STOP, whatever else it says ("I said stop", "stop it",
 * "who is this? stop"): missing a STOP is worse than one extra "Reply START to come back". Except
 * the few phrases where stop means something else.
 */
const STOP_WORD = /\b(stop|unsubscribe|acha)\b/;
const NOT_A_STOP = /\b(bus|pit|one|non|full|last|next|first)[ -]stop\b|\bstop (by|at|in|over|on)\b|\b(can'?t|cannot|don'?t|won'?t) stop\b|\bnon-?stop\b|\bacha (tu|basi)\b/;
const SHORT_STOP_WORDS = 8;
/**
 * "Can't make it" and "running late" act at once for a plan member, so they must be short and
 * about the plan: "I'm out of ideas for my essay" or "running late on my assignment, can you help"
 * are not.
 */
const CANT = /\b(can'?t|cannot|can not) make it\b(?!\s+(to|for|with)\b)|\bsitaweza( kuja| leo)?\b|^(sorry,? )?(i'?m out|count me out)\b(?!\s+of\b)|\bcount me out\b/;
const LATE = /\b(running late|i'?ll be late|late kidogo|nimechelewa|stuck in traffic)\b/;
const SHORT_PLAN_WORDS = 7;
const OFF_PLAN = /\b(help|assignment|essay|homework|hospital|exam|school|class|doctor|what do i do|how do i)\b|\?/;
/**
 * Plan codes: the 6-letter keycode said out loud (any case) or the share link's code (6 to 16
 * characters, case-sensitive). Read from the raw text so a link code keeps its case.
 */
const JOIN = /\bjoin\s+([A-Za-z]{6}|[A-Za-z0-9]{6}|[A-Za-z0-9_-]{10})(?![A-Za-z0-9_-])/i;
const PLAN_LINK = /\/p\/([A-Za-z0-9_-]{6,16})(?![A-Za-z0-9_-])/;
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

export function classifyText(raw: string): Intent {
  const link = PLAN_LINK.exec(raw);
  const t = normaliseText(raw);
  const bare = t.replace(/[.!?]+$/, '').trim();
  const words = bare.split(' ').filter(Boolean).length;
  if (STOP.has(bare) || STOP_PHRASE.test(bare)) return { kind: 'stop' };
  if (words <= SHORT_STOP_WORDS && STOP_WORD.test(bare) && !NOT_A_STOP.test(bare)) return { kind: 'stop' };
  if (START.has(bare)) return { kind: 'start' };
  const claim = CLAIM.exec(raw);
  if (claim) return { kind: 'claim', code: claim[1]!.toUpperCase() };
  // A plan code is said in a short message ("JOIN K7Q2XD", "join this: ABCDEF"), not in a question.
  const join = words <= 6 ? JOIN.exec(raw) : null;
  if (join && !/^(safaricom|airtel|twitter|telegram|whatsapp)$/i.test(join[1]!)) return { kind: 'join', code: planCode(join[1]!) };
  if (link) return { kind: 'join', code: planCode(link[1]!) };
  if (HELP.has(bare) || HELP.has(t)) return { kind: 'help' };
  const aboutThePlan = words <= SHORT_PLAN_WORDS && !OFF_PLAN.test(t);
  if (aboutThePlan && CANT.test(bare)) return { kind: 'cant_make_it' };
  if (aboutThePlan && LATE.test(t)) return { kind: 'running_late' };
  if (VOTE_WORDS.has(bare)) return { kind: 'vote_word' };
  if (GOING_OUT.test(t)) return { kind: 'find' };
  return { kind: 'off_topic' };
}
