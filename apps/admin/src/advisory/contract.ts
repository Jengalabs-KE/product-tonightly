/**
 * The area advisory actions (ps30, docs/product/25-area-advisory.md), in the shape of
 * src/contract/admin.ts (`roles`, `input`, `sql`), added there with one line: `...advisoryActions`.
 * Only ops and the founder raise or lift; the database checks the role again and writes the audit row.
 */
import { z } from "zod";
import type { StaffRole } from "../contract/admin.ts";

export const ADVISORY_ROLES = ["ops", "founder"] as const satisfies readonly StaffRole[];
export const ADVISORY_LEVELS = ["warn", "hide"] as const;
/** At most this many days, first and last included. */
export const ADVISORY_MAX_DAYS = 14;

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A day as YYYY-MM-DD.");
const reason = z.string().trim().min(3, "Give a reason (3 characters or more).").max(500);

/** Days from `a` to `b`, both included (YYYY-MM-DD). */
export function daysIncluded(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1;
}

export const advisoryActions = {
  "advisory.raise": {
    roles: ADVISORY_ROLES,
    input: z
      .object({
        areaId: uuid,
        firstDay: day,
        lastDay: day,
        level: z.enum(ADVISORY_LEVELS),
        message: z.string().trim().min(10, "Write 10 characters or more.").max(200, "200 characters at most."),
      })
      .refine((v) => v.lastDay >= v.firstDay, { message: "The last day is before the first day.", path: ["lastDay"] })
      .refine((v) => daysIncluded(v.firstDay, v.lastDay) <= ADVISORY_MAX_DAYS, { message: "14 days at most.", path: ["lastDay"] }),
    sql: { fn: "admin_advisory_raise", args: ["areaId", "firstDay:date", "lastDay:date", "level", "message"] },
  },
  "advisory.lift": {
    roles: ADVISORY_ROLES,
    input: z.object({ advisoryId: uuid, reason }),
    sql: { fn: "admin_advisory_lift", args: ["advisoryId", "reason"] },
  },
} as const;
