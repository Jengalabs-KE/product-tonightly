import { IsoTime, Ok, PhoneInput, type RouteDef, StaffRole, Uuid } from "@tonightly/contracts";
import { z } from "zod";

/**
 * B22's routes, in the same form as packages/contracts/src/routes.ts. This file imports only zod
 * and @tonightly/contracts, so B09 can move it to packages/contracts/src/whatsapp.ts and spread
 * `whatsappRoutes` into `routes` (requested in STATUS.md). Until then apps call these with fetch;
 * the shapes are exported for them.
 *
 * The Meta webhook (GET and POST /webhooks/whatsapp) is not here: Meta calls it, not our apps,
 * and its body must be read raw for the signature check (webhook.ts).
 */
const r = <const T extends RouteDef>(def: T): T => def;

// Venue claims (B20: claim landing and verify) ---------------------------------------------------

export const ClaimMethod = z.enum(["code", "site_link", "documents"]);
export const ClaimRole = z.enum(["owner", "manager"]);
export const ClaimStatus = z.enum(["pending", "verified", "rejected", "ended"]);

export const StartClaimBody = z
  .strictObject({
    placeId: Uuid,
    method: ClaimMethod,
    role: ClaimRole,
    /** The venue terms version the claimant accepted on the page. */
    termsVersion: z.string().trim().min(1).max(20),
    /** Also turn on booking requests by WhatsApp to the listed number (needs method code). */
    whatsappBookings: z.boolean().default(false),
    /** For site_link: a page on the venue's own site that links to its Plansy page. */
    siteLink: z.url({ protocol: /^https?$/ }).max(500).optional(),
    /** For documents: Storage paths the venue page uploaded (bucket venue-claims, under <your user id>/). */
    documentPaths: z.array(z.string().regex(/^[A-Za-z0-9/_.-]{3,200}$/)).min(1).max(5).optional(),
  })
  .refine((b) => b.method !== "site_link" || !!b.siteLink, { message: "site_link needs siteLink" })
  .refine((b) => b.method !== "documents" || !!b.documentPaths?.length, { message: "documents needs documentPaths" })
  .refine((b) => !b.whatsappBookings || b.method === "code", { message: "WhatsApp bookings need the code method, from the listed number" });

export const WhatsappCode = z.object({
  /** Send this from the venue's WhatsApp: "CLAIM <code>". */
  code: z.string(),
  /** Opens WhatsApp with the message ready to send. */
  link: z.string(),
  /** The last digits of the number it must come from, for the page to show ("ends in 4567"). */
  numberEndsWith: z.string(),
  expiresAt: IsoTime,
});

export const VenueClaim = z.object({
  id: Uuid,
  placeId: Uuid,
  placeName: z.string(),
  method: ClaimMethod,
  role: z.string().nullable(),
  status: ClaimStatus,
  whatsappBookings: z.boolean(),
  createdAt: IsoTime,
  verifiedAt: IsoTime.nullable(),
});
export const ClaimResponse = z.object({ claim: VenueClaim, whatsappCode: WhatsappCode.nullable() });
export const ClaimList = z.object({ claims: z.array(VenueClaim) });
export const ClaimParams = z.strictObject({ claimId: Uuid });

export const StaffClaimQuery = z.strictObject({ status: ClaimStatus.default("pending") });
export const StaffClaim = VenueClaim.extend({
  siteLink: z.string().nullable(),
  documentPaths: z.array(z.string()),
  claimantFirstName: z.string().nullable(),
  /** For a code claim: whether the code came back from the listed number. Never the code itself. */
  codeCameBack: z.boolean(),
});
export const StaffClaimList = z.object({ claims: z.array(StaffClaim) });
export const StaffClaimDecisionBody = z
  .strictObject({
    decision: z.enum(["verify", "reject"]),
    /** Kept in the audit trail. */
    reason: z.string().trim().min(3).max(500).optional(),
    /** Needed to approve a code claim whose code has not come back; needs a reason. */
    checkedAnotherWay: z.boolean().optional(),
  })
  .refine((b) => b.checkedAnotherWay !== true || b.reason !== undefined, { message: "Say how you checked it in the reason.", path: ["reason"] });

// Venue WhatsApp booking opt-in (B20: venue terms with the opt-in) --------------------------------

export const PlaceParams = z.strictObject({ placeId: Uuid });
export const OptInState = z.enum(["off", "pending", "on", "paused", "stopped"]);
export const VenueWhatsapp = z.object({
  state: OptInState,
  numberEndsWith: z.string().nullable(),
  optedInAt: IsoTime.nullable(),
  how: z.enum(["claim_flow", "inbound_message", "recorded_call", "recorded_email"]).nullable(),
  /** When pending: send this code from the booking number to switch it on. */
  confirm: WhatsappCode.nullable(),
});
export const VenueWhatsappResponse = z.object({ whatsapp: VenueWhatsapp });
export const PutVenueWhatsappBody = z.strictObject({
  /** The venue's own WhatsApp number for booking requests (not a person's private number). */
  whatsappNumber: PhoneInput,
  /** The venue terms version the page showed. Kept only with `termsAccepted`. */
  termsVersion: z.string().trim().min(1).max(20),
  /** The tick on "I accept the venue terms". Optional here so a page from before gets a readable answer; the route asks for it. */
  termsAccepted: z.literal(true).optional(),
  /** The tick on "Send me booking requests from Tilly, Plansy's AI assistant, on WhatsApp". */
  agree: z.literal(true),
});
export const StaffRecordOptInBody = z.strictObject({
  whatsappNumber: PhoneInput,
  how: z.enum(["recorded_call", "recorded_email"]),
  /** Where the proof is (call note ID, email reference). Never the proof itself. */
  evidenceRef: z.string().trim().min(3).max(200),
});
export const StaffPauseBody = z.strictObject({ paused: z.boolean() });

// The person's own WhatsApp updates ----------------------------------------------------------------

export const MyWhatsapp = z.object({
  planUpdates: z.boolean(),
  marketing: z.boolean(),
  /** Opens a chat with Plansy's number (people write first, plan/03 section 5). */
  chatLink: z.string(),
});
export const MyWhatsappResponse = z.object({ whatsapp: MyWhatsapp });
export const PutMyWhatsappBody = z.strictObject({
  planUpdates: z.literal(true),
  marketing: z.boolean().default(false),
  /** The wording version the person saw. */
  noticeVersion: z.string().trim().min(1).max(40),
});

// The person's own WhatsApp plans (the free 1:1 flow, WG2) -------------------------------------------

export const PeoplePlanStatus = z.enum(["pending_consent", "needs_time", "collecting", "deciding", "on", "cancelled", "closed"]);
export const PeoplePlan = z.object({
  id: z.string(),
  /** Friends send "JOIN <code>" to the people number. */
  code: z.string(),
  /** Opens WhatsApp with JOIN <code> ready to send: the link the organiser forwards. */
  joinLink: z.string(),
  status: PeoplePlanStatus,
  occasion: z.string(),
  startsAt: IsoTime.nullable(),
  cutoffAt: IsoTime.nullable(),
  lockAt: IsoTime.nullable(),
  takeSuggestions: z.boolean(),
  options: z.array(z.object({ id: z.string(), name: z.string(), picks: z.number().int() })),
  winner: z.string().nullable(),
  winnerReason: z.string().nullable(),
  /** People who are in (said yes to the notice, not out), out, and still to answer the notice. */
  in: z.number().int(),
  out: z.number().int(),
  waiting: z.number().int(),
  handoff: z.object({ kind: z.enum(["book", "walk_in"]), placeName: z.string(), partySize: z.number().int() }).nullable(),
});
export const PeoplePlanList = z.object({ plans: z.array(PeoplePlan) });
export const PeoplePlanResponse = z.object({ plan: PeoplePlan });
export const PeoplePlanParams = z.strictObject({ planId: z.string().regex(/^p[a-z0-9]{9}$/) });
export const PeoplePlanCommandBody = z.strictObject({ action: z.enum(["lock", "cancel", "walk_in", "book"]) });
export const PeoplePlanCommandResponse = z.object({ queued: z.literal(true) });

export const ClaimsOpen = z.object({ open: z.boolean() });

// Staff: templates and health ------------------------------------------------------------------------

export const TemplateStatus = z.enum(["draft", "pending", "approved", "rejected", "paused"]);
export const TemplateRow = z.object({
  name: z.string(),
  category: z.enum(["utility", "marketing", "authentication", "service"]),
  version: z.number().int(),
  status: TemplateStatus,
  body: z.string(),
  /** The body for Meta's "create message template" call. */
  submission: z.unknown(),
});
export const TemplateList = z.object({ templates: z.array(TemplateRow) });
export const TemplateParams = z.strictObject({ name: z.string().regex(/^[a-z_]{3,60}$/) });
export const SetTemplateBody = z.strictObject({ status: TemplateStatus });

export const WhatsappStatus = z.object({
  enabled: z.boolean(),
  numbers: z.object({ people: z.string(), venue: z.string().nullable() }),
  lease: z.object({ holder: z.string(), until: IsoTime }).nullable(),
  inboxWaiting: z.number().int(),
  inboxFailed: z.number().int(),
  staleSendClaims: z.number().int(),
  agentEventsOpen: z.number().int(),
  today: z.object({ day: z.string(), spendUsd: z.number(), capUsd: z.number(), breaker: z.string() }).nullable(),
  templatesApproved: z.number().int(),
  templatesTotal: z.number().int(),
});

const STAFF_OPS: readonly z.infer<typeof StaffRole>[] = ["ops", "founder"];
const STAFF_CLAIMS: readonly z.infer<typeof StaffRole>[] = ["curator", "ops", "founder"];

export const whatsappRoutes = {
  // Claims
  venueClaimsOpen: r({ method: "GET", path: "/venue-claims/open", access: "public", limit: "read", response: ClaimsOpen, status: 200,
    summary: "Whether venues can claim here and use WhatsApp. False: the venue pages show nothing about either." }),
  startVenueClaim: r({ method: "POST", path: "/venue-claims", access: "member", limit: "write", body: StartClaimBody,
    response: ClaimResponse, status: 201,
    summary: "Claim a venue. Method code: send CLAIM <code> from the venue's listed WhatsApp. Site link and documents go to staff." }),
  listMyVenueClaims: r({ method: "GET", path: "/me/venue-claims", access: "member", limit: "read", response: ClaimList, status: 200,
    summary: "Your venue claims." }),
  newVenueClaimCode: r({ method: "POST", path: "/venue-claims/:claimId/code", access: "member", limit: "write", params: ClaimParams,
    response: ClaimResponse, status: 200, summary: "A new WhatsApp code for a pending claim (the old one stops working)." }),
  withdrawVenueClaim: r({ method: "DELETE", path: "/venue-claims/:claimId", access: "member", limit: "write", params: ClaimParams,
    response: Ok, status: 200, summary: "Withdraw a pending claim." }),
  staffListVenueClaims: r({ method: "GET", path: "/staff/venue-claims", access: "staff", staffRoles: STAFF_CLAIMS, limit: "staff",
    query: StaffClaimQuery, response: StaffClaimList, status: 200, summary: "Claims for a person to check: site links, documents, and code claims for a venue someone else already claimed." }),
  staffDecideVenueClaim: r({ method: "POST", path: "/staff/venue-claims/:claimId/decision", access: "staff", staffRoles: STAFF_CLAIMS,
    limit: "staff", params: ClaimParams, body: StaffClaimDecisionBody, response: ClaimResponse, status: 200,
    summary: "Verify or reject a waiting claim. A code claim whose code has not come back needs checkedAnotherWay and a reason. Verifying ends the earlier owner's claim and their staff rights." }),

  // Venue opt-in
  getVenueWhatsapp: r({ method: "GET", path: "/venues/:placeId/whatsapp", access: "member", limit: "read", params: PlaceParams,
    response: VenueWhatsappResponse, status: 200, summary: "Booking requests by WhatsApp for your venue: on, off, pending, paused or stopped." }),
  putVenueWhatsapp: r({ method: "PUT", path: "/venues/:placeId/whatsapp", access: "member", limit: "write", params: PlaceParams,
    body: PutVenueWhatsappBody, response: VenueWhatsappResponse, status: 200,
    summary: "Turn on booking requests. A number not yet proven needs one CLAIM <code> from it first." }),
  deleteVenueWhatsapp: r({ method: "DELETE", path: "/venues/:placeId/whatsapp", access: "member", limit: "write", params: PlaceParams,
    response: VenueWhatsappResponse, status: 200, summary: "Turn off booking requests. Open requests close." }),
  staffRecordVenueOptIn: r({ method: "POST", path: "/staff/venues/:placeId/whatsapp", access: "staff", staffRoles: STAFF_OPS, limit: "staff",
    params: PlaceParams, body: StaffRecordOptInBody, response: VenueWhatsappResponse, status: 200,
    summary: "Record a venue's yes given by phone or email, with a pointer to the proof. Refused if the venue sent STOP." }),
  staffPauseVenueWhatsapp: r({ method: "POST", path: "/staff/venues/:placeId/whatsapp/pause", access: "staff", staffRoles: STAFF_OPS,
    limit: "staff", params: PlaceParams, body: StaffPauseBody, response: VenueWhatsappResponse, status: 200,
    summary: "Pause or resume booking requests to a venue." }),

  // The person's WhatsApp updates
  getMyWhatsapp: r({ method: "GET", path: "/me/whatsapp", access: "user", limit: "read", response: MyWhatsappResponse, status: 200,
    summary: "Whether your plan updates come on WhatsApp." }),
  putMyWhatsapp: r({ method: "PUT", path: "/me/whatsapp", access: "member", limit: "write", body: PutMyWhatsappBody,
    response: MyWhatsappResponse, status: 200, summary: "Send my plan updates and reminders on WhatsApp (to my account's number)." }),
  deleteMyWhatsapp: r({ method: "DELETE", path: "/me/whatsapp", access: "user", limit: "write", response: MyWhatsappResponse, status: 200,
    summary: "Stop plan updates on WhatsApp." }),

  // The person's WhatsApp plans (free 1:1 Tilly). Only the organiser sees and acts; friends are never listed.
  listMyWhatsappPlans: r({ method: "GET", path: "/me/whatsapp/plans", access: "member", limit: "read", response: PeoplePlanList, status: 200,
    summary: "Plans you started in a WhatsApp chat with Tilly: who is in, the picks, the winner." }),
  getMyWhatsappPlan: r({ method: "GET", path: "/me/whatsapp/plans/:planId", access: "member", limit: "read", params: PeoplePlanParams, response: PeoplePlanResponse, status: 200,
    summary: "One of your WhatsApp plans." }),
  commandMyWhatsappPlan: r({ method: "POST", path: "/me/whatsapp/plans/:planId/command", access: "member", limit: "write", params: PeoplePlanParams, body: PeoplePlanCommandBody,
    response: PeoplePlanCommandResponse, status: 202,
    summary: "Lock the vote now, cancel, walk in, or hand the plan to booking (the same as the buttons in WhatsApp). Booking still asks you to approve the request before anything goes to a venue." }),

  // Staff
  staffListWhatsappTemplates: r({ method: "GET", path: "/staff/whatsapp/templates", access: "staff", staffRoles: STAFF_OPS, limit: "staff",
    response: TemplateList, status: 200, summary: "Every template, its Meta status and the body to submit." }),
  staffSetWhatsappTemplate: r({ method: "PUT", path: "/staff/whatsapp/templates/:name", access: "staff", staffRoles: ["founder"], limit: "staff",
    params: TemplateParams, body: SetTemplateBody, response: TemplateRow, status: 200,
    summary: "Record Meta's decision on a template. Only approved templates are sent." }),
  staffWhatsappStatus: r({ method: "GET", path: "/staff/whatsapp/status", access: "staff", staffRoles: STAFF_OPS, limit: "staff",
    response: WhatsappStatus, status: 200, summary: "Numbers, lease, inbox, today's spend against the cap, templates approved." }),
} as const;

export type WhatsappRoutes = typeof whatsappRoutes;
export type WhatsappRouteName = keyof WhatsappRoutes;
