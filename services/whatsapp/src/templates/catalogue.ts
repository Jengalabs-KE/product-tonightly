import type { ConsentKind } from '../privacy/consent.js';

/**
 * Message templates to submit to Meta for approval (WhatsApp Manager > Message templates).
 * Business-initiated messages (outside the 24-hour window after a person writes to us)
 * must use one of these. Copy follows brand/BRAND.md: warm, short, numbers first on money,
 * sentence case, no jokes on money or bookings.
 *
 * Meta rules checked by the tests: a body may not start or end with a variable, two
 * variables may not sit side by side, variables are numbered {{1}}..{{n}} in order,
 * utility templates must not promote anything, and every message to a venue says it
 * comes from an AI assistant.
 */
export type TemplateCategory = 'utility' | 'marketing';

export type TemplateName =
  | 'plan_invite'
  | 'vote_reminder'
  | 'its_on'
  | 'venue_booking_request'
  | 'venue_booking_followup'
  | 'venue_booking_closed'
  | 'booking_confirmed'
  | 'booking_declined'
  | 'booking_counter_offer'
  | 'plan_reminder'
  | 'square_up_request'
  | 'take_prompt'
  | 'weekend_ideas';

export interface TemplateButton {
  type: 'quick_reply' | 'url';
  text: string;
  /** For url buttons: the fixed part; the variable suffix is sent at send time. */
  url?: string;
}

export interface TemplateDef {
  name: TemplateName;
  category: TemplateCategory;
  language: 'en';
  audience: 'member' | 'venue';
  /** The consent the recipient must have given before this template may be sent. */
  needs: ConsentKind;
  /** Essential messages still go out when the daily budget is used up (bookings, "It's on"). */
  essential: boolean;
  header?: string;
  body: string;
  footer?: string;
  /** What each {{n}} means, in order. */
  params: string[];
  /** Example values for Meta's review form, in order. Made up. */
  example: string[];
  buttons?: TemplateButton[];
}

export const TEMPLATES: Record<TemplateName, TemplateDef> = {
  plan_invite: {
    name: 'plan_invite',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: false,
    body: 'Hi! {{1}} started a plan: {{2}}, {{3}}. Are you in? Vote with the crew here: {{4}} or tap below.',
    params: ['organiser first name', 'occasion', 'day and time window', 'plan link'],
    example: ['Wanjiru', 'Dinner', 'Fri 4 Dec, 7:30–10pm', 'https://tonightly.example/p/K7Q2XD'],
    buttons: [
      { type: 'quick_reply', text: "I'm in" },
      { type: 'quick_reply', text: "Can't make it" },
    ],
    footer: 'Reply STOP to stop plan messages.',
  },
  vote_reminder: {
    name: 'vote_reminder',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: false,
    body: 'So far {{1}} of {{2}} have voted on the {{3}} plan. Polls close at {{4}}, so add your vote now.',
    params: ['votes so far', 'people in', 'occasion', 'deadline time'],
    example: ['3', '5', 'Dinner', '6pm'],
    buttons: [
      { type: 'quick_reply', text: 'Vote now' },
      { type: 'quick_reply', text: "Can't make it" },
    ],
  },
  its_on: {
    name: 'its_on',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: true,
    body: "It's on: {{1}} won the vote. See you {{2}} at {{3}}. Updates for this plan will come here.",
    params: ['place name', 'day', 'time'],
    example: ['Saffron Yard', 'Fri 4 Dec', '8pm'],
    buttons: [{ type: 'quick_reply', text: "Can't make it" }],
  },
  venue_booking_request: {
    name: 'venue_booking_request',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body:
      "Hello, this is Tilly, Tonightly's booking assistant (AI), writing for a guest. " +
      'Could you take a table for {{1}} on {{2}} at {{3}}? Times from {{4}} also work. Guest name: {{5}}. ' +
      'Please tap a reply below.',
    params: ['party size', 'day', 'time', 'acceptable window', 'guest first name'],
    example: ['6', 'Fri 4 Dec', '8pm', '7:30pm to 9pm', 'Wanjiru'],
    buttons: [
      { type: 'quick_reply', text: 'Yes' },
      { type: 'quick_reply', text: 'No' },
      { type: 'quick_reply', text: 'Suggest another time' },
    ],
    footer: 'Reply STOP to stop booking requests.',
  },
  venue_booking_followup: {
    name: 'venue_booking_followup',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body:
      "Hello again, this is Tilly, Tonightly's booking assistant (AI). Just checking on the table for {{1}} on {{2}} at {{3}} " +
      'for {{4}}. Can you take it?',
    params: ['party size', 'day', 'time', 'guest first name'],
    example: ['6', 'Fri 4 Dec', '8pm', 'Wanjiru'],
    buttons: [
      { type: 'quick_reply', text: 'Yes' },
      { type: 'quick_reply', text: 'No' },
      { type: 'quick_reply', text: 'Suggest another time' },
    ],
    footer: 'Reply STOP to stop booking requests.',
  },
  venue_booking_closed: {
    name: 'venue_booking_closed',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body:
      "Hello, this is Tilly, Tonightly's booking assistant (AI). The guest no longer needs the table for {{1}} on {{2}} at {{3}}. " +
      'Thank you, no reply is needed.',
    params: ['party size', 'day', 'time'],
    example: ['6', 'Fri 4 Dec', '8pm'],
    footer: 'Reply STOP to stop booking requests.',
  },
  booking_confirmed: {
    name: 'booking_confirmed',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: true,
    header: "You're booked",
    body: 'Your table at {{1}} is set: {{2}} at {{3}}, table for {{4}}. Booking code {{5}}. Tilly will remind you before you go.',
    params: ['place name', 'day', 'time', 'party size', 'booking code'],
    example: ['Saffron Yard', 'Fri 4 Dec', '8pm', '6', 'TNL-48K2'],
    buttons: [{ type: 'quick_reply', text: "Can't make it" }],
  },
  booking_declined: {
    name: 'booking_declined',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: true,
    body: "Sorry, {{1}} couldn't take the table on {{2}}. You haven't been charged. Tilly has new options in your plan: {{3}} and will book once you pick.",
    params: ['place name', 'day', 'plan link'],
    example: ['Saffron Yard', 'Fri 4 Dec', 'https://tonightly.example/p/K7Q2XD'],
  },
  booking_counter_offer: {
    name: 'booking_counter_offer',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: true,
    body: 'Update from Tilly: {{1}} is full at {{2}} but can do {{3}} on {{4}}. Should Tilly take that time?',
    params: ['place name', 'requested time', 'offered time', 'day'],
    example: ['Saffron Yard', '8pm', '9:30pm', 'Fri 4 Dec'],
    buttons: [
      { type: 'quick_reply', text: 'Take it' },
      { type: 'quick_reply', text: 'Find another' },
    ],
  },
  plan_reminder: {
    name: 'plan_reminder',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: true,
    body: 'Reminder: {{1}} at {{2}}, {{3}}. Directions: {{4}} See you there.',
    params: ['place name', 'time', 'day', 'directions link'],
    example: ['Saffron Yard', '8pm', 'Fri 4 Dec', 'https://tonightly.example/d/abc'],
    buttons: [
      { type: 'quick_reply', text: 'Running late' },
      { type: 'quick_reply', text: "Can't make it" },
    ],
  },
  square_up_request: {
    name: 'square_up_request',
    category: 'utility',
    language: 'en',
    audience: 'member',
    needs: 'wa_plan_updates',
    essential: false,
    body:
      'Time to square up for {{1}}. Your share is {{2}}, paid to {{3}}. See the split: {{4}} ' +
      'Pay from your own M-Pesa when ready. Tonightly never asks for your PIN.',
    params: ['plan name', 'amount with currency', 'payee first name', 'split link'],
    example: ['Friday dinner', 'KSh 1,850', 'Brian', 'https://tonightly.example/s/abc'],
  },
  take_prompt: {
    name: 'take_prompt',
    category: 'marketing',
    language: 'en',
    audience: 'member',
    needs: 'wa_marketing',
    essential: false,
    body: 'How was {{1}} last night? Write a quick take and help your crew pick next time: {{2}} Thanks for going out with Tonightly.',
    params: ['place name', 'take link'],
    example: ['Saffron Yard', 'https://tonightly.example/t/abc'],
    footer: 'Reply STOP to opt out.',
  },
  /**
   * Thursday weekend ideas (founder decision #14, 30 Nov 2026). Marketing: only for people with the
   * marketing consent. services/notify sends it only while app_config `notify.thursday_whatsapp` is
   * on, which stays off until Meta approves this template.
   */
  weekend_ideas: {
    name: 'weekend_ideas',
    category: 'marketing',
    language: 'en',
    audience: 'member',
    needs: 'wa_marketing',
    essential: false,
    body: 'Ideas for Saturday with {{1}}: {{2}}. Start a plan with your crew here: {{3}} Have a good weekend.',
    params: ['crew name', 'idea names', 'ideas link'],
    example: ['Friday Crew', 'Hornbill Taproom, Salsa night, Saffron Yard', 'https://tonightly.example/app/crew/abc/new-plan'],
    footer: 'Reply STOP to opt out.',
  },
};

export class TemplateError extends Error {}

/**
 * What kind of value each variable is, from its description in `params`. Every value is checked
 * against its kind before it is sent, so a name, place or link from another service (or typed by
 * a user) cannot carry a link, a phone number, formatting or extra instructions into a message.
 */
export type ParamKind = 'link' | 'name' | 'label' | 'amount' | 'count' | 'day' | 'time' | 'window' | 'code';

export function paramKind(label: string): ParamKind {
  if (/link/.test(label)) return 'link';
  if (/first name/.test(label)) return 'name';
  if (/amount/.test(label)) return 'amount';
  if (/party size|votes so far|people in/.test(label)) return 'count';
  if (/window/.test(label)) return 'window';
  if (/code/.test(label)) return 'code';
  if (/time/.test(label)) return 'time';
  if (label === 'day') return 'day';
  return 'label';
}

export function paramKinds(name: TemplateName): ParamKind[] {
  return TEMPLATES[name].params.map(paramKind);
}

const PHONE_OR_LONG_NUMBER = /\d(?:[\s.\-()]*\d){6,}/;
const LOOKS_LIKE_LINK = /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ke|io|co|me|app|ly|link|example)\b/i;

const KIND_RULES: Record<ParamKind, { max: number; pattern: RegExp }> = {
  link: { max: 200, pattern: /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._~%!$&'()*+,;=:@/-]*)?(?:\?[A-Za-z0-9._~%!$&'()*+,;=:@/?-]*)?$/ },
  name: { max: 30, pattern: /^\p{L}[\p{L}' .-]*$/u },
  label: { max: 60, pattern: /^[\p{L}\p{N}][\p{L}\p{N} '&.,()-]*$/u },
  amount: { max: 20, pattern: /^KSh \d{1,3}(,\d{3})*(\.\d{2})?$/ },
  count: { max: 3, pattern: /^\d{1,3}$/ },
  day: { max: 12, pattern: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}$/ },
  time: { max: 7, pattern: /^\d{1,2}(:\d{2})?(am|pm)$/ },
  window: { max: 40, pattern: /^[A-Za-z0-9 :,–-]+$/ },
  code: { max: 12, pattern: /^TNL-[A-Z0-9]{4,8}$/ },
};

export function checkParam(kind: ParamKind, value: string): string | null {
  const rule = KIND_RULES[kind];
  if ([...value].length > rule.max) return `longer than ${rule.max} characters`;
  if (!rule.pattern.test(value)) return `not a valid ${kind}`;
  if (kind === 'link') {
    try {
      if (new URL(value).protocol !== 'https:') return 'not an https link';
    } catch {
      return 'not a link';
    }
    return null;
  }
  if ((kind === 'name' || kind === 'label' || kind === 'window') && LOOKS_LIKE_LINK.test(value)) return 'contains a link';
  if ((kind === 'name' || kind === 'label') && PHONE_OR_LONG_NUMBER.test(value)) return 'contains a phone number';
  return null;
}

/** Fills {{n}} with values, for previews, logs and the simulator. */
export function renderTemplate(name: TemplateName, vars: string[]): string {
  const t = TEMPLATES[name];
  if (!t) throw new TemplateError(`unknown template ${name}`);
  if (vars.length !== t.params.length) throw new TemplateError(`${name} needs ${t.params.length} values, got ${vars.length}`);
  vars.forEach((v, i) => {
    if (!v || !v.trim()) throw new TemplateError(`${name}: value ${i + 1} (${t.params[i]}) is empty`);
    if (/[\n\t]| {5,}/.test(v)) throw new TemplateError(`${name}: value ${i + 1} has a new line, tab or more than 4 spaces`);
    const why = checkParam(paramKind(t.params[i]!), v);
    if (why) throw new TemplateError(`${name}: value ${i + 1} (${t.params[i]}) ${why}`);
  });
  const body = t.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => vars[Number(n) - 1] ?? '');
  return [t.header, body, t.footer].filter(Boolean).join('\n');
}

/** Cloud API "components" for a template send. */
export function templateComponents(name: TemplateName, vars: string[], buttonPayloads: string[] = [], urlSuffixes: string[] = []): unknown[] {
  const t = TEMPLATES[name];
  renderTemplate(name, vars); // validates values
  const components: unknown[] = [{ type: 'body', parameters: vars.map((text) => ({ type: 'text', text })) }];
  const quick = (t.buttons ?? []).map((b, index) => ({ b, index })).filter((x) => x.b.type === 'quick_reply');
  const urls = (t.buttons ?? []).map((b, index) => ({ b, index })).filter((x) => x.b.type === 'url');
  if (buttonPayloads.length !== quick.length) throw new TemplateError(`${name} needs ${quick.length} button payloads, got ${buttonPayloads.length}`);
  quick.forEach(({ index }, i) =>
    components.push({ type: 'button', sub_type: 'quick_reply', index: String(index), parameters: [{ type: 'payload', payload: buttonPayloads[i] }] }),
  );
  urls.forEach(({ index }, i) =>
    components.push({ type: 'button', sub_type: 'url', index: String(index), parameters: [{ type: 'text', text: urlSuffixes[i] ?? '' }] }),
  );
  return components;
}

/** The JSON body for Meta's "create message template" API, for the founder's set-up script. */
export function templateSubmission(t: TemplateDef): unknown {
  const components: unknown[] = [];
  if (t.header) components.push({ type: 'HEADER', format: 'TEXT', text: t.header });
  components.push({ type: 'BODY', text: t.body, example: { body_text: [t.example] } });
  if (t.footer) components.push({ type: 'FOOTER', text: t.footer });
  if (t.buttons?.length) {
    components.push({
      type: 'BUTTONS',
      buttons: t.buttons.map((b) => (b.type === 'url' ? { type: 'URL', text: b.text, url: `${b.url}{{1}}` } : { type: 'QUICK_REPLY', text: b.text })),
    });
  }
  return { name: t.name, language: t.language, category: t.category.toUpperCase(), components };
}
