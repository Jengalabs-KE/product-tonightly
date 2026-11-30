import { z } from "zod";
import { IsoTime, Uuid } from "./common";

/** Actions that need the user's tap (plan/01 6.4). Agents can never create one. */
export const ApprovalAction = z.enum([
  "booking_send",
  "booking_change",
  "booking_cancel",
  "counter_accept",
  "payment_start",
  "venue_message",
]);
export const ApprovalTarget = z.enum(["bookings", "payment_intents", "plans"]);

/**
 * The details the person saw on the sheet, exactly as shown. The tool that acts later must send
 * the same details, or the gate refuses. Flat values only, so the hash is stable.
 */
export const ApprovalDetails = z
  .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/), z.union([z.string().max(500), z.number(), z.boolean(), z.null()]))
  .refine((d) => Object.keys(d).length >= 1 && Object.keys(d).length <= 30, { message: "1 to 30 details" });

export const CreateApprovalBody = z.strictObject({
  action: ApprovalAction,
  targetTable: ApprovalTarget,
  targetId: Uuid,
  details: ApprovalDetails,
});
export const Approval = z.object({
  id: Uuid,
  action: ApprovalAction,
  targetTable: ApprovalTarget,
  targetId: Uuid,
  detailsHash: z.string(),
  expiresAt: IsoTime,
});
export const ApprovalResponse = z.object({ approval: Approval });
