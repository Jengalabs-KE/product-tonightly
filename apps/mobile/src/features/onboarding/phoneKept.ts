import { ApiCallError, type Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";

/**
 * No-account mode (prototype v3 F4): hearts tapped before there is an account are kept on this
 * phone, then moved into the account at sign-up or sign-in and removed from the phone. Only the
 * place, event or thing-to-do id, its name for the "Moved" list, and when it was saved: nothing about the person.
 */

export type PhoneTarget = { placeId: string } | { eventId: string } | { activityId: string };
export interface PhoneSave {
  target: PhoneTarget;
  name?: string;
  savedAt: string;
}

export interface SavesMoved {
  moved: PhoneSave[];
  stayed: PhoneSave[];
  dropped: PhoneSave[];
}

/** One list per phone, not per account: there is no account yet. */
export const PHONE_SAVES_KEY = "tonightly.phone.saves";
/** The most a phone keeps; the oldest goes first. */
export const PHONE_SAVES_MAX = 100;

export const phoneKey = (t: PhoneTarget) => ("placeId" in t ? `p:${t.placeId}` : "eventId" in t ? `e:${t.eventId}` : `a:${t.activityId}`);
/** What a kept save is called when we hold no name for it. */
export const phoneKindName = (t: PhoneTarget) => ("placeId" in t ? "A place" : "eventId" in t ? "An event" : "A thing to do");

function valid(x: unknown): x is PhoneSave {
  if (!x || typeof x !== "object") return false;
  const t = (x as PhoneSave).target as Record<string, unknown> | undefined;
  if (!t || typeof t !== "object") return false;
  const ok = typeof t.placeId === "string" || typeof t.eventId === "string" || typeof t.activityId === "string";
  return ok && typeof (x as PhoneSave).savedAt === "string";
}

export async function readPhoneSaves(kv: Kv): Promise<PhoneSave[]> {
  try {
    const raw = await kv.get(PHONE_SAVES_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}

export async function writePhoneSaves(kv: Kv, list: PhoneSave[]): Promise<void> {
  const kept = list.slice(-PHONE_SAVES_MAX);
  if (kept.length === 0) await kv.remove(PHONE_SAVES_KEY).catch(() => undefined);
  else await kv.set(PHONE_SAVES_KEY, JSON.stringify(kept)).catch(() => undefined);
}

/** Adds or removes one heart on the phone. Returns whether it is now saved. */
export async function togglePhoneSave(kv: Kv, target: PhoneTarget, name?: string, now = () => new Date()): Promise<boolean> {
  const list = await readPhoneSaves(kv);
  const k = phoneKey(target);
  const had = list.some((s) => phoneKey(s.target) === k);
  const next = had ? list.filter((s) => phoneKey(s.target) !== k) : [...list, { target, ...(name ? { name } : {}), savedAt: now().toISOString() }];
  await writePhoneSaves(kv, next);
  return !had;
}

/**
 * Moves the phone's saves into the signed-in account. A save the account already has (409) counts
 * as moved; a place, event or thing to do our API says is not there (404) is dropped. Anything else (offline, a
 * server error) stays on the phone for the next sign-in. Returns what moved, what stayed and what was dropped, so the
 * person is told the truth. `still`: false once the account has left this phone; then nothing is written.
 */
export async function movePhoneSaves(api: Client, kv: Kv, still: () => boolean = () => true): Promise<SavesMoved> {
  const none: SavesMoved = { moved: [], stayed: [], dropped: [] };
  const list = await readPhoneSaves(kv);
  if (list.length === 0) return none;
  const moved: PhoneSave[] = [];
  const stayed: PhoneSave[] = [];
  const dropped: PhoneSave[] = [];
  const done = new Set<string>();
  for (const s of list) {
    if (!still()) return none;
    try {
      await api.call("createSave", { body: s.target });
      moved.push(s);
      done.add(phoneKey(s.target));
    } catch (e) {
      // A 404 that is not our API's own answer (a wrong address, a proxy) drops nothing.
      const gone = e instanceof ApiCallError && e.status === 404 && e.code === "not_found";
      if (!(e instanceof ApiCallError) || (e.status !== 409 && !gone)) {
        stayed.push(s);
        continue;
      }
      (gone ? dropped : moved).push(s);
      done.add(phoneKey(s.target));
    }
  }
  // Read again: a sign-out clears the list, and what was read before it must not come back.
  const left = (await readPhoneSaves(kv)).filter((s) => !done.has(phoneKey(s.target)));
  if (!still()) return none;
  await writePhoneSaves(kv, left);
  return { moved, stayed, dropped };
}

/**
 * Drops the saves whose place, event or thing to do is no longer listed (a takedown, say), so its name does not stay
 * on the phone. Stops at the first other failure (offline, too many calls); what was not checked stays.
 */
export async function prunePhoneSaves(api: Client, kv: Kv): Promise<PhoneSave[]> {
  const gone = new Set<string>();
  for (const s of await readPhoneSaves(kv)) {
    try {
      if ("placeId" in s.target) await api.call("getPlace", { params: { placeId: s.target.placeId } });
      else if ("eventId" in s.target) await api.call("getEvent", { params: { eventId: s.target.eventId } });
      else await api.call("getActivity", { params: { activityId: s.target.activityId } });
    } catch (e) {
      // Only our API's own "not found": a wrong address or a proxy also answers 404.
      if (e instanceof ApiCallError && e.status === 404 && e.code === "not_found") gone.add(phoneKey(s.target));
      else break;
    }
  }
  // Read again: a heart may have been tapped while we were asking.
  const list = (await readPhoneSaves(kv)).filter((s) => !gone.has(phoneKey(s.target)));
  if (gone.size) await writePhoneSaves(kv, list);
  return list;
}
