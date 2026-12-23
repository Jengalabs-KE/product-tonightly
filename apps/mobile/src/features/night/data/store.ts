/**
 * What the night keeps on the phone, per account (so a second person on the same phone never sees
 * it), and how it is removed at sign-out (`forgetNightData`):
 *
 * - the night card for each plan (offline plan card, E12), kept a week after the night;
 * - the home-safe check settings for each plan;
 * - the trusted contact (a name and number the person typed; never sent to Plansy's servers);
 * - Square ups made on this phone (until the Square up routes exist).
 *
 * Native: the keychain or keystore (B12's `kv`). Web preview: localStorage.
 */
import type { Kv } from "@/src/shell/kv";
import { phoneDevice, type NightDevice } from "./device";
import { forgetNightSends } from "./nightSends";
import { stopHomeSafeRetries } from "./homeSafeTell";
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

export async function readIndex(kv: Kv, userId: string): Promise<string[]> {
  try {
    const v = JSON.parse((await kv.get(nightKeys.index(userId))) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function addToIndex(kv: Kv, userId: string, planId: string): Promise<void> {
  const ids = await readIndex(kv, userId);
  if (ids.includes(planId)) return;
  // Never drop an older entry here: the index is what sign-out uses to find everything to delete.
  await kv.set(nightKeys.index(userId), JSON.stringify([...ids, planId]));
}

export async function saveCard(kv: Kv, card: NightCard): Promise<void> {
  try {
    await kv.set(nightKeys.card(card.myId, card.planId), JSON.stringify(card));
    await addToIndex(kv, card.myId, card.planId);
  } catch {
    // Storage full or blocked: the card still shows; it just won't open offline.
  }
}

export async function loadCard(kv: Kv, userId: string, planId: string, now: number): Promise<NightCard | null> {
  const card = readCard(await kv.get(nightKeys.card(userId, planId)).catch(() => null));
  if (!card || card.myId !== userId || card.planId !== planId) return null;
  if (!stillUseful(card, now)) {
    await kv.remove(nightKeys.card(userId, planId)).catch(() => undefined);
    return null;
  }
  return card;
}

/** The plan is no longer open to this account: its saved card, its home-safe check and alerts go. */
export async function dropCard(kv: Kv, userId: string, planId: string, device: Pick<NightDevice, "cancelAlerts"> = phoneDevice): Promise<void> {
  await kv.remove(nightKeys.card(userId, planId)).catch(() => undefined);
  await kv.remove(nightKeys.homeSafe(userId, planId)).catch(() => undefined);
  await kv.remove(nightKeys.travel(userId, planId)).catch(() => undefined);
  await device.cancelAlerts(planId).catch(() => undefined);
}

/**
 * Removes cards more than a week past their night for this account (README: "kept a week after the
 * night"), and their home-safe settings, so old booking codes don't stay on the phone.
 */
export async function sweepNight(kv: Kv, userId: string, now: number): Promise<void> {
  const ids = await readIndex(kv, userId);
  const keep: string[] = [];
  for (const planId of ids) {
    const raw = await kv.get(nightKeys.card(userId, planId)).catch(() => null);
    const card = readCard(raw);
    let hasSquareUp = !!(await kv.get(nightKeys.squareUp(userId, planId)).catch(() => null));
    if (hasSquareUp && squareUpExpired(await kv.get(nightKeys.squareUp(userId, planId)).catch(() => null), card, now)) {
      await kv.remove(nightKeys.squareUp(userId, planId)).catch(() => undefined);
      hasSquareUp = false;
    }
    if (card && !stillUseful(card, now)) {
      await kv.remove(nightKeys.card(userId, planId)).catch(() => undefined);
      await kv.remove(nightKeys.homeSafe(userId, planId)).catch(() => undefined);
      await kv.remove(nightKeys.travel(userId, planId)).catch(() => undefined);
      if (!hasSquareUp) continue;
    } else if (!card && raw === null && !hasSquareUp && !(await kv.get(nightKeys.homeSafe(userId, planId)).catch(() => null))) {
      continue;
    }
    keep.push(planId);
  }
  if (keep.length === ids.length) return;
  if (keep.length) await kv.set(nightKeys.index(userId), JSON.stringify(keep)).catch(() => undefined);
  else await kv.remove(nightKeys.index(userId)).catch(() => undefined);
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
  try {
    const v = JSON.parse((await kv.get(nightKeys.homeSafe(userId, planId))) ?? "null") as Partial<HomeSafeSettings> | null;
    if (!v || typeof v.on !== "boolean") return HOME_SAFE_OFF;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
    return { on: v.on, at: n(v.at), homeAt: n(v.homeAt), snoozedAt: n(v.snoozedAt), told: v.told === true };
  } catch {
    return HOME_SAFE_OFF;
  }
}

export async function saveHomeSafe(kv: Kv, userId: string, planId: string, s: HomeSafeSettings): Promise<void> {
  await kv.set(nightKeys.homeSafe(userId, planId), JSON.stringify(s));
  await addToIndex(kv, userId, planId);
}

export async function loadTravel(kv: Kv, userId: string, planId: string): Promise<number | null> {
  try {
    return cleanTravelMin(JSON.parse((await kv.get(nightKeys.travel(userId, planId))) ?? "null"));
  } catch {
    return null;
  }
}

export async function saveTravel(kv: Kv, userId: string, planId: string, min: number | null): Promise<void> {
  if (min === null) await kv.remove(nightKeys.travel(userId, planId));
  else {
    await kv.set(nightKeys.travel(userId, planId), JSON.stringify(min));
    await addToIndex(kv, userId, planId);
  }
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
 * Everything the night kept for an account, and its home-safe alerts. `bootShell` (shell/Shell.tsx) calls it
 * every time a session ends here, so the next person on the phone sees none of it. An "I'm home" that has not gone is
 * kept first when the person did not choose to sign out (`notTold.ts`).
 */
export async function forgetNightData(kv: Kv, userId: string, device: Pick<NightDevice, "cancelAlerts"> = phoneDevice): Promise<void> {
  stopHomeSafeRetries();
  forgetNightSends();
  const ids = await readIndex(kv, userId);
  await Promise.all(ids.map((planId) => device.cancelAlerts(planId).catch(() => undefined)));
  await Promise.all(
    ids.flatMap((planId) => [
      kv.remove(nightKeys.card(userId, planId)).catch(() => undefined),
      kv.remove(nightKeys.homeSafe(userId, planId)).catch(() => undefined),
      kv.remove(nightKeys.squareUp(userId, planId)).catch(() => undefined),
      kv.remove(nightKeys.travel(userId, planId)).catch(() => undefined),
    ]),
  );
  await kv.remove(nightKeys.contact(userId)).catch(() => undefined);
  await kv.remove(nightKeys.index(userId)).catch(() => undefined);
}

export { addToIndex as rememberPlan };
