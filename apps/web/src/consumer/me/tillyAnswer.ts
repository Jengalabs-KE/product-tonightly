// The person's answer about Tilly (C-AI), read before each question leaves the Ask page. The phone does the same
// (apps/mobile/src/features/ask/aiConsent.ts).
// - Signed in, the account's latest answer is the truth, so an answer given or taken back on the phone holds here.
// - Signed out, the answer is kept in this browser only, and goes when a sign-in here ends.
// - A no counts from the tap. Until the API has it, it is noted here too, so a yes the API still holds is not used,
//   and every open tab is told. If it could not be saved the note stays, also after a sign-out: it is the person's own no.
//   Saving it is tried again when a page opens and at the next question (`saveNoAgain`); until then no question goes to a
//   model from this browser, and the Privacy page says that it is not saved yet.
import type { Client, RequestOf } from "@tonightly/contracts";
import { C_AI, SURFACE, latestConsents } from "./consentFlow";

export type TillyAnswer = "yes" | "no" | null;

const VISITOR = "tonightly.ask.visitor";
const OFF = "tn.tilly-off"; // "account id@when it was said", by this browser's clock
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

const notes = (v: string | null) => (v ?? "").split(",").filter(Boolean);
const noteOf = (userId: string, v: string | null = get(OFF)) => notes(v).find((n) => n.split("@")[0] === userId);
/** Is a no of this account waiting here to be saved? */
export const noWaits = (userId: string) => !!noteOf(userId);
const note = (userId: string, entry?: string) => put(OFF, [...notes(get(OFF)).filter((n) => n.split("@")[0] !== userId), ...(entry ? [entry] : [])].join(","));

/** Another tab was just told no, by this person (or, signed out, in this browser). */
export function saidNoElsewhere(e: StorageEvent, userId: string | null): boolean {
  return userId ? e.key === OFF && !!noteOf(userId, e.newValue) : e.key === VISITOR && e.newValue === "no";
}

/** Waits for this, but not for ever. */
function inTime<T>(work: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("No answer in time.")), READ_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(t));
}
const lastSaved = async (api: Pick<Client, "call">) => latestConsents((await inTime(api.call("listConsents"))).consents).get(C_AI.type);

/** The account's answer now. Throws when it cannot be read. */
export async function accountAnswer(api: Pick<Client, "call">, userId: string): Promise<TillyAnswer> {
  const last = await lastSaved(api);
  // A no counts from the tap, also one said while the read was on its way.
  if (noWaits(userId) || last?.granted === false) return "no";
  return last?.wordingVersion === C_AI.version ? "yes" : null;
}

/** Records an answer on the account, with its version. Throws when it was not saved. */
export async function recordTilly(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"]): Promise<void> {
  const before = noteOf(userId);
  note(userId, body.granted ? undefined : `${userId}@${Date.now()}`);
  try {
    // An older no still on its way must not land after this yes.
    if (body.granted) await inTime(Promise.resolve(saving.get(userId))).catch(() => undefined);
    await api.call("recordConsent", { body });
    if (!body.granted) note(userId);
  } catch (e) {
    if (body.granted && before) note(userId, before);
    throw e;
  }
}

const saving = new Map<string, Promise<void>>();

/**
 * Tries once more to save a no that waits here. Never throws. `still`: is this account the one signed in? When the account
 * holds a yes that is newer than the no (given on another device), nobody's answer is written over: the no goes on holding
 * in this browser only, and the card asks at the next question.
 */
export function saveNoAgain(api: Pick<Client, "call">, userId: string, still: () => boolean): Promise<void> {
  const now = saving.get(userId);
  if (now || !noWaits(userId)) return now ?? Promise.resolve();
  const run = (async () => {
    const last = await lastSaved(api);
    const mine = noteOf(userId);
    // Answered meanwhile, or somebody else is here: their account must not get this no.
    if (!mine || !still()) return;
    if (last?.granted && Date.parse(last.at) > Number(mine.split("@")[1])) return;
    // Against the words that were agreed to, as any withdrawal (docs/legal/07 rule 7). Already saved, and only the reply was lost: nothing to send.
    if (last?.granted !== false) await api.call("recordConsent", { body: { type: C_AI.type, granted: false, wordingVersion: last?.wordingVersion ?? C_AI.version, surface: SURFACE } });
    if (noteOf(userId) === mine) note(userId);
  })().catch(() => undefined).finally(() => saving.delete(userId));
  saving.set(userId, run);
  return run;
}
