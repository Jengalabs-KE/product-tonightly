/**
 * The collection actions, in the shape of src/contract/admin.ts (`roles`, `input`, `sql`), so the
 * integrator can add them to `adminActions` with one line: `...collectionActions`. Until then the
 * collections screen uses its own door (actions.ts, run.ts), which behaves the same way:
 * role check, input check, then `private.admin_collection_*` with the signed-in staff member's ID.
 * Publish and unpublish need the curator role (or the founder, who holds every staff power).
 */
import { z } from "zod";
import type { StaffRole } from "../contract/admin.ts";
import { collectionDef } from "./defs.ts";

const uuid = z.string().uuid();
const reason = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);
/** 'must:<n>' or 'never:<n>': a rule the curator confirms by hand (see manualRules). */
const ruleKey = z.string().regex(/^(must|never):\d{1,3}$/);

export const COLLECTION_ROLES = ["curator", "founder"] as const satisfies readonly StaffRole[];

export const collectionActions = {
  "collection.define": {
    roles: ["founder"],
    input: z.object({ definitions: z.array(collectionDef).min(1).max(40) }),
    sql: { fn: "admin_collection_define", args: ["definitions:jsonb"] },
  },
  "collection.start": {
    roles: COLLECTION_ROLES,
    input: z.object({ slug: z.string().regex(/^[a-z0-9-]+$/) }),
    sql: { fn: "admin_collection_start", args: ["slug"] },
  },
  "collection.add": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid, placeId: uuid, confirmed: z.array(ruleKey).max(40).default([]) }),
    sql: { fn: "admin_collection_add", args: ["collectionId", "placeId", "confirmed:text[]"] },
  },
  "collection.remove": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid, placeId: uuid, reason }),
    sql: { fn: "admin_collection_remove", args: ["collectionId", "placeId", "reason"] },
  },
  "collection.addEvent": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid, eventId: uuid, confirmed: z.array(ruleKey).max(40).default([]) }),
    sql: { fn: "admin_collection_add_event", args: ["collectionId", "eventId", "confirmed:text[]"] },
  },
  "collection.removeEvent": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid, eventId: uuid, reason }),
    sql: { fn: "admin_collection_remove_event", args: ["collectionId", "eventId", "reason"] },
  },
  "collection.publish": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid }),
    sql: { fn: "admin_collection_publish", args: ["collectionId"] },
  },
  "collection.unpublish": {
    roles: COLLECTION_ROLES,
    input: z.object({ collectionId: uuid, reason }),
    sql: { fn: "admin_collection_unpublish", args: ["collectionId", "reason"] },
  },
} as const satisfies Record<string, { roles: readonly StaffRole[]; input: z.ZodTypeAny; sql: { fn: string; args: readonly string[] } }>;

export type CollectionActionName = keyof typeof collectionActions;

export function canRunCollection(name: CollectionActionName, roles: readonly StaffRole[]): boolean {
  const allowed: readonly StaffRole[] = collectionActions[name].roles;
  return roles.some((r) => allowed.includes(r));
}

/** Who may open the collections screen and use its buttons. */
export function canUseCollections(roles: readonly StaffRole[]): boolean {
  return roles.some((r) => (COLLECTION_ROLES as readonly string[]).includes(r));
}
