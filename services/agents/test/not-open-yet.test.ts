/**
 * Tilly suggests no place that has not opened, however the finder reached it. Asked for by name, the
 * place is still found, with its notice. Made-up places only.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { buildRecordings } from '../eval/run.js';
import { AuditLog } from '../src/audit/log.js';
import { Finder } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { MockPlaces, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type Place, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
const NOTICE = 'Opening soon: check the date before you go.';
const soon = (p: Place): Place => ({ ...p, status: 'opening_soon', notices: [NOTICE] });

function setup(places: Place[]) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  tools.places = new MockPlaces(places);
  const finder = new Finder({ model: new FixtureProvider(buildRecordings()), tools, clock, ids, audit: new AuditLog(clock) });
  return { finder, tools };
}

const offered = (a: Awaited<ReturnType<Finder['ask']>>) => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? a.closest : []);

describe('Tilly and places that have not opened', () => {
  it('leaves out a place the search found', async () => {
    const before = offered(await setup(PLACES).finder.ask(user, 'rooftop bar in Westlands'));
    const first = before.find((o) => o.origin === 'database' && o.kind === 'place');
    expect(first).toBeDefined();
    const { finder } = setup(PLACES.map((p) => (p.id === first!.refId ? soon(p) : p)));
    expect(offered(await finder.ask(user, 'rooftop bar in Westlands')).map((o) => o.refId)).not.toContain(first!.refId);
  });

  it('leaves out a record a web find was matched to, and does not queue it as new', async () => {
    const twin: Place = { ...PLACES[0]!, id: 'pl_soon', name: 'Sakura Roll House', area: 'Westlands', tags: [], hours: [] };
    expect(offered(await setup([...PLACES, twin]).finder.ask(user, 'sushi in Westlands')).map((o) => o.title)).toContain('Sakura Roll House');
    const { finder, tools } = setup([...PLACES, soon(twin)]);
    expect(offered(await finder.ask(user, 'sushi in Westlands')).map((o) => o.title)).not.toContain('Sakura Roll House');
    expect(tools.queue.items.some((i) => i.kind === 'place' && i.name === 'Sakura Roll House')).toBe(false);
  });

  it('still answers for a place asked for by name, and says it has not opened', async () => {
    const { finder } = setup(PLACES.map((p) => (p.id === 'pl_034' ? soon(p) : p)));
    const named = offered(await finder.ask(user, 'is Skyline 14 open tonight?')).find((o) => o.refId === 'pl_034');
    expect(named?.cautions).toContain(NOTICE);
  });
});
