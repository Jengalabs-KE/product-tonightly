import { renderTemplate, TEMPLATES, type TemplateDef, type TemplateName, templateSubmission } from './catalogue.js';

/**
 * The template pack for Meta review (B22). Why each template is the category it is, in Meta's
 * words: utility = "a specific, agreed-upon request or transaction" the person started or joined
 * (a plan they are in, a booking they asked for); marketing = anything that invites engagement
 * the person did not ask for. Meta can re-classify; the cost meter re-prices from status webhooks.
 */
export const WHY: Record<TemplateName, string> = {
  plan_invite: 'Utility: goes only to an app member who turned on WhatsApp updates and is already in this plan (joined, or added by a crew friend and accepted in the app). It is about that one plan. First invites to people not on Tonightly go from the organiser\'s own WhatsApp, not this template.',
  vote_reminder: 'Utility: an update on a plan the person joined (votes close soon). Only to members who have not voted.',
  its_on: 'Utility: the result of a plan the person voted in.',
  venue_booking_request: 'Utility: a booking request to a venue that opted in to receive them (venue page or recorded call). Says it is from an AI assistant.',
  venue_booking_followup: 'Utility: one follow-up on the same request after 20 or 30 minutes with no answer.',
  venue_booking_closed: 'Utility: tells a venue that never answered that the request is closed, so it does not hold a table.',
  booking_confirmed: 'Utility: confirmation of a booking the group asked for.',
  booking_declined: 'Utility: the venue said no to the group\'s booking; no charge.',
  booking_counter_offer: 'Utility: the venue offered another time for the booking; the organiser decides.',
  plan_reminder: 'Utility: reminder on the day of a plan the person is going to, with directions.',
  square_up_request: 'Utility: the person\'s share of a bill from a plan they went on. No payment link to us; they pay a friend from their own M-Pesa.',
  take_prompt: 'Marketing: asks for a review. Goes only to people who said yes to marketing messages. Not used in the closed beta.',
  weekend_ideas: 'Marketing: weekend ideas the person did not ask for on that day. Goes only to people who said yes to marketing messages and to ideas on WhatsApp. Sent from the same number as bookings, so a block or low quality rating would hit bookings too (risk accepted by the founder; a separate number or category if Meta allows).',
};

/** Who receives it and when, in plain words. */
export const WHEN: Record<TemplateName, string> = {
  plan_invite: 'A plan member with WhatsApp updates on, once, so they can vote from WhatsApp.',
  vote_reminder: 'Members who have not voted, before the vote closes (at most once an hour).',
  its_on: 'Everyone still in, when the plan locks.',
  venue_booking_request: 'An opted-in venue, after the organiser taps Send request (09:00 to 21:00 only).',
  venue_booking_followup: 'The same venue, once, if it has not answered.',
  venue_booking_closed: 'The same venue, once, when we stop waiting (45 minutes, no answer).',
  booking_confirmed: 'Everyone still in, when the venue taps Yes.',
  booking_declined: 'Everyone still in, when the venue says no.',
  booking_counter_offer: 'The organiser only, when the venue offers another time.',
  plan_reminder: 'Everyone still in, on the day, before the plan.',
  square_up_request: 'One member, after the night, when the organiser asks for shares.',
  take_prompt: 'One member with marketing consent, the day after.',
  weekend_ideas: 'One member with marketing consent and ideas on WhatsApp, Thursday 16:00, at most once a week, inside the 1-a-day and 5-a-week limit for ideas.',
};

const buttons = (t: TemplateDef) => (t.buttons?.length ? t.buttons.map((b) => b.text).join(' · ') : 'none');

export function packJson(): string {
  return JSON.stringify(Object.values(TEMPLATES).map(templateSubmission), null, 2) + '\n';
}

export function packMarkdown(): string {
  const all = Object.values(TEMPLATES);
  const lines: string[] = [
    '# WhatsApp template pack for Meta review',
    '',
    'Generated from `src/templates/catalogue.ts` by `pnpm templates:pack`. Do not edit by hand.',
    '',
    `${all.length} templates, all English (\`en\`): ${all.filter((t) => t.category === 'utility').length} utility, ${all.filter((t) => t.category === 'marketing').length} marketing.`,
    'Submit them in WhatsApp Manager > Message templates, or send each body in `templates.json` to',
    '`POST /{WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates`. Then mark each one approved in the admin',
    "tools (`PUT /staff/whatsapp/templates/:name`), so the sender lets it out. Nothing is sent from a",
    'template that is not marked approved.',
    '',
    '| Name | Category | Goes to | Buttons |',
    '| --- | --- | --- | --- |',
    ...all.map((t) => `| \`${t.name}\` | ${t.category} | ${t.audience} | ${buttons(t)} |`),
    '',
  ];
  for (const t of all) {
    lines.push(
      `## \`${t.name}\``,
      '',
      `- **Category:** ${t.category}. ${WHY[t.name].replace(/^(Utility|Marketing): /, "")}`,
      `- **When:** ${WHEN[t.name]}`,
      `- **Consent needed:** \`${t.needs}\`.`,
      `- **Variables:** ${t.params.map((p, i) => `{{${i + 1}}} ${p}`).join('; ')}.`,
      `- **Buttons:** ${buttons(t)}.`,
      '',
      'Wording as submitted:',
      '',
      '```text',
      [t.header, t.body, t.footer].filter(Boolean).join('\n'),
      '```',
      '',
      'Sample (made-up values, also in the submission as the example):',
      '',
      '```text',
      renderTemplate(t.name, t.example),
      '```',
      '',
    );
  }
  return lines.join('\n');
}
