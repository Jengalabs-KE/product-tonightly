/**
 * What the night keeps on the phone, per account (so a second person on the same phone never sees
 * it), and how it is removed when the session ends (`forgetNightData`, called by shell/phoneKeys.ts):
 *
 * - the night card for each plan (offline plan card, E12), kept a week after the night;
 * - the home-safe check settings for each plan;
 * - the trusted contact (a name and number the person typed; never sent to Plansy's servers);
 * - Square ups made on this phone (until the Square up routes exist).
 *
 * Native: the keychain or keystore (B12's `kv`). Web preview: localStorage.
 */
import { removeKeys, type Kv } from "@/src/shell/kv";
import { afterTurns, inTurn } from "@/src/shell/turns";
import { phoneDevice, type NightDevice } from "./device";
import { forgetNightSends } from "./nightSends";
import { planClosed, stopHomeSafeRetries } from "./homeSafeTell";
import { heldCheck, hold, letGo, saveEnded, savesAsked } from "./unsaved";
import { readCard, stillUseful, type NightCard } from "../logic/card";
import { HOME_SAFE_OFF, type HomeSafeSettings, type TrustedContact } from "../logic/homeSafe";
import { cleanTravelMin } from "../logic/leave";

const P = "tonightly.night";
export const nightKeys = {
  index: (userId: string) => `${P}.index.${userId}`,
  card: (userId: string, planId: string) => `${P}.card.${userId}.${planId}`,
  homeSafe: (userId: string, planId: string) => `${P}.homesafe.${userId}.${planId}`,
  contact: (userId: string) => `${P}.contact.${userId}`,
  squareUp: (userId: string, planId: string) => `${P}.squareup.${userId}.${planId}`,
  /** How long the trip to this plan takes, for "leave now". */
  travel: (userId: string, planId: string) => `${P}.travel.${userId}.${planId}`,
};

/** Throws when the phone will not read it: an index taken for empty would leave data nobody can find. */
export async function readIndex(kv: Kv, userId: string): Promise<string[]> {
  const raw = await kv.get(nightKeys.index(userId));
  try {
    const v = JSON.parse(raw ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Keeps one value for a plan. The index names the plan first, because it is what sign-out uses to find everything to
 * delete, and both writes are one turn, so a sweep cannot take the plan off the index between them.
 */
export function keepForPlan(kv: Kv, userId: string, planId: string, key: string, value: string): Promise<void> {
  return inTurn(kv, nightKeys.index(userId), async () => {
    const ids = await readIndex(kv, userId);
    if (!ids.includes(planId)) await kv.set(nightKeys.index(userId), JSON.stringify([...ids, planId]));
    await kv.set(key, value);
  });
}

export async function saveCard(kv: Kv, card: NightCard): Promise<void> {
  try {
    await keepForPlan(kv, card.myId, card.planId, nightKeys.card(card.myId, card.planId), JSON.stringify(card));
  } catch {
    // Storage full or blocked: the card still shows; it just won't open offline.
  }
}

export async function loadCard(kv: Kv, userId: string, planId: string, now: number): Promise<NightCard | null> {
  await afterTurns(kv, nightKeys.index(userId));
  const card = readCard(await kv.get(nightKeys.card(userId, planId)).catch(() => null));
  if (!card || card.myId !== userId || card.planId !== planId) return null;
  if (!stillUseful(card, now)) {
    await kv.remove(nightKeys.card(userId, planId)).catch(() => undefined);
    return null;
  }
  return card;
}

/**
 * The plan is no longer open to this account: its saved card, its home-safe check and alerts go. An "I'm home" the crew
 * never had is said first, and stays until the person has read that.
 */
export async function dropCard(kv: Kv, userId: string, planId: string, device: Pick<NightDevice, "cancelAlerts"> = phoneDevice): Promise<void> {
  await kv.remove(nightKeys.card(userId, planId)).catch(() => undefined);
  // Not readable: it may be an "I'm home", so it stays for the next time.
  const s = await readCheck(kv, userId, planId);
  if (s && s.homeAt !== null && !s.told && !s.said) await planClosed(kv, userId, planId);
  else if (s) {
    letGo(userId, planId);
    await kv.remove(nightKeys.homeSafe(userId, planId)).catch(() => undefined);
  }
  await kv.remove(nightKeys.travel(userId, planId)).catch(() => undefined);
  await device.cancelAlerts(planId).catch(() => undefined);
}

/**
 * Removes cards more than a week past their night for this account (README: "kept a week after the
 * night"), and their home-safe settings, so old booking codes don't stay on the phone.
 */
export function sweepNight(kv: Kv, userId: string, now: number): Promise<void> {
  return inTurn(kv, nightKeys.index(userId), async () => {
    const ids = await readIndex(kv, userId);
    const keep: string[] = [];
    // What the phone would not read or remove stays in the index, for the next sweep or the sign-out.
    for (const planId of ids) if (await sweepPlan(kv, userId, planId, now).catch(() => true)) keep.push(planId);
    if (keep.length === ids.length) return;
    if (keep.length) await kv.set(nightKeys.index(userId), JSON.stringify(keep));
    else await kv.remove(nightKeys.index(userId));
  }).catch(() => undefined);
}

/** True while something of this plan is still kept. */
async function sweepPlan(kv: Kv, userId: string, planId: string, now: number): Promise<boolean> {
  const raw = await kv.get(nightKeys.card(userId, planId));
  const card = readCard(raw);
  const su = await kv.get(nightKeys.squareUp(userId, planId));
  let hasSquareUp = !!su;
  if (hasSquareUp && squareUpExpired(su, card, now)) {
    await kv.remove(nightKeys.squareUp(userId, planId));
    hasSquareUp = false;
  }
  if (card && !stillUseful(card, now)) {
    await removeKeys(kv, [nightKeys.card(userId, planId), nightKeys.homeSafe(userId, planId), nightKeys.travel(userId, planId)]);
    return hasSquareUp;
  }
  if (card || raw !== null || hasSquareUp) return true;
  // With no card to go by, an answered check goes a week after the tap.
  const check = await kv.get(nightKeys.homeSafe(userId, planId));
  const { homeAt } = readHomeSafe(check);
  if (check && (homeAt === null || now - homeAt <= 7 * 24 * 3600_000)) return true;
  if (check) await kv.remove(nightKeys.homeSafe(userId, planId));
  await kv.remove(nightKeys.travel(userId, planId));
  return false;
}

/** Square ups older than this go, settled or not (the collector's number should not stay for ever). */
export const SQUARE_UP_KEEP_MS = 30 * 24 * 3600_000;

/** Fully settled and its night more than a week ago, or older than 30 days. */
function squareUpExpired(raw: string | null, card: NightCard | null, now: number): boolean {
  try {
    const su = JSON.parse(raw ?? "null") as { createdAt?: number; shares?: Array<{ state?: string }> } | null;
    if (!su || typeof su.createdAt !== "number") return true;
    if (now - su.createdAt > SQUARE_UP_KEEP_MS) return true;
    const settled = (su.shares ?? []).every((x) => x.state === "confirmed" || x.state === "waived");
    return settled && (!card || !stillUseful(card, now)) && now - su.createdAt > 7 * 24 * 3600_000;
  } catch {
    return true;
  }
}

export async function loadHomeSafe(kv: Kv, userId: string, planId: string): Promise<HomeSafeSettings> {
  return (await readCheck(kv, userId, planId)) ?? HOME_SAFE_OFF;
}

/**
 * The check as it is kept, or as it was just asked to be kept (`unsaved.ts`). Null when the phone will not read it: then
 * nothing may be taken for off.
 */
export async function readCheck(kv: Kv, userId: string, planId: string): Promise<HomeSafeSettings | null> {
  for (;;) {
    const now = heldCheck(userId, planId);
    if (now) return now.s;
    const before = savesAsked();
    await afterTurns(kv, nightKeys.index(userId));
    const s = await kv.get(nightKeys.homeSafe(userId, planId)).then(readHomeSafe, () => null);
    // A tap came while the phone was reading: what was read is old.
    if (savesAsked() === before) return s;
  }
}

function readHomeSafe(raw: string | null): HomeSafeSettings {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<HomeSafeSettings> | null;
    if (!v || typeof v.on !== "boolean") return HOME_SAFE_OFF;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
    return { on: v.on, at: n(v.at), homeAt: n(v.homeAt), snoozedAt: n(v.snoozedAt), told: v.told === true, ...(v.said === true ? { said: true } : {}) };
  } catch {
    return HOME_SAFE_OFF;
  }
}

/** Holds from the moment it is asked for. Throws when the phone won't keep it: then only an "I'm home" still holds, in memory. */
export async function saveHomeSafe(kv: Kv, userId: string, planId: string, s: HomeSafeSettings): Promise<void> {
  const h = hold(userId, planId, s);
  try {
    await keepForPlan(kv, userId, planId, nightKeys.homeSafe(userId, planId), JSON.stringify(s));
  } catch (e) {
    saveEnded(h, false);
    throw e;
  }
  saveEnded(h, true);
}

export async function loadTravel(kv: Kv, userId: string, planId: string): Promise<number | null> {
  await afterTurns(kv, nightKeys.index(userId));
  try {
    return cleanTravelMin(JSON.parse((await kv.get(nightKeys.travel(userId, planId))) ?? "null"));
  } catch {
    return null;
  }
}

export async function saveTravel(kv: Kv, userId: string, planId: string, min: number | null): Promise<void> {
  if (min === null) await kv.remove(nightKeys.travel(userId, planId));
  else await keepForPlan(kv, userId, planId, nightKeys.travel(userId, planId), JSON.stringify(min));
}

export async function loadContact(kv: Kv, userId: string): Promise<TrustedContact | null> {
  try {
    const v = JSON.parse((await kv.get(nightKeys.contact(userId))) ?? "null") as Partial<TrustedContact> | null;
    if (!v || typeof v.phone !== "string" || !/^\+\d{8,15}$/.test(v.phone)) return null;
    return { name: typeof v.name === "string" ? v.name.slice(0, 40) : "", phone: v.phone };
  } catch {
    return null;
  }
}

export async function saveContact(kv: Kv, userId: string, c: TrustedContact | null): Promise<void> {
  if (!c) await kv.remove(nightKeys.contact(userId));
  else await kv.set(nightKeys.contact(userId), JSON.stringify({ name: c.name.trim().slice(0, 40), phone: c.phone }));
}

/**
/**
 * Everything the night kept for an account, and its home-safe alerts. The session store calls it whenever a session
 * ends (shell/phoneKeys.ts), so the next person on the phone sees none of it. An "I'm home" that has not gone is kept
 * first when the person did not choose to sign out (`notTold.ts`). Every part is tried; it throws when something may be
 * left, and the index then stays, so another try finds the rest.
 */
export async function forgetNightData(kv: Kv, userId: string, device: Pick<NightDevice, "cancelAlerts"> = phoneDevice): Promise<void> {
  stopHomeSafeRetries();
  forgetNightSends();
  await kv.remove(nightKeys.contact(userId)).catch(() => undefined); // the most private one: not held up by the rest
  const ids = await readIndex(kv, userId);
  const done = await Promise.allSettled([
    ...ids.map((planId) => device.cancelAlerts(planId)),
    removeKeys(kv, [
      nightKeys.contact(userId),
      ...ids.flatMap((planId) => [nightKeys.card(userId, planId), nightKeys.homeSafe(userId, planId), nightKeys.squareUp(userId, planId), nightKeys.travel(userId, planId)]),
    ]),
  ]);
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
  await kv.remove(nightKeys.index(userId));
}
