/**
 * A claim not yet sent, kept for this tab so a reload does not lose it: the step and what was
 * picked or typed. One per person and venue. Chosen files cannot be kept by a page.
 * It goes when that person is no longer signed in here (clearDrafts, called by session.tsx).
 */
import { VENUE_TERMS_VERSION } from "./config";
import type { ClaimMethod, ClaimRole } from "./types";

export type ClaimDraft = {
  phase: "start" | "method" | "terms" | "optin";
  method: ClaimMethod;
  role: ClaimRole;
  firstName: string;
  siteLink: string;
  terms: boolean;
};

const key = (userId: string, placeId: string) => `tn.venue.claim.v1.${userId}.${placeId}`;
const PREFIX = key("", "").slice(0, -1);

export function readDraft(userId: string, placeId: string): Partial<ClaimDraft> {
  try {
    const d = JSON.parse(sessionStorage.getItem(key(userId, placeId)) ?? "{}") as Partial<ClaimDraft> & { termsVersion?: string };
    // Terms that have changed since are asked again.
    if (d.termsVersion !== VENUE_TERMS_VERSION) return { ...d, terms: false, phase: d.phase === "optin" ? "terms" : d.phase };
    return d;
  } catch {
    return {};
  }
}

export function writeDraft(userId: string, placeId: string, d: ClaimDraft | null) {
  try {
    if (d) sessionStorage.setItem(key(userId, placeId), JSON.stringify({ ...d, termsVersion: VENUE_TERMS_VERSION }));
    else sessionStorage.removeItem(key(userId, placeId));
  } catch {
    // Storage off: a reload starts again.
  }
}

/** Removes every unsent claim in this tab, except those of `keepUserId`. */
export function clearDrafts(keepUserId?: string) {
  try {
    const drafts = Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX));
    for (const k of drafts) if (!keepUserId || !k.startsWith(key(keepUserId, ""))) sessionStorage.removeItem(k);
  } catch {
    // Storage off: nothing was kept.
  }
}
