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

export const COPY = {
  offTopic: "I help with going out: food, things to do, events, family days and getaways. Try 'brunch this Sunday'.",
  offTopicWhatsApp:
    "I can help with plans, bookings and going out in Nairobi. Try 'nyama choma tonight' or 'start a plan'. For anything else, the Plansy app has more.",
  unsafe: "Sorry, I can't help with that. I can help you find something good to do instead.",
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

export function offTopicCopy(channel: Channel): string {
  return channel === 'whatsapp' ? COPY.offTopicWhatsApp : COPY.offTopic;
}
