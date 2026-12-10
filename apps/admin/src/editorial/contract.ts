/**
 * The editorial lane's staff actions (ps29), in the shape of src/contract/admin.ts. They are part of
 * `adminActions` (one spread line there), so the console's one door (runAdminAction) and the API's
 * `/admin/actions/{name}` run them like every other action: role check, input check, then
 * `private.admin_editorial_*` with the signed-in staff member's ID. The database checks the role and
 * every rule again and writes the audit row.
 */
import { z } from "zod";
import type { StaffRole } from "../contract/admin.ts";
import { REASON_MAX, REASON_MIN, cleanReason } from "./rules.ts";

export const EDITORIAL_ROLES = ["curator", "founder"] as const satisfies readonly StaffRole[];

const uuid = z.string().uuid();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Pick a month.");
const pickReason = z
  .string()
  .transform(cleanReason)
  .pipe(
    z
      .string()
      .min(1, "A reason is required.")
      .min(REASON_MIN, `The reason is too short (${REASON_MIN} characters at least).`)
      .max(REASON_MAX, `The reason is too long (${REASON_MAX} characters at most).`),
  );
const why = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);

export const editorialActions = {
  "editorial.add": {
    roles: EDITORIAL_ROLES,
    input: z.object({ areaId: uuid, month, placeId: uuid, reason: pickReason }),
    sql: { fn: "admin_editorial_add", args: ["areaId", "month:date", "placeId", "reason"] },
  },
  "editorial.edit": {
    roles: EDITORIAL_ROLES,
    input: z.object({ pickId: uuid, reason: pickReason }),
    sql: { fn: "admin_editorial_edit", args: ["pickId", "reason"] },
  },
  "editorial.remove": {
    roles: EDITORIAL_ROLES,
    input: z.object({ pickId: uuid, why }),
    sql: { fn: "admin_editorial_remove", args: ["pickId", "why"] },
  },
  "editorial.publish": {
    roles: EDITORIAL_ROLES,
    input: z.object({ areaId: uuid, month }),
    sql: { fn: "admin_editorial_publish", args: ["areaId", "month:date"] },
  },
  "editorial.unpublish": {
    roles: EDITORIAL_ROLES,
    input: z.object({ areaId: uuid, month, why }),
    sql: { fn: "admin_editorial_unpublish", args: ["areaId", "month:date", "why"] },
  },
} as const satisfies Record<string, { roles: readonly StaffRole[]; input: z.ZodTypeAny; sql: { fn: string; args: readonly string[] } }>;

export type EditorialActionName = keyof typeof editorialActions;

/** Who may open the Editorial screen and use its buttons. */
export function canUseEditorial(roles: readonly StaffRole[]): boolean {
  return roles.some((r) => (EDITORIAL_ROLES as readonly string[]).includes(r));
}
