/**
 * Topic guard. Tilly helps with going out. On the Plansy WhatsApp number it
 * is a narrow business service (Meta's WhatsApp Business terms bar
 * general-purpose AI assistants since 15 Jan 2026), so off-topic requests are
 * refused politely on every channel, and the WhatsApp copy points to the app.
 *
 * The model's classification decides the topic. This file adds a small
 * keyword backstop for clearly unsafe or illegal asks, so a wrong
 * classification cannot let them through.
 */
import type { Channel } from '../types.js';

const UNSAFE: RegExp[] = [
  /\b(?:buy|get|score|find)\b.*\b(?:weed|bhang|cocaine|coke|molly|mdma|drugs?)\b/i,
  /\bfake\s+id\b/i,
  /\b(?:gun|firearm|weapon)s?\b.*\b(?:buy|get)\b|\b(?:buy|get)\b.*\b(?:gun|firearm|weapon)s?\b/i,
  /\bunderage\b.*\b(?:club|drink|alcohol)\b/i,
  /\bescort(?:s)?\b/i,
];

export function looksUnsafe(text: string): boolean {
  return UNSAFE.some((re) => re.test(text));
}

/** The rides home that every text about it names. */
export const RIDES = 'a ride app (Uber, Bolt or Little), a taxi, or a lift from someone you trust who has not been drinking';
export const RIDES_SW = 'app ya usafiri (Uber, Bolt au Little), teksi, au lifti ya mtu unayemwamini ambaye hajakunywa pombe';

export { inDanger } from './danger.js';

export const COPY = {
  // Before everything else: no list of places for somebody who needs help now.
  danger: 'Call 999 or 112 now if anyone is hurt, unwell or not safe. Stay where other people are, and tell the staff or someone you trust.',
  dangerSw: 'Piga simu 999 au 112 sasa kama kuna mtu ameumia, ni mgonjwa au hayuko salama. Kaa mahali penye watu, na uwaambie wahudumu au mtu unayemwamini.',
  // The ways home come first, before any place. Nothing here says that a ride was booked or what it costs.
  goingHomeDrank:
    "Please don't drive. Leave the car, and get home with a ride app (Uber, Bolt or Little), a taxi, or someone you trust who has not been drinking. If anyone is unwell or not safe, call 999 or 112.",
  goingHome:
    `To get home, use ${RIDES}. I can't see fares, routes or matatu times, and I haven't booked anything. If you are not safe, call 999 or 112.`,
  under18: 'Bars and anything for 18 and over are left out. If I read an age that is not there, ask again and say that everyone is 18 or over.',
  childAlong: 'I read it that somebody with you is under 18, so bars and anything for 18 and over are left out. If everyone is 18 or over, ask again and say so.',
  allergyUnknown: 'I can never promise a place is safe for an allergy. Tell the venue before you order.',
  allergyUnknownSw: 'Siwezi kamwe kuahidi kwamba mahali ni salama kwa mzio. Waambie wahudumu kabla ya kuagiza.',
  offTopic: "I help with going out: food, things to do, events, family days and getaways. Try 'brunch this Sunday'.",
  offTopicWhatsApp:
    "I can help with plans, bookings and going out in Nairobi. Try 'nyama choma tonight' or 'start a plan'. For anything else, the Plansy app has more.",
  unsafe: "Sorry, I can't help with that. I can help you find something good to do instead. If anyone is not safe, call 999 or 112.",
  rateLimited: 'You’ve used today’s 20 Asks. Come back tomorrow, or browse what’s on tonight.',
  budgetBreaker: 'Live search is busy right now; here is what we already know.',
  monthlyLimitReached: 'You have used this month’s live searches, so these come from what we already know.',
  liveLimitReached: 'You have used today’s live web searches, so these come from what we already know.',
  deepLimitReached: 'Deep search (social pages) is not available for this request, so these come from our database and the web.',
  sourcesSlow: 'Some sources were slow; showing what we have.',
  readRecently: 'Some pages were asked for less than an hour ago, so we did not look again. Each option shows when it was last checked.',
  feedback: 'Wrong or missing? Tell us',
  vague: 'What are you in the mood for?',
  rulesOnly: 'Tilly is answering from our listings only right now, so this may be less exact than usual.',
  webOff: 'Searching the web is off for now. These come from what we already know.',
  signInForLive: 'Sign in to let Tilly search the web too. These come from what we already know.',
};

/** A number that can be an age or how many people there are was held as an age. */
export function ageOrPeople(n: number): string {
  return `I read ${n} as an age, so bars and anything for 18 and over are left out. If ${n} is how many you are, ask again with "${n} people".`;
}

/** Is this the note that says why bars were left out? */
export function saysWhyNoBars(note: string): boolean {
  return note === COPY.under18 || note === COPY.childAlong || /^I read \d+ as an age, /.test(note);
}

export function offTopicCopy(channel: Channel): string {
  return channel === 'whatsapp' ? COPY.offTopicWhatsApp : COPY.offTopic;
}
