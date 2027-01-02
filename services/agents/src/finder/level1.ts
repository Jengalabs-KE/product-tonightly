/**
 * Ask level 1 on our own hub, with no model (B28, plan/13 section 3.3).
 *
 * With the model host switched off, the finder's rules read the Ask and our places and events answer
 * it. Three small jobs live here, kept apart from the router so each can be tested on its own:
 *
 * 1. `ruleTopic`: the polite refusal. A request that is clearly not about going out ("write me a
 *    poem", "andika shairi", "capital of France") is refused, in English, Swahili and Sheng. Anything
 *    with a going-out word in it ("poetry night in Parklands", "dress code for Skyline") is not.
 * 2. `verifyCards`: the card check. A level 1 card is a hub record: it carries the place or event id
 *    and the date it was checked. Anything else is dropped, so an answer never shows a place we do
 *    not hold.
 * 3. `capMessage`: the line shown when the free Asks of the day are used up.
 */
import { withoutCards } from '../guardrails/good-to-know.js';
import { TO_CHECK_LEAD, savedNeedsLine, savedNeedsNext, toCheckTail, type FinderAnswer, type FinderOption } from './answer.js';
import type { StructuredQuery } from './query.js';
import { searchable } from './rules.js';

export type RuleTopic = 'going_out' | 'off_topic';

/**
 * Whole-request patterns for what Tilly does not do. English, Swahili and Sheng.
 * Only used when the rules found nothing to search on, so a going-out word always wins.
 */
const OFF_TOPIC: RegExp[] = [
  // Writing, school and study
  /\b(?:write|compose|draft)\s+(?:me\s+)?(?:a|an|some|my)?\s*(?:poem|essay|story|song|speech|letter|cv|resume|cover letter|email|code|script|function|program)\b/i,
  /\b(?:poem|essay|homework|assignment|thesis|lyrics|horoscope|riddle|joke)s?\b/i,
  /\b(?:python|javascript|typescript|java|sql|html|css)\b|\bdebug\b|\bregex\b/i,
  /\b(?:solve|calculate|equation|algebra|calculus|derivative|integral|square root)\b/i,
  /\b(?:translate|translation)\b/i,
  // General knowledge
  /\bcapital (?:city )?of\b/i,
  /\b(?:who|what|when|where|why|how)\s+(?:is|was|are|were|did|does|do)\s+(?:the\s+)?(?:president|prime minister|king|queen|inventor|author|population|meaning|difference|history|speed|distance|boiling|tallest|biggest|largest|oldest)\b/i,
  /\b(?:explain|define|meaning of|difference between)\b/i,
  // News, money, politics
  /\b(?:news|election|elections|politics|political|president|parliament|bitcoin|crypto|stocks?|shares|forex|exchange rate|dollar rate|inflation|tax return|kra pin)\b/i,
  // Health, law, weather
  /\b(?:diagnos[ei]s?|symptoms?|medicine|medication|prescription|pregnan(?:t|cy)|lawyer|legal advice|sue|divorce|weather|forecast|hospitals?|clinics?|pharmacy|doctors?)\b/i,
  // Swahili and Sheng
  /\b(?:andika|tunga)\s+(?:shairi|insha|hadithi|barua|wimbo|nyimbo|code)\b/i,
  /\b(?:shairi|insha|hadithi|kazi ya shule|homework|mtihani|mitihani|hesabu|fizikia|kemia|biolojia)\b/i,
  /\b(?:nitafsirie|tafsiri|tafsiria)\b/i,
  /\b(?:hali ya hewa|habari za siasa|siasa|uchaguzi|rais|bunge|bei ya dola|dollar ya leo|mapishi|dawa za|daktari|hospitali|mwanasheria|kesi ya mahakama)\b/i,
  /\b(?:nani ni|nini maana ya|mji mkuu wa|nisaidie na (?:kazi|homework|assignment|insha|hesabu))\b/i,
];

/**
 * Whether the words are about going out. A request the rules could search on is going out, whatever
 * else it says. A request with nothing to search on that matches an out-of-scope pattern is refused;
 * everything else ("hello", "something fun") is a question back, never a refusal.
 */
export function ruleTopic(text: string, parsed: StructuredQuery): RuleTopic {
  // Something to search on other than an area: going out.
  // "party" is a tag, but "which political party won the election" is not a night out.
  if (parsed.tags.length === 1 && parsed.tags[0] === 'party' && /\b(?:political|election|elections)\b/i.test(text) && OFF_TOPIC.some((re) => re.test(text))) return 'off_topic';
  if (searchable(parsed) && (parsed.tags.length > 0 || parsed.venueName || parsed.categories.length > 0)) return 'going_out';
  // Event, when and venue words: going out, whatever else the Ask says.
  if (GOING_OUT_WORDS.test(text)) return 'going_out';
  // An area on its own is not enough to search: an out-of-scope match wins ("weather in Westlands").
  return OFF_TOPIC.some((re) => re.test(text)) ? 'off_topic' : 'going_out';
}

/** Words that mean a night out even when an out-of-scope word is in the Ask ("jokes night", "bitcoin meetup"). */
const GOING_OUT_WORDS = /\b(?:events?|night out|(?:jokes?|quiz|trivia|comedy|karaoke|ladies|date|game|movie|music|poetry|bingo|salsa|open mic) nights?|meet-?ups?|parties|party|gigs?|concerts?|matukio|menu (?:at|of|for the)|usiku wa)\b/i;

/** A hub record: a place or event id from our database, never a live find. */
export function isHubCard(o: FinderOption): boolean {
  return o.origin === 'database' && o.level === 1 && o.refId.length > 0 && !o.refId.startsWith('live:') && Number.isFinite(Date.parse(o.freshness?.checkedAt ?? ''));
}

/** A level 1 card must be a hub record. A live find (level 2 or 3) is checked by the finder's own grounding, not here. */
export function cardPasses(o: FinderOption, allowLive: boolean): boolean {
  if (o.level === 1) return isHubCard(o);
  return allowLive && o.origin === 'live' && o.refId.length > 0;
}

/** "Here are 5 picks for ..." with the number of cards actually kept. */
function introForCount(intro: string, n: number): string {
  return intro.replace(/^Here (?:is 1 pick|are \d+ picks)/, n === 1 ? 'Here is 1 pick' : `Here are ${n} picks`);
}

/** What `verifyCards` took out, for the run log. */
export interface CardCheck {
  kept: number;
  dropped: number;
}

/**
 * The card check. On the rules route (`allowLive` false) every option that is not a hub record with its checked date is dropped. On the model route a live find (level 2 or 3) that the finder's own grounding let through is kept; a level 1 card is always checked. If that
 * leaves a list with no cards, the answer becomes the plain "nothing on our list yet", with no
 * invented place in its place.
 */
export function verifyCards(a: FinderAnswer, opts: { allowLive?: boolean } = {}): { answer: FinderAnswer; check: CardCheck } {
  const allowLive = opts.allowLive === true;
  if (a.kind === 'options') {
    const options = a.options.filter((o) => cardPasses(o, allowLive));
    const check = { kept: options.length, dropped: a.options.length - options.length };
    if (check.dropped === 0) return { answer: a, check };
    if (options.length) return { answer: { ...a, options, intro: introForCount(a.intro, options.length) }, check };
    return {
      check,
      answer: {
        requestId: a.requestId, cost: a.cost, levelReached: a.levelReached, cached: a.cached, intent: a.intent, meta: a.meta,
        kind: 'no_results', message: NOTHING_YET, closest: [], notes: a.notes, goodToKnow: withoutCards(a.goodToKnow), offerAlert: true, feedback: a.feedback, followUps: a.followUps, searched: a.searched,
      },
    };
  }
  if (a.kind === 'no_results') {
    const closest = a.closest.filter((o) => cardPasses(o, allowLive));
    const toCheck = (a.toCheck ?? []).filter((o) => cardPasses(o, allowLive));
    const kept = closest.length + toCheck.length;
    const check = { kept, dropped: a.closest.length + (a.toCheck?.length ?? 0) - kept };
    if (check.dropped === 0) return { answer: a, check };
    // Places to check: the first sentence stays true without the cards, and the names are written again.
    const lead = a.message.indexOf(TO_CHECK_LEAD);
    if (lead >= 0) {
      const tail = toCheckTail(toCheck, closest, (o) => `${o.title}${o.area ? ` (${o.area})` : ''}`, a.savedNeeds);
      const next = a.savedNeeds?.length ? savedNeedsNext(a.savedNeeds) : 'Try another area or day.';
      return { answer: { ...a, closest, toCheck, message: `${a.message.slice(0, lead)}${tail || ` ${next}`}` }, check };
    }
    if (!closest.length) {
      const message = a.savedNeeds?.length ? `${savedNeedsLine(a.savedNeeds)} ${savedNeedsNext(a.savedNeeds)}` : NOTHING_YET;
      return { answer: { ...a, closest, message }, check };
    }
    return { answer: { ...a, closest, message: closestRebuilt(a, closest) }, check };
  }
  return { answer: a, check: { kept: 0, dropped: 0 } };
}

/** The "Closest on our list: A, or B." part, rebuilt so it names only the kept cards. */
function closestRebuilt(a: Extract<FinderAnswer, { kind: 'no_results' }>, kept: FinderOption[]): string {
  const m = /^([\s\S]*? Closest on our list: )([\s\S]*)(\.)$/.exec(a.message);
  if (!m) return a.message;
  const parts = m[2]!.split(', or ');
  const pieces = parts.length === a.closest.length ? a.closest.map((o, i) => (kept.includes(o) ? parts[i]! : '')).filter(Boolean) : kept.map((o) => `${o.title}${o.area ? ` (${o.area})` : ''}`);
  return `${m[1]}${pieces.join(', or ')}${m[3]}`;
}

export const NOTHING_YET = 'Nothing on our list yet for that. Try another area or day.';

/** The line for a person whose free Asks of the day are used up (the day ends at midnight Nairobi time). */
export function capMessage(perDay: number, signedIn: boolean): string {
  const base = `You’ve used today’s ${perDay} Asks. Come back tomorrow, or browse what’s on tonight.`;
  return signedIn ? base : `${base} Sign in to get more.`;
}
