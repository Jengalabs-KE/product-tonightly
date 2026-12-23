/**
 * Venue claims (X4): what the claims screens read, show and send. No database and no framework
 * in this file, so every rule here has a plain unit test (test/claims).
 */

/**
 * The claim columns the screens read, by name. The claimant's contact is sealed: no contact value
 * and nothing derived from it is in this list (a unit test checks it against FORBIDDEN_COLUMNS).
 * `contact_type` only says "phone" or "email". `evidence_paths` are Storage paths of uploaded
 * documents; the files themselves are not opened here.
 */
export const CLAIM_COLUMNS =
  "id, place_id, channel, method, status, verified_at, ended_at, terms_version, venue_name, area, claimant_name, role, contact_type, venue_link, whatsapp_bookings, evidence_paths, created_at";

export const CLAIM_PLACE = "places(id, name, address, locality, website, is_claimed)";

/**
 * Whether a code claim's code came back from the listed number: the server's yes or no
 * (view admin_claim_codes). The code, its hash and the number are not in that view.
 */
export const CLAIM_CODES = "admin_claim_codes";

export const METHOD_LABEL: Record<string, string> = {
  site_link: "A web link to check",
  documents: "Documents",
};

export interface ClaimPlace {
  id: string;
  name: string;
  address: string | null;
  locality: string | null;
  website: string | null;
  isClaimed: boolean;
}

export interface ClaimView {
  id: string;
  status: string;
  channel: "app" | "site";
  method: string | null;
  methodLabel: string;
  /** What the claim page says about the proof; the same as methodLabel for most claims. */
  proofNote: string;
  /** A waiting claim that can be approved only after staff check it another way. */
  needsCheck: boolean;
  createdAt: string;
  decidedAt: string | null;
  venueName: string | null;
  area: string | null;
  claimant: string;
  contactType: string | null;
  whatsappBookings: boolean;
  venueLink: string | null;
  documents: string[];
  proofSummary: string;
  place: ClaimPlace | null;
}

type Raw = Record<string, unknown>;

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

/** A web link is shown as a link only when it is http(s); anything else is plain text. */
export function safeHttpUrl(v: unknown): string | null {
  const s = text(v);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The file name at the end of a Storage path ("claims/<id>/licence.pdf" → "licence.pdf"). */
export function documentName(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? path;
  return last.length > 80 ? `${last.slice(0, 77)}...` : last;
}

function proofWords(method: string | null, status: string, codeCameBack: boolean): { methodLabel: string; proofNote: string } {
  if (method !== "code") {
    const label = method ? (METHOD_LABEL[method] ?? method) : "Not stated";
    return { methodLabel: label, proofNote: label };
  }
  if (codeCameBack) return { methodLabel: "WhatsApp code, came back from the listed number", proofNote: "The WhatsApp code came back from the listed number." };
  return {
    methodLabel: "WhatsApp code, not proven",
    proofNote:
      status === "pending"
        ? "Not proven: the code has not come back from the listed number. Check this one another way."
        : "WhatsApp code. No record here that the code came back (old codes are deleted); the audit trail below says how it was decided.",
  };
}

function placeOf(raw: unknown): ClaimPlace | null {
  const p = (Array.isArray(raw) ? raw[0] : raw) as Raw | null | undefined;
  if (!p || typeof p.id !== "string") return null;
  return {
    id: p.id,
    name: text(p.name) ?? "Unnamed place",
    address: text(p.address),
    locality: text(p.locality),
    website: safeHttpUrl(p.website),
    isClaimed: p.is_claimed === true,
  };
}

/**
 * A row from the database as the screens see it. Fields are copied by name, so anything else on
 * the row (a sealed contact that was selected by mistake, say) never reaches a page.
 * `codeCameBack` is true only when the server said so; no answer counts as no.
 */
export function toClaimView(row: Raw, codeCameBack = false): ClaimView {
  const method = text(row.method);
  const status = String(row.status);
  const needsCheck = method === "code" && status === "pending" && !codeCameBack;
  const { methodLabel, proofNote } = proofWords(method, status, codeCameBack);
  const documents = Array.isArray(row.evidence_paths) ? row.evidence_paths.filter((p): p is string => typeof p === "string").map(documentName) : [];
  const venueLink = safeHttpUrl(row.venue_link);
  const channel = row.channel === "site" ? "site" : "app";
  const parts: string[] = [];
  if (documents.length > 0) parts.push(`${documents.length} document${documents.length === 1 ? "" : "s"} (cannot be opened here)`);
  if (venueLink) parts.push("venue link");
  const role = text(row.role);
  return {
    id: String(row.id),
    status,
    channel,
    method,
    methodLabel,
    proofNote,
    needsCheck,
    createdAt: String(row.created_at),
    decidedAt: text(row.verified_at) ?? text(row.ended_at),
    venueName: text(row.venue_name),
    area: text(row.area),
    claimant: channel === "site" ? `${text(row.claimant_name) ?? "Unnamed"}${role ? ` (${role})` : ""}` : role ? `Signed-in app user (${role})` : "Signed-in app user",
    contactType: text(row.contact_type),
    whatsappBookings: row.whatsapp_bookings === true,
    venueLink,
    documents,
    proofSummary: parts.length > 0 ? parts.join(", ") : method === "code" && codeCameBack ? "" : "No proof attached",
    place: placeOf(row.places),
  };
}

/** Oldest first; claims received at the same moment keep a fixed order (by id). */
export function oldestFirst<T extends { createdAt: string; id: string }>(claims: readonly T[]): T[] {
  return [...claims].sort((a, b) => {
    const d = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    if (d !== 0 && !Number.isNaN(d)) return d;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export type DecisionInput = { claimId: string; decision: "verify" | "reject"; reason: string; placeId?: string; checkedAnotherWay?: true };

/**
 * The decision form. Approving and rejecting both need a reason of 3 to 500 characters, so the
 * audit trail always says why. A claim with no place yet (from the landing site) also needs the
 * place it is for before it can be approved.
 */
export function parseDecision(form: { get(name: string): unknown }): { ok: true; input: DecisionInput } | { ok: false; message: string } {
  const claimId = String(form.get("claimId") ?? "");
  if (!UUID.test(claimId)) return { ok: false, message: "Unknown claim." };
  const decisionRaw = String(form.get("decision") ?? "");
  if (decisionRaw !== "verify" && decisionRaw !== "reject") return { ok: false, message: "Choose approve or reject." };
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 3) return { ok: false, message: `Give a reason for ${decisionRaw === "verify" ? "approving" : "rejecting"} (3 characters or more).` };
  if (reason.length > 500) return { ok: false, message: "Keep the reason to 500 characters." };
  const input: DecisionInput = { claimId, decision: decisionRaw, reason };
  const placeId = String(form.get("placeId") ?? "").trim();
  if (placeId !== "") {
    if (!UUID.test(placeId)) return { ok: false, message: "The place ID is not valid." };
    input.placeId = placeId;
  }
  // The server decides whether a claim needs this; here it is only passed on.
  if (decisionRaw === "verify" && form.get("checkedAnotherWay") === "yes") input.checkedAnotherWay = true;
  return { ok: true, input };
}
