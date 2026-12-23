/**
 * The staff actions the admin console sends to `POST /admin/actions/{name}`. Only the collection
 * actions are served so far; the console's other actions (apps/admin/src/contract/admin.ts) answer
 * `invalid` ("Unknown action.") until they are added here.
 *
 * This is the API's copy of apps/admin/src/collections/{contract,defs}.ts and of the response and
 * error codes in apps/admin/src/contract/admin.ts: the console does not depend on this package.
 * apps/api/test/admin/parity.test.ts fails when the two drift apart.
 */
import { z } from "zod";

export type AdminErrorCode = "forbidden" | "not_found" | "conflict" | "invalid" | "unauthenticated" | "unavailable";
export type AdminResponse = { ok: true; result: unknown } | { ok: false; error: { code: AdminErrorCode; message: string } };

/** The console's routes: the actions, and the one read it has (pt5a). The app's route-table test reads this. */
export const adminActionRoutes = {
  adminAction: { method: "POST", path: "/admin/actions/:name" },
  adminWeeklySummary: { method: "GET", path: "/admin/weekly-summary" },
} as const;

/** Who may read the weekly summary of the test groups. */
export const WEEKLY_SUMMARY_ROLES: readonly string[] = ["ops", "founder"];

// The console accepts any 8-4-4-4-12 ID (zod 3), so this does too.
const uuid = z.guid();
const reason = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);
const ruleKey = z.string().regex(/^(must|never):\d{1,3}$/);
const slug = z.string().regex(/^[a-z0-9-]+$/);

const collectionDef = z.object({
  slug,
  title: z.string().trim().min(1).max(80),
  occasion: z.string().trim().min(1),
  promise: z.string().default(""),
  kind: z.enum(["places", "events"]),
  min_items: z.number().int().min(1),
  max_items: z.number().int().min(1),
  recheck_days: z.number().int().min(1),
  must: z.array(z.string().min(1)).default([]),
  prefer: z.array(z.string()).default([]),
  never: z
    .array(z.object({ text: z.string().trim().min(1), check: z.enum(["walk_in_only", "adults_only", "alcohol_main", "club"]).nullable() }))
    .default([]),
  spread: z.string().default(""),
  publish_by: z.string().default(""),
});

const CURATORS = ["curator", "founder"] as const;

interface ActionSpec {
  roles: readonly string[];
  input: z.ZodType;
  /** The database function and its inputs after the staff ID, in the function's order. */
  sql: { fn: string; args: readonly string[] };
}

export const collectionActions = {
  "collection.define": {
    roles: ["founder"],
    input: z.object({ definitions: z.array(collectionDef).min(1).max(40) }),
    sql: { fn: "admin_collection_define", args: ["definitions:jsonb"] },
  },
  "collection.start": {
    roles: CURATORS,
    input: z.object({ slug }),
    sql: { fn: "admin_collection_start", args: ["slug"] },
  },
  "collection.add": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid, placeId: uuid, confirmed: z.array(ruleKey).max(40).default([]) }),
    sql: { fn: "admin_collection_add", args: ["collectionId", "placeId", "confirmed:text[]"] },
  },
  "collection.remove": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid, placeId: uuid, reason }),
    sql: { fn: "admin_collection_remove", args: ["collectionId", "placeId", "reason"] },
  },
  "collection.addEvent": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid, eventId: uuid, confirmed: z.array(ruleKey).max(40).default([]) }),
    sql: { fn: "admin_collection_add_event", args: ["collectionId", "eventId", "confirmed:text[]"] },
  },
  "collection.removeEvent": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid, eventId: uuid, reason }),
    sql: { fn: "admin_collection_remove_event", args: ["collectionId", "eventId", "reason"] },
  },
  "collection.publish": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid }),
    sql: { fn: "admin_collection_publish", args: ["collectionId"] },
  },
  "collection.unpublish": {
    roles: CURATORS,
    input: z.object({ collectionId: uuid, reason }),
    sql: { fn: "admin_collection_unpublish", args: ["collectionId", "reason"] },
  },
} as const satisfies Record<string, ActionSpec>;

/**
 * Tester invite codes (pt1), run by the API itself: the code is made and hashed here, with the API's own
 * key, so the database never sees it. The console's copy: apps/admin/src/testers/contract.ts.
 */
export const testerActions = {
  "tester.list": { roles: ["founder"], input: z.object({}) },
  "tester.make": {
    roles: ["founder"],
    input: z.object({ label: z.string().trim().min(2, "Give the code a short label.").max(40), phone: z.string().trim().min(9, "Enter the tester's phone number.").max(20), endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the last day.") }),
  },
  "tester.cancel": { roles: ["founder"], input: z.object({ id: uuid }) },
} as const satisfies Record<string, Omit<ActionSpec, "sql">>;

export type TesterActionName = keyof typeof testerActions;

export type CollectionActionName = keyof typeof collectionActions;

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
