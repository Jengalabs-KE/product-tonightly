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
import { next, requestCover, TERMINAL_STATES, type Action, type Booking, type BookingEvent, type BookingState, type EventType, type Outcome, type SendAction, type SendStep, type TimerRow, type VenueAnswer } from './state-machine.js';
import { composeVenueMessage, readButtonPayload, type ComposeContext, type GatewayEvent, type GatewayPort, type InboundContent, type VenueMessage } from './gateway-port.js';
import { isStopText, type ReadBy, type ReadResult } from './read-reply.js';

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
  /** How the message was matched to this booking (r1 finding 1). */
  routedBy?: RouteBy;
  at: string;
}

/**
 * How a venue message is matched to a booking, in this order (r1 finding 1):
 * - `button`: a tap on one of our buttons names its booking in the payload (checked against the sender's place).
 * - `reply_to`: WhatsApp's reply context names one of our messages to that place.
 * - `only_live`: no context, and exactly one booking at the place is live (request out, not finished, not failed).
 * - `only_booking`: no context, no live booking, and exactly one booking at the place ever had its request out.
 * - `desk`: the desk chose the booking for a message that was not routed (`deliverTo`).
 */
export type RouteBy = 'button' | 'reply_to' | 'only_live' | 'only_booking' | 'desk';

/**
 * A venue message the executor would not put on one booking, because that would be a guess. It goes to the desk
 * (part 3: one desk item listing the candidates; the desk picks the booking and calls `deliverTo`). A STOP is not
 * left waiting: it is applied to every candidate at once (`appliedTo`), since it is about the venue, not one booking.
 */
export interface UnroutedRow {
  waMessageId: string;
  placeId: string;
  reason: UnroutedReason;
  /** The bookings it could be for, newest first (IDs only). */
  candidates: string[];
  /** The bookings a STOP was applied to (empty for anything else). */
  appliedTo: string[];
  /** Kept so the desk can deliver it to the booking it picks. */
  content: InboundContent;
  /** The venue's words, for the desk only (dropped after 90 days, like `booking_messages.body`). */
  body: string;
  at: string;
}

/**
 * - `several_live_bookings`: more than one live booking at the place, and no button or reply context.
 * - `live_and_recently_closed`: one live booking and one or more closed bookings whose slot passed less than 24 hours ago
 *   (or has not passed), or that were written to or answered in the last 24 hours (N1, `CLOSED_CANDIDATE_MS`): the
 *   venue's words may be about the closed one, so they are not put on the live one. Part 3's store and desk must hold
 *   these for the desk whatever the age of the reply. Past that bound a typed reply goes to the only live booking.
 * - `several_closed_bookings`: no live booking, and more than one finished one.
 * - `no_booking_at_place`: the place has no booking whose request went out.
 * - `not_this_place`: the button or reply context names a booking at another place (or none we know).
 */
export type UnroutedReason = 'several_live_bookings' | 'live_and_recently_closed' | 'several_closed_bookings' | 'no_booking_at_place' | 'not_this_place';

export interface AgentActionRow {
  bookingId: string;
  kind: 'send' | 'refusal' | 'desk_override';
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

/** N1: how long a closed booking stays a candidate for a typed reply: 24 hours after its slot, or after its last touch. */
export const CLOSED_CANDIDATE_MS = 24 * 60 * 60_000;

export interface BookingStorePort {
  load(id: string): Awaitable<Booking | null>;
  /** Saves `next` only if the stored version is still `expectedVersion`; otherwise throws `VersionConflict`. */
  save(next: Booking, expectedVersion: number): Awaitable<void>;
  /** Bookings for a place, newest first (to find the booking a venue message is about). */
  forPlace(placeId: string): Awaitable<Booking[]>;
  /** When we last wrote to the venue about this booking (the latest outbound row), or null. */
  lastOutboundAt(bookingId: string): Awaitable<string | null>;
  addEvent(row: BookingEventRow): Awaitable<void>;
  addOutbound(row: OutboundRow): Awaitable<void>;
  updateOutbound(key: string, patch: Partial<Pick<OutboundRow, 'waMessageId' | 'status'>>): Awaitable<void>;
  outbound(key: string): Awaitable<OutboundRow | null>;
  outboundByWaId(waMessageId: string): Awaitable<OutboundRow | null>;
  addInbound(row: InboundRow): Awaitable<void>;
  inbound(waMessageId: string): Awaitable<InboundRow | null>;
  /** A venue message not put on one booking: the desk decides (part 3: a desk item). */
  addUnrouted(row: UnroutedRow): Awaitable<void>;
  unrouted(waMessageId: string): Awaitable<UnroutedRow | null>;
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

type Route =
  | { kind: 'unknown' }
  | { kind: 'booking'; booking: Booking; by: RouteBy }
  | { kind: 'unrouted'; placeId: string; reason: UnroutedReason; candidates: Booking[] };

/** A booking a venue may still be answering: its request went out, it has not ended, and it did not fail to send. */
function isLive(b: Booking): boolean {
  return b.firstSentAt !== null && !TERMINAL_STATES.includes(b.state) && b.state !== 'send_failed';
}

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
      // `failed` and `refused` are final: a later `delivered` or `read` does not overwrite them (r1 finding 10).
      const order: OutboundStatus[] = ['written', 'accepted', 'failed_temp', 'delivered', 'read'];
      const final = row.status === 'failed' || row.status === 'refused';
      if (!final) {
        if (ev.status === 'failed') await store.updateOutbound(row.key, { status: 'failed' });
        else if (order.indexOf(ev.status) > order.indexOf(row.status)) await store.updateOutbound(row.key, { status: ev.status });
      }
      return this.dispatch(row.bookingId, { type: 'message_status', key: row.key, status: ev.status }, now);
    }
    if (await store.inbound(ev.messageId)) return [];
    if (await store.unrouted(ev.messageId)) return [];
    const route = await this.route(ev, now);
    if (route.kind === 'unknown') return [];
    if (route.kind === 'booking') return this.readAndApply(route.booking, ev, now, body, route.by);

    // Not one booking: do not guess. A STOP is honoured on every candidate at once (8.5: "at once"); anything else
    // waits for the desk, and nothing is read (no model call) and nothing is sent.
    const reports: StepReport[] = [];
    const appliedTo: string[] = [];
    if (ev.content.type === 'text' && isStopText(ev.content.text)) {
      for (const c of route.candidates) {
        reports.push(...(await this.dispatch(c.id, { type: 'venue_reply', messageId: ev.messageId, answer: 'STOP', confidence: 1 }, now)));
        appliedTo.push(c.id);
      }
    }
    await store.addUnrouted({
      waMessageId: ev.messageId,
      placeId: route.placeId,
      reason: route.reason,
      candidates: route.candidates.map((c) => c.id),
      appliedTo,
      content: ev.content,
      body,
      at: now.toISOString(),
    });
    return reports;
  }

  /**
   * The desk picked the booking for a venue message that was not routed (or a person routes one by hand): read it
   * for that booking and apply it. A message already applied is not read again.
   */
  async deliverTo(bookingId: string, ev: Extract<GatewayEvent, { kind: 'message' }>, now: Date, body = '', override?: { reason: string }): Promise<StepReport[]> {
    if (await this.ports.store.inbound(ev.messageId)) return [];
    const b = await this.ports.store.load(bookingId);
    if (!b) throw new Error(`no booking ${bookingId}`);
    // N4: only a message the executor itself left for the desk, at this booking's place, for one of its candidates.
    const row = await this.ports.store.unrouted(ev.messageId);
    if (!row) throw new Error(`message ${ev.messageId} was not left for the desk`);
    if (row.placeId !== b.details.placeId) throw new Error(`message ${ev.messageId} is from another place than booking ${bookingId}`);
    if (!row.candidates.includes(bookingId)) {
      if (!override?.reason.trim()) throw new Error(`booking ${bookingId} is not a candidate for message ${ev.messageId}; a desk override needs a reason`);
      await this.ports.store.addAgentAction({ bookingId, kind: 'desk_override', reason: `override: ${override.reason.trim()} (message ${ev.messageId})`, approvalId: null, at: now.toISOString() });
    }
    return this.readAndApply(b, ev, now, body, 'desk');
  }

  private async readAndApply(b: Booking, ev: Extract<GatewayEvent, { kind: 'message' }>, now: Date, body: string, routedBy: RouteBy): Promise<StepReport[]> {
    const { store } = this.ports;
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
      routedBy,
      at: now.toISOString(),
    });
    return reports;
  }

  /** Which booking a venue message is about (see `RouteBy`). Never a guess between two bookings. */
  private async route(ev: Extract<GatewayEvent, { kind: 'message' }>, now: Date): Promise<Route> {
    const { store } = this.ports;
    // A number that is no venue we know: not a booking message.
    if (!ev.placeId) return { kind: 'unknown' };
    const placeId = ev.placeId;
    const atPlace = (b: Booking | null): b is Booking => !!b && b.details.placeId === placeId;

    // Our button names its booking. A payload that does not parse is no booking (read as Unclear below).
    if (ev.content.type === 'button') {
      const p = readButtonPayload(ev.content.id);
      if (p) {
        const b = await store.load(p.bookingId);
        if (atPlace(b)) return { kind: 'booking', booking: b, by: 'button' };
        return { kind: 'unrouted', placeId, reason: 'not_this_place', candidates: [] };
      }
    }
    if (ev.replyTo) {
      const row = await store.outboundByWaId(ev.replyTo);
      if (row) {
        const b = await store.load(row.bookingId);
        if (atPlace(b)) return { kind: 'booking', booking: b, by: 'reply_to' };
        return { kind: 'unrouted', placeId, reason: 'not_this_place', candidates: [] };
      }
    }
    // No context (a typed reply normally has none): only a booking that is the only one it can be.
    const asked = (await store.forPlace(placeId)).filter((b) => b.firstSentAt !== null);
    const live = asked.filter(isLive);
    if (live.length > 1) return { kind: 'unrouted', placeId, reason: 'several_live_bookings', candidates: live };
    if (live.length === 1) {
      // N1: a booking we wrote to the venue about (or the venue answered) within its reply window may be what the
      // venue is answering now. Then it is not a guess to put the words on the live booking: the desk decides.
      const recent: Booking[] = [];
      for (const b of asked) if (!isLive(b) && (await this.touchedRecently(b, now))) recent.push(b);
      if (recent.length) return { kind: 'unrouted', placeId, reason: 'live_and_recently_closed', candidates: [live[0]!, ...recent] };
      return { kind: 'booking', booking: live[0]!, by: 'only_live' };
    }
    if (asked.length === 1) return { kind: 'booking', booking: asked[0]!, by: 'only_booking' };
    if (asked.length > 1) return { kind: 'unrouted', placeId, reason: 'several_closed_bookings', candidates: asked };
    return { kind: 'unrouted', placeId, reason: 'no_booking_at_place', candidates: [] };
  }

  /**
   * N1 (p2fix3): a closed booking stays a candidate for a venue's typed reply, whatever the speed of the answer, while
   * EITHER its slot (the latest of details, confirmed, counter) has not passed by more than `CLOSED_CANDIDATE_MS`, OR its
   * last touch (our last outbound, or the venue's last reply) is within `CLOSED_CANDIDATE_MS`. Past both, it is no
   * candidate: a typed reply then goes to the only live booking (a known limit, see DESIGN.md).
   */
  private async touchedRecently(b: Booking, now: Date): Promise<boolean> {
    const slots = [b.details.slot, b.confirmed?.slot, b.counter?.slot].filter((x): x is string => !!x).map((x) => new Date(x).getTime()).filter((n) => !Number.isNaN(n));
    if (slots.length && now.getTime() <= Math.max(...slots) + CLOSED_CANDIDATE_MS) return true;
    const last = [await this.ports.store.lastOutboundAt(b.id), b.lastVenueReplyAt].filter((x): x is string => !!x).sort().pop();
    if (!last) return false;
    return now.getTime() - new Date(last).getTime() <= CLOSED_CANDIDATE_MS;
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
      // A refused row holds an empty placeholder, not a message: there is nothing to send again (r1 finding 10).
      if (!row || row.status === 'refused') return { ok: false, reason: 'retry_of_unknown_message' };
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
  readonly unroutedRows: UnroutedRow[] = [];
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
  lastOutboundAt(bookingId: string): string | null {
    return this.outboundRows.filter((r) => r.bookingId === bookingId && r.status !== 'refused').map((r) => r.at).sort().pop() ?? null;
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
  addUnrouted(row: UnroutedRow): void {
    this.unroutedRows.push(row);
  }
  unrouted(waMessageId: string): UnroutedRow | null {
    return this.unroutedRows.find((x) => x.waMessageId === waMessageId) ?? null;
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
