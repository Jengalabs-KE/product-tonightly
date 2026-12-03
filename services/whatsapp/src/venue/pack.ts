import {
  NEW_VENUE_TEMPLATE_NAMES,
  renderVenueTemplate,
  VENUE_TEMPLATES,
  VENUE_WHEN,
  VENUE_WHY,
  type VenueTemplateName,
  venueTemplateSubmission,
} from './templates.js';

/**
 * The venue template pack for Meta review, as files only (nothing is submitted from here).
 *   meta/venue-templates.json  one "create message template" body for each NEW template
 *   meta/VENUE-TEMPLATES.md    all four venue templates in plain English
 * `venue_booking_request` is already in meta/templates.json; submitting it again would only fail
 * with "name already exists", so it is listed in the markdown but not in the JSON.
 * Regenerate with:  pnpm exec tsx src/venue/write-pack.ts   (a test fails if the files are stale).
 */
const NAMES = Object.keys(VENUE_TEMPLATES) as VenueTemplateName[];
const buttons = (n: VenueTemplateName) => VENUE_TEMPLATES[n].buttons?.map((b) => b.text).join(' · ') ?? 'none';

export function venuePackJson(): string {
  return JSON.stringify(NEW_VENUE_TEMPLATE_NAMES.map(venueTemplateSubmission), null, 2) + '\n';
}

export function venuePackMarkdown(): string {
  const lines: string[] = [
    '# Venue templates for Meta review',
    '',
    'Generated from `src/venue/templates.ts` by `src/venue/write-pack.ts`. Do not edit by hand.',
    '',
    'The four messages a venue gets about one booking. All English (`en`), all utility. Each says it',
    'comes from an AI assistant and how to STOP. Nothing here is submitted or sent: the founder submits',
    'them in WhatsApp Manager once the Meta account exists (`GO-LIVE.md`).',
    '',
    `Submit the ${NEW_VENUE_TEMPLATE_NAMES.length} new ones from \`venue-templates.json\` (one body each, \`POST /{WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates\`).`,
    '`venue_booking_request` is already in `templates.json`; do not submit it twice.',
    '',
    'Meta limits kept (a test checks each): body 1024 characters at most; footer 60; button text 25;',
    'variables numbered in order, never first or last in the body, never side by side; at least three',
    'fixed words per variable; an example for every variable; no promotion in a utility template.',
    '',
    '| Name | New | Buttons | Variables |',
    '| --- | --- | --- | --- |',
    ...NAMES.map((n) => `| \`${n}\` | ${(NEW_VENUE_TEMPLATE_NAMES as readonly string[]).includes(n) ? 'yes' : 'no, in templates.json'} | ${buttons(n)} | ${VENUE_TEMPLATES[n].params.length} |`),
    '',
  ];
  for (const n of NAMES) {
    const t = VENUE_TEMPLATES[n];
    lines.push(
      `## \`${n}\``,
      '',
      `- **Category:** ${t.category}. ${VENUE_WHY[n].replace(/^Utility: (.)/, (_m, c: string) => c.toUpperCase())}`,
      `- **When:** ${VENUE_WHEN[n]}`,
      `- **Consent needed:** \`${t.needs}\` (the venue's opt-in, confirmed by the desk).`,
      `- **Variables:** ${t.params.map((p, i) => `{{${i + 1}}} ${p}`).join('; ')}.`,
      `- **Buttons:** ${buttons(n)}.`,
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
      renderVenueTemplate(n, t.example),
      '```',
      '',
    );
  }
  return lines.join('\n');
}
