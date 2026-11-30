import type { ResponseOf } from "@tonightly/contracts";

export type Plan = ResponseOf<"getPlan">["plan"];
export type Pitch = ResponseOf<"listPitches">["pitches"][number];
export type VoteValue = ResponseOf<"myVotes">["votes"][number]["value"];
export type Totals = ResponseOf<"planTotals">["totals"];
export type PitchTotals = Totals["pitches"][number];
export type Needs = NonNullable<ResponseOf<"getNeeds">["needs"]>;
export type Availability = ResponseOf<"listAvailability">["answers"][number];
export type Result = ResponseOf<"getResult">["result"];
export type PlaceCard = ResponseOf<"searchPlaces">["places"][number];
export type Place = ResponseOf<"getPlace">["place"];

/** Statuses in which people can still answer, pitch and vote. */
export const OPEN_STATUSES: ReadonlyArray<Plan["status"]> = ["draft", "gathering", "voting"];
export const DECIDED_STATUSES: ReadonlyArray<Plan["status"]> = ["locked", "booking", "booked", "happened"];

export const isOpen = (s: Plan["status"]) => OPEN_STATUSES.includes(s);
export const isDecided = (s: Plan["status"]) => DECIDED_STATUSES.includes(s);
