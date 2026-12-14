/**
 * Demo venues for the booking agent (pb5). Made-up places only: no real venue, number or WhatsApp.
 *
 * A demo venue answers the agent's messages from a fixed script, after a short delay, so the live
 * status screen moves the way a real booking would: sent, seen, the venue's answer, booked. Nothing
 * leaves the server. The script decides what the venue says; the agent still reads the words the
 * normal way (rules first, then the model), so the demo runs the real reading path. One script
 * ("unsure") needs the model: its reading is a recorded answer, so no key is needed.
 */
import type { RecordingSet } from '../model/fixture-provider.js';
import { FixtureProvider } from '../model/fixture-provider.js';
import { normalise } from '../util/text.js';
import { localParts, MINUTE_MS } from './rules.js';
import type { Booking, SendAction } from './state-machine.js';

export const DEMO_SCRIPTS = ['confirms', 'counter', 'full', 'asks_name', 'unsure', 'silent'] as const;
export type DemoScript = (typeof DEMO_SCRIPTS)[number];

/** What each script does, in words (shown to staff and in the docs). */
export const DEMO_SCRIPT_TEXT: Record<DemoScript, string> = {
  confirms: 'Says yes to the request.',
  counter: 'Is full at that time and offers 90 minutes later; says yes when the organiser accepts.',
  full: 'Says it is fully booked.',
  asks_name: 'Asks for the name, then says yes.',
  unsure: 'Gives an unclear answer (read by the recorded model), then says yes when asked to confirm.',
  silent: 'Never answers: the agent nudges once, then offers options.',
};

/** Something the demo venue's side produces after a message: a delivery status or a reply. */
export type DemoDelivery =
  | { kind: 'status'; at: string; key: string; status: 'delivered' | 'read' }
  | { kind: 'reply'; at: string; messageId: string; text: string };

export interface DemoTiming {
  deliveredAfterMs: number;
  readAfterMs: number;
  replyAfterMs: number;
}

/** Quick enough to watch on the status screen, slow enough to see each step. */
export const DEMO_TIMING: DemoTiming = { deliveredAfterMs: 3_000, readAfterMs: 15_000, replyAfterMs: 40_000 };

/** "8pm", "9:30pm": the venue's way of writing a time, in the booking's local time. */
export function venueTime(iso: string, utcOffsetMinutes: number): string {
  const p = localParts(new Date(iso), utcOffsetMinutes);
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const ampm = p.hour < 12 ? 'am' : 'pm';
  return p.minute ? `${h12}:${String(p.minute).padStart(2, '0')}${ampm}` : `${h12}${ampm}`;
}

/** The time a "counter" venue offers instead: 90 minutes after the request. */
export function counterSlot(b: Booking): string {
  return new Date(new Date(b.details.slot).getTime() + 90 * MINUTE_MS).toISOString();
}

/** The words of the "unsure" venue. Only the model can read them; the reading is recorded below. */
export const UNSURE_TEXT = 'Let me check with the manager, I think we can fit you in.';

/** Recorded readings for the demo replies the rules cannot read. Keys match `readReplyByModel`. */
export const DEMO_REPLY_RECORDINGS: RecordingSet = {
  [`booking.read_reply:${normalise(UNSURE_TEXT)}`]: { reply: { kind: 'yes', confidence: 0.6 } },
};

/** The stand-in model for demo bookings: recorded answers only, never a network call. */
export function demoReplyModel(): FixtureProvider {
  return new FixtureProvider(DEMO_REPLY_RECORDINGS);
}

/** The venue's reply to one message, or null when it does not answer that message. */
export function demoReplyText(script: DemoScript, b: Booking, a: Pick<SendAction, 'step'>): string | null {
  const at = venueTime(b.details.slot, b.utcOffsetMinutes);
  switch (a.step) {
    case 'request':
      switch (script) {
        case 'confirms':
          return 'Yes, booked!';
        case 'counter':
          return `We can do ${venueTime(counterSlot(b), b.utcOffsetMinutes)} instead, ${at} is taken.`;
        case 'full':
          return 'Sorry, we are fully booked tonight.';
        case 'asks_name':
          return 'Under what name?';
        case 'unsure':
          return UNSURE_TEXT;
        case 'silent':
          return null;
      }
      return null;
    case 'answer':
    case 'organiser_answer':
      return script === 'asks_name' ? 'Booked, see you!' : null;
    case 'clarify':
      return script === 'unsure' ? 'Yes confirmed' : null;
    case 'counter_accept':
    case 'change':
    case 'running_late':
      return 'Sawa, see you!';
    default:
      // Follow-ups to a silent venue, closing notes, cancels and declines: no answer.
      return null;
  }
}

/** Everything the demo venue's side does after one outbound message, with the time each happens. */
export function demoDeliveries(script: DemoScript, b: Booking, a: SendAction, sentAt: Date, timing: DemoTiming = DEMO_TIMING): DemoDelivery[] {
  const at = (ms: number) => new Date(sentAt.getTime() + ms).toISOString();
  const out: DemoDelivery[] = [
    { kind: 'status', at: at(timing.deliveredAfterMs), key: a.key, status: 'delivered' },
    { kind: 'status', at: at(timing.readAfterMs), key: a.key, status: 'read' },
  ];
  const text = demoReplyText(script, b, a);
  if (text) out.push({ kind: 'reply', at: at(timing.replyAfterMs), messageId: `demo:${a.key}`, text });
  return out;
}

export function isDemoScript(s: string): s is DemoScript {
  return (DEMO_SCRIPTS as readonly string[]).includes(s);
}
