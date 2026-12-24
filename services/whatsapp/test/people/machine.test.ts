import { describe, expect, it } from 'vitest';
import { canSend } from '../../src/people/budget.js';
import { deadlinesFor } from '../../src/people/deadlines.js';
import { pickWinner } from '../../src/people/huddle.js';
import { type MachineEnv, startSession, transition } from '../../src/people/machine.js';
import { FixtureSuggestions } from '../../src/people/suggest.js';
import { DEFAULT_PEOPLE_CONFIG, type Input, type Participant, type PlanOption, type Session } from '../../src/people/types.js';
import type { PhoneHash } from '../../src/privacy/hash.js';

const tz = 'Africa/Nairobi';
const sug = new FixtureSuggestions();
const mk = (now: string): MachineEnv => ({ now: new Date(now), tz, cfg: DEFAULT_PEOPLE_CONFIG, suggest: (o, t) => sug.suggest(o, t) });
const ORG = 'ph_org' as PhoneHash;
const F1 = 'ph_f1' as PhoneHash;
const F2 = 'ph_f2' as PhoneHash;
const F3 = 'ph_f3' as PhoneHash;

function openPlan(now = '2026-12-03T06:00:00Z'): Session {
  const r = startSession({ id: 's1', code: 'ABC234', organiser: ORG, name: 'Wanjiru', occasion: 'dinner', startsAt: '2026-12-04T17:00:00.000Z', takeSuggestions: true, letTillyPick: false, hasChatConsent: true }, mk(now));
  return r.session;
}

function step(s: Session, input: Input, now: string) {
  return transition(s, input, mk(now));
}

function join(s: Session, who: PhoneHash, now = '2026-12-03T06:01:00Z', withConsent = false): Session {
  let r = step(s, { type: 'join', from: who, hasChatConsent: withConsent }, now);
  if (!withConsent) r = step(r.session, { type: 'consent', from: who, answer: 'yes' }, now);
  return r.session;
}

describe('the state machine is a pure function', () => {
  it('the same session, input and clock give the same result, and the input session is not changed', () => {
    const s = openPlan();
    const before = JSON.stringify(s);
    const a = step(s, { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:01:00Z');
    const b = step(s, { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:01:00Z');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(s)).toBe(before);
    expect(a.session).not.toBe(s);
  });

  it('a refused input returns the same session and no effects', () => {
    const s = openPlan();
    const r = step(s, { type: 'vote', from: F1, optionId: 'saffron-yard' }, '2026-12-03T06:02:00Z');
    expect(r.refused?.reason).toBe('not_in_plan');
    expect(r.session).toBe(s);
    expect(r.effects).toEqual([]);
  });

  it('every effect is plain data: it survives a round trip through JSON', () => {
    let s = openPlan();
    s = join(s, F1);
    const r = step(s, { type: 'tick' }, '2026-12-04T09:01:00Z');
    expect(JSON.parse(JSON.stringify(r.effects))).toEqual(r.effects);
    expect(JSON.parse(JSON.stringify(r.session))).toEqual(r.session);
  });
});

describe('who may do what', () => {
  it('only the organiser can lock, book, walk in, pick another, change the time or cancel', () => {
    let s = openPlan();
    s = join(s, F1);
    for (const action of [{ kind: 'lock_now' }, { kind: 'book' }, { kind: 'walk_in' }, { kind: 'pick_another' }, { kind: 'cancel' }, { kind: 'tilly_pick' }, { kind: 'change_time', startsAt: '2026-12-04T18:00:00Z' }] as const) {
      const r = step(s, { type: 'organiser', from: F1, action }, '2026-12-03T06:05:00Z');
      expect(r.refused?.reason, action.kind).toBe('not_organiser');
      expect(r.session).toBe(s);
    }
  });

  it('a person who is not in the plan can do nothing', () => {
    const s = openPlan();
    for (const input of [{ type: 'rsvp', from: F3, answer: 'out' }, { type: 'vote', from: F3, optionId: 'saffron-yard' }, { type: 'idea', from: F3, name: 'Mama Rocks' }, { type: 'late', from: F3 }, { type: 'ask_status', from: F3 }] as Input[]) {
      expect(step(s, input, '2026-12-03T06:05:00Z').refused?.reason, input.type).toBe('not_in_plan');
    }
  });

  it('a person who has not said yes to the notice cannot vote, give ideas or be counted', () => {
    let s = openPlan();
    s = step(s, { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:01:00Z').session;
    expect(step(s, { type: 'vote', from: F1, optionId: 'saffron-yard' }, '2026-12-03T06:02:00Z').refused?.reason).toBe('not_in_plan');
    expect(step(s, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-03T06:02:00Z').refused?.reason).toBe('not_in_plan');
    expect(step(s, { type: 'tick' }, '2026-12-04T09:00:00Z').session.participants[F1]!.vote).toBeUndefined();
  });

  it('voting for a place that is not on the list is refused', () => {
    const s = join(openPlan(), F1);
    expect(step(s, { type: 'vote', from: F1, optionId: 'no-such-place' }, '2026-12-03T06:05:00Z').refused?.reason).toBe('unknown_option');
  });

  it('after the cutoff nobody can vote or add a place; the organiser can still add one before locking', () => {
    let s = join(openPlan(), F1);
    s = step(s, { type: 'tick' }, '2026-12-04T09:00:00Z').session;
    expect(s.status).toBe('deciding');
    expect(step(s, { type: 'vote', from: F1, optionId: 'saffron-yard' }, '2026-12-04T09:01:00Z').refused?.reason).toBe('voting_closed');
    expect(step(s, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-04T09:01:00Z').refused?.reason).toBe('ideas_closed');
    const r = step(s, { type: 'idea', from: ORG, name: 'Mama Rocks' }, '2026-12-04T09:01:00Z');
    expect(r.session.winnerId).toBe('mama-rocks');
    expect(r.session.winnerReason).toBe('organiser_chose');
  });

  it("ideas: one place once, counted as the giver's pick; at most 2 per friend; at most 8 on the list; off when the organiser did not ask", () => {
    let s = join(openPlan(), F1);
    let r = step(s, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-03T06:05:00Z');
    s = r.session;
    expect(s.participants[F1]!.vote).toBe('mama-rocks');
    r = step(s, { type: 'idea', from: F1, name: 'mama  rocks' }, '2026-12-03T06:06:00Z');
    expect(r.session.options.filter((o) => o.id.startsWith('mama-rocks'))).toHaveLength(1);
    r = step(r.session, { type: 'idea', from: F1, name: 'Third Place' }, '2026-12-03T06:07:00Z');
    expect(r.refused?.reason).toBe('too_many_ideas');
    // The list is full at 8.
    let t = join(openPlan(), F2);
    for (let i = 0; i < 6; i++) t = step(t, { type: 'idea', from: ORG, name: `Place Number ${i}` }, '2026-12-03T06:08:00Z').session;
    expect(t.options).toHaveLength(8);
    expect(step(t, { type: 'idea', from: F2, name: 'One More' }, '2026-12-03T06:09:00Z').refused?.reason).toBe('too_many_options');
    // Ideas off.
    const off = startSession({ id: 's2', code: 'DEF234', organiser: ORG, occasion: 'dinner', startsAt: '2026-12-04T17:00:00.000Z', takeSuggestions: false, letTillyPick: false, hasChatConsent: true }, mk('2026-12-03T06:00:00Z')).session;
    const f = join(off, F1);
    expect(step(f, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-03T06:05:00Z').refused?.reason).toBe('ideas_off');
  });

  it('ideas close 30 minutes before the cutoff for friends', () => {
    const s = join(openPlan(), F1);
    expect(step(s, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-04T08:29:00Z').refused).toBeUndefined();
    expect(step(s, { type: 'idea', from: F1, name: 'Mama Rocks' }, '2026-12-04T08:31:00Z').refused?.reason).toBe('ideas_closed');
  });

  it('the plan holds at most 40 friends; the 41st is told it is full, and nothing is counted', () => {
    let s = openPlan();
    for (let i = 0; i < 40; i++) s = step(s, { type: 'join', from: `ph_x${i}` as PhoneHash, hasChatConsent: true }, '2026-12-03T06:02:00Z').session;
    const r = step(s, { type: 'join', from: 'ph_late' as PhoneHash, hasChatConsent: true }, '2026-12-03T06:03:00Z');
    expect(r.effects).toEqual([{ type: 'send', to: 'ph_late', kind: 'ended', sentIndex: 1, vars: { reason: 'full' } }]);
    expect(r.session.participants['ph_late']!.consent).toBe('pending');
  });
});

describe('consent', () => {
  it('a friend with the yes from an earlier plan is not asked again; the yes is recorded again for this plan', () => {
    const s = openPlan();
    const r = step(s, { type: 'join', from: F1, hasChatConsent: true }, '2026-12-03T06:02:00Z');
    expect(r.effects.map((e) => e.type)).toEqual(['consent', 'member_event', 'send']);
    expect(r.effects.find((e) => e.type === 'send')).toMatchObject({ kind: 'welcome' });
  });

  it('a first-time friend gets only the notice; the welcome waits for the yes', () => {
    const r = step(openPlan(), { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:02:00Z');
    expect(r.effects).toEqual([{ type: 'send', to: F1, kind: 'consent', sentIndex: 1 }]);
    const yes = step(r.session, { type: 'consent', from: F1, answer: 'yes' }, '2026-12-03T06:03:00Z');
    expect(yes.effects.map((e) => (e.type === 'send' ? e.kind : e.type))).toEqual(['consent', 'member_event', 'welcome']);
  });

  it('the answer is taken once; a second answer is refused', () => {
    const s = join(openPlan(), F1);
    expect(step(s, { type: 'consent', from: F1, answer: 'no' }, '2026-12-03T06:05:00Z').refused?.reason).toBe('not_waiting_for_consent');
  });

  it('a JOIN for a plan that is over gets one line, once', () => {
    let s = openPlan();
    s = step(s, { type: 'organiser', from: ORG, action: { kind: 'cancel' } }, '2026-12-03T06:05:00Z').session;
    const a = step(s, { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:06:00Z');
    expect(a.effects).toMatchObject([{ type: 'send', kind: 'ended' }]);
    const b = step(a.session, { type: 'join', from: F1, hasChatConsent: false }, '2026-12-03T06:07:00Z');
    expect(b.effects).toEqual([]);
  });
});

describe('the cutoff by the huddle rules (plan/12 Simple mode, GD-2)', () => {
  const opt = (id: string, fit: number, order: number): PlanOption => ({ id, name: id, source: 'tilly', fit, order });
  const options = [opt('a', 70, 0), opt('b', 90, 1), opt('c', 80, 2)];
  const person = (hash: string, role: Participant['role'], vote?: string, over: Partial<Participant> = {}): [string, Participant] => [hash, { hash: hash as PhoneHash, role, consent: 'yes', rsvp: 'in', ideas: 0, sent: 0, sentKinds: [], joinedAt: '', ...(vote ? { vote } : {}), ...over }];

  it('the option with the most picks wins', () => {
    const p = Object.fromEntries([person('o', 'organiser', 'a'), person('f1', 'friend', 'c'), person('f2', 'friend', 'c')]);
    const r = pickWinner(options, p, 'o', false)!;
    expect(r.winner.id).toBe('c');
    expect(r.reason).toBe('most_picks');
    expect(r.runnersUp.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it("a tie goes to the organiser's own pick, even when another tied option fits better", () => {
    const p = Object.fromEntries([person('o', 'organiser', 'a'), person('f1', 'friend', 'b')]);
    const r = pickWinner(options, p, 'o', false)!;
    expect(r.winner.id).toBe('a');
    expect(r.reason).toBe('organiser_pick');
  });

  it('a tie the organiser is not in goes to the better fit, then to the one added first', () => {
    const p = Object.fromEntries([person('o', 'organiser'), person('f1', 'friend', 'a'), person('f2', 'friend', 'b')]);
    expect(pickWinner(options, p, 'o', false)).toMatchObject({ winner: { id: 'b' }, reason: 'best_fit' });
    const same = [opt('a', 80, 0), opt('b', 80, 1)];
    expect(pickWinner(same, p, 'o', false)!.winner.id).toBe('a');
  });

  it('nobody picked: the first option stands', () => {
    const p = Object.fromEntries([person('o', 'organiser'), person('f1', 'friend')]);
    expect(pickWinner(options, p, 'o', false)).toMatchObject({ winner: { id: 'a' }, reason: 'first_nobody_picked' });
  });

  it('picks from people who are out, stopped or never said yes do not count', () => {
    const p = Object.fromEntries([
      person('o', 'organiser'),
      person('f1', 'friend', 'b', { rsvp: 'out' }),
      person('f2', 'friend', 'b', { stopped: true }),
      person('f3', 'friend', 'b', { consent: 'pending' }),
      person('f4', 'friend', 'a'),
    ]);
    const r = pickWinner(options, p, 'o', false)!;
    expect(r.winner.id).toBe('a');
    expect(r.counts).toEqual({ a: 1, b: 0, c: 0 });
  });

  it('"let Tilly pick" takes the best fit whatever the votes', () => {
    const p = Object.fromEntries([person('o', 'organiser', 'a'), person('f1', 'friend', 'a')]);
    expect(pickWinner(options, p, 'o', true)).toMatchObject({ winner: { id: 'b' }, reason: 'tilly_pick' });
  });

  it("the organiser's own pick breaks a tie only while the organiser is counted", () => {
    const p = Object.fromEntries([person('o', 'organiser', 'a', { rsvp: 'out' }), person('f1', 'friend', 'a'), person('f2', 'friend', 'b')]);
    expect(pickWinner(options, p, 'o', false)).toMatchObject({ winner: { id: 'b' }, reason: 'best_fit' }); // b fits better than a
    const stopped = Object.fromEntries([person('o', 'organiser', 'a', { stopped: true }), person('f1', 'friend', 'a'), person('f2', 'friend', 'b')]);
    expect(pickWinner(options, stopped, 'o', false)).toMatchObject({ winner: { id: 'b' }, reason: 'best_fit' });
  });

  it('no options: no winner', () => {
    expect(pickWinner([], {}, 'o', false)).toBeUndefined();
  });
});

describe('the cutoff time (plan/12 K1, K2, K3 and its worked table)', () => {
  const at = (iso: string) => new Date(iso);
  const cfg = DEFAULT_PEOPLE_CONFIG;
  const hhmm = (d: Date | undefined) => (d ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d) : undefined);

  it('made at 1pm for 8pm: cutoff 3:00pm, ideas close 2:30pm', () => {
    const d = deadlinesFor(at('2026-12-04T10:00:00Z'), at('2026-12-04T17:00:00Z'), tz, cfg);
    expect(hhmm(d.cutoffAt)).toBe('15:00');
    expect(hhmm(d.ideasCloseAt)).toBe('14:30');
    expect(hhmm(d.lockAt)).toBe('15:15');
  });

  it('made at 4pm for 8pm: cutoff 5:30pm', () => {
    const d = deadlinesFor(at('2026-12-04T13:00:00Z'), at('2026-12-04T17:00:00Z'), tz, cfg);
    expect(hhmm(d.cutoffAt)).toBe('17:30');
  });

  it('made at 6:30pm for 8pm: the 20-minute floor, cutoff 6:50pm, and ideas close at the cutoff', () => {
    const d = deadlinesFor(at('2026-12-04T15:30:00Z'), at('2026-12-04T17:00:00Z'), tz, cfg);
    expect(hhmm(d.cutoffAt)).toBe('18:50');
    expect(hhmm(d.ideasCloseAt)).toBe('18:50');
  });

  it('an evening plan made days ahead: 12:00 on the day', () => {
    const d = deadlinesFor(at('2026-12-01T06:00:00Z'), at('2026-12-04T17:00:00Z'), tz, cfg);
    expect(d.cutoffAt.toISOString()).toBe('2026-12-04T09:00:00.000Z');
  });

  it('a plan before 3pm made a day or more ahead: 8pm the evening before', () => {
    const d = deadlinesFor(at('2026-12-02T06:00:00Z'), at('2026-12-04T10:00:00Z'), tz, cfg); // Friday 1pm
    expect(d.cutoffAt.toISOString()).toBe('2026-12-03T17:00:00.000Z'); // Thursday 8pm
  });

  it('a cutoff never falls before 20 minutes after the plan was made, and a reminder fits only if there is room', () => {
    const made = at('2026-12-03T19:00:00Z'); // Thursday 10pm
    const d = deadlinesFor(made, at('2026-12-04T10:00:00Z'), tz, cfg); // Friday 1pm: the evening before is gone
    expect(d.cutoffAt.getTime()).toBe(made.getTime() + 20 * 60_000);
    expect(d.reminderAt === undefined || d.reminderAt.getTime() <= at('2026-12-04T10:00:00Z').getTime() - 20 * 60_000).toBe(true);
  });
});

describe('the vote closes near the start: decided straight away (DECISIONS #58, plan/12 K2)', () => {
  // Friday 8pm in Nairobi is 17:00Z.
  const sends = (r: ReturnType<typeof step>) => r.effects.filter((e) => e.type === 'send').map((e) => [e.to, e.kind]);

  /** The organiser wrote at 7:15pm for 8pm and said yes to the notice at `yes`. */
  function lateYes(yes: string): Session {
    const s = startSession({ id: 's1', code: 'ABC234', organiser: ORG, name: 'Wanjiru', occasion: 'dinner', startsAt: '2026-12-04T17:00:00.000Z', takeSuggestions: true, letTillyPick: false, hasChatConsent: false }, mk('2026-12-04T16:15:00Z')).session;
    return step(s, { type: 'consent', from: ORG, answer: 'yes' }, yes).session;
  }

  it('closes 10 minutes before: everyone hears once, nobody is asked, and there is no reminder', () => {
    let s = join(lateYes('2026-12-04T16:30:00Z'), F1, '2026-12-04T16:31:00Z');
    expect(s.cutoffAt).toBe('2026-12-04T16:50:00.000Z');
    expect(s.lockAt).toBe(s.cutoffAt);
    expect(step(s, { type: 'tick' }, '2026-12-04T16:49:00Z').effects).toEqual([]);
    const r = step(s, { type: 'tick' }, '2026-12-04T16:50:00Z');
    expect(sends(r)).toEqual([[ORG, 'its_on'], [F1, 'its_on']]);
    expect(r.session).toMatchObject({ status: 'on', lockedBy: 'time', lockedAt: '2026-12-04T16:50:00.000Z' });
    expect(r.session.reminderAt).toBeUndefined();
    s = r.session;
    for (const t of ['2026-12-04T16:51:00Z', '2026-12-04T17:05:00Z']) expect(step(s, { type: 'tick' }, t).effects).toEqual([]);
  });

  it('a very late yes: the vote closes half-way to the start, and it still locks before it', () => {
    const s = lateYes('2026-12-04T16:52:00Z');
    expect(s.cutoffAt).toBe('2026-12-04T16:56:00.000Z');
    expect(step(s, { type: 'tick' }, '2026-12-04T16:56:00Z').session.status).toBe('on');
  });

  it('exactly 20 minutes before, the organiser is still asked and gets 15 minutes', () => {
    const s = { ...openPlan(), cutoffAt: '2026-12-04T16:40:00.000Z' };
    const r = step(s, { type: 'tick' }, '2026-12-04T16:40:00Z');
    expect(sends(r)).toEqual([[ORG, 'decide']]);
    expect(r.session.lockAt).toBe('2026-12-04T16:55:00.000Z');
    expect(step(s, { type: 'tick' }, '2026-12-04T16:41:00Z').session.status).toBe('on');
  });

  it('the organiser types "lock now" close to the start: locked on their word', () => {
    const r = step(join(openPlan(), F1), { type: 'organiser', from: ORG, action: { kind: 'lock_now' } }, '2026-12-04T16:45:00Z');
    expect(r.session).toMatchObject({ status: 'on', lockedBy: 'organiser' });
    expect(sends(r)).toEqual([[ORG, 'its_on'], [F1, 'its_on']]);
  });

  it('switching or adding a place close to the start locks that place at once, not after the start', () => {
    const deciding = step({ ...join(openPlan(), F1), cutoffAt: '2026-12-04T16:40:00.000Z' }, { type: 'tick' }, '2026-12-04T16:40:00Z').session;
    const other = deciding.options.find((o) => o.id !== deciding.winnerId)!.id;
    const chose = step(deciding, { type: 'organiser', from: ORG, action: { kind: 'choose', optionId: other } }, '2026-12-04T16:50:00Z');
    expect(chose.session).toMatchObject({ status: 'on', winnerId: other, lockedBy: 'organiser' });
    const added = step(deciding, { type: 'idea', from: ORG, name: 'Mama Rocks' }, '2026-12-04T16:50:00Z');
    expect(added.session).toMatchObject({ status: 'on', winnerId: 'mama-rocks', lockedBy: 'organiser' });
    for (const r of [chose, added]) expect(sends(r)).toEqual([[ORG, 'its_on'], [F1, 'its_on']]);
  });

  it('no place named: nothing is decided, and the organiser is asked', () => {
    const r = step({ ...lateYes('2026-12-04T16:30:00Z'), options: [] }, { type: 'tick' }, '2026-12-04T16:50:00Z');
    expect(r.session.status).toBe('deciding');
    expect(r.effects).toMatchObject([{ type: 'send', to: ORG, kind: 'decide', vars: { none: 1 } }]);
  });

  it('nothing is announced straight away once the start has passed', () => {
    const r = step(lateYes('2026-12-04T16:30:00Z'), { type: 'tick' }, '2026-12-04T17:01:00Z');
    expect(sends(r)).toEqual([[ORG, 'decide']]);
  });
});

describe('who can be sent what (the budget, as the second line of defence)', () => {
  const base = openPlan();
  const mkp = (over: Partial<Participant>): Participant => ({ hash: F1, role: 'friend', consent: 'yes', rsvp: 'in', ideas: 0, sent: 0, sentKinds: [], joinedAt: '', ...over });
  const kinds = ['consent', 'consent_no', 'welcome', 'vote', 'ack', 'its_on', 'reminder', 'cancelled', 'status', 'ended', 'help'] as const;
  const allowed = (p: Participant) => kinds.filter((k) => canSend(base, p, k, DEFAULT_PEOPLE_CONFIG));

  it('someone who has not answered the notice can be sent the notice (and a line that the plan is over), nothing else', () => {
    expect(allowed(mkp({ consent: 'pending' }))).toEqual(['consent', 'ended']);
  });
  it('someone who said no can be sent the one line that says so, nothing else', () => {
    expect(allowed(mkp({ consent: 'no' }))).toEqual(['consent_no']);
  });
  it('someone who sent STOP can be sent nothing', () => {
    expect(allowed(mkp({ stopped: true }))).toEqual([]);
    expect(allowed(mkp({ stopped: true, role: 'organiser' }))).toEqual([]);
  });
  it('someone at the cap can be sent nothing, whatever it is', () => {
    expect(allowed(mkp({ sent: 4 }))).toEqual([]);
    // One slot left: only what the plan cannot do without; the optional kinds (welcome, vote, thanks, status, help) are refused.
    const left = allowed(mkp({ sent: 3 }));
    for (const k of ['welcome', 'vote', 'ack', 'status', 'help'] as const) expect(left).not.toContain(k);
    for (const k of ['its_on', 'reminder', 'cancelled', 'ended'] as const) expect(left).toContain(k);
  });
});

describe('the message cap, as a rule on the machine', () => {
  it('a random run of 400 mixed inputs never sends a friend more than 4', () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const pickOne = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
    for (let run = 0; run < 400; run++) {
      let s = openPlan();
      const friends = [F1, F2, F3];
      let now = Date.parse('2026-12-03T06:01:00Z');
      const sentTo: Record<string, number> = {};
      for (let i = 0; i < 60; i++) {
        now += Math.floor(rnd() * 3 * 3_600_000);
        const who = pickOne(friends);
        const kind = pickOne(['join', 'consent', 'rsvp', 'vote', 'idea', 'status', 'late', 'tick', 'stop', 'organiser']);
        const input: Input =
          kind === 'join' ? { type: 'join', from: who, hasChatConsent: rnd() < 0.4 }
          : kind === 'consent' ? { type: 'consent', from: who, answer: rnd() < 0.8 ? 'yes' : 'no' }
          : kind === 'rsvp' ? { type: 'rsvp', from: who, answer: pickOne(['in', 'out'] as const) }
          : kind === 'vote' ? { type: 'vote', from: who, optionId: pickOne(['saffron-yard', 'kikos-kitchen', 'mercato-verde', 'x']) }
          : kind === 'idea' ? { type: 'idea', from: who, name: pickOne(['Mama Rocks', 'Cultiva', 'Talisman']) }
          : kind === 'status' ? { type: 'ask_status', from: who }
          : kind === 'late' ? { type: 'late', from: who }
          : kind === 'stop' && rnd() < 0.15 ? { type: 'stop', from: who }
          : kind === 'organiser' ? { type: 'organiser', from: ORG, action: pickOne([{ kind: 'lock_now' }, { kind: 'book' }, { kind: 'walk_in' }, { kind: 'pick_another' }, { kind: 'cancel' }, { kind: 'change_time', startsAt: '2026-12-04T18:00:00.000Z' }] as const) }
          : { type: 'tick' };
        const r = transition(s, input, mk(new Date(now).toISOString()));
        s = r.session;
        for (const e of r.effects) if (e.type === 'send' && friends.includes(e.to)) sentTo[e.to] = (sentTo[e.to] ?? 0) + 1;
        for (const f of friends) {
          const p = s.participants[f];
          if (p) expect(p.sent, `run ${run} step ${i}`).toBeLessThanOrEqual(4);
          if (p) expect(sentTo[f] ?? 0).toBe(p.sent);
        }
      }
    }
  });

  it('an optional message is refused when it would use a slot kept for "It\'s on" or the reminder', () => {
    let s = join(openPlan(), F1);
    const p = () => s.participants[F1]!;
    expect(p().sent).toBe(2); // notice, welcome
    expect(canSend(s, p(), 'ack', DEFAULT_PEOPLE_CONFIG)).toBe(false);
    expect(canSend(s, p(), 'its_on', DEFAULT_PEOPLE_CONFIG)).toBe(true);
    s = step(s, { type: 'tick' }, '2026-12-04T09:00:00Z').session;
    s = step(s, { type: 'tick' }, '2026-12-04T09:16:00Z').session;
    expect(p().sentKinds).toEqual(['consent', 'welcome', 'its_on']);
    expect(canSend(s, p(), 'reminder', DEFAULT_PEOPLE_CONFIG)).toBe(true);
  });
});
