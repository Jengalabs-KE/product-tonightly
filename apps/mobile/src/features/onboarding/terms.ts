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
  later.delete(userId);
  await kv.set(termsKey(userId), JSON.stringify({ note: s.askTerms ? "ask" : "has" })).catch(() => undefined);
}

async function readNote(kv: Kv, userId: string): Promise<unknown> {
  try {
    return (JSON.parse((await kv.get(termsKey(userId))) ?? "null") as { note?: unknown } | null)?.note ?? null;
  } catch {
    return null;
  }
}

/** Accounts whose "no record" came after the app had gone on: nobody is taken away from a page, the next opening asks. */
const later = new Set<string>();

/** The last sign-in on this phone said that there is no record, and nobody has ticked the box here since. */
export const mustAskTerms = async (kv: Kv, userId: string): Promise<boolean> => (await readNote(kv, userId)) === "ask" && !ticked.has(userId) && !later.has(userId);

/** Ticked for this account, or the API has it. A copy from an older build, which never went to the API, does not count. */
export const hasAgreed = async (kv: Kv, userId: string): Promise<boolean> =>
  typeof (await readTerms(kv, userId))?.sent === "boolean" || (await readNote(kv, userId)) === "has";

/** How long an opening waits for the answer. After that the app goes on. A later answer is noted, and counts from the next opening. */
export const TERMS_CHECK_MS = 3000;

/** One question for each opening of the app: everyone who needs the answer waits for the same one. */
const checks = new Map<string, Promise<void>>();

/**
 * Before anybody is asked, or let through with nothing noted here, the API is asked once whether it has a record: for a
 * person signed in from before the note, and for one who left the terms step here and agreed on another device. The
 * answer becomes the note. With no clear answer (no connection, slow, refused, an API from before) nothing is noted, and
 * the next opening asks again. Not for an account that waits to be deleted. Never throws. `api` is for this account only
 * (`accountClient`): once somebody else is signed in, its answer fails.
 */
export function checkTerms(api: Client, kv: Kv, userId: string): Promise<void> {
  const running = checks.get(userId);
  if (running) return running;
  const check: Promise<void> = askApi(api, kv, userId, () => checks.get(userId) === check).catch(() => undefined);
  checks.set(userId, check);
  return check;
}

/** The accounts the API is being asked about now, for a page that must not be used meanwhile (shell/Gate.tsx). */
const asking = new Set<string>();
const watchers = new Set<() => void>();
export const termsAsking = (userId: string | null): boolean => !!userId && asking.has(userId);
export function onTermsAsking(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}
function setAsking(userId: string, on: boolean): void {
  if (on) asking.add(userId);
  else asking.delete(userId);
  for (const fn of watchers) fn();
}

async function askApi(api: Client, kv: Kv, userId: string, current: () => boolean): Promise<void> {
  if (ticked.has(userId) || (await hasAgreed(kv, userId))) return;
  const before = await kv.get(termsKey(userId));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let slow = false;
  const wait = new Promise<void>((done) => (timer = setTimeout(() => done(void (slow = true)), TERMS_CHECK_MS)));
  const answer = api.call("getMyTerms").then(async (said) => {
    // In time: the limit is for the API, not for the phone's own store.
    clearTimeout(timer);
    // Only a plain yes or no counts.
    if (typeof said?.agreed !== "boolean") return;
    const asked = await mustAskTerms(kv, userId);
    // A tick or a new sign-in meanwhile stands.
    if ((await kv.get(termsKey(userId))) !== before || ticked.has(userId) || !current()) return;
    if (slow && !said.agreed && !asked) later.add(userId);
    // A phone that keeps nothing new must not go on asking somebody the API has a record of.
    await kv.set(termsKey(userId), JSON.stringify({ note: said.agreed ? "has" : "ask" })).catch(() => (said.agreed ? kv.remove(termsKey(userId)) : undefined));
  });
  if (current()) setAsking(userId, true);
  await Promise.race([answer, wait]).finally(() => {
    clearTimeout(timer);
    if (current()) setAsking(userId, false);
  });
}

const sending = new Set<string>();
forgetWithPerson(() => {
  checks.clear();
  sending.clear();
  ticked.clear();
  later.clear();
  asking.clear();
  for (const fn of watchers) fn();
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
