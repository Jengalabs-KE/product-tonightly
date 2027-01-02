/**
 * The console's other staff actions (queue, places, events, claims, reports, takedowns, agents, bookings,
 * cost, sources, data quality, staff, area advisories, editorial picks and Trending): who may run each one,
 * its input, and the database function that does the work, checks the role again and writes the audit row.
 *
 * The API's copy of `adminActions` in apps/admin/src/contract/admin.ts (with its advisory and editorial
 * parts): the console does not depend on this package. apps/api/test/admin/parity.test.ts fails when an
 * action is missing here or differs in roles, input or database function.
 */
import { z } from "zod";
import type { ActionSpec } from "./contract";

// The console accepts any 8-4-4-4-12 ID (zod 3), so this does too.
const uuid = z.guid();
const reason = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);
const optionalReason = reason.optional();
const jsonObject = z.record(z.string(), z.unknown());
const isoTime = z.iso.datetime({ offset: true });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A day as YYYY-MM-DD.");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Pick a month.");
/** An editorial pick's reason: runs of spaces and line breaks become one space (the console's cleanReason). */
const pickReason = z
  .string()
  .transform((v) => v.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1, "A reason is required.").min(10, "The reason is too short (10 characters at least).").max(200, "The reason is too long (200 characters at most)."));

const HUB = ["curator", "ops", "founder"] as const;
const DESK = ["ops", "founder"] as const;
const MODERATORS = ["moderator", "founder"] as const;
const EDITORS = ["curator", "founder"] as const;
const FOUNDER = ["founder"] as const;

const OPTOUT_SCOPES = ["domain", "handle", "venue", "url"] as const;
const DAY_MS = 86_400_000;

export const consoleActions = {
  // Verification queue
  "queue.take": { roles: HUB, input: z.object({ itemId: uuid }), sql: { fn: "admin_queue_take", args: ["itemId"] } },
  "queue.release": { roles: HUB, input: z.object({ itemId: uuid }), sql: { fn: "admin_queue_release", args: ["itemId"] } },
  "queue.decide": {
    roles: HUB,
    input: z
      .object({
        itemId: uuid,
        decision: z.enum(["publish", "edit_publish", "merge", "reject", "hold"]),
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
    roles: HUB,
    input: z.object({ checkId: uuid, correct: z.boolean(), errorType: z.string().trim().max(200).optional() }),
    sql: { fn: "admin_spot_check", args: ["checkId", "correct", "errorType"] },
  },

  // Places and events
  "place.edit": {
    roles: HUB,
    input: z.object({ placeId: uuid, changes: jsonObject, reason: optionalReason }),
    sql: { fn: "admin_place_edit", args: ["placeId", "changes:jsonb", "reason"] },
  },
  /** pxl6r: staff opened the address; it is, or is no longer, the place's own. Only then is it shown. */
  "place.websiteCheck": {
    roles: HUB,
    input: z.object({ placeId: uuid, url: z.string().trim().min(8).max(2000), own: z.boolean(), reason }).strict(),
    sql: { fn: "admin_place_website_check", args: ["placeId", "url", "own", "reason"] },
  },
  "placeKind.set": {
    roles: HUB,
    input: z
      .object({
        placeId: uuid,
        kind: z.enum(["restaurant", "bar", "club", "lounge", "cafe", "rooftop", "live_music", "event_venue", "everyday", "outside"]),
        reason: optionalReason,
      })
      .strict(),
    sql: { fn: "admin_place_kind_set", args: ["placeId", "kind", "reason"] },
  },
  "listing.status": {
    roles: HUB,
    input: z.object({ table: z.enum(["places", "events"]), id: uuid, status: z.enum(["live", "hidden", "removed"]), reason }),
    sql: { fn: "admin_listing_status", args: ["table", "id", "status", "reason"] },
  },
  "merge.create": {
    roles: HUB,
    input: z.object({ kind: z.enum(["place", "event"]), keptId: uuid, mergedId: uuid, reason }),
    sql: { fn: "admin_record_merge", args: ["kind", "keptId", "mergedId", "reason"] },
  },
  "merge.undo": { roles: HUB, input: z.object({ mergeId: uuid, reason }), sql: { fn: "admin_merge_undo", args: ["mergeId", "reason"] } },
  "event.edit": {
    roles: HUB,
    input: z.object({ eventId: uuid, changes: jsonObject, reason: optionalReason }),
    sql: { fn: "admin_event_edit", args: ["eventId", "changes:jsonb", "reason"] },
  },
  "series.save": {
    roles: HUB,
    input: z.object({ seriesId: uuid.nullable(), fields: jsonObject }),
    sql: { fn: "admin_series_save", args: ["seriesId", "fields:jsonb"] },
  },
  "claim.decide": {
    roles: HUB,
    input: z
      .object({ claimId: uuid, decision: z.enum(["verify", "reject"]), placeId: uuid.optional(), reason: optionalReason, checkedAnotherWay: z.boolean().optional() })
      .refine((v) => v.decision !== "reject" || v.reason !== undefined, { message: "A reject needs a reason.", path: ["reason"] })
      .refine((v) => v.checkedAnotherWay !== true || v.reason !== undefined, { message: "Say how you checked it in the reason.", path: ["reason"] }),
    sql: { fn: "admin_claim_decide", args: ["claimId", "decision", "placeId", "reason", "checkedAnotherWay"] },
  },

  // Moderation. seen: the report's updated_at as the page loaded it; refused if the report has changed since.
  "report.decide": {
    roles: MODERATORS,
    input: z.object({ reportId: uuid, action: z.enum(["dismiss", "warn", "hide", "remove", "restore", "suspend"]), reason, seen: isoTime }),
    sql: { fn: "admin_report_decide", args: ["reportId", "action", "reason", "seen:timestamptz"] },
  },
  "report.removeWords": {
    roles: MODERATORS,
    input: z.object({ reportId: uuid, reason }),
    sql: { fn: "admin_report_words_remove", args: ["reportId", "reason"] },
  },
  "report.appeal": {
    roles: MODERATORS,
    input: z.object({ reportId: uuid, outcome: z.enum(["upheld", "overturned"]), reason }),
    sql: { fn: "admin_report_appeal", args: ["reportId", "outcome", "reason"] },
  },

  // Takedowns
  "takedown.targets": {
    roles: HUB,
    input: z.object({
      requestId: uuid,
      targets: z.array(z.union([z.url().max(500), z.object({ table: z.enum(["places", "events", "activities", "plan_album_photos"]), id: uuid })])).max(50),
    }),
    sql: { fn: "admin_takedown_targets", args: ["requestId", "targets:jsonb"] },
  },
  "takedown.act": {
    roles: HUB,
    input: z
      .object({
        requestId: uuid,
        action: z.enum(["hide", "remove", "correct", "reject", "escalate"]),
        reason: optionalReason,
        optoutPattern: z.string().trim().min(3).max(300).optional(),
        optoutScope: z.enum(OPTOUT_SCOPES).optional(),
      })
      .refine((v) => !["remove", "correct", "reject", "escalate"].includes(v.action) || v.reason !== undefined, { message: "Give a reason: all but Hide need one.", path: ["reason"] })
      .refine((v) => (v.optoutPattern === undefined) === (v.optoutScope === undefined), {
        message: "Give the opt-out pattern and its scope together.",
        path: ["optoutScope"],
      }),
    sql: { fn: "admin_takedown_act", args: ["requestId", "action", "reason", "optoutPattern", "optoutScope"] },
  },
  "takedown.replySent": { roles: HUB, input: z.object({ requestId: uuid }), sql: { fn: "admin_takedown_reply_sent", args: ["requestId"] } },

  // Agents and the bookings desk
  "pause.set": {
    roles: DESK,
    input: z
      .object({ scope: z.enum(["agent", "venue", "city", "all"]), target: z.string().trim().min(1).max(100).optional(), reason, until: isoTime.optional() })
      .refine((v) => (v.scope === "all") === (v.target === undefined), { message: "Everything takes no target; the others need one.", path: ["target"] }),
    sql: { fn: "admin_pause_set", args: ["scope", "target", "reason", "until:timestamptz"] },
  },
  "pause.lift": { roles: DESK, input: z.object({ pauseId: uuid, reason }), sql: { fn: "admin_pause_lift", args: ["pauseId", "reason"] } },
  "booking.resolve": {
    roles: DESK,
    input: z
      .object({
        bookingId: uuid,
        outcome: z.enum(["confirm", "decline", "needs_info"]),
        expectedVersion: z.number().int().nonnegative(),
        slot: isoTime.optional(),
        note: reason,
      })
      .refine((v) => v.outcome !== "confirm" || v.slot !== undefined, { message: "Give the confirmed time.", path: ["slot"] }),
    sql: { fn: "admin_booking_resolve", args: ["bookingId", "outcome", "expectedVersion", "slot:timestamptz", "note"] },
  },
  "booking.takeOver": {
    roles: DESK,
    input: z.object({ bookingId: uuid, expectedVersion: z.number().int().nonnegative() }),
    sql: { fn: "admin_booking_take_over", args: ["bookingId", "expectedVersion"] },
  },
  "booking.release": {
    roles: DESK,
    input: z.object({ bookingId: uuid, expectedVersion: z.number().int().nonnegative() }),
    sql: { fn: "admin_booking_release", args: ["bookingId", "expectedVersion"] },
  },

  // Cost, sources and switches
  "budget.cap": {
    roles: FOUNDER,
    input: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), service: z.string().min(1).max(60), capMicroUsd: z.number().int().positive("Enter an amount above $0.").max(1_000_000_000, "$1,000 is the most for one day."), reason }),
    sql: { fn: "admin_budget_cap", args: ["day:date", "service", "capMicroUsd:bigint", "reason"] },
  },
  "source.update": {
    roles: HUB,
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
    roles: FOUNDER,
    input: z.object({ sourceId: uuid, requestId: uuid.optional(), reason }),
    sql: { fn: "admin_source_purge", args: ["sourceId", "requestId", "reason"] },
  },
  "optout.add": {
    roles: HUB,
    input: z.object({ pattern: z.string().trim().min(3).max(300), scope: z.enum(OPTOUT_SCOPES), requestId: uuid.optional(), reason }),
    sql: { fn: "admin_optout_add", args: ["pattern", "scope", "requestId", "reason"] },
  },
  "switch.set": {
    roles: FOUNDER,
    input: z
      .object({
        scope: z.string().regex(/^(global|country:[A-Z]{2}|city:[a-z0-9-]+)$/),
        key: z.enum(["vendor_review_text", "vendor_sources", "own_review_text"]),
        on: z.boolean(),
        reason,
      })
      .refine((v) => v.key !== "own_review_text" || v.reason.length >= 10, {
        message: "The own review-text switch needs a reason of 10 characters or more.",
        path: ["reason"],
      }),
    sql: { fn: "admin_switch_set", args: ["scope", "key", "on", "reason"] },
  },
  "own.takedown": {
    roles: HUB,
    input: z.object({ sourceId: uuid, kind: z.enum(["place", "event", "trend"]), itemId: uuid, requestId: uuid.optional(), reason }),
    sql: { fn: "admin_own_takedown", args: ["sourceId", "kind", "itemId", "requestId", "reason"] },
  },

  // Data quality: the hand check
  "handCheck.draw": {
    roles: HUB,
    input: z.object({ cityId: uuid.optional(), size: z.number().int().min(1).max(500).optional() }),
    sql: { fn: "admin_hand_check_draw", args: ["cityId", "size:integer"] },
  },
  "handCheck.record": {
    roles: HUB,
    input: z.object({
      itemId: uuid,
      isOpen: z.boolean("Answer: is it open?"),
      rightSpot: z.boolean("Answer: is it in the right spot?"),
      rightCategory: z.boolean("Answer: is the category right?"),
      hoursRight: z.boolean("Answer: are the hours right?"),
      note: z.string().trim().max(500).optional(),
    }),
    sql: { fn: "admin_hand_check_record", args: ["itemId", "isOpen", "rightSpot", "rightCategory", "hoursRight", "note"] },
  },

  // By work email: makes the account if there is none (pwfix-staffadd). The address rule is also in the database.
  "staff.add": {
    roles: FOUNDER,
    input: z.object({
      email: z.string().trim().toLowerCase().max(200).regex(/^(?!\.)(?!.*\.\.)[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/, "Enter a work email."),
      firstName: z.string().trim().min(1, "Enter a first name.").max(40, "40 characters at most for the name."),
      role: z.enum(["curator", "moderator", "ops", "founder"]),
    }),
    sql: { fn: "admin_staff_add", args: ["email", "firstName", "role"] },
  },
  "staff.set": {
    roles: FOUNDER,
    input: z.object({ userId: uuid, role: z.enum(["curator", "moderator", "ops", "founder"]), grant: z.boolean() }),
    sql: { fn: "admin_staff_set", args: ["userId", "role", "grant"] },
  },

  // Area advisories: 14 days at most, first and last included.
  "advisory.raise": {
    roles: DESK,
    input: z
      .object({
        areaId: uuid,
        firstDay: day,
        lastDay: day,
        level: z.enum(["warn", "hide"]),
        message: z.string().trim().min(10, "Write 10 characters or more.").max(200, "200 characters at most."),
      })
      .refine((v) => v.lastDay >= v.firstDay, { message: "The last day is before the first day.", path: ["lastDay"] })
      .refine((v) => Math.round((Date.parse(`${v.lastDay}T00:00:00Z`) - Date.parse(`${v.firstDay}T00:00:00Z`)) / DAY_MS) + 1 <= 14, {
        message: "14 days at most.",
        path: ["lastDay"],
      }),
    sql: { fn: "admin_advisory_raise", args: ["areaId", "firstDay:date", "lastDay:date", "level", "message"] },
  },
  "advisory.lift": { roles: DESK, input: z.object({ advisoryId: uuid, reason }), sql: { fn: "admin_advisory_lift", args: ["advisoryId", "reason"] } },

  // Editorial picks
  "editorial.add": {
    roles: EDITORS,
    input: z.object({ areaId: uuid, month, placeId: uuid, reason: pickReason }),
    sql: { fn: "admin_editorial_add", args: ["areaId", "month:date", "placeId", "reason"] },
  },
  "editorial.edit": { roles: EDITORS, input: z.object({ pickId: uuid, reason: pickReason }), sql: { fn: "admin_editorial_edit", args: ["pickId", "reason"] } },
  "editorial.remove": { roles: EDITORS, input: z.object({ pickId: uuid, why: reason }), sql: { fn: "admin_editorial_remove", args: ["pickId", "why"] } },
  "editorial.publish": { roles: EDITORS, input: z.object({ areaId: uuid, month }), sql: { fn: "admin_editorial_publish", args: ["areaId", "month:date"] } },
  "editorial.unpublish": {
    roles: EDITORS,
    input: z.object({ areaId: uuid, month, why: reason }),
    sql: { fn: "admin_editorial_unpublish", args: ["areaId", "month:date", "why"] },
  },

  // Trending now. Its list is an action too: the console reads it with the same staff sign-in.
  "trending.list": {
    roles: HUB,
    input: z.object({ status: z.enum(["waiting", "published", "rejected", "ended", "withdrawn"]), cityId: uuid.optional() }),
    sql: { fn: "admin_trending_list", args: ["status", "cityId"] },
  },
  "trending.decide": {
    roles: HUB,
    input: z
      .object({ entryId: uuid, decision: z.enum(["publish", "reject", "withdraw"]), reason: optionalReason })
      .refine((v) => v.decision === "publish" || v.reason !== undefined, { message: "A reject or take-down needs a reason.", path: ["reason"] }),
    sql: { fn: "admin_trending_decide", args: ["entryId", "decision", "reason"] },
  },
} as const satisfies Record<string, ActionSpec>;

/** "Run now": this hour's Trending job, which is the API's own code, so it has no database function of its own. */
export const trendingRunAction = { roles: DESK, input: z.object({}) } as const;
