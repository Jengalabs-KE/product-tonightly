/**
 * The live booking status (F14): what the organiser sees while Tilly books, from the machine's booking.
 * One function, shared by the API and the app, so the screen never works out a state on its own.
 *
 * Plain words, numbers first (brand voice for booking and money). Only the buttons the machine allows
 * in the current state are offered; the venue's own words are never shown here (they are quoted by
 * message id elsewhere).
 */
import { venueTime } from './demo-venues.js';
import { noteWaiting, venueTold, venueWritten, WITHDRAWABLE, TERMINAL_STATES, type Booking, type BookingState } from './state-machine.js';

export type StatusTone = 'ready' | 'waiting' | 'action' | 'good' | 'ended';
export type StatusAction = 'send' | 'withdraw' | 'accept_counter' | 'decline_counter' | 'keep_waiting' | 'cancel' | 'replan' | 'call_yourself';
export type StatusStepId = 'asked' | 'seen' | 'answered' | 'booked';

export interface StatusStep {
  id: StatusStepId;
  label: string;
  done: boolean;
}

export interface BookingStatus {
  state: BookingState;
  tone: StatusTone;
  headline: string;
  detail: string;
  steps: StatusStep[];
  /** The venue's other time, while the organiser can still take it. */
  counter: { slot: string; partySize: number; expiresAt: string } | null;
  confirmed: { slot: string; partySize: number; by: 'venue' | 'human' | 'user_reported' } | null;
  deposit: { amountMinor: number | null; currency: string } | null;
  actions: StatusAction[];
  final: boolean;
}

const ASKED: readonly BookingState[] = ['sent', 'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info', 'counter_offered', 'deposit_info', 'human_review', 'confirmed', 'declined', 'no_reply', 'cancelled_by_user', 'cancelled_by_venue', 'completed', 'no_show'];
const SEEN: readonly BookingState[] = ['read', 'waiting', 'clarifying', 'needs_info', 'counter_offered', 'deposit_info', 'human_review', 'confirmed', 'declined', 'cancelled_by_user', 'cancelled_by_venue', 'completed', 'no_show'];

function money(minor: number | null, currency: string): string {
  if (minor === null) return 'a deposit';
  return `${currency} ${Math.round(minor / 100).toLocaleString('en-US')}`;
}

/** The note went, and the host has not said yet that it arrived (`venueWritten`). "Told" is said only then (`venueTold`). */
const WROTE = 'We wrote to the venue that you no longer need the table.';
/** The note did not go, or came back. */
const NOT_TOLD = 'The venue has not been told. Call them if they expect you.';
const NOT_TOLD_YET = 'The venue has not been told yet. We tell them as soon as we can. Call them if they expect you.';

/** The line for a venue that should have heard the table is not needed and has not, or null. */
export function notToldLine(b: Booking): string | null {
  if (!b.closingNote || b.closingNote.state === 'sent') return null;
  return noteWaiting(b) ? NOT_TOLD_YET : NOT_TOLD;
}

/** What became of the note that says the table is not needed, until it arrived: not told, or only written. Null: told, or no note. */
export function noteLine(b: Booking): string | null {
  return notToldLine(b) ?? (venueWritten(b) && !venueTold(b) ? WROTE : null);
}

/** The venue has the request and we wait for its answer. */
export const AWAITS_ANSWER: readonly BookingState[] = ['sending', 'sent', 'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'human_review', 'no_reply'];
const ALSO_WROTE: readonly BookingState[] = ['needs_info', 'counter_offered', 'deposit_info', 'confirmed'];
const CHECKING = { headline: 'Our team is checking the venue’s answer', detail: 'A person reads unclear answers. You hear from us soon.' };

/** `wrote`: the venue wrote something that nobody has read yet, or that waits for a person. The machine does not know of it. */
export function bookingStatus(b: Booking, opts: { wrote?: boolean } = {}): BookingStatus {
  const t = (iso: string) => venueTime(iso, b.utcOffsetMinutes);
  const n = b.details.partySize;
  const at = t(b.details.slot);
  const openCounter = b.state === 'counter_offered' && b.counter && !b.counter.acceptKey ? b.counter : null;
  const final = TERMINAL_STATES.includes(b.state) || b.state === 'send_failed';
  const asked = b.messagesSent > 0 && ASKED.includes(b.state);
  const seen = SEEN.includes(b.state) || (b.state === 'followed_up' && b.delivered);
  const answered = b.venueAnswered || (opts.wrote === true && (AWAITS_ANSWER.includes(b.state) || ALSO_WROTE.includes(b.state) || b.state === 'expired'));
  const booked = b.state === 'confirmed' || b.state === 'completed';
  const steps: StatusStep[] = [
    { id: 'asked', label: 'Tilly asked the venue', done: asked },
    { id: 'seen', label: 'The venue saw it', done: seen || answered },
    { id: 'answered', label: 'The venue answered', done: answered },
    { id: 'booked', label: 'Booked', done: booked },
  ];

  let tone: StatusTone = 'waiting';
  let headline: string;
  let detail = '';
  const actions: StatusAction[] = [];
  switch (b.state) {
    case 'draft':
      tone = 'ready';
      headline = `Ready to ask for a table for ${n} at ${at}`;
      detail = 'Nothing goes to the venue until you tap Send request.';
      actions.push('send');
      break;
    case 'approved':
    case 'sending':
      headline = 'Sending your request';
      detail = b.timers.some((x) => x.kind === 'queued_send') ? 'Venues get requests from 9am. Tilly sends it then.' : 'Tilly is messaging the venue now.';
      break;
    case 'sent':
    case 'delivered':
      headline = `Tilly asked for a table for ${n} at ${at}`;
      detail = 'Waiting for the venue to see it.';
      break;
    case 'read':
    case 'waiting':
      headline = 'Waiting for the venue’s answer';
      detail = 'Venues usually answer within 20 minutes. We tell you the moment they do.';
      break;
    case 'followed_up':
      if (b.undelivered?.includes('followup')) {
        headline = 'No answer from the venue yet';
        detail = 'Wait a little longer, try another place, or call them.';
        break;
      }
      headline = 'Tilly nudged the venue once';
      detail = 'No answer yet. Tilly sends one reminder, never more.';
      break;
    case 'clarifying':
      headline = 'Checking a detail';
      detail = 'The answer was not clear, so Tilly asked the venue to confirm in one word.';
      if (b.undelivered?.includes('clarify')) detail = 'A person reads unclear answers. You hear from us soon.';
      break;
    case 'needs_info':
      tone = 'action';
      headline = 'The venue asked something only you can answer';
      detail = 'Call them, or withdraw the request.';
      actions.push('call_yourself');
      break;
    case 'counter_offered':
      if (openCounter) {
        tone = 'action';
        headline = `They can do ${t(openCounter.slot)} for ${openCounter.partySize}. Take it?`;
        detail = `They hold it until ${t(openCounter.expiresAt)}. Nothing changes unless you tap.`;
        actions.push('accept_counter', 'decline_counter');
      } else {
        headline = `Tilly said yes to ${t(b.counter!.slot)}`;
        detail = 'Waiting for the venue to get it.';
      }
      break;
    case 'deposit_info':
      tone = 'action';
      headline = `The venue asks for ${money(b.deposit?.amountMinor ?? null, b.deposit?.currency ?? 'KES')}`;
      detail = 'Plansy never takes the money. Pay the venue directly only if you want the table.';
      actions.push('call_yourself');
      break;
    case 'human_review':
      ({ headline, detail } = CHECKING);
      break;
    case 'confirmed': {
      tone = 'good';
      const c = b.confirmed!;
      headline = `Booked: ${c.partySize} at ${t(c.slot)}`;
      detail = c.by === 'user_reported' ? 'Confirmed by you.' : c.by === 'human' ? 'Our desk got a yes from the venue. Your friends can see it on the plan.' : 'The venue confirmed. Your friends can see it on the plan.';
      actions.push('cancel');
      break;
    }
    case 'declined':
      tone = 'ended';
      headline = 'They can’t take you this time';
      detail = 'Pick another place, or ask Tilly for one.';
      actions.push('replan');
      break;
    case 'no_reply':
      tone = 'action';
      headline = 'No answer from the venue yet';
      detail = b.closedToVenue ? 'We no longer ask for a table there. Try another place, or call them.' : 'Wait a little longer, try another place, or call them.';
      if (!b.keptWaiting && !b.closedToVenue) actions.push('keep_waiting');
      actions.push('replan', 'call_yourself');
      break;
    case 'expired':
      tone = 'ended';
      headline = b.requestKey ? 'Too close to the time to keep asking' : 'Your request did not go out in time';
      detail = b.requestKey ? 'Call the venue, or walk in.' : 'The venue never got it. Call them, or walk in.';
      actions.push('call_yourself', 'replan');
      break;
    case 'send_failed':
      tone = 'ended';
      headline = b.requestKey ? 'We couldn’t reach the venue' : 'Your request was not sent';
      detail = 'Call them yourself, or pick another place.';
      actions.push('call_yourself', 'replan');
      break;
    case 'withdrawn':
      tone = 'ended';
      headline = 'Request withdrawn';
      detail = venueTold(b)
        ? 'The venue was told you no longer need the table.'
        : venueWritten(b) ? WROTE : b.firstSentAt ? notToldLine(b) ?? NOT_TOLD : 'The venue never got the request, so there is nothing to tell them.';
      actions.push('replan');
      break;
    case 'cancelled_by_user':
      tone = 'ended';
      headline = 'Booking cancelled';
      detail = !b.venueNotTold ? 'The venue was told.' : noteWaiting(b) ? NOT_TOLD_YET : b.closingNote?.state === 'sent' ? WROTE : 'The venue has not been told yet. Call them.';
      if (b.venueNotTold) actions.push('call_yourself');
      actions.push('replan');
      break;
    case 'cancelled_by_venue':
      tone = 'ended';
      headline = 'The venue cancelled';
      detail = 'Pick another place, or ask Tilly for one.';
      actions.push('replan');
      break;
    case 'venue_opted_out':
      tone = 'ended';
      headline = 'This venue takes no messages from Plansy';
      detail = 'Call them yourself, or pick another place.';
      actions.push('call_yourself', 'replan');
      break;
    case 'completed':
      tone = 'good';
      headline = 'Done. Hope it was a good night';
      break;
    default:
      tone = final ? 'ended' : 'waiting';
      headline = 'Booking';
  }
  if (opts.wrote) {
    if (AWAITS_ANSWER.includes(b.state)) {
      tone = 'waiting';
      ({ headline, detail } = CHECKING);
    } else if (b.state === 'expired') detail = 'The venue wrote back, but our team could not check the answer in time. Nothing is booked. Call them, or walk in.';
    // The desk's own yes comes after it read the words.
    else if (ALSO_WROTE.includes(b.state) && b.confirmed?.by !== 'human') detail = `${detail} The venue also wrote something that our team is still checking.`;
  }
  // Also where the headline is about something else: never silent about a venue that still expects the group.
  if (['declined', 'no_reply', 'expired'].includes(b.state) && notToldLine(b)) detail = `${detail} ${notToldLine(b)}`;
  if (WITHDRAWABLE.includes(b.state) && !final && b.state !== 'draft' && !actions.includes('withdraw')) actions.push('withdraw');

  return {
    state: b.state,
    tone,
    headline,
    detail,
    steps,
    counter: openCounter ? { slot: openCounter.slot, partySize: openCounter.partySize, expiresAt: openCounter.expiresAt } : null,
    confirmed: b.confirmed ? { slot: b.confirmed.slot, partySize: b.confirmed.partySize, by: b.confirmed.by } : null,
    deposit: b.deposit ? { amountMinor: b.deposit.amountMinor, currency: b.deposit.currency } : null,
    actions,
    final,
  };
}
