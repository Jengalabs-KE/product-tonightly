import { describe, expect, it } from 'vitest';
import { containsPII, redactPII, scrubNames } from '../src/guardrails/pii.js';

// Every number here is made up (the +254 000 range and 07 00 000 000 style); no real person's number.
const NUMBERS = [
  '0700000000',
  '0700 000 000',
  '0700-000-000',
  '0700.000.000',
  '07 00 000 000',
  '0700 00 00 00',
  '(0700) 000 000',
  '(0700) 000-000',
  '0100000000',
  '0100 000 000',
  '01 00 000 000',
  '+254700000000',
  '+254 700 000 000',
  '+254-700-000-000',
  '+254.700.000.000',
  '+254 (0)700 000 000',
  '+254 (700) 000 000',
  '254700000000',
  '254 700 000 000',
  '254-700-000-000',
  '254100000000',
  '+254 100 000 000',
  '700 000 000',
  '+44 20 7946 0000',
  '+1 202 555 0100',
];

describe('redactPII: phone numbers the way Kenyans write them', () => {
  for (const n of NUMBERS) {
    it(`redacts ${n}`, () => {
      expect(redactPII(`call me on ${n} tonight`)).toBe('call me on [phone] tonight');
      expect(redactPII(`${n}`)).toBe('[phone]');
      expect(redactPII(`my number: ${n}.`)).toBe('my number: [phone].');
    });
  }

  it('keeps what follows a number', () => {
    expect(redactPII('0700 000 000 for 2 people')).toBe('[phone] for 2 people');
    expect(redactPII('text 0700 000 000, then 8pm')).toBe('text [phone], then 8pm');
  });
});

describe('redactPII: leaves prices, times, dates and tills alone', () => {
  const KEEP = [
    'under KES 1,500 each',
    'budget 2000 for 4 people',
    'KSh 12,500 total',
    '1500 2000 2500',
    'tonight at 19:30 or 7:30pm',
    'Saturday 12 December 2026 at 19:00',
    '12/12/2026 at 7pm',
    '12-12-2026',
    '01 12 2026 19:00',
    '2026-12-08T19:00:00+03:00',
    'till number 123456',
    'paybill 247247 account 1234567',
    'pay to till 5 200 300',
    'table 12, seat 7',
    'a 10 minute walk, 500 m away',
    'entry from KES 1 000 000',
    'parklands 0.5 km, 1.5k budget',
    'open 0700 to 2200 daily',
    'order 4521-7788',
    'about 700 000 people came',
    '07:00 - 22:00',
  ];
  for (const t of KEEP) {
    it(`keeps "${t}"`, () => {
      expect(redactPII(t)).toBe(t);
      expect(containsPII(t)).toBe(false);
    });
  }
});

describe('redactPII: emails and M-Pesa codes', () => {
  it('redacts an email anywhere', () => {
    expect(redactPII('mail test.user+tag@example.co.ke please')).toBe('mail [email] please');
  });

  it('redacts an M-Pesa code before or after the payment word', () => {
    expect(redactPII('QGH7XYZ123 Confirmed. Ksh500 sent')).toBe('[mpesa-code] Confirmed. Ksh500 sent');
    expect(redactPII('M-Pesa code QGH7XYZ123, thanks')).toBe('M-Pesa code [mpesa-code], thanks');
    expect(redactPII('mpesa ref qgh7xyz123')).toBe('mpesa ref [mpesa-code]');
  });

  it('redacts a bare code that is plainly one, without a payment word', () => {
    expect(redactPII('here is QGH7XYZ123')).toBe('here is [mpesa-code]');
  });

  it('keeps ordinary words even when a payment word is near', () => {
    expect(redactPII('best restaurant, booking confirmed')).toBe('best restaurant, booking confirmed');
    expect(redactPII('RESTAURANT paid')).toBe('RESTAURANT paid');
    expect(redactPII('Table CONFIRMED for 4')).toBe('Table CONFIRMED for 4');
  });
});

describe('scrubNames', () => {
  it('takes a known name out, in any case, as a whole word only', () => {
    expect(scrubNames('Thanks Zuzu, zuzu is fine; Zuzubu too', ['Zuzu'])).toBe('Thanks [name], [name] is fine; Zuzubu too');
  });
  it('ignores empty and one-letter names', () => {
    expect(scrubNames('a b c', ['', 'a', undefined])).toBe('a b c');
  });
  it('is safe with regex characters in a name', () => {
    expect(scrubNames('hello D.J. (the) host', ['D.J.', '(the)'])).toBe('hello [name] [name] host');
  });
});
