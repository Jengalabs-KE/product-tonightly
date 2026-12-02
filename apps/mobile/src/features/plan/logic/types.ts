// The Plan shapes the screens use, straight from packages/contracts (one source of truth).
import type { ResponseOf } from "@tonightly/contracts";

export type Plan = ResponseOf<"getPlan">["plan"];
export type PlanStatus = Plan["status"];
export type PlanMember = Plan["members"][number];
export type PlanSummary = ResponseOf<"listPlans">["plans"][number];
export type Pitch = ResponseOf<"listPitches">["pitches"][number];
export type MyVote = ResponseOf<"myVotes">["votes"][number];
export type VoteValue = MyVote["value"];
export type Totals = ResponseOf<"planTotals">["totals"];
export type PitchTotals = Totals["pitches"][number];
export type Result = ResponseOf<"getResult">["result"];
export type AvailabilityList = ResponseOf<"listAvailability">;
export type Availability = AvailabilityList["answers"][number];
export type Needs = NonNullable<ResponseOf<"getNeeds">["needs"]>;
export type PlanMessage = ResponseOf<"listMessages">["messages"][number];
export type CrewSummary = ResponseOf<"listCrews">["crews"][number];
export type Crew = ResponseOf<"getCrew">["crew"];
export type PlaceCard = ResponseOf<"searchPlaces">["places"][number];
export type Place = ResponseOf<"getPlace">["place"];

/**
 * What the screens need to know about a booking, from either route: the phone's own record (B14's
 * stand-in) or G4's self-booking contract (`packages/contracts/src/bookings.ts`, `Booking`). The
 * state words are the booking log's (plan/12 2.1, 2.3).
 */
export interface BookingView {
  state: string;
  route: "call" | "message" | "walk_in" | "agent";
  intent: "hold" | "request";
  venue: string;
  code: string | null;
  /** The table time, ms. */
  slot: number | null;
  partySize: number | null;
  /** The plan card's words ("Confirmed by you", "Booked with Plansy"). */
  label: string | null;
  /** Outside the standing approval: why the organiser is asked. */
  approvalNeeded: string[] | null;
  /** The venue's own hold limit, in its words ("5:00pm"). */
  holdLimit: string | null;
  /** The last log line's `what`: "still_on_check" marks a table released by K14. */
  cause: string | null;
}
