/**
 * The pause switches of the console's Agents page (`agent_pauses`), read where an agent does its work
 * (plan/03 G9). Ask before the work starts, and again before each message leaves; nothing is cached, so
 * a pause counts from the next request. The rule itself is in the database: `private.agent_pauses_on`.
 */
import type { Deps } from "../deps";
import type { Tx } from "./db";

/** The names the console can pause (apps/admin contract `AGENTS`). */
export type AgentName = "finder" | "suggest" | "booking" | "plan_manager" | "take_helper" | "extraction" | "moderation";

export interface AgentPauses {
  /** This agent, or everything, is paused. */
  agent: boolean;
  venue: boolean;
  city: boolean;
}

/** The one city Ask (`askerOf` in modules/ask/stream.ts) and WhatsApp plans answer for today. */
export const ASK_CITY = "nairobi";

export async function pausesOn(tx: Tx, agent: AgentName, at: { placeId?: string; city?: string | null } = {}): Promise<AgentPauses> {
  const [p] = await tx<AgentPauses[]>`
    select agent, venue, city from private.agent_pauses_on(${agent}, ${at.placeId ?? null}::uuid, ${at.city ?? null})`;
  return p!;
}

export const anyPause = (p: AgentPauses): boolean => p.agent || p.venue || p.city;

/** Whether staff have paused this agent, everything, or this agent's work in this city. */
export async function agentOff(deps: Deps, agent: AgentName, city?: string | null): Promise<boolean> {
  return anyPause(await deps.db.service(null, (tx) => pausesOn(tx, agent, { city })));
}

/** What people read. Plain, and never why: the reason staff typed is theirs. */
export const OFF = {
  ask: "Tilly is off for now. You can still search our places and events.",
  guestAsk: "Tilly is off for now. You can still suggest a place to the group yourself.",
  picks: "Tilly is off for now. Pick a place yourself, or try again later.",
  booking: "Booking with Tilly is off for now. Message or call the venue yourself.",
  bookingVenue: "Tilly can't message this venue for now. Message or call them yourself.",
  bookingReading: "Tilly can't message this venue just now. Try again in a minute.",
  bookingCity: "Booking with Tilly is off in this city for now. Message or call the venue yourself.",
  chatPlan: "Tilly is off for now, so nothing in your plan has changed. Try again later. You can still call it off.",
  takeDraft: "Help with writing is off for now. You can still write and post your Take yourself.",
  voice: "Voice notes are off for now. Type instead.",
} as const;

/** The booking agent's line for the pause that is on. */
export const bookingOffLine = (p: AgentPauses): string => (p.agent ? OFF.booking : p.venue ? OFF.bookingVenue : OFF.bookingCity);
