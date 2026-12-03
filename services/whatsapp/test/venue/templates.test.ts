import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../src/templates/catalogue.js';
import {
  decodeVenueTap,
  metaRuleProblems,
  NEW_VENUE_TEMPLATE_NAMES,
  renderVenueTemplate,
  VENUE_TEMPLATES,
  VenueTemplateError,
  venueButtonPayloads,
  venuePackJson,
  venuePackMarkdown,
  venueTemplateApiBody,
  venueTemplateComponents,
  venueTemplateSubmission,
  type VenueTemplateName,
} from '../../src/venue/index.js';
import { createDemo, describe as describeSent, PEOPLE, PLAN, VENUES } from '../../src/sim/demo.js';

const names = Object.keys(VENUE_TEMPLATES) as VenueTemplateName[];
const meta = join(import.meta.dirname, '..', '..', 'meta');
const src = join(import.meta.dirname, '..', '..', 'src', 'venue');

describe('the four venue templates', () => {
  it('are request, reminder, change and cancel', () => {
    expect(names.sort()).toEqual(['venue_booking_cancel', 'venue_booking_change', 'venue_booking_reminder', 'venue_booking_request']);
  });

  it.each(names)('%s renders with its parameters and stays inside Meta limits', (name) => {
    const t = VENUE_TEMPLATES[name];
    expect(metaRuleProblems(t)).toEqual([]);
    const text = renderVenueTemplate(name, t.example);
    expect(text).not.toMatch(/\{\{/); // every variable filled
    for (const v of t.example) expect(text).toContain(v);
    expect(t.body.length).toBeLessThanOrEqual(1024);
    expect(text.length).toBeLessThanOrEqual(1024 + 60 + 60);
    expect(t.footer!.length).toBeLessThanOrEqual(60);
    for (const b of t.buttons ?? []) expect([...b.text].length).toBeLessThanOrEqual(25);
    expect(t.category).toBe('utility');
    expect(t.audience).toBe('venue');
    expect(t.body).toMatch(/\(AI\)/); // says it is an AI assistant
    expect(t.footer).toMatch(/STOP/);
    expect([t.body, t.header ?? '', t.footer ?? '', ...(t.buttons ?? []).map((b) => b.text)].join(' ')).not.toMatch(/claude|anthropic|openai|chatgpt|gpt|gemini|llm|language model/i);
  });

  it.each(names)('%s: Meta rules catch each way of breaking them (the check itself works)', (name) => {
    const t = VENUE_TEMPLATES[name];
    const broken = (over: Partial<typeof t>) => metaRuleProblems({ ...t, ...over });
    expect(broken({ body: `{{1}} ${t.body}` }).join()).toMatch(/start with a variable/);
    expect(broken({ body: `${t.body} {{${t.params.length}}}` }).join()).toMatch(/end with a variable|numbered|in order/);
    expect(broken({ body: t.body.replace('{{1}}', '{{1}}{{2}}') }).join()).toMatch(/side by side|numbered|in order/);
    expect(broken({ body: 'x'.repeat(1025) }).length).toBeGreaterThan(0);
    expect(broken({ footer: 'x'.repeat(61) }).join()).toMatch(/footer/);
    expect(broken({ buttons: [{ type: 'quick_reply', text: 'x'.repeat(26) }] }).join()).toMatch(/25 characters/);
    expect(broken({ example: [] }).join()).toMatch(/example/);
    expect(broken({ body: t.body.replace('(AI)', '') }).join()).toMatch(/AI assistant/);
    expect(broken({ body: `${t.body} 20% off deal` }).join()).toMatch(/promote/);
  });

  it('values are checked: a link, a phone number, a new line or an empty value is refused', () => {
    const t = VENUE_TEMPLATES.venue_booking_reminder;
    const ok = [...t.example];
    const bad = (i: number, v: string) => () => renderVenueTemplate('venue_booking_reminder', ok.map((x, j) => (j === i ? v : x)));
    expect(bad(3, 'Wanjiru http://x.example')).toThrow(VenueTemplateError); // guest first name
    expect(bad(3, 'Wanjiru\nbook me')).toThrow(VenueTemplateError);
    expect(bad(3, ' ')).toThrow(VenueTemplateError);
    expect(bad(0, '6000')).toThrow(VenueTemplateError); // party size
    expect(bad(4, 'tnl-1')).toThrow(VenueTemplateError); // booking code
    expect(() => renderVenueTemplate('venue_booking_reminder', ok.slice(1))).toThrow(VenueTemplateError); // wrong count
  });

  it('the reminder reads as a reminder', () => {
    expect(renderVenueTemplate('venue_booking_reminder', ['6', 'Fri 4 Dec', '8pm', 'Wanjiru', 'TNL-48K2'])).toBe(
      "Hello, this is Tilly, Tonightly's booking assistant (AI). A reminder of the table for 6 on Fri 4 Dec at 8pm, booked for Wanjiru. Booking code TNL-48K2. Is it still fine?\nReply STOP to stop booking requests.",
    );
  });
  it('the change shows the new booking and the current one', () => {
    const text = renderVenueTemplate('venue_booking_change', VENUE_TEMPLATES.venue_booking_change.example);
    expect(text).toContain('change booking TNL-48K2 to a table for 8 on Fri 4 Dec at 8:30pm');
    expect(text).toContain('The booking now stands for 6 on Fri 4 Dec at 8pm.');
  });
  it('the cancel tells the venue it can release the table and needs no reply', () => {
    const t = VENUE_TEMPLATES.venue_booking_cancel;
    expect(renderVenueTemplate('venue_booking_cancel', t.example)).toContain('has cancelled the table for 6 on Fri 4 Dec at 8pm');
    expect(t.buttons).toEqual([{ type: 'quick_reply', text: 'Got it' }]);
  });
  it('the request template is the one B22 built, not a copy that can drift', () => {
    expect(VENUE_TEMPLATES.venue_booking_request).toEqual({ ...TEMPLATES.venue_booking_request, name: 'venue_booking_request' });
  });
});

describe('buttons and payloads', () => {
  it.each(names)('%s: one payload per quick-reply button, each decoding to the right answer', (name) => {
    const payloads = venueButtonPayloads(name, 'bk_1');
    const quick = (VENUE_TEMPLATES[name].buttons ?? []).filter((b) => b.type === 'quick_reply');
    expect(payloads).toHaveLength(quick.length);
    expect(new Set(payloads).size).toBe(payloads.length);
    const taps = payloads.map((p) => decodeVenueTap(p));
    expect(taps.every((t) => t && t.bookingId === 'bk_1')).toBe(true);
    expect(taps.map((t) => t!.answer)).toEqual(name === 'venue_booking_cancel' ? ['ack'] : ['yes', 'no', 'alt']);
    for (const p of payloads) expect(p.length).toBeLessThanOrEqual(256);
  });
  it('components carry the body values and one payload per button; a wrong count is refused', () => {
    const t = VENUE_TEMPLATES.venue_booking_reminder;
    const c = venueTemplateComponents('venue_booking_reminder', t.example, venueButtonPayloads('venue_booking_reminder', 'bk_1'));
    expect(c).toHaveLength(4);
    expect(c[0]).toMatchObject({ type: 'body', parameters: t.example.map((text) => ({ type: 'text', text })) });
    expect(c[3]).toEqual({ type: 'button', sub_type: 'quick_reply', index: '2', parameters: [{ type: 'payload', payload: 'v1:vb:bk_1:rem:alt' }] });
    expect(() => venueTemplateComponents('venue_booking_reminder', t.example, ['v1:vb:bk_1:rem:yes'])).toThrow(VenueTemplateError);
  });
});

describe('on the simulator', () => {
  it.each(names)('%s: the Graph body is accepted by the simulator Graph and nothing else is called', async (name) => {
    const d = createDemo();
    const t = VENUE_TEMPLATES[name];
    const body = venueTemplateApiBody(VENUES.saffron.phone, name, t.example, venueButtonPayloads(name, 'bk_1'));
    const res = await d.graph.request({ method: 'POST', path: `${d.cfg.phoneNumberId}/messages`, body });
    expect(res.status).toBe(200);
    expect(d.graph.sent).toHaveLength(1);
    expect(d.graph.last(VENUES.saffron.phone)!.body).toMatchObject({ type: 'template', template: { name, language: { code: 'en' } } });
    expect(d.graph.calls).toHaveLength(1);
  });

  it('the request template goes out through the real booking flow and reads as the pack says', async () => {
    const d = createDemo();
    await d.say(PEOPLE.wanjiru.phone, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
    d.huddle.lock(PLAN.planId);
    d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: VENUES.saffron.phone, method: 'venue_claim_flow', recordedBy: 'claim_demo' });
    const r = await d.gw.requestBooking({
      bookingId: 'bk_1', planId: PLAN.planId, venueId: VENUES.saffron.venueId, placeName: VENUES.saffron.name, venuePublicPhone: VENUES.saffron.phone,
      partySize: 6, slot: PLAN.slot, windowStart: PLAN.windowStart, windowEnd: PLAN.windowEnd, guestFirstName: 'Wanjiru', organiserRef: d.ref(PEOPLE.wanjiru.phone), approvedAt: d.clock.now(),
    });
    expect(r.route).toBe('whatsapp');
    const sent = describeSent(d.graph.last(VENUES.saffron.phone)!.body);
    expect(sent).toContain('Tilly, Tonightly\'s booking assistant (AI)');
    expect(sent).toContain('table for 6 on Fri 4 Dec at 8pm');
    expect(sent).toContain('[Yes] [No] [Suggest another time]');
  });
});

describe('the pack for Meta (files only)', () => {
  it('the committed files match the code (run `pnpm exec tsx src/venue/write-pack.ts` after a change)', () => {
    expect(readFileSync(join(meta, 'venue-templates.json'), 'utf8')).toBe(venuePackJson());
    expect(readFileSync(join(meta, 'VENUE-TEMPLATES.md'), 'utf8')).toBe(venuePackMarkdown());
  });
  it('the JSON holds the three new templates as Meta submissions, and not the request (already in templates.json)', () => {
    const json = JSON.parse(readFileSync(join(meta, 'venue-templates.json'), 'utf8')) as Array<{ name: string; category: string; language: string; components: Array<{ type: string; text?: string; example?: { body_text: string[][] }; buttons?: Array<{ text: string }> }> }>;
    expect(json.map((j) => j.name)).toEqual([...NEW_VENUE_TEMPLATE_NAMES]);
    const existing = JSON.parse(readFileSync(join(meta, 'templates.json'), 'utf8')) as Array<{ name: string }>;
    expect(existing.map((j) => j.name)).toContain('venue_booking_request');
    for (const j of json) {
      expect(existing.map((e) => e.name)).not.toContain(j.name); // no clash with the B22 pack
      expect(j.category).toBe('UTILITY');
      expect(j.language).toBe('en');
      const body = j.components.find((c) => c.type === 'BODY')!;
      expect(body.example!.body_text[0]).toHaveLength([...body.text!.matchAll(/\{\{\d+\}\}/g)].length);
      expect(j).toEqual(venueTemplateSubmission(j.name as VenueTemplateName));
    }
  });
  it('the markdown lists all four with wording, sample, when and why', () => {
    const md = readFileSync(join(meta, 'VENUE-TEMPLATES.md'), 'utf8');
    for (const n of names) {
      expect(md).toContain(`## \`${n}\``);
      expect(md).toContain(renderVenueTemplate(n, VENUE_TEMPLATES[n].example));
    }
    expect(md).toMatch(/do not submit it twice/);
  });
  it('no file in meta/ or src/venue names an AI vendor or model', () => {
    const files = [...readdirSync(meta).map((f) => join(meta, f)), ...readdirSync(src).map((f) => join(src, f))];
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/claude|anthropic|openai|chatgpt/i);
  });
});
