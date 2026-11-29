/**
 * Booking agent (doc 07, section 4) as a state machine with mocked tools.
 *
 *   draft ─prepare─▶ awaiting_tap ─tap─▶ waiting_reply ─yes─▶ confirmed
 *     │                  │                 │  ├─timer─▶ followed_up ─timer─▶ stalled
 *     │                  │ (partner)       │  ├─unsure─▶ confirming
 *     │                  ▼                 │  ├─counter─▶ counter_offer ─tap─▶ confirming
 *     │               confirmed / counter  │  ├─deposit─▶ deposit_requested ─payer tap─▶ awaiting_payment
 *     ├─▶ handoff_link (not opted in)     │  ├─no/full─▶ alternatives ─tap─▶ waiting_reply (next venue)
 *     ├─▶ call_yourself (phone only)      │  │                         └─tap─▶ waitlisted
 *     └─▶ walk_in                          │  └─stop─▶ venue_stopped
 *                                          └─hard stop (2h before)─▶ expired
 *
 * Rules kept here:
 * - No booking request, change, cancel, counter-offer acceptance or payment without the right person's tap.
 * - Follow-ups inside the approved request (date, time window, party size) may go without a new tap.
 * - Only venues that opted in get WhatsApp messages; others get a wa.me link the user sends themselves.
 * - Every message says it comes from an AI assistant. Max 6 messages per booking; 3 attempts per plan.
 * - "Confirmed" only on a clear yes (confidence at least 0.9) or a partner system success.
 * - Every step is written to the audit log.
 */
import type { AuditLog, Actor } from '../audit/log.js';
import { areaWithNeighbours } from '../fixtures/areas.js';
import type { TapVerifier } from '../guardrails/approval.js';
import { CostLedger } from '../guardrails/cost.js';
import type { ModelProvider } from '../model/provider.js';
import type { Tools } from '../tools/interfaces.js';
import type { Place } from '../types.js';
import { NAIROBI, addMinutes, fromLocal, localParts, type CityTime, type Clock, HOUR } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';
import { formatKes } from '../util/text.js';
import { fmtLocal } from '../finder/format.js';
import { placeOpenIn } from '../finder/router.js';
import { readReply, type VenueReply } from './reply.js';

export type BookingState =
  | 'draft'
  | 'awaiting_tap'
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

const TERMINAL: BookingState[] = ['handoff_link', 'call_yourself', 'walk_in', 'human_help', 'venue_stopped', 'expired', 'cancelled'];
const OPEN_REQUEST: BookingState[] = ['waiting_reply', 'followed_up', 'stalled', 'confirming'];

/** Allowed moves. Anything else is a bug and throws. */
const ALLOWED: Record<BookingState, BookingState[]> = {
  draft: ['awaiting_tap', 'handoff_link', 'call_yourself', 'walk_in'],
  awaiting_tap: ['waiting_reply', 'confirmed', 'counter_offer', 'alternatives', 'cancelled', 'human_help'],
  handoff_link: [],
  call_yourself: [],
  walk_in: [],
  waiting_reply: ['waiting_reply', 'followed_up', 'stalled', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  followed_up: ['waiting_reply', 'stalled', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  stalled: ['waiting_reply', 'confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  confirming: ['confirming', 'confirmed', 'counter_offer', 'deposit_requested', 'alternatives', 'venue_stopped', 'expired', 'cancelled', 'human_help'],
  counter_offer: ['confirming', 'confirmed', 'alternatives', 'expired', 'cancelled', 'human_help'],
  deposit_requested: ['awaiting_payment', 'alternatives', 'expired', 'cancelled', 'human_help'],
  awaiting_payment: ['confirming', 'deposit_requested', 'expired', 'cancelled', 'human_help'],
  alternatives: ['waiting_reply', 'confirmed', 'counter_offer', 'waitlisted', 'human_help', 'expired', 'cancelled'],
  waitlisted: ['confirmed', 'alternatives', 'expired', 'cancelled'],
  confirmed: ['confirming', 'cancelled'],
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
  confirmConfidence: 0.9,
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
  deposit?: { amountKes: number; payeeTill?: string; refundRule?: string; payerId?: string; checkoutRequestId?: string };
  alternatives: string[]; // place ids
  triedVenues: string[];
  reference?: string;
  /** What the user sees for link and call routes. */
  handoff?: { url?: string; script: string };
  timers: { kind: 'follow_up' | 'stall' | 'hard_stop'; at: string }[];
  cost: CostLedger;
}

export type BookingEvent =
  | { type: 'user_tap'; approvalId: string }
  | { type: 'venue_reply'; text: string }
  | { type: 'accept_counter'; approvalId: string }
  | { type: 'decline_counter' }
  | { type: 'pick_alternative'; venueId: string; approvalId: string }
  | { type: 'join_waitlist'; approvalId: string }
  | { type: 'pay_deposit'; payerId: string; payerRef: string; approvalId: string }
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
}

export class BookingAgent {
  private bookings = new Map<string, Booking>();
  private attemptsByPlan = new Map<string, number>();
  private readonly tz: CityTime;

  constructor(private readonly d: BookingDeps) {
    this.tz = d.tz ?? NAIROBI;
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
      timers: [],
      cost: new CostLedger(),
    };
    this.bookings.set(b.id, b);
    this.log(b, 'agent', 'booking.created', { venue: place.name, partySize: req.partySize, start: req.start, route: b.venue.route });
    this.bumpAttempt(b);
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
        if (await this.d.tools.whatsapp.canMessage(b.venue.ref!)) return this.go(b, 'awaiting_tap', 'agent', { needs: 'organiser tap: Send request' });
        // Opted in once, but said stop since: fall back to the user's own WhatsApp.
        b.venue.route = 'link';
        return this.prepare(b, place);
      case 'partner':
        return this.go(b, 'awaiting_tap', 'agent', { needs: 'organiser tap: Book' });
      case 'link':
        b.handoff = { url: this.d.tools.whatsapp.deepLink(b.venue.ref!, this.userWrittenText(b)), script: this.userWrittenText(b) };
        return this.go(b, 'handoff_link', 'agent', { reason: 'venue has not opted in to messages from Tonightly' });
      case 'phone':
        b.handoff = { script: `Hello, I'd like a table for ${b.request.partySize} on ${fmtLocal(b.request.start, this.tz)}, name ${b.request.guestFirstName}. Anytime ${this.windowText(b)} works.` };
        return this.go(b, 'call_yourself', 'agent', { reason: 'phone-only venue' });
      default:
        b.handoff = { script: 'No booking needed. Usually a short wait on busy nights.' };
        return this.go(b, 'walk_in', 'agent', {});
    }
  }

  async handle(id: string, ev: BookingEvent): Promise<Booking> {
    const b = this.get(id);
    switch (ev.type) {
      case 'user_tap':
        return this.onTap(b, ev.approvalId);
      case 'venue_reply':
        return this.onReply(b, ev.text);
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
   * The plan manager only calls this for changes inside what the organiser approved;
   * bigger changes go through `change`, which needs a tap.
   */
  async followUp(id: string, text: string): Promise<boolean> {
    const b = this.get(id);
    this.need(b, ['waiting_reply', 'followed_up', 'confirming', 'confirmed']);
    return this.sendService(b, text);
  }

  /** Fires timers that are due. Call on a schedule (every minute in production). */
  async tick(): Promise<void> {
    const now = this.d.clock.now().getTime();
    for (const b of this.bookings.values()) {
      const due = b.timers.filter((t) => new Date(t.at).getTime() <= now);
      if (!due.length) continue;
      b.timers = b.timers.filter((t) => new Date(t.at).getTime() > now);
      // Hard stop wins over everything else.
      const order = ['hard_stop', 'stall', 'follow_up'] as const;
      for (const kind of order) {
        if (!due.some((t) => t.kind === kind)) continue;
        if (kind === 'hard_stop' && !['confirmed', ...TERMINAL].includes(b.state) && b.state !== 'waitlisted') {
          b.timers = [];
          this.go(b, 'expired', 'system', { reason: `no confirmation ${BOOKING_LIMITS.hardStopHoursBefore}h before the booking` });
          await this.tellOrganiser(b, `${b.venue.name} did not confirm in time. Want to try somewhere else?`, ['Re-plan', 'Call them yourself']);
          break;
        }
        if (kind === 'stall' && OPEN_REQUEST.includes(b.state)) {
          this.go(b, 'stalled', 'system', { reason: `no reply after ${BOOKING_LIMITS.stallMinutes} min` });
          await this.tellOrganiser(b, `${b.venue.name} hasn't replied yet.`, ['Call them yourself', 'Re-plan', 'Keep waiting']);
        }
        if (kind === 'follow_up' && b.state === 'waiting_reply') {
          // Inside the approved request, so no new tap is needed.
          const sent = await this.sendTemplate(b, 'booking_follow_up_v1', { ...this.templateParams(b) });
          if (sent) this.go(b, 'followed_up', 'agent', { reason: 'no reply yet; one follow-up' });
        }
      }
    }
  }

  // ---------- event handlers ----------

  private async onTap(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['awaiting_tap']);
    const a = this.d.taps.consume({ approvalId, userId: b.request.organiserId, action: 'send_booking_request', subjectId: b.id });
    this.log(b, 'user', 'booking.approved', { approvalId: a.id, scope: a.scope });
    if (b.venue.route === 'partner') return this.bookWithPartner(b, approvalId);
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
      b.counter = { start: nearest.start };
      this.go(b, 'counter_offer', 'venue', { via: 'partner', nearest: nearest.start });
      await this.tellOrganiser(b, `${b.venue.name} has no table in your window. Nearest: ${fmtLocal(nearest.start, this.tz)}. Take it?`, ['Accept', 'Try elsewhere']);
      return b;
    }
    await this.offerAlternatives(b, 'no partner slots');
    return b;
  }

  private async onReply(b: Booking, text: string): Promise<Booking> {
    if (!OPEN_REQUEST.includes(b.state) && b.state !== 'confirmed') {
      this.log(b, 'venue', 'booking.reply_ignored', { state: b.state, text });
      return b;
    }
    const { reply, response, by } = await readReply(this.d.model, text, this.requestText(b));
    if (response) b.cost.add('model:booking.read_reply', response.costUsd);
    this.log(b, 'venue', 'booking.reply', { text, kind: reply.kind, confidence: reply.confidence, by });
    await this.applyReply(b, reply);
    return b;
  }

  private async applyReply(b: Booking, r: VenueReply): Promise<void> {
    const sure = r.confidence >= BOOKING_LIMITS.confirmConfidence;
    switch (r.kind) {
      case 'stop':
        await this.venueSaidStop(b);
        return;
      case 'yes':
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
        const start = this.onSameDay(b.request.start, r.time);
        b.counter = { start };
        // Inside the window the organiser approved: accept without a new tap, then confirm.
        const t = new Date(start).getTime();
        const inWindow = t >= new Date(b.request.windowFrom).getTime() && t <= new Date(b.request.windowTo).getTime();
        if (inWindow && sure) {
          await this.sendService(b, `Yes please, ${fmtLocal(start, this.tz)} works for ${b.request.partySize}, name ${b.request.guestFirstName}. Please reply YES to confirm.`);
          this.go(b, 'confirming', 'agent', { reason: 'counter-offer inside the approved window', start });
          return;
        }
        this.go(b, 'counter_offer', 'venue', { start });
        await this.tellOrganiser(b, `${b.venue.name} can do ${fmtLocal(start, this.tz)} instead. Accept?`, ['Accept', 'Try elsewhere']);
        return;
      }
      case 'deposit':
        b.deposit = { amountKes: r.amountKes!, payeeTill: r.payeeTill, refundRule: r.refundRule };
        this.go(b, 'deposit_requested', 'venue', { amountKes: r.amountKes, payeeTill: r.payeeTill ?? 'not given', refundRule: r.refundRule ?? 'not given' });
        await this.tellOrganiser(
          b,
          `${b.venue.name} asks for a ${formatKes(r.amountKes!)} deposit` +
            `${r.payeeTill ? ` to their till ${r.payeeTill}` : ''}. Refund rule: ${r.refundRule ?? 'not stated, ask before paying'}.`,
          ['Pay deposit', 'Try elsewhere'],
        );
        return;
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

  private async onAcceptCounter(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['counter_offer']);
    this.d.taps.consume({ approvalId, userId: b.request.organiserId, action: 'accept_counter_offer', subjectId: b.id });
    const start = b.counter!.start;
    this.log(b, 'user', 'booking.counter_accepted', { start });
    if (b.venue.route === 'partner') {
      const res = await this.d.tools.availability.book({ venueRef: b.venue.ref!, slot: { start, partySize: b.request.partySize }, guestFirstName: b.request.guestFirstName, approvalId });
      b.reference = res.data.reference;
      b.request = { ...b.request, start };
      this.go(b, 'confirmed', 'venue', { via: 'partner', reference: b.reference, start });
      return b;
    }
    b.request = { ...b.request, start };
    await this.sendService(b, `Yes please, ${fmtLocal(start, this.tz)} for ${b.request.partySize}, name ${b.request.guestFirstName}. Please reply YES to confirm.`);
    this.go(b, 'confirming', 'agent', { start });
    return b;
  }

  private async onPickAlternative(b: Booking, venueId: string, approvalId: string): Promise<Booking> {
    this.need(b, ['alternatives']);
    this.d.taps.consume({ approvalId, userId: b.request.organiserId, action: 'send_booking_request', subjectId: b.id });
    if (!this.bumpAttempt(b)) {
      await this.toHuman(b, `more than ${BOOKING_LIMITS.maxAttemptsPerPlan} attempts`);
      return b;
    }
    const place = await this.d.tools.places.get(venueId);
    if (!place) throw new BookingError(`Unknown venue ${venueId}`);
    b.venue = this.venueRoute(place);
    b.triedVenues.push(place.id);
    b.messagesSent = 0;
    b.unclearReplies = 0;
    b.counter = undefined;
    b.attempt++;
    this.log(b, 'user', 'booking.alternative_picked', { venue: place.name, attempt: b.attempt });
    if (b.venue.route === 'partner') return this.bookWithPartner(b, approvalId);
    if (b.venue.route !== 'whatsapp' || !(await this.d.tools.whatsapp.canMessage(b.venue.ref!))) {
      // The tap was for sending; for a non-opted-in venue we hand the user a link instead.
      b.handoff = b.venue.ref ? { url: this.d.tools.whatsapp.deepLink(b.venue.ref, this.userWrittenText(b)), script: this.userWrittenText(b) } : { script: 'No booking needed.' };
      await this.toHuman(b, 'alternative venue cannot be messaged by Tonightly; link handed to the organiser');
      return b;
    }
    await this.sendRequest(b, approvalId);
    return b;
  }

  private async onJoinWaitlist(b: Booking, approvalId: string): Promise<Booking> {
    this.need(b, ['alternatives']);
    this.d.taps.consume({ approvalId, userId: b.request.organiserId, action: 'join_waitlist', subjectId: b.id });
    await this.sendService(b, `Please add us to the waitlist: ${b.request.partySize} people, name ${b.request.guestFirstName}.`);
    this.go(b, 'waitlisted', 'agent', {});
    return b;
  }

  private async onPayDeposit(b: Booking, payerId: string, payerRef: string, approvalId: string): Promise<Booking> {
    this.need(b, ['deposit_requested']);
    // The payer's own tap; the PIN is then entered on their own phone.
    this.d.taps.consume({ approvalId, userId: payerId, action: 'pay', subjectId: b.id });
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
    if (TERMINAL.includes(b.state)) throw new BookingError(`Cannot cancel in ${b.state}`);
    this.d.taps.consume({ approvalId, userId: b.request.organiserId, action: 'cancel_booking', subjectId: b.id });
    if (b.messagesSent > 0 && b.venue.route === 'whatsapp') {
      await this.sendService(b, `Sorry, we need to cancel the table for ${b.request.partySize} (${b.request.guestFirstName}). Thank you.`, { overCap: true });
    }
    b.timers = [];
    this.go(b, 'cancelled', 'user', {});
    return b;
  }

  private async onChange(b: Booking, ev: { approvalId: string; partySize?: number; start?: string }): Promise<Booking> {
    this.need(b, ['confirmed', 'waiting_reply', 'followed_up', 'confirming']);
    this.d.taps.consume({ approvalId: ev.approvalId, userId: b.request.organiserId, action: 'change_booking', subjectId: b.id });
    b.request = { ...b.request, partySize: ev.partySize ?? b.request.partySize, start: ev.start ?? b.request.start };
    await this.sendService(b, `Change to our table, please: ${b.request.partySize} people, ${fmtLocal(b.request.start, this.tz)}, name ${b.request.guestFirstName}. Please reply YES if that works.`);
    this.go(b, 'confirming', 'agent', { partySize: b.request.partySize, start: b.request.start });
    return b;
  }

  // ---------- helpers ----------

  private async sendRequest(b: Booking, approvalId: string): Promise<void> {
    const ok = await this.sendTemplate(b, 'booking_request_v1', this.templateParams(b), approvalId);
    if (!ok) return;
    const now = this.d.clock.now();
    const follow = this.isPeak(now) ? BOOKING_LIMITS.followUpMinutesPeak : BOOKING_LIMITS.followUpMinutesOffPeak;
    const hardStop = new Date(new Date(b.request.start).getTime() - BOOKING_LIMITS.hardStopHoursBefore * HOUR);
    b.timers = [
      { kind: 'follow_up', at: addMinutes(now, follow).toISOString() },
      { kind: 'stall', at: addMinutes(now, BOOKING_LIMITS.stallMinutes).toISOString() },
      { kind: 'hard_stop', at: hardStop.toISOString() },
    ];
    this.go(b, 'waiting_reply', 'agent', { followUpAt: b.timers[0]!.at, hardStopAt: hardStop.toISOString() });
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
    return `Hello, this is Tonightly's booking assistant (AI) for a guest. Table for ${b.request.partySize}, ${fmtLocal(b.request.start, this.tz)} (${this.windowText(b)} works). Name: ${b.request.guestFirstName}. Reply YES, NO, or another time.`;
  }

  private userWrittenText(b: Booking): string {
    return `Hello, I'd like to book a table for ${b.request.partySize} on ${fmtLocal(b.request.start, this.tz)} (${this.windowText(b)} works). Name: ${b.request.guestFirstName}. Is that possible?`;
  }

  private windowText(b: Booking): string {
    const f = fmtLocal(b.request.windowFrom, this.tz).split(', ')[1];
    const t = fmtLocal(b.request.windowTo, this.tz).split(', ')[1];
    return `${f} to ${t}`;
  }

  private async sendTemplate(b: Booking, name: string, params: Record<string, string>, approvalId?: string): Promise<boolean> {
    if (b.messagesSent >= BOOKING_LIMITS.maxMessagesPerBooking) {
      await this.toHuman(b, 'message cap reached');
      return false;
    }
    const res = await this.d.tools.whatsapp.send({ to: b.venue.ref!, kind: 'template', template: { name, params }, subjectId: b.id, approvalId });
    b.messagesSent++;
    b.cost.add('tool:whatsapp.template', res.costUsd);
    this.log(b, 'agent', 'booking.message_sent', { template: name, text: name === 'booking_request_v1' ? this.requestText(b) : `follow-up: ${this.requestText(b)}`, messageId: res.data.messageId }, res.costUsd);
    return true;
  }

  private async sendService(b: Booking, text: string, opts: { overCap?: boolean } = {}): Promise<boolean> {
    if (b.venue.route !== 'whatsapp') return false;
    if (!opts.overCap && b.messagesSent >= BOOKING_LIMITS.maxMessagesPerBooking) {
      await this.toHuman(b, 'message cap reached');
      return false;
    }
    const full = `Tonightly booking assistant (AI): ${text}`;
    const res = await this.d.tools.whatsapp.send({ to: b.venue.ref!, kind: 'service', text: full, subjectId: b.id });
    b.messagesSent++;
    b.cost.add('tool:whatsapp.service', res.costUsd);
    this.log(b, 'agent', 'booking.message_sent', { text: full, messageId: res.data.messageId }, res.costUsd);
    return true;
  }

  private async askToConfirm(b: Booking): Promise<void> {
    const sent = await this.sendService(b, `To confirm: table for ${b.request.partySize}, ${fmtLocal(b.counter?.start ?? b.request.start, this.tz)}, name ${b.request.guestFirstName}. Please reply YES or NO.`);
    if (sent) this.go(b, 'confirming', 'agent', { reason: 'reply not clear enough to count as confirmed' });
  }

  private async confirm(b: Booking, reason: string): Promise<void> {
    if (b.counter && b.state === 'confirming') b.request = { ...b.request, start: b.counter.start };
    b.timers = [];
    this.go(b, 'confirmed', 'venue', { reason, start: b.request.start });
    await this.tellOrganiser(b, `Confirmed: ${b.venue.name}, ${fmtLocal(b.request.start, this.tz)}, ${b.request.partySize} people, name ${b.request.guestFirstName}.`, ['Add to calendar']);
  }

  private async venueSaidStop(b: Booking): Promise<void> {
    if (b.venue.ref) await this.d.tools.whatsapp.recordStop(b.venue.ref);
    b.timers = [];
    this.go(b, 'venue_stopped', 'venue', { reason: 'venue asked us to stop messaging' });
    await this.tellOrganiser(b, `${b.venue.name} asked not to get messages from Tonightly. You can message or call them yourself.`, ['Message the venue', 'Call them yourself']);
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
      .slice(0, 3)
      .map((p) => p.id);
  }

  private async toHuman(b: Booking, reason: string): Promise<void> {
    b.timers = [];
    if (b.state !== 'human_help') this.go(b, 'human_help', 'system', { reason });
    await this.tellOrganiser(b, 'A Tonightly team member is taking over this booking. We will message you shortly.', []);
  }

  private async tellOrganiser(b: Booking, text: string, buttons: string[]): Promise<void> {
    await this.d.tools.notifier.notify({ userRef: b.request.organiserId, text, buttons, subjectId: b.id });
  }

  private bumpAttempt(b: Booking): boolean {
    const key = b.request.planId ?? b.id;
    const n = (this.attemptsByPlan.get(key) ?? 0) + 1;
    if (n > BOOKING_LIMITS.maxAttemptsPerPlan) return false;
    this.attemptsByPlan.set(key, n);
    return true;
  }

  private isPeak(d: Date): boolean {
    const p = localParts(d, this.tz);
    return [4, 5, 6].includes(p.weekday) && p.hour >= 17 && p.hour < 22;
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

/** Lets the plan manager send follow-ups through the booking agent. */
export function venuePortFor(agent: BookingAgent): { messageVenue(bookingId: string, text: string): Promise<void> } {
  return {
    async messageVenue(bookingId, text) {
      await agent.followUp(bookingId, text);
    },
  };
}
