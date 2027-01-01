// The person's answer about Tilly (C-AI), read before each question leaves the Ask page. The phone does the same
// (apps/mobile/src/features/ask/aiConsent.ts).
// - Signed in, the account's latest answer is the truth, so an answer given or taken back on the phone holds here.
// - Signed out, the answer is kept in this browser only, and goes when a sign-in here ends.
// - A no counts from the tap. Until the API has it, it is noted here too, so a yes the API still holds is not used,
//   and every open tab is told. If it could not be saved the note stays, also after a sign-out: it is the person's own no.
//   Saving it is tried again when a page opens, after a while in a page that stays open, when the connection is back, at
//   the next question and at a sign-out (`saveNoAgain`); until then no question goes to a model from this browser, and the Privacy page says that it is not
//   saved yet. The note names nobody: a short code stands for the account.
// - Two devices at one moment: only the API can put them in order. A yes says which answer it rests on (`lastKnownAt`), and
//   the API refuses it when a no was saved since. The card then asks once more.
// - The browser's clock and the API's are never compared: either may be wrong. The API's times go with the API's times, and
//   this browser's own only say how long ago something was tapped here.
// - A browser that cannot keep a note (storage full or off) tells the other tabs itself, and sends a no at once. A tab that
//   is opened later asks the open ones for their notes, and no question leaves it before that short look is over (`looked`).
// - A no that was not saved is always sent again, also over a yes from another device: nobody can say which came first, and
//   a no is the safer one. It may lie over a later yes once; the person is then asked once more.
// - Answers are saved one at a time. Each takes its place in the line at the tap: one line for every tab where the
//   browser has locks, and one for each tab where it has none.
// - A yes that got no reply may still land, also after its page has gone and after a later no was saved. So each yes is
//   noted from the tap to its reply. While one is out, the note of a saved no stays, and the account is looked at again:
//   if the old yes has landed there, the no is saved once more, for the person's other devices too.
// - A yes in the account that may be older than a no is not used here (`doubted`): the card asks once more.
import type { Client, RequestOf } from "@tonightly/contracts";
import { C_AI, NOT_SAVED, SURFACE, latestConsents, type ConsentRow } from "./consentFlow";

export type TillyAnswer = "yes" | "no" | null;

const VISITOR = "tonightly.ask.visitor";
const OFF = "tn.tilly-off"; // by the API's clock: "salt.code@the last answer known when it was said" (`noteFor`), and "@when it was saved", and "@over" when it was sent again over a yes
const YES = "tn.tilly-yes"; // each yes with no reply yet: "salt.code@when it was said", and "@when it landed" once that is known
const KNOWN = "tonightly.tilly-known"; // by the API's clock: "salt.code@when@+" for the yes that is sure, "@-" for the last no or late yes, "@=" for the last answer heard of
/** Nobody knows what the account held (it could not be read): any answer there counts as older than the no. */
const UNREAD = 9_999_999_999_999;
/** A read or a save that takes longer than this counts as failed (the phone's CHOICE_TIMEOUT_MS). */
const LIMIT_MS = 15_000;
/** A yes that has not landed by then never will. */
const LANDED_MS = 10 * 60_000;
/** How soon a page that stays open tries a no once more, or looks whether a yes that was out has landed on top of it. */
const LOOK_MS = 30_000;

const here = new Map<string, string>(); // for a browser that cannot keep them
/** The same for a no, and for a yes that is out, so that a reload of this tab does not forget them: this storage may have
 * room when the other has none. */
function tabNote(key: string, value?: string): string | null {
  if (key !== OFF && key !== YES) return null;
  try {
    if (value) sessionStorage.setItem(key, value);
    else if (value === "") sessionStorage.removeItem(key);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
const unkept = (key: string) => here.get(key) ?? tabNote(key);
function get(key: string): string {
  try {
    return unkept(key) ?? localStorage.getItem(key) ?? "";
  } catch {
    return here.get(key) ?? "";
  }
}
/** `value`: kept in this page (and its tab) only. `null`: the browser's storage has it. */
function keepHere(key: string, value: string | null) {
  if (value === null) here.delete(key);
  else here.set(key, value);
  tabNote(key, value ?? "");
}
function put(key: string, value: string) {
  const was = unkept(key) !== null;
  let kept = true;
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    kept = false;
    // A visitor's older yes must not be found there after a reload.
    try { if (key === VISITOR) localStorage.removeItem(key); } catch { /* It is off altogether. */ }
  }
  keepHere(key, kept ? null : value);
  // The browser tells the other tabs of what it keeps, and of nothing else.
  if (!kept || was) tabs?.postMessage([key, kept ? null : value]);
  if (key === OFF) watching.forEach((look) => look());
}
const watching = new Set<() => void>();

/** What another tab noted: from the browser's storage, or told by that tab when the browser could not keep it. */
export type Noted = Pick<StorageEvent, "key" | "newValue" | "oldValue">;
const hearing = new Set<(e: Noted) => void>();
/** Gives the way to stop. */
export function onNoted(f: (e: Noted) => void): () => void {
  hearing.add(f);
  window.addEventListener("storage", f);
  return () => {
    hearing.delete(f);
    window.removeEventListener("storage", f);
  };
}
const tabs = typeof window === "undefined" || typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("tilly");
/** From a tab that was just opened: what do you hold that the browser's storage has not? */
const WHAT = "?";
if (tabs) tabs.onmessage = ({ data: [key, value, reply] }: MessageEvent<[string, string | null, true?]>) => {
  // Of a visitor only their no: a yes is for the page it was said on.
  if (key === WHAT) return [OFF, YES, KNOWN, VISITOR].forEach((k) => {
    const v = unkept(k);
    if (v && (k !== VISITOR || v === "no")) tabs.postMessage([k, v, true]);
  });
  // What this tab noted itself since is newer than a reply.
  if (reply && unkept(key)) return;
  const oldValue = get(key);
  keepHere(key, value);
  hearing.forEach((f) => f({ key, oldValue, newValue: get(key) }));
};
/** A new tab's short look at what the open ones hold. They reply in a moment; a tab that is alone gets no reply, so it has an end. */
const LOOKED_MS = 300;
export const looked = new Promise<void>((r) => {
  if (!tabs) return r();
  tabs.postMessage([WHAT]);
  setTimeout(r, LOOKED_MS);
});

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
/** The note of a no. `at`: the last answer known, by the API's clock. */
export function noteFor(userId: string, at = UNREAD): string {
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
/** A yes: when it was said, by this browser's clock. A no: the last answer known then, by the API's. */
const saidAt = (n: string) => Number(n.split("@")[1]);
/** When it was saved (a no) or landed (a yes), by the API's clock. */
const savedAt = (n: string) => Number(n.split("@")[2] ?? NaN);
/** Has it been sent over a yes that was in the account? Then it does not lie over another. */
const wentOver = (n: string) => n.split("@").length > 3;
/** Does a no of this account hold here, whatever the account says? */
export const noWaits = (userId: string) => !!noteOf(userId);
/** Is it still to be saved? */
export const noUnsaved = (userId: string) => noteOf(userId)?.split("@").length === 2;
function replace(key: string, userId: string, ...entries: string[]) {
  const v = [...notes(get(key)).filter((n) => !isOf(n, userId)), ...entries].join(",");
  // Nothing to take away: the other tabs are not told so either, or a no that one of them has just noted would go with it.
  if (v !== get(key)) put(key, v);
}
const note = (userId: string, entry?: string) => replace(OFF, userId, ...(entry ? [entry] : []));

const yeses = (userId: string) => notes(get(YES)).filter((n) => isOf(n, userId));
const isOut = (n: string) => Number.isNaN(savedAt(n));
/** Out, and young enough to land. */
const mayLand = (n: string) => isOut(n) && Math.abs(Date.now() - saidAt(n)) < LANDED_MS;
/** Did a yes from here get no reply, so that nobody knows whether it was saved? */
export const yesUnsure = (userId: string) => yeses(userId).some(mayLand);
const knownAt = (userId: string, sign: "+" | "-" | "=") => saidAt(notes(get(KNOWN)).find((n) => isOf(n, userId) && n.endsWith(sign)) ?? "");
/** The last answer of the account that the API told this browser of: 0 when there was none, NaN when it was never read. */
const heardAt = (userId: string) => knownAt(userId, "=");
function heard(userId: string, at: number) {
  if (heardAt(userId) !== at) replace(KNOWN, userId, ...notes(get(KNOWN)).filter((n) => isOf(n, userId) && !n.endsWith("=")), `${noteFor(userId, at)}@=`);
}
/** Replies may come in another order than they were asked for: one that was asked for earlier says nothing new. */
let asked = 0, told = 0;
/** The reply to a save: newer than every read that is still out. */
function saved(userId: string, at: number) {
  if (!at) return;
  told = asked;
  heard(userId, at);
}
/** All answers of the account, read now. */
export async function readAnswers(api: Pick<Client, "call">, userId: string) {
  const mine = ++asked;
  const { consents } = await api.call("listConsents");
  if (mine > told) {
    told = mine;
    heard(userId, Date.parse(latestConsents(consents).get(C_AI.type)?.at ?? "") || 0);
  }
  return consents;
}
/** An answer from here was saved. The replies may come in another order than the answers were saved in: the newest of each kind counts. */
function known(userId: string, sign: "+" | "-", at: number) {
  if (!at) return;
  const had = { "+": knownAt(userId, "+"), "-": knownAt(userId, "-") };
  if (!(had[sign] >= at)) had[sign] = at;
  // What is older than this one says nothing any more.
  const other = sign === "+" ? "-" : "+";
  if (had[other] <= at) had[other] = NaN;
  replace(KNOWN, userId, ...(["+", "-"] as const).filter((k) => had[k]).map((k) => `${noteFor(userId, had[k])}@${k}`), ...notes(get(KNOWN)).filter((n) => isOf(n, userId) && n.endsWith("=")));
}

/** Another tab was just told no, by this person (or, signed out, in this browser). */
export function saidNoElsewhere(e: Noted, userId: string | null): boolean {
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
  const stop = onNoted((e) => { if (e.key === OFF || e.key === null) look(); });
  watching.add(look);
  return () => {
    watching.delete(look);
    stop();
  };
}

/** Waits for this, but not for ever. */
function inTime<T>(work: Promise<T>, gaveUp?: () => Error): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { t = setTimeout(() => no(gaveUp?.() ?? new Error("No answer in time.")), LIMIT_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(t));
}
const lastSaved = async (api: Pick<Client, "call">, userId: string) => latestConsents(await inTime(readAnswers(api, userId))).get(C_AI.type);

/** May this yes of the account be older than a no, so that it is not used here? Its time alone cannot say. */
function doubted(userId: string, at: number): boolean {
  if (knownAt(userId, "+") === at) return false;
  // One that was out has landed, and nobody here knows what was said on another device meanwhile. Noted, as that is so for good.
  if (yeses(userId).some(isOut)) return known(userId, "-", at), true;
  // Read before a no was saved, or landed soon after it, or known to have come late.
  return at - knownAt(userId, "-") < LANDED_MS;
}

/** The account's answer now, `null` when the card is to ask. Throws when it cannot be read. */
export async function accountAnswer(api: Pick<Client, "call">, userId: string): Promise<TillyAnswer> {
  await looked;
  // A no counts from the tap. One that waited as the read began may be saved, and its note gone, before a reply that
  // was written earlier comes in; one may also be said while the read is on its way. So both ends are looked at.
  const waited = noWaits(userId);
  const last = await lastSaved(api, userId);
  if (waited || noWaits(userId) || last?.granted === false) return "no";
  const doubt = last && doubted(userId, Date.parse(last.at));
  // What was out for too long is settled by this read.
  if (yeses(userId).length) replace(YES, userId, ...yeses(userId).filter(mayLand));
  return last?.wordingVersion === C_AI.version && !doubt ? "yes" : null;
}

/** A save that got no reply in time. `later`: how it ends after all, when it had started. */
export type GaveUp = Error & { later?: Promise<void> };

/** The API's code for a yes that did not know of the account's no. */
const isSince = (e: unknown) => (e as { code?: string }).code === "answered_since";

/** What a page says after a save that failed. `why`: the API's reason. With no reply in time nobody knows that it failed. */
export const notSaved = (e: unknown, why: (e: unknown) => string) => isSince(e) ? why(e) : `${NOT_SAVED} ${e instanceof Error && "later" in e ? "Try again in a moment." : why(e)}`;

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
/** The same for a no that this browser cannot keep: it goes at once, as the next page load may forget it. A yes that is still
 * out and lands later is refused by the API. */
function atOnce(work: () => Promise<void>): Promise<void> {
  const later = work();
  return inTime(later, () => {
    later.catch(() => undefined);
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
function noSaved(api: Pick<Client, "call">, userId: string, no: string, at: number, still: () => boolean, over?: boolean) {
  known(userId, "-", at);
  saved(userId, at);
  const now = noteOf(userId);
  if (!now || idOf(now) !== idOf(no)) return;
  const after = yeses(userId).filter((n) => mayLand(n) || savedAt(n) > (at || 0));
  replace(YES, userId, ...after);
  if (!after.length) return note(userId);
  note(userId, `${no.split("@").slice(0, 2).join("@")}@${at || 0}${over || wentOver(now) ? "@over" : ""}`);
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
  // The newest of what this browser knows: an answer that is newer than this was given after it, elsewhere.
  const knew = Math.max(...(["=", "+", "-"] as const).map((k) => knownAt(userId, k)).filter((at) => at >= 0));
  const mine = noteFor(userId, knew < 0 ? UNREAD : knew);
  note(userId, mine);
  const unnoted = unkept(OFF) !== null;
  return (unnoted ? atOnce : inTurn)(async (over?: () => boolean) => {
    if (!unnoted) await yesOut;
    if (!still()) throw new Error("Somebody else is signed in.");
    // Its turn is over: when the yes it waited for is settled, `recordYes` has it saved in a turn of its own.
    if (over?.()) return;
    noSaved(api, userId, mine, when(await api.call("recordConsent", { body })), still);
  }).catch((e: unknown) => {
    lookLater(api, userId, still);
    throw e;
  });
}

async function recordYes(api: Pick<Client, "call">, userId: string, body: RequestOf<"recordConsent">["body"], still: () => boolean): Promise<void> {
  const older = idOf(noteOf(userId));
  const mine = noteFor(userId, Date.now());
  // As it is at the tap: what this browser hears of after it, the person did not know. Never read counts as none.
  const lastKnownAt = heardAt(userId) ? new Date(heardAt(userId)).toISOString() : null;
  replace(YES, userId, ...yeses(userId), mine);
  /** Its reply is there: it is not out any more. `landed`: kept with its time, for a no that was said since. */
  const settle = (landed?: number) => replace(YES, userId, ...yeses(userId).filter((n) => n !== mine), ...(landed ? [`${mine}@${landed}`] : []));
  let started = false;
  try {
    await inTurn(async (over) => {
      if (!still()) throw new Error("Somebody else is signed in.");
      started = true;
      const sent = api.call("recordConsent", { body: { ...body, lastKnownAt } });
      yesOut = sent.catch(() => undefined);
      try {
        const at = when(await sent);
        saved(userId, at);
        const no = noteOf(userId);
        // A no was said since. With no time in the reply it counts as still out.
        if (no && idOf(no) !== older) return at ? settle(at) : undefined;
        note(userId);
        settle();
        known(userId, over() ? "-" : "+", at);
      } catch (e) {
        if (refused(e)) settle();
        // The next yes rests on the no that stands there now.
        if (isSince(e)) await lastSaved(api, userId).catch(() => undefined);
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

/**
 * Was this yes of the account given after the no that waits here, on another device? By the API's clock: is it newer than
 * the no, or, as long as that is not saved, than what was known when it was said? A yes from here that was out may have
 * landed later than the no was said; that one is not newer.
 */
export function yesSince(userId: string, last: ConsentRow | undefined): boolean {
  const no = noteOf(userId);
  if (!no || !last?.granted) return false;
  const at = Date.parse(last.at);
  const ours = !/^(ios|android)\./.test(last.surface ?? "") && yeses(userId).some((n) => isOut(n) || savedAt(n) === at);
  return at > (noUnsaved(userId) ? saidAt(no) : savedAt(no)) && !ours;
}

const saving = new Map<string, { no?: string; run: Promise<void> }>();

/**
 * Tries once more to save the no that waits here, or looks whether a saved one still stands in the account. Never throws.
 * `still`: is this account the one signed in? A no that was never saved is sent, whatever the account holds. Over a no that
 * was saved, a yes that is newer (given on another device) stands.
 */
export function saveNoAgain(api: Pick<Client, "call">, userId: string, still: () => boolean): Promise<void> {
  const mine = noteOf(userId);
  const now = saving.get(userId);
  // Of the no that is there now, and of no other: a newer one saves itself.
  if (now) return now.no === idOf(mine) ? now.run : now.run.then(() => saveNoAgain(api, userId, still));
  if (!mine) return Promise.resolve();
  const run = inTurn(async () => {
    await yesOut;
    const last = await lastSaved(api, userId);
    const no = noteOf(userId);
    // Answered meanwhile, or somebody else is here: their account must not get this no.
    if (!no || idOf(no) !== idOf(mine) || !still()) return;
    // Already saved: at most the reply was lost, and there is nothing to send. An older no of the account is not this one: a
    // yes that rests on that one may still be on its way.
    if (last?.granted === false && (!noUnsaved(userId) || Date.parse(last.at) > saidAt(no))) return noSaved(api, userId, no, Date.parse(last.at), still);
    if (!noUnsaved(userId) && (wentOver(no) || yesSince(userId, last))) return note(userId);
    // Against the words that were agreed to, as any withdrawal (docs/legal/07 rule 7).
    const sent = await api.call("recordConsent", { body: { type: C_AI.type, granted: false, wordingVersion: last?.wordingVersion ?? C_AI.version, surface: SURFACE } });
    // A yes that was out had landed on top of it: that is settled now, and is not looked for again. (Otherwise a yes from
    // another device could be written over more than once.)
    if (last?.granted && Date.parse(last.at) > savedAt(no)) replace(YES, userId);
    noSaved(api, userId, no, when(sent), still, last?.granted);
  }).catch(() => {
    if (noWaits(userId)) lookLater(api, userId, still);
  }).finally(() => saving.delete(userId));
  saving.set(userId, { no: idOf(mine), run });
  return run;
}
