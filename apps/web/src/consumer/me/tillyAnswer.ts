// The person's answer about Tilly (C-AI), read before each question leaves the Ask page. The phone does the same
// (apps/mobile/src/features/ask/aiConsent.ts).
// - Signed in, the account's latest answer is the truth, so an answer given or taken back on the phone holds here.
// - Signed out, the answer is kept in this browser only, and goes when a sign-in here ends.
// - A no counts from the tap. Until the API has it, it is noted here too, so a yes the API still holds is not used,
//   and every open tab is told. If it could not be saved the note stays, also after a sign-out: it is the person's own no.
//   Saving it is tried again when a page opens, after a while in a page that stays open, when the connection is back, at
//   the next question and at a sign-out (`saveNoAgain`); until then no question goes to a model from this browser, and the Privacy page says that it is not
//   saved yet. The note names nobody: a short code stands for the account.
// - Answers are saved one at a time. Each takes its place in the line at the tap: one line for every tab where the
//   browser has locks, and one for each tab where it has none.
// - A yes that got no reply may still land, also after its page has gone and after a later no was saved. So each yes is
//   noted from the tap to its reply. While one is out, the note of a saved no stays, and the account is looked at again:
//   if the old yes has landed there, the no is saved once more, for the person's other devices too.
// - A yes in the account that may be older than a no is not used here (`doubted`): the card asks once more.
import type { Client, RequestOf } from "@tonightly/contracts";
import { C_AI, NOT_SAVED, SURFACE, latestConsents } from "./consentFlow";

export type TillyAnswer = "yes" | "no" | null;

const VISITOR = "tonightly.ask.visitor";
const OFF = "tn.tilly-off"; // "salt.code@when it was said", by this browser's clock (`noteFor`), and "@when it was saved", by the API's
const YES = "tn.tilly-yes"; // each yes with no reply yet: "salt.code@when it was said", and "@when it landed" once that is known
const KNOWN = "tonightly.tilly-known"; // by the API's clock: "salt.code@when@+" for the yes that is sure, "@-" for the last no or late yes
/** A read or a save that takes longer than this counts as failed (the phone's CHOICE_TIMEOUT_MS). */
const LIMIT_MS = 15_000;
/** A yes that has not landed by then never will. */
const LANDED_MS = 10 * 60_000;
/** How soon a page that stays open tries a no once more, or looks whether a yes that was out has landed on top of it. */
const LOOK_MS = 30_000;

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
  if (key === OFF) watching.forEach((look) => look());
}
const watching = new Set<() => void>();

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

/** Stands for the account in a note that stays in a shared browser: nobody can read from it who said the no. The account's
 * own next sign-in is found by working it out again. (Two sums of 32 bits; not a secret, so no more is needed.) */
function codeFor(userId: string, salt: string): string {
  let a = 0x811c9dc5, b = 0x41c6ce57;
  for (const c of salt + userId) {
    a = Math.imul(a ^ c.charCodeAt(0), 0x01000193);
    b = Math.imul(b ^ c.charCodeAt(0), 0x5bd1e995) ^ (b >>> 15);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
/** The note of a no. */
export function noteFor(userId: string, at = Date.now()): string {
  const salt = Math.random().toString(36).slice(2, 10);
  return `${salt}.${codeFor(userId, salt)}@${at}`;
}
const notes = (v: string | null | undefined) => (v ?? "").split(",").filter(Boolean);
const isOf = (n: string, userId: string) => {
  const [salt = "", code] = n.split("@")[0]!.split(".");
  return code === codeFor(userId, salt);
};
const noteOf = (userId: string, v: string | null = get(OFF)) => notes(v).find((n) => isOf(n, userId));
/** Which no it is, saved or not. */
const idOf = (n: string | undefined) => n?.split("@")[0];
const saidAt = (n: string) => Number(n.split("@")[1]);
/** When it was saved (a no) or landed (a yes), by the API's clock. */
const savedAt = (n: string) => Number(n.split("@")[2] ?? NaN);
/** Does a no of this account hold here, whatever the account says? */
export const noWaits = (userId: string) => !!noteOf(userId);
/** Is it still to be saved? */
export const noUnsaved = (userId: string) => noteOf(userId)?.split("@").length === 2;
const replace = (key: string, userId: string, ...entries: string[]) => put(key, [...notes(get(key)).filter((n) => !isOf(n, userId)), ...entries].join(","));
const note = (userId: string, entry?: string) => replace(OFF, userId, ...(entry ? [entry] : []));

const yeses = (userId: string) => notes(get(YES)).filter((n) => isOf(n, userId));
const isOut = (n: string) => Number.isNaN(savedAt(n));
/** Out, and young enough to land. */
const mayLand = (n: string) => isOut(n) && Math.abs(Date.now() - saidAt(n)) < LANDED_MS;
/** Did a yes from here get no reply, so that nobody knows whether it was saved? */
export const yesUnsure = (userId: string) => yeses(userId).some(mayLand);
const knownAt = (userId: string, sign: "+" | "-") => saidAt(notes(get(KNOWN)).find((n) => isOf(n, userId) && n.endsWith(sign)) ?? "");
/** The replies may come in another order than the answers were saved in: the newest of each kind counts. */
function known(userId: string, sign: "+" | "-", at: number) {
  const had = { "+": knownAt(userId, "+"), "-": knownAt(userId, "-") };
  if (!(had[sign] >= at)) had[sign] = at;
  // What is older than this one says nothing any more.
  const other = sign === "+" ? "-" : "+";
  if (had[other] <= at) had[other] = NaN;
  replace(KNOWN, userId, ...(["+", "-"] as const).filter((k) => had[k]).map((k) => `${noteFor(userId, had[k])}@${k}`));
}

/** Another tab was just told no, by this person (or, signed out, in this browser). */
export function saidNoElsewhere(e: StorageEvent, userId: string | null): boolean {
  if (!userId) return e.key === VISITOR && e.newValue === "no";
  const now = e.key === OFF && noteOf(userId, e.newValue);
  return !!now && idOf(now) !== idOf(noteOf(userId, e.oldValue ?? ""));
}

/** Tells when a no of this account comes to wait here, or waits no more, in this tab or another. Gives the way to stop. */
export function watchNo(userId: string, changed: () => void): () => void {
  let had = noteOf(userId);
  const look = () => {
    const now = noteOf(userId);
    if (now === had) return;
    had = now;
    changed();
  };
  const onStorage = (e: StorageEvent) => { if (e.key === OFF || e.key === null) look(); };
  watching.add(look);
  window.addEventListener("storage", onStorage);
  return () => {
    watching.delete(look);
    window.removeEventListener("storage", onStorage);
  };
}

/** Waits for this, but not for ever. */
function inTime<T>(work: Promise<T>, gaveUp?: () => Error): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { t = setTimeout(() => no(gaveUp?.() ?? new Error("No answer in time.")), LIMIT_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(t));
}
const lastSaved = async (api: Pick<Client, "call">) => latestConsents((await inTime(api.call("listConsents"))).consents).get(C_AI.type);

/** May this yes of the account be older than a no, so that it is not used here? Its time alone cannot say. */
function doubted(userId: string, at: number): boolean {
  if (knownAt(userId, "+") === at) return false;
  // One that was out has landed, and nobody here knows what was said on another device meanwhile. Noted, as that is so for good.
  const out = yeses(userId).filter(isOut);
  if (out.some((n) => at - saidAt(n) < LANDED_MS)) return known(userId, "-", at), true;
  // Read before a no was saved, or landed soon after it, or known to have come late.
  return at - knownAt(userId, "-") < LANDED_MS;
}

/** The account's answer now, `null` when the card is to ask. Throws when it cannot be read. */
export async function accountAnswer(api: Pick<Client, "call">, userId: string): Promise<TillyAnswer> {
  // A no counts from the tap. One that waited as the read began may be saved, and its note gone, before a reply that
  // was written earlier comes in; one may also be said while the read is on its way. So both ends are looked at.
  const waited = noWaits(userId);
  const last = await lastSaved(api);
  if (waited || noWaits(userId) || last?.granted === false) return "no";
  const doubt = last && doubted(userId, Date.parse(last.at));
  // What was out for too long is settled by this read.
  if (yeses(userId).length) replace(YES, userId, ...yeses(userId).filter(mayLand));
  return last?.wordingVersion === C_AI.version && !doubt ? "yes" : null;
}

/** A save that got no reply in time. `later`: how it ends after all, when it had started. */
export type GaveUp = Error & { later?: Promise<void> };

/** What a page says after a save that failed. `why`: the API's reason. With no reply in time nobody knows that it failed. */
export const notSaved = (e: unknown, why: (e: unknown) => string) => `${NOT_SAVED} ${e instanceof Error && "later" in e ? "Try again in a moment." : why(e)}`;

let line: Promise<unknown> = Promise.resolve();
/** One save at a time, in this tab and (where the browser has locks) in all of them, in the order of the taps. After the
 * limit it is given up (`over`): the next one may go, and one that had not started never does. */
function inTurn(work: (over: () => boolean) => Promise<void>): Promise<void> {
  let letGo: () => void;
  let over = false;
  let later: Promise<void> | undefined;
  const givenUp = new Promise<void>((r) => { letGo = r; });
  const run = async () => { if (!over) await Promise.race([later = work(() => over), givenUp]); };
  const mine = navigator.locks ? navigator.locks.request("tn-tilly", run) : line.then(run);
  line = mine.catch(() => undefined);
  return inTime(mine, () => {
    over = true;
    letGo();
    later?.catch(() => undefined);
    return Object.assign(new Error("No answer in time."), { later });
  });
}
/** A yes whose reply never came may still be saved later, so a no from this tab does not go past it. */
let yesOut: Promise<unknown> = Promise.resolve();

/** Refused for good: it was not saved, and never will be. With any other error only the reply may have been lost. */
const refused = (e: unknown) => { const { status = 0 } = e as { status?: number }; return status >= 400 && status < 500; };
/** When the API saved it, from its reply. */
const when = (r: unknown) => Date.parse((r as { consent?: { at?: string } } | null)?.consent?.at ?? "");

/** The no is in the account. Its note goes, unless a yes landed on top of it since, or one that is out still may. */
function noSaved(api: Pick<Client, "call">, userId: string, no: string, saved: number, still: () => boolean) {
  const at = saved || Date.now();
  known(userId, "-", at);
  if (idOf(noteOf(userId)) !== idOf(no)) return;
  const after = yeses(userId).filter((n) => mayLand(n) || savedAt(n) > at);
  replace(YES, userId, ...after);
  if (!after.length) return note(userId);
  note(userId, `${no.split("@").slice(0, 2).join("@")}@${at}`);
  lookLater(api, userId, still, after.every(isOut) ? LOOK_MS : 0);
}
let looking: ReturnType<typeof setTimeout> | undefined;
function lookLater(api: Pick<Client, "call">, userId: string, still: () => boolean, ms = LOOK_MS) {
  clearTimeout(looking);
  looking = setTimeout(() => { if (still()) void saveNoAgain(api, userId, still); }, ms);
}

/**
 * Records an answer on the account, with its version. Throws when it was not saved, or when nobody knows (`GaveUp`).
 * `still`: is this account the one signed in?
 * An older no goes on holding until the yes is saved; a no said meanwhile, also in another tab, is not taken away by it.
 */
export function recordTilly(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"], still: () => boolean): Promise<void> {
  return body.granted ? recordYes(api, userId, body, still) : recordNo(api, userId, body, still);
}

function recordNo(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"], still: () => boolean): Promise<void> {
  const mine = noteFor(userId);
  note(userId, mine);
  return inTurn(async (over) => {
    await yesOut;
    if (!still()) throw new Error("Somebody else is signed in.");
    // Its turn is over: when the yes it waited for is settled, `recordYes` has it saved in a turn of its own.
    if (over()) return;
    noSaved(api, userId, mine, when(await api.call("recordConsent", { body })), still);
  }).catch((e: unknown) => {
    lookLater(api, userId, still);
    throw e;
  });
}

async function recordYes(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"], still: () => boolean): Promise<void> {
  const older = idOf(noteOf(userId));
  const mine = noteFor(userId);
  replace(YES, userId, ...yeses(userId), mine);
  /** Its reply is there: it is not out any more. `landed`: kept with its time, for a no that was said since. */
  const settle = (landed?: number) => replace(YES, userId, ...yeses(userId).filter((n) => n !== mine), ...(landed ? [`${mine}@${landed}`] : []));
  let started = false;
  try {
    await inTurn(async (over) => {
      if (!still()) throw new Error("Somebody else is signed in.");
      started = true;
      const sent = api.call("recordConsent", { body });
      yesOut = sent.catch(() => undefined);
      try {
        const at = when(await sent);
        const no = noteOf(userId);
        // A no was said since. With no time in the reply it counts as still out.
        if (no && idOf(no) !== older) return at ? settle(at) : undefined;
        note(userId);
        settle();
        known(userId, over() ? "-" : "+", at || Date.now());
      } catch (e) {
        if (refused(e)) settle();
        throw e;
      } finally {
        // It may have landed on top of that no, or that no waited for it.
        const no = noteOf(userId);
        if (no && idOf(no) !== older) void saveNoAgain(api, userId, still);
      }
    });
  } finally {
    if (!started) settle();
  }
}

const saving = new Map<string, { no?: string; run: Promise<void> }>();

/**
 * Tries once more to save the no that waits here, or looks whether a saved one still stands in the account. Never throws.
 * `still`: is this account the one signed in? When the account holds a yes that is newer than the no (given on another
 * device), nobody's answer is written over: a no that was never saved goes on holding in this browser only, and the card
 * asks at the next question.
 */
export function saveNoAgain(api: Pick<Client, "call">, userId: string, still: () => boolean): Promise<void> {
  const mine = noteOf(userId);
  const now = saving.get(userId);
  // Of the no that is there now, and of no other: a newer one saves itself.
  if (now) return now.no === idOf(mine) ? now.run : now.run.then(() => saveNoAgain(api, userId, still));
  if (!mine) return Promise.resolve();
  const run = inTurn(async () => {
    await yesOut;
    const last = await lastSaved(api);
    const no = noteOf(userId);
    // Answered meanwhile, or somebody else is here: their account must not get this no.
    if (!no || idOf(no) !== idOf(mine) || !still()) return;
    // Already saved: at most the reply was lost, and there is nothing to send.
    if (last?.granted === false) return noSaved(api, userId, no, Date.parse(last.at), still);
    if (last) {
      const at = Date.parse(last.at);
      const after = at - (noUnsaved(userId) ? saidAt(no) : savedAt(no));
      // Newer than the no. From here, if one of ours was out and it may be that one; else from another device.
      const ours = after < LANDED_MS && !/^(ios|android)\./.test(last.surface ?? "") && yeses(userId).some((n) => isOut(n) || savedAt(n) === at);
      if (after > 0 && !ours) {
        if (!noUnsaved(userId)) note(userId);
        return;
      }
    }
    // Against the words that were agreed to, as any withdrawal (docs/legal/07 rule 7).
    const sent = await api.call("recordConsent", { body: { type: C_AI.type, granted: false, wordingVersion: last?.wordingVersion ?? C_AI.version, surface: SURFACE } });
    noSaved(api, userId, no, when(sent), still);
  }).catch(() => {
    if (noWaits(userId)) lookLater(api, userId, still);
  }).finally(() => saving.delete(userId));
  saving.set(userId, { no: idOf(mine), run });
  return run;
}
