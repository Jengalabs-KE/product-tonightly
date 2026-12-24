/**
 * Data rights (B37r): delete my account and download my data (docs/product/12, "Data rights").
 *
 * Same shape as the route tables in `packages/contracts`, so the integrator can move this file there
 * unchanged. One difference: `downloadMyData` answers with a zip file, not JSON, so its `response`
 * names no schema (`file: "zip"`).
 */
import { IsoTime } from "@tonightly/contracts";
import { z } from "zod";

/** Days between "delete my account" and the hard delete. The user can cancel inside them. */
export const DELETION_GRACE_DAYS = 7;

export const DeletionStatus = z.object({
  /** True while the account waits for its hard delete. */
  scheduled: z.boolean(),
  /** When the nightly job deletes the account for good (the first run after this time). */
  deleteAt: IsoTime.nullable(),
  /** Keep your Takes public as "former user" (no name, no profile photo, no link to you; photos in them stay). */
  keepTakes: z.boolean(),
  /** The last day the law allows (reg. 12: within 14 days of the request). */
  dueBy: z.iso.date().nullable(),
});
export type DeletionStatus = z.infer<typeof DeletionStatus>;

export const RequestDeletionBody = z.strictObject({
  /** The user typed or tapped the confirmation: the app sends the literal word. */
  confirm: z.literal("DELETE"),
  keepTakes: z.boolean().default(false),
});

export type PrivacyLimitClass = "data_export" | "data_delete";

export interface PrivacyRouteDef {
  method: "GET" | "POST" | "DELETE";
  path: string;
  /** "user": members and web guests alike; the rights are the same for both. */
  access: "user";
  limit: PrivacyLimitClass;
  body?: z.ZodType;
  response?: z.ZodType;
  file?: "zip";
  status: 200 | 202;
  summary: string;
}

const r = <const T extends PrivacyRouteDef>(def: T): T => def;

export const privacyRoutes = {
  getAccountDeletion: r({
    method: "GET", path: "/me/account-deletion", access: "user", limit: "data_delete", response: DeletionStatus, status: 200,
    summary: "Whether your account is set to be deleted, and when. Works while deletion is pending.",
  }),
  requestAccountDeletion: r({
    method: "POST", path: "/me/account-deletion", access: "user", limit: "data_delete", body: RequestDeletionBody,
    response: DeletionStatus, status: 202,
    summary: `Delete my account: signs you out everywhere; deleted for good after ${DELETION_GRACE_DAYS} days unless you cancel.`,
  }),
  cancelAccountDeletion: r({
    method: "DELETE", path: "/me/account-deletion", access: "user", limit: "data_delete", response: DeletionStatus, status: 200,
    summary: "Keep my account: cancels a pending deletion (sign in again first).",
  }),
  downloadMyData: r({
    method: "GET", path: "/me/data-export", access: "user", limit: "data_export", file: "zip", status: 200,
    summary: "Download my data: a zip of everything we hold that is yours, and only yours.",
  }),
} as const;

export type PrivacyRouteName = keyof typeof privacyRoutes;
