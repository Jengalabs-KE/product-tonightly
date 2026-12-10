/**
 * Runs the protest-day Ask (advisory-set.ts) by rules alone: the words to the Explore request, then
 * through the finder with fixture tools whose `find_things` applies the hidden-area rule the API's
 * catalogue applies (no cards, the reason, the closest things elsewhere with the reason on each).
 * No model is called; the spy model fails the run if one is.
 */
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer } from '../../src/finder/answer.js';
import type { ExploreReply, ExploreRequest } from '../../src/finder/explore.js';
import { Finder } from '../../src/finder/router.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import type { ProtestDayAsk } from './advisory-set.js';
import { scoreExploreAsk, SpyModel } from './explore-run.js';
import { EXPLORE_ASKS_NOW } from './explore-set.js';

export interface ProtestDayResult {
  id: string;
  ok: boolean;
  why: string[];
  answer: FinderAnswer;
  modelCalls: number;
}

export async function runProtestDayAsk(c: ProtestDayAsk): Promise<ProtestDayResult> {
  const why = [...scoreExploreAsk(c).why];
  const a = c.advisory;
  const reason = `${a.areaName}: ${a.message}`;
  const clock = new ManualClock(c.now ?? EXPLORE_ASKS_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const original = tools.things.findThings.bind(tools.things);
  tools.things.findThings = async (req: ExploreRequest, opts) => {
    const areas = typeof req.where === 'object' && 'areas' in req.where ? req.where.areas : [];
    if (!areas.includes(a.area) || req.date !== a.day) return original(req, opts);
    // The catalogue's rule for a named hidden area: nothing there, why, and the closest elsewhere.
    const wide = await original({ ...req, where: 'city' }, opts);
    const closest = wide.cards.filter((x) => (x.area ?? '').toLowerCase() !== a.areaName.toLowerCase()).slice(0, 4)
      .map((x) => ({ ...x, reasons: [{ code: 'area_advisory', sentence: reason }, ...x.reasons] }));
    const others = [...new Set(closest.map((x) => x.area).filter((x): x is string => !!x))].slice(0, 2);
    const offer = others.length ? ` Try ${others.join(' or ')} instead.` : ' Try another area or day.';
    const reply: ExploreReply = { ...wide, where: req.where, cards: [], leftOut: {}, empty: { closest, sentence: `I'm leaving ${a.areaName} out that day. ${a.message}${offer}`.slice(0, 200), reason: 'area_advisory' } };
    return reply;
  };
  const model = new SpyModel();
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), liveWeb: false });
  const answer = await finder.ask(
    { userId: `u_${c.id}`, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false },
    c.text,
    { rulesOnly: true },
  );
  if (answer.kind !== 'no_results') why.push(`answer ${answer.kind}, not no_results`);
  else {
    if (!answer.closest.length) why.push('no closest things elsewhere');
    // What Tilly says: the reason first, the staff message as written, and an area on offer.
    if (!answer.message.startsWith(`I'm leaving ${a.areaName} out`)) why.push(`message does not start with the reason: ${answer.message}`);
    if (!answer.message.includes(a.message)) why.push('message lacks the staff message');
    if (!/Try [A-Z]/.test(answer.message)) why.push('message offers no other area');
    for (const o of answer.closest) {
      if (!o.why.startsWith(reason)) why.push(`closest "${o.title}" does not say why: ${o.why}`);
      if ((o.area ?? '').toLowerCase() === a.areaName.toLowerCase()) why.push(`closest "${o.title}" is in ${a.areaName}`);
    }
  }
  if (model.calls.length) why.push(`${model.calls.length} model calls`);
  return { id: c.id, ok: why.length === 0, why, answer, modelCalls: model.calls.length };
}
