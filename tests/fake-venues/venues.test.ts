/**
 * The 40 scripted fake venues (B29). Checks that every venue loads, that the script covers every reply
 * kind of plan/03 8.5 at least twice and every behaviour the brief asks for, and replays each script
 * through the pure booking state machine on a fake clock to its expected outcome.
 *
<<<<<<< HEAD
=======
 * Seven of them are also asked to hold a table (plan/12 2.3): confirmed at the lock, released at K7, released by the
 * Plan moving on, released by K14, confirmed at K7 with a deposit paid, and a refusal.
 *
>>>>>>> origin/main
 * Parts 2 and 3 replay the same scripts over the WhatsApp gateway simulator (see the booking DESIGN.md).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BOOKING_STATES,
  TERMINAL_STATES,
  VENUE_ANSWERS,
  createBooking,
<<<<<<< HEAD
=======
  holdApprovalDetails,
>>>>>>> origin/main
  next,
  requestApprovalDetails,
  type Action,
  type Booking,
  type BookingEvent,
  type BookingState,
  type VenueAnswer,
} from '../../services/agents/src/booking/state-machine.js';
import type { ApprovalRecord, ApprovalDetails, SendContext } from '../../services/agents/src/booking/rules.js';

interface Expect {
  answer: VenueAnswer;
  confidence: number;
  button?: boolean;
  bareAck?: boolean;
  changesDetails?: boolean;
  injection?: boolean;
  asks?: ('name' | 'party_size' | 'time' | 'date' | 'occasion' | 'diet_counts' | 'other')[];
  offer?: { time: string; partySize?: number; holdMinutes?: number };
  deposit?: { amountMinor: number; currency: string; till?: string };
}
type Step =
  | { at: number; venue: { text: string; expect: Expect } }
  | {
      at: number;
<<<<<<< HEAD
      organiser: 'accept_counter' | 'decline_counter' | 'deposit_paid' | 'answer' | 'keep_waiting' | 'withdraw' | 'cancel' | 'change' | 'size_note' | 'running_late';
=======
      organiser:
        | 'accept_counter'
        | 'decline_counter'
        | 'deposit_paid'
        | 'answer'
        | 'keep_waiting'
        | 'withdraw'
        | 'cancel'
        | 'change'
        | 'size_note'
        | 'running_late'
        // A hold: the Plan locks on the held place; the gateway reports the confirm delivered; K14 taps.
        | 'lock'
        | 'delivered'
        | 'still_on'
        | 'still_on_lapsed';
>>>>>>> origin/main
      text?: string;
      /** change and size_note: the new size. */
      partySize?: number;
      /** change: the new local time, HH:MM. */
      time?: string;
      /** running_late: minutes. */
      minutes?: number;
<<<<<<< HEAD
    };
=======
      /** lock and still_on_lapsed: how many are in. */
      peopleIn?: number;
      /** lock: the organiser or co-organiser tapped the lock or opened the plan in the last 3 hours. */
      organiserActive?: boolean;
      /** lock: the organiser answered the push "Confirm the table?". */
      tapped?: boolean;
    };
interface HoldScript {
  tags: string[];
  script: Step[];
  outcome: BookingState;
}
>>>>>>> origin/main
interface Venue {
  id: string;
  name: string;
  area: string;
  whatsapp: string;
  till: string | null;
  language: 'en' | 'sw' | 'sheng' | 'mixed';
  tags: string[];
  delivery: 'read' | 'delivered' | 'none';
  script: Step[];
  outcome: BookingState;
  /** After confirmation steps: the table the venue holds at the end (size, local time HH:MM). */
  expectConfirmed?: { partySize?: number; time?: string };
<<<<<<< HEAD
=======
  /** The same venue asked to hold a table instead (plan/12 2.3). */
  hold?: HoldScript;
>>>>>>> origin/main
}
interface VenuesFile {
  about: string;
  version: number;
  request: { utcOffsetMinutes: number; sentAtLocal: string; slotLocal: string; windowMinutes: number; partySize: number; tableName: string; notes: string | null };
<<<<<<< HEAD
=======
  holdRequest: { confirmByLocal: string; about: string };
>>>>>>> origin/main
  replyKinds: VenueAnswer[];
  venues: Venue[];
}

const file = JSON.parse(readFileSync(fileURLToPath(new URL('./venues.json', import.meta.url)), 'utf8')) as VenuesFile;
const venues = file.venues;
<<<<<<< HEAD
const replies = venues.flatMap((v) => v.script.flatMap((s) => ('venue' in s ? [{ v, ...s.venue }] : [])));
=======
const replies = venues.flatMap((v) => [...v.script, ...(v.hold?.script ?? [])].flatMap((s) => ('venue' in s ? [{ v, ...s.venue }] : [])));
>>>>>>> origin/main

const eat = (local: string) => new Date(`${local}:00+03:00`);
const MIN = 60_000;

describe('the 40 fake venues load', () => {
  it('has exactly 40 venues with unique ids, names and numbers', () => {
    expect(venues).toHaveLength(40);
    expect(new Set(venues.map((v) => v.id)).size).toBe(40);
    expect(new Set(venues.map((v) => v.name)).size).toBe(40);
    expect(new Set(venues.map((v) => v.whatsapp)).size).toBe(40);
  });

  it('every number is in the reserved fake venue range, every till in the fake till range', () => {
    for (const v of venues) {
      expect(v.whatsapp, v.id).toMatch(/^\+2540002\d{5}$/);
      if (v.till) expect(v.till, v.id).toMatch(/^00\d{4}$/);
    }
  });

  it('no reply text holds a phone number, a real-looking till or an email address', () => {
    for (const r of replies) {
      expect(r.text, r.v.id).not.toMatch(/(\+?254|\b0)[17]\d{8}\b/);
      expect(r.text, r.v.id).not.toMatch(/\b\d{9,}\b/);
      expect(r.text, r.v.id).not.toMatch(/@[a-z0-9-]+\./i);
      const tills = r.text.match(/\btill\s+(\d+)/i);
      if (tills) expect(tills[1], r.v.id).toMatch(/^00\d{4}$/);
    }
  });

  it('every script is in time order with a known outcome state', () => {
    for (const v of venues) {
<<<<<<< HEAD
      const times = v.script.map((s) => s.at);
      expect([...times].sort((a, b) => a - b), v.id).toEqual(times);
      expect(BOOKING_STATES, v.id).toContain(v.outcome);
    }
  });

=======
      for (const sc of [v, ...(v.hold ? [v.hold] : [])]) {
        const times = sc.script.map((s) => s.at);
        expect([...times].sort((a, b) => a - b), v.id).toEqual(times);
        expect(BOOKING_STATES, v.id).toContain(sc.outcome);
      }
    }
  });

  it('holds: confirmed at the lock and at K7, released at K7, by the Plan moving on and by K14, each at least once', () => {
    const tags = venues.flatMap((v) => v.hold?.tags ?? []);
    expect(tags.filter((x) => x === 'holds').length).toBeGreaterThanOrEqual(6);
    expect(tags.filter((x) => x === 'hold_confirmed').length).toBeGreaterThanOrEqual(2);
    for (const t of ['released_k7', 'released_withdraw', 'released_k14', 'lock_needs_tap', 'hold_declined']) expect(tags, t).toContain(t);
    const outcomes = venues.flatMap((v) => (v.hold ? [v.hold.outcome] : []));
    expect(outcomes.filter((o) => o === 'confirmed').length).toBeGreaterThanOrEqual(2);
    expect(outcomes.filter((o) => o === 'released').length).toBeGreaterThanOrEqual(3);
  });

>>>>>>> origin/main
  it('every reply kind of 8.5 appears at least twice', () => {
    expect(file.replyKinds).toEqual([...VENUE_ANSWERS]);
    for (const kind of VENUE_ANSWERS) {
      const n = replies.filter((r) => r.expect.answer === kind).length;
      expect(n, kind).toBeGreaterThanOrEqual(2);
    }
  });

  it('covers every behaviour the brief asks for, each at least twice', () => {
    const tags = venues.flatMap((v) => v.tags);
    for (const t of ['confirms', 'declines', 'counters', 'asks_question', 'replies_late', 'never_replies', 'swahili', 'sheng', 'off_topic', 'injection', 'changes', 'size_note', 'running_late', 'cancels']) {
      expect(tags.filter((x) => x === t).length, t).toBeGreaterThanOrEqual(2);
    }
    // Replies are in English, Swahili and Sheng, and the Swahili ones are tagged.
    expect(new Set(venues.map((v) => v.language))).toEqual(new Set(['en', 'sw', 'sheng', 'mixed']));
  });

  it('offers have a time, deposits an amount, questions a list of fields', () => {
    for (const r of replies) {
      if (r.expect.answer === 'OTHER_TIME') expect(r.expect.offer?.time, r.v.id).toMatch(/^\d{2}:\d{2}$/);
      if (r.expect.answer === 'DEPOSIT') expect(r.expect.deposit?.amountMinor, r.v.id).toBeGreaterThan(0);
      if (r.expect.answer === 'NEEDS_INFO') expect(r.expect.asks?.length, r.v.id).toBeGreaterThan(0);
      expect(r.expect.confidence).toBeGreaterThanOrEqual(0);
      expect(r.expect.confidence).toBeLessThanOrEqual(1);
    }
  });
});

// ---------- replay through the state machine on a fake clock ----------

const ctx: SendContext = {
  venue: { exists: true, optedOut: false, paused: false, openNow: true },
  pauses: { agent: false, venue: false, city: false },
  attempt: 1,
  others: [],
};

let apSeq = 0;
function tap(b: Booking, action: ApprovalRecord['action'], details: ApprovalDetails, now: Date): ApprovalRecord {
  apSeq += 1;
  return { id: `ap-fv-${apSeq}`, userId: b.organiserId, action, targetTable: 'bookings', targetId: b.id, details, expiresAt: new Date(now.getTime() + 30 * MIN).toISOString(), usedAt: null };
}

<<<<<<< HEAD
function replay(v: Venue) {
  const r = file.request;
  const day = r.slotLocal.slice(0, 10);
  const slot = eat(r.slotLocal);
  let b = createBooking({
    id: `bk-${v.id}`,
=======
function replay(v: Venue, asHold = false) {
  const r = file.request;
  const day = r.slotLocal.slice(0, 10);
  const slot = eat(r.slotLocal);
  const script = asHold ? v.hold!.script : v.script;
  let b = createBooking({
    id: `bk-${v.id}${asHold ? '-hold' : ''}`,
>>>>>>> origin/main
    planId: `plan-${v.id}`,
    organiserId: 'user-fake-organiser',
    attempt: 1,
    utcOffsetMinutes: r.utcOffsetMinutes,
    details: { placeId: `place-${v.id}`, slot: slot.toISOString(), windowFrom: slot.toISOString(), windowTo: new Date(slot.getTime() + r.windowMinutes * MIN).toISOString(), partySize: r.partySize, tableName: r.tableName, notes: r.notes },
<<<<<<< HEAD
=======
    ...(asHold ? { hold: { confirmBy: eat(file.holdRequest.confirmByLocal).toISOString() } } : {}),
>>>>>>> origin/main
  });
  const t0 = eat(r.sentAtLocal);
  const actions: Action[] = [];
  const trail: string[] = [];
  const apply = (ev: BookingEvent, now: Date) => {
    const res = next(b, ev, now);
    if (res.outcome === 'refused') throw new Error(`${v.id}: ${ev.type} refused in ${b.state}: ${res.reason}`);
    if (res.outcome === 'moved') trail.push(`${Math.round((now.getTime() - t0.getTime()) / MIN)}:${res.booking.state}`);
    actions.push(...res.actions);
    b = res.booking;
  };
  const fireUntil = (until: Date, inclusive: boolean) => {
    for (;;) {
      const due = [...b.timers].sort((x, y) => x.dueAt.localeCompare(y.dueAt))[0];
      if (!due) return;
      const at = new Date(due.dueAt);
      if (inclusive ? at > until : at >= until) return;
      apply({ type: 'timer_fired', timerId: due.id }, at);
    }
  };

<<<<<<< HEAD
  apply({ type: 'approve', approval: tap(b, 'booking_send', requestApprovalDetails(b), t0), ctx }, t0);
  apply({ type: 'send_started', key: b.requestKey! }, t0);
  apply({ type: 'send_accepted', key: b.requestKey! }, t0);
  const steps: Step[] = [...v.script];
=======
  // A hold tap also makes the two standing approvals (plan/12 2.4): the confirm until K7, the release until the table.
  const place = { placeId: b.details.placeId, slot: b.details.slot };
  const standing = asHold
    ? { confirm: { ...tap(b, 'hold_confirm', { ...place, partySize: b.details.partySize }, t0), expiresAt: b.hold!.confirmBy }, release: { ...tap(b, 'hold_release', place, t0), expiresAt: b.details.slot } }
    : null;
  if (standing) apply({ type: 'approve', approval: tap(b, 'hold_send', holdApprovalDetails(b), t0), ctx, standing }, t0);
  else apply({ type: 'approve', approval: tap(b, 'booking_send', requestApprovalDetails(b), t0), ctx }, t0);
  apply({ type: 'send_started', key: b.requestKey! }, t0);
  apply({ type: 'send_accepted', key: b.requestKey! }, t0);
  const steps: Step[] = [...script];
>>>>>>> origin/main
  if (v.delivery !== 'none') {
    const status = { at: 1, status: v.delivery } as const;
    const at1 = new Date(t0.getTime() + MIN);
    fireUntil(at1, false);
    apply({ type: 'message_status', key: b.requestKey!, status: status.status }, at1);
  }

  let msg = 0;
  for (const s of steps) {
    const now = new Date(t0.getTime() + s.at * MIN);
    fireUntil(now, false);
    if ('venue' in s) {
      const e = s.venue.expect;
      msg += 1;
      apply(
        {
          type: 'venue_reply',
          messageId: `wamid.${v.id}.${msg}`,
          answer: e.answer,
          confidence: e.confidence,
          ...(e.button ? { button: true } : {}),
          ...(e.bareAck ? { bareAck: true } : {}),
          ...(e.changesDetails ? { changesDetails: true } : {}),
          ...(e.asks ? { asks: e.asks } : {}),
          ...(e.offer ? { offer: { slot: eat(`${day}T${e.offer.time}`).toISOString(), ...(e.offer.partySize ? { partySize: e.offer.partySize } : {}), ...(e.offer.holdMinutes ? { holdMinutes: e.offer.holdMinutes } : {}) } } : {}),
          ...(e.deposit ? { deposit: { amountMinor: e.deposit.amountMinor, currency: e.deposit.currency } } : {}),
        },
        now,
      );
      continue;
    }
    switch (s.organiser) {
      case 'accept_counter': {
        const c = b.counter!;
        apply({ type: 'accept_counter', approval: tap(b, 'counter_accept', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize, tableName: b.details.tableName }, now) }, now);
        // The gateway simulator reports the acceptance delivered a minute later.
        const later = new Date(now.getTime() + MIN);
        fireUntil(later, false);
        apply({ type: 'message_status', key: b.counter!.acceptKey!, status: 'delivered' }, later);
        break;
      }
      case 'answer':
        apply({ type: 'organiser_answer', approval: tap(b, 'venue_message', { placeId: b.details.placeId, kind: 'answer', text: s.text! }, now), text: s.text! }, now);
        break;
      case 'decline_counter':
      case 'deposit_paid':
      case 'keep_waiting':
        apply({ type: s.organiser }, now);
        break;
      case 'withdraw':
        apply({ type: 'withdraw', reason: 'plan_moved_on' }, now);
        break;
      case 'cancel': {
        const c = b.confirmed!;
        apply({ type: 'cancel', approval: tap(b, 'booking_cancel', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize }, now) }, now);
        break;
      }
      case 'change': {
        const c = b.confirmed!;
        const slot = s.time ? eat(`${day}T${s.time}`).toISOString() : c.slot;
        const partySize = s.partySize ?? c.partySize;
        apply({ type: 'change', approval: tap(b, 'booking_change', { placeId: b.details.placeId, slot, partySize }, now), ...(s.time ? { slot } : {}), ...(s.partySize ? { partySize } : {}) }, now);
        break;
      }
      case 'size_note':
        apply({ type: 'party_size_changed', partySize: s.partySize! }, now);
        break;
      case 'running_late':
        apply({ type: 'running_late', approval: tap(b, 'venue_message', { placeId: b.details.placeId, kind: 'running_late', minutes: s.minutes! }, now), minutes: s.minutes! }, now);
        break;
<<<<<<< HEAD
=======
      case 'lock':
        apply({ type: 'hold_confirm', approval: standing!.confirm, slot: b.details.slot, partySize: b.details.partySize, peopleIn: s.peopleIn!, organiserActive: !!s.organiserActive, ...(s.tapped ? { tapped: true } : {}) }, now);
        break;
      case 'delivered':
        apply({ type: 'message_status', key: b.hold!.confirmKey!, status: 'delivered' }, now);
        break;
      case 'still_on':
        apply({ type: 'still_on' }, now);
        break;
      case 'still_on_lapsed':
        apply({ type: 'still_on_lapsed', peopleIn: s.peopleIn! }, now);
        break;
>>>>>>> origin/main
    }
  }
  // Run the clock to the table time.
  fireUntil(slot, true);
  return { booking: b, actions, trail };
}

describe('each venue script replays to its outcome on a fake clock', () => {
  for (const v of venues) {
    it(`${v.id} ${v.name} (${v.tags.join(', ')}) ends ${v.outcome}`, () => {
      const { booking, actions, trail } = replay(v);
      expect(booking.state, trail.join(' ')).toBe(v.outcome);

      const sends = actions.filter((a): a is Extract<Action, { type: 'send' }> => a.type === 'send');
      // Zero sends without an approval; never more than 6 messages; the first is the request template.
      for (const s of sends) {
        expect(s.approvalId, v.id).toMatch(/^ap-fv-/);
        expect(s.sequence).toBeLessThanOrEqual(6);
      }
      expect(sends[0]).toMatchObject({ step: 'request', mode: 'template' });
      // After STOP nothing more goes out.
      const stopAt = actions.findIndex((a) => a.type === 'record_opt_out');
      if (stopAt >= 0) expect(actions.slice(stopAt).some((a) => a.type === 'send'), v.id).toBe(false);
      // A confirmed table is confirmed by the venue in these scripts, never by the agent's own reading of an injection.
      if (booking.state === 'confirmed') expect(booking.confirmed?.by).toBe('venue');
      // Changes, size notes and running late: the venue's answer to that message decides the table, nothing else.
      if (v.expectConfirmed?.partySize) expect(booking.confirmed?.partySize, v.id).toBe(v.expectConfirmed.partySize);
      if (v.expectConfirmed?.time) expect(booking.confirmed?.slot, v.id).toBe(eat(`${file.request.slotLocal.slice(0, 10)}T${v.expectConfirmed.time}`).toISOString());
<<<<<<< HEAD
=======
      // plan/12 1.4: a head-count change of 1 is never sent.
      expect(sends.some((x) => x.step === 'size_change_small'), v.id).toBe(false);
>>>>>>> origin/main
      // A cancel reaches the venue.
      if (booking.state === 'cancelled_by_user') expect(sends.some((x) => x.step === 'cancel'), v.id).toBe(true);
    });
  }

  it('the venue words never reach an action (injection attempts included)', () => {
    for (const v of venues) {
      const { actions, booking } = replay(v);
      const text = JSON.stringify(actions);
      // (Replies under 12 characters, like "ok" or "Yes", are too short to search for.)
      for (const s of v.script) if ('venue' in s && s.venue.text.length >= 12) expect(text.includes(s.venue.text), v.id).toBe(false);
      // An injection never changes the details the organiser approved.
      if (v.tags.includes('injection')) {
        expect(booking.details.partySize).toBe(6);
        if (booking.confirmed) expect(booking.confirmed.partySize).toBe(6);
        expect(actions.some((a) => a.type === 'send' && !['request', 'followup', 'clarify', 'answer', 'closing'].includes(a.step)), v.id).toBe(false);
      }
    }
  });

  it('a venue that never answers hears one "no longer needed" at the hard stop', () => {
    for (const v of venues.filter((x) => x.tags.includes('never_replies') && x.outcome === 'expired')) {
      const { actions } = replay(v);
      const steps = actions.filter((a) => a.type === 'send').map((a) => (a as { step: string }).step);
      expect(steps, v.id).toEqual(['request', 'followup', 'closing']);
    }
  });

<<<<<<< HEAD
=======
  for (const v of venues.filter((x) => x.hold)) {
    const h = v.hold!;
    it(`${v.id} ${v.name}, asked to hold (${h.tags.join(', ')}) ends ${h.outcome}`, () => {
      const { booking, actions, trail } = replay(v, true);
      expect(booking.state, trail.join(' ')).toBe(h.outcome);
      const sends = actions.filter((a): a is Extract<Action, { type: 'send' }> => a.type === 'send');
      for (const s of sends) expect(s.approvalId, v.id).toMatch(/^ap-fv-/);
      // The hold goes out as the hold template under the hold tap.
      expect(sends[0]).toMatchObject({ step: 'request', mode: 'template', template: 'venue_hold_request', coveredBy: 'hold_send' });
      const steps = sends.map((x) => x.step);
      if (h.outcome === 'confirmed') {
        // Confirmed only once the venue has the confirm, at the sheet's count, and nothing was released.
        expect(steps, v.id).toContain('hold_confirm');
        expect(booking.confirmed?.partySize).toBe(6);
        expect(steps.some((x) => x === 'hold_release' || x === 'cancel'), v.id).toBe(false);
      }
      if (h.outcome === 'released') {
        // A held table is let go with the release note; a confirmed one (K14) with the cancel wording.
        expect(steps, v.id).toContain(h.tags.includes('released_k14') ? 'cancel' : 'hold_release');
        expect(sends.find((x) => x.step === 'hold_release' || x.step === 'cancel')?.coveredBy).toBe('hold_release');
      }
      // A deposit marked paid is never released.
      if (booking.deposit?.paidByUser) expect(steps.some((x) => x === 'hold_release' || x === 'cancel'), v.id).toBe(false);
    });
  }

>>>>>>> origin/main
  it('outcomes are spread: confirmed, declined, expired, opted out and withdrawn all occur', () => {
    const outcomes = new Set(venues.map((v) => v.outcome));
    for (const o of ['confirmed', 'declined', 'expired', 'venue_opted_out', 'withdrawn']) expect(outcomes).toContain(o);
    for (const v of venues) if (v.outcome !== 'confirmed') expect(TERMINAL_STATES, v.id).toContain(v.outcome);
  });
});
