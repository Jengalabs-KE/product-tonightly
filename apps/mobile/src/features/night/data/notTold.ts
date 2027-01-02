/**
 * An "I'm home" the crew never had, when the server ended the session (the person did not choose to sign out), or when it
 * was refused, or became too old to send, with no screen there to say so.
 *
 * Signing out clears the night from the phone. This one thing stays: which plan, when they tapped, and whose tap it was.
 * - The same person signs in again within `SEND_WITHIN_MS`: it goes back to waiting and is sent.
 * - Anyone else signs in, or the person chooses to sign out: it is deleted.
 * - Until then every screen says the crew hasn't been told (`shell/NotToldBanner.tsx`), and that a "Home safe?" check is off.
 */
import type { Kv } from "@/src/shell/kv";
import { checkState, SEND_WITHIN_MS, tooLate } from "../logic/homeSafe";
import { HOME_SAFE_REFUSED_TEXT, homeSafeRefusal, onHomeSafeSettled, onHomeSafeUnseen, untoldHomes } from "./homeSafeTell";
import { loadHomeSafe, readIndex, saveHomeSafe } from "./store";
import { homeUnsaved, letGo } from "./unsaved";

export const NOT_TOLD_KEY = "tonightly.night.not-told";
const KEY = NOT_TOLD_KEY;
export { SEND_WITHIN_MS };

interface Home {
  planId: string;
  /** When they tapped "I'm home" (ms). */
  at: number;
}
export interface NotTold {
  userId: string;
  homes: Home[];
  /** A "Home safe?" check was set, and was switched off with the session. */
  checkOff: boolean;
  /** They tapped "Got it". It is still sent if it can be. */
  hidden?: boolean;
  /** It went after all: said once, never stored. */
  sent?: boolean;
}

let current: NotTold | null = null;
let store: Kv | null = null;
/** The phone would not read what is kept, so nothing is known about it: it is left alone, and read again later. */
let unread = false;
/** The account the server signed out last. Null once they, or anyone, signed in or chose to sign out. */
let endedFor: string | null = null;
let writing: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

const late = (h: Home, now: number) => tooLate(h.at, now);

function put(kv: Kv, next: NotTold | null): Promise<void> {
  current = next;
  unread = false;
  listeners.forEach((fn) => fn());
  // One write at a time, so an older one never lands last.
  writing = writing
    .then(() => (next && !next.sent ? kv.set(KEY, JSON.stringify(next)) : kv.remove(KEY)))
    .catch(() => undefined);
  return writing;
}

export function subscribeNotTold(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getNotTold = (): NotTold | null => current;

/** At app start, before the session is read. */
export async function loadNotTold(kv: Kv): Promise<void> {
  store = kv;
  endedFor = null;
  current = null;
  unread = true;
  await read(kv);
  await read(kv);
}

/** Reads what is kept, unless that has been done. */
async function read(kv: Kv): Promise<void> {
  if (!unread) return;
  let raw: string | null;
  try {
    raw = await kv.get(KEY);
  } catch {
    return;
  }
  let v: Partial<NotTold> | null = null;
  try {
    v = JSON.parse(raw ?? "null") as Partial<NotTold> | null;
  } catch {
    v = null;
  }
  const homes = (Array.isArray(v?.homes) ? v.homes : []).filter((h) => typeof h?.planId === "string" && Number.isFinite(h.at));
  const kept = v && typeof v.userId === "string" ? { userId: v.userId, homes, checkOff: v.checkOff === true, ...(v.hidden === true ? { hidden: true } : {}) } : null;
  // They were told, and it can no longer be sent: nothing left to keep it for.
  const done = kept?.hidden && kept.homes.every((h) => late(h, Date.now()));
  await put(kv, done ? null : kept);
}

async function add(kv: Kv, userId: string, homes: Home[], checkOff: boolean): Promise<void> {
  await read(kv);
  const old = current?.userId === userId && !current.sent ? current : null;
  const all = [...(old?.homes ?? []).filter((o) => !homes.some((h) => h.planId === o.planId)), ...homes];
  const off = checkOff || !!old?.checkOff;
  return all.length || off ? put(kv, { userId, homes: all, checkOff: off }) : put(kv, null);
}

/** The server ended the session: call before the night is cleared from the phone. */
export async function keepNotTold(kv: Kv, userId: string, now = Date.now()): Promise<void> {
  endedFor = userId;
  // A refused one too: it is asked again after the next sign-in. Too old, and they know: nothing left to say.
  const homes = (await untoldHomes(kv, userId)).filter((h) => !h.said || !tooLate(h.at, now)).map(({ planId, at }) => ({ planId, at }));
  let checkOff = false;
  for (const planId of await readIndex(kv, userId).catch(() => [])) {
    const state = checkState(await loadHomeSafe(kv, userId, planId), now);
    if (state === "waiting" || state === "due" || state === "second") checkOff = true;
  }
  await add(kv, userId, homes, checkOff);
}

/** A tap made while the server was ending the session: the phone had already stopped saving for that account. */
export async function keepLateTap(kv: Kv, userId: string, planId: string, at: number): Promise<void> {
  if (endedFor !== userId || current?.homes.some((h) => h.planId === planId)) return;
  await add(kv, userId, [{ planId, at }], false);
}

/**
 * At app start, with someone already signed in: the same as at their sign-in, if the phone would not read it then.
 * What already waits, or has gone, stays as it is.
 */
export async function settleNotTold(kv: Kv, userId: string, now = Date.now()): Promise<void> {
  await read(kv);
  const kept = current;
  if (!kept) return;
  if (kept.userId !== userId) return put(kv, null);
  const homes: Home[] = [];
  for (const h of kept.homes) {
    const s = await loadHomeSafe(kv, userId, h.planId);
    if (s.homeAt !== null && s.told) continue;
    homes.push(s.homeAt !== null || late(h, now) ? h : await putBack(kv, userId, h));
  }
  await put(kv, homes.length || kept.checkOff ? { ...kept, homes } : null);
}

/** Waits to be sent again. If the phone would not save it, it can't be sent: say so, as for one that is too late. */
function putBack(kv: Kv, userId: string, h: Home): Promise<Home> {
  return saveHomeSafe(kv, userId, h.planId, { on: true, at: h.at, homeAt: h.at, snoozedAt: null, told: false }).then(() => h, () => {
    letGo(userId, h.planId);
    return { ...h, at: 0 };
  });
}

/** Someone signed in. The same person: what can still be sent waits to be sent again. Anyone else: it is deleted. */
export async function takeBackNotTold(kv: Kv, userId: string, now = Date.now()): Promise<void> {
  endedFor = null;
  await read(kv);
  const kept = current;
  if (!kept) return;
  if (kept.userId !== userId) return put(kv, null);
  const homes: Home[] = [];
  for (const h of kept.homes) homes.push(late(h, now) ? { ...h, at: 0 } : await putBack(kv, userId, h));
  await put(kv, { userId, homes, checkOff: kept.checkOff });
}

/** The person chose to sign out, or someone signed in over them. */
export async function dropNotTold(kv: Kv, userId: string): Promise<void> {
  if (endedFor === userId) endedFor = null;
  // Not readable: it is theirs, or of someone before them, so it goes either way.
  if (unread || current?.userId === userId) await put(kv, null);
}

/** "Got it". What can still be sent is still sent. What won't go is noted as read, so the next start does not say it again. */
export async function dismissNotTold(kv: Kv, now = Date.now()): Promise<void> {
  const c = current;
  if (!c) return;
  const open = c.homes.filter((h) => !late(h, now) && !homeSafeRefusal(c.userId, h.planId));
  for (const h of c.sent ? [] : c.homes.filter((x) => !open.includes(x))) {
    const s = await loadHomeSafe(kv, c.userId, h.planId);
    if (s.homeAt !== null && !s.told) await saveHomeSafe(kv, c.userId, h.planId, { ...s, said: true }).catch(() => undefined);
  }
  await put(kv, open.length && !c.sent ? { userId: c.userId, homes: open, checkOff: false, hidden: true } : null);
}

// One try ended for good: the crew was told, or the route refused.
onHomeSafeSettled((userId, planId) => {
  const c = current;
  if (!store || c?.userId !== userId || !c.homes.some((h) => h.planId === planId)) return;
  if (homeSafeRefusal(userId, planId)) return void put(store, { userId, homes: c.homes, checkOff: c.checkOff });
  const homes = c.homes.filter((h) => h.planId !== planId);
  void put(store, homes.length || c.checkOff ? { userId, homes, checkOff: c.checkOff } : { userId, homes, checkOff: false, sent: true });
});

// It won't go, and no screen was there to say so: every screen does.
onHomeSafeUnseen((userId, planId, at) => {
  if (store) void add(store, userId, [{ planId, at }], false);
});

/** The words for the banner, or null when there is nothing to say to whoever holds the phone now. */
export function notToldText(n: NotTold | null, signedInId: string | null, now = Date.now()): { text: string; tone: "error" | "warning" | "success" } | null {
  if (!n || n.hidden || (signedInId !== null && signedInId !== n.userId)) return null;
  if (n.sent) return { text: "Your crew knows you're home.", tone: "success" };
  const out = signedInId === null;
  if (!n.homes.length) {
    if (!n.checkOff) return null;
    return { text: `You were signed out, so your "Home safe?" check is off. ${out ? "Sign in and turn" : "Turn"} it on again from your plan.`, tone: "warning" };
  }
  const refused = n.homes.map((h) => homeSafeRefusal(n.userId, h.planId)).find((r) => r !== null);
  const sending = n.homes.some((h) => !late(h, now) && !homeSafeRefusal(n.userId, h.planId));
  const lost = refused
    ? `${HOME_SAFE_REFUSED_TEXT[refused]} Your crew wasn't told you're home. You can message them yourself.`
    : n.homes.some((h) => late(h, now))
      ? out
        ? "You were signed out before your \"I'm home\" was sent, so your crew was never told. You can message them yourself."
        : "Your \"I'm home\" was never sent, so your crew was never told. You can message them yourself."
      : null;
  const home = lost !== null
    ? !sending
      ? lost
      : `${lost} ${out ? "One for another plan is still waiting: sign in again tonight and we'll send it." : "One for another plan is still waiting, and we'll keep trying."}`
    : out
      ? "You were signed out, and your crew hasn't been told you're home. Sign in again tonight and we'll send it, or message them yourself."
      : n.homes.some((h) => homeUnsaved(n.userId, h.planId))
        ? "We couldn't tell your crew you're home. Open the plan to try again, or call or text them yourself."
      : "Your crew hasn't been told you're home yet. We'll keep trying while Plansy is open, or message them yourself.";
  return { text: n.checkOff ? `${home} Your "Home safe?" check is off too.` : home, tone: "error" };
}
