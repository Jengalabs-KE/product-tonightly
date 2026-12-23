import type { Kv } from "@/src/shell/kv";

/** What a person accepted: the version of the terms of use, and when. Kept on the phone, one per account. */
export interface TermsAcceptance {
  version: string;
  acceptedAt: string;
}

/** The box on Create account and on the name screen. Its tick is also the 18 or older answer saved on the account. */
export const TERMS_BOX = "I agree to the Terms of use and Community rules. I am 18 or older.";

/** The key is per account, so a second person on the same phone never inherits it. */
export const termsKey = (userId: string) => `tonightly.terms.accepted.${userId}`;

/**
 * Keeps the acceptance on the phone for the account that just signed in. A write that fails is
 * swallowed: it never blocks sign-in. An acceptance of the same version already kept is left alone.
 */
export async function recordTerms(kv: Kv, userId: string, accepted: TermsAcceptance): Promise<void> {
  try {
    const kept = await readTerms(kv, userId);
    if (kept?.version === accepted.version) return;
    await kv.set(termsKey(userId), JSON.stringify(accepted));
  } catch {
    // Nothing to do: the server record comes in a later part.
  }
}

export async function readTerms(kv: Kv, userId: string): Promise<TermsAcceptance | null> {
  try {
    const raw = await kv.get(termsKey(userId));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<TermsAcceptance>;
    return typeof v.version === "string" && typeof v.acceptedAt === "string" ? { version: v.version, acceptedAt: v.acceptedAt } : null;
  } catch {
    return null;
  }
}
