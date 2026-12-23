export * from "./types.js";
export { DEFAULT_CONFIG, makeConfig, configFor, type EngineConfig, type DeepPartial } from "./config.js";
export {
  inMemberIds,
  isIn,
  answerTime,
  cantMakeIt,
  rejoin,
  joinPlan,
  handOverOrganiser,
  organiserLeaves,
} from "./plan.js";
export {
  timeOptions,
  confirmWindow,
  autoConfirmWindow,
  activeWindow,
  bookingSlots,
  memberRanges,
  intersect,
  covers,
  mergeRanges,
  openFor,
  closedDuring,
  CLOSED_WORDS,
  type Closed,
  type TimeBand,
} from "./time.js";
export {
  pitchLimit,
  addPitch,
  removePitch,
  activePitches,
  pitchesLeft,
  pooledPlaceIds,
  pitchersByPlace,
  type AddPitchResult,
  type AddPitchContext,
  type PitchRejection,
} from "./pitches.js";
export { fromHuddleWord, toHuddleWord, swipeToVote, countedVotes } from "./votes.js";
export {
  checkPlace,
  dietSupport,
  explainBlockers,
  isPersonal,
  hasUnconfirmedNeeds,
  type FilterResult,
  type FilterContext,
} from "./filters.js";
export { mergeTaste, tasteMatch, placeFeatures, type MergeOptions } from "./taste.js";
export { scorePlace, reach, budgetComfort, qualityScore, freshness, type ScoreContext } from "./scoring.js";
export { breakTie, updateCredits } from "./fairness.js";
export {
  defaultDeadline,
  effectiveDeadline,
  lastClose,
  turnout,
  lockStatus,
  extendDeadline,
  lockEarly,
  organiserAlone,
  canDecideNow,
  nudgeTimes,
  whoToNudge,
  type LockAction,
  type Turnout,
  type NudgeStep,
} from "./lock.js";
export { decide, scoreAll, pickOther, nextBest, reasonsFor, summaryFor, fitsBudgetsGiven, type DecideInput } from "./decide.js";
export { replan, scoreForSameGroup, resolveQuickRevote, type ReplanInput, type ReplanOption } from "./replan.js";
export * as v2 from "./v2/index.js";

export { simulate as simulateV2, makeGroup as makeV2Group, reportLines as v2ReportLines, type SimOptions, type SimProblem, type SimReport, type SimGroup } from "./simulate-v2.js";
export {
  BOOKING_TRUST,
  mayBook,
  venueRecord,
  type OrganiserRecord,
  type BookingRefusal,
  type MayBook,
  type VenueAsk,
  type VenueRecord,
} from "./booking-trust.js";
