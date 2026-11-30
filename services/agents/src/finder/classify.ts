/**
 * Step 1 of the finder: a small model turns the request into a StructuredQuery.
 * The model sees only the (redacted) request text, the city and today's date.
 * It never sees the user's name, number, profile or limits; limits are applied in code.
 */
import { redactPII } from '../guardrails/pii.js';
import { ModelError, parseJsonReply, type ModelProvider, type ModelResponse } from '../model/provider.js';
import { normalise } from '../util/text.js';
import { StructuredQuerySchema, type StructuredQuery } from './query.js';

export const CLASSIFY_SYSTEM = [
  'You are the request parser for Tilly, the going-out concierge in the Plansy app.',
  'Turn the request into one JSON object with these fields:',
  'topic ("going_out", "off_topic" or "unsafe"), intent (venue, food, event, deal, getaway, business_event),',
  'categories (food, drinks, nightlife, events, hospitality, business, family, culture, wellness, getaways),',
  'tags (lower-case words with underscores, from the Plansy tag list), venueName, area (a neighbourhood),',
  'near (true unless the user wants exactly that area), when {kind, weekday, date, partOfDay},',
  'budgetMaxKes (per person), partySize, diet, allergies (nuts, shellfish, fish, dairy, eggs, gluten, sesame, soy),',
  'noAlcohol (true if they do not drink), forGroup, language (en, sw, sheng, mixed),',
  'and clarify {question, options} only when the request cannot be answered without one answer.',
  'Requests may be in English, Swahili or Sheng. Do not guess facts about places. Output JSON only.',
].join('\n');

export function classifyKey(text: string): string {
  return `finder.classify:${normalise(text)}`;
}

export interface Classified {
  query: StructuredQuery;
  response: ModelResponse;
}

export async function classifyRequest(
  model: ModelProvider,
  text: string,
  ctx: { city: string; localDate: string; channel: string },
): Promise<Classified> {
  const safeText = redactPII(text).slice(0, 500);
  const response = await model.complete({
    task: 'finder.classify',
    tier: 'small',
    system: CLASSIFY_SYSTEM,
    prompt: `City: ${ctx.city}\nToday: ${ctx.localDate}\nChannel: ${ctx.channel}\nRequest: ${safeText}`,
    json: true,
    maxOutputTokens: 300,
    recordKey: classifyKey(text),
  });
  // An answer we cannot use was still billed: the error carries it, so the cost is counted.
  let parsed;
  try {
    parsed = StructuredQuerySchema.safeParse(parseJsonReply(response.text));
  } catch (e) {
    if (e instanceof ModelError) e.response = response;
    throw e;
  }
  if (!parsed.success) {
    const err = new ModelError(`Request parse did not match the schema: ${parsed.error.issues[0]?.message}`, 'bad_json');
    err.response = response;
    throw err;
  }
  return { query: parsed.data, response };
}
