import { z } from "zod";
import * as Act from "./activities";
import * as A from "./auth";
import * as Ad from "./advisory";
import * as Ap from "./approvals";
import * as Bz from "./buzz";
import { Ok, PageQuery, StaffRole, Uuid } from "./common";
import * as C from "./crews";
import * as D from "./discovery";
import * as P from "./people";
import * as Pl from "./places";
import * as Pn from "./plans";
import * as S from "./system";
import * as T from "./trending";
import { nightRoutes, plannedWithRoutes, squareUpRoutes, uploadRoutes } from "./night";
import { notifyRoutes } from "./notify";
import { tierRoutes } from "./tiers";
import { guestAdminRoutes, guestRoutes } from "./guests";
import { guestDataRoutes } from "./guest-data";
import * as Id from "./i-decide";
import { albumRoutes, guestAlbumRoutes } from "./album";
import { partyRoutes } from "./parties";
import { submissionRoutes } from "./submissions";
// ps29 editorial lane
import { editorialRoutes } from "./editorial";
// pt28 table and ticket alerts
import { freedAlertRoutes } from "./alerts";
// pf22 report a problem, claim this page
import { listingRoutes } from "./listings";
import { feedbackRoutes } from "./feedback";
import { termsRoutes } from "./terms";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Who may call a route.
 * - public: anyone; a token is used if sent.
 * - user: any signed-in account, web guests included.
 * - member: a full account (not a web guest).
 * - staff: a staff role row, one of `staffRoles`.
 */
export type Access = "public" | "user" | "member" | "staff";

/** Rate-limit classes; the API holds the numbers (apps/api/src/lib/limits.ts). */
export type LimitClass =
  | "otp_start"
  | "otp_verify"
  | "token"
  | "read"
  | "write"
  | "plan_create"
  | "pitch"
  | "vote"
  | "chat"
  | "follow"
  | "preview"
  | "approval"
  | "staff";

export interface RouteDef {
  method: Method;
  path: string;
  access: Access;
  staffRoles?: readonly StaffRole[];
  limit: LimitClass;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
  /** Success status. */
  status: 200 | 201 | 202;
  summary: string;
}

const r = <const T extends RouteDef>(def: T): T => def;

const PlanParams = z.strictObject({ planId: Uuid });
const WordsParams = z.strictObject({ planId: Uuid, wordsId: Uuid });
const PitchParams = z.strictObject({ planId: Uuid, pitchId: Uuid });
const PlanUserParams = z.strictObject({ planId: Uuid, userId: Uuid });
const CrewParams = z.strictObject({ crewId: Uuid });
const CrewUserParams = z.strictObject({ crewId: Uuid, userId: Uuid });
const UserParams = z.strictObject({ userId: Uuid });

export const routes = {
  // System ------------------------------------------------------------------------------------
  health: r({ method: "GET", path: "/health", access: "public", limit: "read", response: S.Health, status: 200,
    summary: "Is the API up, can it reach the database, and when was a worker last seen." }),
  version: r({ method: "GET", path: "/version", access: "public", limit: "read", response: S.Version, status: 200,
    summary: "API, contract and engine versions." }),

  // Sign-in ------------------------------------------------------------------------------------
  otpStart: r({ method: "POST", path: "/auth/otp/start", access: "public", limit: "otp_start",
    body: A.OtpStartBody, response: A.OtpStartResponse, status: 202,
    summary: "Send a 6-digit sign-in code by SMS. Same answer whether or not the number has an account." }),
  otpVerify: r({ method: "POST", path: "/auth/otp/verify", access: "public", limit: "otp_verify",
    body: A.OtpVerifyBody, response: A.Session, status: 200,
    summary: "Check the code and sign in. Creates the account (or a web guest) if the number is new." }),
  refresh: r({ method: "POST", path: "/auth/refresh", access: "public", limit: "token",
    body: A.RefreshBody, response: A.Session, status: 200,
    summary: "Swap a refresh token for a new session. Each refresh token is swapped once; after a lost answer the same device may send it again and gets the same new one." }),
  signOut: r({ method: "POST", path: "/auth/sign-out", access: "user", limit: "token", response: Ok, status: 200,
    summary: "End this session." }),
  signOutEverywhere: r({ method: "POST", path: "/auth/sign-out/everywhere", access: "user", limit: "token",
    response: A.EndedSessions, status: 200,
    summary: "End every one of your sessions, this one too. Old access and refresh tokens stop working at once." }),
  googleSignIn: r({ method: "POST", path: "/auth/google", access: "public", limit: "otp_verify",
    body: A.GoogleSignInBody, response: A.Session, status: 200, summary: "Sign in with a Google ID token." }),
  appleSignIn: r({ method: "POST", path: "/auth/apple", access: "public", limit: "otp_verify",
    body: A.AppleSignInBody, response: A.Session, status: 200, summary: "Sign in with an Apple ID token." }),
  listSessions: r({ method: "GET", path: "/auth/sessions", access: "user", limit: "read",
    response: A.SessionList, status: 200, summary: "Your signed-in devices." }),
  endSession: r({ method: "DELETE", path: "/auth/sessions/:sessionId", access: "user", limit: "write",
    params: z.strictObject({ sessionId: Uuid }), response: Ok, status: 200, summary: "Sign one of your devices out." }),

  // Staff ----------------------------------------------------------------------------------------
  staffListRoles: r({ method: "GET", path: "/staff/roles", access: "staff", staffRoles: ["ops", "founder"], limit: "staff",
    response: A.StaffRoleList, status: 200, summary: "Every staff role." }),
  staffGrantRole: r({ method: "POST", path: "/staff/roles", access: "staff", staffRoles: ["founder"], limit: "staff",
    body: A.GrantStaffRoleBody, response: A.StaffRoleRow, status: 201, summary: "Give someone a staff role (founder only; logged)." }),
  staffRevokeRole: r({ method: "DELETE", path: "/staff/roles/:userId/:role", access: "staff", staffRoles: ["founder"],
    limit: "staff", params: z.strictObject({ userId: Uuid, role: StaffRole }), response: Ok, status: 200,
    summary: "Take a staff role away (founder only; logged)." }),
  staffEndUserSessions: r({ method: "POST", path: "/staff/users/:userId/sign-out", access: "staff",
    staffRoles: ["ops", "founder"], limit: "staff", params: UserParams, response: A.EndedSessions, status: 200,
    summary: "Sign a person out everywhere (lost device, abuse; logged)." }),

  // You ------------------------------------------------------------------------------------------
  getMe: r({ method: "GET", path: "/me", access: "user", limit: "read", response: A.Me, status: 200, summary: "Your account." }),
  updateMe: r({ method: "PATCH", path: "/me", access: "user", limit: "write", body: P.UpdateMeBody, response: A.Me,
    status: 200, summary: "Change your name, handle, city, language, photo or \"I'm under 18\"." }),
  getMyProfile: r({ method: "GET", path: "/me/profile", access: "user", limit: "read", response: P.Profile, status: 200,
    summary: "Your public profile and privacy settings." }),
  updateMyProfile: r({ method: "PATCH", path: "/me/profile", access: "member", limit: "write",
    body: P.UpdateProfileBody, response: P.Profile, status: 200, summary: "Change your profile or privacy settings." }),
  getMySensitive: r({ method: "GET", path: "/me/sensitive", access: "user", limit: "read",
    response: P.SensitiveResponse, status: 200, summary: "Your allergies, diet, faith rules and the rest. Only you see this." }),
  putMySensitive: r({ method: "PUT", path: "/me/sensitive", access: "user", limit: "write", body: P.PutSensitiveBody,
    response: P.SensitiveResponse, status: 200, summary: "Set your sensitive profile. Needs the sensitive_profile consent, except for the spending limit and the areas you can't travel to." }),
  getMyTaste: r({ method: "GET", path: "/me/taste", access: "member", limit: "read",
    response: P.MyTasteResponse, status: 200, summary: "Your own taste picks, as saved on the account." }),
  putMyTaste: r({ method: "PUT", path: "/me/taste", access: "member", limit: "write", body: P.PutTasteBody,
    response: P.TasteResponse, status: 200, summary: "Set your starting taste from the sign-up taste pick." }),
  getUser: r({ method: "GET", path: "/users/:userId", access: "user", limit: "read", params: UserParams,
    response: P.PublicProfile, status: 200, summary: "Someone's public profile, if their settings allow it." }),
  registerDevice: r({ method: "POST", path: "/me/devices", access: "member", limit: "write",
    body: P.RegisterDeviceBody, response: P.DeviceResponse, status: 201, summary: "Register this phone for push." }),
  removeDevice: r({ method: "DELETE", path: "/me/devices/:deviceId", access: "member", limit: "write",
    params: z.strictObject({ deviceId: Uuid }), response: Ok, status: 200, summary: "Stop push to a device." }),

  // Consent --------------------------------------------------------------------------------------
  listConsents: r({ method: "GET", path: "/me/consents", access: "user", limit: "read", response: P.ConsentList,
    status: 200, summary: "Your current answer for each consent." }),
  recordConsent: r({ method: "POST", path: "/me/consents", access: "user", limit: "write",
    body: P.RecordConsentBody, response: P.ConsentResponse, status: 201,
    summary: "Give or withdraw a consent. Withdrawing sensitive_profile clears it at once." }),

  // Crews ----------------------------------------------------------------------------------------
  createCrew: r({ method: "POST", path: "/crews", access: "member", limit: "write", body: C.CreateCrewBody,
    response: C.CrewResponse, status: 201, summary: "Start a Crew." }),
  listCrews: r({ method: "GET", path: "/crews", access: "user", limit: "read", response: C.CrewList, status: 200,
    summary: "Your Crews." }),
  getCrew: r({ method: "GET", path: "/crews/:crewId", access: "user", limit: "read", params: CrewParams,
    response: C.CrewResponse, status: 200, summary: "A Crew you are in." }),
  updateCrew: r({ method: "PATCH", path: "/crews/:crewId", access: "member", limit: "write", params: CrewParams,
    body: C.UpdateCrewBody, response: C.CrewResponse, status: 200, summary: "Rename a Crew (owner)." }),
  addCrewMember: r({ method: "POST", path: "/crews/:crewId/members", access: "member", limit: "write",
    params: CrewParams, body: C.AddCrewMemberBody, response: C.CrewResponse, status: 201,
    summary: "Add someone who follows you, or who is in a Crew with you (owner)." }),
  removeCrewMember: r({ method: "DELETE", path: "/crews/:crewId/members/:userId", access: "user", limit: "write",
    params: CrewUserParams, response: Ok, status: 200, summary: "Leave a Crew, or remove someone (owner)." }),
  deleteCrew: r({ method: "DELETE", path: "/crews/:crewId", access: "member", limit: "write", params: CrewParams,
    response: Ok, status: 200, summary: "Delete a Crew (owner)." }),
  getCrewLink: r({ method: "GET", path: "/crews/:crewId/link", access: "member", limit: "read", params: CrewParams,
    response: C.CrewLinkResponse, status: 200, summary: "The Crew's live invite link, or none (owner)." }),
  makeCrewLink: r({ method: "POST", path: "/crews/:crewId/link", access: "member", limit: "write", params: CrewParams,
    response: C.CrewLinkResponse, status: 200,
    summary: "Make the Crew's invite link (owner). If there is a live one it is returned, not replaced." }),
  turnOffCrewLink: r({ method: "DELETE", path: "/crews/:crewId/link", access: "member", limit: "write", params: CrewParams,
    response: Ok, status: 200, summary: "Turn the invite link off (owner). Its code never works again." }),
  remakeCrewLink: r({ method: "POST", path: "/crews/:crewId/link/remake", access: "member", limit: "write",
    params: CrewParams, response: C.CrewLinkResponse, status: 200,
    summary: "Turn the old invite link off and make a new one with a new code (owner)." }),
  joinCrewByLink: r({ method: "POST", path: "/crews/join", access: "member", limit: "write", body: C.JoinCrewBody,
    response: C.JoinCrewResponse, status: 200,
    summary: "Join a Crew by its invite link. Needs sign-in; a full Crew refuses; joining twice adds nothing." }),

  // Plans ----------------------------------------------------------------------------------------
  createPlan: r({ method: "POST", path: "/plans", access: "member", limit: "plan_create", body: Pn.CreatePlanBody,
    response: Pn.PlanResponse, status: 201, summary: "Start a Plan. Sets the deadline and its timers." }),
  tillyPick: r({ method: "POST", path: "/tilly/plan-pick", access: "member", limit: "pitch", body: Pn.TillyPickBody,
    response: Pn.TillyPickResponse, status: 200,
    summary: "\"Let Tilly pick\": one place that fits everyone, with a signed token. Stores nothing." }),
  confirmTillyPick: r({ method: "POST", path: "/tilly/plan-pick/confirm", access: "member", limit: "plan_create", body: Pn.TillyPickConfirmBody,
    response: Pn.TillyPickConfirmResponse, status: 200,
    summary: "Share Tilly's pick: makes the RSVP plan, locked as concierge_pick. An expired or used token gets a fresh pick." }),
  // plan/25, "I decide": one place, the group says yes or no, the organiser decides.
  createIDecide: r({ method: "POST", path: "/plans/i-decide", access: "member", limit: "plan_create", body: Id.CreateIDecideBody,
    response: Pn.PlanResponse, status: 201, summary: "Ask the group about one place or event. No vote and no list of options." }),
  confirmIDecide: r({ method: "POST", path: "/plans/:planId/i-decide/on", access: "user", limit: "write", params: PlanParams, body: Id.IDecideRevBody,
    response: Pn.PlanResponse, status: 200, summary: "\"It's on\" (organiser). A second tap changes nothing; an old version is 409." }),
  changeIDecideTime: r({ method: "POST", path: "/plans/:planId/i-decide/time", access: "user", limit: "write", params: PlanParams, body: Id.IDecideTimeBody,
    response: Pn.PlanResponse, status: 200, summary: "A new day or time (organiser), before or after \"It's on\". Old answers are kept and shown as old." }),
  takeIDecideSuggestion: r({ method: "POST", path: "/plans/:planId/i-decide/suggestions/:suggestionId/take", access: "user", limit: "write",
    params: z.strictObject({ planId: Uuid, suggestionId: Uuid }), body: Id.IDecideRevBody, response: Pn.PlanResponse, status: 200,
    summary: "Use a guest's suggestion: the plan takes its time or its place (organiser), before \"It's on\"." }),
  changeIDecidePlace: r({ method: "POST", path: "/plans/:planId/i-decide/place", access: "user", limit: "write", params: PlanParams, body: Id.IDecidePlaceBody,
    response: Pn.PlanResponse, status: 200, summary: "Ask about another listed place (organiser), before \"It's on\"." }),
  listIDecideWords: r({ method: "GET", path: "/plans/:planId/i-decide/words", access: "user", limit: "read", params: PlanParams,
    response: Id.IDecideWordsList, status: 200, summary: "What guests suggested in their own words (organiser only)." }),
  hideIDecideWords: r({ method: "PUT", path: "/plans/:planId/i-decide/words/:wordsId", access: "user", limit: "write", params: WordsParams, body: Id.HideWordsBody,
    response: Id.IDecideWordsList, status: 200, summary: "Hide a typed suggestion, or show it again (organiser)." }),
  removeIDecideWords: r({ method: "DELETE", path: "/plans/:planId/i-decide/words/:wordsId", access: "user", limit: "write", params: WordsParams,
    response: Id.IDecideWordsList, status: 200, summary: "Delete a typed suggestion for good (organiser)." }),
  reportIDecideWords: r({ method: "POST", path: "/plans/:planId/i-decide/words/:wordsId/report", access: "user", limit: "write", params: WordsParams, body: Id.ReportWordsBody,
    response: Id.IDecideWordsList, status: 200, summary: "Report a typed suggestion to the staff desk (organiser). It leaves the plan at once; the desk keeps a copy." }),
  listPlans: r({ method: "GET", path: "/plans", access: "user", limit: "read", query: Pn.PlanListQuery,
    response: Pn.PlanList, status: 200, summary: "Plans you are in." }),
  getPlan: r({ method: "GET", path: "/plans/:planId", access: "user", limit: "read", params: PlanParams,
    response: Pn.PlanResponse, status: 200, summary: "A Plan you are in." }),
  repeatDraft: r({ method: "GET", path: "/plans/:planId/repeat", access: "user", limit: "read", params: PlanParams,
    response: Pn.RepeatDraft, status: 200,
    summary: "\"Same as last time\": what the create screen is filled with from a Plan that is over (members only)." }),
  updatePlan: r({ method: "PATCH", path: "/plans/:planId",access: "user", limit: "write", params: PlanParams,
    body: Pn.UpdatePlanBody, response: Pn.PlanResponse, status: 200, summary: "Change a Plan (organiser)." }),
  confirmWindow: r({ method: "POST", path: "/plans/:planId/window", access: "user", limit: "write", params: PlanParams,
    body: Pn.ConfirmWindowBody, response: Pn.PlanResponse, status: 200, summary: "Confirm the agreed time (organiser)." }),
  cancelPlan: r({ method: "POST", path: "/plans/:planId/cancel", access: "user", limit: "write", params: PlanParams,
    response: Pn.CancelPlanResponse, status: 200, summary: "Call the Plan off (organiser)." }),
  movePlan: r({ method: "POST", path: "/plans/:planId/move", access: "user", limit: "write", params: PlanParams,
    body: Pn.MovePlanBody, response: Pn.MovePlanResponse, status: 200,
    summary: "Move a group-loop Plan to another day (organiser). Everyone is asked again. A live self booking gets a change text first and moves only when the venue said yes." }),
  restorePlan: r({ method: "POST", path: "/plans/:planId/restore", access: "user", limit: "write", params: PlanParams,
    response: Pn.RestorePlanResponse, status: 200,
    summary: "Bring a Plan you called off back (organiser; Undo and \"Bring it back\"), before its time. A cancelled booking stays cancelled." }),
  planPreview: r({ method: "GET", path: "/plans/link/:linkCode", access: "public", limit: "preview",
    params: z.strictObject({ linkCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/) }), response: Pn.PlanPreview,
    status: 200, summary: "What a share link shows before you join." }),
  joinPlan: r({ method: "POST", path: "/plans/join", access: "user", limit: "write", body: Pn.JoinPlanBody,
    response: Pn.JoinPlanResponse, status: 200,
    summary: "Join a Plan by its share link. A fork of a Plan you are in asks first: \"Leave the first plan?\"" }),
  forkPlan: r({ method: "POST", path: "/plans/:planId/fork", access: "member", limit: "plan_create", params: PlanParams,
    response: Pn.PlanResponse, status: 201,
    summary: "Start my own Plan from this one (any member, any live state). Same crew, time and shape; no picks or votes." }),
  addPlanMembers: r({ method: "POST", path: "/plans/:planId/members", access: "member", limit: "write",
    params: PlanParams, body: Pn.AddPlanMembersBody, response: Pn.PlanResponse, status: 201,
    summary: "Invite people who follow you, or who are in a Crew with you (organiser)." }),
  approveMember: r({ method: "POST", path: "/plans/:planId/members/:userId/approve", access: "user", limit: "write",
    params: PlanUserParams, response: Pn.MembershipResponse, status: 200, summary: "Let someone in (organiser)." }),
  removeMember: r({ method: "DELETE", path: "/plans/:planId/members/:userId", access: "user", limit: "write",
    params: PlanUserParams, response: Ok, status: 200,
    summary: "Leave a Plan, or remove someone (organiser). An organiser who leaves hands over to the earliest member." }),
  setMyState: r({ method: "POST", path: "/plans/:planId/me/state", access: "user", limit: "write", params: PlanParams,
    body: Pn.SetMyStateBody, response: Pn.MembershipResponse, status: 200,
    summary: "In, maybe, or can't make it (out). Out: your pitches and votes stop counting." }),

  takePlanSeat: r({ method: "POST", path: "/plans/:planId/seat", access: "user", limit: "write", params: PlanParams,
    response: Pn.PlanResponse, status: 200,
    summary: "Take the seat offered to you from the line, before the offer runs out (T36)." }),
  leavePlanLine: r({ method: "DELETE", path: "/plans/:planId/line", access: "user", limit: "write", params: PlanParams,
    response: Pn.PlanResponse, status: 200,
    summary: "Leave the line for a seat, or turn down the seat offered; the next in line is offered it (T36)." }),

  // Re-pick asks after the lock (G3, plg3s2b; plan/12 1.8)
  createRepickAsk: r({ method: "POST", path: "/plans/:planId/repick-asks", access: "member", limit: "write", params: Pn.RepickAsksParams,
    body: Pn.CreateRepickAskBody, response: Pn.RepickAskResponse, status: 201,
    summary: "Ask for another place on a locked Plan (a friend who is in; never the organiser; not on an RSVP plan)." }),
  listRepickAsks: r({ method: "GET", path: "/plans/:planId/repick-asks", access: "member", limit: "read", params: Pn.RepickAsksParams,
    response: Pn.RepickAskList, status: 200,
    summary: "The asks on a Plan: all of them, in groups, for the organiser and co-organiser; any other member reads only their own." }),
  keepRepickAsk: r({ method: "POST", path: "/plans/:planId/repick-asks/:askId/keep", access: "member", limit: "write", params: Pn.RepickAskParams,
    response: Pn.RepickAskResponse, status: 200,
    summary: "Keep the place: closes the ask (and the asks shown with it) and tells the asker (organiser or co-organiser)." }),

  putAvailability: r({ method: "PUT", path: "/plans/:planId/availability", access: "user", limit: "write",
    params: PlanParams, body: Pn.PutAvailabilityBody, response: Pn.AvailabilityResponse, status: 200,
    summary: "Answer the time question." }),
  listAvailability: r({ method: "GET", path: "/plans/:planId/availability", access: "user", limit: "read",
    params: PlanParams, response: Pn.AvailabilityList, status: 200, summary: "Everyone's time answers and the best bands." }),

  putNeeds: r({ method: "PUT", path: "/plans/:planId/needs", access: "user", limit: "write", params: PlanParams,
    body: Pn.PutNeedsBody, response: Pn.NeedsResponse, status: 200,
    summary: "Your private budget, not-tonight items and start area. Nobody else sees them." }),
  getNeeds: r({ method: "GET", path: "/plans/:planId/needs", access: "user", limit: "read", params: PlanParams,
    response: Pn.NeedsResponse, status: 200, summary: "Your own private needs for this Plan." }),
  deleteNeeds: r({ method: "DELETE", path: "/plans/:planId/needs", access: "user", limit: "write", params: PlanParams,
    response: Ok, status: 200, summary: "Clear your private needs for this Plan." }),

  createPitch: r({ method: "POST", path: "/plans/:planId/pitches", access: "user", limit: "pitch", params: PlanParams,
    body: Pn.CreatePitchBody, response: Pn.CreatePitchResponse, status: 201,
    summary: "Pitch a place, event or thing to do, inside your limit. A private warning if it breaks someone's limit." }),
  listPitches: r({ method: "GET", path: "/plans/:planId/pitches", access: "user", limit: "read", params: PlanParams,
    response: Pn.PitchList, status: 200, summary: "The Plan's pitches." }),
  pitchIdeas: r({ method: "GET", path: "/plans/:planId/pitch-ideas", access: "user", limit: "read", params: PlanParams,
    response: D.PitchIdeas, status: 200, summary: "Pitch a spot: ideas for this Plan from the one suggestion engine, best first." }),
  withdrawPitch: r({ method: "DELETE", path: "/plans/:planId/pitches/:pitchId", access: "user", limit: "write",
    params: PitchParams, response: Ok, status: 200, summary: "Take your own pitch back." }),

  castVote: r({ method: "PUT", path: "/plans/:planId/pitches/:pitchId/vote", access: "user", limit: "vote",
    params: PitchParams, body: Pn.CastVoteBody, response: Pn.VoteResponse, status: 200,
    summary: "Vote Love, In, Maybe or Pass. One Love per Plan." }),
  clearVote: r({ method: "DELETE", path: "/plans/:planId/pitches/:pitchId/vote", access: "user", limit: "vote",
    params: PitchParams, response: Ok, status: 200, summary: "Take your vote back." }),
  myVotes: r({ method: "GET", path: "/plans/:planId/votes/me", access: "user", limit: "read", params: PlanParams,
    response: Pn.MyVoteList, status: 200, summary: "Your own votes." }),
  openVotes: r({ method: "GET", path: "/plans/:planId/votes", access: "user", limit: "read", params: PlanParams,
    response: Pn.OpenVoteList, status: 200, summary: "Who voted what. Only when the Plan has open voting on." }),
  planTotals: r({ method: "GET", path: "/plans/:planId/totals", access: "user", limit: "read", params: PlanParams,
    response: Pn.TotalsResponse, status: 200, summary: "Vote totals per pitch, and the Realtime topic for live updates." }),

  nudgeFriends: r({ method: "POST", path: "/plans/:planId/nudge", access: "user", limit: "write", params: PlanParams,
    response: Pn.NudgeResponse, status: 200, summary: "\"Nudge N people\": remind the people who have not answered (organiser, ps34 T34)." }),
  answerStillComing: r({ method: "PUT", path: "/plans/:planId/still-coming", access: "user", limit: "write", params: PlanParams,
    body: Pn.StillComingBody, response: Pn.StillComingResponse, status: 200,
    summary: "\"Still coming?\" Yes, No or Late. No drops the head count and offers the organiser a resize (ps34 T35)." }),
  pinPlanNote: r({ method: "PUT", path: "/plans/:planId/note", access: "user", limit: "write", params: PlanParams,
    body: Pn.PinNoteBody, response: Pn.PinNoteResponse, status: 200,
    summary: "The organiser's pinned note; the people Going and Maybe are told (ps34 T37)." }),
  rejectOption: r({ method: "POST", path: "/plans/:planId/pitches/:pitchId/reject", access: "user", limit: "vote",
    params: PitchParams, response: Pn.PlanResponse, status: 200,
    summary: "Simply decide: \"Not this one\". The next best option comes up for the organiser (ps34)." }),
  lockPlan: r({ method: "POST", path: "/plans/:planId/lock", access: "user", limit: "write", params: PlanParams,
    response: Pn.ResultResponse, status: 200, summary: "Lock early (organiser, needs quorum)." }),
  getResult: r({ method: "GET", path: "/plans/:planId/result", access: "user", limit: "read", params: PlanParams,
    response: Pn.ResultResponse, status: 200, summary: "The decision: winner, reasons and score parts." }),
  confirmResult: r({ method: "POST", path: "/plans/:planId/result/confirm", access: "user", limit: "write", params: PlanParams,
    response: Pn.ResultResponse, status: 200, summary: "The organiser confirms a decision made without enough votes." }),
  pickOtherWinner: r({ method: "POST", path: "/plans/:planId/result/pick-other", access: "user", limit: "write",
    params: PlanParams, response: Pn.ResultResponse, status: 200,
    summary: "After a coin flip, the organiser takes the other tied place instead (once)." }),
  reopenPlan: r({ method: "POST", path: "/plans/:planId/reopen", access: "user", limit: "write", params: PlanParams,
    body: Pn.ReopenPlanBody, response: Pn.ReopenPlanResponse, status: 200,
    summary: "Open a locked Plan again (organiser), for example when nothing could win. New pitches and votes; a new deadline." }),

  listMessages: r({ method: "GET", path: "/plans/:planId/messages", access: "user", limit: "read", params: PlanParams,
    query: PageQuery, response: Pn.PlanMessageList, status: 200, summary: "Plan chat, newest first." }),
  postMessage: r({ method: "POST", path: "/plans/:planId/messages", access: "user", limit: "chat", params: PlanParams,
    body: Pn.PostMessageBody, response: Pn.PlanMessageResponse, status: 201, summary: "Say something in the Plan chat." }),

  // Saves and follows ----------------------------------------------------------------------------
  listSaves: r({ method: "GET", path: "/me/saves", access: "member", limit: "read", query: P.SaveListQuery, response: P.SaveList, status: 200,
    summary: "Your saved places and events, and with things=1 the things to do." }),
  createSave: r({ method: "PUT", path: "/me/saves", access: "member", limit: "write", body: P.SaveTarget,
    response: P.SaveResponse, status: 200, summary: "Save a place, event or thing to do (saving twice is fine)." }),
  deleteSave: r({ method: "DELETE", path: "/me/saves/:saveId", access: "member", limit: "write",
    params: z.strictObject({ saveId: Uuid }), response: Ok, status: 200, summary: "Unsave." }),
  follow: r({ method: "POST", path: "/users/:userId/follow", access: "member", limit: "follow", params: UserParams,
    response: P.FollowResponse, status: 200, summary: "Follow someone." }),
  unfollow: r({ method: "DELETE", path: "/users/:userId/follow", access: "member", limit: "follow", params: UserParams,
    response: P.FollowResponse, status: 200, summary: "Stop following someone." }),
  listFollowing: r({ method: "GET", path: "/me/following", access: "member", limit: "read",
    response: P.PublicProfileList, status: 200, summary: "People you follow." }),
  listFollowers: r({ method: "GET", path: "/me/followers", access: "member", limit: "read",
    response: P.PublicProfileList, status: 200, summary: "People who follow you." }),

  // Search and feeds (B25's ranking, wired in B42) --------------------------------------------------
  search: r({ method: "GET", path: "/search", access: "public", limit: "read", query: D.SearchQuery,
    response: D.SearchResponse, status: 200,
    summary: "One search bar for places and events: words, chips and filters. The caller's hard limits always apply." }),
  getFeed: r({ method: "GET", path: "/feeds/:feed", access: "public", limit: "read", params: D.FeedParams, query: D.FeedQuery,
    response: D.FeedResponse, status: 200,
    summary: "One page of a feed (For You, Friends, Nearby, Trending, Events tonight and the rest)." }),

  getToday: r({ method: "GET", path: "/today", access: "public", limit: "read", query: D.TodayQuery,
    response: D.TodayResponse, status: 200,
    summary: "Today's rows (trending near you, on social media, what's on, picks, new and rising, reliable, visited, want to go), ordered by time and day, from the one suggestion engine." }),

  // Places and events ------------------------------------------------------------------------------
  searchPlaces: r({ method: "GET", path: "/places", access: "public", limit: "read", query: Pl.PlaceSearchQuery,
    response: Pl.PlaceList, status: 200, summary: "Live places by name, category and distance." }),
  getPlace: r({ method: "GET", path: "/places/:placeId", access: "public", limit: "read",
    params: z.strictObject({ placeId: Uuid }), response: Pl.PlaceResponse, status: 200, summary: "A live place." }),
  // ps204: venue photos. Only an owner or manager of a place with a verified claim.
  startPlacePhotoUpload: r({ method: "POST", path: "/places/:placeId/photos/uploads", access: "member", limit: "write",
    params: Pl.PlacePhotoParams, body: Pl.VenuePhotoUploadBody, response: Pl.VenuePhotoUpload, status: 201,
    summary: "Venue staff: a one-time link to upload a photo of your place (JPEG, PNG or WebP, 6 MB at most). The bucket is private." }),
  addPlacePhoto: r({ method: "POST", path: "/places/:placeId/photos", access: "member", limit: "write",
    params: Pl.PlacePhotoParams, body: Pl.AddVenuePhotoBody, response: Pl.VenuePhotoResponse, status: 201,
    summary: "Venue staff: show an uploaded photo on your place page. Needs the consent tick; credited to the venue." }),
  removePlacePhoto: r({ method: "DELETE", path: "/places/:placeId/photos/:photoId", access: "member", limit: "write",
    params: Pl.PlacePhotoItemParams, response: Ok, status: 200,
    summary: "Venue staff: take a photo off your place page. The file is deleted." }),
  listEvents: r({ method: "GET", path: "/events", access: "public", limit: "read", query: Pl.EventListQuery,
    response: Pl.EventList, status: 200, summary: "Live events in a time range." }),
  getEvent: r({ method: "GET", path: "/events/:eventId", access: "public", limit: "read",
    params: z.strictObject({ eventId: Uuid }), response: Pl.EventResponse, status: 200, summary: "A live event." }),
  listAreas: r({ method: "GET", path: "/areas", access: "public", limit: "read", query: Pl.AreaListQuery,
    response: Pl.AreaList, status: 200, summary: "The areas of a city (ps25), to narrow places, events and feeds to one." }),

  // Things to do (docs/product/20-explore-and-things-to-do.md): listed ones only.
  listActivities: r({ method: "GET", path: "/activities", access: "public", limit: "read", query: Act.ActivityListQuery,
    response: Act.ActivityCardList, status: 200, summary: "Listed things to do in a city, newest checked first. Not ranked." }),
  getActivity: r({ method: "GET", path: "/activities/:activityId", access: "public", limit: "read",
    params: z.strictObject({ activityId: Uuid }), response: Act.ActivityResponse, status: 200,
    summary: "A listed thing to do: its facts, sources, booking link and the place it belongs to." }),

  getPlaceBuzz: r({ method: "GET", path: "/places/:placeId/buzz", access: "public", limit: "read",
    params: z.strictObject({ placeId: Uuid }), response: Bz.BuzzResponse, status: 200,
    summary: "Why a place is buzzing: the label and the sheet of sources. Both null when it has no label." }),
  getEventBuzz: r({ method: "GET", path: "/events/:eventId/buzz", access: "public", limit: "read",
    params: z.strictObject({ eventId: Uuid }), response: Bz.BuzzResponse, status: 200,
    summary: "Why an event is buzzing: the label and the sheet of sources. Both null when it has no label." }),

  // Area advisories (ps30) -------------------------------------------------------------------------
  listAdvisories: r({ method: "GET", path: "/advisories", access: "public", limit: "read", query: Ad.AdvisoryListQuery,
    response: Ad.AdvisoryList, status: 200,
    summary: "Area advisories on at a moment (now when `at` is left out): warn or hide, with the staff message." }),

  // Trending now -----------------------------------------------------------------------------------
  getTrending: r({ method: "GET", path: "/trending", access: "public", limit: "read", query: T.TrendingQuery,
    response: T.TrendingResponse, status: 200,
    summary: "Trending now in a city: published events or places, best first. Empty until something real trends." }),
  staffTrendingQueue: r({ method: "GET", path: "/staff/trending", access: "staff", staffRoles: ["curator", "ops", "founder"],
    limit: "staff", query: T.TrendingQueueQuery, response: T.TrendingQueueResponse, status: 200,
    summary: "The Trending queue: new and rising items with their reasons." }),
  staffTrendingDecide: r({ method: "POST", path: "/staff/trending/:entryId/decision", access: "staff", staffRoles: ["curator", "ops", "founder"],
    limit: "staff", params: T.TrendingDecideParams, body: T.TrendingDecideBody, response: T.TrendingDecideResponse, status: 200,
    summary: "Publish, reject or take down a Trending item (logged)." }),
  staffTrendingRefresh: r({ method: "POST", path: "/staff/trending/refresh", access: "staff", staffRoles: ["ops", "founder"],
    limit: "staff", response: T.TrendingRunResponse, status: 200,
    summary: "Run this hour's Trending job now (safe to repeat)." }),

  // Approvals --------------------------------------------------------------------------------------
  createApproval: r({ method: "POST", path: "/approvals", access: "user", limit: "approval",
    body: Ap.CreateApprovalBody, response: Ap.ApprovalResponse, status: 201,
    summary: "Record your tap on Send request, Accept, Cancel or Pay, with exactly what you saw." }),

  // Parties and submissions (B31: packages/contracts/src/parties.ts, submissions.ts) ---------------
  ...guestRoutes,
  ...guestAdminRoutes,
  ...partyRoutes,
  ...submissionRoutes,

  // B42 step 2: notifications (B24), the night and Square up (B16, B23), upload links, people you planned with
  ...notifyRoutes,
  ...nightRoutes,
  ...squareUpRoutes,
  ...uploadRoutes,
  ...plannedWithRoutes,

  // ps29: the editorial lane (packages/contracts/src/editorial.ts)
  ...editorialRoutes,
  // pt41: the shared album on a happened Plan (members, and joined guests by their own token)
  ...albumRoutes,
  ...guestAlbumRoutes,
  // pb2b: the Plansy plan page in Me and "Tell me when it opens" (packages/contracts/src/tiers.ts)
  ...tierRoutes,
  // pt28: "tell me if a table or ticket frees up" (packages/contracts/src/alerts.ts)
  ...freedAlertRoutes,
  // pf22: "Report a problem" and "Claim this page" (packages/contracts/src/listings.ts)
  ...listingRoutes,
  // pt5: the testers' feedback button (packages/contracts/src/feedback.ts)
  ...feedbackRoutes,
  // pxterms: proof of which terms an account agreed to (packages/contracts/src/terms.ts)
  ...termsRoutes,
  // pfgdel: a guest with only a link sees and deletes what we keep about them (packages/contracts/src/guest-data.ts)
  ...guestDataRoutes,
} as const;

export type Routes = typeof routes;
export type RouteName = keyof Routes;

type In<T> = T extends z.ZodType ? z.input<T> : never;
type Out<T> = T extends z.ZodType ? z.output<T> : never;

export type RequestOf<N extends RouteName> = (Routes[N] extends { params: infer P } ? { params: In<P> } : { params?: never }) &
  (Routes[N] extends { query: infer Q } ? { query?: In<Q> } : { query?: never }) &
  (Routes[N] extends { body: infer B } ? { body: In<B> } : { body?: never });
export type ResponseOf<N extends RouteName> = Out<Routes[N]["response"]>;
