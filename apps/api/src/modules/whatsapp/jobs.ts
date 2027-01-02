import type { Deps } from "../../deps";
import { anyPause, pausesOn } from "../../lib/agent-pause";
import type { Tx } from "../../lib/db";
import type { JobHandler } from "../../worker/handlers";
import { enqueue, type Job } from "../../worker/queue";
import { mayApprove, useApproval } from "../approvals/gate";
import { readConsent } from "../consents/switch";
import { toldWindow } from "../plans/booked-time";
import { enqueueWhatsapp } from "./enqueue";
import { classify, type Gateway, type InboundEvent, KES_PER_USD, type MemberNotice, NOTICE_VERSIONS, type NotifyResult, isRetryableGraphCode, RefusedError, type SendResult, sentMessageId, sentNoEarlier } from "./lib";
import { configFrom, decide, inQuiet, loadFacts, type NotifyConfig, recordWhatsAppOutcome, type Row, typeDef, type WhatsAppOutbox, type WhatsAppResult } from "./notify-lib";
import { open } from "./seal";
import { LostLease } from "./lease";
import { accountsBehind, accountStays, noOf } from "./person";
import { wakeWhatsappJobs } from "./rest";
import { NotLeader, type WhatsappRuntime } from "./runtime";
import { type Forgetting, lastForgotten, waitingForgets } from "./waits";

/**
 * What other modules ask the WhatsApp worker to do. Queue one with `enqueueWhatsapp` inside your
 * own transaction; payloads carry IDs only (numbers are read from the database by the worker).
 */
export type WhatsappCommand =
  /** venue_messaging_optins changed for this place (opt-in, opt-out, pause): the gateway follows the row. */
  | { name: "venue_optin"; placeId: string }
  /** The person turned on WhatsApp plan updates in the app (and maybe marketing). */
  | { name: "contact_on"; userId: string; marketing: boolean; noticeVersion: string }
  | { name: "contact_off"; userId: string; noticeVersion: string }
  /** The person turned news and offers off in the app: only the marketing consent goes, plan updates stay. */
  | { name: "marketing_off"; userId: string; noticeVersion: string }
  /** WhatsApp, or news and offers, turned on again in Settings after a no: brings back what was on before, never more. */
  | { name: "contact_again"; userId: string; noticeVersion: string }
  /** An app member with WhatsApp updates on is in this Plan: send them its updates on WhatsApp. */
  | { name: "add_to_plan"; planId: string; userId: string }
  | { name: "plan_invite"; planId: string; userId: string }
  | { name: "vote_reminders"; planId: string; requestId?: string }
  | { name: "its_on"; planId: string }
  | { name: "plan_reminder"; planId: string }
  /**
   * The organiser tapped Send request (POST /approvals, action booking_send, target the bookings row).
   * The worker spends the approval with exactly the details below, then the gateway sends.
   */
  | { name: "booking_request"; bookingId: string; approvalId: string }
  | { name: "counter_decision"; bookingId: string; userId: string; answer: "accept" | "decline"; offered: string }
  /**
   * services/notify handed this notification over (state `whatsapp_queued`): send it to its person
   * and record the outcome on the row. Queue it only through `whatsappNotifyOutbox`.
   */
  | { name: "notify"; notificationId: string }
  /** Account deletion: everything the gateway holds about this person goes (the opt-out hash stays). */
  | { name: "forget"; userId: string }
  /** A WhatsApp contact row was deleted outside the gateway (account deletion, B08 retention): forget it in memory too. `why`: the nightly sweep says it. */
  | { name: "forget_hash"; phoneHash: string; at?: string; why?: "account" | "silent" }
  /**
   * An account is about to go (`system.retention_sweep`): the gateway forgets the account's own number. Nothing links
   * the two when the person came in only by a 1:1 plan. `contactHash` is users.phone_hash, which is not the gateway's hash.
   */
  | { name: "forget_number"; contactHash: string; at: string }
  /**
   * The organiser of a 1:1 WhatsApp plan acts from the app (POST /me/whatsapp/plans/:planId/command). The worker
   * checks again that this account's WhatsApp number is the plan's organiser, then does what a tap on WhatsApp would.
   */
  | { name: "people_command"; planId: string; userId: string; action: "lock" | "cancel" | "walk_in" | "book" };

export { enqueueWhatsapp };

/**
 * services/notify's way to WhatsApp (pass it as `whatsappOutbox` to its Notifier). One job per
 * notification while it waits; the gateway's send key makes a repeated job harmless anyway.
 */
export const whatsappNotifyOutbox: WhatsAppOutbox = {
  enqueue: (tx, m) => enqueueWhatsapp(tx, { name: "notify", notificationId: m.notificationId }, { dedupeKey: `notify:${m.notificationId}` }),
};

/** The notification types the gateway has a template for, and the message each becomes. */
export async function noticeFor(deps: Deps, type: string, payload: Record<string, unknown>, notificationId: string, userId?: string): Promise<MemberNotice | { refused: string }> {
  // Thursday ideas (founder decision #14): the marketing template; services/notify hands it over only
  // while app_config notify.thursday_whatsapp is on and the person has the marketing consent.
  if (type === "thursday_plan") {
    const crewId = typeof payload.crewId === "string" ? payload.crewId : null;
    if (!crewId) return { refused: "no Crew on thursday_plan" };
    const ideas = (Array.isArray(payload.ideas) ? payload.ideas : [])
      .map((i) => (i && typeof i === "object" && typeof (i as { title?: unknown }).title === "string" ? (i as { title: string }).title : ""))
      .filter(Boolean);
    if (ideas.length === 0) return { refused: "no ideas on thursday_plan" };
    // The Crew must still exist and the person must still be in it (ideas can wait most of a day).
    const [crew] = await deps.db.service(null, (tx) => tx<{ name: string }[]>`
      select c.name from public.crews c join public.crew_members m on m.crew_id = c.id
       where c.id = ${crewId} and c.deleted_at is null and m.user_id = ${userId ?? null}::uuid`);
    if (!crew) return { refused: "no longer in the Crew" };
    return { kind: "weekend_ideas", crewId, crewName: crew.name, ideas, round: `notify-${notificationId}` };
  }
  const planId = typeof payload.planId === "string" ? payload.planId : null;
  if (!planId) return { refused: `no Plan on ${type}` };
  if (type === "plan_nudge") return { kind: "vote_reminder", planId, round: `notify-${notificationId}` };
  if (type !== "plan_locked" && type !== "plan_reminder") return { refused: `no WhatsApp template for ${type}` };
  const slot = await winnerSlot(deps, planId);
  if (!slot) return { refused: "the Plan has no decision" };
  return type === "plan_locked"
    ? { kind: "its_on", planId, slot: slot.at }
    : { kind: "plan_reminder", planId, slot: slot.at, placeName: slot.placeName, directionsLink: slot.directions, when: typeof payload.when === "string" ? payload.when : "soon" };
}

const NOTIFY_REASONS: Record<string, Extract<WhatsAppResult, { ok: false }>["reason"]> = {
  not_on_whatsapp: "not_on_whatsapp",
  no_contact: "not_on_whatsapp",
  opted_out: "opted_out",
  no_consent: "no_consent",
  window_closed: "outside_window",
  budget: "budget",
  duplicate: "duplicate",
};

/** The gateway's answer in services/notify's words. A message already sent under its key counts as sent. */
function asNotifyResult(r: NotifyResult["result"]): { result: WhatsAppResult; detail?: string } {
  if ("attempts" in r) {
    if (r.ok) return { result: { ok: true, messageId: r.messageId, costMinor: Math.round(r.costUsd * KES_PER_USD * 100) } };
    const id = sentMessageId(r);
    if (id) return { result: { ok: true, messageId: id, costMinor: 0 } };
    // A key claimed by a send that crashed: it may have gone out, so it is never tried again.
    if (r.reason === "duplicate") return { result: { ok: false, reason: "duplicate", retryable: false }, detail: "send state unknown after a crash" };
    // Temporary trouble at Meta (the sender already retried): services/notify tries again later
    // and decides again (limits, quiet hours). A permanent refusal is not retried.
    const retryable = r.reason === "api_error" && isRetryableGraphCode(r.errorCode);
    return { result: { ok: false, reason: NOTIFY_REASONS[r.reason] ?? "error", retryable }, detail: r.reason };
  }
  return { result: { ok: false, reason: NOTIFY_REASONS[r.reason] ?? "error", retryable: false }, detail: r.reason };
}

/**
 * The details a booking approval must hold, key for key (plan/01 6.4): what the organiser saw on the
 * Send request sheet. Built from the bookings row, so the app and this worker agree.
 */
export interface BookingDetails extends Record<string, string | number | boolean | null> {
  placeId: string;
  requestedSlot: string;
  windowStart: string | null;
  windowEnd: string | null;
  partySize: number;
  tableName: string | null;
  notes: string | null;
}

export async function bookingDetails(tx: Tx, bookingId: string): Promise<(BookingDetails & { planId: string | null; organiserId: string | null; placeName: string; publicPhone: string | null }) | null> {
  const [b] = await tx<{ placeId: string; planId: string | null; organiserId: string | null; requestedSlot: Date; ws: Date | null; we: Date | null; partySize: number;
    tableName: string | null; notes: string | null; placeName: string; publicPhone: string | null }[]>`
    select b.place_id, b.plan_id, p.organiser_id, b.requested_slot, lower(b.acceptable_window) as ws, upper(b.acceptable_window) as we,
           b.party_size, b.table_name, b.notes, pl.name as place_name, coalesce(pl.whatsapp, pl.phone) as public_phone
      from public.bookings b join public.places pl on pl.id = b.place_id left join public.plans p on p.id = b.plan_id
     where b.id = ${bookingId}`;
  if (!b) return null;
  return {
    placeId: b.placeId,
    requestedSlot: new Date(b.requestedSlot).toISOString(),
    windowStart: b.ws ? new Date(b.ws).toISOString() : null,
    windowEnd: b.we ? new Date(b.we).toISOString() : null,
    partySize: b.partySize,
    tableName: b.tableName,
    notes: b.notes,
    planId: b.planId,
    organiserId: b.organiserId,
    placeName: b.placeName,
    publicPhone: b.publicPhone,
  };
}

const HOW_TO_GATEWAY = { claim_flow: "venue_claim_flow", inbound_message: "whatsapp_reply", recorded_call: "phone_call", recorded_email: "email" } as const;

/**
 * Every ref the gateway may know this account by: the account ID (linked by the app), "wa:<hash>" for each
 * number of theirs that wrote to us, which has no link, and for the account's own number, which is in no table with
 * the account when they came in only by a 1:1 plan. A withdrawal goes to all of them. Read inside the unit.
 */
async function refsOf(db: Deps["db"], gw: Gateway, userId: string): Promise<string[]> {
  const { rows, phone } = await db.service(null, async (tx) => ({
    rows: await tx<{ phoneHash: string }[]>`select phone_hash from public.whatsapp_contacts where user_id = ${userId}`,
    // Also of an account that is to be deleted: `wa_user_phone` leaves those out.
    phone: (await tx<{ phone: string | null }[]>`select private.decrypt_contact(phone_enc) as phone from public.users where id = ${userId} and phone_enc is not null`)[0]?.phone,
  }));
  const hashes = new Set(rows.map((r) => r.phoneHash));
  const own = phone ? gw.ctx.hasher.hash(phone) : null;
  // Only a number the gateway has something for: most accounts never came near WhatsApp.
  if (own && (gw.ctx.vault.get(own) || gw.ctx.consent.history(own).length)) hashes.add(own);
  return [userId, ...[...hashes].map((h) => `wa:${h}`)];
}

/** WhatsApp off: every yes the gateway holds for this account goes, and its link. No row is deleted but the link. */
async function takeOff(db: Deps["db"], gw: Gateway, userId: string, noticeVersion: string): Promise<boolean> {
  const known = (await refsOf(db, gw, userId)).map((ref) => gw.unregisterContact(ref, noticeVersion));
  return known.some(Boolean);
}

/**
 * Somebody writes to us, and the no they gave in the app has not reached the gateway yet. It does now, before
 * their message is read: a yes the gateway still held must not let them into a plan without being asked again.
 */
async function noFirst(db: Deps["db"], gw: Gateway, hash: string): Promise<void> {
  const digits = gw.ctx.vault.get(hash as never);
  if (!digits) return; // new to us: nothing is held
  const { updates, marketing } = await db.service(null, async (tx) => ({
    updates: await noOf(tx, hash, digits, "whatsapp_reminders"),
    marketing: await noOf(tx, hash, digits, "marketing"),
  }));
  if (updates && (gw.ctx.consent.has(hash as never, "wa_plan_updates") || gw.ctx.consent.has(hash as never, "wa_marketing"))) await takeOff(db, gw, updates.userId, updates.wordingVersion);
  else if (marketing) await marketingOff(db, gw, marketing.userId, marketing.wordingVersion);
}

/**
 * The gateway follows what the table says about a venue: on, off or paused by its page, staff or a change of owner. Read
 * inside the unit: a page may have changed since the unit was asked for. What it says while the unit runs, the save sees.
 */
async function followPage(db: Deps["db"], gw: Gateway, placeId: string): Promise<Record<string, unknown>> {
  const [o] = await db.service(null, (tx) => tx<{ number: string; how: keyof typeof HOW_TO_GATEWAY; recordedBy: string | null; evidenceRef: string; optedOutAt: Date | null; paused: boolean; name: string; phoneHash: string | null; offReason: string | null }[]>`
    select o.whatsapp_number as number, o.how, o.recorded_by, o.evidence_ref, o.opted_out_at, o.paused, p.name, o.phone_hash, o.off_reason
      from public.venue_messaging_optins o join public.places p on p.id = o.place_id
     where o.place_id = ${placeId} and o.channel = 'whatsapp'`);
  if (!o) return { skipped: "no opt-in row" };
  const known = gw.venueState(placeId);
  if (o.optedOutAt) {
    // Off by the venue page or a change of owner (the venue's own STOP the gateway already knows).
    if (known && o.offReason !== "stop") await gw.setVenueStatus({ venueId: placeId, optedOut: true });
    return { venue: "opted_out" };
  }
  // The row's hash is the number the venue confirmed; the number column must agree with it.
  const hash = o.phoneHash ?? gw.ctx.hasher.hash(o.number);
  if (gw.ctx.hasher.hash(o.number) !== hash) return { refused: "the row's number does not match its confirmed number" };
  const evidenceRef = o.evidenceRef === "none" ? undefined : o.evidenceRef;
  const input = { venueId: placeId, name: o.name, phone: o.number, method: HOW_TO_GATEWAY[o.how], recordedBy: o.recordedBy ?? "venue", ...(evidenceRef ? { evidenceRef } : {}) };
  // A number that sent STOP is never switched back on from a table row: only the venue's own
  // START does that (in the gateway). A claim or booking-number code does not.
  if (gw.ctx.optOut.has(hash)) {
    // The venue moves to the number in the row, as stopped: nothing more goes to a number it has left, and its page
    // does not say "on" when a START to our people number lifts the STOP.
    if (known?.phoneHash !== hash || known.optedIn || known.revokedBy !== "stop") await gw.registerStoppedVenue(input);
    await gw.setVenueStatus({ venueId: placeId, paused: o.paused });
    return { refused: "the venue sent STOP" };
  }
  if (!onAlready(gw, placeId, hash, evidenceRef)) {
    try {
      gw.registerVenueOptIn(input);
    } catch (e) {
      if (e instanceof RefusedError) return { refused: e.message };
      throw e;
    }
  }
  await gw.setVenueStatus({ venueId: placeId, paused: o.paused });
  return { venue: o.paused ? "paused" : "opted_in" };
}

/**
 * Is this yes of the venue the gateway's own already? After a start it has the row, but perhaps not yet the number, nor the
 * yes itself: then it was still to be carried out. A STOP since then would have marked the row (`pageFirst`), so it is no
 * STOP that is undone.
 */
function onAlready(gw: Gateway, placeId: string, hash: string, evidenceRef: string | undefined): boolean {
  const known = gw.venueState(placeId);
  return known !== undefined && known.optedIn && !known.revokedAt && known.phoneHash === hash && known.evidenceRef === evidenceRef
    && gw.ctx.vault.get(hash as never) !== undefined && gw.ctx.consent.has(hash as never, "venue_booking_requests");
}

/**
 * A number writes to us, and the page of a venue on it said something that the gateway has not heard of yet. It hears it
 * now, before the message is read, so what was said last counts: a START does not undo the page's off (or a change of
 * owner), and a STOP stops a venue that its page had just switched on. The job that waits for this finds it done. A
 * venue counts that has this number now, that the gateway still has on it, or that has a request open here.
 */
async function pageFirst(db: Deps["db"], gw: Gateway, hash: string): Promise<void> {
  const here = [...gw.ctx.venues.all().filter((v) => v.phoneHash === hash), ...gw.ctx.bookings.open().filter((b) => b.venueHash === hash)].map((v) => v.venueId);
  const rows = await db.service(null, (tx) => tx<{ placeId: string; on: boolean; phoneHash: string | null; evidenceRef: string }[]>`
    select place_id, opted_out_at is null as on, phone_hash, evidence_ref from public.venue_messaging_optins
     where channel = 'whatsapp' and (opted_out_at is null or off_reason in ('page', 'handover'))
       and (phone_hash = ${hash} or place_id::text = any(${here}::text[])) order by opted_out_at nulls last, place_id`);
  for (const r of rows) {
    // One that is as its page says is left alone: which venue speaks for a shared number stays as it was. Off is as the page
    // says only when no request is open any more: after a start the gateway has the off from the row, and its job still waits.
    const as = r.on ? onAlready(gw, r.placeId, r.phoneHash ?? hash, r.evidenceRef === "none" ? undefined : r.evidenceRef) && !gw.ctx.optOut.has((r.phoneHash ?? hash) as never) : gw.venueState(r.placeId)?.revokedBy === "page" && !gw.ctx.bookings.open().some((b) => b.venueId === r.placeId);
    if (!as) await followPage(db, gw, r.placeId);
  }
}

/**
 * A number whose account is gone was kept for a venue only (`forgetNumber`). The last venue on it is off now, no account
 * has it, and nobody who wrote to us by it since has a yes: it is forgotten. What was sent after we last heard of it
 * and still waits is not dropped for that.
 */
async function forgetVenueNumber(db: Deps["db"], gw: Gateway, hash: string): Promise<void> {
  const { vault, consent, venues, clock } = gw.ctx;
  const h = hash as never;
  const digits = vault.get(h);
  if (!digits || !consent.forgottenAt(h) || venues.all().some((v) => v.phoneHash === hash && v.optedIn) || consent.has(h, "wa_plan_updates") || consent.has(h, "wa_marketing")) return;
  if ((await db.service(null, (tx) => accountsBehind(tx, hash, digits))).length) return;
  await gw.forgetPerson(`wa:${hash}`, { stays: false, at: vault.lastSeen(h) ?? clock.now(), reason: NOTICE_VERSIONS.numberRemoved });
}

/**
 * The gateway forgets a number. The yes it holds ends with it, and the proof says why, but for a number that an
 * account that stays has: 12 silent months are no answer, and its page still says what the person said.
 */
async function forgetNumber(db: Deps["db"], gw: Gateway, hash: string, f: Pick<Forgetting, "name" | "why" | "at">): Promise<boolean> {
  const { vault, consent, hasher } = gw.ctx;
  const byAccount = f.name !== "forget_hash" || f.why === "account";
  // A yes is what this is about; without one no account needs to be looked for beyond what is linked.
  const yes = consent.has(hash as never, "wa_plan_updates") || consent.has(hash as never, "wa_marketing");
  const stays = await accountStays(db, hash, vault.get(hash as never), f.at, yes && !byAccount ? (p) => hasher.hash(p) : null);
  // A venue that takes booking requests keeps the number (gateway.forgetPerson).
  const kept = gw.ctx.venues.byPhone(hash as never)?.optedIn === true;
  const [digits, seen] = [vault.get(hash as never), vault.lastSeen(hash as never)];
  const done = await gw.forgetPerson(`wa:${hash}`, {
    stays,
    at: f.at,
    reason: byAccount ? NOTICE_VERSIONS.accountDeleted : f.why === "silent" ? NOTICE_VERSIONS.silent : NOTICE_VERSIONS.numberRemoved,
  });
  if (kept) {
    // Its row went with the account, so it is saved again: sealed anew, it counts as changed. After a restart the
    // gateway no longer has it, but the venue's own row does.
    const number = digits ?? (await venueNumber(db, gw, hash));
    if (number) vault.put(hash as never, number, seen ?? f.at);
  }
  return done;
}

/** The number of a venue that takes booking requests, from its own row. */
async function venueNumber(db: Deps["db"], gw: Gateway, hash: string): Promise<string | undefined> {
  const rows = await db.service(null, (tx) => tx<{ number: string }[]>`
    select whatsapp_number as number from public.venue_messaging_optins where channel = 'whatsapp' and phone_hash = ${hash} and opted_out_at is null`);
  return rows.map((r) => r.number.replace(/\D/g, "")).find((d) => gw.ctx.hasher.hash(d) === hash);
}

/**
 * A number writes to us, or is given to us, while a job is still to make the gateway forget it: its account is gone.
 * It is forgotten now, first, so nothing of the old account is left for the new start. Returns the jobs that this
 * did, for `forgotten` to close. A message older than the account's end (`at`) closes none: they run after it.
 */
async function forgetFirst(db: Deps["db"], gw: Gateway, hash: string, digits: string, at: Date): Promise<number[]> {
  const waiting = await db.service(null, (tx) => waitingForgets(tx, hash, digits));
  if (!waiting.length) return [];
  for (const f of waiting) await forgetNumber(db, gw, hash, f);
  // `forget` is about an account, which may have had another number too: it still runs, and finds nothing of this one.
  return waiting.filter((f) => f.name !== "forget" && at > f.at).map((f) => f.id);
}

async function forgotten(tx: Tx, ids: number[]): Promise<void> {
  if (ids.length) await tx`update public.jobs set state = 'cancelled', finished_at = now(), updated_at = now() where id = any(${ids}::bigint[]) and state = 'queued'`;
}

/** Takes back the gateway's marketing yes for this account's numbers, where it holds one. */
async function marketingOff(db: Deps["db"], gw: Gateway, userId: string, noticeVersion: string): Promise<boolean> {
  let withdrawn = false;
  for (const memberRef of await refsOf(db, gw, userId)) {
    const who = gw.ctx.contacts.resolve(memberRef);
    if (who && gw.ctx.consent.has(who, "wa_marketing")) withdrawn = gw.recordConsent({ memberRef, kind: "wa_marketing", granted: false, noticeVersion }) || withdrawn;
  }
  return withdrawn;
}

/** The person's answers now, not the ones a job was made for: jobs run late, and again. */
function whatsappAnswers(db: Deps["db"], userId: string): Promise<{ updates: boolean; marketing: boolean }> {
  return db.service(null, async (tx) => ({
    updates: (await readConsent(tx, userId, "whatsapp_reminders"))?.granted === true,
    marketing: (await readConsent(tx, userId, "marketing"))?.granted === true,
  }));
}

/** Links the number to the account, with these consents, in the gateway and in the table. */
async function linkNumber(db: Deps["db"], gw: Gateway, userId: string, phone: string, consent: ("wa_plan_updates" | "wa_marketing")[], noticeVersion: string): Promise<void> {
  const { waRef } = gw.registerContact({ memberRef: userId, phone, consent, noticeVersion });
  await db.service(null, (tx) => tx`
    insert into public.whatsapp_contacts (phone_hash, user_id, opted_out)
    values (${waRef.slice(3)}, ${userId}, exists (select 1 from public.whatsapp_optouts where phone_hash = ${waRef.slice(3)}))
    on conflict (phone_hash) do update set user_id = excluded.user_id, updated_at = now()`);
}

/** `since`: when the command was queued. */
export async function runCommand(deps: Deps, rt: WhatsappRuntime, cmd: WhatsappCommand, since = new Date()): Promise<Record<string, unknown>> {
  const db = deps.db;
  switch (cmd.name) {
    case "venue_optin":
      return rt.run(async (gw) => {
        const had = gw.venueState(cmd.placeId)?.phoneHash;
        const r = await followPage(db, gw, cmd.placeId);
        if (had) await forgetVenueNumber(db, gw, had);
        return r;
      });
    case "contact_on": {
      const [r] = await db.service(null, (tx) => tx<{ phone: string | null }[]>`select private.wa_user_phone(${cmd.userId}) as phone`);
      if (!r?.phone) return { skipped: "no number on the account" };
      let done: number[] = [];
      return rt.run(async (gw) => {
        // The answer now, not the one this job was made for: it may run again after a withdrawal.
        // A withdrawal from here on (DELETE /me/whatsapp, or the switch in Settings: recordConsent)
        // brings its own contact_off or marketing_off job, which runs after this unit.
        const now = await whatsappAnswers(db, cmd.userId);
        if (!now.updates) return { skipped: "the person withdrew" };
        done = await forgetFirst(db, gw, rt.hashOf(r.phone!), r.phone!.replace(/\D/g, ""), new Date());
        await linkNumber(db, gw, cmd.userId, r.phone!, cmd.marketing && now.marketing ? ["wa_plan_updates", "wa_marketing"] : ["wa_plan_updates"], cmd.noticeVersion);
        // Plan updates on, news and offers off: an earlier marketing yes goes too.
        if (!now.marketing) await marketingOff(db, gw, cmd.userId, cmd.noticeVersion);
        return { linked: true };
      }, (tx) => forgotten(tx, done));
    }
    case "contact_again": {
      const [r] = await db.service(null, (tx) => tx<{ phone: string | null }[]>`select private.wa_user_phone(${cmd.userId}) as phone`);
      if (!r?.phone) return { skipped: "no number on the account" };
      let done: number[] = [];
      return rt.run(async (gw) => {
        const now = await whatsappAnswers(db, cmd.userId);
        if (!now.updates) return { skipped: "WhatsApp updates are off" };
        done = await forgetFirst(db, gw, rt.hashOf(r.phone!), r.phone!.replace(/\D/g, ""), new Date());
        // Only what this person had on this number before, by the app's own switch. A yes in Settings, or
        // at web sign-in, does not link a number that was never linked.
        const { hasher, consent } = gw.ctx;
        const hash = hasher.hash(r.phone!);
        const [contact] = await db.service(null, (tx) => tx<{ userId: string | null }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${hash}`);
        const had = (kind: string) => consent.history(hash).some((c) => c.kind === kind && c.granted && c.source === "app_settings");
        // A number with no account beside it came in by a 1:1 plan: it is this account's own number.
        if (!contact || (contact.userId && contact.userId !== cmd.userId)) return { skipped: "the number was not linked before" };
        if (!contact.userId || !had("wa_plan_updates")) {
          // They came in by writing to us: the number gets back only the yes that a no in the app took from it, and no link.
          const back = (["wa_plan_updates", "wa_marketing"] as const).filter((k) => {
            const last = consent.latest(hash, k);
            return (k === "wa_plan_updates" || now.marketing) && last?.granted === false && last.source === "app_settings";
          });
          for (const kind of back) gw.recordConsent({ memberRef: `wa:${hash}`, kind, granted: true, noticeVersion: cmd.noticeVersion });
          return back.length ? { restored: back } : { skipped: "nothing was taken back in the app" };
        }
        const wanted = (["wa_plan_updates", "wa_marketing"] as const).filter((k) => (k === "wa_plan_updates" || now.marketing) && had(k) && !consent.has(hash, k));
        if (!wanted.length && gw.ctx.contacts.resolve(cmd.userId) === hash) return { skipped: "already on" };
        await linkNumber(db, gw, cmd.userId, r.phone!, wanted, cmd.noticeVersion);
        return { linked: true };
      }, (tx) => forgotten(tx, done));
    }
    case "contact_off":
      return rt.run(async (gw) => {
        // The answer now, as in contact_on: an old job must not unlink someone who has said yes since.
        const now = await whatsappAnswers(db, cmd.userId);
        if (!now.updates) {
          return { unlinked: await takeOff(db, gw, cmd.userId, cmd.noticeVersion) };
        }
        // News and offers may have been turned off with it, and not turned on again.
        if (!now.marketing) await marketingOff(db, gw, cmd.userId, cmd.noticeVersion);
        return { skipped: "the person turned it on again" };
      });
    case "marketing_off":
      return rt.run(async (gw) => {
        // As in contact_off: an old job must not take back a newer yes.
        if ((await whatsappAnswers(db, cmd.userId)).marketing) return { skipped: "the person turned it on again" };
        return { withdrawn: await marketingOff(db, gw, cmd.userId, cmd.noticeVersion) };
      });
    case "add_to_plan": {
      const [p] = await db.service(null, (tx) => tx<{ end: Date | null }[]>`
        select upper(coalesce(agreed_window, proposed_window)) as end from public.plans where id = ${cmd.planId}`);
      if (!p) return { skipped: "no such plan" };
      return rt.run(async (gw) => ({ added: gw.addToPlan(cmd.planId, cmd.userId, p.end ?? new Date(Date.now() + 86_400_000)) }));
    }
    case "plan_invite": {
      // Plan 03, section 5: templates only for a Plan the person created or joined.
      const [m] = await db.service(null, (tx) => tx`
        select 1 from public.plan_members where plan_id = ${cmd.planId} and user_id = ${cmd.userId} and join_approved and state <> 'out'`);
      if (!m) return { skipped: "not in this plan" };
      return rt.run(async (gw) => ({ result: summarise([await gw.sendPlanInvite(cmd.planId, cmd.userId)]) }));
    }
    case "vote_reminders":
      return rt.run(async (gw) => ({ result: summarise(await gw.sendVoteReminders(cmd.planId, cmd.requestId)) }));
    case "its_on": {
      const slot = await winnerSlot(deps, cmd.planId);
      if (!slot) return { skipped: "no decision" };
      return rt.run(async (gw) => ({ result: summarise(await gw.notifyItsOn(cmd.planId, slot.at)) }));
    }
    case "plan_reminder": {
      const slot = await winnerSlot(deps, cmd.planId);
      if (!slot) return { skipped: "no decision" };
      return rt.run(async (gw) => ({ result: summarise(await gw.sendPlanReminder(cmd.planId, slot.placeName, slot.at, slot.directions)) }));
    }
    case "booking_request": {
      // The approval is spent inside the unit of work, after the lease is held, so a hand-over
      // cannot spend it without the send. A retry of the same job finds it spent for this same
      // booking and goes on: the gateway sends a booking request at most once (its send key).
      return rt.run(async (gw) => {
        const gate = await db.service(null, async (tx) => {
          const d = await bookingDetails(tx, cmd.bookingId);
          if (!d || !d.organiserId || !d.planId || !d.windowStart || !d.windowEnd || !d.tableName) return { ok: false as const, reason: "incomplete booking" };
          // Before the tap is spent: while staff have paused booking, the venue or the city, nothing goes to a venue.
          if (anyPause(await pausesOn(tx, "booking", { placeId: d.placeId }))) return { ok: false as const, reason: "paused" };
          const details: BookingDetails = { placeId: d.placeId, requestedSlot: d.requestedSlot, windowStart: d.windowStart, windowEnd: d.windowEnd, partySize: d.partySize, tableName: d.tableName, notes: d.notes };
          // A retry of this same request: this job's own record says it spent the tap for this
          // booking, and nothing was saved since. Same organiser still, same details, within 30 minutes.
          const [mine] = await tx<{ ok: boolean; ageSeconds: number }[]>`
            select (s.value ->> 'bookingId') = ${cmd.bookingId}
                   and a.user_id = ${d.organiserId}
                   and a.details_hash = private.approval_hash(${tx.json(details as never)})
                   and not exists (select 1 from public.whatsapp_booking_threads t where t.booking_ref = ${cmd.bookingId})
                   and a.used_at > now() - interval '30 minutes' as ok,
                   extract(epoch from now() - a.created_at)::int as age_seconds
              from public.whatsapp_state s join public.user_approvals a on a.id = (s.key)::uuid
             where s.kind = 'approvalUse' and s.key = ${cmd.approvalId}`;
          if (mine?.ok) {
            if (!(await mayApprove(tx, d.organiserId, "bookings", cmd.bookingId))) return { ok: false as const, reason: "refused" };
            return { ok: true as const, d, ageSeconds: mine.ageSeconds };
          }
          const g = await useApproval(tx, { approvalId: cmd.approvalId, userId: d.organiserId, action: "booking_send", targetTable: "bookings", targetId: cmd.bookingId, details });
          if (!g.ok) return { ok: false as const, reason: g.reason };
          await tx`insert into public.whatsapp_state (kind, key, value) values ('approvalUse', ${cmd.approvalId}, ${tx.json({ bookingId: cmd.bookingId })})
                   on conflict (kind, key) do nothing`;
          const [age] = await tx<{ ageSeconds: number }[]>`select extract(epoch from now() - created_at)::int as age_seconds from public.user_approvals where id = ${cmd.approvalId}::uuid`;
          return { ok: true as const, d, ageSeconds: age?.ageSeconds ?? 0 };
        });
        if (!gate.ok) return { refused: gate.reason };
        const d = gate.d;
        const result = await gw.requestBooking({
          bookingId: cmd.bookingId,
          planId: d.planId!,
          venueId: d.placeId,
          placeName: d.placeName,
          ...(d.publicPhone ? { venuePublicPhone: d.publicPhone } : {}),
          partySize: d.partySize,
          slot: new Date(d.requestedSlot),
          windowStart: new Date(d.windowStart!),
          windowEnd: new Date(d.windowEnd!),
          guestFirstName: d.tableName!,
          organiserRef: d.organiserId!,
          // When the organiser tapped, on the gateway's clock (the gateway refuses a tap older than 15 minutes).
          // Ages are measured on the database's clock, then placed on the gateway's.
          approvedAt: new Date(gw.ctx.clock.now().getTime() - Math.max(0, gate.ageSeconds) * 1000),
        });
        return { route: result.route, ...("reason" in result ? { reason: result.reason } : {}), approvalId: cmd.approvalId };
      }, async (tx, r) => {
        // Every send to a venue is in the audit log with the approval it used (plan/01 6.4).
        if ("route" in r) await tx`select private.log('whatsapp.booking_request', 'bookings', ${cmd.bookingId}, ${tx.json({ route: r.route, approvalId: cmd.approvalId } as never)})`;
      });
    }
    case "notify": {
      const [n] = await db.service(null, (tx) => tx<{ userId: string; type: string; payload: Record<string, unknown> | null; state: string }[]>`
        select user_id, type, payload, state from public.notifications where id = ${cmd.notificationId}`);
      // Already recorded (a repeated job), or the drain gave up on it: nothing to send.
      if (!n || n.state !== "whatsapp_queued") return { skipped: n ? `notification is ${n.state}` : "no such notification" };
      const conf = await db.service(null, (tx) => tx<{ key: string; value: Record<string, unknown> }[]>`
        select key, value from public.app_config where scope = 'global' and key in ('notify.limits', 'notify.schedule', 'notify.thursday_whatsapp')`);
      const value = (key: string) => conf.find((c) => c.key === key)?.value as never;
      const cfg = configFrom(value("notify.limits"), value("notify.schedule"), value("notify.thursday_whatsapp"));
      const maxAttempts = cfg.maxAttempts;
      const notice = await noticeFor(deps, n.type, n.payload ?? {}, cmd.notificationId, n.userId);
      if ("refused" in notice) {
        const outcome = await db.service(null, (tx) =>
          recordWhatsAppOutcome(tx, cmd.notificationId, { ok: false, reason: "error", retryable: false }, { maxAttempts, detail: notice.refused }));
        return { refused: notice.refused, outcome };
      }
      // A web guest who joined on WhatsApp is known to the gateway by their number ("wa:<hash>"),
      // an app member by the account they linked; services/notify only knows the account.
      const hashes = await db.service(null, (tx) => tx<{ phoneHash: string }[]>`
        select phone_hash from public.whatsapp_contacts where user_id = ${n.userId}
         order by last_inbound_at desc nulls last limit 1`);
      let outcome = "skipped";
      let at = new Date();
      const r = await rt.run(
        async (gw) => {
          const ref = !gw.ctx.contacts.resolve(n.userId) && hashes[0] ? `wa:${hashes[0].phoneHash}` : n.userId;
          at = gw.ctx.clock.now(); // the gateway's clock, as services/notify uses its own
          const [row] = await db.service(null, (tx) => tx<Row[]>`
            select id, user_id, type, payload, state, channel, class, attempts, created_at, deliver_after, claimed_at, dedupe_key
              from public.notifications where id = ${cmd.notificationId} and state = 'whatsapp_queued'`);
          // Answered by another worker while this one waited for its turn: a held message is not sent by it either.
          if (!row) return { gone: true as const };
          const back = await db.service(null, (tx) => heldByQuiet(tx, row, gw.noticeKey(ref, notice), at, cfg));
          if (back) return { back };
          const res = await gw.notifyMember(ref, notice);
          at = gw.ctx.clock.now();
          return res;
        },
        async (tx, res) => {
          if ("gone" in res) return;
          if ("back" in res) {
            outcome = await handBackToNotifier(tx, cmd.notificationId, res.back, at);
            return;
          }
          // Saved with the gateway's own state, so the row and the gateway agree after any crash.
          const a = asNotifyResult(res.result);
          outcome = await recordWhatsAppOutcome(tx, cmd.notificationId, a.result, { now: at, maxAttempts, ...(a.detail ? { detail: a.detail } : {}) });
        },
      );
      if ("gone" in r) return { skipped: "no longer waiting" };
      return "back" in r ? { held: r.back, outcome } : { result: summarise([r]), outcome };
    }
    case "people_command": {
      const hashes = await db.service(null, (tx) => tx<{ phoneHash: string }[]>`
        select phone_hash from public.whatsapp_contacts where user_id = ${cmd.userId}
        union select phone_hash from public.whatsapp_member_links where member_ref = ${cmd.userId}`);
      return rt.run(async (gw) => {
        const plan = gw.people.store.get(cmd.planId);
        const by = plan && hashes.map((h) => h.phoneHash).find((h) => h === plan.organiser);
        // Not this account's plan: the same answer as no such plan, so a plan id tells a stranger nothing.
        if (!plan || !by) return { ok: false, reason: "unknown_plan" };
        const action = cmd.action === "lock" ? { kind: "lock_now" as const } : cmd.action === "walk_in" ? { kind: "walk_in" as const } : cmd.action === "book" ? { kind: "book" as const } : { kind: "cancel" as const };
        return gw.people.organiserCommand(cmd.planId, by as never, action);
      });
    }
    case "counter_decision":
      if (cmd.answer === "accept" && (await db.service(null, async (tx) => {
        const [b] = await tx<{ placeId: string }[]>`select place_id from public.bookings where id::text = ${cmd.bookingId}`;
        return anyPause(await pausesOn(tx, "booking", b ? { placeId: b.placeId } : {}));
      }))) return { refused: "paused" };
      return rt.run(async (gw) => ({ result: await gw.counterDecision({ bookingId: cmd.bookingId, memberRef: cmd.userId, answer: cmd.answer, offered: new Date(cmd.offered) }) }));
    case "forget_hash":
      return rt.run(async (gw) => {
        // The number wrote to us again after the row was deleted: it is a new contact, keep it.
        const seen = gw.ctx.vault.lastSeen(cmd.phoneHash as never);
        if (cmd.at && seen && seen.getTime() > new Date(cmd.at).getTime()) return { skipped: "came back" };
        return { forgotten: await forgetNumber(db, gw, cmd.phoneHash, { name: cmd.name, why: cmd.why ?? null, at: cmd.at ? new Date(cmd.at) : gw.ctx.clock.now() }) };
      });
    case "forget_number":
      return rt.run(async (gw) => {
        const digits = gw.ctx.vault.entries().flatMap(({ hash }) => gw.ctx.vault.get(hash) ?? []);
        const [own] = await db.service(null, (tx) => tx<{ digits: string }[]>`
          select d as digits from unnest(${digits}::text[]) d where private.contact_hash('+' || d) = ${cmd.contactHash} limit 1`);
        if (!own) return { skipped: "not on WhatsApp" };
        const hash = rt.hashOf(own.digits) as never;
        const seen = gw.ctx.vault.lastSeen(hash);
        if (seen && seen > new Date(cmd.at)) return { skipped: "came back" };
        return { forgotten: await forgetNumber(db, gw, hash, { name: cmd.name, why: null, at: new Date(cmd.at) }) };
      });
    case "forget": {
      const hashes = await db.service(null, (tx) => tx<{ phoneHash: string }[]>`
        select phone_hash from public.whatsapp_contacts where user_id = ${cmd.userId}
        union select phone_hash from public.whatsapp_member_links where member_ref = ${cmd.userId}`);
      return rt.run(async (gw) => {
        const linked = gw.ctx.contacts.resolve(cmd.userId);
        const own = new Set([...(linked ? [linked as string] : []), ...hashes.map((h) => h.phoneHash)]);
        for (const h of own) await forgetNumber(db, gw, h, { name: cmd.name, why: null, at: since });
        return { forgotten: own.size };
      });
    }
  }
}

/**
 * A handed-over message picked up in quiet hours (the city's or the person's own): why services/notify
 * would not send it now, or null when it may go. The worker may have been down or behind since the hand-over.
 * By services/notify's own rules, so what may go at any hour still goes (close to tonight's Plan,
 * account messages). Outside quiet hours the decision made at the hand-over stands.
 */
async function heldByQuiet(tx: Tx, row: Row, sendKey: string | null, now: Date, cfg: NotifyConfig): Promise<string | null> {
  const def = typeDef(row.type);
  if (!def) return null;
  const { facts } = await loadFacts(tx, row, def, now);
  const own = def.switchable ? facts.prefs.type : null;
  if (!inQuiet(now, facts.tz, [cfg.quiet, facts.prefs.all?.quiet, own?.quiet].filter((q) => q != null))) return null;
  const d = decide(facts, cfg);
  // The limits were looked at when it was handed over, and it holds its place in them since.
  if (d.action === "send" || (d.action === "suppress" && d.reason === "limit")) return null;
  // It went out already, or may have (a crash before the save, or the Plan-wide send): the gateway sends
  // nothing for it, and says so. Given back, it could go a second time by push.
  if (sendKey && (await tx`select 1 from public.whatsapp_send_keys where key = ${sendKey}`).length) return null;
  return d.why;
}

/** Puts a message back in services/notify's queue, which decides again: wait, drop it, or another way. Nothing was tried, so no try is used up. */
async function handBackToNotifier(tx: Tx, notificationId: string, why: string, now: Date): Promise<string> {
  const n = await tx`
    update public.notifications
       set state = 'queued', deliver_after = ${now}, claimed_at = null, attempts = greatest(attempts - 1, 0), last_error = ${why.slice(0, 300)}, updated_at = ${now}
     where id = ${notificationId} and state = 'whatsapp_queued'`;
  return n.count ? "held" : "skipped";
}

/** The agreed time and the winning place of a locked Plan, with a directions link. */
async function winnerSlot(deps: Deps, planId: string): Promise<{ at: Date; placeName: string; directions: string } | null> {
  const [r] = await deps.db.service(null, (tx) => tx<{ at: Date | null; placeName: string | null; lat: number | null; lng: number | null; startsAt: Date | null }[]>`
    select lower(${toldWindow(tx, "p")}) as at, coalesce(pl.name, e.title, ac.title) as place_name,
           extensions.st_y(coalesce(pl.location, epl.location, ac.point)::extensions.geometry) as lat,
           extensions.st_x(coalesce(pl.location, epl.location, ac.point)::extensions.geometry) as lng, e.starts_at
      from public.plans p
      join lateral (select winning_pitch_id from public.plan_results r where r.plan_id = p.id order by r.created_at desc limit 1) r on true
      join public.pitches x on x.id = r.winning_pitch_id
      left join public.places pl on pl.id = x.place_id
      left join public.events e on e.id = x.event_id
      left join public.places epl on epl.id = e.place_id
      left join public.activities ac on ac.id = x.activity_id and private.activity_is_listed(ac.id)
     where p.id = ${planId}`);
  if (!r || !r.placeName) return null;
  const at = r.startsAt ?? r.at;
  if (!at) return null;
  const directions = r.lat !== null && r.lng !== null ? `https://maps.google.com/?q=${r.lat.toFixed(5)},${r.lng.toFixed(5)}` : "https://maps.google.com/";
  return { at: new Date(at), placeName: r.placeName, directions };
}

/**
 * One line per person, for the caller's push fallback: `memberRef` (an account ID, or "wa:..." for a
 * WhatsApp-only guest) and whether WhatsApp reached them. A message already sent under the same key
 * (a retried job) counts as reached.
 */
function summarise(results: Array<{ memberRef: string; result: SendResult | { ok: false; reason: string } }>) {
  return results.map((r) => {
    const reached = "attempts" in r.result ? Boolean(sentMessageId(r.result)) : r.result.ok;
    return { memberRef: r.memberRef, ok: reached, ...(reached || r.result.ok ? {} : { reason: (r.result as { reason: string }).reason }) };
  });
}

/** Webhook event bodies are stored with dates as strings. */
function revive(raw: Record<string, unknown>): InboundEvent {
  return { ...raw, at: new Date(String(raw.at)) } as InboundEvent;
}

function unseal(rt: WhatsappRuntime, eventKey: string, sealed: Buffer): InboundEvent {
  return revive(JSON.parse(open(rt.cfg.gateway.contactVaultKey, eventKey, sealed)) as Record<string, unknown>);
}

/** How long to wait for an earlier message whose job is marked running (its worker died; the queue frees it after 10 minutes). */
const RUNNING_WAIT_MS = 30_000;

/**
 * Messages from the same number that came before this one and are still to be handled, with when their
 * job is next due. A message whose job failed for good, or whose body the sweep cleared (2 days), does not count,
 * but for a STOP: its job says whose it is, and is never dropped (`ev` is null then).
 */
async function earlierFromSender(deps: Deps, rt: WhatsappRuntime, gw: Gateway, id: number, ev: InboundEvent): Promise<{ id: number; ev: InboundEvent | null; dueAt: Date }[]> {
  if (ev.kind !== "message") return []; // delivery statuses may come in any order (StatusTracker)
  const rows = await deps.db.service(null, (tx) => tx<{ id: number; eventKey: string; sealed: Buffer | null; state: string; runAt: Date; stop: string | null }[]>`
    select i.id, i.event_key, i.sealed, j.state, j.run_at, j.stop
      from public.whatsapp_inbound i
      join lateral (select state, run_at, payload ->> 'stop' as stop from public.jobs where kind = 'whatsapp.inbound' and state in ('queued', 'running')
                       and payload ->> 'inboundId' = i.id::text order by id desc limit 1) j on true
     where i.id < ${id} and i.kind = 'message' and i.handled_at is null
       and (j.stop is not null or (i.received_at > now() - interval '2 days' and i.sealed is not null))
     order by i.id`);
  const sender = gw.ctx.hasher.hash(ev.from);
  return rows.flatMap((r) => {
    let x: InboundEvent | null = null;
    if (r.stop === null) {
      try {
        x = unseal(rt, r.eventKey, r.sealed!);
      } catch {
        return []; // unreadable: its own job reports it, and it must not hold up anyone
      }
      if (x.kind !== "message" || gw.ctx.hasher.hash(x.from) !== sender) return [];
    } else if (r.stop !== sender) return [];
    // One millisecond after the earlier job (its time has microseconds), so the queue takes that one first.
    const dueAt = r.state === "running" ? new Date(Date.now() + RUNNING_WAIT_MS) : new Date(new Date(r.runAt).getTime() + 1);
    return [{ id: r.id, ev: x, dueAt }];
  });
}

/** The scope guard's intent, as the class B08's whatsapp_messages stores (plan/03 section 5). */
function intentClass(ev: InboundEvent): string | null {
  if (ev.kind !== "message") return null;
  const k = classify(ev.content).kind;
  if (k === "join" || k === "vote_word" || k === "cant_make_it" || k === "running_late") return "plan";
  if (k === "tap") return "vote";
  if (k === "poster" || k === "not_a_photo") return "poster";
  if (k === "find") return "find";
  if (k === "help" || k === "stop" || k === "start") return "help";
  if (k === "claim") return "booking";
  return "other";
}

/**
 * Puts a job this worker took back in the queue without spending one of its tries. The copy goes in
 * and the original ends in one statement, so a crash leaves one of them, never both. If someone else
 * took the job over meanwhile (this worker was too slow), nothing changes. An alarm the job raised goes
 * with the copy, so it is not raised again.
 */
async function putBack(deps: Deps, job: Job, runAt: Date | null = null): Promise<void> {
  await deps.db.service(null, (tx) => tx`
    with taken as (
      update public.jobs set state = 'done', result = '{"handedBack":true}'::jsonb, finished_at = now(), locked_by = null, updated_at = now()
       where id = ${job.id} and state = 'running' and attempts = ${job.attempts}
      returning kind, payload, run_at, priority, max_attempts)
    insert into public.jobs (kind, payload, run_at, priority, max_attempts, result)
    select kind, payload, coalesce(${runAt}::timestamptz, run_at), priority, max_attempts,
           (select '{"alarm": true}'::jsonb from public.jobs where id = ${job.id} and result ->> 'alarm' = 'true') from taken`);
}

/**
 * The lease moved while this job waited or ran (another worker holds the gateway now): put the
 * same job back at once, without spending one of its tries, so a STOP or a vote is never lost to
 * a hand-over. Nothing of the unit was saved (the save checks the lease).
 */
function handBack(handler: JobHandler): JobHandler {
  return async (deps, job) => {
    try {
      return await handler(deps, job);
    } catch (e) {
      if (!(e instanceof NotLeader) && !(e instanceof LostLease)) throw e;
      // The copy keeps the job's place in the queue (priority and time), so one person's events stay in order.
      await putBack(deps, job);
      return { handedBack: true };
    }
  };
}

/** The WhatsApp worker's jobs. Register these on a Worker of their own (see worker-main.ts). */
export function whatsappJobHandlers(rt: WhatsappRuntime): Record<string, JobHandler> {
  const h = rawHandlers(rt);
  return Object.fromEntries(Object.entries(h).map(([k, fn]) => [k, handBack(fn)]));
}

/**
 * Runs the WhatsApp worker: jobs only while this process holds the lease, the lease renewed during
 * long work, and the minute tick and hourly sweep queued. Returns a stop function.
 */
export function startWhatsappWorker(deps: Deps, rt: WhatsappRuntime, worker: { tick(max?: number): Promise<{ jobs: unknown[] }> }): () => Promise<void> {
  let running = true;
  let timer: NodeJS.Timeout | null = null;
  let lastSweep = 0;
  let lastTimers = 0;
  let pass: Promise<void> = Promise.resolve();
  const loop = () => {
    pass = onePass();
  };
  const onePass = async () => {
    if (!running) return;
    let busy = false;
    try {
      if (await rt.hold()) {
        if (Date.now() - lastTimers >= 60_000) {
          await wakeWhatsappJobs(deps); // what came in for this worker while WhatsApp was off
          const sweep = Date.now() - lastSweep >= 3600_000;
          await queueTimers(deps, { sweep });
          lastTimers = Date.now();
          if (sweep) lastSweep = Date.now();
        }
        // Small batches, so a stop waits for little.
        busy = (await worker.tick(5)).jobs.length > 0;
      }
    } catch (e) {
      deps.log.error("whatsapp worker pass failed", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    }
    if (running) timer = setTimeout(loop, busy ? 0 : deps.config.workerPollMs);
  };
  const renew = setInterval(() => void rt.renew().catch(() => {}), Math.max(3000, (rt.cfg.leaseSeconds * 1000) / 3));
  loop();
  return async () => {
    // Finish the work in flight (its save and its sends), then hand the lease over at once.
    running = false;
    if (timer) clearTimeout(timer);
    await pass.catch(() => {});
    clearInterval(renew);
    await rt.stop();
  };
}

/** The STARTs still waiting that this STOP ends: sent before it. */
const overtaken = (gw: Gateway, stop: InboundEvent, earlier: { id: number; ev: InboundEvent | null }[]): number[] =>
  earlier.filter((x) => x.ev && gw.asksToStart(x.ev) && sentNoEarlier(stop.at, x.ev.at)).map((x) => x.id);

/** One event that came in, handled in its turn. */
async function handleMessage(deps: Deps, rt: WhatsappRuntime, job: Job, id: number, ev: InboundEvent): Promise<Record<string, unknown>> {
  let done: number[] = [];
  const r = await rt.run<{ waitUntil: Date } | { handled: boolean; overtaken: number[] }>(
    async (gw) => {
      // One person's messages are handled in the order they came. An earlier one that waits for its
      // retry holds up the later ones, except a STOP: that works at once, and an earlier START still
      // waiting is dropped, so its retry cannot lift the STOP that came after it. A START the person sent
      // after this STOP (delivered in the wrong order) is their last word: it keeps its turn.
      const earlier = await earlierFromSender(deps, rt, gw, id, ev);
      const stop = gw.asksToStop(ev);
      if (earlier.length && !stop) return { waitUntil: new Date(Math.max(...earlier.map((x) => x.dueAt.getTime()))) };
      if (ev.kind === "message" && gw.lineOf(ev.phoneNumberId)) {
        const hash = gw.ctx.hasher.hash(ev.from);
        const digits = ev.from.replace(/\D/g, "");
        done = await forgetFirst(deps.db, gw, hash, digits, ev.at);
        await pageFirst(deps.db, gw, hash);
        if (gw.sentBeforeForgotten(ev, await deps.db.service(null, (tx) => lastForgotten(tx, hash, digits)))) {
          // It is about what is gone. Only a STOP still counts, and it brings no number back, so nobody is answered.
          if (!stop) return { handled: false, overtaken: [] };
          await gw.stopNumber(hash, ev.at);
          return { handled: true, overtaken: overtaken(gw, ev, earlier) };
        }
        await noFirst(deps.db, gw, hash);
      }
      return { handled: await gw.handleEvent(ev), overtaken: stop ? overtaken(gw, ev, earlier) : [] };
    },
    async (tx, r) => {
      if ("waitUntil" in r) return;
      await forgotten(tx, done);
      await tx`update public.whatsapp_inbound set handled_at = now(), outcome = ${r.handled ? "handled" : "ignored"}, sealed = null, updated_at = now()
                where id = ${id}`;
      if (r.overtaken.length) {
        await tx`update public.whatsapp_inbound set handled_at = now(), outcome = 'ignored', sealed = null, updated_at = now()
                  where id = any(${r.overtaken}::bigint[]) and handled_at is null`;
      }
      if (ev.kind === "message") {
        const hash = rt.gateway!.ctx.hasher.hash(ev.from);
        await tx`insert into public.whatsapp_messages (wa_message_id, direction, contact_id, intent_class, line)
                 values (${ev.messageId}, 'inbound', (select id from public.whatsapp_contacts where phone_hash = ${hash}), ${intentClass(ev)},
                         ${rt.gateway!.lineOf(ev.phoneNumberId)})
                 on conflict (wa_message_id) do nothing`;
      }
    },
    ev.kind === "message" ? { hash: rt.hashOf(ev.from), at: ev.at } : null,
  );
  if ("waitUntil" in r) {
    await putBack(deps, job, r.waitUntil);
    return { waiting: "an earlier message from the same person" };
  }
  return { handled: r.handled };
}

function rawHandlers(rt: WhatsappRuntime): Record<string, JobHandler> {
  return {
    "whatsapp.inbound": async (deps: Deps, job: Job) => {
      const id = Number(job.payload.inboundId);
      const [row] = await deps.db.service(null, (tx) => tx<{ eventKey: string; sealed: Buffer | null; handledAt: Date | null }[]>`
        select event_key, sealed, handled_at from public.whatsapp_inbound where id = ${id}`);
      if (row?.handledAt) return { skipped: true };
      const { stop: stopped, stopAt } = job.payload as { stop?: string; stopAt?: string };
      let ev: InboundEvent | null = null;
      try {
        if (row?.sealed) ev = unseal(rt, row.eventKey, row.sealed);
      } catch (e) {
        if (!stopped) throw e;
      }
      if (!ev) {
        if (!stopped) return { skipped: true };
        // A STOP that waited so long that its words are gone (2 days). It still holds: the job says whose it is.
        await rt.run(async (gw) => {
          await pageFirst(deps.db, gw, stopped);
          await gw.stopNumber(stopped as never, new Date(stopAt!));
        }, async (tx) => {
          await tx`update public.whatsapp_inbound set handled_at = now(), outcome = 'handled', sealed = null, updated_at = now() where id = ${id}`;
        });
        return { handled: true };
      }
      return await handleMessage(deps, rt, job, id, ev);
    },
    "whatsapp.command": async (deps: Deps, job: Job) => {
      const [j] = await deps.db.service(null, (tx) => tx<{ createdAt: Date }[]>`select created_at from public.jobs where id = ${job.id}`);
      return runCommand(deps, rt, job.payload as unknown as WhatsappCommand, j ? new Date(j.createdAt) : undefined);
    },
    "whatsapp.tick": async () => {
      await rt.run((gw) => gw.tick());
      return { ok: true };
    },
    "whatsapp.sweep": async (deps: Deps) => {
      const [r] = await deps.db.service(null, (tx) => tx<{ report: Record<string, number> }[]>`select private.wa_retention_sweep() as report`);
      if (r && r.report.staleClaims) deps.log.warn("whatsapp send keys left claimed", { count: r.report.staleClaims });
      return r?.report ?? {};
    },
  };
}

/** Queues the WhatsApp worker's timers (each at most once in the queue). */
export async function queueTimers(deps: Deps, opts: { sweep: boolean }): Promise<void> {
  await deps.db.service(null, async (tx) => {
    await enqueue(tx, "whatsapp.tick", {}, { dedupeKey: "whatsapp.tick", priority: 3, maxAttempts: 3 });
    if (opts.sweep) await enqueue(tx, "whatsapp.sweep", {}, { dedupeKey: "whatsapp.sweep", maxAttempts: 3 });
  });
}
