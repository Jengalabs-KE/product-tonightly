import type { MessageKind, PeopleConfig, Participant, Session } from './types.js';

/**
 * The message cap (plan/13: at most 4 messages a friend a plan). One rule, in one place.
 *
 * - A friend never gets more than `friendCap` messages for one plan. Everything Tilly sends counts:
 *   the consent question, the welcome and vote, "It's on", the reminder, a cancel notice, an
 *   answer to a question. The only message outside the cap is the one confirmation after STOP, which the
 *   gateway sends (people/README.md says why).
 * - Two messages are kept a slot: "It's on" and the reminder. Anything optional (a thanks, a status
 *   answer, a second vote prompt) goes only if it leaves those slots free. So a friend who needs the
 *   consent question gets: consent, one welcome-and-vote message, "It's on", one reminder.
 * - The organiser is not a friend: a larger safety net, with the same idea (the decision, the booking
 *   news and the reminder are kept slots).
 */

/** Kinds that must still be able to go out; optional kinds leave room for them. */
const RESERVED_FRIEND: MessageKind[] = ['its_on', 'reminder'];
const RESERVED_ORGANISER: MessageKind[] = ['decide', 'handoff', 'reminder'];

/** Kinds that are sent when something has happened that the person has to know, so they only need a free slot. */
const MUST_KINDS = new Set<MessageKind>(['consent', 'consent_no', 'its_on', 'reminder', 'cancelled', 'ended', 'decide', 'handoff', 'walk_in', 'started', 'share', 'need_time', 'pick_another']);

export function capFor(p: Participant, cfg: PeopleConfig): number {
  return p.role === 'organiser' ? cfg.organiserCap : cfg.friendCap;
}

/** Reserved kinds this person has not had yet and may still get. */
function pendingReserved(s: Session, p: Participant): number {
  if (s.status === 'cancelled' || s.status === 'closed') return 0;
  const list = p.role === 'organiser' ? RESERVED_ORGANISER : RESERVED_FRIEND;
  let n = 0;
  for (const k of list) {
    if (p.sentKinds.includes(k)) continue;
    if (k === 'its_on' && (s.status === 'on' || s.itsOnSent)) continue;
    if (k === 'decide' && s.status !== 'collecting' && s.status !== 'needs_time' && s.status !== 'pending_consent') continue;
    if (k === 'handoff' && s.handoff) continue;
    if (k === 'reminder' && (s.reminderSent || !s.startsAt)) continue;
    n++;
  }
  return n;
}

export function canSend(s: Session, p: Participant, kind: MessageKind, cfg: PeopleConfig): boolean {
  if (p.stopped) return false;
  if (p.consent === 'no' && kind !== 'consent_no') return false;
  if (p.consent === 'pending' && kind !== 'consent' && kind !== 'ended') return false;
  const cap = capFor(p, cfg);
  if (p.sent >= cap) return false;
  if (MUST_KINDS.has(kind)) return true;
  return p.sent + pendingReserved(s, p) < cap;
}

export function messagesSent(s: Session): Record<string, number> {
  return Object.fromEntries(Object.values(s.participants).map((p) => [p.hash, p.sent]));
}
