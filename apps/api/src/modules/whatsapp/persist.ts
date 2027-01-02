import type { Tx } from "../../lib/db";
import { lockConsent } from "../consents/switch";
import { enqueueWhatsapp } from "./enqueue";
import { accountsBehind, noOf, type Said, saidBefore } from "./person";
import { claimOf, codeSaysYes, holdCodes } from "./waits";
import { type Change, emptySnapshot, type Snapshot, type SnapshotKind } from "./lib";

/**
 * The gateway's rows in the database (migration b22_01). `loadSnapshot` reads everything the
 * gateway remembers; `writeChanges` writes the rows a unit of work changed. The mapping per kind:
 *
 * | Snapshot kind | Table |
 * | --- | --- |
 * | contact | whatsapp_contacts (sealed number, last seen, windows) |
 * | optout | whatsapp_optouts, and whatsapp_contacts.opted_out |
 * | consent | whatsapp_consent_log (and a row in consents for a linked account, for WhatsApp replies) |
 * | link | whatsapp_member_links |
 * | thread | whatsapp_plan_threads |
 * | venue | venue_messaging_optins |
 * | booking | whatsapp_booking_threads |
 * | status, charge | whatsapp_messages (delivery and cost columns) |
 * | the rest | whatsapp_state (kind, key, value) |
 */

const KV_KINDS = ["threadOut", "planEnd", "lastPlan", "consentGone", "pendingPoster", "serviceMonth", "alert", "posterCount"] as const;
type KvKind = (typeof KV_KINDS)[number];
const isKv = (k: SnapshotKind): k is KvKind => (KV_KINDS as readonly string[]).includes(k);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoOf = (d: Date | string | null | undefined): string | undefined => (d ? new Date(d).toISOString() : undefined);
const b64 = (b: Buffer | Uint8Array) => Buffer.from(b).toString("base64");

/** Gateway opt-in methods and the database's words for them. */
const HOW_TO_DB: Record<string, string> = { venue_claim_flow: "claim_flow", whatsapp_reply: "inbound_message", phone_call: "recorded_call", email: "recorded_email" };
const HOW_FROM_DB: Record<string, string> = Object.fromEntries(Object.entries(HOW_TO_DB).map(([a, b]) => [b, a]));

/** Delivery statuses the B08 column accepts; the full history is in `delivery`. */
const DB_STATUS = new Set(["sent", "delivered", "read", "failed"]);

export async function loadSnapshot(tx: Tx): Promise<Snapshot> {
  const s = emptySnapshot();

  for (const r of await tx<{ phoneHash: string; phoneEnc: Buffer; lastSeenAt: Date; windows: Record<string, string> }[]>`
    select phone_hash, phone_enc, last_seen_at, windows from public.whatsapp_contacts where phone_enc is not null`) {
    s.contact.set(r.phoneHash, { sealed: b64(r.phoneEnc), lastSeen: isoOf(r.lastSeenAt) ?? new Date(0).toISOString(), windows: r.windows ?? {} });
  }
  for (const r of await tx<{ phoneHash: string; since: Date }[]>`select phone_hash, since from public.whatsapp_optouts`) {
    s.optout.set(r.phoneHash, { since: isoOf(r.since) });
  }
  for (const r of await tx<{ id: string; phoneHash: string; kind: string; granted: boolean; source: string; noticeVersion: string; at: Date; recordedBy: string | null; evidenceRef: string | null }[]>`
    select id, phone_hash, kind, granted, source, notice_version, at, recorded_by, evidence_ref from public.whatsapp_consent_log order by seq`) {
    s.consent.set(
      r.id,
      compactRow({ subject: r.phoneHash, kind: r.kind, granted: r.granted, source: r.source, noticeVersion: r.noticeVersion, at: isoOf(r.at), recordedBy: r.recordedBy ?? undefined, evidenceRef: r.evidenceRef ?? undefined }),
    );
  }
  for (const r of await tx<{ memberRef: string; phoneHash: string }[]>`select member_ref, phone_hash from public.whatsapp_member_links`) {
    s.link.set(r.memberRef, { hash: r.phoneHash });
  }
  for (const r of await tx<{ planRef: string; phoneHash: string; addedAt: Date }[]>`select plan_ref, phone_hash, added_at from public.whatsapp_plan_threads`) {
    s.thread.set(`${r.planRef}|${r.phoneHash}`, { at: isoOf(r.addedAt) });
  }
  for (const r of await tx<{ placeId: string; name: string | null; phoneHash: string | null; how: string; optedInAt: Date; recordedBy: string | null; evidenceRef: string; optedOutAt: Date | null; paused: boolean; offReason: string | null }[]>`
    select o.place_id, p.name, o.phone_hash, o.how, o.opted_in_at, o.recorded_by, o.evidence_ref, o.opted_out_at, o.paused, o.off_reason
      from public.venue_messaging_optins o left join public.places p on p.id = o.place_id
     where o.channel = 'whatsapp' and o.phone_hash is not null`) {
    s.venue.set(
      r.placeId,
      compactRow({
        venueId: r.placeId,
        name: r.name ?? "the venue",
        phoneHash: r.phoneHash,
        optedIn: r.optedOutAt === null,
        method: HOW_FROM_DB[r.how] ?? "venue_claim_flow",
        recordedAt: isoOf(r.optedInAt),
        recordedBy: r.recordedBy ?? "unknown",
        evidenceRef: r.evidenceRef === "none" ? undefined : r.evidenceRef,
        revokedAt: isoOf(r.optedOutAt),
        paused: r.paused || undefined,
        revokedBy: r.optedOutAt ? (r.offReason === "stop" ? "stop" : r.offReason ? "page" : undefined) : undefined,
      }),
    );
  }
  for (const r of await tx<{ bookingRef: string; data: Record<string, unknown> }[]>`select booking_ref, data from public.whatsapp_booking_threads`) {
    s.booking.set(r.bookingRef, r.data);
  }
  for (const r of await tx<{ waMessageId: string; delivery: Record<string, unknown> }[]>`
    select wa_message_id, delivery from public.whatsapp_messages where direction = 'outbound' and delivery is not null`) {
    s.status.set(r.waMessageId, r.delivery);
  }
  for (const r of await tx<{ waMessageId: string; chargeDay: Date | string; category: string; costMicroUsd: number; settled: string | null }[]>`
    select wa_message_id, to_char(charge_day, 'YYYY-MM-DD') as charge_day, category, cost_micro_usd, settled
      from public.whatsapp_messages where direction = 'outbound' and charge_day is not null`) {
    const row: Record<string, unknown> = { day: String(r.chargeDay), category: r.category, estimateUsd: r.costMicroUsd / 1e6 };
    if (r.settled) row.settled = r.settled;
    s.charge.set(r.waMessageId, row);
  }
  for (const r of await tx<{ kind: KvKind; key: string; value: unknown }[]>`
    select kind, key, value from public.whatsapp_state where kind = any(${KV_KINDS as unknown as string[]})`) {
    s[r.kind].set(r.key, r.value);
  }
  return s;
}

function compactRow(o: Record<string, unknown>): Record<string, unknown> {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

export interface WriteContext {
  /** The plain number for a hash, from the gateway's vault (a venue row needs it). */
  phoneOf(hash: string): string | undefined;
  /** The number (hash) a venue had when the gateway last loaded or saved it. */
  venueHashBefore(placeId: string): string | undefined;
  /** The message this unit of work handles, if any: a yes in it may be older than a no in the app. */
  said?: Said | null;
  /** Rows the gateway keeps that this database refuses (for example a venue id that is not a place). */
  skipped: string[];
}

/** Writes one unit of work's changes. Runs inside the caller's transaction (after its lease check). */
export async function writeChanges(tx: Tx, changes: Change[], w: WriteContext): Promise<void> {
  // Contacts first: messages and links look them up.
  const order: SnapshotKind[] = ["contact", "optout", "consentGone", "consent", "link", "thread", "threadOut", "planEnd", "lastPlan", "venue", "booking", "pendingPoster", "status", "charge", "serviceMonth", "alert", "posterCount"];
  const sorted = [...changes].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const c of sorted) await writeOne(tx, c, w);
}

async function writeOne(tx: Tx, c: Change, w: WriteContext): Promise<void> {
  const v = c.value as Record<string, unknown> | null;
  if (isKv(c.kind)) {
    if (v === null) await tx`delete from public.whatsapp_state where kind = ${c.kind} and key = ${c.key}`;
    else
      await tx`insert into public.whatsapp_state (kind, key, value) values (${c.kind}, ${c.key}, ${tx.json(v as never)})
               on conflict (kind, key) do update set value = excluded.value, updated_at = now()`;
    return;
  }
  switch (c.kind) {
    case "contact": {
      if (v === null) {
        await tx`delete from public.whatsapp_contacts where phone_hash = ${c.key}`;
        return;
      }
      const windows = (v.windows ?? {}) as Record<string, string>;
      // B08's retention reads last_inbound_at (12 months of silence): the last time the number wrote
      // to us, which the 24-hour windows forget after a day. So it is the contact's last-seen time.
      // A number that was silent for long and writes again belongs to the account that kept its link.
      const last = [String(v.lastSeen), ...Object.values(windows)].sort().at(-1)!;
      await tx`
        insert into public.whatsapp_contacts (phone_hash, user_id, phone_enc, last_seen_at, windows, last_inbound_at, opted_out)
        values (${c.key}, (select u.id from public.whatsapp_member_links l join public.users u on u.id::text = l.member_ref
                            where l.phone_hash = ${c.key} and u.deleted_at is null order by l.updated_at desc limit 1),
                ${Buffer.from(String(v.sealed), "base64")}, ${String(v.lastSeen)}, ${tx.json(windows)}, ${last},
                exists (select 1 from public.whatsapp_optouts where phone_hash = ${c.key}))
        on conflict (phone_hash) do update set phone_enc = excluded.phone_enc, last_seen_at = excluded.last_seen_at,
          windows = excluded.windows,
          last_inbound_at = greatest(public.whatsapp_contacts.last_inbound_at, excluded.last_inbound_at), updated_at = now()`;
      return;
    }
    case "optout": {
      if (v === null) {
        await tx`delete from public.whatsapp_optouts where phone_hash = ${c.key}`;
        await tx`update public.whatsapp_contacts set opted_out = false, updated_at = now() where phone_hash = ${c.key}`;
      } else {
        await tx`insert into public.whatsapp_optouts (phone_hash, since) values (${c.key}, ${String(v.since)})
                 on conflict (phone_hash) do update set since = excluded.since, updated_at = now()`;
        await tx`update public.whatsapp_contacts set opted_out = true, updated_at = now() where phone_hash = ${c.key}`;
      }
      return;
    }
    case "consent": {
      if (v === null) {
        // The retention purge (24 months after the number went) is the only removal.
        await tx`delete from public.whatsapp_consent_log where id = ${c.key}`;
        return;
      }
      const inserted = await tx<{ id: string }[]>`
        insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at, recorded_by, evidence_ref)
        values (${c.key}, ${String(v.subject)}, ${String(v.kind)}, ${Boolean(v.granted)}, ${String(v.source)}, ${String(v.noticeVersion)},
                ${String(v.at)}, ${(v.recordedBy as string | undefined) ?? null}, ${(v.evidenceRef as string | undefined) ?? null})
        on conflict (id) do nothing returning id`;
      // A yes or a no on WhatsApp also shows in the account's consents (plan/02 section 4): the account whose
      // number it is, linked by the app or not, so the app says what is true. App settings write that row themselves.
      const type = v.kind === "wa_plan_updates" ? "whatsapp_reminders" : v.kind === "wa_marketing" ? "marketing" : null;
      if (inserted.length && type && v.source === "whatsapp_reply") {
        const hash = String(v.subject);
        const digits = w.phoneOf(hash);
        const all = await accountsBehind(tx, hash, digits);
        // A yes is only the yes of the account whose number it is now; a no counts for everyone it was linked to.
        const people = v.granted && all.some((a) => a.owner) ? all.filter((a) => a.owner) : all;
        for (const { userId } of people) await lockConsent(tx, userId, type);
        const no = v.granted && w.said?.hash === hash ? await noOf(tx, hash, digits, type) : null;
        if (no && saidBefore(w.said!.at, no)) {
          // They wrote it before they turned it off in the app: the no stands, and the gateway's yes goes again.
          await enqueueWhatsapp(tx, { name: type === "marketing" ? "marketing_off" : "contact_off", userId: no.userId, noticeVersion: no.wordingVersion });
          return;
        }
        for (const { userId } of people) {
          await tx`insert into public.consents (user_id, type, granted, wording_version, surface)
                   values (${userId}, ${type}, ${Boolean(v.granted)}, ${String(v.noticeVersion)}, 'whatsapp')`;
        }
      }
      return;
    }
    case "link": {
      if (v === null) await tx`delete from public.whatsapp_member_links where member_ref = ${c.key}`;
      else
        await tx`insert into public.whatsapp_member_links (member_ref, phone_hash) values (${c.key}, ${String(v.hash)})
                 on conflict (member_ref) do update set phone_hash = excluded.phone_hash, updated_at = now()`;
      return;
    }
    case "thread": {
      const i = c.key.lastIndexOf("|");
      const planRef = c.key.slice(0, i);
      const hash = c.key.slice(i + 1);
      if (v === null) await tx`delete from public.whatsapp_plan_threads where plan_ref = ${planRef} and phone_hash = ${hash}`;
      else
        await tx`insert into public.whatsapp_plan_threads (plan_ref, phone_hash, added_at) values (${planRef}, ${hash}, ${String(v.at)})
                 on conflict (plan_ref, phone_hash) do update set added_at = excluded.added_at, updated_at = now()`;
      return;
    }
    case "venue": {
      if (v === null) return; // the gateway never forgets a venue's opt-in record (7-year proof)
      if (!UUID.test(c.key)) {
        w.skipped.push(`venue ${c.key}: not a place id`);
        return;
      }
      // The number was changed in the table (venue page or staff) since the gateway last read it, and the
      // command that tells the gateway is still waiting. What the gateway holds is about the old number:
      // the row stays as it is, and the command brings the gateway to it.
      const hash = String(v.phoneHash);
      const claimId = v.revokedBy === "page" ? null : claimOf(v.evidenceRef);
      if (claimId) await holdCodes(tx, claimId, hash);
      const [row] = await tx<{ phoneHash: string | null; offAt: Date | null; offReason: string | null }[]>`
        select phone_hash, opted_out_at as off_at, off_reason from public.venue_messaging_optins where place_id = ${c.key} and channel = 'whatsapp' for update`;
      if (row?.phoneHash && row.phoneHash !== hash && row.phoneHash !== w.venueHashBefore(c.key)) return;
      // The page said on again while its off was being saved: the row stays, and the job of that yes brings the gateway to it.
      if (row && !row.offAt && !v.optedIn && v.revokedBy === "page") return;
      // A code moved the venue, and its page named another number while that was being saved: the page's yes is the newer one.
      if (row?.phoneHash && !row.offAt && row.phoneHash !== hash && claimId && !(await codeSaysYes(tx, claimId, hash))) return;
      const how = HOW_TO_DB[String(v.method)] ?? "claim_flow";
      let optedOutAt = v.optedIn ? null : ((v.revokedAt as string | undefined) ?? new Date().toISOString());
      let offReason = v.optedIn ? null : v.revokedBy === "stop" ? "stop" : "page";
      let offStands = false;
      if (row?.offAt) {
        // Off by the page or a change of owner, perhaps this very moment and unknown to the gateway: neither a yes nor a
        // STOP is written over it, and its job brings the gateway to it. Only a code that says yes since then undoes it.
        const byPage = row.offReason === "page" || row.offReason === "handover";
        const yes = byPage && claimId !== null && (await codeSaysYes(tx, claimId, hash));
        offStands = byPage ? !yes : v.optedIn === true && new Date(row.offAt).getTime() > Date.parse(String(v.recordedAt));
      } else if (!row && v.optedIn && claimId && !(await codeSaysYes(tx, claimId, hash))) {
        // The first yes of a venue, and its page said off while the code was being handled: there was no row to say so in.
        optedOutAt = new Date().toISOString();
        offReason = "page";
        await enqueueWhatsapp(tx, { name: "venue_optin", placeId: c.key });
      }
      // The number follows the hash: a confirmed new booking number replaces the old one in the row.
      const digits = w.phoneOf(hash);
      const updated = await tx`
        update public.venue_messaging_optins set phone_hash = ${hash}, opted_in_at = ${String(v.recordedAt)}, how = ${how},
               whatsapp_number = coalesce(${digits ? `+${digits}` : null}, whatsapp_number),
               off_reason = case when ${offStands} then off_reason else ${offReason}::text end,
               opted_out_at = case when ${offStands} then opted_out_at else ${optedOutAt}::timestamptz end,
               -- The pause belongs to ops (the table); the gateway never writes it.
               evidence_ref = ${(v.evidenceRef as string | undefined) ?? "none"}, recorded_by = ${String(v.recordedBy).slice(0, 80)}, updated_at = now()
         where place_id = ${c.key} and channel = 'whatsapp' returning id`;
      if (updated.length) return;
      const number = digits;
      if (!number) {
        w.skipped.push(`venue ${c.key}: number not in the vault`);
        return;
      }
      const ins = await tx`
        insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, opted_out_at, paused,
                                                   phone_hash, recorded_by, off_reason)
        select ${c.key}, 'whatsapp', ${`+${number}`}, ${String(v.recordedAt)}, ${how}, ${(v.evidenceRef as string | undefined) ?? "none"},
               ${optedOutAt}, ${Boolean(v.paused)}, ${String(v.phoneHash)}, ${String(v.recordedBy).slice(0, 80)}, ${offReason}
         where exists (select 1 from public.places where id = ${c.key})
        returning id`;
      if (!ins.length) w.skipped.push(`venue ${c.key}: no such place`);
      return;
    }
    case "booking": {
      if (v === null) {
        await tx`delete from public.whatsapp_booking_threads where booking_ref = ${c.key}`;
        return;
      }
      await tx`
        insert into public.whatsapp_booking_threads (booking_ref, plan_ref, venue_ref, state, slot, data)
        values (${c.key}, ${String(v.planId)}, ${String(v.venueId)}, ${String(v.state)}, ${String(v.slot)}, ${tx.json(v as never)})
        on conflict (booking_ref) do update set plan_ref = excluded.plan_ref, venue_ref = excluded.venue_ref, state = excluded.state,
          slot = excluded.slot, data = excluded.data, updated_at = now()`;
      return;
    }
    case "status": {
      if (v === null) {
        await tx`update public.whatsapp_messages set delivery = null, updated_at = now() where wa_message_id = ${c.key}`;
        return;
      }
      const status = DB_STATUS.has(String(v.status)) ? String(v.status) : null;
      await tx`
        insert into public.whatsapp_messages (wa_message_id, direction, template_name, to_hash, contact_id, purpose, line, plan_ref, booking_ref,
                                              status, delivery)
        values (${c.key}, 'outbound', ${(v.template as string | undefined) ?? "freeform"}, ${String(v.to)},
                (select id from public.whatsapp_contacts where phone_hash = ${String(v.to)}), ${String(v.purpose).slice(0, 40)},
                ${(v.line as string | undefined) ?? null}, ${(v.planId as string | undefined) ?? null}, ${(v.bookingId as string | undefined) ?? null},
                ${status}, ${tx.json(v as never)})
        on conflict (wa_message_id) do update set status = coalesce(excluded.status, public.whatsapp_messages.status),
          delivery = excluded.delivery, template_name = excluded.template_name, to_hash = excluded.to_hash,
          contact_id = coalesce(excluded.contact_id, public.whatsapp_messages.contact_id), purpose = excluded.purpose,
          line = excluded.line, plan_ref = excluded.plan_ref, booking_ref = excluded.booking_ref, updated_at = now()`;
      return;
    }
    case "charge": {
      if (v === null) {
        // Per-message cost rows leave the gateway after 90 days; the cost stays on the row (B08 keeps rows 12 months).
        await tx`update public.whatsapp_messages set charge_day = null, updated_at = now() where wa_message_id = ${c.key}`;
        return;
      }
      const micro = Math.round(Number(v.estimateUsd) * 1e6);
      await tx`
        insert into public.whatsapp_messages (wa_message_id, direction, category, cost_micro_usd, charge_day, settled)
        values (${c.key}, 'outbound', ${String(v.category)}, ${micro}, ${String(v.day)}, ${(v.settled as string | undefined) ?? null})
        on conflict (wa_message_id) do update set category = excluded.category, cost_micro_usd = excluded.cost_micro_usd,
          charge_day = excluded.charge_day, settled = excluded.settled, updated_at = now()`;
      return;
    }
    default:
      return;
  }
}
