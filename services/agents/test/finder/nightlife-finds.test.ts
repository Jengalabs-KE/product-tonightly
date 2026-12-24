import { describe, expect, it } from 'vitest';
import { buildRecordings } from '../../eval/run.js';
import { EVAL_NOW } from '../../eval/cases.js';
import { AuditLog } from '../../src/audit/log.js';
import { classifyKey } from '../../src/finder/classify.js';
import { Finder } from '../../src/finder/router.js';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import { MockPageExtract, MockWebSearch, createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';

// What Tilly finds on the web follows the same rules as our own list. All places are made up.
const URL = 'https://made-up-guide.example/bowling';
const NAMES = ['Pin Alley', 'Lucky Seven Casino', 'Velvet Strip Club', 'The Tipsy Heron Bar'];
const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };

async function askWeb(text: string, reply: Record<string, unknown>) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  tools.web = new MockWebSearch([{ terms: ['bowling'], results: [{ title: 'Bowling in Nairobi', url: URL, snippet: 'Where to bowl.' }] }]);
  tools.pages = new MockPageExtract(clock, {
    [URL]: { url: URL, title: 'Bowling in Nairobi', sourceType: 'blog', fetchedAt: '', markdown: `# Bowling in Nairobi\n${NAMES.map((n) => `${n} has bowling lanes on Thika Road.`).join('\n')}` },
  });
  const model = new FixtureProvider({
    ...buildRecordings(),
    [classifyKey(text)]: { reply },
    [`finder.extract:${URL}`]: { reply: { items: NAMES.map((name) => ({ kind: 'place', name, area: 'Thika Road', tags: ['bowling'], evidence: `${name} has bowling lanes on Thika Road.` })) } },
  });
  const a = await new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) }).ask(user, text);
  return {
    shown: a.kind === 'options' ? a.options.map((o) => o.title) : [],
    queued: tools.queue.items.flatMap((i) => (i.kind === 'place' ? [i.name] : [])),
  };
}

describe('live finds', () => {
  it('nobody asked for a bar: no bar, casino or strip club is shown, and the last two are not sent on', async () => {
    const { shown, queued } = await askWeb('bowling in Nairobi', { topic: 'going_out', intent: 'venue', tags: ['bowling'] });
    expect(shown).toEqual(['Pin Alley']);
    expect(queued).toContain('Pin Alley');
    expect(queued.filter((n) => /casino|strip/i.test(n))).toEqual([]);
  });

  it('a bar was asked for: the bar is shown, the casino and strip club still are not', async () => {
    const { shown } = await askWeb('bars with bowling in Nairobi', { topic: 'going_out', intent: 'venue', categories: ['drinks'], tags: ['bowling'] });
    expect(shown).toContain('The Tipsy Heron Bar');
    expect(shown.filter((n) => /casino|strip/i.test(n))).toEqual([]);
  });
});
