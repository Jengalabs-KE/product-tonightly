// The person's answer about Tilly (C-AI), read before each question leaves the Ask page. The phone does the same
// (apps/mobile/src/features/ask/aiConsent.ts).
// - Signed in, the account's latest answer is the truth, so an answer given or taken back on the phone holds here.
// - Signed out, the answer is kept in this browser only, and goes when a sign-in here ends.
// - A no counts from the tap. Until the API has it, it is noted here too, so a yes the API still holds is not used,
//   and every open tab is told. If it could not be saved the note stays, also after a sign-out: it is the person's own no.
import type { Client, RequestOf } from "@tonightly/contracts";
import { C_AI, latestConsents } from "./consentFlow";

export type TillyAnswer = "yes" | "no" | null;

const VISITOR = "tonightly.ask.visitor";
const OFF = "tn.tilly-off"; // account ids
/** A read that takes longer than this counts as failed (the phone's CHOICE_TIMEOUT_MS). */
const READ_MS = 15_000;

const here = new Map<string, string>(); // for a browser that cannot keep them
function get(key: string): string {
  try {
    return here.get(key) ?? localStorage.getItem(key) ?? "";
  } catch {
    return here.get(key) ?? "";
  }
}
function put(key: string, value: string) {
  here.delete(key);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    here.set(key, value);
  }
}

/** A yes counts for the present words only (docs/legal/07 rule 9). */
export function visitorAnswer(): TillyAnswer {
  const v = get(VISITOR);
  return v === `yes:${C_AI.version}` ? "yes" : v === "no" ? "no" : null;
}
export const keepVisitorAnswer = (yes: boolean) => put(VISITOR, yes ? `yes:${C_AI.version}` : "no");
/**
 * Did a visitor answer since the last sign-in here ended? A kept answer goes with the sign-in (browserKeys.ts), so one that
 * is there is newer. One that only this page remembers says nothing about when.
 */
export const visitorSaidSince = () => !here.has(VISITOR) && visitorAnswer() !== null;
/** Somebody was signed in: what a visitor said in a browser that cannot keep it is not for whoever comes after them. */
export const forgetUnkeptAnswer = () => void here.delete(VISITOR);

const ids = (v: string | null) => (v ?? "").split(",").filter(Boolean);
const isOff = (userId: string) => ids(get(OFF)).includes(userId);
const note = (userId: string, off: boolean) => put(OFF, [...ids(get(OFF)).filter((id) => id !== userId), ...(off ? [userId] : [])].join(","));

/** Another tab was just told no, by this person (or, signed out, in this browser). */
export function saidNoElsewhere(e: StorageEvent, userId: string | null): boolean {
  return userId ? e.key === OFF && ids(e.newValue).includes(userId) : e.key === VISITOR && e.newValue === "no";
}

/** The account's answer now. Throws when it cannot be read. */
export async function accountAnswer(api: Pick<Client, "call">, userId: string): Promise<TillyAnswer> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("No answer in time.")), READ_MS); });
  const { consents } = await Promise.race([api.call("listConsents"), late]).finally(() => clearTimeout(t));
  const last = latestConsents(consents).get(C_AI.type);
  // A no counts from the tap, also one said while the read was on its way.
  if (isOff(userId) || last?.granted === false) return "no";
  return last?.wordingVersion === C_AI.version ? "yes" : null;
}

/** Records an answer on the account, with its version. Throws when it was not saved. */
export async function recordTilly(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"]): Promise<void> {
  const before = isOff(userId);
  note(userId, !body.granted);
  try {
    await api.call("recordConsent", { body });
    if (!body.granted) note(userId, false);
  } catch (e) {
    if (before) note(userId, true);
    throw e;
  }
}
