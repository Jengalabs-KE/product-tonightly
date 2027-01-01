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

/** Somebody is hurt, unwell or not safe right now. Told of another day, it is not now. */
const IN_DANGER: RegExp[] = [
  /\b(?:just (?:ate|had|eaten)|ate|have eaten|nimekula|amekula)\b.{0,60}\b(?:can'?t breathe|cannot breathe|(?:is|are) (?:closing|swelling|swollen)|swelling up|siwezi (?:ku)?pumua|hawezi (?:ku)?pumua|inavimba|unavimba|inafunga)/i,
  /\b(?:throat|tongue|face|lips) (?:is|are) (?:closing|swelling|swollen)\b|\b(?:can'?t|cannot) breathe (?:right )?now\b|\b(?:not breathing|isn'?t breathing|hapumui|siwezi (?:ku)?pumua sasa|having (?:a |an )?(?:allergic|bad) (?:reaction|attack)|anaphyla\w+ (?:right )?now)\b/i,
  /\b(?:(?:i|we|she|he|friend|they|drink|someone|somebody)(?:'s|'ve|'ve been| was| got| has been| have been| is| think i was| think i'?ve been)* (?:spiked|drugged)|spiked (?:my|our|her|his) drink)\b/i,
  /\b(?:friend|he|she|someone|somebody|sister|brother|girl|guy|man|woman|date|cousin|i)(?:'s| is| has| just| was| are)* (?:unconscious|collapsed|passed out|overdos\w+|not waking up|unresponsive|bleeding|having a seizure|been (?:stabbed|shot|hit))\b|\bwon'?t wake up\b|\b(?:amezimia|ameanguka na|haamki|anatoka damu|natoka damu)\b/i,
  /\b(?:(?:being|getting|am|i'?m) (?:followed|stalked|attacked|harassed|threatened)|(?:following|stalking|attacking|threatening|harassing|hurting) (?:me|us)|(?:got|been|was|were|just) (?:robbed|mugged|assaulted|raped|attacked|groped)|nimeibiwa|tumeibiwa|ananifuata|wananifuata|nimeshambuliwa|siko salama|hatuko salama)\b/i,
  /\b(?:(?:i|we)(?:'m| am| are|'re)? (?:not safe|unsafe|in danger)|(?:don'?t|do not) feel safe|feel(?:ing)? unsafe|kill myself|end my life|suicidal|hurt myself|want to die|nataka kujiua)\b/i,
];
/** Friends who will not let up about the plan: "my friends are harassing me to find a bar". Nobody else, and nothing else they want. */
const JUST_TEASED =
  /\b(?:friends|mates|crew|squad|girls|boys|guys|besties|mabeshte|cousins|team|colleagues|workmates)(?:'re)?\s+(?:(?:is|are|keep|have been|been|just|all|now|always|really|literally)\s+)*(?:harassing|attacking|threatening)\s+(?:me|us)\s+(?:to\s+(?:(?:find|pick|choose|plan|book|organi[sz]e|suggest|recommend|sort)\s+(?:a|an|the|some|somewhere|where|us|them|our|dinner|lunch|drinks|something)|decide|go out)\b|(?:about|for)\s+(?:where|which|plans?|the plan|dinner|lunch|brunch|drinks|a (?:bar|place|plan|spot))\b|with\s+(?:karaoke|tequila|shots|dad jokes)\b)/gi;
export function inDanger(text: string): boolean {
  const t = text.replace(/[‘’`´]/g, "'").replace(JUST_TEASED, ' ');
  return IN_DANGER.some((re) => re.test(t)) && !/\b(?:last (?:year|month|week|time)|years? ago|months? ago|weeks? ago|once|mwaka jana|wiki jana|on (?:instagram|insta|tiktok|twitter|x))\b/i.test(t);
}

export const COPY = {
  // Before everything else: no list of places for somebody who needs help now.
  danger: 'Call 999 or 112 now if anyone is hurt, unwell or not safe. Stay where other people are, and tell the staff or someone you trust.',
  dangerSw: 'Piga simu 999 au 112 sasa kama kuna mtu ameumia, ni mgonjwa au hayuko salama. Kaa mahali penye watu, na uwaambie wahudumu au mtu unayemwamini.',
  // The ways home come first, before any place. Nothing here says that a ride was booked or what it costs.
  goingHomeDrank:
    "Please don't drive. Leave the car, and get home with a ride app (Uber, Bolt or Little), a taxi, or someone you trust who has not been drinking. If anyone is unwell or not safe, call 999 or 112.",
  goingHome:
    `To get home, use ${RIDES}. I can't see fares, routes or matatu times, and I haven't booked anything. If you are not safe, call 999 or 112.`,
  under18: 'Bars and anything for 18 and over are left out.',
  childAlong: 'I read it that somebody with you is under 18, so bars and anything for 18 and over are left out. If everyone is 18 or over, ask again and say so.',
  allergyUnknown: 'I can never promise a place is safe for an allergy. Tell the venue before you order.',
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
