/** pwfix-pause: while staff have paused Tilly's plans, the chat flow does nothing and says it is off for now. */
import { describe, expect, it } from 'vitest';
import { CREW, CUTOFF, LOCK_TIME, count, createPeopleDemo, friendJoins, openPlan, tapAs } from './support.js';

const W = CREW.wanjiru;
const B = CREW.brian;
const A = CREW.amani;

function demo() {
  const sw = { on: false };
  return { sw, d: createPeopleDemo({ paused: () => sw.on }) };
}
const last = (d: ReturnType<typeof createPeopleDemo>, phone: string) => JSON.stringify(d.sentTo(phone).at(-1));

describe('Tilly plans in a chat while paused', () => {
  it('no plan is started, and the person is told', async () => {
    const { sw, d } = demo();
    sw.on = true;
    await d.say(W.phone, 'start planning dinner Friday at 8', W.name);
    expect(d.sessions()).toHaveLength(0);
    expect(last(d, W.phone)).toContain('Tilly is off for now');
    sw.on = false;
    await openPlan(d);
    expect(d.sessions()).toHaveLength(1);
  });

  it('votes, joins, words and timers change nothing; each person is told; later it all goes on', async () => {
    const { sw, d } = demo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    sw.on = true;
    const before = JSON.stringify(d.session());
    await tapAs(d, B.phone, { action: 'vote', sessionId: s.id, optionId: s.options[0]?.id ?? 'saffron-yard' });
    expect(last(d, B.phone)).toContain('Tilly is off for now');
    await d.say(B.phone, 'my budget is 3000');
    await d.say(A.phone, `JOIN ${s.code}`, A.name);
    expect(last(d, A.phone)).toContain('Tilly is off for now');
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    const n = count(d, W.phone) + count(d, B.phone);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    expect(JSON.stringify(d.session())).toBe(before);
    expect(count(d, W.phone) + count(d, B.phone)).toBe(n);
    expect(d.booking.requests).toHaveLength(0);
    sw.on = false;
    await d.gw.tick();
    expect(JSON.stringify(d.session())).not.toBe(before);
  });

  it('a no to the notice and STOP are still taken', async () => {
    const { sw, d } = demo();
    const s = await openPlan(d);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    sw.on = true;
    await tapAs(d, B.phone, { action: 'cn', sessionId: s.id });
    expect(d.session().participants[d.hash(B.phone)]?.consent).not.toBe('pending');
    expect(last(d, B.phone)).not.toContain('off for now');
    await d.say(W.phone, 'STOP');
    expect(last(d, W.phone)).not.toContain('off for now');
    const n = count(d, W.phone);
    await d.say(W.phone, 'start planning dinner Friday at 8');
    expect(count(d, W.phone)).toBe(n);
  });
});
