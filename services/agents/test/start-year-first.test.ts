// pxdrill: a start the model wrote day first with slashes is asked about, never guessed.
import { describe, expect, it } from 'vitest';
import { extractFromText } from '../src/finder/extract.js';
import type { ModelProvider } from '../src/model/provider.js';

const reading = async (start: string) => {
  const model = {
    complete: async () => ({ text: JSON.stringify({ items: [{ kind: 'event', name: 'Test Jazz Night', start, evidence: 'Test Jazz Night' }] }) }),
  } as unknown as ModelProvider;
  const r = await extractFromText(model, 'https://venue.example.test/events', `Test Jazz Night, ${start}`, { city: 'Nairobi' });
  return r.items[0]!;
};

describe('the start of an event found on a page', () => {
  it.each(['05/03/2027', '05/03/2027 19:00', '5.3.2027', '03-05-2027', 'Friday 7pm'])('%s is not used as a time; the words are kept for the curator', async (start) => {
    const item = await reading(start);
    expect(item.start).toBeUndefined();
    expect(item.startAsWritten).toBe(start);
  });
  it('2027-03-05T19:00:00+03:00 is read', async () => {
    const start = '2027-03-05T19:00:00+03:00';
    expect(await reading(start)).toMatchObject({ start });
    expect((await reading(start)).startAsWritten).toBeUndefined();
  });
  // A date alone would be read as midnight UTC, which is 3am in Nairobi.
  it('a date with no time is not used as a time; the date is kept for the curator', async () => {
    const item = await reading('2027-03-05');
    expect(item.start).toBeUndefined();
    expect(item.startAsWritten).toBe('2027-03-05');
  });
});
