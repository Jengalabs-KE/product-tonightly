/**
 * Tilly offers no everyday place (shops, offices, clinics), and still lists the events held at one.
 * Made-up places only.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { buildRecordings } from '../eval/run.js';
import { AuditLog } from '../src/audit/log.js';
import type { CatalogPlace } from '../src/finder/everyday.js';
import { Finder } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import type { PlaceQuery } from '../src/tools/interfaces.js';
import { MockPlaces, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };

/** As our database does it: the search leaves everyday places out; by ID or exact name they are read. */
class GoingOutPlaces extends MockPlaces {
  constructor(private readonly all: CatalogPlace[]) {
    super(all);
  }
  override async search(q: PlaceQuery) {
    const r = await super.search(q);
    return { ...r, data: r.data.filter((p) => !this.all.find((x) => x.id === p.id)?.everyday) };
  }
}

function setup(places: CatalogPlace[]) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  tools.places = new GoingOutPlaces(places);
  const finder = new Finder({ model: new FixtureProvider(buildRecordings()), tools, clock, ids, audit: new AuditLog(clock) });
  return { finder, tools };
}

const titles = (a: Awaited<ReturnType<Finder['ask']>>) =>
  (a.kind === 'options' ? a.options : a.kind === 'no_results' ? a.closest : []).map((o) => o.title);

describe('Tilly and everyday places', () => {
  // The web has a sushi spot of this name; our record of that name is an everyday one, so the finder
  // reaches it only by name.
  const twin: CatalogPlace = { ...PLACES[0]!, id: 'pl_everyday', name: 'Sakura Roll House', area: 'Westlands', tags: [], hours: [] };

  it('never offers an everyday record a web find was matched to, and does not queue it as new', async () => {
    const { finder, tools } = setup([...PLACES, { ...twin, everyday: true }]);
    const a = await finder.ask(user, 'sushi in Westlands');
    expect(a.levelReached).toBe(2);
    expect(titles(a)).not.toContain('Sakura Roll House');
    expect(tools.queue.items.some((i) => i.kind === 'place' && i.name === 'Sakura Roll House')).toBe(false);
  });

  it('offers the same record when it is for going out', async () => {
    const { finder } = setup([...PLACES, twin]);
    expect(titles(await finder.ask(user, 'sushi in Westlands'))).toContain('Sakura Roll House');
  });

  it("lists what's on at a venue the places search leaves out", async () => {
    const places: CatalogPlace[] = PLACES.map((p) => (p.name === 'Baobab and Brass' ? { ...p, everyday: true } : p));
    const { finder } = setup(places);
    const a = await finder.ask(user, "what's on at Baobab and Brass this weekend?");
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.options.map((o) => o.refId)).toEqual(expect.arrayContaining(['ev_001', 'ev_011']));
    expect(a.options.every((o) => o.kind === 'event')).toBe(true);
  });
});
