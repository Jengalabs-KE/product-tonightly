import { checkParam, paramKind, TEMPLATES, type TemplateDef, templateSubmission } from '../templates/catalogue.js';

/**
 * The venue side of WhatsApp: the templates a venue gets about one booking (plan 13, B56 / G7).
 *
 *   venue_booking_request   exists since B22 (templates/catalogue.ts). Re-used here, not copied.
 *   venue_booking_reminder  new: the day of a confirmed booking, "is it still fine?"
 *   venue_booking_change    new: the organiser's tap changed the time, day or head count
 *   venue_booking_cancel    new: the organiser's tap cancelled the table
 *
 * Nothing here sends anything. The pack for Meta is in `meta/` and is submitted by the founder.
 * Until the integrator adds the three new names to `templates/catalogue.ts`, the live sender
 * refuses them (it only knows the catalogue): see "What is left" in the hand-over.
 */
export type VenueTemplateName = 'venue_booking_request' | 'venue_booking_reminder' | 'venue_booking_change' | 'venue_booking_cancel';

export type VenueTemplateDef = Omit<TemplateDef, 'name'> & { name: VenueTemplateName };

/** The three templates this part adds. The request template is already in `meta/templates.json`. */
export const NEW_VENUE_TEMPLATE_NAMES = ['venue_booking_reminder', 'venue_booking_change', 'venue_booking_cancel'] as const;

const INTRO = "Hello, this is Tilly, Tonightly's booking assistant (AI).";
const STOP_FOOTER = 'Reply STOP to stop booking requests.';

export const VENUE_TEMPLATES: Record<VenueTemplateName, VenueTemplateDef> = {
  venue_booking_request: { ...TEMPLATES.venue_booking_request, name: 'venue_booking_request' },
  venue_booking_reminder: {
    name: 'venue_booking_reminder',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body: `${INTRO} A reminder of the table for {{1}} on {{2}} at {{3}}, booked for {{4}}. Booking code {{5}}. Is it still fine?`,
    params: ['party size', 'day', 'time', 'guest first name', 'booking code'],
    example: ['6', 'Fri 4 Dec', '8pm', 'Wanjiru', 'TNL-48K2'],
    buttons: [
      { type: 'quick_reply', text: 'Still fine' },
      { type: 'quick_reply', text: "Can't host it" },
      { type: 'quick_reply', text: 'Another time' },
    ],
    footer: STOP_FOOTER,
  },
  venue_booking_change: {
    name: 'venue_booking_change',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body:
      `${INTRO} {{1}} would like to change booking {{2}} to a table for {{3}} on {{4}} at {{5}}. ` +
      'The booking now stands for {{6}} on {{7}} at {{8}}. Can you take the new one? Please tap a reply below.',
    params: ['guest first name', 'booking code', 'new party size', 'day', 'new time', 'current party size', 'current day', 'current time'],
    example: ['Wanjiru', 'TNL-48K2', '8', 'Fri 4 Dec', '8:30pm', '6', 'Fri 4 Dec', '8pm'],
    buttons: [
      { type: 'quick_reply', text: 'Yes' },
      { type: 'quick_reply', text: 'No' },
      { type: 'quick_reply', text: 'Suggest another time' },
    ],
    footer: STOP_FOOTER,
  },
  venue_booking_cancel: {
    name: 'venue_booking_cancel',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body: `${INTRO} The guest has cancelled the table for {{1}} on {{2}} at {{3}}, booked for {{4}}. Booking code {{5}}. You can release it. Thank you.`,
    params: ['party size', 'day', 'time', 'guest first name', 'booking code'],
    example: ['6', 'Fri 4 Dec', '8pm', 'Wanjiru', 'TNL-48K2'],
    buttons: [{ type: 'quick_reply', text: 'Got it' }],
    footer: STOP_FOOTER,
  },
};

export class VenueTemplateError extends Error {}

/** Why each new template is the category it is, and when it goes (for the pack, in plain words). */
export const VENUE_WHY: Record<VenueTemplateName, string> = {
  venue_booking_request: 'Utility: a booking request to a venue that opted in to receive them. Says it is from an AI assistant. Already submitted from `templates.json`; listed here so the venue set is in one place.',
  venue_booking_reminder: 'Utility: a reminder about a booking the venue itself confirmed, asking only whether it still stands. No offer, no promotion.',
  venue_booking_change: 'Utility: the guest changed the time, day or head count of a booking the venue confirmed; the venue is asked to agree. Goes only after the organiser taps the change sheet.',
  venue_booking_cancel: 'Utility: tells the venue the guest cancelled a booking it confirmed, so it can release the table. Goes only after the organiser taps the cancel sheet. No reply needed.',
};

export const VENUE_WHEN: Record<VenueTemplateName, string> = {
  venue_booking_request: 'An opted-in venue, after the organiser taps Send request (09:00 to 21:00 only).',
  venue_booking_reminder: 'The venue that confirmed, once, the day of the booking (09:00 to 21:00 only), if the booking has not changed.',
  venue_booking_change: 'The venue that confirmed, once per change, after the organiser taps the change sheet (09:00 to 21:00 only). A change of one head is never sent.',
  venue_booking_cancel: 'The venue that confirmed, once, after the organiser taps the cancel sheet (09:00 to 21:00 only; outside that the organiser gets the text to send or call).',
};

/** Words that make a utility template promotional. Same list the catalogue test uses. */
const PROMO = /\b(offer|discount|deal|promo|% off|free drink)/i;

/**
 * Meta's template rules, as far as they are written down, checked by test for every venue template.
 * Returns what is wrong; an empty list means the template is inside the rules.
 */
export function metaRuleProblems(t: VenueTemplateDef): string[] {
  const out: string[] = [];
  const nums = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  if (!/^[a-z0-9_]{1,512}$/.test(t.name)) out.push('name must be lower case letters, digits and underscores');
  if (nums.some((n, i) => n !== i + 1)) out.push('variables must be {{1}}, {{2}}, ... in order, none repeated');
  if (nums.length !== t.params.length) out.push('one parameter description per variable');
  if (t.example.length !== t.params.length) out.push('one example per variable');
  if (t.example.some((e) => !e.trim())) out.push('examples may not be empty');
  if (t.body.length > 1024) out.push('body is longer than 1024 characters');
  if (t.header && t.header.length > 60) out.push('header is longer than 60 characters');
  if (t.footer && t.footer.length > 60) out.push('footer is longer than 60 characters');
  if (t.footer && /\{\{/.test(t.footer)) out.push('footer may not hold a variable');
  if (t.header && /[*_~\n]|\p{Extended_Pictographic}/u.test(t.header)) out.push('header may not hold formatting, emoji or a new line');
  if (/^\s*\{\{/.test(t.body)) out.push('body may not start with a variable');
  if (/\{\{\d+\}\}[\s.!?,:;]*$/.test(t.body)) out.push('body may not end with a variable');
  if (/\}\}\s*\{\{/.test(t.body)) out.push('two variables may not sit side by side');
  if (/\n{3,}| {5,}|\t/.test(t.body)) out.push('body may not hold tabs, more than 4 spaces or more than 2 new lines in a row');
  const fixedWords = t.body.replace(/\{\{\d+\}\}/g, ' ').split(/\s+/).filter(Boolean).length;
  if (nums.length > 0 && fixedWords / nums.length < 3) out.push('too many variables for the length of the text (keep 3 fixed words per variable)');
  const buttons = t.buttons ?? [];
  if (buttons.length > 3) out.push('at most 3 buttons');
  for (const b of buttons) if ([...b.text].length > 25) out.push(`button "${b.text}" is longer than 25 characters`);
  if (new Set(buttons.map((b) => b.text)).size !== buttons.length) out.push('button texts must differ');
  if (t.category === 'utility' && PROMO.test(t.body)) out.push('a utility template may not promote anything');
  if (t.audience === 'venue' && !/\(AI\)/.test(t.body)) out.push('a message to a venue must say it comes from an AI assistant');
  if (t.audience === 'venue' && !/STOP/.test(t.footer ?? '')) out.push('a message to a venue must say how to STOP');
  if (/claude|anthropic|openai|chatgpt|gpt|gemini|llm|language model/i.test([t.body, t.header ?? '', t.footer ?? '', ...buttons.map((b) => b.text)].join(' '))) {
    out.push('names an AI vendor or model');
  }
  return out;
}

/** Fills {{n}} with values, for previews, logs and the simulator. Values are checked by kind. */
export function renderVenueTemplate(name: VenueTemplateName, vars: string[]): string {
  const t = VENUE_TEMPLATES[name];
  if (!t) throw new VenueTemplateError(`unknown template ${name}`);
  if (vars.length !== t.params.length) throw new VenueTemplateError(`${name} needs ${t.params.length} values, got ${vars.length}`);
  vars.forEach((v, i) => {
    if (!v || !v.trim()) throw new VenueTemplateError(`${name}: value ${i + 1} (${t.params[i]}) is empty`);
    if (/[\n\t]| {5,}/.test(v)) throw new VenueTemplateError(`${name}: value ${i + 1} has a new line, tab or more than 4 spaces`);
    const why = checkParam(paramKind(t.params[i]!), v);
    if (why) throw new VenueTemplateError(`${name}: value ${i + 1} (${t.params[i]}) ${why}`);
  });
  const body = t.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => vars[Number(n) - 1] ?? '');
  return [t.header, body, t.footer].filter(Boolean).join('\n');
}

/** Cloud API "components" for a send of one of these templates (body values, then one payload per button). */
export function venueTemplateComponents(name: VenueTemplateName, vars: string[], buttonPayloads: string[]): unknown[] {
  const t = VENUE_TEMPLATES[name];
  renderVenueTemplate(name, vars); // validates the values
  const quick = (t.buttons ?? []).filter((b) => b.type === 'quick_reply');
  if (buttonPayloads.length !== quick.length) throw new VenueTemplateError(`${name} needs ${quick.length} button payloads, got ${buttonPayloads.length}`);
  return [
    { type: 'body', parameters: vars.map((text) => ({ type: 'text', text })) },
    ...quick.map((_, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: buttonPayloads[i] }] })),
  ];
}

/**
 * The Graph API body for a send, built but NOT sent. The caller (the sender, later; a FakeGraph in
 * tests) owns the call. This file never imports a sender or a transport.
 */
export function venueTemplateApiBody(to: string, name: VenueTemplateName, vars: string[], buttonPayloads: string[]): Record<string, unknown> {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: { name, language: { code: VENUE_TEMPLATES[name].language }, components: venueTemplateComponents(name, vars, buttonPayloads) },
  };
}

/** The body for Meta's "create message template" call. */
export function venueTemplateSubmission(name: VenueTemplateName): unknown {
  return templateSubmission(VENUE_TEMPLATES[name] as unknown as TemplateDef);
}
