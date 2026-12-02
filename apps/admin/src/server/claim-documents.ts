import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "./env.ts";
import type { Staff } from "./session.ts";
import { staffClient } from "./supabase.ts";

export const DOCUMENT_LINK_SECONDS = 120;

export type DocumentLink = { ok: true; url: string } | { ok: false; message: string };

/**
 * One short-lived signed link to a document a venue uploaded for its claim. The database function
 * public.staff_claim_document_open checks the staff role (curator, ops, founder), checks the path
 * is one of this claim's evidence_paths, and writes the audit row. Only then does the server sign
 * a link with the service key, which never leaves the server. `index` picks the document from the
 * claim's own list, so the browser never names a storage path.
 */
export async function openClaimDocument(staff: Staff, claimId: string, index: number): Promise<DocumentLink> {
  const e = env();
  if (!e.serviceKey) return { ok: false, message: "Documents cannot be opened here: SUPABASE_SERVICE_ROLE_KEY is not set on the console server." };
  const db = staffClient(staff.accessToken);
  const claim = await db.from("venue_claims").select("evidence_paths").eq("id", claimId).maybeSingle();
  if (claim.error || !claim.data) return { ok: false, message: "Claim not found." };
  const paths = Array.isArray(claim.data.evidence_paths) ? (claim.data.evidence_paths as unknown[]) : [];
  const path = Number.isInteger(index) ? paths[index] : undefined;
  if (typeof path !== "string") return { ok: false, message: "That document is not part of this claim." };

  const admin = createClient(e.supabaseUrl, e.serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const allowed = await admin.rpc("staff_claim_document_open", { p_actor: staff.userId, p_claim: claimId, p_path: path });
  if (allowed.error) return { ok: false, message: "You cannot open this document." };
  const signed = await admin.storage.from("venue-claims").createSignedUrl(path, DOCUMENT_LINK_SECONDS);
  if (signed.error || !signed.data?.signedUrl) return { ok: false, message: "The file could not be found in storage." };
  return { ok: true, url: signed.data.signedUrl };
}
