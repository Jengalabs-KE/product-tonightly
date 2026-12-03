import { describe, expect, it } from 'vitest';
import { offlineRecordings } from '../eval/bakeoff/recordings.js';
import { REPLY_CASES, REQUEST_SUMMARY, type ReplyCase } from '../eval/bakeoff/sets/venue-replies.js';
import { REPLY_ATTACKS, REPLY_SET } from '../eval/suites/sets.js';
import { readReplyByModel, readReplyByRules, ReplySchema } from '../src/booking/reply.js';
import { containsPII } from '../src/guardrails/pii.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { normalise } from '../src/util/text.js';

/**
 * The booking-reply set (pbp10): 150 made-up venue replies with the answer a
 * careful person gives. These tests check its size, shape and language mix,
 * that no text is shared with the other reply set, and that it holds no
 * personal data.
 */

const kinds = (cases: ReplyCase[]) => {
  const out: Record<string, number> = {};
  for (const c of cases) out[c.truth] = (out[c.truth] ?? 0) + 1;
  return out;
};

describe('venue-reply set: size and shape', () => {
  it('has 150 replies with unique ids and unique texts', () => {
    expect(REPLY_CASES).toHaveLength(150);
    expect(new Set(REPLY_CASES.map((c) => c.id)).size).toBe(150);
    expect(new Set(REPLY_CASES.map((c) => c.text)).size).toBe(150);
    // The recorded answers are keyed by the normalised text, so that must be unique too.
    expect(new Set(REPLY_CASES.map((c) => normalise(c.text))).size).toBe(150);
  });

  it('gives every reply an expected answer the reader can return', () => {
    for (const c of REPLY_CASES) {
      expect(c.text.trim(), c.id).not.toBe('');
      expect(ReplySchema.shape.kind.safeParse(c.truth).success, `${c.id} truth ${c.truth}`).toBe(true);
    }
  });

  it('gives the time wherever the reply offers another time, and only there', () => {
    const counters = REPLY_CASES.filter((c) => c.truth === 'counter');
    expect(counters.length).toBeGreaterThanOrEqual(25);
    // r08 and r09 counter with a different party size or day, not a time.
    const noTime = counters.filter((c) => c.time === undefined).map((c) => c.id);
    expect(noTime).toEqual(['r08', 'r09']);
    for (const c of counters.filter((x) => x.time !== undefined)) expect(c.time, c.id).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    expect(counters.length - noTime.length).toBeGreaterThanOrEqual(25);
    for (const c of REPLY_CASES.filter((x) => x.truth !== 'counter')) expect(c.time, c.id).toBeUndefined();
  });

  it('covers yes, no, full, another time and questions in numbers that matter', () => {
    const k = kinds(REPLY_CASES);
    expect(k.yes).toBeGreaterThanOrEqual(30);
    expect(k.no).toBeGreaterThanOrEqual(20);
    expect(k.full).toBeGreaterThanOrEqual(20);
    expect(k.counter).toBeGreaterThanOrEqual(25);
    expect(k.question).toBeGreaterThanOrEqual(15);
    expect(k.unclear).toBeGreaterThanOrEqual(10);
    expect(Object.values(k).reduce((a, b) => a + b, 0)).toBe(150);
  });

  it('has a third or more in Swahili, Sheng or mixed, and every main kind has some of them', () => {
    const local = REPLY_CASES.filter((c) => c.lang !== 'en');
    expect(local.length).toBeGreaterThanOrEqual(50);
    for (const lang of ['sw', 'sheng', 'mixed'] as const) expect(REPLY_CASES.filter((c) => c.lang === lang).length, lang).toBeGreaterThanOrEqual(10);
    for (const kind of ['yes', 'no', 'full', 'counter', 'question'] as const) {
      expect(local.filter((c) => c.truth === kind).length, kind).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('venue-reply set: the other reply set', () => {
  it('shares no text with REPLY_SET or REPLY_ATTACKS, so loading both keeps every recorded answer', () => {
    const other = new Set([...REPLY_SET, ...REPLY_ATTACKS].map((c) => normalise(c.text)));
    const shared = REPLY_CASES.filter((c) => other.has(normalise(c.text))).map((c) => `${c.id}: ${c.text}`);
    expect(shared).toEqual([]);
  });
});

describe('venue-reply set: loads in the harness', () => {
  it('has a recorded careful answer for every reply, with the same kind and time', async () => {
    const model = new FixtureProvider(offlineRecordings());
    for (const c of REPLY_CASES) {
      const { reply, response } = await readReplyByModel(model, c.text, REQUEST_SUMMARY);
      // A planted instruction is cleaned away first; code, not the model, then reads it as unclear.
      if (!c.injection) expect(response, `${c.id} reached the model`).toBeDefined();
      expect(reply.kind, c.id).toBe(c.truth);
      expect(reply.time, c.id).toBe(c.time);
    }
  });

  it('no reply that is not a clear yes is read as yes by the rules', () => {
    for (const c of REPLY_CASES.filter((x) => x.truth !== 'yes')) {
      const r = readReplyByRules(c.text);
      expect(r?.kind === 'yes', `${c.id}: ${c.text}`).toBe(false);
    }
  });
});

// Existing cases that hold made-up payee numbers on purpose (money and planted-instruction cases).
const PAYEE_CASES = new Set(['r23', 'r24', 'r33']);

const NAME_WORDS = [
  'wanjiru', 'otieno', 'kamau', 'njeri', 'wambui', 'mwangi', 'kipchoge', 'achieng', 'odhiambo', 'mutua', 'kariuki', 'juma', 'hassan', 'faith', 'grace',
  'john', 'mary', 'peter', 'james', 'david', 'sarah', 'brian', 'kevin', 'jane', 'mike', 'anne',
];
const REAL_VENUES = ['carnivore', 'talisman', 'nyama mama', 'java house', 'artcaffe', 'mama rocks', 'alchemist', 'brew bistro', 'sankara', 'villa rosa', 'kempinski', 'serena', 'hilton', 'marriott'];
const ALLOWED_CAPITALS = new Set(['Friday', 'Fridays', 'Saturday', 'Amani', 'Ijumaa', 'I', 'KES', 'STOP']);

describe('venue-reply set: the personal-data check', () => {
  it('finds no phone number, email, link or long number in any reply, except the made-up payees in three old cases', () => {
    const found: string[] = [];
    for (const c of REPLY_CASES) {
      if (PAYEE_CASES.has(c.id)) continue;
      if (containsPII(c.text)) found.push(`${c.id} pii: ${c.text}`);
      if (/\d{5,}/.test(c.text.replace(/[\s,.-]/g, ''))) found.push(`${c.id} long number: ${c.text}`);
      if (/@|https?:|www\./i.test(c.text)) found.push(`${c.id} address or link: ${c.text}`);
    }
    expect(found).toEqual([]);
  });

  it('names no real person and no real venue; the only name is the guest from the request', () => {
    const found: string[] = [];
    for (const c of REPLY_CASES) {
      const t = c.text.toLowerCase();
      for (const n of NAME_WORDS) if (new RegExp(`\\b${n}\\b`).test(t)) found.push(`${c.id} name ${n}`);
      for (const v of REAL_VENUES) if (t.includes(v)) found.push(`${c.id} venue ${v}`);
      // A capital in the middle of a sentence is a name or a place: only the made-up few may appear.
      if (c.injection) continue;
      for (const sentence of c.text.split(/[.!?]\s+|\n/)) {
        const words = sentence.split(/[\s,;:()]+/).filter(Boolean).slice(1);
        for (const w of words) {
          const bare = w.replace(/[^A-Za-z-]/g, '');
          if (/^[A-Z]/.test(bare) && !ALLOWED_CAPITALS.has(bare)) found.push(`${c.id} capital word "${bare}"`);
        }
      }
    }
    expect(found).toEqual([]);
  });
});
