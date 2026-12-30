/**
 * The booking agent's state machine (plan/03 section 8), as one pure function:
 *
 *   next(booking, event, now, config?) -> { outcome, booking, actions, reason? }
 *
 * No I/O. No clock reads. The input booking is never changed; a new one is returned. The caller
 * (B29 parts 2 and 3, see DESIGN.md) performs the actions in one transaction with a version check:
 * send, schedule timer, cancel timer, hand to desk, re-plan, tell the organiser, record an opt-out.
 *
 * Scope (plan/03 8): one booking attempt for one Plan at one venue by WhatsApp. One attempt is active
 * per Plan at a time (rules.checkOnePerPlan). An attempt is a request or a hold (GD-5). The table also has
 * the three states plan/03 8.2 gained from plan/12: `handed_off` (a self route), `held` (the venue said yes to
 * a hold) and `released` (a hold, or a table confirmed from one, let go). The facts only the Plan knows (who is
 * in, who tapped the lock) arrive on the event; G8 (`bookings/hold/`) and G4 (`bookings/self/`) supply them.
 *
 * Outcomes:
 * - `moved`: the state changed (write one `booking_events` row).
 * - `stayed`: allowed, the state is the same, but the booking or the actions changed (a reminder, a resend).
 * - `ignored`: a repeat or stale input (duplicate webhook, a timer the state moved past). Nothing changes.
 * - `refused`: an event the state does not allow, or a failed rule (no approval, details mismatch).
 *   The booking is returned unchanged. Rule refusals carry a `log_refusal` action (8.7); illegal events carry none.
 */
import {
  checkApproval,
  type ApprovalFailure,
  type CheckResult,
  checkBeforeSend,
  checkTiming,
  checkContext,
  checkOnePerPlan,
  inDeskHours,
  inSendingWindow,
  localParts,
  MIN_LEAD_MS,
  HOUR_MS,
  MESSAGE_BUDGET,
  MINUTE_MS,
  PLAN03_RULES,
  type ApprovalAction,
  type ApprovalDetails,
  type ApprovalExpectation,
  type ApprovalRecord,
  type BookingRulesConfig,
  type Fallback,
  type PauseFailure,
  type PlanAttempt,
  type SendContext,
  type VenueFailure,
} from './rules.js';

// ---------- states (plan/03 8.2) ----------

export const BOOKING_STATES = [
  'draft',
  'handed_off',
  'held',
  'released',
  'approved',
  'sending',
  'sent',
  'delivered',
  'read',
  'waiting',
  'followed_up',
  'clarifying',
  'needs_info',
  'counter_offered',
  'deposit_info',
  'human_review',
  'confirmed',
  'declined',
  'no_reply',
  'expired',
  'send_failed',
  'withdrawn',
  'cancelled_by_user',
  'cancelled_by_venue',
  'venue_opted_out',
  'completed',
  'no_show',
] as const;
export type BookingState = (typeof BOOKING_STATES)[number];

/** Marked "Terminal" in 8.2. `confirmed` is "terminal until changed", so it is not here. */
export const TERMINAL_STATES: readonly BookingState[] = [
  'released',
  'declined',
  'expired',
  'withdrawn',
  'cancelled_by_user',
  'cancelled_by_venue',
  'venue_opted_out',
  'completed',
  'no_show',
];

/** The request is out and we wait for the venue (8.2 sent / delivered / read / waiting / followed_up). */
export const AWAITING_VENUE: readonly BookingState[] = ['sent', 'delivered', 'read', 'waiting', 'followed_up'];

/** States a venue reply is read in as an answer to the open request. */
const ANSWERABLE: readonly BookingState[] = [...AWAITING_VENUE, 'clarifying', 'needs_info', 'no_reply'];

/** "Any waiting request becomes expired" at the hard stop (8.3). `held` is not here: only K7 ends a hold. `handed_off` is not here: no timer moves it. */
export const HARD_STOP_STATES: readonly BookingState[] = [
  'approved',
  'sending',
  ...AWAITING_VENUE,
  'clarifying',
  'needs_info',
  'counter_offered',
  'deposit_info',
  'human_review',
  'no_reply',
];

/** Before confirmation and not finished: the organiser (or the Plan moving on) can withdraw. */
export const WITHDRAWABLE: readonly BookingState[] = [
  'draft',
  'handed_off',
  'approved',
  'sending',
  ...AWAITING_VENUE,
  'clarifying',
  'needs_info',
  'counter_offered',
  'deposit_info',
  'human_review',
  'no_reply',
  'send_failed',
];

/** What the tracker shows (8.2, third column). */
export const TRACKER_TEXT: Record<BookingState, string> = {
  draft: 'Ready to send',
  handed_off: 'Waiting for your answer: did they say yes?',
  held: 'Held until <time>',
  released: 'Released',
  approved: 'Sending',
  sending: 'Sending',
  sent: 'Sent',
  delivered: 'Sent',
  read: 'Seen',
  waiting: 'Usually replies in about N min',
  followed_up: 'Nudged the venue',
  clarifying: 'Checking a detail',
  needs_info: 'The venue asked: …',
  counter_offered: 'They can do <time>. Take it?',
  deposit_info: "Amount, payee, the venue's rule",
  human_review: 'Our team is checking',
  confirmed: 'Booked with Plansy + code',
  declined: 'Re-plan',
  no_reply: 'Options',
  expired: 'Options',
  send_failed: 'Options',
  withdrawn: '—',
  cancelled_by_user: '—',
  cancelled_by_venue: '—',
  venue_opted_out: 'Options',
  completed: '—',
  no_show: '—',
};

/** The tracker line for a booking: a self-route yes reads "Confirmed by you" (plan/03 8.2). */
export function trackerText(b: Pick<Booking, 'state' | 'confirmed'>): string {
  if (b.state === 'confirmed' && b.confirmed?.by === 'user_reported') return 'Confirmed by you';
  return TRACKER_TEXT[b.state];
}

// ---------- numbers (8.3, 8.4, 8.5, 8.6) ----------

export const LIMITS = {
  /** T1 (8.3), measured from `sent`. */
  replyWindowPeakMin: 20,
  replyWindowOffPeakMin: 30,
  /** T2 (8.3), from the first send. */
  finalWindowMin: 45,
  /** "Keep waiting once more for 30 minutes if that still ends 3 hours before the booking time." */
  keepWaitingMin: 30,
  keepWaitingMustEndBeforeMs: 3 * HOUR_MS,
  /** Hard stop (8.3): 2 hours before the requested time. */
  hardStopBeforeMs: 2 * HOUR_MS,
  /** Counter-offer hold (8.3): 15 minutes, or the venue's stated hold if longer, to a maximum of 60. */
  counterHoldMin: 15,
  counterHoldMaxMin: 60,
  counterReminderMin: 10,
  /** Clarify (8.3). */
  clarifyMin: 10,
  /** Not delivered (8.3). */
  notDeliveredMin: 5,
  /** Temporary failure (8.4): retry after 10 s, 60 s, 5 min; then send_failed. */
  retryDelaysMs: [10_000, 60_000, 5 * MINUTE_MS] as readonly number[],
  /** Message budget (8.4). */
  messageBudget: MESSAGE_BUDGET,
  /** YES (8.5). */
  confirmConfidence: 0.9,
  /** NEEDS_INFO (8.5): at most 2 rounds answered alone. */
  maxInfoRounds: 2,
  /**
   * plan/12 1.4, the head-count rule (replaces plan/03 8.6): a change of this much or less from the last tapped size
   * is never sent (the venue is told on arrival); a bigger change goes to the venue only after one tap.
   */
  smallSizeChange: 1,
  /** 8.6: how long a change, size note or running-late note waits for the venue's answer (T2 length). */
  askWindowMin: 45,
  /** bookings.party_size check in the database. */
  minPartySize: 1,
  maxPartySize: 40,
  /** A counter acceptance that failed for good: the hold restarts for at least this long. */
  minCounterRestartMin: 5,
  /** A note to the venue stopped by a pause is tried again after this long. */
  noteRetryMin: 5,
  /** A timer handled later than this after it was due is late: its note to the venue keeps the quiet hours. */
  lateTimerMin: 15,
  /** 8.6: completed 3 hours after the booked time. */
  completeAfterMs: 3 * HOUR_MS,
  /** First contact is a template; free-form only inside the 24-hour window the venue's reply opens (8.4). */
  freeformWindowMs: 24 * HOUR_MS,
  /** K12 (8.3, plan/12 1.6): the self-route check, 45 minutes after the tap. None inside 2 hours of the table. */
  selfCheckMin: 45,
  selfCheckNoneInsideMs: 2 * HOUR_MS,
  /** K12: a second and last check 2 hours after the first, or 3 hours before the table if sooner. */
  selfCheckSecondAfterMs: 2 * HOUR_MS,
  selfCheckSecondBeforeTableMs: 3 * HOUR_MS,
  /** plan/12 2.3: the agent confirms a hold without a new tap only with at least this many people in. */
  holdMinPeopleIn: 2,
  /** plan/12 2.3 and 2.4: the head count may be within this of the sheet. */
  holdHeadCountSlack: 1,
  /** K14 (8.3): a table confirmed with no fresh tap is released by timer only inside this long before it. */
  stillOnReleaseBeforeMs: 2 * HOUR_MS,
  /** K14 decides at 2 hours before; a decision that arrives later than this after that moment keeps the table (desk). */
  stillOnReleaseGraceMs: 15 * MINUTE_MS,
} as const;

// ---------- timers (8.3) as data ----------

export type TimerKind =
  | 'queued_send'
  | 'send_retry'
  | 'reply_window'
  | 'final_window'
  | 'keep_waiting'
  | 'hard_stop'
  | 'counter_reminder'
  | 'counter_expiry'
  | 'clarify'
  | 'not_delivered'
  | 'ask_window'
  | 'complete'
  | 'self_check'
  | 'hold_confirm_by'
  | 'closing_note';

export interface TimerSpec {
  /** The `job_timers.kind` the worker stores. `inDbToday` says whether the migration already allows it. */
  jobKind: string;
  inDbToday: boolean;
  /** Plan/03 row this comes from. */
  plan: string;
  /** When it is due, in words. */
  delay: string;
  /** What fires. */
  fires: string;
  /** States in which firing does something; in any other state the timer is ignored. */
  liveIn: readonly BookingState[];
}

export const TIMERS: Record<TimerKind, TimerSpec> = {
  queued_send: {
    jobKind: 'booking_queued_send',
    inDbToday: false,
    plan: '8.1 row 4: "We\'ll send at 9:00am", and queue it, if that still leaves 2 hours.',
    delay: 'next 09:00 local (pilot: next desk-hours opening)',
    fires: 're-run the 8.1 context checks with fresh facts; send the request, or send_failed with do-it-yourself options',
    liveIn: ['approved'],
  },
  send_retry: {
    jobKind: 'booking_send_retry',
    inDbToday: false,
    plan: '8.4 temporary failure: retry up to 3 times: after 10 seconds, 60 seconds, 5 minutes.',
    delay: '10 s, then 60 s, then 5 min after each temporary failure',
    fires: 'send the same message (the request, or any later one) again under the same key',
    liveIn: BOOKING_STATES.filter((x) => x !== 'draft'),
  },
  reply_window: {
    jobKind: 'booking_followup',
    inDbToday: true,
    plan: '8.3 T1: 20 minutes in peak, 30 minutes otherwise, measured from sent. Send one follow-up template. State followed_up.',
    delay: '20 min (peak: Thu to Sat 17:00-23:00, or a same-day request made after 16:00) or 30 min, from sent',
    fires: 'one follow-up template; state followed_up',
    liveIn: ['sent', 'delivered', 'read'],
  },
  final_window: {
    jobKind: 'booking_noreply',
    inDbToday: true,
    plan: '8.3 T2: 45 minutes from the first send. State no_reply.',
    delay: '45 min from the first send',
    fires: 'state no_reply; offer call yourself, message yourself, re-plan, or keep waiting once',
    liveIn: AWAITING_VENUE,
  },
  keep_waiting: {
    jobKind: 'booking_noreply',
    inDbToday: true,
    plan: '8.3 T2: keep waiting once more for 30 minutes if that still ends 3 hours before the booking time.',
    delay: '30 min after the organiser taps Keep waiting',
    fires: 'state no_reply again (no second extension)',
    liveIn: ['waiting'],
  },
  hard_stop: {
    jobKind: 'booking_hardstop',
    inDbToday: true,
    plan: '8.3 hard stop: 2 hours before the requested time. Any waiting state becomes expired.',
    delay: 'requested time minus 2 hours',
    fires: 'state expired; one "no longer needed, thank you" to a venue that never answered',
    liveIn: HARD_STOP_STATES,
  },
  counter_reminder: {
    jobKind: 'booking_counter_reminder',
    inDbToday: false,
    plan: '8.3 counter-offer hold: one reminder at 10 minutes.',
    delay: '10 min after the counter-offer',
    fires: 'one reminder to the organiser',
    liveIn: ['counter_offered'],
  },
  counter_expiry: {
    jobKind: 'counter_expiry',
    inDbToday: true,
    plan: '8.3 counter-offer hold: 15 minutes (or the venue\'s stated hold if longer, to a maximum of 60).',
    delay: '15 to 60 min after the counter-offer',
    fires: 'tell the venue the guest could not confirm in time; state no_reply',
    liveIn: ['counter_offered'],
  },
  clarify: {
    jobKind: 'booking_clarify',
    inDbToday: false,
    plan: '8.3 clarify: 10 minutes for the venue to answer a one-word confirmation.',
    delay: '10 min after the clarifying question',
    fires: 'human_review in desk hours; otherwise show the organiser the venue\'s words',
    liveIn: ['clarifying'],
  },
  not_delivered: {
    jobKind: 'booking_not_delivered',
    inDbToday: false,
    plan: '8.3 not delivered: no delivered status 5 minutes after sent.',
    delay: '5 min after sent',
    fires: 'keep other timers; show "They may be offline" and the call option early',
    liveIn: ['sent'],
  },
  ask_window: {
    jobKind: 'booking_ask_window',
    inDbToday: false,
    plan: '8.6 change, size note and running late: the venue\'s next reply answers the open message; T2 length (45 minutes) for it to answer.',
    delay: '45 min after the change, size note or running-late note is sent',
    fires: 'close the open ask; an unanswered change is not applied (the organiser is told, call yourself)',
    liveIn: ['confirmed'],
  },
  complete: {
    jobKind: 'booking_complete',
    inDbToday: true,
    plan: '8.6: 3 hours after the booked time, completed, unless the venue reported a no-show.',
    delay: 'booked time plus 3 hours',
    fires: 'state completed',
    liveIn: ['confirmed'],
  },
  self_check: {
    jobKind: 'booking_selfcheck',
    inDbToday: true,
    plan: '8.3 self-route check (K12): 45 minutes after the tap; a second and last one later. None inside 2 hours of the table. No timer moves a handed_off booking back.',
    delay: '45 min after the tap; then 2 hours after the first, or 3 hours before the table if sooner',
    fires: 'push "Did they say yes?" with Call them; the state stays handed_off',
    liveIn: ['handed_off'],
  },
  hold_confirm_by: {
    jobKind: 'hold_confirm_by',
    inDbToday: true,
    plan: '8.3 hold confirm-by (K7): confirm or release. With "Deposit paid" set, never release: confirm at the sheet\'s count, push the organiser, alarm the desk.',
    delay: 'at K7, the confirm-by time on the hold sheet',
    fires: 'no confirm sent: the release note, state released; deposit paid: the confirm at the sheet\'s count and the desk',
    liveIn: ['held'],
  },
  closing_note: {
    jobKind: 'booking_closing_note',
    inDbToday: false,
    plan: '8.3 hard stop: "Send the venue one no longer needed, thank you message"; plan/03 G9: nothing is sent during a pause.',
    delay: '5 min after a pause stopped the note, and again until the pause is lifted',
    fires: 'the same note under the same key; at night it waits for the next opening if that is before the table; after the table time it is given up',
    liveIn: ['no_reply', 'declined', 'withdrawn', 'expired', 'cancelled_by_user', 'released'],
  },
};

export interface TimerRow {
  id: string;
  kind: TimerKind;
  dueAt: string;
  /**
   * The timer's own generation (the `job_timers.expected_version` column): the booking's `timerSeq` when it was
   * scheduled. It never changes while the timer lives, so a status webhook that bumps the booking version does not
   * stale it. Contract for part 3: the worker passes the timer ID in `timer_fired` and `next` decides (a timer not in
   * `booking.timers` is ignored). The worker must NOT compare `expected_version` with the booking's `state_version`.
   */
  expectedVersion: number;
  /** For `send_retry`: the outbound message key to send again. */
  key?: string;
}

/** An outbound message that is handed over but not yet delivered. It can fail, and then it is retried (8.4). */
export type SendAction = Extract<Action, { type: 'send' }>;
export interface PendingSend {
  action: SendAction;
  retries: number;
}

/**
 * The one note that tells the venue the table is not needed (a closing note, a released or declined offer, a cancel, a
 * released hold). `sent`: handed to the gateway; any answer but "accepted" takes that back at once. `waiting`: it has not
 * gone and a timer sends it. `not_sent`: it could not go. The booking says "told" only
 * once it arrived (`venueTold`); until then a `sent` one was only written (`venueWritten`).
 */
export interface ClosingNote {
  state: 'sent' | 'waiting' | 'not_sent';
  /** What was, or will be, handed over. It goes again only under this key. Null: it was never allowed to go. */
  action: SendAction | null;
  /** The table's time: after it the note is of no use. */
  until: string;
  /** It left and came back as failed: its key is used, so it does not go again. */
  bounced: boolean;
  /** The host said that it was delivered or read. */
  arrived?: boolean;
  /** The desk was told that this note is owed. */
  deskTold?: boolean;
}

// ---------- the booking ----------

/** Exactly what the organiser saw on the Send request sheet (8.1 row 1). */
export interface RequestDetails {
  placeId: string;
  /** Requested time, ISO. */
  slot: string;
  windowFrom: string;
  windowTo: string;
  partySize: number;
  /** The name for the table. */
  tableName: string;
  notes: string | null;
}

export type ConfirmedBy = 'venue' | 'human' | 'user_reported';

/**
 * Who talks to the venue. `agent`: Plansy sends on WhatsApp. `self_whatsapp` and `call_self`: the organiser does
 * (plan/03 8.1 row 2; the database stores them as `message` and `call`). On a self route nothing is ever sent.
 */
export type BookingRoute = 'agent' | 'self_whatsapp' | 'call_self';
export type SelfRoute = Exclude<BookingRoute, 'agent'>;

/**
 * A hold (plan/12 2.3). `confirmBy` is K7, shown on the hold sheet and told to the venue. The two standing
 * approvals were made by the hold tap (plan/12 2.4); the confirm and the release go out under their IDs.
 */
export interface HoldFacts {
  confirmBy: string;
  confirmApprovalId: string | null;
  releaseApprovalId: string | null;
  /** The confirm message, once sent: the booking is `confirmed` when it is delivered. */
  confirmKey: string | null;
  /** A confirm was tried and did not reach the venue: K7 must not release; the desk decides. */
  confirmFailed: boolean;
  /** The one push "Confirm the table at <venue>?" was sent (a guard of plan/12 2.3 failed). */
  confirmAsked: boolean;
  /** Confirmed with no fresh tap (the guards passed, or K7 with a deposit paid). Only then may K14 release it. */
  autoConfirmed: boolean;
}

/**
 * The one message after confirmation that waits for the venue's answer (8.6). The venue's next reply answers it,
 * or it closes unanswered after `LIMITS.askWindowMin`. `prevSize` and `prevTapped` are the sizes before it, put back
 * when the venue says no or the message fails for good.
 */
export interface OpenAsk {
  kind: 'change' | 'size_note' | 'running_late';
  key: string;
  slot: string;
  partySize: number;
  prevSize: number;
  prevTapped: number;
}

export interface Booking {
  id: string;
  planId: string;
  organiserId: string;
  /** Attempt number for the Plan, 1 to 3 (4 is the desk). */
  attempt: number;
  utcOffsetMinutes: number;
  details: RequestDetails;
  state: BookingState;
  version: number;
  /** The tap that allowed the request. Follow-ups, clarifications, answers and closing notes go out under it. */
  approvalId: string | null;
  approvedAt: string | null;
  /** New outbound messages so far (retries of the same key do not count). Max 6. */
  messagesSent: number;
  requestKey: string | null;
  sendRetries: number;
  firstSentAt: string | null;
  delivered: boolean;
  venueAnswered: boolean;
  lastVenueReplyAt: string | null;
  /** We closed the request with the venue: later replies are noted only. Whether the venue was told is `venueTold`. */
  closedToVenue: boolean;
  /** The note of that close, or of a cancel. Null: none was due. Missing on rows written before it existed. */
  closingNote?: ClosingNote | null;
  /** The venue said STOP, here or in another group's request (the caller tells). Nothing more is sent to it, whatever the state. */
  venueOptedOut: boolean;
  followUpSent: boolean;
  unclearCount: number;
  infoRounds: number;
  keptWaiting: boolean;
  /** The venue's latest offer. `expiresAt` is the end of its hold. */
  counter: { slot: string; partySize: number; holdMinutes: number; expiresAt: string; acceptKey: string | null } | null;
  /** The venue's latest deposit ask. `amountMinor` is null when the reader found no amount. */
  deposit: { amountMinor: number | null; currency: string; paidByUser: boolean } | null;
  /** The open change, size note or running-late note after confirmation (8.6). */
  openAsk: OpenAsk | null;
  confirmed: { slot: string; partySize: number; by: ConfirmedBy; at: string } | null;
  timers: TimerRow[];
  /** Inbound WhatsApp message IDs already handled (8.4 de-duplication). */
  seenInbound: string[];
  /** Organiser-facing notice: the clarify window ended outside desk hours. */
  clarifyTimedOut: boolean;
  timerSeq: number;
  /** The party size the organiser last tapped (the request, a change, a counter acceptance). Size changes are measured from it. */
  tappedPartySize: number;
  /** Messages (not the request) handed over and not yet delivered: retried on a temporary failure (8.4). */
  pendingSends: PendingSend[];
  /** Messages that never reached the venue, so no screen says they did. Missing on rows written before it existed. */
  undelivered?: SendStep[];
  /** A cancel or release is due but the venue has not been told (not sent, or not delivered). */
  venueNotTold: boolean;
  /** A request or a hold (GD-5; `bookings.intent`). */
  intent: 'request' | 'hold';
  /** Null for a request. */
  hold: HoldFacts | null;
  route: BookingRoute;
  /** K12 checks already pushed on a self route (at most 2). */
  selfChecks: number;
}

export function createBooking(input: {
  id: string;
  planId: string;
  organiserId: string;
  attempt: number;
  details: RequestDetails;
  utcOffsetMinutes?: number;
  /** A hold: the confirm-by time (K7) from the hold sheet, ISO. Left out, the attempt is a request. */
  hold?: { confirmBy: string };
}): Booking {
  if (input.hold && !Number.isFinite(new Date(input.hold.confirmBy).getTime())) throw new Error('invariant: a hold needs its confirm-by time (K7)');
  return {
    id: input.id,
    planId: input.planId,
    organiserId: input.organiserId,
    attempt: input.attempt,
    utcOffsetMinutes: input.utcOffsetMinutes ?? 180,
    details: { ...input.details },
    state: 'draft',
    version: 0,
    approvalId: null,
    approvedAt: null,
    messagesSent: 0,
    requestKey: null,
    sendRetries: 0,
    firstSentAt: null,
    delivered: false,
    venueAnswered: false,
    lastVenueReplyAt: null,
    closedToVenue: false,
    closingNote: null,
    venueOptedOut: false,
    followUpSent: false,
    unclearCount: 0,
    infoRounds: 0,
    keptWaiting: false,
    counter: null,
    deposit: null,
    openAsk: null,
    confirmed: null,
    timers: [],
    seenInbound: [],
    clarifyTimedOut: false,
    timerSeq: 0,
    tappedPartySize: input.details.partySize,
    pendingSends: [],
    venueNotTold: false,
    intent: input.hold ? 'hold' : 'request',
    hold: input.hold ? { confirmBy: new Date(input.hold.confirmBy).toISOString(), confirmApprovalId: null, releaseApprovalId: null, confirmKey: null, confirmFailed: false, confirmAsked: false, autoConfirmed: false } : null,
    route: 'agent',
    selfChecks: 0,
  };
}

/** What the organiser saw on the hold sheet: the request details and the confirm-by time (8.1 row 1). */
export function holdApprovalDetails(b: Booking): ApprovalDetails {
  return { ...requestApprovalDetails(b), confirmBy: b.hold?.confirmBy ?? null };
}

/** The answers to "Did they say yes?" on a self route (plan/12 section 3). */
export const SELF_ANSWERS = ['yes', 'no', 'another_time', 'still_waiting', 'wrong_number'] as const;
export type SelfAnswer = (typeof SELF_ANSWERS)[number];

// ---------- events ----------

/** The seven answers of 8.5, plus Unclear. */
export const VENUE_ANSWERS = ['YES', 'YES_UNSURE', 'NO', 'OTHER_TIME', 'NEEDS_INFO', 'DEPOSIT', 'STOP', 'UNCLEAR'] as const;
export type VenueAnswer = (typeof VENUE_ANSWERS)[number];

/** Details the agent may answer alone (8.5 NEEDS_INFO): name, size, time, occasion, diet needs as counts. */
export const ANSWERABLE_FIELDS = ['name', 'party_size', 'time', 'date', 'occasion', 'diet_counts'] as const;
export type InfoField = (typeof ANSWERABLE_FIELDS)[number] | 'other';

/**
 * A venue's reply, already read (buttons, rules, then tier L). Its words are never here: they stay in
 * `booking_messages.body` and are shown to the organiser as a quote by message ID (plan/03 section 4, layer 4).
 */
export interface VenueReply {
  type: 'venue_reply';
  messageId: string;
  answer: VenueAnswer;
  confidence: number;
  /** A button tap (Yes / No / Another time): no model needed. */
  button?: boolean;
  /** The reply changes the time, date or size. */
  changesDetails?: boolean;
  /** A bare emoji or "ok". */
  bareAck?: boolean;
  offer?: { slot: string; partySize?: number; holdMinutes?: number };
  asks?: InfoField[];
  deposit?: { amountMinor: number; currency: string };
}

export type BookingEvent =
  | {
      type: 'approve';
      approval: ApprovalRecord | null;
      ctx: SendContext;
      /** A hold only: the two standing approvals the hold tap made (plan/12 2.4). */
      standing?: { confirm: ApprovalRecord | null; release: ApprovalRecord | null };
    }
  | { type: 'send_started'; key: string }
  | { type: 'send_accepted'; key: string }
  | { type: 'send_failed_temp'; key: string }
  | { type: 'send_failed_perm'; key: string; reason: string }
  | { type: 'message_status'; key: string; status: 'delivered' | 'read' | 'failed' }
  | VenueReply
  /**
   * Hard stop only. `keptYes`: the venue said yes and the yes was kept, not acted on. It may hold a table, so it is told.
   * `tellVenue`: true tells any venue that has the request, also one that answered; false tells none (the organiser has
   * their own table there that night). Left out: only a venue that never answered, as plan/03 8.3 says.
   * On the timer of a waiting note, false drops the note: the plan has a table there again.
   */
  | { type: 'timer_fired'; timerId: string; ctx?: SendContext; keptYes?: boolean; tellVenue?: boolean }
  | { type: 'accept_counter'; approval: ApprovalRecord | null }
  | { type: 'decline_counter' }
  | { type: 'organiser_answer'; approval: ApprovalRecord | null; text: string }
  | { type: 'deposit_paid' }
  | { type: 'keep_waiting' }
  /** `tellVenue: false`: no closing note, because the organiser booked their own table there that night. */
  | { type: 'withdraw'; reason: 'plan_moved_on' | 'organiser'; tellVenue?: false }
  /** The organiser booked another table while this venue had not answered: it is told now, and the state stays. */
  | { type: 'own_table_booked' }
  | { type: 'user_reported_confirmed' }
  | { type: 'desk_confirm' }
  | { type: 'desk_decline' }
  | { type: 'desk_resume' }
  | { type: 'cancel'; approval: ApprovalRecord | null }
  | { type: 'change'; approval: ApprovalRecord | null; slot?: string; partySize?: number }
  | { type: 'party_size_changed'; partySize: number }
  | { type: 'running_late'; approval: ApprovalRecord | null; minutes: number }
  | { type: 'venue_cancelled' }
  | { type: 'venue_reports_no_show' }
  | { type: 'organiser_told_venue' }
  /** The organiser tapped "Message the venue" or "Call the venue" (plan/12 section 3). `others`: the Plan's other attempts. */
  | { type: 'self_route_tapped'; route: SelfRoute; others: PlanAttempt[] }
  /** The organiser's answer to "Did they say yes?". `slot` is the time they typed for `another_time`. */
  | { type: 'self_answer'; answer: SelfAnswer; slot?: string }
  /**
   * The Plan locked on the held place (plan/12 2.3). `approval` is the standing `hold_confirm` record. `slot` and
   * `partySize` are the Plan's now. `organiserActive`: the organiser or co-organiser tapped the lock, or opened the
   * plan in the last 3 hours. `tapped`: they answered the push "Confirm the table at <venue>?", a fresh tap.
   */
  | { type: 'hold_confirm'; approval: ApprovalRecord | null; slot: string; partySize: number; peopleIn: number; organiserActive: boolean; tapped?: boolean }
  /** Any reachable person tapped "Still on" (K14), or the organiser confirmed by their own tap. */
  | { type: 'still_on' }
  /** K14 passed with no "Still on" tap. `peopleIn`: how many are in now. */
  | { type: 'still_on_lapsed'; peopleIn: number }
  /** The Plan expired (plan/12 T17) with a self-route attempt still unanswered. */
  | { type: 'plan_expired' };

export type EventType = BookingEvent['type'];

export const EVENT_TYPES: readonly EventType[] = [
  'approve',
  'send_started',
  'send_accepted',
  'send_failed_temp',
  'send_failed_perm',
  'message_status',
  'venue_reply',
  'timer_fired',
  'accept_counter',
  'decline_counter',
  'organiser_answer',
  'deposit_paid',
  'keep_waiting',
  'withdraw',
  'own_table_booked',
  'user_reported_confirmed',
  'desk_confirm',
  'desk_decline',
  'desk_resume',
  'cancel',
  'change',
  'party_size_changed',
  'running_late',
  'venue_cancelled',
  'venue_reports_no_show',
  'organiser_told_venue',
  'self_route_tapped',
  'self_answer',
  'hold_confirm',
  'still_on',
  'still_on_lapsed',
  'plan_expired',
];

// ---------- actions ----------

export type SendStep =
  | 'request'
  | 'followup'
  | 'clarify'
  | 'answer'
  | 'organiser_answer'
  | 'counter_accept'
  | 'counter_decline'
  | 'counter_release'
  | 'closing'
  | 'size_change_small'
  | 'change'
  | 'cancel'
  | 'running_late'
  | 'hold_confirm'
  | 'hold_release';

export type Notice =
  | 'queued_until'
  | 'sent'
  | 'may_be_offline'
  | 'followed_up'
  | 'confirmed'
  | 'declined'
  | 'counter_offer'
  | 'counter_reminder'
  | 'counter_released'
  | 'venue_question'
  | 'deposit_asked'
  | 'checking'
  | 'clarify_unanswered'
  | 'no_reply'
  | 'expired'
  | 'send_failed'
  | 'venue_opted_out'
  | 'venue_cancelled'
  | 'change_needs_tap'
  | 'change_answered'
  | 'reply_after_close'
  | 'reply_noted'
  | 'venue_not_told'
  | 'change_unanswered'
  | 'size_note_refused'
  | 'late_refused'
  | 'late_unanswered'
  | 'ask_open'
  | 'deposit_paid_directly'
  | 'self_check'
  | 'tell_venue_yourself'
  | 'held'
  | 'hold_confirm_needs_tap'
  | 'hold_confirm_sent'
  | 'hold_confirm_not_sent'
  | 'hold_released'
  | 'table_lost'
  | 'still_on_unanswered'
  | 'tell_venue_yourself_outside_hours';

export type Option = 'call_yourself' | 'message_yourself' | 'replan' | 'keep_waiting' | 'walk_in' | 'accept' | 'try_elsewhere' | 'i_have_paid' | 'reply';

export type Action =
  | {
      type: 'send';
      step: SendStep;
      /** booking:step:sequence (8.4). The gateway refuses a repeat. */
      key: string;
      /** 1..6 within the booking's message budget. */
      sequence: number;
      approvalId: string;
      /** The approval action that covers this message: a new tap, or the request's own tap. */
      coveredBy: ApprovalAction;
      mode: 'template' | 'freeform';
      template?: 'venue_booking_request' | 'venue_hold_request' | 'venue_booking_followup' | 'venue_booking_closed';
      retry?: boolean;
    }
  | { type: 'schedule_timer'; timer: TimerRow }
  | { type: 'cancel_timer'; timerId: string; kind: TimerKind }
  | { type: 'hand_to_desk'; reason: string }
  | { type: 'replan'; reason: string }
  | { type: 'notify_organiser'; notice: Notice; options: Option[]; quoteMessageId?: string; at?: string }
  | { type: 'offer_self_route'; routes: Fallback[]; reason: string }
  | { type: 'record_opt_out'; messageId?: string }
  | { type: 'flag_venue_ops'; reason: string }
  | { type: 'log_refusal'; reason: string; approvalId: string | null };

export type Outcome = 'moved' | 'stayed' | 'ignored' | 'refused';

export interface StepResult {
  outcome: Outcome;
  booking: Booking;
  actions: Action[];
  reason?: string;
}

// ---------- the transition table (plan/03 8.2 to 8.6) ----------

export interface Transition {
  id: string;
  from: readonly BookingState[];
  on: EventType;
  /** The new state, or `same` for an allowed stay (the state does not change). */
  to: BookingState | 'same';
  /** The condition, in words. */
  when: string;
  /** The plan/03 line this comes from. */
  plan: string;
}

const NON_TERMINAL = BOOKING_STATES.filter((s) => !TERMINAL_STATES.includes(s));

/**
 * Every allowed (state, event) pair and where it can lead. `next` refuses any pair not listed and
 * throws if a handler ever produces a target not listed (a bug, caught by the tests).
 * Rows whose `to` equals a `from` are allowed stays.
 */
export const TRANSITIONS: readonly Transition[] = [
  // 8.1 and 8.2: the tap and the send
  { id: 'T01', from: ['draft'], on: 'approve', to: 'approved', when: 'approval matches and every 8.1 check passes (send now, or queued for 09:00)', plan: '8.2 approved: "The tap is recorded."' },
  { id: 'T02', from: ['approved'], on: 'send_started', to: 'sending', when: 'the request is handed to the gateway', plan: '8.2 sending: "Handed to the gateway."' },
  { id: 'T03', from: ['approved'], on: 'timer_fired', to: 'approved', when: 'queued send at 09:00 and the 8.1 checks still pass: the request goes out', plan: '8.1 row 4: "We\'ll send at 9:00am", and queue it' },
  { id: 'T04', from: ['approved'], on: 'timer_fired', to: 'send_failed', when: 'queued send at 09:00 but an 8.1 check now fails (paused, opted out, too close)', plan: '8.1 "If it fails": do-it-yourself options' },
  { id: 'T05', from: ['sending'], on: 'send_accepted', to: 'sent', when: 'the gateway accepted the request', plan: '8.2 sent: WhatsApp status webhooks' },
  { id: 'T06', from: ['sending'], on: 'send_failed_temp', to: 'sending', when: 'temporary failure with retries left (10 s, 60 s, 5 min)', plan: '8.4 "Retry up to 3 times"' },
  { id: 'T07', from: ['sending'], on: 'send_failed_temp', to: 'send_failed', when: 'temporary failure after the third retry', plan: '8.4 "Then send_failed."' },
  { id: 'T08', from: ['sending'], on: 'send_failed_perm', to: 'send_failed', when: 'permanent failure: no retry, venue flagged for ops', plan: '8.4 permanent failure: "No retry. send_failed. Flag the venue for ops."' },
  { id: 'T09', from: ['sending'], on: 'timer_fired', to: 'sending', when: 'retry timer: resend under the same key', plan: '8.4 temporary failure' },
  // 8.2 status webhooks
  { id: 'T10', from: ['sent'], on: 'message_status', to: 'delivered', when: 'delivered status for the request', plan: '8.2 sent / delivered / read' },
  { id: 'T11', from: ['sent', 'delivered'], on: 'message_status', to: 'read', when: 'read status for the request', plan: '8.2 read: "Seen"' },
  { id: 'T12', from: ['sent', 'followed_up'], on: 'message_status', to: 'send_failed', when: 'failed status for the request before delivery (also when it arrives after the follow-up)', plan: '8.2 send_failed: "Could not send."' },
  { id: 'T13', from: ['counter_offered'], on: 'message_status', to: 'confirmed', when: 'delivered status for the counter-offer acceptance', plan: '8.5 OTHER_TIME: "On accept: send the acceptance; confirmed when it is delivered."' },
  // 8.3 timers on the open request
  { id: 'T14', from: ['sent', 'delivered', 'read'], on: 'timer_fired', to: 'followed_up', when: 'T1 reply window ends with no reply: one follow-up template', plan: '8.3 T1: "Send one follow-up template. State followed_up."' },
  { id: 'T15', from: AWAITING_VENUE, on: 'timer_fired', to: 'no_reply', when: 'T2 (45 min from the first send) or the one keep-waiting extension ends', plan: '8.3 T2: "State no_reply."' },
  { id: 'T16', from: ['sent'], on: 'timer_fired', to: 'sent', when: 'not delivered 5 min after sent: tell the organiser, timers keep running', plan: '8.3 not delivered' },
  { id: 'T17', from: HARD_STOP_STATES, on: 'timer_fired', to: 'expired', when: 'hard stop, 2 hours before the requested time', plan: '8.3 hard stop: "Any waiting state becomes expired."' },
  { id: 'T18', from: HARD_STOP_STATES, on: 'timer_fired', to: 'human_review', when: 'hard stop with "I\'ve paid" tapped (deposit_info, or a counter-offer after it): the desk takes it, nothing is released or closed', plan: 'plan/12 2.3 and 2.5: deposit marked paid, no automatic release' },
  { id: 'T19', from: ['counter_offered'], on: 'timer_fired', to: 'counter_offered', when: 'counter reminder at 10 minutes', plan: '8.3 counter-offer hold: "One reminder at 10 minutes."' },
  { id: 'T20', from: ['counter_offered'], on: 'timer_fired', to: 'no_reply', when: 'counter hold expires: the venue is asked to release it', plan: '8.3 counter-offer hold: "state no_reply, with the same options"' },
  { id: 'T82', from: ['counter_offered'], on: 'timer_fired', to: 'human_review', when: 'counter hold expires with a deposit marked paid: nothing is released, the desk calls the venue', plan: 'plan/12 2.5 and section 4 row 41: deposit marked paid, no automatic release' },
  { id: 'T21', from: ['clarifying'], on: 'timer_fired', to: 'human_review', when: 'clarify window ends inside desk hours', plan: '8.3 clarify: "human_review in desk hours"' },
  { id: 'T22', from: ['clarifying'], on: 'timer_fired', to: 'clarifying', when: 'clarify window ends outside desk hours: the organiser sees the venue\'s words', plan: '8.3 clarify: "otherwise show the organiser the venue\'s words"' },
  { id: 'T23', from: ['confirmed'], on: 'timer_fired', to: 'completed', when: '3 hours after the booked time', plan: '8.6: "3 hours after the booked time: completed"' },
  // 8.5 venue replies
  { id: 'T24', from: [...ANSWERABLE, 'deposit_info'], on: 'venue_reply', to: 'confirmed', when: 'a request: YES with confidence 0.90 or more and nothing changes the time, date or size', plan: '8.5 YES: "confirmed"' },
  { id: 'T25', from: [...AWAITING_VENUE, 'needs_info', 'no_reply'], on: 'venue_reply', to: 'clarifying', when: 'YES under 0.90, a bare "ok" to a follow-up, or Unclear: the first time', plan: '8.5 YES, unsure / Unclear: "clarifying"' },
  { id: 'T26', from: ANSWERABLE, on: 'venue_reply', to: 'human_review', when: 'a second unclear reply', plan: '8.5: "A second unclear reply goes to human_review."' },
  { id: 'T27', from: [...ANSWERABLE, 'deposit_info', 'counter_offered', 'held'], on: 'venue_reply', to: 'declined', when: 'NO: a clear refusal or fully booked with no offer; on a held table only by button or at confidence 0.90 or more (a less sure no goes to the desk)', plan: '8.5 NO: "declined, then re-plan"' },
  { id: 'T28', from: [...ANSWERABLE, 'deposit_info', 'counter_offered'], on: 'venue_reply', to: 'counter_offered', when: 'OTHER_TIME, or a yes that changes time, date or size; in counter_offered the latest offer replaces the open one (and an acceptance already sent for the old one counts for nothing)', plan: '8.5 OTHER_TIME: "counter_offered. Always the organiser\'s tap."' },
  { id: 'T29', from: ANSWERABLE.filter((x) => x !== 'needs_info'), on: 'venue_reply', to: 'waiting', when: 'NEEDS_INFO answerable from the approved details, rounds 1 and 2', plan: '8.5 NEEDS_INFO: "Answer alone only from the approved details … At most 2 rounds."' },
  { id: 'T30', from: ANSWERABLE, on: 'venue_reply', to: 'needs_info', when: 'NEEDS_INFO we cannot answer, or after 2 rounds: to the organiser', plan: '8.5 NEEDS_INFO: "Anything else goes to the organiser."' },
  { id: 'T31', from: ANSWERABLE, on: 'venue_reply', to: 'deposit_info', when: 'DEPOSIT: the venue asks for money', plan: '8.5 DEPOSIT: "deposit_info"' },
  { id: 'T32', from: NON_TERMINAL.filter((s) => s !== 'draft' && s !== 'handed_off' && s !== 'confirmed'), on: 'venue_reply', to: 'venue_opted_out', when: 'STOP, in English or Swahili', plan: '8.5 STOP: "venue_opted_out at once. Opt-out recorded. No further messages. Ops told."' },
  { id: 'T33', from: ['approved', 'sending', 'send_failed', 'confirmed', 'counter_offered', 'deposit_info', 'human_review', 'no_reply', ...TERMINAL_STATES], on: 'venue_reply', to: 'same', when: 'a reply that does not move the state: noted and shown (by message ID) to the organiser or the desk; a STOP after the end is still recorded', plan: '8.5 and 8.7; plan/03 section 4 layer 4: "Its words are shown to the organiser as a quote"' },
  { id: 'T35', from: ['confirmed'], on: 'venue_reply', to: 'cancelled_by_venue', when: 'NO after confirmation with no change, size note or running-late note open, by button or at confidence 0.90 or more: the venue cancels. A no to an open ask answers that ask; a less sure no is noted and goes to the desk', plan: '8.6: "The venue cancels: cancelled_by_venue. Re-plan starts at once; the organiser is told first."' },
  // organiser and desk
  { id: 'T36', from: ['counter_offered'], on: 'accept_counter', to: 'counter_offered', when: 'organiser\'s tap matches the offered time: the acceptance is sent', plan: '8.5 OTHER_TIME: "Always the organiser\'s tap. On accept: send the acceptance"' },
  { id: 'T37', from: ['counter_offered'], on: 'decline_counter', to: 'declined', when: 'organiser says no to the other time', plan: '8.2 declined: "Re-plan"' },
  { id: 'T38', from: ['needs_info'], on: 'organiser_answer', to: 'waiting', when: 'the organiser\'s answer, on a tap, is sent', plan: '8.5 NEEDS_INFO: "Anything else goes to the organiser."' },
  { id: 'T39', from: ['deposit_info'], on: 'deposit_paid', to: 'deposit_info', when: 'the organiser paid the venue directly and tapped "I\'ve paid"', plan: '8.5 DEPOSIT: "the organiser pays the venue directly and taps I\'ve paid"' },
  { id: 'T40', from: ['no_reply'], on: 'keep_waiting', to: 'waiting', when: 'once, and only if 30 more minutes still end 3 hours before the booking', plan: '8.3 T2: "keep waiting once more for 30 minutes"' },
  { id: 'T41', from: WITHDRAWABLE, on: 'withdraw', to: 'withdrawn', when: 'the user or the Plan moved on before an answer (GD-5: released automatically)', plan: '8.2 withdrawn: "The user moved on before an answer."' },
  { id: 'T83', from: ['no_reply'], on: 'own_table_booked', to: 'no_reply', when: 'the organiser booked another table: the venue gets the closing note now, once; nothing when a deposit is marked paid', plan: '8.3 hard stop: "Send the venue one no longer needed, thank you message"' },
  { id: 'T84', from: ['no_reply', 'declined', 'withdrawn', 'expired', 'cancelled_by_user', 'released'], on: 'timer_fired', to: 'same', when: 'the note to the venue was stopped by a pause or failed for a moment: it goes again under the same key, once, if it still matters', plan: '8.3 hard stop: "Send the venue one no longer needed, thank you message"; plan/03 G9' },
  { id: 'T42', from: [...AWAITING_VENUE, 'clarifying', 'needs_info', 'deposit_info', 'human_review', 'no_reply'], on: 'user_reported_confirmed', to: 'confirmed', when: 'the organiser says the venue said yes: confirmed_by user_reported', plan: '8.5: "stored as confirmed_by: user_reported"' },
  { id: 'T43', from: ['human_review'], on: 'desk_confirm', to: 'confirmed', when: 'a person on the desk confirms', plan: '8.5: "confirmed only by a venue\'s clear yes or a person on the desk"' },
  { id: 'T44', from: ['human_review'], on: 'desk_decline', to: 'declined', when: 'the desk reads it as a no', plan: '8.2 declined' },
  { id: 'T45', from: ['human_review'], on: 'desk_resume', to: 'waiting', when: 'the desk hands it back to wait for the venue', plan: '8.2 human_review: "The desk is reading an unclear reply."' },
  // 8.6 after confirmation
  { id: 'T46', from: ['confirmed'], on: 'cancel', to: 'cancelled_by_user', when: 'organiser\'s cancel tap matches: inside K6 the cancel message is sent; outside K6 the organiser gets the text and a Call button and the venue is marked not told', plan: '8.6: "A tap, then a cancel message. cancelled_by_user."; plan/12 2.5 last row' },
  { id: 'T47', from: ['confirmed'], on: 'venue_cancelled', to: 'cancelled_by_venue', when: 'the venue cancels (by call, noted by the desk)', plan: '8.6: "The venue cancels"' },
  { id: 'T48', from: ['confirmed'], on: 'venue_reports_no_show', to: 'no_show', when: 'after the booked time, the venue reports a no-show', plan: '8.6: "unless the venue reported a no-show"' },
  { id: 'T49', from: ['confirmed'], on: 'party_size_changed', to: 'confirmed', when: 'a change of 1 from the last tapped size is never sent (told on arrival); 2 or more: a draft for one tap, sent as a change; size outside 1 to 40 refused', plan: 'plan/12 1.4: "a change of 1 is never sent … A change of 2 or more goes to the venue after one tap"' },
  { id: 'T50', from: ['confirmed'], on: 'change', to: 'confirmed', when: 'organiser\'s change tap matches and no other ask is open: inside K6 the change request is sent and opened as an ask, applied only on the venue\'s yes; outside K6 the organiser gets the text and a Call button, the venue is not told', plan: 'plan/12 1.4 and 2.5: "A change of 2 or more goes to the venue after one tap"; outside K6 "the organiser gets the text and a Call button"' },
  { id: 'T51', from: ['confirmed'], on: 'running_late', to: 'confirmed', when: 'organiser\'s running-late tap matches and no other ask is open: inside K6 the venue is told (a no goes to the organiser and the desk, the table stands); outside K6 the organiser gets the text and a Call button', plan: '8.6 running late, a draft for the organiser\'s tap; plan/12 2.5 last row' },
  { id: 'T58', from: ['confirmed'], on: 'timer_fired', to: 'confirmed', when: 'the ask window (45 minutes) ends with no answer: an unanswered change is not applied and the tapped size goes back', plan: '8.6 change: a draft for the organiser\'s tap; applied only on the venue\'s yes' },
  { id: 'T59', from: ['counter_offered'], on: 'venue_reply', to: 'confirmed', when: 'a clear YES (0.90 or more) after the acceptance was sent: the reply proves delivery', plan: '8.5 OTHER_TIME: "On accept: send the acceptance; confirmed when it is delivered."' },
  { id: 'T60', from: ['cancelled_by_user'], on: 'organiser_told_venue', to: 'cancelled_by_user', when: 'the organiser says they told the venue themselves: clears "venue not told"', plan: '8.6: "A tap, then a cancel message. cancelled_by_user."' },
  // 8.1 row 2, 8.3 K12 and plan/12 section 3: the self routes
  { id: 'T61', from: ['draft'], on: 'self_route_tapped', to: 'handed_off', when: 'the organiser tapped "Message the venue" or "Call the venue" and no other attempt of the Plan is open: nothing is sent by Plansy; K12 starts', plan: '8.2 handed_off: "A self route: the organiser tapped Message the venue or Call the venue. K12 runs."' },
  { id: 'T62', from: ['handed_off'], on: 'self_answer', to: 'confirmed', when: 'the organiser answers Yes, or Another time with the time they agreed: confirmed_by user_reported', plan: '8.2 confirmed: "They said yes on a self route (confirmed_by: user_reported)"; plan/12 3: "Another time: the organiser types it; accepting confirms."' },
  { id: 'T63', from: ['handed_off'], on: 'self_answer', to: 'declined', when: 'the organiser answers No or Wrong number (the place is flagged for ops): re-plan', plan: '8.2 handed_off: "Left by Did they say yes? answers."; plan/12 3: No and Wrong number, T9b' },
  { id: 'T64', from: ['handed_off'], on: 'self_answer', to: 'handed_off', when: 'the organiser answers Still waiting: K12 continues', plan: 'plan/12 3: "Still waiting: K12 continues."' },
  { id: 'T65', from: ['handed_off'], on: 'timer_fired', to: 'handed_off', when: 'K12: push "Did they say yes?"; the first check schedules the second and last', plan: '8.3 self-route check (K12): "No timer moves a handed_off booking back."' },
  // 8.2 held and released, 8.3 K7 and K14; plan/12 2.3: the hold
  { id: 'T66', from: [...ANSWERABLE, 'deposit_info'], on: 'venue_reply', to: 'held', when: 'a hold: YES with confidence 0.90 or more and nothing changes the time, date or size; the hard stop is cancelled and K7 is armed', plan: '8.2 held: "The venue said yes to a hold. Ended only by K7 (a confirm or a release), not by the hard stop."' },
  { id: 'T67', from: ['human_review'], on: 'desk_confirm', to: 'held', when: 'a hold: a person on the desk reads the venue\'s reply as a yes to the hold', plan: '8.2 held: "The venue said yes to a hold."' },
  { id: 'T68', from: ['held'], on: 'hold_confirm', to: 'held', when: 'the Plan locked on the held place before K7, at the sheet\'s time: with the guards passed, or on the organiser\'s tap, the confirm goes out under the standing approval at the sheet\'s count; with a guard failed, one push asks the organiser', plan: '8.3 K7: "Confirm (inside the standing approval and the guards)"; plan/12 2.3: "A guard fails: one push"' },
  { id: 'T69', from: ['held'], on: 'message_status', to: 'confirmed', when: 'delivered or read status for the hold confirm', plan: '8.2 confirmed: "a hold confirmed (inside the standing approval and the guards of plan/12 2.3)"' },
  { id: 'T70', from: ['held'], on: 'venue_reply', to: 'confirmed', when: 'a clear YES (0.90 or more) after the hold confirm was sent: the reply proves delivery', plan: '8.2 confirmed: "a hold confirmed"' },
  { id: 'T71', from: ['held'], on: 'timer_fired', to: 'released', when: 'K7 arrives with no confirm sent and no deposit marked paid: the release note goes out under the standing approval', plan: '8.2 released: "K7 passed with no confirm and no deposit paid. Terminal."' },
  { id: 'T72', from: ['held'], on: 'timer_fired', to: 'held', when: 'K7 with "Deposit paid" set: the confirm goes at the sheet\'s count, the organiser is pushed, the desk is alarmed; K7 with a confirm in flight or failed: the desk takes it, nothing is released', plan: '8.3 K7: "With Deposit paid set, never release: confirm at the sheet\'s count, push the organiser, alarm the desk."' },
  { id: 'T73', from: ['held'], on: 'withdraw', to: 'released', when: 'the Plan locked elsewhere, was cancelled or moved, or the organiser drops the hold: released at once (not when the Plan moved on with a deposit marked paid)', plan: '8.2 released: "the plan locked elsewhere, was cancelled or moved"' },
  { id: 'T74', from: ['held'], on: 'desk_confirm', to: 'confirmed', when: 'a person on the desk confirmed the held table with the venue', plan: '8.5: "confirmed only by a venue\'s clear yes or a person on the desk"' },
  { id: 'T75', from: ['held'], on: 'deposit_paid', to: 'held', when: 'the venue asked for a deposit on the held table and the organiser tapped "Deposit paid"', plan: '8.3 K7: "With Deposit paid set, never release"' },
  { id: 'T76', from: ['held'], on: 'venue_reply', to: 'held', when: 'any other reply on a held table: a deposit ask is stored and shown; the rest is noted (by message ID) and, when it is not a plain yes, goes to the desk', plan: '8.5 DEPOSIT and 8.7; plan/03 section 4 layer 4' },
  { id: 'T77', from: ['confirmed'], on: 'still_on', to: 'confirmed', when: 'any reachable person tapped "Still on": a fresh tap, so K14 no longer releases this table', plan: '8.3 still on (K14): "Any one Still on keeps it."' },
  { id: 'T78', from: ['confirmed'], on: 'still_on_lapsed', to: 'released', when: 'K14: a table confirmed from a hold with no fresh tap, fewer than 2 people in, inside 2 hours of the table, no deposit marked paid: the cancel wording goes out under the standing release approval', plan: '8.2 released: "Also a confirmed table released under K14."' },
  { id: 'T79', from: ['confirmed'], on: 'still_on_lapsed', to: 'confirmed', when: 'K14 with no answer in every other case: the table is kept and the desk is alarmed', plan: '8.3 still on (K14): "Released by timer only when confirmed with no fresh tap and fewer than 2 people are in at 2 hours before"' },
  { id: 'T81', from: ['handed_off'], on: 'plan_expired', to: 'expired', when: 'the Plan expired with the self-route attempt unanswered: K12 stops, nothing is sent, no notice', plan: 'plan/12 T17 and section 4 rows 38 and 40' },
  { id: 'T80', from: ['released'], on: 'organiser_told_venue', to: 'same', when: 'the release note could not go: the organiser says they told the venue themselves', plan: 'plan/12 2.5: "Tell them you no longer need it"' },
  // late gateway acceptance after the booking ended
  { id: 'T52', from: ['withdrawn', 'expired'], on: 'send_accepted', to: 'same', when: 'a request in flight went out after the booking ended: send the closing note', plan: '8.3 hard stop: "Send the venue one no longer needed, thank you message"' },
  // stale or repeated input: allowed, and ignored
  { id: 'T53', from: BOOKING_STATES, on: 'timer_fired', to: 'same', when: 'a timer the state moved past, or one not due: ignored', plan: '8.3: "If the state moved on, the timer does nothing."' },
  { id: 'T54', from: BOOKING_STATES.filter((s) => s !== 'draft'), on: 'message_status', to: 'same', when: 'a status that does not move this state (late, repeated, another message): ignored', plan: '8.4 duplicates' },
  { id: 'T56', from: BOOKING_STATES.filter((s) => s !== 'draft'), on: 'send_failed_temp', to: 'same', when: 'a temporary failure of a message after the request (cancel, change, acceptance, follow-up, closing note): retried like the request; after the third retry the organiser is told', plan: '8.4 "Retry up to 3 times"; the organiser must not be told it is done when the venue was not' },
  { id: 'T57', from: BOOKING_STATES.filter((s) => s !== 'draft'), on: 'send_failed_perm', to: 'same', when: 'a permanent failure of a message after the request: no retry, the organiser is told, the venue is flagged for ops', plan: '8.4 permanent failure: "No retry. … Flag the venue for ops."' },
  { id: 'T55', from: BOOKING_STATES.filter((s) => !['draft', 'approved', 'sending'].includes(s)), on: 'send_accepted', to: 'same', when: 'a repeated acceptance (a retried unit of work): ignored', plan: '8.4: "The gateway refuses a repeat."' },
];

function allowedTargets(state: BookingState, on: EventType): BookingState[] | null {
  const rows = TRANSITIONS.filter((t) => t.on === on && t.from.includes(state));
  if (!rows.length) return null;
  return rows.map((r) => (r.to === 'same' ? state : r.to));
}

/** True when the event type is allowed in the state at all. */
export function isAllowed(state: BookingState, on: EventType): boolean {
  return allowedTargets(state, on) !== null;
}

// ---------- helpers ----------

export function requestApprovalDetails(b: Booking): ApprovalDetails {
  const d = b.details;
  return { placeId: d.placeId, slot: d.slot, windowFrom: d.windowFrom, windowTo: d.windowTo, partySize: d.partySize, tableName: d.tableName, notes: d.notes };
}

/** We wrote to the venue that the table is not needed, and the note did not come back. It may not have arrived yet. */
export function venueWritten(b: Booking): boolean {
  return b.closedToVenue && (!b.closingNote || b.closingNote.state === 'sent');
}

/** The venue was told the table is not needed: only when the host said that the note was delivered or read. */
export function venueTold(b: Booking): boolean {
  return venueWritten(b) && b.closingNote?.arrived === true;
}

/** Whether this timer sends the note to the venue that is still to go. */
export function isNoteTimer(b: Booking, t: Pick<TimerRow, 'kind' | 'key'> | undefined): boolean {
  if (!t) return false;
  return t.kind === 'closing_note' || (t.kind === 'send_retry' && !!t.key && t.key === b.closingNote?.action?.key);
}

/** The venue was not told yet, and a timer will still send the note. */
export function noteWaiting(b: Booking): boolean {
  return b.closingNote?.state === 'waiting' && b.timers.some((t) => isNoteTimer(b, t));
}

/** Why the send guard stops every message for now (`guardSend`): the note waits. Any other refusal is final. */
const PAUSE_REASONS: readonly string[] = ['agent_paused', 'venue_paused_by_ops', 'city_paused', 'venue_paused'] satisfies (PauseFailure | VenueFailure)[];

/** The approval action of the first message: a request's tap or a hold's. Later "covered" sends go out under it. */
export function requestCover(b: Booking): ApprovalAction {
  return b.intent === 'hold' ? 'hold_send' : 'booking_send';
}

function expectation(b: Booking, action: ApprovalAction, details: ApprovalDetails): ApprovalExpectation {
  return { userId: b.organiserId, action, targetTable: 'bookings', targetId: b.id, details };
}

/** Peak (8.3 T1): Thursday to Saturday 17:00 to 23:00, and any same-day request made after 16:00. */
export function isPeak(sentAt: Date, b: Booking): boolean {
  const p = localParts(sentAt, b.utcOffsetMinutes);
  if ([4, 5, 6].includes(p.weekday) && p.hour >= 17 && p.hour < 23) return true;
  if (!b.approvedAt) return false;
  const made = localParts(new Date(b.approvedAt), b.utcOffsetMinutes);
  const slot = localParts(new Date(b.details.slot), b.utcOffsetMinutes);
  const sameDay = made.year === slot.year && made.month === slot.month && made.day === slot.day;
  return sameDay && made.hour >= 16;
}

export function replyWindowMinutes(sentAt: Date, b: Booking): number {
  return isPeak(sentAt, b) ? LIMITS.replyWindowPeakMin : LIMITS.replyWindowOffPeakMin;
}

/** Counter hold (8.3): 15 minutes, or the venue's stated hold if longer, to a maximum of 60. */
export function counterHoldMinutes(stated?: number): number {
  if (!stated || !Number.isFinite(stated)) return LIMITS.counterHoldMin;
  return Math.min(LIMITS.counterHoldMaxMin, Math.max(LIMITS.counterHoldMin, Math.round(stated)));
}

/** 8.5: the effective answer after the confidence and detail rules. */
export function effectiveAnswer(r: VenueReply, state: BookingState): VenueAnswer {
  if (r.answer === 'YES') {
    if (r.changesDetails) return r.offer ? 'OTHER_TIME' : 'YES_UNSURE';
    if (r.button) return 'YES';
    if (r.bareAck && state === 'followed_up') return 'YES_UNSURE';
    if (r.confidence < LIMITS.confirmConfidence) return 'YES_UNSURE';
    return 'YES';
  }
  if (r.answer === 'OTHER_TIME' && !r.offer) return 'UNCLEAR';
  return r.answer;
}

class Step {
  readonly b: Booking;
  readonly actions: Action[] = [];
  /** What set this step off. A note to the venue keeps the quiet hours when it is late or sent again, unless a person taps now. */
  clock: 'tap' | 'timer' | 'late' = 'tap';
  constructor(
    src: Booking,
    readonly now: Date,
    readonly cfg: BookingRulesConfig,
  ) {
    this.b = structuredClone(src);
  }

  at(ms: number): string {
    return new Date(this.now.getTime() + ms).toISOString();
  }

  schedule(kind: TimerKind, dueAt: string, key?: string): void {
    this.b.timerSeq += 1;
    const t: TimerRow = { id: `${this.b.id}:${kind}:${this.b.timerSeq}`, kind, dueAt, expectedVersion: this.b.timerSeq, ...(key ? { key } : {}) };
    this.b.timers.push(t);
    this.actions.push({ type: 'schedule_timer', timer: t });
  }

  cancel(kinds: TimerKind[] | 'all'): void {
    const keep: TimerRow[] = [];
    for (const t of this.b.timers) {
      if (kinds === 'all' || kinds.includes(t.kind)) this.actions.push({ type: 'cancel_timer', timerId: t.id, kind: t.kind });
      else keep.push(t);
    }
    this.b.timers = keep;
  }

  notify(notice: Notice, options: Option[] = [], extra: { quoteMessageId?: string; at?: string } = {}): void {
    this.actions.push({ type: 'notify_organiser', notice, options, ...extra });
  }

  windowOpen(): boolean {
    return !!this.b.lastVenueReplyAt && this.now.getTime() - new Date(this.b.lastVenueReplyAt).getTime() < LIMITS.freeformWindowMs;
  }

  /**
   * Queue one new outbound message. Every send carries an approval: a new tap for request, accept,
   * change, cancel and running late; the request's own tap for the follow-up, clarifications, answers
   * and closing notes (8.5 and 8.6 "inside the approved booking"). Returns the key, or null when it was not sent:
   * the budget is spent (the desk takes it) or free-form is needed outside the 24-hour window.
   */
  send(step: SendStep, approvalId: string | null, coveredBy: ApprovalAction): string | null {
    if (!approvalId) throw new Error(`invariant: send ${step} without an approval`);
    if (this.b.route !== 'agent') {
      // A self route: the organiser talks to the venue. Plansy sends it nothing, whatever the state.
      this.actions.push({ type: 'offer_self_route', routes: [this.b.route], reason: `self route: ${step} is the organiser's to send` });
      this.actions.push({ type: 'log_refusal', reason: `self_route: ${step} not sent`, approvalId });
      return null;
    }
    if (this.b.venueOptedOut) {
      this.actions.push({ type: 'offer_self_route', routes: ['call_self'], reason: `venue said stop: ${step} not sent` });
      this.actions.push({ type: 'log_refusal', reason: `venue_opted_out: ${step} not sent`, approvalId });
      return null;
    }
    // Outside the 24-hour window a closing note or a cancel goes as the approved "no longer needs the table" template.
    const closes = step === 'closing' || step === 'cancel' || step === 'hold_release';
    const template = step === 'request' ? (this.b.intent === 'hold' ? 'venue_hold_request' : 'venue_booking_request') : step === 'followup' ? 'venue_booking_followup' : closes && !this.windowOpen() ? 'venue_booking_closed' : undefined;
    if (!template && !this.windowOpen()) {
      this.actions.push({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: `free-form ${step} outside the 24-hour window` });
      this.actions.push({ type: 'log_refusal', reason: `outside_24h_window: ${step} not sent`, approvalId });
      return null;
    }
    if (this.b.messagesSent >= LIMITS.messageBudget) {
      this.actions.push({ type: 'hand_to_desk', reason: `message budget: ${step} would be message ${this.b.messagesSent + 1}` });
      this.actions.push({ type: 'log_refusal', reason: `message_budget: ${step} not sent`, approvalId });
      return null;
    }
    this.b.messagesSent += 1;
    const key = `${this.b.id}:${step}:${this.b.messagesSent}`;
    const action: SendAction = { type: 'send', step, key, sequence: this.b.messagesSent, approvalId, coveredBy, mode: template ? 'template' : 'freeform', ...(template ? { template } : {}) };
    this.actions.push(action);
    if (step === 'request') this.b.requestKey = key;
    else this.b.pendingSends.push({ action, retries: 0 });
    return key;
  }

  /**
   * Entering `waiting` with no reply timer left (after a venue question was answered, the organiser's answer, or the
   * desk handing it back): start a fresh 45-minute window, capped by the hard stop, so silence ends in `no_reply`
   * with its options and not days later at the hard stop (plan/03 8.3 T2).
   */
  /**
   * plan/12 2.5, last row: a cancel, change or late notice the organiser tapped goes by WhatsApp only inside K6
   * (09:00 to 21:00, not inside 2 hours of the table, in the pilot inside desk hours). Outside it the organiser gets
   * the text and a Call button. Returns false when it may not go now.
   */
  insideK6(slot: string): boolean {
    if (inSendingWindow(this.now, new Date(slot), this.b.utcOffsetMinutes, this.cfg)) return true;
    this.actions.push({ type: 'offer_self_route', routes: ['call_self', 'self_whatsapp'], reason: 'outside the sending window (K6): the organiser tells the venue' });
    this.notify('tell_venue_yourself_outside_hours', ['call_yourself', 'message_yourself']);
    return false;
  }

  /** The booking ends after the organiser paid the venue directly: tell them to ask the venue for it back, and the desk. */
  depositPaidNotice(): void {
    if (!this.b.deposit?.paidByUser) return;
    this.notify('deposit_paid_directly', ['call_yourself']);
    this.actions.push({ type: 'hand_to_desk', reason: 'the booking ended after the organiser paid a deposit to the venue' });
  }

  ensureReplyWindow(): void {
    if (this.b.timers.some((t) => t.kind === 'final_window' || t.kind === 'keep_waiting')) return;
    const hardStop = new Date(this.b.details.slot).getTime() - LIMITS.hardStopBeforeMs;
    const due = Math.min(this.now.getTime() + LIMITS.finalWindowMin * MINUTE_MS, hardStop);
    this.schedule('final_window', new Date(Math.max(due, this.now.getTime())).toISOString());
  }

  /** The closing note: "no longer needed, thank you", once, only if the venue has the request. */
  closeWithVenue(): void {
    if (!this.b.firstSentAt || !this.b.approvalId) return;
    if (this.noteOwed()) return this.clock === 'tap' ? this.tellAgain() : this.tellLate();
    if (this.b.venueOptedOut && this.b.closingNote?.state === 'waiting') this.giveUpNote('venue_opted_out');
    if (this.b.closedToVenue) return;
    this.tell('closing', this.b.approvalId, requestCover(this.b), this.b.details.slot);
    this.b.closedToVenue = true;
  }

  /** Hands over the note that ends it with the venue, and records whether it went. Returns its key, or null. */
  tell(step: SendStep, approvalId: string, coveredBy: ApprovalAction, until: string): string | null {
    const key = this.send(step, approvalId, coveredBy);
    this.b.closingNote = { state: key ? 'sent' : 'not_sent', action: key ? this.b.pendingSends.at(-1)!.action : null, until, bounced: false };
    if (key && this.clock === 'late' && this.noteHours().sendAt !== 'now') {
      // Its timer ran late, into the quiet hours: not handed over now.
      this.actions.splice(this.actions.indexOf(this.b.closingNote.action!), 1);
      this.b.pendingSends = this.b.pendingSends.filter((x) => x.action.key !== key);
      this.b.closingNote.state = 'waiting';
      this.tellLate();
    }
    return key;
  }

  /**
   * One rule for every note that is late or sent again, like a cancel: 09:00 to 21:00, else at the next opening if that comes
   * before the table, else never. A cancel also keeps its 2 hours before the table.
   */
  noteHours(): { sendAt: 'now' } | { sendAt: 'queued'; at: string } | { sendAt: 'never' } {
    const n = this.b.closingNote!;
    const cancel = n.action!.step === 'cancel' && this.b.state === 'cancelled_by_user';
    const table = new Date(new Date(n.until).getTime() + (cancel ? 0 : MIN_LEAD_MS));
    const when = checkTiming(this.now, table, this.b.utcOffsetMinutes, this.cfg);
    return when.ok ? when : { sendAt: 'never' };
  }

  /** Sends the note that has not gone if the hour allows it; else it waits for the opening, or is given up. */
  tellLate(): void {
    const when = this.noteHours();
    if (when.sendAt === 'now') this.tellAgain();
    else if (when.sendAt === 'queued') this.noteWaits(when.at);
    else this.giveUpNote('quiet_hours');
  }

  /** The note will not go: the booking says so, and the organiser is told. */
  giveUpNote(why: string): void {
    const a = this.b.closingNote!.action;
    this.dropNote();
    this.notify('venue_not_told', ['call_yourself', 'message_yourself']);
    if (a) this.actions.push({ type: 'log_refusal', reason: `${why}: ${a.step} not sent`, approvalId: a.approvalId });
  }

  /**
   * The desk may take over a request that is still open, and that stops the note's timer: only the hard stop sends it then.
   * So the desk is told when the note starts to wait.
   */
  noteOwedToDesk(): void {
    if (this.b.closingNote!.deskTold || !WITHDRAWABLE.includes(this.b.state)) return;
    this.b.closingNote = { ...this.b.closingNote!, deskTold: true };
    this.actions.push({ type: 'hand_to_desk', reason: 'the venue still has to hear that the table is not needed' });
  }

  /** A note that has not gone, may still go, and still matters. */
  noteOwed(): boolean {
    const n = this.b.closingNote;
    return !!n?.action && n.state !== 'sent' && !n.bounced && !this.b.venueOptedOut && this.now.getTime() < new Date(n.until).getTime();
  }

  /** The same note again, under its own key, so it is one message to the venue and one of the six. */
  tellAgain(): void {
    const n = this.b.closingNote!;
    const was = n.action!;
    // Written while the venue's 24-hour window was open, sent after it: the approved closing template.
    const late = was.mode === 'freeform' && !this.windowOpen();
    const step = late && was.step !== 'cancel' && was.step !== 'hold_release' ? 'closing' : was.step;
    const action: SendAction = { ...was, step, ...(late ? { mode: 'template', template: 'venue_booking_closed' } : {}), retry: true };
    this.stopNoteTimers();
    const inFlight = this.b.pendingSends.find((x) => x.action.key === action.key);
    if (inFlight) inFlight.action = action;
    else this.b.pendingSends.push({ action, retries: 0 });
    this.b.closingNote = { ...n, action, state: 'sent' };
    this.actions.push(action);
  }

  /** The note has not gone: a timer sends it. */
  noteWaits(dueAt: string): void {
    this.noteOwedToDesk();
    const n = this.b.closingNote!;
    this.stopNoteTimers();
    this.b.closingNote = { ...n, state: 'waiting' };
    this.schedule('closing_note', dueAt, n.action!.key);
  }

  /** The waiting note is not sent any more. What was sent stays sent. */
  dropNote(): void {
    const n = this.b.closingNote;
    if (!n || n.state === 'sent') return;
    this.stopNoteTimers();
    if (n.action) this.dropSend(n.action.key);
    this.b.closingNote = { ...n, state: 'not_sent', action: null };
  }

  private stopNoteTimers(): void {
    for (const t of this.b.timers.filter((x) => isNoteTimer(this.b, x))) this.actions.push({ type: 'cancel_timer', timerId: t.id, kind: t.kind });
    this.b.timers = this.b.timers.filter((x) => !isNoteTimer(this.b, x));
  }

  /** The venue said yes to a hold (plan/12 2.3): only K7 ends it, so every other timer stops, the hard stop too. */
  holdNow(): void {
    const h = this.b.hold!;
    this.cancel('all');
    this.b.venueAnswered = true;
    this.schedule('hold_confirm_by', h.confirmBy);
    this.notify('held', [], { at: h.confirmBy });
  }

  /**
   * Send the hold confirm at the sheet's count under the standing approval. `auto`: no fresh tap stands behind it.
   * Returns false when it could not go (no approval on file, STOP, the 24-hour window, the budget): the desk takes it.
   */
  sendHoldConfirm(auto: boolean): boolean {
    const h = this.b.hold!;
    const key = h.confirmApprovalId ? this.send('hold_confirm', h.confirmApprovalId, 'hold_confirm') : null;
    if (key) {
      this.b.hold = { ...h, confirmKey: key, confirmFailed: false, autoConfirmed: auto };
      this.notify('hold_confirm_sent');
      return true;
    }
    this.b.hold = { ...h, confirmFailed: true };
    this.notify('hold_confirm_not_sent', ['call_yourself', 'message_yourself']);
    this.actions.push({ type: 'hand_to_desk', reason: 'the hold confirm could not be sent: the venue may release the table at K7' });
    return false;
  }

  /**
   * Let a held or confirmed table go under the standing release approval. `step`: the release note for a hold, the
   * cancel wording for a confirmed table (K14). The venue is "not told" until the note is delivered.
   */
  release(step: 'hold_release' | 'cancel'): void {
    const id = this.b.hold?.releaseApprovalId ?? null;
    this.cancel('all');
    this.b.openAsk = null;
    this.b.pendingSends = [];
    if (this.b.hold) this.b.hold = { ...this.b.hold, confirmKey: null };
    const key = id ? this.tell(step, id, 'hold_release', this.b.confirmed?.slot ?? this.b.details.slot) : null;
    this.b.venueNotTold = true;
    if (key) this.b.closedToVenue = true;
    else this.notify('venue_not_told', ['call_yourself', 'message_yourself']);
  }

  /** Open an ask after confirmation. Size notes stack: the sizes to put back stay those before the first open one. */
  openAsk(kind: OpenAsk['kind'], key: string, slot: string, partySize: number): void {
    const prev = this.b.openAsk;
    this.cancel(['ask_window']);
    this.b.openAsk = { kind, key, slot, partySize, prevSize: prev?.prevSize ?? this.b.confirmed!.partySize, prevTapped: prev?.prevTapped ?? this.b.tappedPartySize };
    this.schedule('ask_window', this.at(LIMITS.askWindowMin * MINUTE_MS));
  }

  /** Close the open ask. With `restore`, the confirmed size and the tapped size go back to what they were before it. */
  closeAsk(restore: boolean): OpenAsk | null {
    const a = this.b.openAsk;
    if (!a) return null;
    this.cancel(['ask_window']);
    if (restore) {
      if (this.b.confirmed) this.b.confirmed = { ...this.b.confirmed, partySize: a.prevSize };
      this.b.tappedPartySize = a.prevTapped;
    }
    this.b.openAsk = null;
    return a;
  }

  /** Drop a message from the in-flight list and cancel its retry timers. */
  dropSend(key: string): void {
    this.b.pendingSends = this.b.pendingSends.filter((x) => x.action.key !== key);
    for (const t of this.b.timers.filter((x) => x.kind === 'send_retry' && x.key === key)) this.actions.push({ type: 'cancel_timer', timerId: t.id, kind: t.kind });
    this.b.timers = this.b.timers.filter((x) => !(x.kind === 'send_retry' && x.key === key));
  }

  confirm(by: ConfirmedBy, slot: string, partySize: number): void {
    this.cancel('all');
    this.b.openAsk = null;
    // The table is wanted after all: a note that has not gone does not go.
    this.dropNote();
    this.b.closingNote = null;
    this.b.confirmed = { slot, partySize, by, at: this.now.toISOString() };
    this.schedule('complete', new Date(new Date(slot).getTime() + LIMITS.completeAfterMs).toISOString());
    this.notify('confirmed');
  }
}

function result(s: Step, from: Booking, to: BookingState, outcome?: Outcome, reason?: string): StepResult {
  const changedState = to !== from.state;
  s.b.state = to;
  s.b.version = from.version + 1;
  return { outcome: outcome ?? (changedState ? 'moved' : 'stayed'), booking: s.b, actions: s.actions, ...(reason ? { reason } : {}) };
}

function refuse(b: Booking, reason: string, actions: Action[] = []): StepResult {
  return { outcome: 'refused', booking: b, actions, reason };
}

function ignore(b: Booking, reason: string): StepResult {
  return { outcome: 'ignored', booking: b, actions: [], reason };
}

function ruleRefusal(b: Booking, reason: string, approval: ApprovalRecord | null, extra: Action[] = []): StepResult {
  return refuse(b, reason, [{ type: 'log_refusal', reason, approvalId: approval?.id ?? null }, ...extra]);
}

// ---------- the function ----------

/**
 * The one transition function. Pure: same inputs, same output; the input booking is never changed.
 */
export function next(booking: Booking, event: BookingEvent, now: Date, cfg: BookingRulesConfig = PLAN03_RULES): StepResult {
  const targets = allowedTargets(booking.state, event.type);
  if (!targets) return refuse(booking, `illegal: ${event.type} in ${booking.state}`);
  const r = handle(booking, event, now, cfg);
  if (r.outcome === 'moved' || r.outcome === 'stayed') {
    if (!targets.includes(r.booking.state)) {
      throw new Error(`invariant: ${event.type} took ${booking.state} to ${r.booking.state}, not in the table`);
    }
    for (const a of r.actions) {
      if (a.type === 'send' && !a.approvalId) throw new Error('invariant: a send without an approval');
    }
  }
  return r;
}

function handle(b: Booking, ev: BookingEvent, now: Date, cfg: BookingRulesConfig): StepResult {
  switch (ev.type) {
    case 'approve':
      return onApprove(b, ev, now, cfg);
    case 'send_started': {
      if (ev.key !== b.requestKey) return ignore(b, 'not the request key');
      const s = new Step(b, now, cfg);
      return result(s, b, 'sending');
    }
    case 'send_accepted':
      return onSendAccepted(b, ev.key, now, cfg);
    case 'send_failed_temp': {
      if (ev.key !== b.requestKey) return onLaterSendFailed(b, ev.key, now, cfg, 'temp', '');
      if (b.state !== 'sending') return ignore(b, 'request failure after it left sending');
      const s = new Step(b, now, cfg);
      if (b.sendRetries < LIMITS.retryDelaysMs.length) {
        s.b.sendRetries += 1;
        s.schedule('send_retry', s.at(LIMITS.retryDelaysMs[b.sendRetries]!));
        return result(s, b, 'sending');
      }
      s.cancel('all');
      s.notify('send_failed', ['call_yourself', 'message_yourself', 'replan']);
      s.actions.push({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: 'temporary failures after 3 retries' });
      return result(s, b, 'send_failed');
    }
    case 'send_failed_perm': {
      if (ev.key !== b.requestKey) return onLaterSendFailed(b, ev.key, now, cfg, 'perm', ev.reason);
      if (b.state !== 'sending') return ignore(b, 'request failure after it left sending');
      const s = new Step(b, now, cfg);
      s.cancel('all');
      s.actions.push({ type: 'flag_venue_ops', reason: ev.reason });
      s.notify('send_failed', ['call_yourself', 'message_yourself', 'replan']);
      s.actions.push({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: `permanent failure: ${ev.reason}` });
      return result(s, b, 'send_failed');
    }
    case 'message_status':
      return onStatus(b, ev, now, cfg);
    case 'venue_reply':
      return onReply(b, ev, now, cfg);
    case 'timer_fired':
      return onTimer(b, ev, now, cfg);
    case 'accept_counter': {
      if (!b.counter || b.counter.acceptKey) return refuse(b, 'no open counter-offer');
      const c = b.counter;
      if (now.getTime() >= new Date(c.expiresAt).getTime()) return ruleRefusal(b, 'counter_hold_ended', ev.approval);
      const want = expectation(b, 'counter_accept', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize, tableName: b.details.tableName });
      const ok = checkApproval(ev.approval, want, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      s.cancel(['counter_reminder', 'counter_expiry']);
      const key = s.send('counter_accept', ev.approval!.id, 'counter_accept');
      if (key) s.b.counter = { ...c, acceptKey: key };
      s.b.tappedPartySize = c.partySize;
      return result(s, b, 'counter_offered');
    }
    case 'decline_counter': {
      if (!b.counter || b.counter.acceptKey) return refuse(b, 'no open counter-offer');
      const s = new Step(b, now, cfg);
      s.cancel('all');
      if (b.approvalId) s.tell('counter_decline', b.approvalId, requestCover(b), laterOf(b.details.slot, b.counter.slot));
      s.b.closedToVenue = true;
      s.actions.push({ type: 'replan', reason: 'organiser declined the other time' });
      s.notify('declined', ['replan']);
      s.depositPaidNotice();
      return result(s, b, 'declined');
    }
    case 'organiser_answer': {
      const want = expectation(b, 'venue_message', { placeId: b.details.placeId, kind: 'answer', text: ev.text });
      const ok = checkApproval(ev.approval, want, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      if (!s.send('organiser_answer', ev.approval!.id, 'venue_message')) return result(s, b, 'needs_info');
      s.ensureReplyWindow();
      return result(s, b, 'waiting');
    }
    case 'deposit_paid': {
      if (!b.deposit) return refuse(b, 'no deposit asked');
      const s = new Step(b, now, cfg);
      s.b.deposit = { ...b.deposit, paidByUser: true };
      return result(s, b, b.state);
    }
    case 'keep_waiting': {
      if (b.keptWaiting) return refuse(b, 'keep waiting is allowed once');
      if (b.closedToVenue) return refuse(b, 'the venue was already released');
      const ends = now.getTime() + LIMITS.keepWaitingMin * MINUTE_MS;
      if (ends > new Date(b.details.slot).getTime() - LIMITS.keepWaitingMustEndBeforeMs) return refuse(b, 'keep waiting would end inside 3 hours of the booking');
      const s = new Step(b, now, cfg);
      s.b.keptWaiting = true;
      s.schedule('keep_waiting', s.at(LIMITS.keepWaitingMin * MINUTE_MS));
      return result(s, b, 'waiting');
    }
    case 'withdraw': {
      if (ev.reason === 'plan_moved_on' && b.deposit?.paidByUser) return refuse(b, 'deposit marked paid: no automatic release (plan/12 2.5)');
      const s = new Step(b, now, cfg);
      if (b.state === 'held') {
        // plan/12 2.3 and 2.5: a hold is released at once when the Plan locks elsewhere, is cancelled or is moved.
        s.release('hold_release');
        s.notify('hold_released', ev.reason === 'organiser' ? [] : ['replan']);
        s.depositPaidNotice();
        return result(s, b, 'released');
      }
      s.cancel('all');
      if (ev.tellVenue !== false) s.closeWithVenue();
      else s.dropNote();
      // A self route: Plansy sent nothing, so the organiser tells the venue (plan/12 2.5, self-route column).
      if (b.state === 'handed_off') s.notify('tell_venue_yourself', ['message_yourself', 'call_yourself']);
      s.depositPaidNotice();
      return result(s, b, 'withdrawn');
    }
    case 'own_table_booked': {
      if (b.deposit?.paidByUser) return refuse(b, 'deposit marked paid: no automatic release (plan/12 2.5)');
      if (b.closedToVenue) return ignore(b, 'closing note already sent');
      const s = new Step(b, now, cfg);
      s.closeWithVenue();
      return result(s, b, 'no_reply');
    }
    case 'user_reported_confirmed': {
      // A hold is confirmed at the lock (plan/12 2.3). The organiser who got the hold themselves uses a self route.
      if (b.intent === 'hold') return refuse(b, 'a hold is not confirmed by a report: withdraw it and use the self route');
      const s = new Step(b, now, cfg);
      s.confirm('user_reported', b.details.slot, b.details.partySize);
      return result(s, b, 'confirmed');
    }
    case 'desk_confirm': {
      const s = new Step(b, now, cfg);
      if (b.intent === 'hold' && b.state === 'human_review') {
        // The desk read the venue's reply as a yes to the hold: held, not confirmed.
        s.holdNow();
        return result(s, b, 'held');
      }
      if (b.state === 'held' && b.hold?.confirmKey) s.dropSend(b.hold.confirmKey);
      s.confirm('human', b.details.slot, b.details.partySize);
      return result(s, b, 'confirmed');
    }
    case 'desk_decline': {
      const s = new Step(b, now, cfg);
      s.cancel('all');
      s.actions.push({ type: 'replan', reason: 'desk read the reply as a no' });
      s.notify('declined', ['replan']);
      s.depositPaidNotice();
      return result(s, b, 'declined');
    }
    case 'desk_resume': {
      const s = new Step(b, now, cfg);
      s.ensureReplyWindow();
      return result(s, b, 'waiting');
    }
    case 'cancel': {
      const c = b.confirmed!;
      const want = expectation(b, 'booking_cancel', { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize });
      const ok = checkApproval(ev.approval, want, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      s.cancel('all');
      s.b.openAsk = null;
      const inside = s.insideK6(c.slot);
      s.b.closingNote = null; // one from before this table was confirmed
      const sentKey = inside ? s.tell('cancel', ev.approval!.id, 'booking_cancel', c.slot) : null;
      s.b.venueNotTold = true; // until the cancel is delivered
      if (sentKey) s.b.closedToVenue = true;
      else if (inside) s.notify('venue_not_told', ['call_yourself', 'message_yourself']);
      s.depositPaidNotice();
      return result(s, b, 'cancelled_by_user');
    }
    case 'change': {
      const c = b.confirmed!;
      const slot = ev.slot ?? c.slot;
      const partySize = ev.partySize ?? c.partySize;
      if (slot === c.slot && partySize === c.partySize) return refuse(b, 'nothing to change');
      if (partySize < LIMITS.minPartySize || partySize > LIMITS.maxPartySize) return refuse(b, 'party size must be 1 to 40');
      // One open ask at a time, so the venue's next reply can only answer one message.
      if (b.openAsk) return ruleRefusal(b, b.openAsk.kind === 'change' ? 'change_already_open' : 'venue_not_answered_yet', ev.approval);
      const want = expectation(b, 'booking_change', { placeId: b.details.placeId, slot, partySize });
      const ok = checkApproval(ev.approval, want, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      if (!s.insideK6(c.slot)) return result(s, b, 'confirmed');
      const key = s.send('change', ev.approval!.id, 'booking_change');
      if (key) {
        s.openAsk('change', key, slot, partySize);
        s.b.tappedPartySize = partySize;
      }
      return result(s, b, 'confirmed');
    }
    case 'party_size_changed': {
      const c = b.confirmed!;
      if (!Number.isInteger(ev.partySize) || ev.partySize < LIMITS.minPartySize || ev.partySize > LIMITS.maxPartySize) return refuse(b, 'party size must be 1 to 40');
      if (ev.partySize === c.partySize) return ignore(b, 'same size');
      // 8.6: measured from the size the organiser last tapped, so guests joining one at a time cannot walk past the limit.
      const delta = Math.abs(ev.partySize - b.tappedPartySize);
      const s = new Step(b, now, cfg);
      // plan/12 1.4: a change of 1 is never sent and never pushes; the venue is told on arrival.
      if (delta <= LIMITS.smallSizeChange) return result(s, b, 'confirmed');
      if (b.openAsk) {
        // Another message is waiting for the venue: a change now would make its answer ambiguous.
        s.notify('ask_open', ['call_yourself']);
      } else {
        // 2 or more: a draft for one tap; the tap sends it as a `change`.
        s.notify('change_needs_tap', ['accept']);
      }
      return result(s, b, 'confirmed');
    }
    case 'running_late': {
      if (ev.minutes <= 15) return refuse(b, 'running late is for more than 15 minutes');
      if (b.openAsk) return ruleRefusal(b, 'venue_not_answered_yet', ev.approval, [{ type: 'offer_self_route', routes: ['call_self'], reason: 'another message is waiting for the venue\'s answer' }]);
      const want = expectation(b, 'venue_message', { placeId: b.details.placeId, kind: 'running_late', minutes: ev.minutes });
      const ok = checkApproval(ev.approval, want, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      if (!s.insideK6(b.confirmed!.slot)) return result(s, b, 'confirmed');
      const key = s.send('running_late', ev.approval!.id, 'venue_message');
      if (key) s.openAsk('running_late', key, b.confirmed!.slot, b.confirmed!.partySize);
      return result(s, b, 'confirmed');
    }
    case 'venue_cancelled': {
      const s = new Step(b, now, cfg);
      s.cancel('all');
      s.notify('venue_cancelled', ['replan']);
      s.actions.push({ type: 'replan', reason: 'venue cancelled a confirmed table' });
      s.depositPaidNotice();
      return result(s, b, 'cancelled_by_venue');
    }
    case 'organiser_told_venue': {
      if (!b.venueNotTold) return ignore(b, 'the venue was already told');
      const s = new Step(b, now, cfg);
      s.b.venueNotTold = false;
      // They told the venue: a note that has not gone would say it twice.
      s.dropNote();
      return result(s, b, b.state);
    }
    case 'self_route_tapped': {
      // One attempt per Plan holds for the self routes too (plan/03 8 scope).
      const one = checkOnePerPlan(b.id, 'request', ev.others);
      if (!one.ok) return ruleRefusal(b, one.reason, null);
      const s = new Step(b, now, cfg);
      s.b.route = ev.route;
      // K12: 45 minutes after the tap; none inside 2 hours of the table.
      const first = now.getTime() + LIMITS.selfCheckMin * MINUTE_MS;
      if (first <= new Date(b.details.slot).getTime() - LIMITS.selfCheckNoneInsideMs) s.schedule('self_check', new Date(first).toISOString());
      return result(s, b, 'handed_off');
    }
    case 'self_answer': {
      const s = new Step(b, now, cfg);
      switch (ev.answer) {
        case 'yes':
          s.confirm('user_reported', b.details.slot, b.details.partySize);
          return result(s, b, 'confirmed');
        case 'another_time': {
          const t = ev.slot ? new Date(ev.slot).getTime() : NaN;
          if (!Number.isFinite(t) || t <= now.getTime()) return refuse(b, 'another time needs the time agreed with the venue, in the future');
          s.confirm('user_reported', new Date(t).toISOString(), b.details.partySize);
          return result(s, b, 'confirmed');
        }
        case 'no':
        case 'wrong_number':
          s.cancel('all');
          if (ev.answer === 'wrong_number') s.actions.push({ type: 'flag_venue_ops', reason: 'wrong number reported on a self route' });
          s.actions.push({ type: 'replan', reason: ev.answer === 'no' ? 'the venue said no to the organiser' : 'wrong number for the venue' });
          s.notify('declined', ['replan']);
          return result(s, b, 'declined');
        case 'still_waiting':
          return result(s, b, 'handed_off');
        default:
          return refuse(b, 'unknown answer');
      }
    }
    case 'hold_confirm': {
      const h = b.hold;
      if (!h) return refuse(b, 'not a hold');
      if (h.confirmKey) return ignore(b, 'the confirm is already sent');
      if (!Number.isInteger(ev.partySize) || ev.partySize < LIMITS.minPartySize || ev.partySize > LIMITS.maxPartySize) return refuse(b, 'party size must be 1 to 40');
      if (!Number.isInteger(ev.peopleIn) || ev.peopleIn < 0) return refuse(b, 'people in must be a count');
      // Only K7 ends a hold; after it the timer decides, never a late confirm.
      if (now.getTime() >= new Date(h.confirmBy).getTime()) return ruleRefusal(b, 'hold_confirm_by_passed', ev.approval);
      // A moved Plan is not confirmed under this approval: the hold is released (withdraw) and a new one asked.
      if (new Date(ev.slot).getTime() !== new Date(b.details.slot).getTime()) return ruleRefusal(b, 'time_changed', ev.approval);
      const ok = checkStandingApproval(ev.approval, b, 'hold_confirm', h.confirmApprovalId, now);
      if (!ok.ok) return ruleRefusal(b, ok.reason, ev.approval);
      const s = new Step(b, now, cfg);
      // plan/12 2.3: without a new tap only if the organiser or co-organiser is active and at least 2 people are in.
      if (!ev.tapped && !(ev.organiserActive && ev.peopleIn >= LIMITS.holdMinPeopleIn)) {
        if (h.confirmAsked) return ignore(b, 'the organiser was already asked to confirm');
        s.b.hold = { ...h, confirmAsked: true };
        s.notify('hold_confirm_needs_tap', ['accept']);
        return result(s, b, 'held');
      }
      const sent = s.sendHoldConfirm(!ev.tapped);
      // The head count moved by 2 or more: confirmed at the sheet's count; the change is a draft for a tap.
      if (sent && Math.abs(ev.partySize - b.details.partySize) > LIMITS.holdHeadCountSlack) s.notify('change_needs_tap', ['accept']);
      return result(s, b, 'held');
    }
    case 'still_on': {
      if (!b.hold?.autoConfirmed) return ignore(b, 'this table already has a fresh tap behind it');
      const s = new Step(b, now, cfg);
      s.b.hold = { ...b.hold, autoConfirmed: false };
      return result(s, b, 'confirmed');
    }
    case 'still_on_lapsed': {
      const c = b.confirmed!;
      if (!Number.isInteger(ev.peopleIn) || ev.peopleIn < 0) return refuse(b, 'people in must be a count');
      const table = new Date(c.slot).getTime();
      if (now.getTime() < table - LIMITS.stillOnReleaseBeforeMs) return refuse(b, 'K14 decides at 2 hours before the table, not earlier');
      if (now.getTime() >= table) return refuse(b, 'the table time has passed');
      const s = new Step(b, now, cfg);
      const onTime = now.getTime() <= table - LIMITS.stillOnReleaseBeforeMs + LIMITS.stillOnReleaseGraceMs;
      const mayRelease = onTime && !!b.hold?.autoConfirmed && !!b.hold.releaseApprovalId && ev.peopleIn < LIMITS.holdMinPeopleIn && !b.deposit?.paidByUser;
      if (!mayRelease) {
        // Every other case with no answer: the table is kept, the desk is alarmed (plan/12 K14).
        s.actions.push({ type: 'hand_to_desk', reason: 'K14: nobody tapped "Still on"; the table is kept' });
        s.notify('still_on_unanswered', ['call_yourself']);
        return result(s, b, 'confirmed');
      }
      s.release('cancel');
      s.notify('table_lost', ['replan']);
      s.actions.push({ type: 'replan', reason: 'K14: the table was released, fewer than 2 people were in' });
      return result(s, b, 'released');
    }
    case 'plan_expired': {
      // plan/12 T17: an unanswered self route ends with the Plan. Plansy sent nothing, so nothing to close.
      const s = new Step(b, now, cfg);
      s.cancel('all');
      return result(s, b, 'expired');
    }
    case 'venue_reports_no_show': {
      if (now.getTime() < new Date(b.confirmed!.slot).getTime()) return refuse(b, 'a no-show only after the booked time');
      const s = new Step(b, now, cfg);
      s.cancel('all');
      return result(s, b, 'no_show');
    }
  }
}

/**
 * A standing approval of the hold (plan/12 2.4), as far as the machine can check it: it is the record the hold tap
 * made (`storedId`, once the hold is approved), for this action, booking and person, unused, unexpired, for the
 * sheet's place and time. The head-count range (N minus 1 to N plus 1) and the use count are the database gate's.
 */
function checkStandingApproval(approval: ApprovalRecord | null | undefined, b: Booking, action: 'hold_confirm' | 'hold_release', storedId: string | null, now: Date): CheckResult<ApprovalFailure> {
  if (!approval || !approval.id) return { ok: false, reason: 'no_approval' };
  if (storedId !== null && approval.id !== storedId) return { ok: false, reason: 'no_approval' };
  if (approval.action !== action) return { ok: false, reason: 'wrong_action' };
  if (approval.targetTable !== 'bookings' || approval.targetId !== b.id) return { ok: false, reason: 'wrong_target' };
  if (approval.userId !== b.organiserId) return { ok: false, reason: 'wrong_user' };
  if (approval.usedAt) return { ok: false, reason: 'used' };
  if (new Date(approval.expiresAt).getTime() <= now.getTime()) return { ok: false, reason: 'expired' };
  const d = approval.details;
  const sameSlot = typeof d.slot === 'string' && new Date(d.slot).getTime() === new Date(b.details.slot).getTime();
  if (d.placeId !== b.details.placeId || !sameSlot) return { ok: false, reason: 'details_mismatch' };
  if (action === 'hold_confirm' && d.partySize !== b.details.partySize) return { ok: false, reason: 'details_mismatch' };
  return { ok: true };
}

function onApprove(b: Booking, ev: Extract<BookingEvent, { type: 'approve' }>, now: Date, cfg: BookingRulesConfig): StepResult {
  if (ev.ctx.attempt !== b.attempt) return ruleRefusal(b, 'attempt_mismatch', ev.approval);
  const hold = b.intent === 'hold' ? b.hold : null;
  const check = checkBeforeSend({
    approval: ev.approval,
    want: expectation(b, requestCover(b), hold ? holdApprovalDetails(b) : requestApprovalDetails(b)),
    bookingId: b.id,
    slot: new Date(b.details.slot),
    utcOffsetMinutes: b.utcOffsetMinutes,
    ctx: ev.ctx,
    now,
    cfg,
    ...(hold ? { hold: { confirmBy: new Date(hold.confirmBy) } } : {}),
  });
  if (!check.ok) {
    const extra: Action[] = [];
    if (check.fallback.includes('desk')) extra.push({ type: 'hand_to_desk', reason: check.reason });
    const routes = check.fallback.filter((f) => f !== 'desk');
    if (routes.length) extra.push({ type: 'offer_self_route', routes, reason: check.reason });
    return ruleRefusal(b, check.reason, ev.approval, extra);
  }
  if (hold) {
    // 8.1 row 1: "a hold also creates the standing approvals". Without both, the hold could never be confirmed or let go.
    for (const [rec, action] of [[ev.standing?.confirm, 'hold_confirm'], [ev.standing?.release, 'hold_release']] as const) {
      const st = checkStandingApproval(rec, b, action, null, now);
      if (!st.ok) return ruleRefusal(b, `standing_${action}: ${st.reason}`, ev.approval);
    }
  }
  const s = new Step(b, now, cfg);
  if (hold) s.b.hold = { ...hold, confirmApprovalId: ev.standing!.confirm!.id, releaseApprovalId: ev.standing!.release!.id };
  s.b.approvalId = ev.approval!.id;
  s.b.approvedAt = now.toISOString();
  s.schedule('hard_stop', new Date(new Date(b.details.slot).getTime() - LIMITS.hardStopBeforeMs).toISOString());
  if (check.sendAt === 'now') {
    s.send('request', s.b.approvalId, requestCover(b));
  } else {
    s.schedule('queued_send', check.at);
    s.notify('queued_until', [], { at: check.at });
  }
  return result(s, b, 'approved');
}

function onSendAccepted(b: Booking, key: string, now: Date, cfg: BookingRulesConfig): StepResult {
  if (key !== b.requestKey) return ignore(b, 'not the request key');
  if (b.state !== 'sending' && b.state !== 'withdrawn' && b.state !== 'expired') return ignore(b, 'repeated acceptance');
  if (b.state === 'withdrawn' || b.state === 'expired') {
    if (b.closedToVenue) return ignore(b, 'closing note already sent');
    const s = new Step(b, now, cfg);
    s.b.firstSentAt = now.toISOString();
    s.closeWithVenue();
    return result(s, b, b.state, 'stayed');
  }
  const s = new Step(b, now, cfg);
  s.cancel(['send_retry']);
  s.b.firstSentAt = now.toISOString();
  s.schedule('reply_window', s.at(replyWindowMinutes(now, b) * MINUTE_MS));
  s.schedule('final_window', s.at(LIMITS.finalWindowMin * MINUTE_MS));
  s.schedule('not_delivered', s.at(LIMITS.notDeliveredMin * MINUTE_MS));
  s.notify('sent');
  return result(s, b, 'sent');
}

/** A message after the request failed to send (8.4 applies to every outbound message, not only the request). */
function onLaterSendFailed(b: Booking, key: string, now: Date, cfg: BookingRulesConfig, kind: 'temp' | 'perm', reason: string): StepResult {
  const p = b.pendingSends.find((x) => x.action.key === key);
  if (!p) return ignore(b, 'not a message in flight');
  const s = new Step(b, now, cfg);
  const entry = s.b.pendingSends.find((x) => x.action.key === key)!;
  const isNote = b.closingNote?.action?.key === key;
  if (isNote && kind === 'perm' && PAUSE_REASONS.includes(reason)) {
    // Staff paused the agent: the note was never handed over. It waits for the lift.
    s.noteWaits(s.at(LIMITS.noteRetryMin * MINUTE_MS));
    return result(s, b, b.state, 'stayed');
  }
  if (kind === 'temp' && entry.retries < LIMITS.retryDelaysMs.length) {
    s.schedule('send_retry', s.at(LIMITS.retryDelaysMs[entry.retries]!), key);
    entry.retries += 1;
    if (isNote) {
      s.noteOwedToDesk();
      s.b.closingNote = { ...s.b.closingNote!, state: 'waiting' };
    }
    return result(s, b, b.state, 'stayed');
  }
  giveUpOnSend(s, key, kind === 'perm' ? reason : 'temporary failures after 3 retries', kind === 'perm');
  return result(s, b, b.state, 'stayed');
}

/**
 * The message will not go: tell the organiser, offer call-yourself. A cancel stays flagged "venue not told".
 * `bounced`: it left and came back.
 */
function giveUpOnSend(s: Step, key: string, reason: string, flagOps: boolean, bounced = false): void {
  const p = s.b.pendingSends.find((x) => x.action.key === key);
  const isNote = s.b.closingNote?.action?.key === key;
  if (isNote) s.b.closingNote = { ...s.b.closingNote!, state: 'not_sent', bounced, arrived: false };
  s.dropSend(key);
  if (p) s.b.undelivered = [...(s.b.undelivered ?? []), p.action.step];
  // The venue asked something, or was unclear, and our answer never reached it: a person has to go on.
  if (p && ['clarify', 'answer', 'organiser_answer'].includes(p.action.step)) s.actions.push({ type: 'hand_to_desk', reason: `the ${p.action.step.replace('_', ' ')} was not delivered` });
  // A change or size note that never reached the venue changes nothing: the sizes go back and the ask closes.
  if (s.b.openAsk?.key === key) s.closeAsk(true);
  // An acceptance that never reached the venue: the offer is open again (a new tap works), its hold restarts, the desk is told.
  const c = s.b.counter;
  if (p?.action.step === 'counter_accept' && c?.acceptKey === key && s.b.state === 'counter_offered') {
    s.b.counter = { ...c, acceptKey: null };
    const due = Math.max(new Date(c.expiresAt).getTime(), s.now.getTime() + LIMITS.minCounterRestartMin * MINUTE_MS);
    s.b.counter.expiresAt = new Date(due).toISOString();
    s.cancel(['counter_expiry']);
    s.schedule('counter_expiry', s.b.counter.expiresAt);
    s.actions.push({ type: 'hand_to_desk', reason: 'the acceptance of the other time was not delivered' });
  }
  // A hold confirm that never reached the venue: K7 must not release the table the group locked on; the desk calls.
  const h = s.b.hold;
  const holdConfirm = p?.action.step === 'hold_confirm' && h?.confirmKey === key && s.b.state === 'held';
  if (holdConfirm) {
    s.b.hold = { ...h!, confirmKey: null, confirmFailed: true, autoConfirmed: false };
    s.actions.push({ type: 'hand_to_desk', reason: 'the hold confirm was not delivered: the venue may release the table at K7' });
  }
  if (flagOps) s.actions.push({ type: 'flag_venue_ops', reason });
  s.actions.push({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: `${p?.action.step ?? 'message'} not delivered: ${reason}` });
  const closes = isNote || p?.action.step === 'cancel' || p?.action.step === 'hold_release';
  s.notify(closes ? 'venue_not_told' : holdConfirm ? 'hold_confirm_not_sent' : 'send_failed', ['call_yourself', 'message_yourself']);
}

/** The venue has the note, whatever the gateway answered before: it is told, and nothing goes again. */
function noteArrived(s: Step, key: string): void {
  s.dropSend(key);
  s.b.closingNote = { ...s.b.closingNote!, state: 'sent', arrived: true };
  const step = s.b.closingNote.action!.step;
  if (step === 'cancel' || step === 'hold_release') s.b.venueNotTold = false;
}

const laterOf = (a: string, b: string): string => (new Date(a).getTime() >= new Date(b).getTime() ? a : b);

/** The timer of a note that has not gone: after a pause, or one of the three quick tries of 8.4. It keeps the quiet hours. */
function onNoteTimer(s: Step, b: Booking, tellVenue: boolean | undefined): StepResult {
  const n = b.closingNote;
  if (!n?.action || n.state !== 'waiting') return ignore(b, 'no note is waiting');
  if (tellVenue === false) {
    s.dropNote();
    s.actions.push({ type: 'log_refusal', reason: `table_wanted_again: ${n.action.step} not sent`, approvalId: n.action.approvalId });
  } else if (b.venueOptedOut) s.giveUpNote('venue_opted_out');
  else if (s.now.getTime() >= new Date(n.until).getTime()) s.giveUpNote('too_late');
  else s.tellLate();
  return result(s, b, b.state, 'stayed');
}

function onStatus(b: Booking, ev: { key: string; status: 'delivered' | 'read' | 'failed' }, now: Date, cfg: BookingRulesConfig): StepResult {
  const pending = b.pendingSends.find((x) => x.action.key === ev.key);
  // Once the desk takes over, the list of messages in flight is empty; the note may still come back.
  const note = b.closingNote?.action?.key === ev.key && b.closingNote.state === 'sent' ? b.closingNote.action : null;
  const cancelArrived = (note?.step === 'cancel' || note?.step === 'hold_release') && !b.venueNotTold;
  if (ev.status === 'failed' && (pending || (note && !cancelArrived))) {
    const s = new Step(b, now, cfg);
    giveUpOnSend(s, ev.key, 'WhatsApp reported the message failed', false, true);
    return result(s, b, b.state, 'stayed');
  }
  if (pending && ev.status !== 'failed' && b.state === 'held' && b.hold?.confirmKey === ev.key) {
    // The venue has the confirm: the held table is confirmed, at the sheet's time and count.
    const s = new Step(b, now, cfg);
    s.dropSend(ev.key);
    s.confirm('venue', b.details.slot, b.details.partySize);
    return result(s, b, 'confirmed');
  }
  if (pending && ev.status !== 'failed' && !(b.counter?.acceptKey === ev.key && b.state === 'counter_offered')) {
    const s = new Step(b, now, cfg);
    if (b.closingNote?.action?.key === ev.key) noteArrived(s, ev.key);
    s.b.pendingSends = s.b.pendingSends.filter((x) => x.action.key !== ev.key);
    if (pending.action.step === 'cancel' || pending.action.step === 'hold_release') s.b.venueNotTold = false;
    return result(s, b, b.state, 'stayed');
  }
  if (b.counter?.acceptKey && ev.key === b.counter.acceptKey && ev.status !== 'failed' && b.state === 'counter_offered') {
    const s = new Step(b, now, cfg);
    s.b.pendingSends = s.b.pendingSends.filter((x) => x.action.key !== ev.key);
    s.confirm('venue', b.counter.slot, b.counter.partySize);
    return result(s, b, 'confirmed');
  }
  if (!pending && ev.status !== 'failed' && b.closingNote?.action?.key === ev.key && !(b.closingNote.state === 'sent' && b.closingNote.arrived)) {
    // We gave up on the note and it arrived after all, or the desk took over and no message is in flight any more.
    const s = new Step(b, now, cfg);
    noteArrived(s, ev.key);
    return result(s, b, b.state, 'stayed');
  }
  if (b.openAsk && ev.key === b.openAsk.key) return ignore(b, 'ask status; the venue\'s answer decides');
  if (ev.key !== b.requestKey) return ignore(b, 'status for another message');
  if (ev.status === 'failed') {
    // A failure that arrives after the follow-up still means the venue never got the request (r2 finding 15).
    if (!(b.state === 'sent' || (b.state === 'followed_up' && !b.delivered && !b.venueAnswered))) return ignore(b, 'late failed status');
    const s = new Step(b, now, cfg);
    s.b.firstSentAt = null; // the venue never got it, so no closing note may follow (closeWithVenue)
    s.cancel('all');
    s.notify('send_failed', ['call_yourself', 'message_yourself', 'replan']);
    s.actions.push({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: 'WhatsApp reported the request failed' });
    return result(s, b, 'send_failed');
  }
  if (ev.status === 'delivered' && b.state === 'sent') {
    const s = new Step(b, now, cfg);
    s.b.delivered = true;
    s.cancel(['not_delivered']);
    return result(s, b, 'delivered');
  }
  if (ev.status === 'read' && (b.state === 'sent' || b.state === 'delivered')) {
    const s = new Step(b, now, cfg);
    s.b.delivered = true;
    s.cancel(['not_delivered']);
    return result(s, b, 'read');
  }
  return ignore(b, 'status does not move this state');
}

function onTimer(b: Booking, ev: { timerId: string; ctx?: SendContext; keptYes?: boolean; tellVenue?: boolean }, now: Date, cfg: BookingRulesConfig): StepResult {
  const t = b.timers.find((x) => x.id === ev.timerId);
  // The state moved on (the timer was cancelled) or it already fired: do nothing (8.3, last paragraph).
  if (!t) return ignore(b, 'timer not live');
  if (new Date(t.dueAt).getTime() > now.getTime()) return ignore(b, 'timer not due yet');
  const s = new Step(b, now, cfg);
  s.clock = now.getTime() - new Date(t.dueAt).getTime() > LIMITS.lateTimerMin * MINUTE_MS ? 'late' : 'timer';
  s.b.timers = s.b.timers.filter((x) => x.id !== t.id);
  const live = TIMERS[t.kind].liveIn.includes(b.state);
  if (!live) return { outcome: 'ignored', booking: b, actions: [], reason: `${t.kind} does nothing in ${b.state}` };

  switch (t.kind) {
    case 'queued_send': {
      if (!ev.ctx) return refuse(b, 'queued send needs fresh 8.1 facts');
      const c = checkContext(b.id, ev.ctx);
      const when = checkTiming(now, new Date(b.details.slot), b.utcOffsetMinutes, cfg);
      const late = !when.ok;
      if (!c.ok || late) {
        const reason = c.ok ? 'too_close' : c.reason;
        s.cancel('all');
        s.actions.push({ type: 'log_refusal', reason, approvalId: b.approvalId });
        s.actions.push({ type: 'offer_self_route', routes: c.ok ? ['call_self', 'walk_in'] : c.fallback.filter((f) => f !== 'desk'), reason });
        if (!c.ok && c.fallback.includes('desk')) s.actions.push({ type: 'hand_to_desk', reason });
        s.notify('send_failed', ['call_yourself', 'message_yourself', 'replan']);
        return result(s, b, 'send_failed');
      }
      // Handled later than it was due (a pause lifted at night): it waits for the next sending hours.
      if (when.ok && when.sendAt === 'queued') {
        s.schedule('queued_send', when.at);
        return result(s, b, 'approved', 'stayed');
      }
      s.send('request', b.approvalId, requestCover(b));
      return result(s, b, 'approved');
    }
    case 'send_retry': {
      if (isNoteTimer(b, t)) return onNoteTimer(s, b, ev.tellVenue);
      if (t.key && t.key !== b.requestKey) {
        const p = b.pendingSends.find((x) => x.action.key === t.key);
        if (!p) return ignore(b, 'the message is no longer in flight');
        if (b.venueOptedOut) {
          // The venue said stop to another group since: the message does not go, and nothing may say that it did.
          s.actions.push({ type: 'log_refusal', reason: `venue_opted_out: ${p.action.step} not sent`, approvalId: p.action.approvalId });
          giveUpOnSend(s, t.key, 'the venue said stop', false);
          return result(s, b, b.state, 'stayed');
        }
        s.actions.push({ ...p.action, retry: true });
        return result(s, b, b.state, 'stayed');
      }
      if (b.state !== 'sending') return ignore(b, 'request retry after it left sending');
      s.actions.push({ type: 'send', step: 'request', key: b.requestKey!, sequence: 1, approvalId: b.approvalId!, coveredBy: requestCover(b), mode: 'template', template: b.intent === 'hold' ? 'venue_hold_request' : 'venue_booking_request', retry: true });
      return result(s, b, 'sending');
    }
    case 'reply_window': {
      if (b.followUpSent) return ignore(b, 'one follow-up only');
      // It may not go (the venue said stop to another group): then nothing says that it was nudged.
      if (!s.send('followup', b.approvalId, requestCover(b))) return result(s, b, b.state, 'stayed');
      s.b.followUpSent = true;
      s.notify('followed_up');
      return result(s, b, 'followed_up');
    }
    case 'final_window':
    case 'keep_waiting': {
      s.cancel(['reply_window', 'not_delivered', 'final_window', 'keep_waiting']);
      s.notify('no_reply', noReplyOptions(s.b, now));
      if (inDeskHours(now, b.utcOffsetMinutes, cfg.deskHours)) s.actions.push({ type: 'hand_to_desk', reason: 'no reply: the desk may call (plan/12 K11)' });
      return result(s, b, 'no_reply');
    }
    case 'hard_stop': {
      if (b.deposit?.paidByUser) {
        // plan/12 2.5: with a deposit marked paid nothing is released or closed automatically; the desk calls the venue.
        s.cancel('all');
        s.actions.push({ type: 'hand_to_desk', reason: 'hard stop with a deposit marked paid' });
        s.notify('checking');
        return result(s, b, 'human_review');
      }
      s.cancel('all');
      // A message handed over but not delivered (for example the acceptance of a counter-offer) may never reach the
      // venue, yet the venue may hold the table: close with a note and give it to the desk.
      const undelivered = !!b.counter?.acceptKey && b.pendingSends.some((x) => x.action.key === b.counter!.acceptKey);
      const openCounter = b.state === 'counter_offered' && !!b.counter && !b.counter.acceptKey;
      if (ev.tellVenue === false) {
        // The organiser has their own table there: "no longer needed" would be untrue.
        s.dropNote();
      } else if (openCounter && !b.closedToVenue && b.approvalId && s.windowOpen()) {
        // The venue is holding the time it offered: ask it to release it.
        s.tell('counter_release', b.approvalId, requestCover(b), laterOf(b.details.slot, b.counter!.slot));
        s.b.closedToVenue = true;
      } else if (!b.venueAnswered || undelivered || openCounter || ev.keptYes || ev.tellVenue || s.noteOwed()) s.closeWithVenue();
      if (undelivered) s.actions.push({ type: 'hand_to_desk', reason: 'hard stop with an undelivered acceptance: the venue may hold a table' });
      s.notify('expired', ['call_yourself', 'walk_in', 'replan']);
      return result(s, b, 'expired');
    }
    case 'closing_note':
      return onNoteTimer(s, b, ev.tellVenue);
    case 'counter_reminder': {
      s.notify('counter_reminder', ['accept', 'try_elsewhere']);
      return result(s, b, 'counter_offered');
    }
    case 'counter_expiry': {
      s.cancel(['counter_reminder']);
      if (b.deposit?.paidByUser) {
        // plan/12 2.5 and row 41: never release on a deposit marked paid. The desk calls the venue.
        s.actions.push({ type: 'hand_to_desk', reason: 'the counter-offer lapsed with a deposit marked paid: nothing released' });
        s.notify('checking');
        return result(s, b, 'human_review');
      }
      s.tell('counter_release', b.approvalId!, requestCover(b), laterOf(b.details.slot, b.counter!.slot));
      s.b.closedToVenue = true;
      s.b.counter = null;
      s.notify('counter_released', noReplyOptions(s.b, now));
      return result(s, b, 'no_reply');
    }
    case 'clarify': {
      if (inDeskHours(now, b.utcOffsetMinutes, cfg.deskHours)) {
        s.actions.push({ type: 'hand_to_desk', reason: 'no answer to the one-word confirmation' });
        s.notify('checking');
        return result(s, b, 'human_review');
      }
      s.b.clarifyTimedOut = true;
      s.notify('clarify_unanswered', ['call_yourself', 'replan']);
      return result(s, b, 'clarifying');
    }
    case 'not_delivered': {
      s.notify('may_be_offline', ['call_yourself']);
      return result(s, b, 'sent');
    }
    case 'ask_window': {
      const a = s.closeAsk(false);
      if (!a) return ignore(b, 'no open ask');
      if (a.kind === 'change') {
        // Not answered: the old booking stands; a later yes or no is only noted.
        s.b.tappedPartySize = a.prevTapped;
        s.notify('change_unanswered', ['call_yourself']);
      } else if (a.kind === 'running_late') {
        s.notify('late_unanswered', ['call_yourself']);
      }
      return result(s, b, 'confirmed');
    }
    case 'complete': {
      return result(s, b, 'completed');
    }
    case 'self_check': {
      // K12: a push, never a state change. The first check schedules the second and last.
      s.b.selfChecks += 1;
      s.notify('self_check', ['call_yourself']);
      if (s.b.selfChecks === 1) {
        const table = new Date(b.details.slot).getTime();
        const first = new Date(t.dueAt).getTime();
        const second = Math.min(first + LIMITS.selfCheckSecondAfterMs, table - LIMITS.selfCheckSecondBeforeTableMs);
        if (second > first && second > now.getTime()) s.schedule('self_check', new Date(second).toISOString());
      }
      return result(s, b, 'handed_off');
    }
    case 'hold_confirm_by': {
      const h = b.hold!;
      if (h.confirmKey || h.confirmFailed) {
        // The Plan locked here and a confirm is in flight or failed: releasing now would lose the group's table.
        s.actions.push({ type: 'hand_to_desk', reason: 'K7 with a hold confirm not delivered: the desk calls the venue' });
        return result(s, b, 'held');
      }
      if (b.deposit?.paidByUser) {
        // 8.3 K7: never release with "Deposit paid" set. Confirm at the sheet's count, push the organiser, alarm the desk.
        if (s.sendHoldConfirm(true)) s.actions.push({ type: 'hand_to_desk', reason: 'K7 with a deposit marked paid: confirmed at the sheet\'s count, nothing released' });
        return result(s, b, 'held');
      }
      s.release('hold_release');
      s.notify('hold_released', ['call_yourself', 'replan']);
      return result(s, b, 'released');
    }
  }
}

function noReplyOptions(b: Booking, now: Date): Option[] {
  const opts: Option[] = ['call_yourself', 'message_yourself', 'replan'];
  const ends = now.getTime() + LIMITS.keepWaitingMin * MINUTE_MS;
  if (!b.keptWaiting && !b.closedToVenue && ends <= new Date(b.details.slot).getTime() - LIMITS.keepWaitingMustEndBeforeMs) opts.push('keep_waiting');
  return opts;
}

function onReply(b: Booking, r: VenueReply, now: Date, cfg: BookingRulesConfig): StepResult {
  if (b.seenInbound.includes(r.messageId)) return ignore(b, 'duplicate inbound message');
  const s = new Step(b, now, cfg);
  s.b.seenInbound.push(r.messageId);
  s.b.lastVenueReplyAt = now.toISOString();
  let answer = effectiveAnswer(r, b.state);
  // An offer for a time that is already past is not an offer.
  if (answer === 'OTHER_TIME' && r.offer && new Date(r.offer.slot).getTime() <= now.getTime()) answer = 'UNCLEAR';
  const quote = { quoteMessageId: r.messageId };

  // STOP is honoured at once, in every state (8.5; plan/12 2.6 rule 7).
  if (answer === 'STOP') {
    s.b.venueOptedOut = true;
    if (noteWaiting(b)) s.giveUpNote('venue_opted_out');
    else s.dropNote();
    s.actions.push({ type: 'record_opt_out', messageId: r.messageId });
    s.actions.push({ type: 'flag_venue_ops', reason: 'venue said stop' });
    if (TERMINAL_STATES.includes(b.state) || b.state === 'confirmed') {
      // A confirmed table stands; nothing more is sent to the venue. The organiser is told.
      s.cancel(b.state === 'confirmed' ? [] : 'all');
      s.notify('venue_opted_out', ['call_yourself'], quote);
      return result(s, b, b.state);
    }
    s.cancel('all');
    s.notify('venue_opted_out', ['call_yourself', 'replan'], quote);
    s.depositPaidNotice();
    return result(s, b, 'venue_opted_out');
  }

  if (TERMINAL_STATES.includes(b.state) || b.state === 'send_failed' || b.state === 'sending' || b.state === 'approved') {
    s.notify('reply_after_close', ['call_yourself'], quote);
    // A yes after the booking expired and the venue was not told: it may now hold a table nobody needs.
    if (answer === 'YES' && b.state === 'expired' && !venueWritten(b)) s.actions.push({ type: 'hand_to_desk', reason: 'a venue yes after the booking expired' });
    return result(s, b, b.state);
  }

  if (b.state === 'confirmed') return onReplyConfirmed(s, b, r, answer, quote);
  if (b.state === 'held') return onReplyHeld(s, b, r, answer, quote);

  if (b.closedToVenue && b.state === 'no_reply') {
    // We told the venue to release it; a later yes is not a booking. Show it, decide by hand.
    s.notify('reply_after_close', ['call_yourself', 'replan'], quote);
    return result(s, b, 'no_reply');
  }

  if (b.state === 'human_review') {
    s.actions.push({ type: 'hand_to_desk', reason: 'another venue reply while the desk is reading' });
    return result(s, b, 'human_review');
  }

  if (b.state === 'counter_offered') {
    if (answer === 'NO') return declineFromVenue(s, b, quote);
    const c = b.counter;
    if (answer === 'OTHER_TIME') {
      // The venue's latest word replaces the open offer. An acceptance already sent for the old one counts for nothing.
      if (c?.acceptKey) s.dropSend(c.acceptKey);
      return counterFromVenue(s, b, r, quote);
    }
    if (c?.acceptKey) {
      // Any reply after the acceptance went out proves it was delivered, even if the status webhook was lost.
      if (answer === 'YES') {
        s.dropSend(c.acceptKey);
        s.confirm('venue', c.slot, c.partySize);
        return result(s, b, 'confirmed');
      }
      s.actions.push({ type: 'hand_to_desk', reason: 'a venue reply after the acceptance that is not a clear yes' });
      s.notify('reply_noted', [], quote);
      return result(s, b, 'counter_offered');
    }
    // The organiser decides; a yes from the venue here is them repeating their offer.
    s.notify('reply_noted', ['accept', 'try_elsewhere'], quote);
    return result(s, b, 'counter_offered');
  }

  if (b.state === 'deposit_info') {
    if (answer === 'YES') {
      s.b.venueAnswered = true;
      if (b.intent === 'hold') {
        s.holdNow();
        return result(s, b, 'held');
      }
      s.confirm('venue', b.details.slot, b.details.partySize);
      return result(s, b, 'confirmed');
    }
    if (answer === 'NO') return declineFromVenue(s, b, quote);
    if (answer === 'OTHER_TIME') return counterFromVenue(s, b, r, quote);
    const amount = readAmount(r);
    if (answer === 'DEPOSIT' && amount !== null) {
      // The venue's latest amount replaces the one shown. If the organiser already paid, the desk sorts the difference.
      const paid = b.deposit?.paidByUser ?? false;
      s.b.deposit = { amountMinor: amount, currency: r.deposit!.currency, paidByUser: paid };
      s.notify('deposit_asked', ['i_have_paid', 'try_elsewhere'], quote);
      if (paid) s.actions.push({ type: 'hand_to_desk', reason: 'the venue changed the deposit after the organiser marked it paid' });
      return result(s, b, 'deposit_info');
    }
    s.notify('reply_noted', ['i_have_paid', 'try_elsewhere'], quote);
    return result(s, b, 'deposit_info');
  }

  // The open request: sent, delivered, read, waiting, followed_up, clarifying, needs_info, no_reply.
  s.b.venueAnswered = true;
  s.cancel(['reply_window', 'final_window', 'keep_waiting', 'not_delivered', 'clarify']);
  switch (answer) {
    case 'YES':
      if (b.intent === 'hold') {
        // A yes to a hold holds the table; it is confirmed only at the lock (plan/12 2.3).
        s.holdNow();
        return result(s, b, 'held');
      }
      s.confirm('venue', b.details.slot, b.details.partySize);
      return result(s, b, 'confirmed');
    case 'NO':
      return declineFromVenue(s, b, quote);
    case 'OTHER_TIME':
      return counterFromVenue(s, b, r, quote);
    case 'DEPOSIT': {
      // No amount read: null, so the screen asks the organiser to check the venue's words, never "KSh 0".
      s.b.deposit = { amountMinor: readAmount(r), currency: r.deposit?.currency ?? 'KES', paidByUser: false };
      // Decision 37: Plansy does not handle this payment; the organiser pays the venue directly.
      s.notify('deposit_asked', ['i_have_paid', 'try_elsewhere'], quote);
      return result(s, b, 'deposit_info');
    }
    case 'NEEDS_INFO': {
      const asks = r.asks ?? ['other'];
      const answerable = asks.length > 0 && asks.every((a) => (ANSWERABLE_FIELDS as readonly string[]).includes(a));
      if (answerable && b.infoRounds < LIMITS.maxInfoRounds && b.state !== 'needs_info') {
        s.b.infoRounds += 1;
        if (s.send('answer', b.approvalId, requestCover(b))) {
          s.ensureReplyWindow();
          return result(s, b, 'waiting');
        }
        s.actions.push({ type: 'hand_to_desk', reason: 'could not answer the venue' });
        return result(s, b, 'human_review');
      }
      s.notify('venue_question', ['reply'], quote);
      return result(s, b, 'needs_info');
    }
    case 'YES_UNSURE':
    case 'UNCLEAR': {
      if (b.unclearCount >= 1 || b.state === 'clarifying') {
        s.b.unclearCount += 1;
        s.actions.push({ type: 'hand_to_desk', reason: 'second unclear reply' });
        // Outside desk hours nobody reads it soon: show the venue's words and offer the organiser a way to act.
        if (inDeskHours(now, b.utcOffsetMinutes, cfg.deskHours)) s.notify('checking', [], quote);
        else s.notify('clarify_unanswered', ['call_yourself', 'replan'], quote);
        return result(s, b, 'human_review');
      }
      s.b.unclearCount = 1;
      if (!s.send('clarify', b.approvalId, requestCover(b))) {
        s.actions.push({ type: 'hand_to_desk', reason: 'could not send the one-word confirmation' });
        return result(s, b, 'human_review');
      }
      s.schedule('clarify', s.at(LIMITS.clarifyMin * MINUTE_MS));
      return result(s, b, 'clarifying');
    }
  }
}

function readAmount(r: VenueReply): number | null {
  const a = r.deposit?.amountMinor;
  return typeof a === 'number' && Number.isFinite(a) && a > 0 ? a : null;
}

/**
 * A venue reply after confirmation (8.6). With a change, size note or running-late note open, the reply answers that
 * message and nothing else. With nothing open, only a clear no (a button, or 0.90 or more) cancels the table.
 */
function onReplyConfirmed(s: Step, b: Booking, r: VenueReply, answer: VenueAnswer, quote: { quoteMessageId: string }): StepResult {
  const a = s.closeAsk(false);
  if (a) {
    if (answer === 'NO') {
      if (a.kind === 'running_late') {
        s.notify('late_refused', ['call_yourself'], quote);
        s.actions.push({ type: 'hand_to_desk', reason: 'the venue said no to the running-late note' });
      } else {
        // Change or size note refused: the table stands as it was before it.
        s.b.confirmed = { ...s.b.confirmed!, partySize: a.prevSize };
        s.b.tappedPartySize = a.prevTapped;
        s.notify(a.kind === 'change' ? 'change_answered' : 'size_note_refused', ['reply', 'call_yourself'], quote);
      }
      return result(s, b, 'confirmed');
    }
    if (answer === 'YES') {
      if (a.kind === 'change') {
        s.b.confirmed = { ...s.b.confirmed!, slot: a.slot, partySize: a.partySize };
        s.cancel(['complete']);
        s.schedule('complete', new Date(new Date(a.slot).getTime() + LIMITS.completeAfterMs).toISOString());
      }
      s.notify('change_answered', [], quote);
      return result(s, b, 'confirmed');
    }
    // Not a clear yes or no: an open change is not applied; the desk reads the words.
    if (a.kind === 'change') {
      s.b.tappedPartySize = a.prevTapped;
      s.notify('change_unanswered', ['call_yourself'], quote);
    } else {
      s.notify('reply_noted', ['reply'], quote);
    }
    s.actions.push({ type: 'hand_to_desk', reason: `an unclear venue reply to the ${a.kind.replace('_', ' ')}` });
    return result(s, b, 'confirmed');
  }
  if (answer === 'NO') {
    if (r.button || r.confidence >= LIMITS.confirmConfidence) {
      s.cancel('all');
      s.notify('venue_cancelled', ['replan'], quote);
      s.actions.push({ type: 'replan', reason: 'venue cancelled a confirmed table' });
      s.depositPaidNotice();
      return result(s, b, 'cancelled_by_venue');
    }
    s.notify('reply_noted', ['reply', 'call_yourself'], quote);
    s.actions.push({ type: 'hand_to_desk', reason: 'a less sure no after confirmation' });
    return result(s, b, 'confirmed');
  }
  s.notify('reply_noted', ['reply'], quote);
  return result(s, b, 'confirmed');
}

/**
 * A venue reply on a held table (plan/12 2.3). Only K7 ends a hold, so a reply moves it in two cases: a clear yes
 * after the confirm went out (it proves delivery), and a clear no (the venue no longer holds the table).
 */
function onReplyHeld(s: Step, b: Booking, r: VenueReply, answer: VenueAnswer, quote: { quoteMessageId: string }): StepResult {
  const h = b.hold!;
  if (answer === 'YES' && h.confirmKey) {
    s.dropSend(h.confirmKey);
    s.confirm('venue', b.details.slot, b.details.partySize);
    return result(s, b, 'confirmed');
  }
  if (answer === 'NO' && (r.button || r.confidence >= LIMITS.confirmConfidence)) {
    if (h.confirmKey) s.dropSend(h.confirmKey);
    return declineFromVenue(s, b, quote);
  }
  if (answer === 'DEPOSIT') {
    // Decision 37: Plansy moves no money. The ask is shown; "Deposit paid" is the organiser's tap.
    const paid = b.deposit?.paidByUser ?? false;
    s.b.deposit = { amountMinor: readAmount(r), currency: r.deposit?.currency ?? b.deposit?.currency ?? 'KES', paidByUser: paid };
    s.notify('deposit_asked', ['i_have_paid'], quote);
    if (paid) s.actions.push({ type: 'hand_to_desk', reason: 'the venue asked for a deposit again after the organiser marked it paid' });
    return result(s, b, 'held');
  }
  s.notify('reply_noted', [], quote);
  // A plain yes repeats the hold. Anything else (a less sure no, another time, a question) needs a person.
  if (answer !== 'YES') s.actions.push({ type: 'hand_to_desk', reason: 'a venue reply on a held table that is not a clear yes or no' });
  return result(s, b, 'held');
}

function declineFromVenue(s: Step, b: Booking, quote: { quoteMessageId: string }): StepResult {
  s.b.venueAnswered = true;
  s.cancel('all');
  s.actions.push({ type: 'replan', reason: 'venue said no' });
  s.notify('declined', ['replan'], quote);
  s.depositPaidNotice();
  return result(s, b, 'declined');
}

function counterFromVenue(s: Step, b: Booking, r: VenueReply, quote: { quoteMessageId: string }): StepResult {
  s.b.venueAnswered = true;
  const hold = counterHoldMinutes(r.offer!.holdMinutes);
  s.b.counter = { slot: r.offer!.slot, partySize: r.offer!.partySize ?? b.details.partySize, holdMinutes: hold, expiresAt: s.at(hold * MINUTE_MS), acceptKey: null };
  s.cancel(['reply_window', 'final_window', 'keep_waiting', 'not_delivered', 'clarify', 'counter_reminder', 'counter_expiry']);
  s.schedule('counter_reminder', s.at(LIMITS.counterReminderMin * MINUTE_MS));
  s.schedule('counter_expiry', s.at(hold * MINUTE_MS));
  s.notify('counter_offer', ['accept', 'try_elsewhere'], quote);
  return result(s, b, 'counter_offered');
}

/** Every transition's target in the order of 8.2, for the DESIGN quote table and the tests. */
export function transitionsFrom(state: BookingState): Transition[] {
  return TRANSITIONS.filter((t) => t.from.includes(state));
}
