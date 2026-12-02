"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/src/server/api/index.ts";
import { redirect } from "next/navigation";
import { openClaimDocument } from "@/src/server/claim-documents.ts";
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

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Open one claim document: only the claims roles get past `requireStaff`, the database checks the
 * role and the path again and logs the open, then the browser is sent to a 2-minute signed link.
 * A refusal comes back as a message instead.
 */
export async function openDocument(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const staff = await requireStaff("claims");
  const claimId = String(form.get("claimId") ?? "");
  const index = Number(form.get("index"));
  if (!UUID.test(claimId)) return { ok: false, message: "Claim not found." };
  const link = await openClaimDocument(staff, claimId, index);
  if (!link.ok) return { ok: false, message: link.message };
  redirect(link.url);
}
