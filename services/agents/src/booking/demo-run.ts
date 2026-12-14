/**
 * One booking against one demo venue, in memory, on a clock the caller moves (pb5).
 *
 * The same pieces the API uses, without a database: the executor runs the machine, the demo venue
 * answers from its script, replies are read by `readVenueReply` (rules, then the recorded model), and
 * timers and deliveries fire in time order when the clock moves. Tests use it to walk every demo
 * script to its end; the API's store does the same steps on its tables.
 */
import type { ModelProvider } from '../model/provider.js';
import { demoDeliveries, demoReplyModel, DEMO_TIMING, type DemoDelivery, type DemoScript, type DemoTiming } from './demo-venues.js';
import { drive, type ExecutorPorts, type StepRecord } from './executor.js';
import { readVenueReply } from './read-reply.js';
import type { ApprovalRecord, Pauses, SendContext, VenueOptIn } from './rules.js';
import type { Action, Booking, BookingEvent, SendAction, TimerRow } from './state-machine.js';

export interface DemoOutboxItem {
  key: string;
  step: SendAction['step'];
  at: string;
}

type DueItem = { at: string } & ({ kind: 'timer'; timer: TimerRow } | { kind: 'delivery'; d: DemoDelivery });
type Due = DueItem & { seq: number };

const OPEN: VenueOptIn = { exists: true, optedOut: false, paused: false };
const NO_PAUSES: Pauses = { agent: false, venue: false, city: false };

export class DemoBookingRun {
  booking: Booking;
  readonly outbox: DemoOutboxItem[] = [];
  readonly recorded: Action[] = [];
  readonly steps: StepRecord[] = [];
  readonly replies: { messageId: string; text: string; by: 'rules' | 'model' }[] = [];
  private due: Due[] = [];
  private seq = 0;
  private sentKeys = new Set<string>();
  private readonly model: ModelProvider;
  private readonly timing: DemoTiming;
  now: Date;
  facts: { venue: VenueOptIn; pauses: Pauses };

  constructor(
    readonly script: DemoScript,
    booking: Booking,
    start: Date,
    opts: { model?: ModelProvider; timing?: DemoTiming; facts?: { venue: VenueOptIn; pauses: Pauses } } = {},
  ) {
    this.booking = booking;
    this.now = start;
    this.model = opts.model ?? demoReplyModel();
    this.timing = opts.timing ?? DEMO_TIMING;
    this.facts = opts.facts ?? { venue: OPEN, pauses: NO_PAUSES };
  }

  /** The facts `approve` checks (8.1): a demo venue counts as opted in. */
  sendContext(): SendContext {
    return { venue: { ...this.facts.venue, openNow: true }, pauses: this.facts.pauses, attempt: this.booking.attempt, others: [] };
  }

  private ports(): ExecutorPorts {
    return {
      sendFacts: async () => this.facts,
      send: async (b, a) => {
        // The gateway refuses a repeat key: a retry of the same key does not send twice.
        if (!this.sentKeys.has(a.key)) {
          this.sentKeys.add(a.key);
          this.outbox.push({ key: a.key, step: a.step, at: this.now.toISOString() });
          for (const d of demoDeliveries(this.script, b, a, this.now, this.timing)) this.push({ kind: 'delivery', d, at: d.at });
        }
        return 'accepted';
      },
      schedule: async (_b, t) => {
        this.push({ kind: 'timer', timer: t, at: t.dueAt });
      },
      cancelTimer: async (_b, timerId) => {
        this.due = this.due.filter((x) => !(x.kind === 'timer' && x.timer.id === timerId));
      },
      record: async (_b, a) => {
        this.recorded.push(a);
      },
    };
  }

  private push(x: DueItem): void {
    this.due.push({ ...x, seq: this.seq++ });
  }

  /** Runs one event now. */
  async event(ev: BookingEvent): Promise<StepRecord[]> {
    const r = await drive(this.booking, ev, this.now, this.ports(), { onStep: async (s) => void this.steps.push(s) });
    this.booking = r.booking;
    return r.steps;
  }

  async approve(approval: ApprovalRecord | null): Promise<StepRecord[]> {
    return this.event({ type: 'approve', approval, ctx: this.sendContext() });
  }

  /** Moves the clock to `to`, firing every timer and delivery due on the way, in time order. */
  async advanceTo(to: Date): Promise<void> {
    for (;;) {
      this.due.sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq);
      const first = this.due[0];
      if (!first || new Date(first.at).getTime() > to.getTime()) break;
      this.due.shift();
      this.now = new Date(Math.max(this.now.getTime(), new Date(first.at).getTime()));
      if (first.kind === 'timer') {
        await this.event({ type: 'timer_fired', timerId: first.timer.id, ctx: this.sendContext() });
      } else if (first.d.kind === 'status') {
        await this.event({ type: 'message_status', key: first.d.key, status: first.d.status });
      } else {
        const { event, by } = await readVenueReply(this.model, this.booking, first.d.messageId, first.d.text, this.now);
        this.replies.push({ messageId: first.d.messageId, text: first.d.text, by });
        await this.event(event);
      }
    }
    if (to.getTime() > this.now.getTime()) this.now = to;
  }

  /** Moves the clock forward by `ms`. */
  async advance(ms: number): Promise<void> {
    await this.advanceTo(new Date(this.now.getTime() + ms));
  }

  pending(): number {
    return this.due.length;
  }
}
