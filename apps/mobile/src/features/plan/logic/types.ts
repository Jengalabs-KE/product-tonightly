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
