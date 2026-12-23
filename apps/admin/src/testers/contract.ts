import { z } from "zod";

/**
 * Tester invite codes (pt1). The API makes, hashes and cancels them (apps/api/src/modules/auth/testers.ts);
 * the console only asks. The API's copy of these inputs is in its modules/admin/contract.ts, and
 * apps/api/test/admin/testers.test.ts fails when the two drift apart.
 */
export const testerActions = {
  "tester.list": { roles: ["founder"], input: z.object({}) },
  "tester.make": {
    roles: ["founder"],
    input: z.object({
      label: z.string().trim().min(2, "Give the code a short label.").max(40),
      phone: z.string().trim().min(9, "Enter the tester's phone number.").max(20),
      endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the last day."),
    }),
  },
  "tester.cancel": { roles: ["founder"], input: z.object({ id: z.string().uuid() }) },
} as const;

export type TesterActionName = keyof typeof testerActions;

export interface TesterCode {
  id: string;
  label: string;
  state: "not used yet" | "in use" | "ended" | "cancelled";
  endsAt: string;
  createdAt: string;
  firstUsedAt: string | null;
}
export interface MadeCode {
  id: string;
  label: string;
  code: string;
  endsAt: string;
}
