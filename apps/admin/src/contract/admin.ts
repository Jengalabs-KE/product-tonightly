/**
 * The admin contract: every staff action the console can ask the API to do. The API keeps its own copy
 * (apps/api/src/modules/admin/console.ts), and apps/api/test/admin/parity.test.ts fails when an action is
 * missing there or the two drift apart: add or change an action in both.
 *
 * Transport: `POST {ADMIN_API_URL}/admin/actions/{name}` with the input as JSON and the staff
 * member's access token as `Authorization: Bearer …`. The API checks the token, takes the staff
 * member's ID from it (never from the body) and calls `private.admin_<name>` in one transaction.
 * The database checks the role again and writes the audit row.
 *
 * The API must also refuse a staff token without a second factor (`aal` claim `aal2`) outside
 * local runs, and a token of a suspended account (the database refuses those too).
 */
import { z } from "zod";
import { advisoryActions } from "../advisory/contract.ts";
// ps29 editorial lane: its five actions are added to `adminActions` below.
import { editorialActions } from "../editorial/contract.ts";

export const STAFF_ROLES = ["curator", "moderator", "ops", "founder"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const uuid = z.string().uuid();
const reason = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);
const optionalReason = reason.optional();
const jsonObject = z.record(z.string(), z.unknown());
const isoTime = z.string().datetime({ offset: true });

export const QUEUE_DECISIONS = ["publish", "edit_publish", "merge", "reject", "hold"] as const;
export const REPORT_ACTIONS = ["dismiss", "warn", "hide", "remove", "restore", "suspend"] as const;
export const TAKEDOWN_ACTIONS = ["hide", "remove", "correct", "reject", "escalate"] as const;
export const OPTOUT_SCOPES = ["domain", "handle", "venue", "url"] as const;
export const PAUSE_SCOPES = ["agent", "venue", "city", "all"] as const;
export const AGENTS = ["finder", "suggest", "booking", "plan_manager", "take_helper", "extraction", "moderation"] as const;
export const BOOKING_OUTCOMES = ["confirm", "decline", "needs_info"] as const;
/** Plansy kinds (plan/17 T21). Keep in step with services/ingest categories.KINDS and public.place_kinds. */
export const PLACE_KINDS = ["restaurant", "bar", "club", "lounge", "cafe", "rooftop", "live_music", "event_venue", "everyday"] as const;
/** What a person may decide on the Categories page: a kind, or "outside" (going out, none of the nine). */
export const PLACE_KIND_DECISIONS = [...PLACE_KINDS, "outside"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export type PlaceKindDecision = (typeof PLACE_KIND_DECISIONS)[number];
export const TRENDING_STATUSES = ["waiting", "published", "rejected", "ended", "withdrawn"] as const;
export const OWN_ITEM_KINDS = ["place", "event", "trend"] as const;

/** One entry per action: who may call it, its input, and the SQL function the API calls. */
export const adminActions = {
  "queue.take": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ itemId: uuid }),
    sql: { fn: "admin_queue_take", args: ["itemId"] },
  },
  "queue.release": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ itemId: uuid }),
    sql: { fn: "admin_queue_release", args: ["itemId"] },
  },
  "queue.decide": {
    roles: ["curator", "ops", "founder"],
    input: z
      .object({
        itemId: uuid,
        decision: z.enum(QUEUE_DECISIONS),
        edits: jsonObject.optional(),
        mergeInto: uuid.optional(),
        reason: optionalReason,
      })
      .refine((v) => v.decision !== "reject" || v.reason !== undefined, { message: "A reject needs a reason.", path: ["reason"] })
      .refine((v) => v.decision !== "merge" || v.mergeInto !== undefined, { message: "Pick the record to merge into.", path: ["mergeInto"] })
      .refine((v) => v.decision !== "edit_publish" || (v.edits !== undefined && Object.keys(v.edits).length > 0), {
        message: "Edit and publish needs at least one change.",
        path: ["edits"],
      }),
    sql: { fn: "admin_queue_decide", args: ["itemId", "decision", "edits:jsonb", "mergeInto", "reason"] },
  },
  "queue.spotCheck": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ checkId: uuid, correct: z.boolean(), errorType: z.string().trim().max(200).optional() }),
    sql: { fn: "admin_spot_check", args: ["checkId", "correct", "errorType"] },
  },
  "place.edit": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ placeId: uuid, changes: jsonObject, reason: optionalReason }),
    sql: { fn: "admin_place_edit", args: ["placeId", "changes:jsonb", "reason"] },
  },
  /** pxl6r: staff opened the address; it is, or is no longer, the place's own. Only then is it shown. */
  "place.websiteCheck": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ placeId: uuid, url: z.string().trim().min(8).max(2000), own: z.boolean(), reason }).strict(),
    sql: { fn: "admin_place_website_check", args: ["placeId", "url", "own", "reason"] },
  },
  "placeKind.set": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ placeId: uuid, kind: z.enum(PLACE_KIND_DECISIONS), reason: optionalReason }).strict(),
    sql: { fn: "admin_place_kind_set", args: ["placeId", "kind", "reason"] },
  },
  "listing.status": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ table: z.enum(["places", "events"]), id: uuid, status: z.enum(["live", "hidden", "removed"]), reason }),
    sql: { fn: "admin_listing_status", args: ["table", "id", "status", "reason"] },
  },
  "merge.create": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ kind: z.enum(["place", "event"]), keptId: uuid, mergedId: uuid, reason }),
    sql: { fn: "admin_record_merge", args: ["kind", "keptId", "mergedId", "reason"] },
  },
  "merge.undo": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ mergeId: uuid, reason }),
    sql: { fn: "admin_merge_undo", args: ["mergeId", "reason"] },
  },
  "event.edit": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ eventId: uuid, changes: jsonObject, reason: optionalReason }),
    sql: { fn: "admin_event_edit", args: ["eventId", "changes:jsonb", "reason"] },
  },
  "series.save": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ seriesId: uuid.nullable(), fields: jsonObject }),
    sql: { fn: "admin_series_save", args: ["seriesId", "fields:jsonb"] },
  },
  "claim.decide": {
    roles: ["curator", "ops", "founder"],
    input: z
      .object({ claimId: uuid, decision: z.enum(["verify", "reject"]), placeId: uuid.optional(), reason: optionalReason, checkedAnotherWay: z.boolean().optional() })
      .refine((v) => v.decision !== "reject" || v.reason !== undefined, { message: "A reject needs a reason.", path: ["reason"] })
      .refine((v) => v.checkedAnotherWay !== true || v.reason !== undefined, { message: "Say how you checked it in the reason.", path: ["reason"] }),
    sql: { fn: "admin_claim_decide", args: ["claimId", "decision", "placeId", "reason", "checkedAnotherWay"] },
  },
  "report.decide": {
    roles: ["moderator", "founder"],
    // seen: the report's updated_at as the page loaded it. Refused if the report has changed since.
    input: z.object({ reportId: uuid, action: z.enum(REPORT_ACTIONS), reason, seen: isoTime }),
    sql: { fn: "admin_report_decide", args: ["reportId", "action", "reason", "seen:timestamptz"] },
  },
  // Closed reports on a guest's typed suggestion only: the words leave the desk's copy, the rest stays.
  "report.removeWords": {
    roles: ["moderator", "founder"],
    input: z.object({ reportId: uuid, reason }),
    sql: { fn: "admin_report_words_remove", args: ["reportId", "reason"] },
  },
  "report.appeal": {
    roles: ["moderator", "founder"],
    input: z.object({ reportId: uuid, outcome: z.enum(["upheld", "overturned"]), reason }),
    sql: { fn: "admin_report_appeal", args: ["reportId", "outcome", "reason"] },
  },
  "takedown.targets": {
    roles: ["curator", "ops", "founder"],
    input: z.object({
      requestId: uuid,
      targets: z.array(z.union([z.string().url().max(500), z.object({ table: z.enum(["places", "events", "activities", "plan_album_photos"]), id: uuid })])).max(50),
    }),
    sql: { fn: "admin_takedown_targets", args: ["requestId", "targets:jsonb"] },
  },
  "takedown.act": {
    roles: ["curator", "ops", "founder"],
    input: z
      .object({
        requestId: uuid,
        action: z.enum(TAKEDOWN_ACTIONS),
        reason: optionalReason,
        optoutPattern: z.string().trim().min(3).max(300).optional(),
        optoutScope: z.enum(OPTOUT_SCOPES).optional(),
      })
      .refine((v) => !["remove", "correct", "reject", "escalate"].includes(v.action) || v.reason !== undefined, {
        message: "Give a reason: all but Hide need one.",
        path: ["reason"],
      })
      .refine((v) => (v.optoutPattern === undefined) === (v.optoutScope === undefined), {
        message: "Give the opt-out pattern and its scope together.",
        path: ["optoutScope"],
      }),
    sql: { fn: "admin_takedown_act", args: ["requestId", "action", "reason", "optoutPattern", "optoutScope"] },
  },
  "takedown.replySent": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ requestId: uuid }),
    sql: { fn: "admin_takedown_reply_sent", args: ["requestId"] },
  },
  "pause.set": {
    roles: ["ops", "founder"],
    input: z
      .object({ scope: z.enum(PAUSE_SCOPES), target: z.string().trim().min(1).max(100).optional(), reason, until: isoTime.optional() })
      .refine((v) => (v.scope === "all") === (v.target === undefined), { message: "Everything takes no target; the others need one.", path: ["target"] }),
    sql: { fn: "admin_pause_set", args: ["scope", "target", "reason", "until:timestamptz"] },
  },
  "pause.lift": {
    roles: ["ops", "founder"],
    input: z.object({ pauseId: uuid, reason }),
    sql: { fn: "admin_pause_lift", args: ["pauseId", "reason"] },
  },
  "booking.resolve": {
    roles: ["ops", "founder"],
    input: z
      .object({
        bookingId: uuid,
        outcome: z.enum(BOOKING_OUTCOMES),
        expectedVersion: z.number().int().nonnegative(),
        slot: isoTime.optional(),
        note: reason,
      })
      .refine((v) => v.outcome !== "confirm" || v.slot !== undefined, { message: "Give the confirmed time.", path: ["slot"] }),
    sql: { fn: "admin_booking_resolve", args: ["bookingId", "outcome", "expectedVersion", "slot:timestamptz", "note"] },
  },
  "booking.takeOver": {
    roles: ["ops", "founder"],
    input: z.object({ bookingId: uuid, expectedVersion: z.number().int().nonnegative() }),
    sql: { fn: "admin_booking_take_over", args: ["bookingId", "expectedVersion"] },
  },
  "booking.release": {
    roles: ["ops", "founder"],
    input: z.object({ bookingId: uuid, expectedVersion: z.number().int().nonnegative() }),
    sql: { fn: "admin_booking_release", args: ["bookingId", "expectedVersion"] },
  },
  "budget.cap": {
    roles: ["founder"],
    input: z.object({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      service: z.string().min(1).max(60),
      capMicroUsd: z.number().int().positive("Enter an amount above $0.").max(1_000_000_000, "$1,000 is the most for one day."),
      reason,
    }),
    sql: { fn: "admin_budget_cap", args: ["day:date", "service", "capMicroUsd:bigint", "reason"] },
  },
  "source.update": {
    roles: ["curator", "ops", "founder"],
    input: z.object({
      sourceId: uuid,
      changes: z
        .object({
          paused: z.boolean(),
          opted_out: z.boolean(),
          human_only: z.boolean(),
          risk_tier: z.number().int().min(1).max(4),
          schedule: z.string().max(100).nullable(),
          market_switches: z.record(z.string(), z.boolean()),
        })
        .partial()
        .strict()
        .refine((c) => Object.keys(c).length > 0, { message: "Nothing to change." }),
      reason,
    }),
    sql: { fn: "admin_source_update", args: ["sourceId", "changes:jsonb", "reason"] },
  },
  "source.purge": {
    roles: ["founder"],
    input: z.object({ sourceId: uuid, requestId: uuid.optional(), reason }),
    sql: { fn: "admin_source_purge", args: ["sourceId", "requestId", "reason"] },
  },
  "optout.add": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ pattern: z.string().trim().min(3).max(300), scope: z.enum(OPTOUT_SCOPES), requestId: uuid.optional(), reason }),
    sql: { fn: "admin_optout_add", args: ["pattern", "scope", "requestId", "reason"] },
  },
  "switch.set": {
    roles: ["founder"],
    input: z.object({
      scope: z.string().regex(/^(global|country:[A-Z]{2}|city:[a-z0-9-]+)$/),
      key: z.enum(["vendor_review_text", "vendor_sources", "own_review_text"]),
      on: z.boolean(),
      reason,
    }).refine((v) => v.key !== "own_review_text" || v.reason.length >= 10, {
      message: "The own review-text switch needs a reason of 10 characters or more.",
      path: ["reason"],
    }),
    sql: { fn: "admin_switch_set", args: ["scope", "key", "on", "reason"] },
  },
  // ps2011: the 100-place hand check on the Data quality page (X9). A draw adds a new run; it never
  // changes an earlier one. A place passes only when all four answers are yes.
  "handCheck.draw": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ cityId: uuid.optional(), size: z.number().int().min(1).max(500).optional() }),
    sql: { fn: "admin_hand_check_draw", args: ["cityId", "size:integer"] },
  },
  "handCheck.record": {
    roles: ["curator", "ops", "founder"],
    input: z.object({
      itemId: uuid,
      isOpen: z.boolean({ required_error: "Answer: is it open?" }),
      rightSpot: z.boolean({ required_error: "Answer: is it in the right spot?" }),
      rightCategory: z.boolean({ required_error: "Answer: is the category right?" }),
      hoursRight: z.boolean({ required_error: "Answer: are the hours right?" }),
      note: z.string().trim().max(500).optional(),
    }),
    sql: { fn: "admin_hand_check_record", args: ["itemId", "isOpen", "rightSpot", "rightCategory", "hoursRight", "note"] },
  },
  "own.takedown": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ sourceId: uuid, kind: z.enum(OWN_ITEM_KINDS), itemId: uuid, requestId: uuid.optional(), reason }),
    sql: { fn: "admin_own_takedown", args: ["sourceId", "kind", "itemId", "requestId", "reason"] },
  },
  // By work email: makes the account if there is none (pwfix-staffadd). The address rule is also in the database.
  "staff.add": {
    roles: ["founder"],
    input: z.object({
      email: z.string().trim().toLowerCase().max(200).regex(/^(?!\.)(?!.*\.\.)[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/, "Enter a work email."),
      firstName: z.string().trim().min(1, "Enter a first name.").max(40, "40 characters at most for the name."),
      role: z.enum(STAFF_ROLES),
    }),
    sql: { fn: "admin_staff_add", args: ["email", "firstName", "role"] },
  },
  "staff.set": {
    roles: ["founder"],
    input: z.object({ userId: uuid, role: z.enum(STAFF_ROLES), grant: z.boolean() }),
    sql: { fn: "admin_staff_set", args: ["userId", "role", "grant"] },
  },
  // Trending now (pltrend): the list is an action too, so it is read with the same staff sign-in.
  "trending.list": {
    roles: ["curator", "ops", "founder"],
    input: z.object({ status: z.enum(TRENDING_STATUSES), cityId: uuid.optional() }),
    sql: { fn: "admin_trending_list", args: ["status", "cityId"] },
  },
  "trending.decide": {
    roles: ["curator", "ops", "founder"],
    input: z
      .object({ entryId: uuid, decision: z.enum(["publish", "reject", "withdraw"]), reason: optionalReason })
      .refine((v) => v.decision === "publish" || v.reason !== undefined, { message: "A reject or take-down needs a reason.", path: ["reason"] }),
    sql: { fn: "admin_trending_decide", args: ["entryId", "decision", "reason"] },
  },
  ...advisoryActions, // ps30 area advisories (ops and founder)

  // ps29 editorial lane: add, edit, remove, publish, unpublish (curator and founder).
  ...editorialActions,
} as const satisfies Record<string, { roles: readonly StaffRole[]; input: z.ZodTypeAny; sql: { fn: string; args: readonly string[] } }>;

export type AdminActionName = keyof typeof adminActions;
export type AdminActionInput<N extends AdminActionName> = z.input<(typeof adminActions)[N]["input"]>;

export const ERROR_CODES = ["forbidden", "not_found", "conflict", "invalid", "unauthenticated", "unavailable"] as const;
export type AdminErrorCode = (typeof ERROR_CODES)[number];

export const adminResponse = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), result: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }) }),
]);
export type AdminResponse = z.infer<typeof adminResponse>;

/** Postgres error codes raised by private.admin_* → contract codes. */
export function errorCodeFromSqlState(state: string | undefined): AdminErrorCode {
  switch (state) {
    case "42501":
      return "forbidden";
    case "P0002":
      return "not_found";
    case "55000":
    case "23505":
    case "40001":
    case "40P01":
      return "conflict";
    case "22023":
    case "22P02":
    case "22007":
    case "22008":
    case "22003":
    case "23514":
    case "23502":
    case "23503":
      return "invalid";
    default:
      return "unavailable";
  }
}

export function canRun(name: AdminActionName, roles: readonly StaffRole[]): boolean {
  const allowed: readonly StaffRole[] = adminActions[name].roles;
  return roles.some((r) => allowed.includes(r));
}
