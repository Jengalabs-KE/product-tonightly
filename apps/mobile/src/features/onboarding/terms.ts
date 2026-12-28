import type { Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import { forgetWithPerson } from "@/src/shell/personMemory";

/**
 * What a person accepted: the version of the terms of use, and when. The proof is at the API, which sets its own time
 * (pxterms). The phone keeps this copy, one per account.
 */
export interface TermsAcceptance {
  version: string;
  acceptedAt: string;
  /**
   * False: the API has not taken it yet, so it is sent again later. A copy from an older build has none: it is never
   * sent, as its time would be wrong, and the person is asked once at their next sign-in.
   */
  sent?: boolean;
}

/** The box on Create account and on the name screen. */
export const TERMS_BOX = "I agree to the Terms of use and Community rules.";

/** The key is per account, so a second person on the same phone never inherits it. */
export const termsKey = (userId: string) => `tonightly.terms.accepted.${userId}`;

/** Keeps the acceptance on the phone, to be sent. A write that fails is swallowed: it never blocks sign-in. */
export async function recordTerms(kv: Kv, userId: string, accepted: TermsAcceptance): Promise<void> {
  const kept = await readTerms(kv, userId);
  // The same answer, still waiting: the first tick stands.
  if (kept?.sent === false && kept.version === accepted.version) return;
  await write(kv, userId, { ...accepted, sent: false });
}

/** Ticked in this run of the app, also when the phone would not keep it: nobody is sent back to the question. */
const ticked = new Set<string>();

async function write(kv: Kv, userId: string, t: TermsAcceptance): Promise<void> {
  ticked.add(userId);
  // A phone that keeps nothing new must not go on holding "ask" either.
  await kv.set(termsKey(userId), JSON.stringify(t)).catch(() => kv.remove(termsKey(userId))).catch(() => undefined);
}

/**
 * What a sign-in said about the account, kept from before the app sees it (shell/Shell.tsx). It is no answer: it is never
 * sent, it stands for this account only, and it goes with the rest at sign-out.
 * - `ask`: no record at the API. Asked at every opening until the tick takes its place (shell/Gate.tsx); an account
 *   waiting to be deleted, once it is kept.
 * - `has`: the API has the record, so the name step does not ask again.
 * An API from before says nothing, and nothing is kept. Never throws.
 */
export async function noteSignIn(kv: Kv, s: { askTerms?: boolean; user: { id: string } }): Promise<void> {
  const userId = s.user.id;
  if (s.askTerms === undefined) return;
  // An answer still waiting on this phone stands. So does one the API took, unless the API says it has none.
  const { sent } = (await readTerms(kv, userId)) ?? {};
  if (sent === false || (sent && !s.askTerms)) return;
  ticked.delete(userId);
  await kv.set(termsKey(userId), JSON.stringify({ note: s.askTerms ? "ask" : "has" })).catch(() => undefined);
}

async function readNote(kv: Kv, userId: string): Promise<unknown> {
  try {
    return (JSON.parse((await kv.get(termsKey(userId))) ?? "null") as { note?: unknown } | null)?.note ?? null;
  } catch {
    return null;
  }
}

/** The last sign-in on this phone said that there is no record, and nobody has ticked the box here since. */
export const mustAskTerms = async (kv: Kv, userId: string): Promise<boolean> => (await readNote(kv, userId)) === "ask" && !ticked.has(userId);

/** Ticked for this account, or the API has it. A copy from an older build, which never went to the API, does not count. */
export const hasAgreed = async (kv: Kv, userId: string): Promise<boolean> =>
  typeof (await readTerms(kv, userId))?.sent === "boolean" || (await readNote(kv, userId)) === "has";

const sending = new Set<string>();
forgetWithPerson(() => {
  sending.clear();
  ticked.clear();
});

/**
 * Sends the acceptance to the API, when it has not taken it yet. Never throws, and nothing waits for it. `api` is for
 * this account only (`accountClient`). `accepted` is the tick just made, for a phone that would not keep it.
 */
export async function sendTerms(api: Client, kv: Kv, userId: string, accepted?: TermsAcceptance): Promise<void> {
  if (sending.has(userId)) return;
  sending.add(userId);
  try {
    const kept = accepted ?? (await readTerms(kv, userId));
    if (!kept || (!accepted && kept.sent !== false)) return;
    await api.call("recordTerms", { body: { document: "terms_of_use", version: kept.version } });
    await write(kv, userId, { ...kept, sent: true });
  } catch {
    // Still marked as not sent: tried again at app start and when the app comes to the front (shell/Shell.tsx).
  } finally {
    sending.delete(userId);
  }
}

export async function readTerms(kv: Kv, userId: string): Promise<TermsAcceptance | null> {
  try {
    const raw = await kv.get(termsKey(userId));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<TermsAcceptance>;
    return typeof v.version === "string" && typeof v.acceptedAt === "string" ? { version: v.version, acceptedAt: v.acceptedAt, ...(typeof v.sent === "boolean" ? { sent: v.sent } : {}) } : null;
  } catch {
    return null;
  }
}
