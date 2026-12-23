/**
 * Ids we put on buttons and list rows. WhatsApp sends them back unchanged when someone
 * taps, so every tap is a structured action, not free text. Format: "v1:<action>:<args>".
 * Ids are never trusted alone: the flow checks the person may act on that plan or booking.
 */
export type Vote = 'in' | 'maybe' | 'pass';

export type Payload =
  | { action: 'join'; planId: string }
  | { action: 'out'; planId: string }
  | { action: 'back'; planId: string }
  | { action: 'votemenu'; planId: string }
  | { action: 'pick'; planId: string; pitchId: string }
  | { action: 'vote'; planId: string; pitchId: string; vote: Vote }
  | { action: 'late'; planId: string }
  /** "Are you 18 or older?": `later` gives no answer, so nothing is saved. */
  | { action: 'age'; planId: string; answer: 'yes' | 'no' | 'later' }
  | { action: 'bk'; bookingId: string; answer: 'yes' | 'no' | 'alt' }
  | { action: 'ctr'; bookingId: string; answer: 'accept' | 'decline' }
  | { action: 'poster'; answer: 'yes' | 'no' }
  | { action: 'stop' };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function encodePayload(p: Payload): string {
  switch (p.action) {
    case 'join':
    case 'out':
    case 'back':
    case 'votemenu':
    case 'late':
      return `v1:${p.action}:${p.planId}`;
    case 'pick':
      return `v1:pick:${p.planId}:${p.pitchId}`;
    case 'vote':
      return `v1:vote:${p.planId}:${p.pitchId}:${p.vote}`;
    case 'age':
      return `v1:age:${p.planId}:${p.answer}`;
    case 'bk':
    case 'ctr':
      return `v1:${p.action}:${p.bookingId}:${p.answer}`;
    case 'poster':
      return `v1:poster:${p.answer}`;
    case 'stop':
      return 'v1:stop';
  }
}

export function decodePayload(id: string): Payload | null {
  const parts = id.split(':');
  if (parts[0] !== 'v1') return null;
  const [, action, a, b, c] = parts;
  const ok = (...xs: Array<string | undefined>) => xs.every((x) => x !== undefined && ID.test(x));
  switch (action) {
    case 'join':
    case 'out':
    case 'back':
    case 'votemenu':
    case 'late':
      return parts.length === 3 && ok(a) ? { action, planId: a! } : null;
    case 'pick':
      return parts.length === 4 && ok(a, b) ? { action, planId: a!, pitchId: b! } : null;
    case 'vote':
      return parts.length === 5 && ok(a, b) && (c === 'in' || c === 'maybe' || c === 'pass') ? { action, planId: a!, pitchId: b!, vote: c } : null;
    case 'age':
      return parts.length === 4 && ok(a) && (b === 'yes' || b === 'no' || b === 'later') ? { action, planId: a!, answer: b } : null;
    case 'bk':
      return parts.length === 4 && ok(a) && (b === 'yes' || b === 'no' || b === 'alt') ? { action, bookingId: a!, answer: b } : null;
    case 'ctr':
      return parts.length === 4 && ok(a) && (b === 'accept' || b === 'decline') ? { action, bookingId: a!, answer: b } : null;
    case 'poster':
      return parts.length === 3 && (a === 'yes' || a === 'no') ? { action, answer: a } : null;
    case 'stop':
      return parts.length === 2 ? { action } : null;
    default:
      return null;
  }
}
