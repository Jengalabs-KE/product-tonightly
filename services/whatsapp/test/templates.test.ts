import { describe, expect, it } from 'vitest';
import { renderTemplate, TEMPLATES, templateComponents, templateSubmission, TemplateError } from '../src/templates/catalogue.js';
import { copy } from '../src/templates/copy.js';

const all = Object.values(TEMPLATES);

describe('template catalogue', () => {
  it('has every template the brief lists', () => {
    for (const n of ['plan_invite', 'vote_reminder', 'its_on', 'venue_booking_request', 'booking_confirmed', 'booking_declined', 'plan_reminder', 'square_up_request', 'take_prompt']) {
      expect(TEMPLATES).toHaveProperty(n);
    }
  });
  it('has both utility and marketing categories', () => {
    expect(new Set(all.map((t) => t.category))).toEqual(new Set(['utility', 'marketing']));
  });
  it.each(all.map((t) => [t.name, t] as const))('%s follows Meta template rules', (_, t) => {
    const nums = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    expect(nums).toEqual(nums.map((_, i) => i + 1)); // numbered in order, no repeats
    expect(nums.length).toBe(t.params.length);
    expect(t.example.length).toBe(t.params.length);
    expect(t.body.trimStart().startsWith('{{')).toBe(false);
    expect(/\{\{\d+\}\}[\s.!?]*$/.test(t.body)).toBe(false);
    expect(/\}\}\s*\{\{/.test(t.body)).toBe(false);
    expect(t.body.length).toBeLessThanOrEqual(1024);
    if (t.header) expect(t.header.length).toBeLessThanOrEqual(60);
    if (t.footer) expect(t.footer.length).toBeLessThanOrEqual(60);
    for (const b of t.buttons ?? []) expect(b.text.length).toBeLessThanOrEqual(25);
    expect(t.name).toMatch(/^[a-z0-9_]+$/);
    expect(() => renderTemplate(t.name, t.example)).not.toThrow();
  });
  it('venue templates say the message is from an AI assistant and offer STOP', () => {
    for (const t of all.filter((t) => t.audience === 'venue')) {
      expect(t.body).toMatch(/\(AI\)/);
      expect(t.footer).toMatch(/STOP/);
      expect(t.needs).toBe('venue_booking_requests');
    }
  });
  it('venue booking request has Yes / No / Suggest another time buttons', () => {
    expect(TEMPLATES.venue_booking_request.buttons?.map((b) => b.text)).toEqual(['Yes', 'No', 'Suggest another time']);
  });
  it('marketing templates need marketing consent and utility ones do not', () => {
    for (const t of all) expect(t.needs === 'wa_marketing').toBe(t.category === 'marketing');
  });
  it('utility templates do not promote (no offers, discounts or deals)', () => {
    for (const t of all.filter((t) => t.category === 'utility')) expect(t.body).not.toMatch(/\b(offer|discount|deal|promo|% off|free drink)/i);
  });
  it('no copy anywhere names an AI vendor or model', () => {
    const texts = [
      ...all.flatMap((t) => [t.body, t.header ?? '', t.footer ?? '', ...(t.buttons ?? []).map((b) => b.text)]),
      ...Object.values(copy).map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)('A', 'B', 'C', 'D', 'E') : v)),
    ];
    for (const s of texts) expect(s).not.toMatch(/claude|anthropic|openai|chatgpt|gpt|gemini|llm|language model/i);
  });
  it('money copy says we never take payment or the PIN', () => {
    expect(TEMPLATES.square_up_request.body).toMatch(/never asks for your PIN/);
  });
});

describe('rendering and API components', () => {
  it('renders an example', () => {
    expect(renderTemplate('its_on', ['Saffron Yard', 'Fri 4 Dec', '8pm'])).toBe(
      "It's on: Saffron Yard won the vote. See you Fri 4 Dec at 8pm. Tilly is sorting the booking and will message you here.",
    );
  });
  it('refuses wrong counts, empty values and new lines', () => {
    expect(() => renderTemplate('its_on', ['a', 'b'])).toThrow(TemplateError);
    expect(() => renderTemplate('its_on', ['a', ' ', 'c'])).toThrow(TemplateError);
    expect(() => renderTemplate('its_on', ['a', 'b\nc', 'd'])).toThrow(TemplateError);
  });
  it('builds body and quick-reply components', () => {
    const c = templateComponents('venue_booking_request', TEMPLATES.venue_booking_request.example, ['v1:bk:b1:yes', 'v1:bk:b1:no', 'v1:bk:b1:alt']);
    expect(c[0]).toMatchObject({ type: 'body', parameters: [{ type: 'text', text: '6' }, {}, {}, {}, {}] });
    expect(c[3]).toEqual({ type: 'button', sub_type: 'quick_reply', index: '2', parameters: [{ type: 'payload', payload: 'v1:bk:b1:alt' }] });
  });
  it('needs one payload per quick-reply button', () => {
    expect(() => templateComponents('its_on', ['a', 'b', 'c'], [])).toThrow(TemplateError);
  });
  it('produces a submission body for Meta review', () => {
    expect(templateSubmission(TEMPLATES.booking_confirmed)).toMatchObject({ name: 'booking_confirmed', category: 'UTILITY', language: 'en' });
    expect(templateSubmission(TEMPLATES.take_prompt)).toMatchObject({ category: 'MARKETING' });
  });
});
