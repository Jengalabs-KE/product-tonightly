/**
 * The booking executor (DESIGN.md, part 2). Runs `next` for one event and performs the actions it
 * returns, in order, through ports. The machine stays the only owner of booking state; the executor
 * only carries out what it says.
 *
 * - Every send passes `guardSend` first (the approval, the message budget, pauses, the venue's opt-in).
 *   A send the guard refuses is logged and fed back as `send_failed_perm`, so the organiser is told.
 * - What the gateway answers at once (accepted, or a failure) is fed back as the next event. The
 *   request is first marked `send_started`, as the machine expects.
 * - `onStep` sees every step before its actions run, so a caller can write the log rows in order.
 *
 * Nothing here reads a clock, a network or a database: the ports do.
 */
import { guardSend, PLAN03_RULES, type BookingRulesConfig, type Pauses, type VenueOptIn } from './rules.js';
import { next, type Action, type Booking, type BookingEvent, type SendAction, type StepResult, type TimerKind, type TimerRow } from './state-machine.js';

export type GatewayAnswer = 'accepted' | 'failed_temp' | 'failed_perm';

export interface ExecutorPorts {
  /** The facts for the last check before each send. */
  sendFacts(b: Booking): Promise<{ venue: VenueOptIn; pauses: Pauses }>;
  /** Hands one message to the gateway, under its key. A repeat key must not send twice. */
  send(b: Booking, a: SendAction): Promise<GatewayAnswer>;
  schedule(b: Booking, t: TimerRow): Promise<void>;
  cancelTimer(b: Booking, timerId: string, kind: TimerKind): Promise<void>;
  /** Every other action (notices, desk, re-plan, self routes, opt-outs, ops flags, refusals). */
  record(b: Booking, a: Exclude<Action, SendAction | { type: 'schedule_timer' } | { type: 'cancel_timer' }>): Promise<void>;
}

export interface StepRecord {
  before: Booking;
  event: BookingEvent;
  result: StepResult;
}

export interface DriveResult {
  booking: Booking;
  steps: StepRecord[];
  /** The outcome of the first event (the one the caller passed in). */
  first: StepResult;
}

/** More than this many steps from one event is a bug (a feedback loop): stop and say so. */
export const MAX_STEPS = 24;

/**
 * Runs one event and every event the gateway's answers produce, in order. `onStep` is called for each
 * step before its actions are performed. Refused and ignored steps perform nothing.
 */
export async function drive(
  booking: Booking,
  event: BookingEvent,
  now: Date,
  ports: ExecutorPorts,
  opts: { cfg?: BookingRulesConfig; onStep?: (s: StepRecord) => Promise<void> } = {},
): Promise<DriveResult> {
  const cfg = opts.cfg ?? PLAN03_RULES;
  const queue: BookingEvent[] = [event];
  const steps: StepRecord[] = [];
  let b = booking;
  while (queue.length) {
    if (steps.length >= MAX_STEPS) throw new Error(`invariant: more than ${MAX_STEPS} steps from one ${event.type}`);
    const ev = queue.shift()!;
    const result = next(b, ev, now, cfg);
    const rec = { before: b, event: ev, result };
    steps.push(rec);
    await opts.onStep?.(rec);
    if (result.outcome === 'moved' || result.outcome === 'stayed') {
      b = result.booking;
      queue.push(...(await perform(b, result.actions, ports)));
    }
  }
  return { booking: b, steps, first: steps[0]!.result };
}

/** Performs actions in order. Returns the events the gateway's answers produce. */
export async function perform(b: Booking, actions: readonly Action[], ports: ExecutorPorts): Promise<BookingEvent[]> {
  const follow: BookingEvent[] = [];
  for (const a of actions) {
    switch (a.type) {
      case 'send': {
        const isRequest = a.key === b.requestKey && !a.retry;
        if (isRequest && b.state === 'approved') follow.push({ type: 'send_started', key: a.key });
        const facts = await ports.sendFacts(b);
        const g = guardSend(a, facts);
        if (!g.ok) {
          await ports.record(b, { type: 'log_refusal', reason: `guard: ${g.reason}: ${a.step} not sent`, approvalId: a.approvalId });
          follow.push({ type: 'send_failed_perm', key: a.key, reason: g.reason });
          break;
        }
        const answer = await ports.send(b, a);
        if (answer === 'accepted') follow.push({ type: 'send_accepted', key: a.key });
        else if (answer === 'failed_temp') follow.push({ type: 'send_failed_temp', key: a.key });
        else follow.push({ type: 'send_failed_perm', key: a.key, reason: 'gateway refused' });
        break;
      }
      case 'schedule_timer':
        await ports.schedule(b, a.timer);
        break;
      case 'cancel_timer':
        await ports.cancelTimer(b, a.timerId, a.kind);
        break;
      default:
        await ports.record(b, a);
    }
  }
  return follow;
}

