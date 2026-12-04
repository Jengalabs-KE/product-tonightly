import { createPeopleDemo, CREW, type PeopleDemo } from '../../src/people/sim.js';
import { encodePeopleTap, type PeopleTap } from '../../src/people/payload.js';

export { createPeopleDemo, CREW };
export type { PeopleDemo };

/** Friday 4 Dec 2026, 12:00 in Nairobi: the cutoff of a Friday 8pm plan made on Thursday morning. */
export const CUTOFF = '2026-12-04T09:00:00.000Z';
export const LOCK_TIME = '2026-12-04T09:20:00.000Z';
export const FRI_8PM = '2026-12-04T17:00:00.000Z';

export const FRIEND_CAP = 4;

type Phone = string;

/** Starts "dinner Friday at 8", the organiser says yes, and returns the open plan. */
export async function openPlan(d: PeopleDemo, text = 'start planning dinner Friday at 8', phone: Phone = CREW.wanjiru.phone) {
  await d.say(phone, text, CREW.wanjiru.name);
  const s = d.sessions().at(-1)!;
  await tapAs(d, phone, { action: 'cy', sessionId: s.id });
  return d.sessions().at(-1)!;
}

export async function tapAs(d: PeopleDemo, phone: Phone, t: PeopleTap): Promise<void> {
  await (t.action === 'vote' || t.action === 'pick' ? d.pickId(phone, encodePeopleTap(t)) : d.tapId(phone, encodePeopleTap(t)));
}

/** A friend sends JOIN and says yes to the notice. */
export async function friendJoins(d: PeopleDemo, phone: Phone, name: string, code: string, sessionId: string): Promise<void> {
  await d.say(phone, `JOIN ${code}`, name);
  await tapAs(d, phone, { action: 'cy', sessionId });
}

/** How many messages went to this number, and which of them were not the one confirmation after STOP. */
export const count = (d: PeopleDemo, phone: Phone) => d.sentTo(phone).length;

