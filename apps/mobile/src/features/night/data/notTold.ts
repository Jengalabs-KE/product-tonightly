/**
 * An "I'm home" the crew never had, when the server ended the session (the person did not choose to sign out).
 *
 * Signing out clears the night from the phone. This one thing stays: which plan, when they tapped, and whose tap it was.
 * - The same person signs in again within `SEND_WITHIN_MS`: it goes back to waiting and is sent.
 * - Anyone else signs in, or the person chooses to sign out: it is deleted.
 * - Until then every screen says the crew hasn't been told (`shell/NotToldBanner.tsx`), and that a "Home safe?" check is off.
 */
import type { Kv } from "@/src/shell/kv";
import { checkState } from "../logic/homeSafe";
import { HOME_SAFE_REFUSED_TEXT, homeSafeRefusal, onHomeSafeSettled, waitingPlans } from "./homeSafeTell";
import { loadHomeSafe, readIndex, saveHomeSafe } from "./store";

export const NOT_TOLD_KEY = "tonightly.night.not-told";
const KEY = NOT_TOLD_KEY;
/** "Home safe" sent the next day would only confuse the crew: after this long it is not sent, and the person is told so. */
export const SEND_WITHIN_MS = 12 * 3600_000;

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
/** The account the server signed out last. Null once they, or anyone, signed in or chose to sign out. */
let endedFor: string | null = null;
let writing: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

const late = (h: Home, now: number) => now - h.at > SEND_WITHIN_MS;

function put(kv: Kv, next: NotTold | null): Promise<void> {
  current = next;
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
  let v: Partial<NotTold> | null = null;
  try {
    v = JSON.parse((await kv.get(KEY)) ?? "null") as Partial<NotTold> | null;
  } catch {
    v = null;
  }
  const homes = (Array.isArray(v?.homes) ? v.homes : []).filter((h) => typeof h?.planId === "string" && Number.isFinite(h.at));
  const kept = v && typeof v.userId === "string" ? { userId: v.userId, homes, checkOff: v.checkOff === true, ...(v.hidden === true ? { hidden: true } : {}) } : null;
  // They were told, and it can no longer be sent: nothing left to keep it for.
  const done = kept?.hidden && kept.homes.every((h) => late(h, Date.now()));
  await put(kv, done ? null : kept);
}

function add(kv: Kv, userId: string, homes: Home[], checkOff: boolean): Promise<void> {
  const old = current?.userId === userId && !current.sent ? current : null;
  const all = [...(old?.homes ?? []).filter((o) => !homes.some((h) => h.planId === o.planId)), ...homes];
  const off = checkOff || !!old?.checkOff;
  return all.length || off ? put(kv, { userId, homes: all, checkOff: off }) : put(kv, null);
}

/** The server ended the session: call before the night is cleared from the phone. */
export async function keepNotTold(kv: Kv, userId: string, now = Date.now()): Promise<void> {
  endedFor = userId;
  const homes: Home[] = [];
  for (const planId of await waitingPlans(kv, userId)) {
    const { homeAt } = await loadHomeSafe(kv, userId, planId);
    if (homeAt !== null) homes.push({ planId, at: homeAt });
  }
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

/** Someone signed in. The same person: what can still be sent waits to be sent again. Anyone else: it is deleted. */
export async function takeBackNotTold(kv: Kv, userId: string, now = Date.now()): Promise<void> {
  endedFor = null;
  const kept = current;
  if (!kept) return;
  if (kept.userId !== userId) return put(kv, null);
  const homes: Home[] = [];
  for (const h of kept.homes) {
    const back = late(h, now) ? false : await saveHomeSafe(kv, userId, h.planId, { on: true, at: h.at, homeAt: h.at, snoozedAt: null, told: false }).then(() => true, () => false);
    // The phone would not save it, so it can't be sent: say so, as for one that is too late.
    homes.push(back ? h : { ...h, at: 0 });
  }
  await put(kv, { userId, homes, checkOff: kept.checkOff });
}

/** The person chose to sign out, or someone signed in over them. */
export async function dropNotTold(kv: Kv, userId: string): Promise<void> {
  if (endedFor === userId) endedFor = null;
  if (current?.userId === userId) await put(kv, null);
}

/** "Got it". What can still be sent is still sent. */
export async function dismissNotTold(kv: Kv, now = Date.now()): Promise<void> {
  const c = current;
  if (!c) return;
  const open = c.homes.filter((h) => !late(h, now) && !homeSafeRefusal(c.userId, h.planId));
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
  const home = sending
    ? out
      ? "You were signed out, and your crew hasn't been told you're home. Sign in again tonight and we'll send it, or message them yourself."
      : "Your crew hasn't been told you're home yet. We'll keep trying while Plansy is open, or message them yourself."
    : refused
      ? `${HOME_SAFE_REFUSED_TEXT[refused]} Your crew wasn't told you're home. You can message them yourself.`
      : "You were signed out before your \"I'm home\" was sent, so your crew was never told. You can message them yourself.";
  return { text: n.checkOff ? `${home} Your "Home safe?" check is off too.` : home, tone: "error" };
}
