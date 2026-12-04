"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/src/server/api/index.ts";
import { requireStaff } from "@/src/server/session.ts";
import { parseDecision } from "./model.ts";

export interface DecisionState {
  ok?: boolean;
  message?: string;
}

/**
 * Approve or reject one claim. The door for the claims screens: only staff with the claims
 * screen (curator, ops, founder) get past `requireStaff`; the reason is required for both
 * decisions; then the shared `claim.decide` action checks the role again in the API and the
 * database, which writes the audit row in the same transaction.
 */
export async function decideClaim(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const staff = await requireStaff("claims");
  const parsed = parseDecision(form);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const result = await runAction(staff, "claim.decide", parsed.input);
  if (!result.ok) return { ok: false, message: result.error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: parsed.input.decision === "verify" ? "Claim approved." : "Claim rejected." };
}
