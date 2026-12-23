// pxdrill: a start the model wrote day first with slashes is asked about, never guessed.
import { describe, expect, it } from 'vitest';
import { extractFromText } from '../src/finder/extract.js';
import type { ModelProvider } from '../src/model/provider.js';

const reading = async (start: string, page = `Test Jazz Night, ${start}`) => {
  const model = {
    complete: async () => ({ text: JSON.stringify({ items: [{ kind: 'event', name: 'Test Jazz Night', start, evidence: 'Test Jazz Night' }] }) }),
  } as unknown as ModelProvider;
  const r = await extractFromText(model, 'https://venue.example.test/events', page, { city: 'Nairobi' });
  return r.items[0]!;
};

describe('the start of an event found on a page', () => {
  it.each(['05/03/2027', '05/03/2027 19:00', '5.3.2027', '03-05-2027', 'Friday 7pm'])('%s is not used as a time; the words are kept for the curator', async (start) => {
    const item = await reading(start);
    expect(item.start).toBeUndefined();
    expect(item.startAsWritten).toBe(start);
  });
  it.each(['2027-03-05T19:00:00+03:00', '2027-03-05'])('%s is read', async (start) => {
    expect(await reading(start)).toMatchObject({ start });
    expect((await reading(start)).startAsWritten).toBeUndefined();
  });
  it.each(['2027-03-05T19:00:00+03:00', '2027-03-05'])('%s is not used when the page does not say it; it is kept for the curator', async (start) => {
    const item = await reading(start, 'Test Jazz Night, soon');
    expect(item.start).toBeUndefined();
    expect(item.startAsWritten).toBe(start);
  });
});
