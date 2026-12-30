/**
 * pxagent3: when a request ends, is the venue told, once, and does anything say so when it was not?
 * One table: how it ends, from which state, and what stands in the note's way. The executor on a pretend gateway and a
 * clock the test moves. Everything here is made up; nothing is sent.
 */
import { describe, expect, it } from 'vitest';
import { drive, type ExecutorPorts, type GatewayAnswer } from './executor.js';
import { requestApprovalDetails, createBooking, noteWaiting, venueTold, venueWritten, LIMITS, type Booking, type BookingEvent, type BookingState, type SendAction, type VenueReply } from './state-machine.js';
import { bookingStatus } from './status.js';
import type { ApprovalDetails, ApprovalRecord } from './rules.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Nairobi time. */
const eat = (iso: string) => new Date(`${iso}:00+03:00`);
const NOON = eat('2026-12-04T12:00');
const SLOT = eat('2026-12-05T20:00');
const OFFER = eat('2026-12-05T21:30');
const ENDING = ['closing', 'counter_release', 'counter_decline', 'cancel'];

let seq = 0;
class Run {
  b: Booking;
  now = NOON;
  paused = false;
  optedIn = true;
  gateway: () => GatewayAnswer = () => 'accepted';
  /** What reached the venue, by key: a repeat of a key is not a second message. */
  readonly venueHas = new Map<string, SendAction>();
  /** Every hand-over to the gateway, repeats too. */
  readonly handedOver: string[] = [];
  readonly desk: string[] = [];
  readonly refusals: string[] = [];
  readonly notices: string[] = [];
  readonly flags: string[] = [];

  constructor(slot = SLOT) {
    const t = slot.toISOString();
    this.b = createBooking({ id: `bk-${++seq}`, planId: 'plan-1', organiserId: 'user-org', attempt: 1, details: { placeId: 'place-fake-1', slot: t, windowFrom: t, windowTo: t, partySize: 6, tableName: 'Amani', notes: null } });
  }
  approval(action: ApprovalRecord['action'], details: ApprovalDetails): ApprovalRecord {
    return { id: `ap-${++seq}`, userId: 'user-org', action, targetTable: 'bookings', targetId: this.b.id, details, expiresAt: new Date(this.now.getTime() + 30 * MIN).toISOString(), usedAt: null };
  }
  private facts() {
    return { venue: { exists: this.optedIn, optedOut: false, paused: false }, pauses: { agent: this.paused, venue: false, city: false } };
  }
  async do(ev: BookingEvent) {
    const ports: ExecutorPorts = {
      sendFacts: async () => this.facts(),
      send: async (_b, a) => {
        const answer = this.gateway();
        this.handedOver.push(a.step);
        if (answer === 'accepted') this.venueHas.set(a.key, a);
        return answer;
      },
      schedule: async () => {},
      cancelTimer: async () => {},
      record: async (_b, a) => {
        if (a.type === 'log_refusal') this.refusals.push(a.reason);
        if (a.type === 'notify_organiser') this.notices.push(a.notice);
        if (a.type === 'flag_venue_ops') this.flags.push(a.reason);
        if (a.type === 'hand_to_desk') this.desk.push(a.reason);
      },
    };
    const r = await drive(this.b, ev, this.now, ports);
    this.b = r.booking;
    return r.first;
  }
  /** Fires the next timer (of this kind) at its time. */
  async timer(kind?: string, over: Partial<Extract<BookingEvent, { type: 'timer_fired' }>> = {}): Promise<boolean> {
    const t = [...this.b.timers].sort((x, y) => x.dueAt.localeCompare(y.dueAt)).find((x) => !kind || x.kind === kind);
    if (!t) return false;
    this.now = new Date(Math.max(this.now.getTime(), new Date(t.dueAt).getTime()));
    await this.do({ type: 'timer_fired', timerId: t.id, ctx: { ...this.facts(), venue: { ...this.facts().venue, openNow: true }, attempt: 1, others: [] }, ...over });
    return true;
  }
  /** Fires every timer up to this time. */
  async until(at: Date) {
    for (let i = 0; i < 2000; i++) {
      const next = this.b.timers.map((t) => t.dueAt).sort()[0];
      if (!next || new Date(next).getTime() > at.getTime()) break;
      await this.timer();
    }
    this.now = new Date(Math.max(this.now.getTime(), at.getTime()));
  }
  reply(answer: VenueReply['answer'], over: Partial<VenueReply> = {}) {
    this.now = new Date(this.now.getTime() + MIN);
    return this.do({ type: 'venue_reply', messageId: `in-${++seq}`, answer, confidence: 0.99, ...over });
  }
  notes(): string[] {
    return [...this.venueHas.values()].filter((a) => ENDING.includes(a.step)).map((a) => a.step);
  }
  words(): string {
    return bookingStatus(this.b).detail;
  }
}

/** The request is with the venue, in this state. */
async function runIn(state: BookingState, slot = SLOT): Promise<Run> {
  const r = new Run(slot);
  const ctx = { venue: { exists: true, optedOut: false, paused: false, openNow: true }, pauses: { agent: false, venue: false, city: false }, attempt: 1, others: [] };
  await r.do({ type: 'approve', approval: r.approval('booking_send', requestApprovalDetails(r.b)), ctx });
  const status = (s: 'delivered' | 'read') => r.do({ type: 'message_status', key: r.b.requestKey!, status: s });
  const steps: Partial<Record<BookingState, () => Promise<unknown>>> = {
    sent: async () => {},
    delivered: () => status('delivered'),
    read: () => status('read'),
    followed_up: () => r.timer('reply_window'),
    waiting: () => r.reply('NEEDS_INFO', { asks: ['name'] }),
    needs_info: () => r.reply('NEEDS_INFO', { asks: ['other'] }),
    clarifying: () => r.reply('UNCLEAR'),
    counter_offered: () => r.reply('OTHER_TIME', { offer: { slot: OFFER.toISOString() } }),
    deposit_info: () => r.reply('DEPOSIT', { deposit: { amountMinor: 100_000, currency: 'KES' } }),
    human_review: async () => { await r.reply('UNCLEAR'); await r.reply('UNCLEAR'); },
    no_reply: () => r.timer('final_window'),
    confirmed: () => r.reply('YES'),
  };
  await steps[state]!();
  expect(r.b.state).toBe(state);
  return r;
}

const OPEN: BookingState[] = ['sent', 'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info', 'counter_offered', 'deposit_info', 'human_review', 'no_reply'];
const END: Record<string, { from: BookingState[]; end: (r: Run) => Promise<unknown>; to: BookingState | 'same' }> = {
  'the person withdraws': { from: OPEN, end: (r) => r.do({ type: 'withdraw', reason: 'organiser' }), to: 'withdrawn' },
  'the person says no to the other time': { from: ['counter_offered'], end: (r) => r.do({ type: 'decline_counter' }), to: 'declined' },
  'the person cancels the table': {
    from: ['confirmed'], to: 'cancelled_by_user',
    end: (r) => r.do({ type: 'cancel', approval: r.approval('booking_cancel', { placeId: 'place-fake-1', slot: r.b.confirmed!.slot, partySize: 6 }) }),
  },
  // The plan changed: the hard stop is where such a request ends. Too old is the same step with the plan unchanged.
  'too old, or the plan changed': { from: OPEN, end: (r) => r.timer('hard_stop', { tellVenue: true }), to: 'expired' },
  'the offer lapses': { from: ['counter_offered'], end: (r) => r.timer('counter_expiry'), to: 'no_reply' },
  'the plan is called off, or the account is gone': { from: OPEN, end: (r) => r.do({ type: 'withdraw', reason: 'plan_moved_on' }), to: 'withdrawn' },
  'another table is taken': { from: ['no_reply'], end: (r) => r.do({ type: 'own_table_booked' }), to: 'same' },
};
const rows = Object.entries(END).flatMap(([how, e]) => e.from.map((from) => ({ how, from, end: e.end, to: e.to })));

const WROTE = 'We wrote to the venue that you no longer need the table.';
/** Told: sent once, recorded, and said only once the host says that it arrived. Until then: "We wrote to the venue". */
async function told(r: Run, status: 'delivered' | 'read' = 'delivered') {
  expect(r.notes()).toHaveLength(1);
  expect(r.b.closingNote?.state).toBe('sent');
  expect(noteWaiting(r.b)).toBe(false);
  expect(venueWritten(r.b)).toBe(true);
  expect(venueTold(r.b)).toBe(false);
  const says = ['withdrawn', 'cancelled_by_user'].includes(r.b.state);
  if (says) expect(r.words()).toBe(WROTE);
  expect(r.words()).not.toMatch(/told/);
  await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status });
  expect(venueTold(r.b)).toBe(true);
  if (r.b.state === 'cancelled_by_user') expect(r.words()).toBe('The venue was told.');
  if (r.b.state === 'withdrawn') expect(r.words()).toBe('The venue was told you no longer need the table.');
  expect(r.words()).not.toMatch(/not been told/);
}
function notTold(r: Run, words: RegExp) {
  expect(r.notes()).toEqual([]);
  expect(venueTold(r.b)).toBe(false);
  expect(r.b.closingNote?.state).not.toBe('sent');
  expect(r.words()).toMatch(words);
  expect(r.words()).not.toMatch(/was told/);
}
const YET = /has not been told yet\. We tell them as soon as we can/;
const NEVER = /has not been told( yet)?\. Call them/;

describe.each(rows.map((x) => [x.how, x.from, x] as const))('%s, from %s', (_how, from, { end, to }) => {
  const ended = (r: Run) => expect(r.b.state).toBe(to === 'same' ? from : to);

  it('the agent runs: told at once, and never again', async () => {
    const r = await runIn(from);
    await end(r);
    ended(r);
    await told(r);
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.notes()).toHaveLength(1);
  });

  it('paused, never lifted: not told, and it says so, before and after the table', async () => {
    const r = await runIn(from);
    r.paused = true;
    await end(r);
    ended(r);
    notTold(r, YET);
    expect(r.refusals.some((x) => /agent_paused/.test(x))).toBe(true);
    expect(r.flags).toEqual([]); // the venue did nothing wrong
    await r.until(new Date(OFFER.getTime() + 4 * HOUR));
    notTold(r, NEVER);
    expect(r.words()).not.toMatch(YET);
    expect(r.b.timers).toEqual([]);
    expect(r.notices).toContain('venue_not_told');
  });

  it('paused and lifted before the table: told once', async () => {
    const r = await runIn(from);
    r.paused = true;
    await end(r);
    const used = r.b.messagesSent;
    await r.until(new Date(r.now.getTime() + 12 * MIN));
    notTold(r, YET);
    r.paused = false;
    await r.until(new Date(r.now.getTime() + 6 * MIN));
    // At the hard stop the table is 2 hours away: a note goes, a cancel that late would not.
    await told(r);
    expect(r.b.messagesSent).toBe(used); // the same message, so one of the six
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.notes()).toHaveLength(1);
  });

  it('all messages are used: not told, and it says so', async () => {
    const r = await runIn(from);
    r.b = { ...r.b, messagesSent: LIMITS.messageBudget };
    await end(r);
    ended(r);
    notTold(r, NEVER);
    expect(r.refusals.some((x) => /^message_budget/.test(x))).toBe(true);
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    notTold(r, NEVER);
    expect(r.b.messagesSent).toBe(LIMITS.messageBudget);
  });

  it('the send fails once: not told until the next try, then once', async () => {
    const r = await runIn(from);
    r.gateway = () => 'failed_temp';
    await end(r);
    ended(r);
    notTold(r, YET);
    r.gateway = () => 'accepted';
    await r.until(new Date(r.now.getTime() + 11_000));
    await told(r);
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.notes()).toHaveLength(1);
  });

  it('the send fails for hours: not told, and it says so', async () => {
    const r = await runIn(from);
    r.gateway = () => 'failed_temp';
    await end(r);
    await r.until(new Date(r.now.getTime() + 10 * MIN));
    ended(r);
    notTold(r, NEVER);
    expect(r.notices).toContain('venue_not_told');
    await r.until(new Date(OFFER.getTime() + 4 * HOUR));
    notTold(r, NEVER);
    expect(r.b.timers).toEqual([]);
  });

  it('it left and came back as failed: no longer told, and it is not sent twice', async () => {
    const r = await runIn(from);
    await end(r);
    await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status: 'failed' });
    expect(venueTold(r.b)).toBe(false);
    expect(r.words()).toMatch(NEVER);
    await r.until(new Date(OFFER.getTime() + 4 * HOUR));
    expect(r.notes()).toHaveLength(1);
    expect(r.words()).not.toMatch(/was told/);
  });
});

describe('a note that waits', () => {
  async function waiting(from: BookingState = 'sent', slot = SLOT): Promise<Run> {
    const r = await runIn(from, slot);
    r.paused = true;
    await r.do({ type: 'withdraw', reason: 'organiser' });
    expect(noteWaiting(r.b)).toBe(true);
    return r;
  }

  it('lifted at night: it waits for the opening at 9 and goes once', async () => {
    const r = await waiting();
    await r.until(eat('2026-12-04T23:00'));
    r.paused = false;
    await r.until(eat('2026-12-05T08:59'));
    expect(r.notes()).toEqual([]);
    expect(r.words()).toMatch(YET);
    await r.until(eat('2026-12-05T09:00'));
    await told(r);
  });

  it('lifted at night with the table before the opening: it does not go, and the person hears it', async () => {
    const r = await waiting('sent', eat('2026-12-04T23:30'));
    await r.until(eat('2026-12-04T22:00'));
    r.paused = false;
    await r.until(eat('2026-12-04T22:06'));
    notTold(r, NEVER);
    expect(r.notices).toContain('venue_not_told');
    expect(r.refusals.at(-1)).toMatch(/^quiet_hours/);
    expect(r.b.timers).toEqual([]);
  });

  it('a cancel lifted inside 2 hours of the table is not sent: the person is told to call', async () => {
    const r = await runIn('confirmed');
    r.paused = true;
    await END['the person cancels the table']!.end(r);
    await r.until(new Date(SLOT.getTime() - HOUR));
    r.paused = false;
    await r.until(new Date(SLOT.getTime() - 50 * MIN));
    notTold(r, NEVER);
    expect(r.words()).not.toMatch(YET);
  });

  it('the plan has a table there again: the note is dropped', async () => {
    const r = await waiting();
    r.paused = false;
    await r.timer('closing_note', { tellVenue: false });
    notTold(r, NEVER);
    expect(r.b.timers).toEqual([]);
    expect(r.refusals.at(-1)).toMatch(/table_wanted_again/);
  });

  it('the venue says stop: nothing goes, also after the lift', async () => {
    const r = await waiting();
    await r.reply('STOP');
    r.paused = false;
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    notTold(r, NEVER);
  });

  it('the person says they told the venue: the cancel does not go as well', async () => {
    const r = await runIn('confirmed');
    r.paused = true;
    await END['the person cancels the table']!.end(r);
    await r.do({ type: 'organiser_told_venue' });
    expect(r.words()).toBe('The venue was told.');
    r.paused = false;
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.notes()).toEqual([]);
  });

  it('it waits past the venue’s 24-hour window: it goes as the approved closing template', async () => {
    const r = await runIn('counter_offered', eat('2026-12-07T20:00'));
    r.paused = true;
    await r.do({ type: 'decline_counter' });
    await r.until(eat('2026-12-05T13:00'));
    r.paused = false;
    await r.until(eat('2026-12-05T13:06'));
    expect([...r.venueHas.values()].at(-1)).toMatchObject({ step: 'closing', mode: 'template', template: 'venue_booking_closed' });
    await told(r);
  });

  it('a request with another table taken ends while the note still waits: one note, not two', async () => {
    const r = await runIn('no_reply');
    r.paused = true;
    await r.do({ type: 'own_table_booked' });
    await r.timer('hard_stop', { tellVenue: true });
    expect(r.b.state).toBe('expired');
    notTold(r, YET);
    r.paused = false;
    await r.until(new Date(r.now.getTime() + 6 * MIN));
    await told(r);
  });

  it('after hours of failures the next end tries the same message once more', async () => {
    const r = await runIn('no_reply');
    r.gateway = () => 'failed_temp';
    await r.do({ type: 'own_table_booked' });
    await r.until(new Date(r.now.getTime() + 10 * MIN));
    notTold(r, NEVER);
    const used = r.b.messagesSent;
    r.gateway = () => 'accepted';
    await r.do({ type: 'withdraw', reason: 'organiser' });
    await told(r);
    expect(r.b.messagesSent).toBe(used);
  });

  it('a delivery that arrives after a failed answer counts: told, and not sent again', async () => {
    const r = await runIn('sent');
    r.gateway = () => 'failed_temp';
    await r.do({ type: 'withdraw', reason: 'organiser' });
    await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status: 'delivered' });
    expect(r.words()).toMatch(/was told/);
    r.gateway = () => 'accepted';
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.notes()).toEqual([]);
  });

  it('a refusal that is not a pause is final: not told', async () => {
    const r = await runIn('sent');
    r.optedIn = false;
    await r.do({ type: 'withdraw', reason: 'organiser' });
    notTold(r, NEVER);
    expect(noteWaiting(r.b)).toBe(false);
  });

  it('a yes after the end from a venue that was not told goes to the desk', async () => {
    const r = await runIn('sent');
    r.paused = true;
    await r.timer('hard_stop', { tellVenue: true });
    const first = await r.reply('YES');
    expect(first.actions.some((a) => a.type === 'hand_to_desk')).toBe(true);
  });

  it('a booking from before the note was recorded: nobody knows if it arrived, so it says that we wrote', async () => {
    const r = await runIn('sent');
    await r.do({ type: 'withdraw', reason: 'organiser' });
    delete r.b.closingNote;
    expect(r.words()).toBe(WROTE);
  });
});

describe('pxagent3-fix1: the hours of a note that is late or sent again', () => {
  it('a quick retry handled hours later, at night: it waits for 9 and goes once', async () => {
    const r = await runIn('sent');
    r.gateway = () => 'failed_temp';
    await r.do({ type: 'withdraw', reason: 'organiser' });
    r.gateway = () => 'accepted';
    r.now = eat('2026-12-04T22:30');
    await r.timer('send_retry');
    expect(r.notes()).toEqual([]);
    expect(r.words()).toMatch(YET);
    await r.until(eat('2026-12-05T08:59'));
    expect(r.notes()).toEqual([]);
    await r.until(eat('2026-12-05T09:00'));
    await told(r);
  });

  it('a hard stop handled late, at night: the note is not handed over, and it says so', async () => {
    const r = await runIn('sent', eat('2026-12-05T01:00'));
    r.now = eat('2026-12-04T23:40'); // due at 23:00
    await r.timer('hard_stop', { tellVenue: true });
    expect(r.b.state).toBe('expired');
    notTold(r, NEVER);
    expect(r.handedOver).toEqual(['request']);
    expect(r.notices).toContain('venue_not_told');
  });

  it('a note at the tap goes at night, as before', async () => {
    const r = await runIn('sent');
    r.now = eat('2026-12-04T23:00');
    await r.do({ type: 'withdraw', reason: 'organiser' });
    await told(r);
  });

  it('an owed note sent again by the hard stop at night does not go', async () => {
    const r = await runIn('no_reply', eat('2026-12-05T01:00'));
    r.gateway = () => 'failed_temp';
    await r.do({ type: 'own_table_booked' });
    await r.until(new Date(r.now.getTime() + 10 * MIN));
    r.gateway = () => 'accepted';
    await r.timer('hard_stop', { tellVenue: true });
    notTold(r, NEVER);
  });
});

describe('pxagent3-fix1: failed is not told, and a stop is a stop', () => {
  it('no answer, another table taken, the note comes back as failed: the hard stop does not send it again', async () => {
    const r = await runIn('no_reply');
    await r.do({ type: 'own_table_booked' });
    await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status: 'failed' });
    const before = r.handedOver.length;
    await r.timer('hard_stop', { tellVenue: true });
    expect(r.b.state).toBe('expired');
    expect(r.handedOver).toHaveLength(before);
    expect(venueTold(r.b)).toBe(false);
    expect(r.words()).toMatch(NEVER);
  });

  it('the desk took over, so no message is in flight any more: failed still counts', async () => {
    const r = await runIn('no_reply');
    await r.do({ type: 'own_table_booked' });
    r.b = { ...r.b, pendingSends: [] };
    await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status: 'failed' });
    expect(r.b.closingNote).toMatchObject({ state: 'not_sent', bounced: true });
    expect(venueTold(r.b)).toBe(false);
  });

  it('a nudge that came back as failed is not said to have been sent', async () => {
    const r = await runIn('followed_up');
    expect(bookingStatus(r.b).headline).not.toBe('No answer from the venue yet');
    const key = [...r.venueHas.values()].find((a) => a.step === 'followup')!.key;
    await r.do({ type: 'message_status', key, status: 'failed' });
    expect(bookingStatus(r.b).headline).toBe('No answer from the venue yet');
    expect(`${bookingStatus(r.b).headline} ${r.words()}`).not.toMatch(/nudge/i);
  });

  it('a question to the venue that came back as failed goes to the desk, and is not said to have been asked', async () => {
    const r = await runIn('clarifying');
    const key = [...r.venueHas.values()].find((a) => a.step === 'clarify')!.key;
    await r.do({ type: 'message_status', key, status: 'failed' });
    expect(r.desk.at(-1)).toMatch(/clarify was not delivered/);
    expect(r.words()).not.toMatch(/asked the venue/);
  });

  it('the caller says the venue stopped in another request: no nudge, and none is claimed', async () => {
    const r = await runIn('sent');
    r.b = { ...r.b, venueOptedOut: true };
    await r.timer('reply_window');
    expect(r.b.state).toBe('sent');
    expect(r.b.followUpSent).toBe(false);
    expect(r.handedOver).toEqual(['request']);
  });

  it('a note waits and the venue stopped in another request: given up, and the person hears it', async () => {
    const r = await runIn('sent');
    r.paused = true;
    await r.do({ type: 'withdraw', reason: 'organiser' });
    r.paused = false;
    r.b = { ...r.b, venueOptedOut: true };
    await r.timer('closing_note');
    notTold(r, NEVER);
    expect(r.notices).toContain('venue_not_told');
    expect(r.refusals.at(-1)).toMatch(/^venue_opted_out/);
  });

  it('a note starts to wait on a request the desk may still take: the desk is told once', async () => {
    const r = await runIn('no_reply');
    r.paused = true;
    await r.do({ type: 'own_table_booked' });
    await r.timer('closing_note');
    expect(r.desk.filter((x) => /still has to hear/.test(x))).toHaveLength(1);
  });
});

describe('pxagent3-fix2: "was told" only when the host says that the note arrived', () => {
  it.each(['withdraw', 'cancel'] as const)('%s, and the host never answers: it says we wrote, also after the table', async (how) => {
    const r = await runIn(how === 'withdraw' ? 'sent' : 'confirmed');
    await END[how === 'withdraw' ? 'the person withdraws' : 'the person cancels the table']!.end(r);
    expect(r.words()).toBe(WROTE);
    await r.until(new Date(SLOT.getTime() + 4 * HOUR));
    expect(r.words()).toBe(WROTE);
    expect(r.notes()).toHaveLength(1);
  });

  it('a cancel that has not arrived keeps the call button', async () => {
    const r = await runIn('confirmed');
    await END['the person cancels the table']!.end(r);
    expect(bookingStatus(r.b).actions).toContain('call_yourself');
    await told(r);
    expect(bookingStatus(r.b).actions).not.toContain('call_yourself');
  });

  it('read without delivered counts too', async () => {
    const r = await runIn('sent');
    await r.do({ type: 'withdraw', reason: 'organiser' });
    await told(r, 'read');
  });

  it('the desk took over, so no message is in flight any more: word that it arrived still counts', async () => {
    const r = await runIn('sent');
    await r.do({ type: 'withdraw', reason: 'organiser' });
    r.b = { ...r.b, pendingSends: [] };
    await told(r);
  });

  it('delivered, and then failed: not told', async () => {
    const r = await runIn('sent');
    await r.do({ type: 'withdraw', reason: 'organiser' });
    await told(r);
    await r.do({ type: 'message_status', key: r.b.closingNote!.action!.key, status: 'failed' });
    expect(venueTold(r.b)).toBe(false);
    expect(r.words()).toMatch(NEVER);
  });
});

describe('pxagent3-fix2: a message failed for a moment, and the venue then said stop to another group', () => {
  async function failedThenStop(from: BookingState, act: (r: Run) => Promise<unknown>): Promise<Run> {
    const r = await runIn(from);
    r.gateway = () => 'failed_temp';
    await act(r);
    r.gateway = () => 'accepted';
    r.b = { ...r.b, venueOptedOut: true };
    const before = r.handedOver.length;
    await r.timer('send_retry');
    expect(r.handedOver).toHaveLength(before);
    expect(r.b.pendingSends).toEqual([]);
    expect(r.refusals.at(-1)).toMatch(/^venue_opted_out/);
    return r;
  }
  const all = (r: Run) => `${bookingStatus(r.b).headline} ${r.words()}`;

  it('the nudge: it does not say that the venue was nudged', async () => {
    const r = await failedThenStop('sent', (x) => x.timer('reply_window'));
    expect(all(r)).not.toMatch(/nudge|reminder/i);
  });

  it('the YES or NO question: it does not say that the venue was asked, and the desk goes on', async () => {
    const r = await failedThenStop('sent', (x) => x.reply('UNCLEAR'));
    expect(all(r)).not.toMatch(/asked the venue/i);
    expect(r.desk.at(-1)).toMatch(/clarify was not delivered/);
  });

  it('the yes to another time: it does not say that Tilly said yes', async () => {
    const r = await failedThenStop('counter_offered', (x) => x.do({
      type: 'accept_counter', approval: x.approval('counter_accept', { placeId: 'place-fake-1', slot: x.b.counter!.slot, partySize: x.b.counter!.partySize, tableName: 'Amani' }),
    }));
    expect(r.b.state).toBe('counter_offered');
    expect(all(r)).not.toMatch(/said yes/i);
    expect(r.notices).toContain('send_failed');
  });
});
