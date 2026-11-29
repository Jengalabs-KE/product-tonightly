/**
 * The user's tap (doc 07, rules 1 and 2, and the autonomy table).
 *
 * Booking, sending the first message to a venue, changing or cancelling a
 * booking, accepting a counter-offer, paying and posting a review all need a
 * tap from the right person. The app's API issues an approval when the person
 * taps; agents can only check and use approvals, never make them.
 *
 * The split is structural: agents are given a `TapVerifier`, which has no way
 * to issue. Only the app layer holds the `TapRegistry`.
 */
import type { Clock } from '../util/clock.js';
import { MINUTE } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';

export type TapAction =
  | 'send_booking_request'
  | 'accept_counter_offer'
  | 'change_booking'
  | 'cancel_booking'
  | 'pay'
  | 'post_review'
  | 'message_venue'
  | 'join_waitlist';

export interface Approval {
  id: string;
  userId: string;
  action: TapAction;
  subjectId: string; // booking, plan or draft id
  /** What the person saw and agreed to, for example the time window and party size. */
  scope: Record<string, string | number>;
  issuedAt: string;
  expiresAt: string;
  used: boolean;
}

export class ApprovalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalError';
  }
}

export interface TapVerifier {
  /** Checks an approval and marks it used. Throws ApprovalError if it does not fit. */
  consume(q: { approvalId: string | undefined; userId: string; action: TapAction; subjectId: string }): Approval;
  peek(approvalId: string): Approval | undefined;
}

export class TapRegistry implements TapVerifier {
  private approvals = new Map<string, Approval>();
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdMaker,
    private readonly ttlMinutes = 15,
  ) {}

  /** Called by the app API when a person taps. Never handed to agents. */
  issue(q: { userId: string; action: TapAction; subjectId: string; scope?: Record<string, string | number> }): Approval {
    const now = this.clock.now();
    const a: Approval = {
      id: this.ids.next('tap'),
      userId: q.userId,
      action: q.action,
      subjectId: q.subjectId,
      scope: q.scope ?? {},
      issuedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.ttlMinutes * MINUTE).toISOString(),
      used: false,
    };
    this.approvals.set(a.id, a);
    return a;
  }

  consume(q: { approvalId: string | undefined; userId: string; action: TapAction; subjectId: string }): Approval {
    if (!q.approvalId) throw new ApprovalError(`"${q.action}" needs the user's tap`);
    const a = this.approvals.get(q.approvalId);
    if (!a) throw new ApprovalError('Unknown approval');
    if (a.used) throw new ApprovalError('Approval already used');
    if (a.userId !== q.userId) throw new ApprovalError('Approval belongs to someone else');
    if (a.action !== q.action) throw new ApprovalError(`Approval is for "${a.action}", not "${q.action}"`);
    if (a.subjectId !== q.subjectId) throw new ApprovalError('Approval is for a different booking or plan');
    if (new Date(a.expiresAt).getTime() < this.clock.now().getTime()) throw new ApprovalError('Approval expired');
    a.used = true;
    return a;
  }

  peek(approvalId: string): Approval | undefined {
    return this.approvals.get(approvalId);
  }

  /** Read-only view for agents. */
  verifier(): TapVerifier {
    return { consume: (q) => this.consume(q), peek: (id) => this.peek(id) };
  }
}
