/**
 * The booking executor (B29 part 2, DESIGN.md): runs the pure `next()` for one event and performs its actions
 * through ports, in the order given. It is the only owner of booking state; the WhatsApp gateway is only the
 * transport (`gateway-port.ts`).
 *
 * One event, one step:
 * 1. Load the booking. Replace any approval on the event with the stored row (a stale copy cannot be reused).
 * 2. `next()`. `ignored`: nothing. `refused`: write its refusal rows, change nothing else.
 * 3. Check every `send` before it is written: `guardSend` (8.1, the last check), and its approval. A send under a
 *    new tap needs that tap unspent (or spent for this same key). A "covered" send (the request's own tap, not the
 *    request) needs the request's approval row for this booking and organiser, spent for the request's key.
 * 4. Write in the DESIGN order: the booking (version check), one `booking_events` row (`moved` and `stayed`), one
 *    outbound `booking_messages` row and one `agent_actions` row per send, refusals, timers and the other actions.
 *    The approval is spent only here, after the write, and only for a send that is going out.
 * 5. Then the I/O: each send goes to the gateway; its answer comes back as the next event (`send_accepted`,
 *    `send_failed_temp`, `send_failed_perm`). A send refused in step 3 is fed back as `send_failed_perm`, so the
 *    organiser is told and sizes and asks are put back as for any message that fails for good.
 *
 * The in-memory store, approvals, timers and effects below are for tests and the simulator. Part 3 puts the same
 * ports on Postgres in one transaction per event.
 */
import { guardSend, PLAN03_RULES, type ApprovalAction, type ApprovalRecord, type BookingRulesConfig, type Pauses, type SendContext, type VenueOptIn } from './rules.js';
import { next, requestCover, type Action, type Booking, type BookingEvent, type BookingState, type EventType, type Outcome, type SendAction, type SendStep, type TimerRow, type VenueAnswer } from './state-machine.js';
import { composeVenueMessage, type ComposeContext, type GatewayEvent, type GatewayPort, type InboundContent, type VenueMessage } from './gateway-port.js';
import type { ReadBy, ReadResult } from './read-reply.js';

type Awaitable<T> = T | Promise<T>;

// ---------- rows (the tables of the DESIGN write order) ----------

export interface BookingEventRow {
  bookingId: string;
  fromState: BookingState;
  toState: BookingState;
  cause: EventType;
  outcome: 'moved' | 'stayed';
  version: number;
  at: string;
}

export type OutboundStatus = 'written' | 'accepted' | 'delivered' | 'read' | 'failed_temp' | 'failed' | 'refused';

export interface OutboundRow {
  bookingId: string;
  /** `dedupe_key`: the action's key. */
  key: string;
  step: SendStep;
  sequence: number;
  approvalId: string;
  coveredBy: ApprovalAction;
  message: VenueMessage;
  waMessageId: string | null;
  status: OutboundStatus;
  at: string;
}

export interface InboundRow {
  bookingId: string;
  waMessageId: string;
  /** The venue's words stay here, never in the machine (plan/03 section 4, layer 4). */
  body: string;
  parsedAnswer: VenueAnswer;
  parseConfidence: number;
  by: ReadBy;
  note?: string;
  flagged: boolean;
  at: string;
}

export interface AgentActionRow {
  bookingId: string;
  kind: 'send' | 'refusal';
  key?: string;
  step?: SendStep;
  approvalId: string | null;
  coveredBy?: ApprovalAction;
  /** For a covered send: the spent request approval it went under. */
  coveredByApprovalId?: string;
  reason?: string;
  at: string;
}

/** A stored approval: the `user_approvals` row, with the key it was spent for. */
export interface StoredApproval extends ApprovalRecord {
  usedForKey: string | null;
}

// ---------- ports ----------

export class VersionConflict extends Error {}

export interface BookingStorePort {
  load(id: string): Awaitable<Booking | null>;
  /** Saves `next` only if the stored version is still `expectedVersion`; otherwise throws `VersionConflict`. */
  save(next: Booking, expectedVersion: number): Awaitable<void>;
  /** Bookings for a place, newest first (to find the booking a venue message is about). */
  forPlace(placeId: string): Awaitable<Booking[]>;
  addEvent(row: BookingEventRow): Awaitable<void>;
  addOutbound(row: OutboundRow): Awaitable<void>;
  updateOutbound(key: string, patch: Partial<Pick<OutboundRow, 'waMessageId' | 'status'>>): Awaitable<void>;
  outbound(key: string): Awaitable<OutboundRow | null>;
  outboundByWaId(waMessageId: string): Awaitable<OutboundRow | null>;
  addInbound(row: InboundRow): Awaitable<void>;
  inbound(waMessageId: string): Awaitable<InboundRow | null>;
  addAgentAction(row: AgentActionRow): Awaitable<void>;
}

export interface ApprovalPort {
  get(id: string): Awaitable<StoredApproval | null>;
  /** `useApproval`: marks it used for this key. False if it was already used for another key. */
  spend(id: string, key: string, now: Date): Awaitable<boolean>;
}

/** The job_timers table. The machine's timer ID is kept as is (part 3 stores it in `payload.timerId`). */
export interface TimerPort {
  schedule(bookingId: string, timer: TimerRow): Awaitable<void>;
  cancel(timerId: string, now: Date): Awaitable<void>;
}

/** Everything else an action asks for: the desk, a re-plan, a notice, a self route, an opt-out, an ops flag. */
export type EffectAction = Exclude<Action, { type: 'send' } | { type: 'schedule_timer' } | { type: 'cancel_timer' } | { type: 'log_refusal' }>;
export interface EffectsPort {
  apply(bookingId: string, action: EffectAction, now: Date): Awaitable<void>;
}

/** Fresh 8.1 facts: for `guardSend` before each send, and the full context for a queued send. */
export interface FactsPort {
  sendFacts(b: Booking): Awaitable<{ venue: VenueOptIn; pauses: Pauses }>;
  sendContext(b: Booking): Awaitable<SendContext>;
}

export type ReaderPort = (input: { booking: Booking; messageId: string; content: InboundContent }) => Promise<ReadResult>;

export interface ExecutorPorts {
  store: BookingStorePort;
  approvals: ApprovalPort;
  gateway: GatewayPort;
  timers: TimerPort;
  effects: EffectsPort;
  facts: FactsPort;
  reader: ReaderPort;
}

/** One step as it happened, for tests and logs. */
export interface StepReport {
  bookingId: string;
  event: EventType;
  outcome: Outcome;
  state: BookingState;
  reason?: string;
}

type Work = { kind: 'event'; bookingId: string; event: BookingEvent; ctx?: ComposeContext } | { kind: 'send'; bookingId: string; placeId: string; action: SendAction; message: VenueMessage };

type Decision = { ok: true; message: VenueMessage; spend: boolean; coveredByApprovalId?: string } | { ok: false; reason: string };

export class BookingExecutor {
  constructor(
    private readonly ports: ExecutorPorts,
    private readonly cfg: BookingRulesConfig = PLAN03_RULES,
  ) {}

  /** Runs one event and everything it leads to (sends and their answers), in order. */
  async dispatch(bookingId: string, event: BookingEvent, now: Date, ctx: ComposeContext = {}): Promise<StepReport[]> {
    return this.run([{ kind: 'event', bookingId, event, ctx: { ...composeContextOf(event), ...ctx } }], now);
  }

  /** A fired `job_timers` row. A queued send gets fresh 8.1 facts first. */
  async fireTimer(bookingId: string, timerId: string, now: Date): Promise<StepReport[]> {
    const b = await this.ports.store.load(bookingId);
    if (!b) return [];
    const kind = b.timers.find((t) => t.id === timerId)?.kind;
    const ctx = kind === 'queued_send' ? await this.ports.facts.sendContext(b) : undefined;
    return this.dispatch(bookingId, { type: 'timer_fired', timerId, ...(ctx ? { ctx } : {}) }, now);
  }

  /**
   * A status or a venue message from the gateway, already checked (signature) and parsed. Repeats change nothing:
   * an inbound message already stored is not read again, and the machine ignores a repeated status.
   */
  async onGatewayEvent(ev: GatewayEvent, now: Date, body = ''): Promise<StepReport[]> {
    const { store } = this.ports;
    if (ev.kind === 'status') {
      if (ev.status !== 'delivered' && ev.status !== 'read' && ev.status !== 'failed') return [];
      const row = await store.outboundByWaId(ev.messageId);
      if (!row) return [];
      const order: OutboundStatus[] = ['written', 'accepted', 'failed_temp', 'delivered', 'read'];
      if (ev.status === 'failed') await store.updateOutbound(row.key, { status: 'failed' });
      else if (order.indexOf(ev.status) > order.indexOf(row.status)) await store.updateOutbound(row.key, { status: ev.status });
      return this.dispatch(row.bookingId, { type: 'message_status', key: row.key, status: ev.status }, now);
    }
    if (await store.inbound(ev.messageId)) return [];
    const b = await this.bookingForMessage(ev);
    if (!b) return [];
    const read = await this.ports.reader({ booking: b, messageId: ev.messageId, content: ev.content });
    const reports = await this.dispatch(b.id, read.event, now);
    // The inbound row after the step it caused (one transaction in part 3): a step that fails leaves no row, so the
    // gateway's next delivery of the same message is read again.
    await store.addInbound({
      bookingId: b.id,
      waMessageId: ev.messageId,
      body,
      parsedAnswer: read.event.answer,
      parseConfidence: read.event.confidence,
      by: read.by,
      ...(read.note ? { note: read.note } : {}),
      flagged: read.flagged,
      at: now.toISOString(),
    });
    return reports;
  }

  private async bookingForMessage(ev: Extract<GatewayEvent, { kind: 'message' }>): Promise<Booking | null> {
    const { store } = this.ports;
    if (ev.replyTo) {
      const row = await store.outboundByWaId(ev.replyTo);
      if (row) return store.load(row.bookingId);
    }
    if (!ev.placeId) return null;
    const list = await store.forPlace(ev.placeId);
    // The newest booking at that place that has the request out; else the newest.
    return list.find((x) => x.firstSentAt !== null) ?? list[0] ?? null;
  }

  private async run(queue: Work[], now: Date): Promise<StepReport[]> {
    const reports: StepReport[] = [];
    while (queue.length) {
      const w = queue.shift()!;
      if (w.kind === 'event') await this.step(w.bookingId, w.event, now, w.ctx ?? {}, queue, reports);
      else await this.send(w, queue);
    }
    return reports;
  }

  private async step(bookingId: string, raw: BookingEvent, now: Date, ctx: ComposeContext, queue: Work[], reports: StepReport[]): Promise<void> {
    const { store, approvals, timers } = this.ports;
    const before = await store.load(bookingId);
    if (!before) throw new Error(`no booking ${bookingId}`);
    const event = await this.withStoredApprovals(raw);
    const r = next(before, event, now, this.cfg);
    reports.push({ bookingId, event: event.type, outcome: r.outcome, state: r.booking.state, ...(r.reason ? { reason: r.reason } : {}) });
    if (r.outcome === 'ignored') return;
    if (r.outcome === 'refused') {
      for (const a of r.actions) await this.applyOther(before, a, now);
      return;
    }

    const after = r.booking;
    const decisions = new Map<SendAction, Decision>();
    for (const a of r.actions) if (a.type === 'send') decisions.set(a, await this.decide(after, a, ctx));

    // The write, in the DESIGN order.
    await store.save(after, before.version);
    await store.addEvent({ bookingId, fromState: before.state, toState: after.state, cause: event.type, outcome: r.outcome, version: after.version, at: now.toISOString() });
    for (const a of r.actions) {
      if (a.type !== 'send') {
        if (a.type === 'schedule_timer') await timers.schedule(bookingId, a.timer);
        else if (a.type === 'cancel_timer') await timers.cancel(a.timerId, now);
        else await this.applyOther(after, a, now);
        continue;
      }
      const d = decisions.get(a)!;
      const isRequest = a.step === 'request' && !a.retry;
      if (!d.ok) {
        await store.addAgentAction({ bookingId, kind: 'refusal', key: a.key, step: a.step, approvalId: a.approvalId, coveredBy: a.coveredBy, reason: d.reason, at: now.toISOString() });
        if (!a.retry) await store.addOutbound({ ...outboundRow(bookingId, a, null, now), status: 'refused' });
        if (isRequest) queue.push({ kind: 'event', bookingId, event: { type: 'send_started', key: a.key } });
        queue.push({ kind: 'event', bookingId, event: { type: 'send_failed_perm', key: a.key, reason: d.reason } });
        continue;
      }
      if (!a.retry) {
        if (d.spend && !(await approvals.spend(a.approvalId, a.key, now))) throw new Error(`invariant: approval ${a.approvalId} spent between the check and the write`);
        await store.addOutbound(outboundRow(bookingId, a, d.message, now));
      }
      await store.addAgentAction({
        bookingId,
        kind: 'send',
        key: a.key,
        step: a.step,
        approvalId: a.approvalId,
        coveredBy: a.coveredBy,
        ...(d.coveredByApprovalId ? { coveredByApprovalId: d.coveredByApprovalId } : {}),
        ...(a.retry ? { reason: 'retry' } : {}),
        at: now.toISOString(),
      });
      if (isRequest) queue.push({ kind: 'event', bookingId, event: { type: 'send_started', key: a.key } });
      queue.push({ kind: 'send', bookingId, placeId: after.details.placeId, action: a, message: d.message });
    }
  }

  /** The last checks before a send is written: guardSend, then its approval. */
  private async decide(b: Booking, a: SendAction, ctx: ComposeContext): Promise<Decision> {
    const { approvals, store, facts } = this.ports;
    const g = guardSend(a, await facts.sendFacts(b));
    if (!g.ok) return { ok: false, reason: `guard: ${g.reason}` };
    if (a.retry) {
      // The same message again under the same key: it was checked and its approval spent when first written.
      const row = await store.outbound(a.key);
      if (!row || !row.message) return { ok: false, reason: 'retry_of_unknown_message' };
      return { ok: true, message: row.message, spend: false };
    }
    const covered = a.coveredBy === requestCover(b) && a.step !== 'request';
    const ap = await approvals.get(a.approvalId);
    if (covered) {
      // A covered send goes under the request's tap, which was spent when the request was sent (DESIGN "covered").
      const ok = !!ap && ap.id === b.approvalId && ap.targetTable === 'bookings' && ap.targetId === b.id && ap.userId === b.organiserId && !!ap.usedAt && !!b.requestKey && ap.usedForKey === b.requestKey;
      if (!ok) return { ok: false, reason: 'covered_send_without_spent_request_approval' };
      return { ok: true, message: composeVenueMessage(b, a, ctx), spend: false, coveredByApprovalId: ap.id };
    }
    if (!ap) return { ok: false, reason: 'approval_not_found' };
    if (ap.action !== a.coveredBy || ap.targetTable !== 'bookings' || ap.targetId !== b.id || ap.userId !== b.organiserId) return { ok: false, reason: 'approval_does_not_cover_send' };
    if (ap.usedAt && ap.usedForKey !== a.key) return { ok: false, reason: 'approval_already_used' };
    return { ok: true, message: composeVenueMessage(b, a, ctx), spend: !ap.usedAt };
  }

  /** The I/O after the write: hand the message to the gateway, feed its answer back as the next event. */
  private async send(w: Extract<Work, { kind: 'send' }>, queue: Work[]): Promise<void> {
    const { store, gateway } = this.ports;
    const a = w.action;
    const res = await gateway.send({ bookingId: w.bookingId, placeId: w.placeId, key: a.key, step: a.step, message: w.message });
    const isRequest = a.step === 'request';
    switch (res.status) {
      case 'accepted':
        await store.updateOutbound(a.key, { waMessageId: res.messageId, status: 'accepted' });
        // Only the request's acceptance moves the machine (sending to sent). A repeat is ignored by `next`.
        if (isRequest) queue.push({ kind: 'event', bookingId: w.bookingId, event: { type: 'send_accepted', key: a.key } });
        return;
      case 'in_flight':
        return;
      case 'failed_temp':
        await store.updateOutbound(a.key, { status: 'failed_temp' });
        queue.push({ kind: 'event', bookingId: w.bookingId, event: { type: 'send_failed_temp', key: a.key } });
        return;
      case 'failed_perm':
        await store.updateOutbound(a.key, { status: 'failed' });
        queue.push({ kind: 'event', bookingId: w.bookingId, event: { type: 'send_failed_perm', key: a.key, reason: res.reason } });
        return;
    }
  }

  private async applyOther(b: Booking, a: Action, now: Date): Promise<void> {
    if (a.type === 'send' || a.type === 'schedule_timer' || a.type === 'cancel_timer') return;
    if (a.type === 'log_refusal') {
      await this.ports.store.addAgentAction({ bookingId: b.id, kind: 'refusal', approvalId: a.approvalId, reason: a.reason, at: now.toISOString() });
      return;
    }
    await this.ports.effects.apply(b.id, a, now);
  }

  /** The approval on an event is replaced by the stored row; one not on file is no approval. */
  private async withStoredApprovals(ev: BookingEvent): Promise<BookingEvent> {
    const load = async (rec: ApprovalRecord | null | undefined): Promise<ApprovalRecord | null> => {
      if (!rec?.id) return null;
      const s = await this.ports.approvals.get(rec.id);
      if (!s) return null;
      const { usedForKey: _k, ...plain } = s;
      void _k;
      return plain;
    };
    if (!('approval' in ev)) return ev;
    const approval = await load(ev.approval);
    if (ev.type === 'approve' && ev.standing) {
      return { ...ev, approval, standing: { confirm: await load(ev.standing.confirm), release: await load(ev.standing.release) } };
    }
    return { ...ev, approval } as BookingEvent;
  }
}

function outboundRow(bookingId: string, a: SendAction, message: VenueMessage | null, now: Date): OutboundRow {
  return {
    bookingId,
    key: a.key,
    step: a.step,
    sequence: a.sequence,
    approvalId: a.approvalId,
    coveredBy: a.coveredBy,
    message: message ?? { type: 'text', body: '' },
    waMessageId: null,
    status: 'written',
    at: now.toISOString(),
  };
}

/** What a message caused by this event may say: the fields a venue asked, the organiser's answer, minutes late. */
function composeContextOf(ev: BookingEvent): ComposeContext {
  if (ev.type === 'venue_reply' && ev.asks) return { asks: ev.asks };
  if (ev.type === 'organiser_answer') return { organiserText: ev.text };
  if (ev.type === 'running_late') return { minutes: ev.minutes };
  return {};
}

// ---------- in-memory ports, for tests and the simulator ----------

export class MemoryBookingStore implements BookingStorePort {
  readonly bookings = new Map<string, Booking>();
  readonly events: BookingEventRow[] = [];
  readonly outboundRows: OutboundRow[] = [];
  readonly inboundRows: InboundRow[] = [];
  readonly agentActions: AgentActionRow[] = [];
  private order: string[] = [];

  insert(b: Booking): void {
    if (this.bookings.has(b.id)) throw new Error(`booking ${b.id} exists`);
    this.bookings.set(b.id, structuredClone(b));
    this.order.unshift(b.id);
  }
  load(id: string): Booking | null {
    const b = this.bookings.get(id);
    return b ? structuredClone(b) : null;
  }
  save(next: Booking, expectedVersion: number): void {
    const cur = this.bookings.get(next.id);
    if (!cur || cur.version !== expectedVersion) throw new VersionConflict(`booking ${next.id}: version ${cur?.version} is not ${expectedVersion}`);
    this.bookings.set(next.id, structuredClone(next));
  }
  forPlace(placeId: string): Booking[] {
    return this.order.map((id) => this.bookings.get(id)!).filter((b) => b.details.placeId === placeId).map((b) => structuredClone(b));
  }
  addEvent(row: BookingEventRow): void {
    this.events.push(row);
  }
  addOutbound(row: OutboundRow): void {
    if (this.outboundRows.some((r) => r.key === row.key)) throw new Error(`dedupe_key ${row.key} exists`);
    this.outboundRows.push(row);
  }
  updateOutbound(key: string, patch: Partial<Pick<OutboundRow, 'waMessageId' | 'status'>>): void {
    const r = this.outboundRows.find((x) => x.key === key);
    if (r) Object.assign(r, patch);
  }
  outbound(key: string): OutboundRow | null {
    return this.outboundRows.find((x) => x.key === key) ?? null;
  }
  outboundByWaId(waMessageId: string): OutboundRow | null {
    return this.outboundRows.find((x) => x.waMessageId === waMessageId) ?? null;
  }
  addInbound(row: InboundRow): void {
    this.inboundRows.push(row);
  }
  inbound(waMessageId: string): InboundRow | null {
    return this.inboundRows.find((x) => x.waMessageId === waMessageId) ?? null;
  }
  addAgentAction(row: AgentActionRow): void {
    this.agentActions.push(row);
  }
}

export class MemoryApprovals implements ApprovalPort {
  readonly rows = new Map<string, StoredApproval>();
  add(rec: ApprovalRecord): ApprovalRecord {
    this.rows.set(rec.id, { ...rec, usedForKey: null });
    return rec;
  }
  get(id: string): StoredApproval | null {
    const r = this.rows.get(id);
    return r ? { ...r } : null;
  }
  spend(id: string, key: string, now: Date): boolean {
    const r = this.rows.get(id);
    if (!r) return false;
    if (r.usedAt) return r.usedForKey === key;
    r.usedAt = now.toISOString();
    r.usedForKey = key;
    return true;
  }
}

export interface TimerJob extends TimerRow {
  bookingId: string;
  firedAt: string | null;
  result: 'fired' | 'cancelled' | null;
}

export class MemoryTimers implements TimerPort {
  readonly jobs: TimerJob[] = [];
  schedule(bookingId: string, timer: TimerRow): void {
    this.jobs.push({ ...timer, bookingId, firedAt: null, result: null });
  }
  cancel(timerId: string, now: Date): void {
    const j = this.jobs.find((x) => x.id === timerId && !x.firedAt);
    if (j) Object.assign(j, { firedAt: now.toISOString(), result: 'cancelled' });
  }
  /** The earliest timer not fired or cancelled. */
  nextDue(): TimerJob | undefined {
    return this.jobs.filter((j) => !j.firedAt).sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.expectedVersion - b.expectedVersion)[0];
  }
  markFired(timerId: string, now: Date): void {
    const j = this.jobs.find((x) => x.id === timerId && !x.firedAt);
    if (j) Object.assign(j, { firedAt: now.toISOString(), result: 'fired' });
  }
}

export interface EffectRow {
  bookingId: string;
  action: EffectAction;
  at: string;
}

export class MemoryEffects implements EffectsPort {
  readonly rows: EffectRow[] = [];
  constructor(private readonly onApply?: (bookingId: string, action: EffectAction, now: Date) => void) {}
  apply(bookingId: string, action: EffectAction, now: Date): void {
    this.rows.push({ bookingId, action, at: now.toISOString() });
    this.onApply?.(bookingId, action, now);
  }
}
