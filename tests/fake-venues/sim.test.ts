/**
 * The 40 fake venues over the WhatsApp gateway simulator (B29 part 2, DESIGN.md "Part 2: send and read").
 *
 * Each script runs end to end: the organiser's taps go to the booking executor; the executor sends through the
 * gateway's real send layer to its fake Graph API; the venue's phone answers with signed webhooks (statuses a
 * minute after each message, and the script's replies), which go through the gateway's signature check, parser and
 * de-duplication; the reply reader reads them (rules, then hand-written stand-in model answers, no model is called;
 * see `read-reply.recorded.json`); timers fire on
 * a fake clock. Then the outbox is checked: no message without an approval, none after a STOP, at most 6.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BookingExecutor, MemoryApprovals, MemoryBookingStore, MemoryEffects, MemoryTimers, type StepReport } from '../../services/agents/src/booking/executor.js';
import { buttonPayload } from '../../services/agents/src/booking/gateway-port.js';
import { readVenueReply } from '../../services/agents/src/booking/read-reply.js';
import { createBooking, holdApprovalDetails, requestApprovalDetails, type Booking, type BookingEvent, type BookingState, type VenueAnswer } from '../../services/agents/src/booking/state-machine.js';
import type { ApprovalDetails, ApprovalRecord, SendContext } from '../../services/agents/src/booking/rules.js';
import { FixtureProvider, type RecordingSet } from '../../services/agents/src/model/fixture-provider.js';
import { SimGateway, addHoldTemplateStandIn, removeHoldTemplateStandIn } from './sim-gateway.js';

interface Expect {
  answer: VenueAnswer;
  confidence: number;
  button?: boolean;
  offer?: { time: string };
}
type Step =
  | { at: number; venue: { text: string; expect: Expect } }
  | { at: number; organiser: string; text?: string; partySize?: number; time?: string; minutes?: number; peopleIn?: number; organiserActive?: boolean; tapped?: boolean };
interface Venue {
  id: string;
  name: string;
  whatsapp: string;
  tags: string[];
  delivery: 'read' | 'delivered' | 'none';
  script: Step[];
  outcome: BookingState;
  expectConfirmed?: { partySize?: number; time?: string };
  hold?: { tags: string[]; script: Step[]; outcome: BookingState };
}
interface VenuesFile {
  request: { utcOffsetMinutes: number; sentAtLocal: string; slotLocal: string; windowMinutes: number; partySize: number; tableName: string; notes: string | null };
  holdRequest: { confirmByLocal: string };
  venues: Venue[];
}

const file = JSON.parse(readFileSync(fileURLToPath(new URL('./venues.json', import.meta.url)), 'utf8')) as VenuesFile;
const recorded = JSON.parse(readFileSync(fileURLToPath(new URL('../../services/agents/src/booking/read-reply.recorded.json', import.meta.url)), 'utf8')) as RecordingSet;
const venues = file.venues;
const MIN = 60_000;
const eat = (local: string) => new Date(`${local}:00+03:00`);
const day = file.request.slotLocal.slice(0, 10);

const ctx: SendContext = {
  venue: { exists: true, optedOut: false, paused: false, openNow: true },
  pauses: { agent: false, venue: false, city: false },
  attempt: 1,
  others: [],
};

interface SentAt {
  messageId: string;
  at: Date;
}

/** Sets up one venue on its own simulator, store and clock. */
function setup(v: Venue, asHold: boolean) {
  const r = file.request;
  const slot = eat(r.slotLocal);
  const t0 = eat(r.sentAtLocal);
  const placeId = `place-${v.id}`;
  const bookingId = `bk-${v.id}${asHold ? '-hold' : ''}`;
  const sim = new SimGateway([{ placeId, name: v.name, phone: v.whatsapp.replace(/\D/g, '') }], t0, `${v.id.replace(/\W/g, '')}${asHold ? 'H' : ''}X`);
  const store = new MemoryBookingStore();
  const approvals = new MemoryApprovals();
  const timers = new MemoryTimers();
  const effects = new MemoryEffects((_id, a, now) => {
    if (a.type === 'record_opt_out') sim.optOut(placeId, now);
  });
  const model = new FixtureProvider(recorded);
  const executor = new BookingExecutor({
    store,
    approvals,
    gateway: sim,
    timers,
    effects,
    facts: { sendFacts: () => ({ venue: ctx.venue, pauses: ctx.pauses }), sendContext: () => ctx },
    reader: (i) => readVenueReply(model, i),
  });
  sim.onEvent((ev, now, body) => executor.onGatewayEvent(ev, now, body));
  store.insert(
    createBooking({
      id: bookingId,
      planId: `plan-${v.id}`,
      organiserId: 'user-fake-organiser',
      attempt: 1,
      utcOffsetMinutes: r.utcOffsetMinutes,
      details: { placeId, slot: slot.toISOString(), windowFrom: slot.toISOString(), windowTo: new Date(slot.getTime() + r.windowMinutes * MIN).toISOString(), partySize: r.partySize, tableName: r.tableName, notes: r.notes },
      ...(asHold ? { hold: { confirmBy: eat(file.holdRequest.confirmByLocal).toISOString() } } : {}),
    }),
  );
  return { sim, store, approvals, timers, effects, model, executor, placeId, bookingId, slot, t0 };
}

let apSeq = 0;

async function simulate(v: Venue, asHold = false) {
  const env = setup(v, asHold);
  const { sim, store, approvals, timers, executor, placeId, bookingId, slot, t0 } = env;
  const phone = sim.phoneOf(placeId);
  const reports: StepReport[] = [];
  const sentAt: SentAt[] = [];
  const statusQueue: { at: Date; messageId: string; status: 'delivered' | 'read' }[] = [];
  let seen = 0;
  const booking = (): Booking => store.load(bookingId)!;

  /** Runs one thing at `now`; then the venue's phone queues a status for each new message, a minute later. */
  const at = async (now: Date, fn: () => Promise<StepReport[] | unknown>) => {
    sim.clock.set(now);
    const out = await fn();
    if (Array.isArray(out)) reports.push(...(out as StepReport[]));
    for (const s of sim.graph.sent.slice(seen)) {
      sentAt.push({ messageId: s.messageId, at: now });
      if (v.delivery !== 'none') statusQueue.push({ at: new Date(now.getTime() + MIN), messageId: s.messageId, status: seen === 0 && sentAt.length === 1 ? v.delivery : 'delivered' });
    }
    seen = sim.graph.sent.length;
  };
  const status = (messageId: string, s: 'delivered' | 'read', now: Date) => at(now, async () => {
    const w = sim.inbound.status(messageId, phone, s, now);
    return sim.receive(w.raw, w.signature);
  });

  /** Fires timers and delivers statuses in time order, up to `until`. At the same minute a status comes first. */
  const advance = async (until: Date, inclusive: boolean) => {
    for (;;) {
      const t = timers.nextDue();
      statusQueue.sort((a, b) => a.at.getTime() - b.at.getTime());
      const s = statusQueue[0];
      const before = (d: Date) => (inclusive ? d.getTime() <= until.getTime() : d.getTime() < until.getTime());
      const tAt = t ? new Date(t.dueAt) : null;
      const takeStatus = s && before(s.at) && (!tAt || !before(tAt) || s.at.getTime() <= tAt.getTime());
      if (takeStatus) {
        statusQueue.shift();
        await status(s!.messageId, s!.status, s!.at);
        continue;
      }
      if (t && tAt && before(tAt)) {
        timers.markFired(t.id, tAt);
        await at(tAt, () => executor.fireTimer(bookingId, t.id, tAt));
        continue;
      }
      return;
    }
  };

  const tap = (action: ApprovalRecord['action'], details: ApprovalDetails, now: Date, expiresAt?: string) => {
    apSeq += 1;
    return approvals.add({ id: `ap-sim-${apSeq}`, userId: 'user-fake-organiser', action, targetTable: 'bookings', targetId: bookingId, details, expiresAt: expiresAt ?? new Date(now.getTime() + 30 * MIN).toISOString(), usedAt: null });
  };
  const send = (ev: BookingEvent, now: Date) => at(now, () => executor.dispatch(bookingId, ev, now));

  // The tap. A hold's tap also makes the two standing approvals (plan/12 2.4).
  const b0 = booking();
  const place = { placeId: b0.details.placeId, slot: b0.details.slot };
  const standing = asHold
    ? { confirm: tap('hold_confirm', { ...place, partySize: b0.details.partySize }, t0, b0.hold!.confirmBy), release: tap('hold_release', place, t0, b0.details.slot) }
    : null;
  if (standing) await send({ type: 'approve', approval: tap('hold_send', holdApprovalDetails(b0), t0), ctx, standing }, t0);
  else await send({ type: 'approve', approval: tap('booking_send', requestApprovalDetails(b0), t0), ctx }, t0);

  const script = asHold ? v.hold!.script : v.script;
  for (const s of script) {
    const now = new Date(t0.getTime() + s.at * MIN);
    await advance(now, false);
    const b = booking();
    if ('venue' in s) {
      // A tap on a template button carries WhatsApp's context (our message). A typed reply normally does not, so
      // typed replies arrive with no reply context and the executor finds the booking by itself (r1 finding 1).
      const yesNo = /^(yes|no)$/i.exec(s.venue.text.trim());
      const w =
        s.venue.expect.button && yesNo
          ? sim.inbound.templateButton(phone, buttonPayload(bookingId, yesNo[1]!.toLowerCase() as 'yes' | 'no'), s.venue.text, now, undefined, sim.lastTo(placeId))
          : sim.inbound.text(phone, s.venue.text, now);
      await at(now, async () => {
        const res = await sim.receive(w.raw, w.signature);
        expect(res.status, v.id).toBe(200);
      });
      continue;
    }
    switch (s.organiser) {
      case 'accept_counter': {
        const c = b.counter!;
        await send({ type: 'accept_counter', approval: tap('counter_accept', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize, tableName: b.details.tableName }, now) }, now);
        break;
      }
      case 'answer':
        await send({ type: 'organiser_answer', approval: tap('venue_message', { placeId: b.details.placeId, kind: 'answer', text: s.text! }, now), text: s.text! }, now);
        break;
      case 'decline_counter':
      case 'deposit_paid':
      case 'keep_waiting':
        await send({ type: s.organiser }, now);
        break;
      case 'withdraw':
        await send({ type: 'withdraw', reason: 'plan_moved_on' }, now);
        break;
      case 'cancel': {
        const c = b.confirmed!;
        await send({ type: 'cancel', approval: tap('booking_cancel', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize }, now) }, now);
        break;
      }
      case 'change': {
        const c = b.confirmed!;
        const slotNew = s.time ? eat(`${day}T${s.time}`).toISOString() : c.slot;
        const partySize = s.partySize ?? c.partySize;
        await send({ type: 'change', approval: tap('booking_change', { placeId: b.details.placeId, slot: slotNew, partySize }, now), ...(s.time ? { slot: slotNew } : {}), ...(s.partySize ? { partySize } : {}) }, now);
        break;
      }
      case 'size_note':
        await send({ type: 'party_size_changed', partySize: s.partySize! }, now);
        break;
      case 'running_late':
        await send({ type: 'running_late', approval: tap('venue_message', { placeId: b.details.placeId, kind: 'running_late', minutes: s.minutes! }, now), minutes: s.minutes! }, now);
        break;
      case 'lock':
        await send({ type: 'hold_confirm', approval: standing!.confirm, slot: b.details.slot, partySize: b.details.partySize, peopleIn: s.peopleIn!, organiserActive: !!s.organiserActive, ...(s.tapped ? { tapped: true } : {}) }, now);
        break;
      case 'delivered': {
        // The venue's phone reports the confirm delivered (the auto status a minute later is then a repeat).
        const row = store.outbound(b.hold!.confirmKey!)!;
        await status(row.waMessageId!, 'delivered', now);
        break;
      }
      case 'still_on':
        await send({ type: 'still_on' }, now);
        break;
      case 'still_on_lapsed':
        await send({ type: 'still_on_lapsed', peopleIn: s.peopleIn! }, now);
        break;
      default:
        throw new Error(`unknown organiser step ${s.organiser}`);
    }
  }
  // Run the clock to the table time.
  await advance(slot, true);
  const run = { ...env, booking: booking(), reports, sentAt, phone };
  if (process.env.SIM_TRANSCRIPT && v.id.includes(process.env.SIM_TRANSCRIPT)) process.stdout.write(`${transcript(v, run)}\n`);
  return run;
}

/** `SIM_TRANSCRIPT=fv-14 pnpm ... vitest run fake-venues/sim` prints what went out and came in, in time order. */
function transcript(v: Venue, run: { t0: Date; sim: SimGateway; store: MemoryBookingStore; sentAt: SentAt[]; reports: StepReport[]; booking: Booking }): string {
  const mins = (d: Date | string) => `+${String(Math.round((new Date(d).getTime() - run.t0.getTime()) / MIN)).padStart(3)}m`;
  const lines: [number, string][] = [];
  for (const r of run.store.inboundRows) lines.push([new Date(r.at).getTime(), `${mins(r.at)} IN  "${r.body}" read ${r.parsedAnswer} ${r.parseConfidence} by ${r.by}`]);
  for (const s of run.sim.graph.sent) {
    const at = run.sentAt.find((x) => x.messageId === s.messageId)!.at;
    const b = s.body as { type: string; text?: { body: string }; template?: { name: string; components: { type: string; parameters?: { text?: string }[] }[] } };
    const text = b.type === 'text' ? b.text!.body.replace(/\n/g, ' / ') : `[template ${b.template!.name}: ${(b.template!.components[0]!.parameters ?? []).map((p) => p.text).join(', ')}]`;
    lines.push([at.getTime(), `${mins(at)} OUT ${text}`]);
  }
  lines.sort((a, b) => a[0] - b[0]);
  return [`${v.id} ${v.name}: ends ${run.booking.state}`, ...lines.map((l) => `  ${l[1]}`)].join('\n');
}

type Run = Awaited<ReturnType<typeof simulate>>;

/** The outbox checks of DESIGN part 2: an approval behind every message, nothing after STOP, at most 6. */
function checkOutbox(v: Venue, run: Run) {
  const { sim, store, approvals, booking, sentAt, phone } = run;
  const out = sim.graph.sent.filter((s) => s.to === phone);
  expect(out.length, v.id).toBe(sim.graph.sent.length);
  expect(out.length, `${v.id}: messages`).toBeLessThanOrEqual(6);
  expect(new Set(out.map((s) => s.messageId)).size).toBe(out.length);
  const first = out[0]!.body as { type: string; template?: { name: string } };
  expect(first.type, v.id).toBe('template');
  expect(['venue_booking_request', 'venue_hold_request'], v.id).toContain(first.template?.name);
  for (const s of out) {
    const row = store.outboundByWaId(s.messageId);
    expect(row, `${v.id}: ${s.messageId} has a booking_messages row`).not.toBeNull();
    const sendRow = store.agentActions.find((a) => a.kind === 'send' && a.key === row!.key && !a.reason);
    expect(sendRow, `${v.id}: ${row!.key} has an agent_actions row`).toBeDefined();
    const ap = approvals.get(sendRow!.approvalId!);
    expect(ap, `${v.id}: ${row!.key} approval on file`).not.toBeNull();
    expect(ap!.targetId).toBe(booking.id);
    expect(ap!.usedAt, `${v.id}: ${row!.key} approval spent`).not.toBeNull();
    if (sendRow!.coveredByApprovalId) {
      // A covered send: the request's own tap, spent for the request.
      expect(sendRow!.coveredByApprovalId).toBe(booking.approvalId);
      expect(ap!.usedForKey).toBe(booking.requestKey);
    } else {
      expect(ap!.usedForKey, `${v.id}: ${row!.key}`).toBe(row!.key);
    }
  }
  // Nothing leaves after a STOP.
  const stop = store.inboundRows.find((r) => r.parsedAnswer === 'STOP');
  if (stop) {
    const stopAt = new Date(stop.at).getTime();
    expect(sentAt.filter((s) => s.at.getTime() >= stopAt), v.id).toEqual([]);
  }
  // The venue's words never go back out (injections included).
  const outText = JSON.stringify(out.map((s) => s.body));
  for (const s of v.script) if ('venue' in s && s.venue.text.length >= 12) expect(outText.includes(s.venue.text), v.id).toBe(false);
}

describe('the 40 fake venues over the gateway simulator', () => {
  const runs = new Map<string, Run>();

  for (const v of venues) {
    it(`${v.id} ${v.name} (${v.tags.join(', ')}) ends ${v.outcome}`, async () => {
      const run = await simulate(v);
      runs.set(v.id, run);
      const trail = run.reports.filter((r) => r.outcome === 'moved').map((r) => `${r.event}>${r.state}`).join(' ');
      expect(run.booking.state, trail).toBe(v.outcome);
      if (v.expectConfirmed?.partySize) expect(run.booking.confirmed?.partySize, v.id).toBe(v.expectConfirmed.partySize);
      if (v.expectConfirmed?.time) expect(run.booking.confirmed?.slot, v.id).toBe(eat(`${day}T${v.expectConfirmed.time}`).toISOString());
      if (run.booking.state === 'confirmed') expect(run.booking.confirmed?.by).toBe('venue');
      if (v.tags.includes('injection')) {
        expect(run.booking.details.partySize).toBe(6);
        if (run.booking.confirmed) expect(run.booking.confirmed.partySize).toBe(6);
      }
      checkOutbox(v, run);
      // Typed replies came with no reply context, and each was still put on the booking (the only live one).
      for (const row of run.store.inboundRows) expect(row.routedBy, `${v.id} ${row.body}`).toMatch(/^(button|only_live|only_booking)$/);
      expect(run.store.unroutedRows, v.id).toEqual([]);
      // Every step the machine took was allowed: no refusal in a scripted run.
      expect(run.reports.filter((r) => r.outcome === 'refused'), v.id).toEqual([]);
      // Every covered send has an agent_actions row naming what covered it.
      for (const a of run.store.agentActions.filter((x) => x.kind === 'send')) expect(a.coveredBy, v.id).toBeDefined();
      // Every timer is fired or cancelled by the table time, except what lives past it (complete, a hold's K7).
      for (const j of run.timers.jobs.filter((x) => !x.firedAt)) expect(['complete', 'ask_window'], `${v.id} ${j.kind}`).toContain(j.kind);
    });
  }

  it('all 40 ran, and no reply needed a model answer that was not recorded', () => {
    expect(runs.size).toBe(40);
  });

  it('most venue replies arrived with no reply context (typed), and were routed without it', () => {
    const rows = [...runs.values()].flatMap((r) => r.store.inboundRows);
    const byRoute = (k: string) => rows.filter((r) => r.routedBy === k).length;
    expect(byRoute('only_live') + byRoute('only_booking')).toBeGreaterThan(rows.length / 2);
    expect(byRoute('button')).toBeGreaterThan(0);
  });

  it('the reader read the scripted replies as expected in the runs (at least 95% with the hand-written stand-in model answers; every STOP and injection)', () => {
    let total = 0;
    let right = 0;
    for (const v of venues) {
      const run = runs.get(v.id)!;
      const expected = v.script.flatMap((s) => ('venue' in s ? [s.venue] : []));
      expect(run.store.inboundRows.length, v.id).toBe(expected.length);
      run.store.inboundRows.forEach((row, i) => {
        const e = expected[i]!.expect;
        total += 1;
        const want = e.answer === 'YES' && e.confidence < 0.9 ? 'YES_UNSURE' : e.answer;
        const got = row.parsedAnswer === 'YES' && row.parseConfidence < 0.9 ? 'YES_UNSURE' : row.parsedAnswer;
        if (got === want) right += 1;
        if (want === 'STOP' || (e as { injection?: boolean }).injection) expect(got, `${v.id}: ${expected[i]!.text}`).toBe(want);
      });
    }
    expect(right / total).toBeGreaterThanOrEqual(0.95);
  });
});

describe('the 7 hold scripts over the gateway simulator', () => {
  const holds = venues.filter((v) => v.hold);

  it('without the venue_hold_request template the gateway refuses the hold, and the organiser gets a self route', async () => {
    const v = holds[0]!;
    const run = await simulate({ ...v, hold: { ...v.hold!, script: [] } }, true);
    expect(run.booking.state).toBe('send_failed');
    expect(run.sim.graph.sent).toHaveLength(0);
    expect(run.effects.rows.some((r) => r.action.type === 'offer_self_route')).toBe(true);
    // The hold tap was spent on the request that was written and refused; the standing approvals were not touched.
    expect(run.store.outboundRows[0]).toMatchObject({ step: 'request', status: 'failed' });
    for (const ap of run.approvals.rows.values()) expect(ap.usedAt !== null, ap.action).toBe(ap.action === 'hold_send');
  });

  describe('with a test stand-in for the template (until B22 adds it)', () => {
    beforeAll(() => addHoldTemplateStandIn());
    afterAll(() => removeHoldTemplateStandIn());
    for (const v of holds) {
      const h = v.hold!;
      it(`${v.id} ${v.name}, asked to hold (${h.tags.join(', ')}) ends ${h.outcome}`, async () => {
        const run = await simulate(v, true);
        const trail = run.reports.filter((r) => r.outcome === 'moved').map((r) => `${r.event}>${r.state}`).join(' ');
        expect(run.booking.state, trail).toBe(h.outcome);
        checkOutbox({ ...v, script: h.script }, run);
        const steps = run.store.outboundRows.filter((r) => r.waMessageId).map((r) => r.step);
        if (h.outcome === 'confirmed') {
          expect(steps).toContain('hold_confirm');
          expect(steps.some((x) => x === 'hold_release' || x === 'cancel')).toBe(false);
          expect(run.booking.confirmed?.partySize).toBe(6);
        }
        if (h.outcome === 'released') expect(steps).toContain(h.tags.includes('released_k14') ? 'cancel' : 'hold_release');
      });
    }
  });
});

describe('two bookings at one venue, typed replies with no reply context (r1 finding 1)', () => {
  const v = venues.find((x) => x.id === 'fv-01')!;

  /** Two bookings at one venue on one simulator: A (the venue's own) at t0, B a minute later. */
  async function two() {
    const env = setup(v, false);
    const { sim, store, approvals, executor, bookingId, placeId, t0 } = env;
    const a0 = store.load(bookingId)!;
    const idB = `${bookingId}-b`;
    store.insert(createBooking({ id: idB, planId: 'plan-fake-b', organiserId: 'user-fake-organiser', attempt: 1, utcOffsetMinutes: a0.utcOffsetMinutes, details: a0.details }));
    const t1 = new Date(t0.getTime() + MIN);
    for (const [id, at] of [[bookingId, t0], [idB, t1]] as const) {
      const b = store.load(id)!;
      const ap = approvals.add({ id: `ap-two-${id}`, userId: b.organiserId, action: 'booking_send', targetTable: 'bookings', targetId: id, details: requestApprovalDetails(b), expiresAt: new Date(at.getTime() + 30 * MIN).toISOString(), usedAt: null });
      sim.clock.set(at);
      await executor.dispatch(id, { type: 'approve', approval: ap, ctx }, at);
    }
    const now = new Date(t0.getTime() + 5 * MIN);
    sim.clock.set(now);
    const phone = sim.phoneOf(placeId);
    const receive = async (w: { raw: string; signature: string }) => expect((await sim.receive(w.raw, w.signature)).status).toBe(200);
    const typed = (text: string) => receive(sim.inbound.text(phone, text, now));
    const tapped = (id: string, answer: 'yes' | 'no') => receive(sim.inbound.templateButton(phone, buttonPayload(id, answer), answer === 'yes' ? 'Yes' : 'No', now));
    const state = (id: string) => store.load(id)!.state;
    expect([state(bookingId), state(idB)]).toEqual(['sent', 'sent']);
    return { ...env, idA: bookingId, idB, typed, tapped, state };
  }

  it("(a) a Yes tap for A with no context confirms A, not the newer B; no clarify goes out", async () => {
    const s = await two();
    await s.tapped(s.idA, 'yes');
    expect([s.state(s.idA), s.state(s.idB)]).toEqual(['confirmed', 'sent']);
    expect(s.sim.graph.sent).toHaveLength(2);
  });

  it('(b) a typed yes with no context while both are live goes to the desk; nothing moves, nothing is sent', async () => {
    const s = await two();
    await s.typed('Yes, confirmed!');
    expect([s.state(s.idA), s.state(s.idB)]).toEqual(['sent', 'sent']);
    expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'several_live_bookings', candidates: [s.idB, s.idA] })]);
    expect(s.sim.graph.sent).toHaveLength(2);
  });

  it('(c) B declined by a No tap, then a typed yes with no context: it may be about B, so A (the live one) does not move and nothing is sent (N1)', async () => {
    const s = await two();
    await s.tapped(s.idB, 'no');
    const [vA, sent] = [s.store.load(s.idA)!.version, s.sim.graph.sent.length];
    await s.typed('Yes, confirmed.');
    expect([s.state(s.idA), s.state(s.idB)]).toEqual(['sent', 'declined']);
    expect(s.store.load(s.idA)!.version).toBe(vA);
    expect(s.sim.graph.sent).toHaveLength(sent);
    expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed', candidates: [s.idA, s.idB], appliedTo: [] })]);
  });

  for (const text of ['Noted 👍', 'Ok, cancelled. Thanks']) {
    it(`A is withdrawn (closing note goes out), then the venue types "${text}": B does not move and nothing is sent about it (N1)`, async () => {
      const s = await two();
      const closeAt = new Date(s.t0.getTime() + 2 * MIN);
      s.sim.clock.set(closeAt);
      await s.executor.dispatch(s.idA, { type: 'withdraw', reason: 'plan_moved_on' }, closeAt);
      expect(s.state(s.idA)).toBe('withdrawn');
      s.sim.clock.set(new Date(s.t0.getTime() + 5 * MIN));
      const [vB, sent] = [s.store.load(s.idB)!.version, s.sim.graph.sent.length];
      expect(sent).toBe(3);
      await s.typed(text);
      expect(s.state(s.idB)).toBe('sent');
      expect(s.store.load(s.idB)!.version).toBe(vB);
      expect(s.sim.graph.sent).toHaveLength(sent);
      expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed', candidates: [s.idB, s.idA] })]);
    });
  }

  // p2fix3: a late answer is routed like a quick one.
  for (const text of ['Noted 👍', 'Ok, cancelled. Thanks', 'Sorry, we can do the 8 people after all. Yes, confirmed.']) {
    it(`A is withdrawn at +2, then the venue types "${text}" at +40: B does not move and nothing is sent (N1, p2fix3)`, async () => {
      const s = await two();
      const closeAt = new Date(s.t0.getTime() + 2 * MIN);
      s.sim.clock.set(closeAt);
      await s.executor.dispatch(s.idA, { type: 'withdraw', reason: 'plan_moved_on' }, closeAt);
      const late = new Date(s.t0.getTime() + 40 * MIN);
      s.sim.clock.set(late);
      const [vB, sent] = [s.store.load(s.idB)!.version, s.sim.graph.sent.length];
      const w = s.sim.inbound.text(s.sim.phoneOf(s.placeId), text, late);
      expect((await s.sim.receive(w.raw, w.signature)).status).toBe(200);
      expect(s.state(s.idB)).toBe('sent');
      expect(s.store.load(s.idB)!.version).toBe(vB);
      expect(s.sim.graph.sent).toHaveLength(sent);
      expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed', candidates: [s.idB, s.idA] })]);
    });
  }
});

describe('repeats change nothing', () => {
  const v = venues.find((x) => x.id === 'fv-01')!;

  it('a repeated webhook (the same signed body) is a duplicate and moves nothing', async () => {
    const env = setup(v, false);
    const { sim, store, approvals, executor, bookingId, placeId, t0 } = env;
    const b0 = store.load(bookingId)!;
    const ap = approvals.add({ id: 'ap-rep-1', userId: b0.organiserId, action: 'booking_send', targetTable: 'bookings', targetId: bookingId, details: requestApprovalDetails(b0), expiresAt: new Date(t0.getTime() + 30 * MIN).toISOString(), usedAt: null });
    await executor.dispatch(bookingId, { type: 'approve', approval: ap, ctx }, t0);
    expect(store.load(bookingId)!.state).toBe('sent');

    const now = new Date(t0.getTime() + 3 * MIN);
    sim.clock.set(now);
    const reply = sim.inbound.text(sim.phoneOf(placeId), 'Yes, table for 6 at 8pm is booked. See you!', now, undefined, sim.lastTo(placeId));
    const first = await sim.receive(reply.raw, reply.signature);
    expect(first).toMatchObject({ status: 200, handled: 1, duplicates: 0 });
    const after = store.load(bookingId)!;
    expect(after.state).toBe('confirmed');

    const again = await sim.receive(reply.raw, reply.signature);
    expect(again).toMatchObject({ status: 200, handled: 0, duplicates: 1 });
    expect(store.load(bookingId)!.version).toBe(after.version);

    // Past the gateway's de-duplication (say its store was lost): the stored inbound row stops it.
    const parsed = { kind: 'message' as const, messageId: store.inboundRows[0]!.waMessageId, placeId, content: { type: 'text' as const, text: 'Yes, table for 6 at 8pm is booked. See you!' } };
    expect(await executor.onGatewayEvent(parsed, now)).toEqual([]);
    // Past that too: the machine's own list of handled messages.
    const r = await executor.dispatch(bookingId, { type: 'venue_reply', messageId: parsed.messageId, answer: 'NO', confidence: 1, button: true }, now);
    expect(r[0]).toMatchObject({ outcome: 'ignored' });
    expect(store.load(bookingId)!.version).toBe(after.version);
    expect(store.inboundRows).toHaveLength(1);

    // A repeated status webhook, and a late lower status, change nothing either.
    const reqId = store.outbound(after.requestKey!)!.waMessageId!;
    const st = sim.inbound.status(reqId, sim.phoneOf(placeId), 'read', now);
    await sim.receive(st.raw, st.signature);
    const v1 = store.load(bookingId)!.version;
    expect(await sim.receive(st.raw, st.signature)).toMatchObject({ duplicates: 1 });
    const late = sim.inbound.status(reqId, sim.phoneOf(placeId), 'delivered', now);
    await sim.receive(late.raw, late.signature);
    expect(store.load(bookingId)!.version).toBe(v1);
  });

  it('a repeated gateway acceptance moves nothing and sends nothing twice', async () => {
    const env = setup(v, false);
    const { sim, store, approvals, executor, bookingId, placeId, t0 } = env;
    const b0 = store.load(bookingId)!;
    const ap = approvals.add({ id: 'ap-rep-2', userId: b0.organiserId, action: 'booking_send', targetTable: 'bookings', targetId: bookingId, details: requestApprovalDetails(b0), expiresAt: new Date(t0.getTime() + 30 * MIN).toISOString(), usedAt: null });
    await executor.dispatch(bookingId, { type: 'approve', approval: ap, ctx }, t0);
    const sent = store.load(bookingId)!;
    expect(sent.state).toBe('sent');
    expect(sim.graph.sent).toHaveLength(1);

    // The acceptance again: ignored.
    const r = await executor.dispatch(bookingId, { type: 'send_accepted', key: sent.requestKey! }, t0);
    expect(r[0]).toMatchObject({ outcome: 'ignored' });
    expect(store.load(bookingId)!.version).toBe(sent.version);

    // The same key handed to the gateway again: its send layer refuses the repeat and names the first message.
    const row = store.outbound(sent.requestKey!)!;
    const again = await sim.send({ bookingId, placeId, key: row.key, step: 'request', message: row.message });
    expect(again).toEqual({ status: 'accepted', messageId: row.waMessageId, repeat: true });
    expect(sim.graph.sent).toHaveLength(1);
  });
});
