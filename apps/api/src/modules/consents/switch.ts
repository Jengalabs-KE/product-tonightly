import type { z } from "zod";
import type { Consent, ConsentType } from "@tonightly/contracts";
import { isoReq, type Db, type Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";

type ConsentT = z.infer<typeof Consent>;
type ConsentTypeT = z.infer<typeof ConsentType>;

export interface Row {
  type: ConsentTypeT;
  granted: boolean;
  wordingVersion: string;
  surface: string;
  at: Date;
}
export const toConsent = (r: Row): ConsentT => ({ ...r, at: isoReq(r.at) });

/**
 * Orders one person's answers for one consent against the saves that need it, until the transaction
 * ends. An answer takes the lock alone; saves share it, so they never wait for each other. Whoever
 * writes an answer takes it first, so `seq` is also the order in which the answers were saved. More
 * than one type in a transaction: whatsapp_reminders before marketing.
 */
export async function lockConsent(tx: Tx, userId: string, type: ConsentTypeT): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtext(${`${type}:${userId}`}))`;
}

/**
 * The person's latest answer for one consent, or null if they never answered, held until the
 * transaction ends: a withdrawal waits for it, then clears what it saved; a withdrawal that came
 * first is seen here. So check and save in the SAME transaction. The lock is its own statement: the
 * read after it must see an answer that was committed while we waited.
 */
export async function latestConsent(tx: Tx, userId: string, type: ConsentTypeT): Promise<ConsentT | null> {
  await tx`select pg_advisory_xact_lock_shared(hashtext(${`${type}:${userId}`}))`;
  return readConsent(tx, userId, type);
}

/** The latest answer (the highest `seq`; never by time, a clock can step back) without the lock: for a request that saves nothing, or when the lock is already held. */
export async function readConsent(tx: Tx, userId: string, type: ConsentTypeT): Promise<ConsentT | null> {
  const r = await latestRow(tx, userId, type);
  return r ? toConsent(r) : null;
}

/** The same, as the stored row. */
export async function latestRow(tx: Tx, userId: string, type: ConsentTypeT): Promise<Row | null> {
  const [r] = await tx<Row[]>`
    select type, granted, wording_version, surface, at from public.consents
     where user_id = ${userId} and type = ${type} order by seq desc limit 1`;
  return r ?? null;
}

/**
 * Refuses (403 consent_needed) a save after the person said no, or withdrew. Call it in the save's own
 * transaction. "Not answered yet" is let through, as before: the apps ask first, but an answer that did
 * not reach us must not break the save. Use `requireConsent` where only a yes will do.
 */
export async function refuseAfterNo(tx: Tx, userId: string, type: ConsentTypeT, say: string): Promise<void> {
  if ((await latestConsent(tx, userId, type))?.granted === false) throw new ApiError(403, "consent_needed", say);
}

/** Serialises one person's personalisation answers inside a transaction (released at commit). */
export async function lockPersonalisation(tx: Tx, userId: string): Promise<void> {
  await lockConsent(tx, userId, "personalisation");
}

/**
 * The consent record is the single switch (Explore spec, pex31). The person's latest answer decides.
 *
 * - Personalisation: `public.taste_profiles.personalisation` is only a copy of the latest
 *   `personalisation` answer. Saying no, or withdrawing, writes the copy in the same transaction as
 *   the consent row, so the very next search or feed request already sees it. A no also deletes the
 *   profile, so afterwards there is no copy at all (C-PER).
 * - Location: a position goes to ranking only with the location consent. It is used for the one
 *   request and dropped; nothing here stores or logs it.
 *
 * The rules are pure functions first; the two database helpers below are thin.
 */

/** The part of a consent answer the rules read. */
export interface Answer {
  granted: boolean;
}

/**
 * What the `personalisation` copy must hold for the latest answer.
 * No answer is false: consent must be explicit (Kenya Data Protection Act 2019).
 */
export function personalisationCopy(latest: Answer | null | undefined): boolean {
  return latest?.granted === true;
}

/**
 * What the person's stored consents allow for one request.
 * `location`: true (granted), false (answered no, or withdrawn) or null (no stored answer to read:
 * signed out). Null keeps today's behaviour: the device's own location prompt is the consent for
 * that one request and nothing is stored.
 */
export interface ViewerSwitches {
  location: boolean | null;
}

/**
 * The request with `lat` and `lng` removed when location is off and the point is the device's own
 * (`pointFrom` is `device` or missing). A picked area or a map pin is not a device position and stays.
 * `pointFrom` is always removed from the result, so it never reaches ranking. A new object.
 */
export function gateWhere<W extends { lat?: number; lng?: number; pointFrom?: string }>(
  where: W,
  switches: ViewerSwitches,
): Omit<W, "pointFrom"> {
  const { pointFrom, ...rest } = where;
  const chosen = pointFrom === "area" || pointFrom === "map_pick";
  if (switches.location !== false || chosen) return rest;
  const { lat: _lat, lng: _lng, ...noPos } = rest;
  void _lat;
  void _lng;
  return noPos as Omit<W, "pointFrom">;
}

/**
 * Sets the copy for one person, on the caller's transaction. No profile row yet means nothing to
 * set: this never creates a profile.
 */
export async function syncPersonalisationCopy(tx: Tx, userId: string, granted: boolean): Promise<void> {
  await tx`update public.taste_profiles set personalisation = ${granted}, updated_at = now()
            where user_id = ${userId}`;
}

/**
 * Reads the latest `location` answer, as the caller (their own rows, under row-level security).
 * Signed out gives `{ location: null }` without a query.
 */
export async function viewerSwitches(db: Db, userId: string | null): Promise<ViewerSwitches> {
  if (!userId) return { location: null };
  const latest = await db.asCaller(userId, (tx) => readConsent(tx, userId, "location"));
  return { location: latest ? latest.granted : false };
}
