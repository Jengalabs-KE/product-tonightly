import { z } from "zod";

/** Bumped when a response shape changes in a way old apps cannot read. */
export const CONTRACT_VERSION = "1.0.0";

export const Uuid = z.uuid();
export const IsoTime = z.iso.datetime({ offset: true });
export const IsoDate = z.iso.date();
export const CurrencyCode = z.string().regex(/^[A-Z]{3}$/);

/** A closed-open time range. The end is after the start. */
export const TimeRange = z
  .strictObject({ start: IsoTime, end: IsoTime })
  .refine((r) => Date.parse(r.end) > Date.parse(r.start), { message: "end must be after start" });
export type TimeRange = z.infer<typeof TimeRange>;

export const LatLng = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type LatLng = z.infer<typeof LatLng>;

/** E.164, or a local Kenyan number (07..., 01...) that the API turns into E.164. */
export const PhoneInput = z.string().trim().min(9).max(20).regex(/^\+?[0-9 ()-]+$/);

/** An opaque ID the app keeps for one install, so limits can apply per device. */
export const DeviceId = z.string().min(8).max(128).regex(/^[A-Za-z0-9_.:-]+$/);
export const Platform = z.enum(["ios", "android", "web"]);

export const Ok = z.object({ ok: z.literal(true) });

export const StaffRole = z.enum(["curator", "moderator", "ops", "founder"]);
export type StaffRole = z.infer<typeof StaffRole>;

/** Every error the API returns has this shape. Messages are plain English and safe to show. */
export const ErrorCode = z.enum([
  "bad_request",
  "unauthorised",
  "forbidden",
  "not_found",
  "conflict",
  "rate_limited",
  "gone",
  "internal",
  "unavailable",
  // sign-in
  "code_wrong",
  "code_expired",
  "code_used_up",
  "session_ended",
  "guest_not_allowed",
  // consent
  "consent_needed",
  /** A yes that rests on an older answer than the no the account has by now (`lastKnownAt`). */
  "answered_since",
  // plans
  "plan_closed",
  "plan_full",
  "link_gone",
  "guest_token_invalid",
  "join_needs_approval",
  "pitch_limit",
  "pool_full",
  "already_pitched",
  "quorum_not_met",
  "not_listed",
  "votes_are_private",
  "one_love",
  /** pt36: the plan has its most people going; the caller can wait in line. */
  "seats_full",
  // approvals
  "approval_refused",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ErrorBody = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string(),
    retryAfterSeconds: z.number().int().positive().optional(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

/** Cursor paging: pass `before` (the ID of the oldest item you have) to get older items. */
export const PageQuery = z.strictObject({
  before: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
