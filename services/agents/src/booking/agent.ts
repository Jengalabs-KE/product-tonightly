/**
 * Booking agent (doc 07, section 4) as a state machine with mocked tools.
 *
 *   draft ─prepare─▶ awaiting_tap ─tap─▶ sending ─▶ waiting_reply ─yes─▶ confirmed
 *     │                  │               │ └retry x3─▶ send_failed
 *     │                  │ (partner)     │  ├─timer─▶ followed_up ─timer─▶ stalled
 *     │                  ▼               │  ├─unsure─▶ confirming
 *     │               confirmed / counter│  ├─counter─▶ counter_offer ─organiser tap─▶ confirming
 *     │                                  │  │                └─15 min hold─▶ stalled
 *     │                                  │  ├─deposit─▶ deposit_requested ─"I've paid" tap─▶ confirming
 *     ├─▶ handoff_link (not opted in)   │  ├─no/full─▶ alternatives ─tap─▶ sending (next venue)
 *     ├─▶ call_yourself (phone only,    │  │                         └─tap─▶ waitlisted
 *     │    or under 2 hours to go)      │  └─stop─▶ venue_stopped
 *     ├─▶ walk_in                        └─hard stop (2h before)─▶ expired
 *     └─▶ human_help (4th attempt for the plan)
 *
 * Rules kept here (plan 03, section 8):
 * - No booking request, change, cancel, counter-offer acceptance or payment without the right person's tap,
 *   and the tap must match the details the person saw (time, window, size, venue, amount, till).
 * - A counter-offer is always the organiser's tap, even inside the approved window.
 * - Follow-ups inside the approved request (the one follow-up, answers from the approved details) need no new tap.
 * - Only venues that opted in get WhatsApp messages; others get a wa.me link the user sends themselves.
 * - WhatsApp is only offered 2 hours or more before the booking.
 * - Every message says it comes from an AI assistant. Max 6 messages per booking; 3 attempts per plan.
 * - Each outbound message has an idempotency key; inbound replies are de-duplicated by message ID.
 * - "Confirmed" only on a venue's clear yes (confidence at least 0.9) or a partner system success.
 * - A confirmed table stands until the venue agrees to a change. A "no" to the change leaves it as it was.
 *   Silence or an unclear answer keeps the change open (the organiser is told once), so a late yes still
 *   applies it. While one is open nothing else is sent that a "yes" could be mistaken to answer.
 * - A cancel the venue did not get is said so, and can be sent again with a new tap.
 * - A waitlist table is confirmed only on a plain "confirmed" about the table; "yes", "booked" or
 *   "confirmed on the list" do not count, and the organiser is told what the venue said. A message that
 *   did not go out never puts the guest on a waitlist. A silent waitlist expires at the hard stop.
 * - The plan's group is told when the table is booked, cancelled or not available.
 * - At MVP Plansy moves no deposit money: the organiser pays the venue and taps "I've paid".
 *   The STK push path exists for the sandbox only (`payments: 'sandbox'`).
 * - Every step is written to the audit log.
 */
import type { AuditLog, Actor } from '../audit/log.js';
import { areaWithNeighbours } from '../fixtures/areas.js';
import type { ApprovalScope, TapAction, TapVerifier } from '../guardrails/approval.js';
import { CostLedger } from '../guardrails/cost.js';
import { checkPlace } from '../guardrails/hard-limits.js';
import type { ModelCallCap } from '../model/call-cap.js';
import type { ModelProvider } from '../model/provider.js';
import type { ToolFailure, Tools, WhatsAppMessage } from '../tools/interfaces.js';
import type { HardLimits, Place } from '../types.js';
import { NAIROBI, addMinutes, fromLocal, localDayKey, localParts, type CityTime, type Clock, HOUR } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';
import { formatKes } from '../util/text.js';
import { fmtLocal } from '../finder/format.js';
import { placeOpenIn } from '../finder/router.js';
import { confirmsTable, readReply, type VenueReply } from './reply.js';

export type BookingState =
  | 'draft'
  | 'awaiting_tap'
  | 'sending'
  | 'send_failed'
  | 'handoff_link'
  | 'call_yourself'
  | 'walk_in'
  | 'waiting_reply'
  | 'followed_up'
  | 'stalled'
  | 'confirming'
  | 'counter_offer'
  | 'deposit_requested'
  | 'awaiting_payment'
  | 'alternatives'
  | 'waitlisted'
  | 'confirmed'
  | 'human_help'
  | 'venue_stopped'
  | 'expired'
  | 'cancelled';

const TERMINAL: BookingState[] = ['handoff_link', 'call_yourself', 'walk_in', 'human_help', 'venue_stopped', 'expired', 'cancelled', 'send_failed'];
const OPEN_REQUEST: BookingState[] = ['waiting_reply', 'followed_up', 'stalled', 'confirming'];

/** Allowed moves. Anything else is a bug and throws. */
const ALLOWED: Record<BookingState, BookingState[]> = {
  draft: ['awaiting_tap', 'handoff_link', 'call_yourself', 'walk_in', 'human_help'],
  awaiting_tap: ['sending', 'call_yourself', 'confirmed', 'counter_offer', 'alternatives', 'cancelled', 'human_help'],
  sending: ['waiting_reply', 'send_failed', 'expired', 'cancelled', 'human_help'],
  send_failed: [],
  handoff_link: [],
  call_yourself: [],
  walk_in: [],
  waiting_reply: ['waiting_reply', 'followed_up', 'stalled', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  followed_up: ['waiting_reply', 'stalled', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  stalled: ['waiting_reply', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  confirming: ['confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  counter_offer: ['confirming', 'confirmed', 'stalled', 'alternatives', 'expired', 'cancelled', 'human_help'],
  deposit_requested: ['awaiting_payment', 'confirming', 'alternatives', 'expired', 'cancelled', 'human_help'],
  awaiting_payment: ['confirming', 'deposit_requested', 'expired', 'cancelled', 'human_help'],
  alternatives: ['sending', 'call_yourself', 'confirmed', 'counter_offer', 'waitlisted', 'human_help', 'expired', 'cancelled'],
  waitlisted: ['confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'human_help', 'expired', 'cancelled'],
  confirmed: ['confirmed', 'confirming', 'counter_offer', 'deposit_requested', 'cancelled', 'human_help'],
  human_help: [],
  venue_stopped: [],
  expired: [],
  cancelled: [],
};

export const BOOKING_LIMITS = {
  maxMessagesPerBooking: 6,
  maxAttemptsPerPlan: 3,
  followUpMinutesPeak: 20,
  followUpMinutesOffPeak: 30,
  stallMinutes: 45,
  hardStopHoursBefore: 2,
  /** WhatsApp is only offered this long before the booking (plan 03, 8.1). */
  minHoursBeforeToOffer: 2,
  confirmConfidence: 0.9,
  counterHoldMinutes: 15,
  counterReminderMinutes: 10,
  /** Retries after a temporary send failure: 10 s, 60 s, 5 min (plan 03, 8.4). */
  retryDelaysSeconds: [10, 60, 300],
  /** Per deposit at V1 launch (plan 03, D10). Sandbox only for now. */
  depositMaxKes: 20_000,
};

export interface BookingRequest {
  planId?: string;
  organiserId: string;
  venueId: string;
  /** Preferred start and the window the organiser said works. */
  start: string;
  windowFrom: string;
  windowTo: string;
  partySize: number;
  /** First name only; it is what the venue writes in its book. */
  guestFirstName: string;
  /** The group's merged hard limits, so alternatives never break them (plan 03, G3). */
  limits?: HardLimits;
}

export interface Booking {
  id: string;
  request: BookingRequest;
  venue: { id: string; name: string; area: string; route: 'whatsapp' | 'partner' | 'link' | 'phone' | 'walk_in'; ref?: string };
  state: BookingState;
  attempt: number;
  messagesSent: number;
  unclearReplies: number;
  counter?: { start: string };
  /** A change sent to the venue and not yet agreed. `request` stays what the venue last agreed. */
  pendingChange?: { partySize: number; start: string };
  /** The venue's last unclear words about an open change. */
  changeWords?: string;
  /** The venue turned a change down: later replies are passed on, and never take the agreed table away. */
  changeClosed?: boolean;
  /** A cancel message that did not reach the venue; a new cancel tap sends it again. */
  venueNotTold?: string;
  /** The last news the group got, so it is not repeated. */
  groupNews?: string;
  deposit?: { amountKes: number; payeeTill?: string; refundRule?: string; payerId?: string; checkoutRequestId?: string };
  alternatives: string[]; // place ids
  triedVenues: string[];
  reference?: string;
  /** What the user sees for link and call routes. */
  handoff?: { url?: string; script: string };
  /** The tap that allowed the current request; retries go out under it. */
  approvalId?: string;
  sendRetries: number;
  timers: { kind: TimerKind; at: string }[];
  cost: CostLedger;
}

type TimerKind = 'follow_up' | 'stall' | 'hard_stop' | 'retry_send' | 'counter_reminder' | 'counter_release';

export type BookingEvent =
  | { type: 'user_tap'; approvalId: string }
  /** `messageId` is WhatsApp's inbound message ID; the gateway must pass it so repeats are dropped. */
  | { type: 'venue_reply'; text: string; messageId?: string }
  | { type: 'accept_counter'; approvalId: string }
  | { type: 'decline_counter' }
  | { type: 'pick_alternative'; venueId: string; approvalId: string }
  | { type: 'join_waitlist'; approvalId: string }
  | { type: 'pay_deposit'; payerId: string; payerRef: string; approvalId: string }
  /** The organiser paid the venue directly and tapped "I've paid". Moves no money. */
  | { type: 'deposit_paid_self'; approvalId: string }
  | { type: 'payment_result'; ok: boolean }
  | { type: 'cancel'; approvalId: string }
  | { type: 'change'; approvalId: string; partySize?: number; start?: string };

export class BookingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingError';
  }
}

export interface BookingDeps {
  tools: Tools;
  taps: TapVerifier;
  audit: AuditLog;
  clock: Clock;
  ids: IdMaker;
  model: ModelProvider;
  tz?: CityTime;
  /**
   * 'off' (default, MVP): Plansy moves no deposit money; the organiser pays the venue directly.
   * 'sandbox': the STK push path, for the Daraja sandbox build (B23) only.
   */
  payments?: 'off' | 'sandbox';
  /** A daily limit on model reads of venue replies per organiser. Over it, a reply the rules cannot read is "unclear". */
  cap?: ModelCallCap;
  /** Tells the plan's group what happened to the booking. */
  group?: { tell(bookingId: string, text: string): Promise<void> };
}

export class BookingAgent {
  private bookings = new Map<string, Booking>();
  private attemptsByPlan = new Map<string, number>();
  private seenInbound = new Set<string>();
  private readonly tz: CityTime;
  private readonly payments: 'off' | 'sandbox';

  constructor(private readonly d: BookingDeps) {
    this.tz = d.tz ?? NAIROBI;
    this.payments = d.payments ?? 'off';
  }

  /**
   * The details the person's sheet shows for a tap. The app issues the approval
   * with exactly this scope; the agent checks it again when the tap is used, so
   * an approval for other details (or details that changed since) is refused.
   */
  approvalScope(id: string, action: TapAction, extra: { venueId?: string; partySize?: number; start?: string } = {}): ApprovalScope {
    const b = this.get(id);
    const r = b.request;
    switch (action) {
      case 'send_booking_request':
        return { venueId: extra.venueId ?? b.venue.id, start: r.start, windowFrom: r.windowFrom, windowTo: r.windowTo, partySize: r.partySize, guestFirstName: r.guestFirstName };
      case 'accept_counter_offer':
        if (!b.counter) throw new BookingError('No counter-offer to accept');
        return { venueId: b.venue.id, start: b.counter.start, partySize: r.partySize };
      case 'change_booking':
        return { venueId: b.venue.id, partySize: extra.partySize ?? r.partySize, start: extra.start ?? r.start };
      case 'cancel_booking':
        return { venueId: b.venue.id };
      case 'join_waitlist':
        return { venueId: b.venue.id, partySize: r.partySize, start: r.start };
      case 'pay':
        if (!b.deposit) throw new BookingError('No deposit to pay');
        return { amountKes: b.deposit.amountKes, payeeTill: b.deposit.payeeTill ?? '' };
      case 'report_paid':
        if (!b.deposit) throw new BookingError('No deposit to report');
        return { amountKes: b.deposit.amountKes };
      default:
        throw new BookingError(`No booking tap for "${action}"`);
    }
  }

  private consume(b: Booking, action: TapAction, approvalId: string, userId = b.request.organiserId, extra?: { venueId?: string; partySize?: number; start?: string }) {
    try {
      return this.d.taps.consume({ approvalId, userId, action, subjectId: b.id, expect: this.approvalScope(b.id, action, extra) });
    } catch (e) {
      this.log(b, 'system', 'booking.refused', { action, reason: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  get(id: string): Booking {
    const b = this.bookings.get(id);
    if (!b) throw new BookingError(`No booking ${id}`);
    return b;
  }

  /** Builds the request and picks the route. Sends nothing. */
  async create(req: BookingRequest): Promise<Booking> {
    const place = await this.d.tools.places.get(req.venueId);
    if (!place) throw new BookingError(`Unknown venue ${req.venueId}`);
    const b: Booking = {
      id: this.d.ids.next('bk'),
      request: req,
      venue: this.venueRoute(place),
      state: 'draft',
      attempt: 1,
      messagesSent: 0,
      unclearReplies: 0,
      alternatives: [],
      triedVenues: [place.id],
      sendRetries: 0,
      timers: [],
      cost: new CostLedger(),
    };
    this.bookings.set(b.id, b);
    this.log(b, 'agent', 'booking.created', { venue: place.name, partySize: req.partySize, start: req.start, route: b.venue.route });
    if (!this.bumpAttempt(b)) {
      await this.toHuman(b, `more than ${BOOKING_LIMITS.maxAttemptsPerPlan} booking attempts for this plan`);
      return b;
    }
    await this.prepare(b, place);
    return b;
  }

  private venueRoute(p: Place): Booking['venue'] {
    const base = { id: p.id, name: p.name, area: p.area };
    const bm = p.booking;
    if (bm.kind === 'partner') return { ...base, route: 'partner', ref: bm.venueRef };
    if (bm.kind === 'whatsapp') return { ...base, route: bm.optedIn ? 'whatsapp' : 'link', ref: bm.venueRef };
    if (bm.kind === 'phone') return { ...base, route: 'phone', ref: bm.venueRef };
    return { ...base, route: 'walk_in' };
  }

  private async prepare(b: Booking, place: Place): Promise<void> {
    switch (b.venue.route) {
      case 'whatsapp':
        if (this.tooLateForWhatsApp(b)) return this.callYourself(b, `under ${BOOKING_LIMITS.minHoursBeforeToOffer} hours before the booking`);
        if (await this.d.tools.whatsapp.canMessage(b.venue.ref!)) return this.go(b, 'awaiting_tap', 'agent', { needs: 'organiser tap: Send request' });
        // Opted in once, but said stop since: fall back to the user's own WhatsApp.
        b.venue.route = 'link';
        return this.prepare(b, place);
      case 'partner':
        return this.go(b, 'awaiting_tap', 'agent', { needs: 'organiser tap: Book' });
      case 'link':
        b.handoff = { url: this.d.tools.whatsapp.deepLink(b.venue.ref!, this.userWrittenText(b)), script: this.userWrittenText(b) };
        return this.go(b, 'handoff_link', 'agent', { reason: 'venue has not opted in to messages from Plansy' });
      case 'phone':
        return this.callYourself(b, 'phone-only venue');
      default:
        b.handoff = { script: 'No booking needed. Usually a short wait on busy nights.' };
        return this.go(b, 'walk_in', 'agent', {});
    }
  }

  async handle(id: string, ev: BookingEvent): Promise<Booking> {
    const b = await this.dispatch(this.get(id), ev);
    await this.tellGroup(b);
    return b;
  }

  private async dispatch(b: Booking, ev: BookingEvent): Promise<Booking> {
    switch (ev.type) {
      case 'user_tap':
        return this.onTap(b, ev.approvalId);
      case 'venue_reply':
        return this.onReply(b, ev.text, ev.messageId);
      case 'accept_counter':
        return this.onAcceptCounter(b, ev.approvalId);
      case 'decline_counter':
        this.need(b, ['counter_offer']);
        await this.offerAlternatives(b, 'organiser declined the other time');
        return b;
      case 'pick_alternative':
        return this.onPickAlternative(b, ev.venueId, ev.approvalId);
      case 'join_waitlist':
        return this.onJoinWaitlist(b, ev.approvalId);
      case 'pay_deposit':
        return this.onPayDeposit(b, ev.payerId, ev.payerRef, ev.approvalId);
      case 'deposit_paid_self':
        return this.onDepositPaidSelf(b, ev.approvalId);
      case 'payment_result':
        return this.onPaymentResult(b, ev.ok);
      case 'cancel':
        return this.onCancel(b, ev.approvalId);
      case 'change':
        return this.onChange(b, ev);
    }
  }

  /**
   * A follow-up inside an existing booking (for example "we are now 5").
   * The plan manager only calls this after the organiser's tap. A `change` of party size to an
   * agreed table is held open like any change: the table stands until the venue says yes.
   */
  async followUp(id: string, text: string, change?: { partySize: number }): Promise<boolean> {
    const b = this.get(id);
    this.need(b, ['waiting_reply', 'followed_up', 'confirming', 'confirmed']);
    // A full message cap must not take an agreed table away: nothing is sent and the caller is told.
    // Any other message now could draw a "yes" that would be read as agreeing to the open change.
    if (b.pendingChange) return false;
    const agreed = b.state === 'confirmed';
    if (agreed && this.capped(b)) return false;
    if (!(await this.sendService(b, text))) return false;
    if (!change) return true;
    if (!agreed) {
      b.request = { ...b.request, ...change };
      return true;
    }
    this.awaitChange(b, { partySize: change.partySize, start: b.request.start });
    return true;
  }

  /** The party size the booking holds now: a change counts only once the venue agrees. */
  bookedPartySize(id: string): number | undefined {
    return this.bookings.get(id)?.request.partySize;
  }

  /** Fires timers that are due. Call on a schedule (every minute in production). */
  async tick(): Promise<void> {
    const now = this.d.clock.now().getTime();
    for (const b of this.bookings.values()) {
      const due = b.timers.filter((t) => new Date(t.at).getTime() <= now);
      if (!due.length) continue;
      b.timers = b.timers.filter((t) => new Date(t.at).getTime() > now);
      // Hard stop wins over everything else.
      const order = ['hard_stop', 'retry_send', 'counter_release', 'counter_reminder', 'stall', 'follow_up'] as const;
      for (const kind of order) {
        if (!due.some((t) => t.kind === kind)) continue;
        if (kind === 'hard_stop' && !['confirmed', ...TERMINAL].includes(b.state)) {
          const waited = b.state === 'waitlisted';
          b.timers = [];
          this.go(b, 'expired', 'system', { reason: `no confirmation ${BOOKING_LIMITS.hardStopHoursBefore}h before the booking` });
          const news = waited
            ? `No table has opened on the waitlist at ${b.venue.name}. You do not have a booking there. Want to try somewhere else?`
            : `${b.venue.name} did not confirm in time. Want to try somewhere else?`;
          await this.tellOrganiser(b, news, ['Re-plan', 'Call them yourself']);
          break;
        }
        if (kind === 'retry_send' && b.state === 'sending') {
          await this.attemptRequest(b);
        }
        if (kind === 'counter_release' && b.state === 'counter_offer') {
          await this.sendService(b, `Sorry, the guest could not confirm ${fmtLocal(b.counter!.start, this.tz)} in time. Please release it. Thank you.`, { overCap: true });
          b.timers = b.timers.filter((t) => t.kind === 'hard_stop');
          this.go(b, 'stalled', 'system', { reason: `counter-offer not accepted within ${BOOKING_LIMITS.counterHoldMinutes} min` });
          await this.tellOrganiser(b, `The other time at ${b.venue.name} was released.`, ['Call them yourself', 'Message the venue', 'Re-plan']);
        }
        if (kind === 'counter_reminder' && b.state === 'counter_offer') {
          await this.tellOrganiser(b, `${b.venue.name} is still holding ${fmtLocal(b.counter!.start, this.tz)} for you. Accept?`, ['Accept', 'Try elsewhere']);
        }
        if (kind === 'stall' && b.pendingChange) {
          await this.holdChange(b);
        } else if (kind === 'stall' && OPEN_REQUEST.includes(b.state)) {
          this.go(b, 'stalled', 'system', { reason: `no reply after ${BOOKING_LIMITS.stallMinutes} min` });
          await this.tellOrganiser(b, `${b.venue.name} hasn't replied yet.`, ['Call them yourself', 'Re-plan', 'Keep waiting']);
        }
        if (kind === 'follow_up' && b.state === 'waiting_reply') {
          // Inside the approved request, so no new tap is needed.
          const sent = await this.sendTemplate(b, 'booking_follow_up_v1', { ...this.templateParams(b) });
          if (sent) this.go(b, 'followed_up', 'agent', { reason: 'no reply yet; one follow-up' });
        }
      }
      await this.tellGroup(b);
    }
  }

  // ---------- event handlers ----------

  private async onTap(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['awaiting_tap']);
    const a = this.consume(b, 'send_booking_request', approvalId);
    this.log(b, 'user', 'booking.approved', { approvalId: a.id, scope: a.scope });
    if (b.venue.route === 'partner') return this.bookWithPartner(b, approvalId);
    if (this.tooLateForWhatsApp(b)) {
      this.callYourself(b, `under ${BOOKING_LIMITS.minHoursBeforeToOffer} hours before the booking`);
      await this.tellOrganiser(b, `It is too close to the time to message ${b.venue.name}. Call them, or walk in.`, ['Call them yourself', 'Re-plan']);
      return b;
    }
    await this.sendRequest(b, approvalId);
    return b;
  }

  private async bookWithPartner(b: Booking, approvalId: string): Promise<Booking> {
    const slots = await this.d.tools.availability.slots({ venueRef: b.venue.ref!, from: b.request.windowFrom, to: b.request.windowTo, partySize: b.request.partySize });
    const want = new Date(b.request.start).getTime();
    const best = [...slots.data].sort((x, y) => Math.abs(new Date(x.start).getTime() - want) - Math.abs(new Date(y.start).getTime() - want))[0];
    if (best) {
      const res = await this.d.tools.availability.book({ venueRef: b.venue.ref!, slot: best, guestFirstName: b.request.guestFirstName, approvalId });
      if (res.data.ok) {
        b.reference = res.data.reference;
        b.request = { ...b.request, start: best.start };
        this.go(b, 'confirmed', 'venue', { via: 'partner', reference: b.reference, start: best.start });
        await this.tellOrganiser(b, `Booked: ${b.venue.name}, ${fmtLocal(best.start, this.tz)}, ${b.request.partySize} people.`, ['Add to calendar']);
        return b;
      }
    }
    // No slot in the window: look a little wider and offer the nearest time.
    const wider = await this.d.tools.availability.slots({
      venueRef: b.venue.ref!,
      from: addMinutes(new Date(b.request.windowFrom), -120).toISOString(),
      to: addMinutes(new Date(b.request.windowTo), 120).toISOString(),
      partySize: b.request.partySize,
    });
    const nearest = [...wider.data].sort((x, y) => Math.abs(new Date(x.start).getTime() - want) - Math.abs(new Date(y.start).getTime() - want))[0];
    if (nearest) {
      await this.offerCounter(b, nearest.start, `${b.venue.name} has no table in your window. Nearest: ${fmtLocal(nearest.start, this.tz)}. Take it?`, { via: 'partner' });
      return b;
    }
    await this.offerAlternatives(b, 'no partner slots');
    return b;
  }

  private async onReply(b: Booking, text: string, messageId?: string): Promise<Booking> {
    if (messageId) {
      const k = `${b.id}|${messageId}`;
      if (this.seenInbound.has(k)) {
        this.log(b, 'venue', 'booking.reply_duplicate', { messageId });
        return b;
      }
    }
    const seenKey = messageId ? `${b.id}|${messageId}` : undefined;
    // Marked at once, so a copy delivered while this one is being read is dropped as a duplicate.
    if (seenKey) this.seenInbound.add(seenKey);
    if (!OPEN_REQUEST.includes(b.state) && b.state !== 'confirmed' && b.state !== 'waitlisted') {
      this.log(b, 'venue', 'booking.reply_ignored', { state: b.state, text });
      return b;
    }
    // A plain "confirmed" on a waitlist is decided by the words alone; no model is asked.
    if (b.state === 'waitlisted' && confirmsTable(text, b.request.partySize)) {
      this.log(b, 'venue', 'booking.reply', { text, kind: 'yes', confidence: 1, by: 'rules' });
      await this.confirm(b, 'a table opened from the waitlist', true);
      return b;
    }
    let read: Awaited<ReturnType<typeof readReply>>;
    try {
      read = await readReply(this.d.model, text, this.modelSummary(b), {
        // The guest's name is held by the code: it is in no prompt, not even when the venue repeats it.
        names: [b.request.guestFirstName],
        mayCallModel: () => !this.d.cap || this.d.cap.take(b.request.organiserId, 'booking.read_reply'),
      });
    } catch (e) {
      // The read failed (for example the model host was down): un-mark it, so the gateway's retry is read.
      if (seenKey) this.seenInbound.delete(seenKey);
      throw e;
    }
    const { reply, response, by } = read;
    if (response) b.cost.add('model:booking.read_reply', response.costUsd);
    this.log(b, 'venue', 'booking.reply', { text, kind: reply.kind, confidence: reply.confidence, by });
    // Nobody has read all of it, so it may be a stop: a person looks, and nothing is written back.
    if (read.unread && OPEN_REQUEST.includes(b.state) && !b.pendingChange) {
      b.unclearReplies++;
      await this.toHuman(b, 'a reply nobody could read');
    } else if (read.unread && b.pendingChange) {
      await this.tellOrganiser(b, `${b.venue.name} replied: "${quote(text)}". I can't tell what it means for the change. ${this.stillStands(b)}`, ['Call them yourself']);
    } else await this.applyReply(b, reply, text);
    return b;
  }

  private async applyReply(b: Booking, r: VenueReply, text: string): Promise<void> {
    const sure = r.confidence >= BOOKING_LIMITS.confirmConfidence;
    if (b.pendingChange) return this.applyChangeReply(b, r, text);
    const vague = r.kind === 'unclear' || (r.kind === 'counter' && !r.time);
    if (b.state === 'waitlisted') {
      // The first answer may only mean "you are on the list", so no reading of it books a table here.
      if (vague || r.kind === 'yes' || r.kind === 'waitlist') {
        return this.tellOrganiser(b, `${b.venue.name} replied: "${quote(text)}". I can't tell that a table is yours, so you are not booked yet. You are still on the waitlist.`, ['Call them yourself']);
      }
    }
    if (b.state === 'confirmed' && r.kind !== 'stop' && (vague || (b.changeClosed && r.kind !== 'question'))) {
      return this.tellOrganiser(b, `${b.venue.name} replied: "${quote(text)}". I have not changed anything. ${this.stillStands(b)}`, ['Call them yourself']);
    }
    switch (r.kind) {
      case 'stop':
        await this.venueSaidStop(b);
        return;
      case 'yes':
        if (b.state === 'confirmed') return void this.log(b, 'venue', 'booking.reply_noted', { reason: 'yes again after confirmation' });
        if (sure) return this.confirm(b, 'venue said yes');
        return this.askToConfirm(b);
      case 'no':
      case 'full':
        if (b.state === 'confirmed') {
          // A "no" after a yes: treat as the venue cancelling.
          this.go(b, 'confirming', 'venue', { reason: 'venue went back on a confirmed booking' });
        }
        return this.offerAlternatives(b, r.kind === 'full' ? 'venue is full' : 'venue said no');
      case 'counter': {
        if (!r.time) return this.askToConfirm(b);
        // Always the organiser's tap, even inside the approved window (plan 03, 8.5).
        const start = this.onSameDay(b.request.start, r.time);
        await this.offerCounter(b, start, `${b.venue.name} can do ${fmtLocal(start, this.tz)} instead. Accept?`, { via: 'whatsapp' });
        return;
      }
      case 'deposit': {
        if (!r.amountKes) return this.toHuman(b, 'deposit asked for without a clear amount');
        b.deposit = { amountKes: r.amountKes, payeeTill: r.payeeTill, refundRule: r.refundRule };
        if (this.payments === 'sandbox' && r.amountKes > BOOKING_LIMITS.depositMaxKes) {
          return this.toHuman(b, `deposit over ${formatKes(BOOKING_LIMITS.depositMaxKes)}`);
        }
        b.timers = b.timers.filter((t) => t.kind === 'hard_stop');
        this.go(b, 'deposit_requested', 'venue', { amountKes: r.amountKes, payeeTill: r.payeeTill ?? 'not given', refundRule: r.refundRule ?? 'not given' });
        const ask =
          `${b.venue.name} asks for a ${formatKes(r.amountKes)} deposit` +
          `${r.payeeTill ? ` to their till ${r.payeeTill}` : ''}. Refund rule: ${r.refundRule ?? 'not stated, ask before paying'}.`;
        if (this.payments === 'off') {
          await this.tellOrganiser(
            b,
            `${ask} Plansy does not handle this payment yet: pay the venue directly as they ask, then tap "I've paid". You are booked only when the venue confirms.`,
            ["I've paid", 'Try elsewhere'],
          );
        } else {
          await this.tellOrganiser(b, ask, ['Pay deposit', 'Try elsewhere']);
        }
        return;
      }
      case 'question':
        if (r.asks === 'name') return void (await this.sendService(b, `The name is ${b.request.guestFirstName}.`));
        if (r.asks === 'party_size') return void (await this.sendService(b, `We are ${b.request.partySize} people.`));
        if (r.asks === 'time') return void (await this.sendService(b, `${fmtLocal(b.request.start, this.tz)}; anytime ${this.windowText(b)} works.`));
        await this.tellOrganiser(b, `${b.venue.name} asked something I can't answer for you. Open the chat to reply.`, ['Open chat']);
        return;
      case 'waitlist':
        b.alternatives = await this.findAlternatives(b);
        this.go(b, 'alternatives', 'venue', { reason: 'venue offers a waitlist', alternatives: b.alternatives.join(',') });
        await this.tellOrganiser(b, `${b.venue.name} is full but offers a waitlist.`, ['Join waitlist', ...(await this.altNames(b))]);
        return;
      default:
        b.unclearReplies++;
        if (b.unclearReplies >= 2) return this.toHuman(b, 'two unclear replies');
        return this.askToConfirm(b);
    }
  }

  /** Holds a sent change open next to the agreed table until the venue answers. */
  private awaitChange(b: Booking, next: { partySize: number; start: string }): void {
    b.pendingChange = next;
    b.changeClosed = false;
    b.changeWords = undefined;
    b.counter = undefined;
    b.unclearReplies = 0;
    b.timers = [{ kind: 'stall', at: addMinutes(this.d.clock.now(), BOOKING_LIMITS.stallMinutes).toISOString() }];
    this.go(b, 'confirming', 'agent', next);
  }

  /** A reply while a change to an agreed table is open. Only a clear yes changes the table. */
  private async applyChangeReply(b: Booking, r: VenueReply, text: string): Promise<void> {
    const next = b.pendingChange!;
    const venue = b.venue.name;
    switch (r.kind) {
      case 'stop':
        return this.venueSaidStop(b);
      case 'yes':
        if (r.confidence < BOOKING_LIMITS.confirmConfidence) break;
        b.request = { ...b.request, ...next };
        b.pendingChange = undefined;
        return this.confirm(b, 'venue agreed the change');
      case 'no':
      case 'full':
      case 'waitlist':
        return this.keepTable(b, `${venue} did not agree to the change.`);
      case 'counter':
        if (!r.time) break;
        return this.keepTable(b, `${venue} offers ${fmtLocal(this.onSameDay(next.start, r.time), this.tz)} instead. I have not accepted it.`);
      case 'deposit':
        return this.keepTable(b, `${venue} asks for a deposit${r.amountKes ? ` of ${formatKes(r.amountKes)}` : ''} for the change. I have not agreed to it and nothing is paid.`);
      case 'question': {
        const answer =
          r.asks === 'name' ? `The name is ${b.request.guestFirstName}.`
          : r.asks === 'party_size' ? `With the change we would be ${next.partySize} people.`
          : r.asks === 'time' ? `With the change, ${fmtLocal(next.start, this.tz)}.`
          : undefined;
        if (answer && !this.capped(b)) return void (await this.sendService(b, answer));
        return this.tellOrganiser(b, `${venue} asked something I can't answer for you. ${this.stillStands(b)}`, ['Open chat']);
      }
    }
    b.changeWords = quote(text);
    b.unclearReplies++;
    if (b.unclearReplies < 2 && !this.capped(b)) {
      const sent = await this.sendService(b, `To confirm the change: ${next.partySize} people, ${fmtLocal(next.start, this.tz)}, name ${b.request.guestFirstName}. Please reply YES or NO.`);
      if (sent) return;
    }
    await this.holdChange(b);
  }

  private stillStands(b: Booking): string {
    return `Your table for ${b.request.partySize}, ${fmtLocal(b.request.start, this.tz)}, still stands.`;
  }

  /**
   * No clear answer to a change. The table stays confirmed as agreed and the change stays open, because
   * the venue may still say yes. The organiser is told once: the move to `confirmed` marks that.
   */
  private async holdChange(b: Booking): Promise<void> {
    if (b.state === 'confirmed') return;
    b.timers = [];
    this.go(b, 'confirmed', 'system', { reason: 'change not answered clearly; the table stands as agreed' });
    const said = b.changeWords ? ` They said: "${b.changeWords}".` : '';
    await this.tellOrganiser(b, `${b.venue.name} has not clearly agreed to the change.${said} ${this.stillStands(b)} If they say yes later, I will update it. Call them to be sure.`, ['Call them yourself']);
  }

  /** Drops an open change and leaves the table as the venue last agreed it. */
  private async keepTable(b: Booking, why: string): Promise<void> {
    b.pendingChange = undefined;
    b.changeClosed = true;
    b.timers = [];
    if (b.state !== 'confirmed') this.go(b, 'confirmed', 'venue', { reason: 'the table stands as agreed', why });
    await this.tellOrganiser(b, `${why} ${this.stillStands(b)}`, ['Call them yourself']);
  }

  private async onAcceptCounter(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['counter_offer']);
    this.consume(b, 'accept_counter_offer', approvalId);
    const start = b.counter!.start;
    b.timers = b.timers.filter((t) => t.kind === 'hard_stop');
    this.log(b, 'user', 'booking.counter_accepted', { start });
    if (b.venue.route === 'partner') {
      const res = await this.d.tools.availability.book({ venueRef: b.venue.ref!, slot: { start, partySize: b.request.partySize }, guestFirstName: b.request.guestFirstName, approvalId });
      if (!res.data.ok || !res.data.reference) {
        this.log(b, 'venue', 'booking.partner_refused', { start });
        await this.offerAlternatives(b, 'the booking system could not hold that time');
        return b;
      }
      b.reference = res.data.reference;
      b.request = { ...b.request, start };
      this.go(b, 'confirmed', 'venue', { via: 'partner', reference: b.reference, start });
      await this.tellOrganiser(b, `Booked: ${b.venue.name}, ${fmtLocal(start, this.tz)}, ${b.request.partySize} people.`, ['Add to calendar']);
      return b;
    }
    b.request = { ...b.request, start };
    const sent = await this.sendService(b, `Yes please, ${fmtLocal(start, this.tz)} for ${b.request.partySize}, name ${b.request.guestFirstName}. Please reply YES to confirm.`);
    if (sent) this.go(b, 'confirming', 'agent', { start });
    return b;
  }

  private async onPickAlternative(b: Booking, venueId: string, approvalId: string): Promise<Booking> {
    this.need(b, ['alternatives']);
    this.consume(b, 'send_booking_request', approvalId, b.request.organiserId, { venueId });
    if (!this.bumpAttempt(b)) {
      await this.toHuman(b, `more than ${BOOKING_LIMITS.maxAttemptsPerPlan} attempts`);
      return b;
    }
    if (!b.alternatives.includes(venueId)) throw new BookingError(`${venueId} is not one of the alternatives offered`);
    const place = await this.d.tools.places.get(venueId);
    if (!place) throw new BookingError(`Unknown venue ${venueId}`);
    b.venue = this.venueRoute(place);
    b.triedVenues.push(place.id);
    b.messagesSent = 0;
    b.unclearReplies = 0;
    b.counter = undefined;
    b.sendRetries = 0;
    b.attempt++;
    this.log(b, 'user', 'booking.alternative_picked', { venue: place.name, attempt: b.attempt });
    if (b.venue.route === 'partner') return this.bookWithPartner(b, approvalId);
    if (b.venue.route === 'whatsapp' && this.tooLateForWhatsApp(b)) {
      this.callYourself(b, `under ${BOOKING_LIMITS.minHoursBeforeToOffer} hours before the booking`);
      return b;
    }
    if (b.venue.route !== 'whatsapp' || !(await this.d.tools.whatsapp.canMessage(b.venue.ref!))) {
      // The tap was for sending; for a non-opted-in venue we hand the user a link instead.
      b.handoff = b.venue.ref ? { url: this.d.tools.whatsapp.deepLink(b.venue.ref, this.userWrittenText(b)), script: this.userWrittenText(b) } : { script: 'No booking needed.' };
      await this.toHuman(b, 'alternative venue cannot be messaged by Plansy; link handed to the organiser');
      return b;
    }
    await this.sendRequest(b, approvalId);
    return b;
  }

  private async onJoinWaitlist(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['alternatives']);
    this.consume(b, 'join_waitlist', approvalId);
    const sent = await this.sendService(
      b,
      `Please add us to the waitlist: ${b.request.partySize} people, ${fmtLocal(b.request.start, this.tz)} (${this.windowText(b)} works), name ${b.request.guestFirstName}. Reply CONFIRMED only when a table is ours, or NO if none.`,
    );
    if (!sent) {
      // At the message cap the booking has already gone to a person, who tells the organiser.
      if (b.state === 'alternatives') {
        await this.tellOrganiser(b, `I could not send that to ${b.venue.name}, so you are not on their waitlist.`, ['Join waitlist', 'Call them yourself']);
      }
      return b;
    }
    if (!b.timers.some((t) => t.kind === 'hard_stop')) {
      b.timers.push({ kind: 'hard_stop', at: new Date(new Date(b.request.start).getTime() - BOOKING_LIMITS.hardStopHoursBefore * HOUR).toISOString() });
    }
    this.go(b, 'waitlisted', 'agent', {});
    return b;
  }

  private async onPayDeposit(b: Booking, payerId: string, payerRef: string, approvalId: string): Promise<Booking> {
    if (this.payments !== 'sandbox') {
      throw new BookingError('Plansy does not handle deposit payments yet; the organiser pays the venue directly and taps "I\'ve paid"');
    }
    this.need(b, ['deposit_requested']);
    // The payer's own tap, for the amount and till they saw; the PIN is then entered on their own phone.
    this.consume(b, 'pay', approvalId, payerId);
    const dep = b.deposit!;
    if (!dep.payeeTill) {
      await this.sendService(b, 'Thanks. Which till or paybill number should the deposit go to?');
      this.log(b, 'agent', 'booking.deposit_needs_till', {});
      return b;
    }
    const res = await this.d.tools.mpesa.request({ payerRef, amountKes: dep.amountKes, payeeTill: dep.payeeTill, reference: b.id, approvalId });
    dep.payerId = payerId;
    dep.checkoutRequestId = res.data.checkoutRequestId;
    this.go(b, 'awaiting_payment', 'user', { amountKes: dep.amountKes, payeeTill: dep.payeeTill });
    return b;
  }

  /** MVP: the organiser paid the venue in their own M-Pesa. The venue still has to say yes. */
  private async onDepositPaidSelf(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['deposit_requested']);
    this.consume(b, 'report_paid', approvalId);
    const dep = b.deposit!;
    this.log(b, 'user', 'booking.deposit_reported_paid', { amountKes: dep.amountKes, by: 'organiser, outside Plansy' });
    const sent = await this.sendService(
      b,
      `The guest says the deposit of ${formatKes(dep.amountKes)} has been paid to you. Please reply YES to confirm the table for ${b.request.partySize}, ${fmtLocal(b.request.start, this.tz)}, name ${b.request.guestFirstName}.`,
    );
    if (sent) this.go(b, 'confirming', 'agent', { reason: 'organiser reports the deposit paid' });
    return b;
  }

  private async onPaymentResult(b: Booking, ok: boolean): Promise<Booking> {
    this.need(b, ['awaiting_payment']);
    if (!ok) {
      this.go(b, 'deposit_requested', 'system', { reason: 'payment not completed' });
      await this.tellOrganiser(b, 'The deposit payment did not go through. Try again?', ['Pay deposit']);
      return b;
    }
    await this.sendService(b, `Deposit of ${formatKes(b.deposit!.amountKes)} sent for ${b.request.guestFirstName}. Please reply YES to confirm the table.`);
    this.go(b, 'confirming', 'agent', { reason: 'deposit paid' });
    return b;
  }

  private async onCancel(b: Booking, approvalId: string): Promise<Booking> {
    const again = b.state === 'cancelled' && b.venueNotTold !== undefined;
    if (TERMINAL.includes(b.state) && !again) throw new BookingError(`Cannot cancel in ${b.state}`);
    this.consume(b, 'cancel_booking', approvalId);
    const text =
      b.venueNotTold ??
      (b.state === 'waitlisted'
        ? `Please cancel our place on the waitlist: ${b.request.partySize} people (${b.request.guestFirstName}). Thank you.`
        : `Sorry, we need to cancel the table for ${b.request.partySize} (${b.request.guestFirstName}). Thank you.`);
    const mustTell = again || (b.venue.route === 'whatsapp' && b.messagesSent > 0) || (b.venue.route === 'partner' && b.reference !== undefined);
    const told = mustTell && (await this.sendService(b, text, { overCap: true }));
    b.timers = [];
    b.pendingChange = undefined;
    if (!again) this.go(b, 'cancelled', 'user', {});
    if (mustTell && !told) {
      b.venueNotTold = text;
      const mine = `Hello, I need to cancel the table for ${b.request.partySize} on ${fmtLocal(b.request.start, this.tz)}, name ${b.request.guestFirstName}. Thank you.`;
      const byMessage = b.venue.route === 'whatsapp';
      b.handoff = { url: byMessage ? this.d.tools.whatsapp.deepLink(b.venue.ref!, mine) : undefined, script: mine };
      await this.tellOrganiser(
        b,
        `Cancelled on Plansy, but ${b.venue.name} has not been told: I could not reach them. Please call or message them so they know.`,
        byMessage ? ['Try again', 'Message the venue', 'Call them yourself'] : ['Call them yourself'],
      );
    } else if (again) {
      b.venueNotTold = undefined;
      b.handoff = undefined;
      await this.tellOrganiser(b, `${b.venue.name} has now been told about the cancellation.`, []);
    }
    return b;
  }

  private async onChange(b: Booking, ev: { approvalId: string; partySize?: number; start?: string }): Promise<Booking> {
    this.need(b, ['confirmed', 'waiting_reply', 'followed_up', 'confirming']);
    this.consume(b, 'change_booking', ev.approvalId, b.request.organiserId, { partySize: ev.partySize, start: ev.start });
    const next = { partySize: ev.partySize ?? b.request.partySize, start: ev.start ?? b.request.start };
    if (b.pendingChange) {
      // A late yes to the first change could not be told apart from a yes to a second one.
      await this.tellOrganiser(b, `${b.venue.name} has not answered your last change, so I have not sent another. Call them to sort it out. ${this.stillStands(b)}`, ['Call them yourself']);
      return b;
    }
    const text = `Change to our table, please: ${next.partySize} people, ${fmtLocal(next.start, this.tz)}, name ${b.request.guestFirstName}. Please reply YES if that works.`;
    if (b.state === 'confirmed') {
      // The table is agreed: it stays as it is until the venue says yes to the new details.
      if (this.capped(b) || !(await this.sendService(b, text))) {
        await this.tellOrganiser(b, `I could not send the change to ${b.venue.name}, so they do not know about it. ${this.stillStands(b)}`, ['Call them yourself']);
        return b;
      }
      this.awaitChange(b, next);
      return b;
    }
    if (!(await this.sendService(b, text))) {
      if (b.state !== 'human_help') await this.tellOrganiser(b, `I could not send the change to ${b.venue.name}. They still have your earlier request.`, ['Call them yourself']);
      return b;
    }
    b.request = { ...b.request, ...next };
    b.counter = undefined;
    this.go(b, 'confirming', 'agent', next);
    return b;
  }

  // ---------- helpers ----------

  private async sendRequest(b: Booking, approvalId: string): Promise<void> {
    b.approvalId = approvalId;
    b.sendRetries = 0;
    this.go(b, 'sending', 'agent', { approvalId });
    await this.attemptRequest(b);
  }

  /** One try at the first message, under the approval already given. Retries temporary failures (plan 03, 8.4). */
  private async attemptRequest(b: Booking): Promise<void> {
    const hardStop = new Date(new Date(b.request.start).getTime() - BOOKING_LIMITS.hardStopHoursBefore * HOUR);
    const r = await this.trySend(b, { kind: 'template', template: { name: 'booking_request_v1', params: this.templateParams(b) }, approvalId: b.approvalId }, 'request', this.requestText(b));
    if (r === 'capped') return;
    if (r === 'sent') {
      const now = this.d.clock.now();
      const follow = this.isPeak(now, new Date(b.request.start)) ? BOOKING_LIMITS.followUpMinutesPeak : BOOKING_LIMITS.followUpMinutesOffPeak;
      b.timers = [
        { kind: 'follow_up', at: addMinutes(now, follow).toISOString() },
        { kind: 'stall', at: addMinutes(now, BOOKING_LIMITS.stallMinutes).toISOString() },
        { kind: 'hard_stop', at: hardStop.toISOString() },
      ];
      this.go(b, 'waiting_reply', 'agent', { followUpAt: b.timers[0]!.at, hardStopAt: hardStop.toISOString() });
      return;
    }
    const delays = BOOKING_LIMITS.retryDelaysSeconds;
    if (r === 'temporary' && b.sendRetries < delays.length) {
      const at = new Date(this.d.clock.now().getTime() + delays[b.sendRetries]! * 1000).toISOString();
      b.sendRetries++;
      b.timers = [{ kind: 'retry_send', at }, { kind: 'hard_stop', at: hardStop.toISOString() }];
      this.log(b, 'system', 'booking.retry_scheduled', { retry: b.sendRetries, at });
      return;
    }
    b.timers = [];
    this.go(b, 'send_failed', 'system', { reason: r === 'temporary' ? 'gateway still failing after retries' : 'permanent send failure' });
    if (r === 'permanent') this.log(b, 'system', 'booking.venue_flagged_for_ops', { venue: b.venue.id });
    b.handoff = { url: this.d.tools.whatsapp.deepLink(b.venue.ref!, this.userWrittenText(b)), script: this.userWrittenText(b) };
    await this.tellOrganiser(b, `We could not reach ${b.venue.name}. You can message or call them yourself.`, ['Message the venue', 'Call them yourself', 'Re-plan']);
  }

  private templateParams(b: Booking): Record<string, string> {
    return {
      party_size: String(b.request.partySize),
      when: fmtLocal(b.request.start, this.tz),
      window: this.windowText(b),
      name: b.request.guestFirstName,
    };
  }

  /** The words the venue sees. Always says it is an AI assistant. */
  requestText(b: Booking): string {
    return `Hello, this is Plansy's booking assistant (AI) for a guest. Table for ${b.request.partySize}, ${fmtLocal(b.request.start, this.tz)} (${this.windowText(b)} works). Name: ${b.request.guestFirstName}. Reply YES, NO, or another time.`;
  }

  /** What a model is told about the request when it reads a reply: the table and the time, never the guest's name. */
  private modelSummary(b: Booking): string {
    const ask = b.pendingChange ?? b.request;
    const table = `Table for ${ask.partySize}, ${fmtLocal(ask.start, this.tz)} (${this.windowText(b)} works).`;
    if (b.state !== 'waitlisted') return table;
    return `${table} We are on their waitlist: "yes" only if a table is now ours; being on the list is "waitlist".`;
  }

  private userWrittenText(b: Booking): string {
    return `Hello, I'd like to book a table for ${b.request.partySize} on ${fmtLocal(b.request.start, this.tz)} (${this.windowText(b)} works). Name: ${b.request.guestFirstName}. Is that possible?`;
  }

  private windowText(b: Booking): string {
    const f = fmtLocal(b.request.windowFrom, this.tz).split(', ')[1];
    const t = fmtLocal(b.request.windowTo, this.tz).split(', ')[1];
    return `${f} to ${t}`;
  }

  /**
   * The only way a message leaves for a venue. Checks the cap, gives the message
   * an idempotency key (booking, attempt, step, sequence) so a retry of the same
   * step can never send twice, and never throws on a gateway failure.
   */
  private async trySend(
    b: Booking,
    msg: Pick<WhatsAppMessage, 'kind' | 'template' | 'text' | 'approvalId'>,
    step: string,
    logText: string,
    opts: { overCap?: boolean } = {},
  ): Promise<'sent' | 'temporary' | 'permanent' | 'capped'> {
    if (!opts.overCap && b.messagesSent >= BOOKING_LIMITS.maxMessagesPerBooking) {
      await this.toHuman(b, 'message cap reached');
      return 'capped';
    }
    const idempotencyKey = `${b.id}:${b.attempt}:${step}:${b.messagesSent + 1}`;
    try {
      const res = await this.d.tools.whatsapp.send({ ...msg, to: b.venue.ref!, subjectId: b.id, idempotencyKey });
      b.messagesSent++;
      b.cost.add(`tool:whatsapp.${msg.kind}`, res.costUsd);
      this.log(b, 'agent', 'booking.message_sent', { step, text: logText, messageId: res.data.messageId, idempotencyKey, approvalId: msg.approvalId ?? b.approvalId }, res.costUsd);
      return 'sent';
    } catch (e) {
      const temporary = (e as Partial<ToolFailure>).temporary === true;
      this.log(b, 'system', 'booking.send_failed', { step, temporary, error: e instanceof Error ? e.message : String(e), idempotencyKey });
      return temporary ? 'temporary' : 'permanent';
    }
  }

  private async sendTemplate(b: Booking, name: string, params: Record<string, string>): Promise<boolean> {
    return (await this.trySend(b, { kind: 'template', template: { name, params } }, name, `follow-up: ${this.requestText(b)}`)) === 'sent';
  }

  private async sendService(b: Booking, text: string, opts: { overCap?: boolean } = {}): Promise<boolean> {
    if (b.venue.route !== 'whatsapp') return false;
    const full = `Plansy booking assistant (AI): ${text}`;
    return (await this.trySend(b, { kind: 'service', text: full }, 'service', full, opts)) === 'sent';
  }

  private async offerCounter(b: Booking, start: string, message: string, detail: Record<string, unknown>): Promise<void> {
    b.counter = { start };
    const now = this.d.clock.now();
    b.timers = [
      ...b.timers.filter((t) => t.kind === 'hard_stop'),
      { kind: 'counter_reminder', at: addMinutes(now, BOOKING_LIMITS.counterReminderMinutes).toISOString() },
      { kind: 'counter_release', at: addMinutes(now, BOOKING_LIMITS.counterHoldMinutes).toISOString() },
    ];
    this.go(b, 'counter_offer', 'venue', { ...detail, start, holdMinutes: BOOKING_LIMITS.counterHoldMinutes });
    await this.tellOrganiser(b, message, ['Accept', 'Try elsewhere']);
  }

  private tooLateForWhatsApp(b: Booking): boolean {
    return new Date(b.request.start).getTime() - this.d.clock.now().getTime() < BOOKING_LIMITS.minHoursBeforeToOffer * HOUR;
  }

  private callYourself(b: Booking, reason: string): void {
    b.handoff = { script: `Hello, I'd like a table for ${b.request.partySize} on ${fmtLocal(b.request.start, this.tz)}, name ${b.request.guestFirstName}. Anytime ${this.windowText(b)} works.` };
    b.timers = [];
    this.go(b, 'call_yourself', 'agent', { reason });
  }

  private async askToConfirm(b: Booking): Promise<void> {
    const sent = await this.sendService(b, `To confirm: table for ${b.request.partySize}, ${fmtLocal(b.counter?.start ?? b.request.start, this.tz)}, name ${b.request.guestFirstName}. Please reply YES or NO.`);
    if (sent) this.go(b, 'confirming', 'agent', { reason: 'reply not clear enough to count as confirmed' });
  }

  private async confirm(b: Booking, reason: string, fromWaitlist = false): Promise<void> {
    if (b.counter && b.state === 'confirming') b.request = { ...b.request, start: b.counter.start };
    b.timers = [];
    this.go(b, 'confirmed', 'venue', { reason, start: b.request.start });
    const news = `Confirmed: ${b.venue.name}, ${fmtLocal(b.request.start, this.tz)}, ${b.request.partySize} people, name ${b.request.guestFirstName}.`;
    if (!fromWaitlist) return this.tellOrganiser(b, news, ['Add to calendar']);
    await this.tellOrganiser(b, `A table opened from the waitlist. ${news} Nothing is paid. Cancel if you no longer want it.`, ['Add to calendar', 'Cancel']);
  }

  private async venueSaidStop(b: Booking): Promise<void> {
    if (b.venue.ref) await this.d.tools.whatsapp.recordStop(b.venue.ref);
    if (b.state === 'confirmed' || b.pendingChange) {
      const change = b.pendingChange ? ' They have not agreed to the change.' : '';
      return this.keepTable(b, `${b.venue.name} asked not to get messages from Plansy.${change}`);
    }
    b.timers = [];
    this.go(b, 'venue_stopped', 'venue', { reason: 'venue asked us to stop messaging' });
    await this.tellOrganiser(b, `${b.venue.name} asked not to get messages from Plansy. You can message or call them yourself.`, ['Message the venue', 'Call them yourself']);
  }

  private async offerAlternatives(b: Booking, reason: string): Promise<void> {
    b.timers = b.timers.filter((t) => t.kind === 'hard_stop');
    b.alternatives = await this.findAlternatives(b);
    this.go(b, 'alternatives', 'agent', { reason, alternatives: b.alternatives.join(',') });
    const names = await this.altNames(b);
    await this.tellOrganiser(
      b,
      names.length ? `${b.venue.name} can't take you (${reason}). Try one of these?` : `${b.venue.name} can't take you (${reason}). Want to re-plan?`,
      names.length ? names : ['Re-plan'],
    );
  }

  private async altNames(b: Booking): Promise<string[]> {
    const out: string[] = [];
    for (const id of b.alternatives) {
      const p = await this.d.tools.places.get(id);
      if (p) out.push(p.name);
    }
    return out;
  }

  /** Similar venues nearby that are open at the time and fit the group. */
  private async findAlternatives(b: Booking): Promise<string[]> {
    const current = await this.d.tools.places.get(b.venue.id);
    if (!current) return [];
    const res = await this.d.tools.places.search({ city: current.city, categories: [current.category], tags: current.tags, areas: areaWithNeighbours(current.area) });
    const start = new Date(b.request.start);
    const w = { from: start, to: addMinutes(start, 90), checkHours: true, label: '' };
    return res.data
      .filter((p) => !b.triedVenues.includes(p.id))
      .filter((p) => p.capacity === undefined || p.capacity >= b.request.partySize)
      .filter((p) => placeOpenIn(p, w, this.tz))
      .filter((p) => p.booking.kind !== 'walk_in')
      .filter((p) => !b.request.limits || checkPlace(p, b.request.limits).ok)
      .slice(0, 3)
      .map((p) => p.id);
  }

  private async toHuman(b: Booking, reason: string): Promise<void> {
    b.timers = [];
    if (b.state !== 'human_help') this.go(b, 'human_help', 'system', { reason });
    await this.tellOrganiser(b, 'A Plansy team member is taking over this booking. We will message you shortly.', []);
  }

  private async tellOrganiser(b: Booking, text: string, buttons: string[]): Promise<void> {
    await this.d.tools.notifier.notify({ userRef: b.request.organiserId, text, buttons, subjectId: b.id });
  }

  private async tellGroup(b: Booking): Promise<void> {
    const text = this.newsFor(b);
    if (!this.d.group || !text || text === b.groupNews) return;
    b.groupNews = text;
    await this.d.group.tell(b.id, text);
  }

  /** What the group may hear: the outcome only, never the guest's name or the venue's words. */
  private newsFor(b: Booking): string | undefined {
    switch (b.state) {
      case 'confirmed':
        return `Table booked: ${b.venue.name}, ${fmtLocal(b.request.start, this.tz)}, ${b.request.partySize} people.`;
      case 'cancelled':
        return b.venueNotTold ? `The table at ${b.venue.name} is cancelled on Plansy, but the venue has not been told yet.` : `The booking at ${b.venue.name} is cancelled.`;
      case 'expired':
        return `No table was confirmed at ${b.venue.name}.`;
      case 'alternatives':
        return `No table at ${b.venue.name}. The organiser is looking at other options.`;
      default:
        return undefined;
    }
  }

  private capped(b: Booking): boolean {
    return b.messagesSent >= BOOKING_LIMITS.maxMessagesPerBooking;
  }

  private bumpAttempt(b: Booking): boolean {
    const key = b.request.planId ?? b.id;
    const n = (this.attemptsByPlan.get(key) ?? 0) + 1;
    if (n > BOOKING_LIMITS.maxAttemptsPerPlan) return false;
    this.attemptsByPlan.set(key, n);
    return true;
  }

  /** Peak: Thursday to Saturday 17:00-23:00, or a same-day request made after 16:00 (plan 03, 8.3). */
  private isPeak(now: Date, start: Date): boolean {
    const p = localParts(now, this.tz);
    if ([4, 5, 6].includes(p.weekday) && p.hour >= 17 && p.hour < 23) return true;
    return localDayKey(now, this.tz) === localDayKey(start, this.tz) && p.hour >= 16;
  }

  private onSameDay(iso: string, hhmm: string): string {
    const p = localParts(new Date(iso), this.tz);
    const [h, m] = hhmm.split(':').map(Number);
    return fromLocal(this.tz, p.year, p.month, p.day, h ?? 0, m ?? 0).toISOString();
  }

  private need(b: Booking, states: BookingState[]): void {
    if (!states.includes(b.state)) throw new BookingError(`Booking ${b.id} is ${b.state}; expected ${states.join(' or ')}`);
  }

  private go(b: Booking, to: BookingState, actor: Actor, detail: Record<string, unknown>): void {
    if (!ALLOWED[b.state].includes(to)) throw new BookingError(`Booking cannot go from ${b.state} to ${to}`);
    const from = b.state;
    b.state = to;
    this.log(b, actor, 'booking.state', { from, to, ...detail });
  }

  private log(b: Booking, actor: Actor, action: string, detail: Record<string, unknown>, costUsd?: number): void {
    this.d.audit.write({ subjectId: b.id, userId: b.request.organiserId, actor, action, detail, costUsd });
  }
}

/** A venue's words, shortened, to pass on to the organiser. */
function quote(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 200 ? `${t.slice(0, 200)}...` : t;
}


/** Lets the plan manager send follow-ups through the booking agent. */
export function venuePortFor(agent: BookingAgent): {
  messageVenue(bookingId: string, text: string, change?: { partySize: number }): Promise<boolean>;
  bookedPartySize(bookingId: string): number | undefined;
} {
  return {
    bookedPartySize: (bookingId) => agent.bookedPartySize(bookingId),
    messageVenue: (bookingId, text, change) => agent.followUp(bookingId, text, change),
  };
}
