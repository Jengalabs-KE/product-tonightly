/**
 * Huddle engine v2: the group loop of `docs/product/04-group-decision.md` (G0)
 * and `plan/12` sections 1.0 to 1.9. Pure functions; every time is a K number
 * from `ktable.ts`.
 *
 * v1 (the rest of this package) stays as it is until the API moves over (G3).
 */
import { makeConfig } from "../config.js";

export * from "./types.js";
export * from "./ktable.js";
export {
  voters,
  latestVotes,
  latestPicks,
  tally,
  applyStep1,
  decideSimple,
  decideOpen,
  conciergePickWhy,
  type CantResult,
  type SimpleInput,
  type OpenInput,
} from "./decide.js";
export {
  stateAtShare,
  checkSetup,
  canAct,
  decideSlot,
  decidePlan,
  cutoffOf,
  rsvpByOf,
  isAtLockConfirm,
  lockAtOf,
  headCount,
  lockStep,
  everyoneVoted,
  justPick,
  decidedInChat,
  confirmLeader,
  type SetupProblem,
  type Action,
  type Refusal,
  type SlotAnswer,
  type SlotDecision,
  type PlanInput,
  type PlanDecision,
  type LockStep,
  type PickResult,
} from "./plan.js";
export {
  nextAfterDecline,
  repickEligibility,
  askLapsesAt,
  swapWhy,
  canStartQuickRepick,
  quickRepick,
  helperCandidates,
  headCountChange,
  type NextPlace,
  type RepickAsk,
  type AskGround,
  type AskContext,
  type AskRefusal,
  type QuickRepickRefusal,
  type QuickRepickInput,
  type QuickRepickResult,
} from "./repick.js";

export {
  checkPitchUntil,
  phaseOf,
  canActInFlow,
  nextActionOf,
  voteResult,
  canReject,
  simplyDecide,
  mayDecide,
  organiserDecides,
  type Phase,
  type PitchTimeProblem,
  type FlowRefusal,
  type NextAction,
  type Proposal,
  type VoteResult,
  type Reject,
  type RejectRefusal,
  type SimplyDecided,
  type OrganiserAct,
  type DecideRefusal,
} from "./flow.js";
export {
  reminderTimes,
  owesAnswer,
  whoToRemind,
  remindersDue,
  nudgeTargets,
  stillComingAt,
  stillComingAsk,
  goingCount,
  answerStillComing,
  alertAudience,
  type ReminderSlot,
  type SentKeys,
  type Attendance,
  type StillComing,
  type Attendee,
  type StillComingResult,
  type ChangeKind,
} from "./night.js";

/**
 * Config for the v1 fit score as v2 uses it (04 "The fit score"): no
 * stand-in votes, and a stored Love scores as In (0.8).
 */
export const V2_FIT_CONFIG = makeConfig({ standInVote: false, voteValues: { love: 0.8 } });
