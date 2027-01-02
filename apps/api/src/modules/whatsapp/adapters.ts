import { createHmac, randomUUID } from "node:crypto";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { createAccount } from "../auth/accounts";
import { toldWindow } from "../plans/booked-time";
import { isOpen, pitchGone } from "../plans/engine";
import { callAs, type Caller } from "./call";
import type {
  BookingEvent,
  ClaimCheck,
  ClaimClient,
  DiscoveryQueueClient,
  HuddleClient,
  JoinResult,
  MediaStore,
  MemberEvent,
  PhoneHash,
  PlanStatus,
  PlanSummary,
  PosterCandidate,
  Tally,
  TillyClient,
  Vote,
  VoteResult,
} from "./lib";
import { checkParam } from "./lib";
import { codeSaysYes } from "./waits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What the adapters need from the running gateway. */
export interface GatewayAccess {
  /** The plain number (digits) for a hash, from the gateway's vault, or undefined. */
  phoneOf(hash: string): string | undefined;
}

// ---- Plans: the Huddle engine through B09's Plan and vote rules ------------------------------------

/**
 * The gateway's `HuddleClient` on the real Plans. A WhatsApp person is a member ref "wa:ph_...";
 * the first time they join, they get an account (a web guest, or their own account if their number
 * already has one: WhatsApp has proved the number), linked in whatsapp_contacts.user_id. App
 * members who turned on WhatsApp updates are refs by their account ID.
 */
export class DbHuddleClient implements HuddleClient {
  constructor(
    private readonly deps: Deps,
    private readonly gw: GatewayAccess,
  ) {}

  /** The account behind a member ref; with `create`, makes a guest account for a new WhatsApp person. */
  async caller(memberRef: string, create?: { firstName?: string }): Promise<Caller | null> {
    if (UUID.test(memberRef)) {
      const [u] = await this.deps.db.service(null, (tx) => tx<{ kind: "member" | "guest" }[]>`
        select kind from public.users where id = ${memberRef} and deleted_at is null and status <> 'suspended'`);
      return u ? { userId: memberRef, kind: u.kind } : null;
    }
    if (!memberRef.startsWith("wa:ph_")) return null;
    const hash = memberRef.slice(3);
    return this.deps.db.service(null, async (tx) => {
      const [linked] = await tx<{ userId: string; kind: "member" | "guest"; status: string }[]>`
        select u.id as user_id, u.kind, u.status from public.whatsapp_contacts c join public.users u on u.id = c.user_id
         where c.phone_hash = ${hash} and u.deleted_at is null`;
      if (linked) return linked.status === "suspended" ? null : { userId: linked.userId, kind: linked.kind };
      if (!create) return null;
      const digits = this.gw.phoneOf(hash);
      if (!digits) return null;
      const e164 = `+${digits}`;
      const [found] = await tx<{ id: string | null }[]>`select private.user_by_phone(${e164}) as id`;
      let userId = found?.id ?? null;
      let kind: "member" | "guest" = "guest";
      if (userId) {
        const [u] = await tx<{ kind: "member" | "guest"; status: string; deletedAt: Date | null }[]>`
          select kind, status, deleted_at from public.users where id = ${userId}`;
        if (!u || u.deletedAt || u.status === "suspended") return null;
        kind = u.kind;
      } else {
        // The WhatsApp profile name becomes the guest's first name, only if it is a plain name
        // (no links, numbers or text that would reach the other members).
        const raw = create.firstName?.trim().slice(0, 30) ?? "";
        const firstName = raw && checkParam("name", raw) === null ? raw : null;
        userId = await createAccount(tx, { kind: "guest", firstName });
        await tx`select private.set_user_phone(${userId}, ${e164})`;
      }
      await tx`insert into public.whatsapp_contacts (phone_hash, user_id) values (${hash}, ${userId})
               on conflict (phone_hash) do update set user_id = excluded.user_id, updated_at = now()`;
      return { userId, kind };
    });
  }

  async findPlanByCode(code: string, byRef?: string): Promise<PlanSummary | null> {
    if (/^[A-Z]{6}$/.test(code)) {
      // A keycode has 6 letters: guesses are limited per WhatsApp number (as the app limits them per
      // account), and a limited guess looks exactly like a wrong code.
      try {
        await this.deps.limiter.hit(
          [
            { name: "wa_join.keycode.hour", windowSeconds: 3600, max: 10 },
            { name: "wa_join.keycode.day", windowSeconds: 86400, max: 30 },
          ],
          `wa:${byRef ?? "unknown"}`,
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 429) return null;
        throw e;
      }
    }
    const [p] = await this.deps.db.service(null, (tx) =>
      /^[A-Z]{6}$/.test(code)
        ? tx<{ id: string }[]>`select id from public.plans where keycode = ${code} and kind = 'plan'
                                 and status in ('draft', 'gathering', 'voting') order by created_at desc limit 1`
        : tx<{ id: string }[]>`select id from public.plans where link_code = ${code} and kind = 'plan'`,
    );
    return p ? this.getPlan(p.id) : null;
  }

  async getPlan(planId: string): Promise<PlanSummary | null> {
    if (!UUID.test(planId)) return null;
    return this.deps.db.service(null, async (tx) => {
      const [p] = await tx<{
        id: string; linkCode: string | null; keycode: string | null; occasion: string | null; status: string; deadline: Date | null;
        ws: Date | null; we: Date | null; maxMembers: number; organiserId: string | null; organiserFirstName: string | null; lastDay: Date | null;
        inCount: number; winner: string | null;
      }[]>`
        select p.id, p.link_code, p.keycode, p.occasion, p.status, p.deadline,
               lower(${toldWindow(tx, "p")}) as ws, upper(${toldWindow(tx, "p")}) as we,
               (p.plan_date + 1)::timestamp at time zone coalesce(pc.time_zone, 'Africa/Nairobi') as last_day,
               p.max_members, p.organiser_id, case when u.deleted_at is null then u.first_name end as organiser_first_name,
               (select count(*)::int from public.plan_members m where m.plan_id = p.id and m.join_approved and m.state <> 'out') as in_count,
               (select r.winning_pitch_id from public.plan_results r where r.plan_id = p.id order by r.created_at desc limit 1) as winner
          from public.plans p left join public.users u on u.id = p.organiser_id
          left join public.cities pc on pc.id = p.city_id
         where p.id = ${planId} and p.kind = 'plan'`;
      if (!p) return null;
      // A pitch that is gone is not offered. A decided Plan still names the one it decided on.
      const decided = isOpen(p.status) ? null : p.winner;
      const pitches = await tx<{ pitchId: string; placeName: string; area: string | null; priceMinor: number | null; currency: string | null; eventStatus: string | null }[]>`
        select x.id as pitch_id, e.status as event_status, coalesce(pl.name, e.title, ac.title, 'A spot') as place_name, a.name as area,
               pl.price_per_head_minor as price_minor, coalesce(c.currency, 'KES') as currency
          from public.pitches x
          left join public.places pl on pl.id = x.place_id
          left join public.events e on e.id = x.event_id
          left join public.places ep on ep.id = e.place_id
          left join public.areas a on a.id = coalesce(pl.area_id, ep.area_id)
          left join public.cities c on c.id = pl.city_id
          left join public.activities ac on ac.id = x.activity_id and private.activity_is_listed(ac.id)
         where x.plan_id = ${planId} and x.status = 'active' and (x.id = ${decided}::uuid or not ${pitchGone(tx, "x")})
         order by x.created_at, x.id`;
      const summary = pitches.map((x) => ({
        pitchId: x.pitchId,
        placeName: x.placeName,
        ...(x.area ? { area: x.area } : {}),
        ...(x.priceMinor !== null && x.currency === "KES" ? { pricePerHead: `KSh ${Math.round(x.priceMinor / 100).toLocaleString("en-GB")}` } : {}),
      }));
      const start = p.ws ?? p.deadline ?? new Date();
      const end = p.we ?? new Date(start.getTime() + 3 * 3600_000);
      const won = p.winner ? summary.find((x) => x.pitchId === p.winner) : undefined;
      // An event cancelled or postponed since is not "on": it is told as called off, never as the winner.
      const status = pitches.find((x) => x.pitchId === p.winner)?.eventStatus;
      const how = status === "cancelled" || status === "postponed" ? status : null;
      return {
        planId: p.id,
        code: p.linkCode ?? p.keycode ?? "",
        occasion: p.occasion ?? "plan",
        organiserFirstName: p.organiserFirstName ?? "A friend",
        organiserRef: p.organiserId ?? "",
        windowStart: start,
        windowEnd: end,
        ...(p.ws ? {} : { noTime: true }),
        ...(p.lastDay ? { lastDay: p.lastDay } : {}),
        deadline: p.deadline ?? start,
        status: statusOf(p.status),
        pitches: summary,
        ...(won ? (how ? { calledOff: { name: won.placeName, how } } : { winner: won }) : {}),
        inCount: p.inCount,
        maxMembers: p.maxMembers,
      };
    });
  }

  async join(planId: string, memberRef: string, firstName?: string): Promise<JoinResult> {
    const who = await this.caller(memberRef, { ...(firstName ? { firstName } : {}) });
    if (!who) return { ok: false, reason: "not_found" };
    const [p] = await this.deps.db.service(null, (tx) => tx<{ linkCode: string | null; status: string; already: boolean }[]>`
      select p.link_code, p.status, exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${who.userId}) as already
        from public.plans p where p.id = ${planId}`);
    if (!p?.linkCode) return { ok: false, reason: "not_found" };
    try {
      const r = await callAs(this.deps, "joinPlan", who, { body: { linkCode: p.linkCode } });
      if (!p.already) {
        await this.deps.db.service(who.userId, (tx) => tx`
          update public.plan_members set joined_via = 'whatsapp', updated_at = now() where plan_id = ${planId} and user_id = ${who.userId}`);
      }
      if (!r.joinApproved) return { ok: false, reason: "approval_needed" };
      // T36: with the plan's most people going they wait in line; say so, never "you're in".
      if (r.waitingPosition) return { ok: true, alreadyIn: p.already, waitingPosition: r.waitingPosition };
      // On the plan with no seat yet (invited, waiting in line, or said "can't"): JOIN is their "I'm in", as in the app.
      const invited = p.already && r.state === "invited";
      const backIn = p.already && r.state === "out";
      if (invited || backIn) {
        const s = await callAs(this.deps, "setMyState", who, { params: { planId }, body: { state: "in" } });
        if (s.waitingPosition) return { ok: true, alreadyIn: true, waitingPosition: s.waitingPosition };
      }
      // The reply names a decided plan's place and time: only to someone the app itself shows the plan.
      // They are in by now, so a look that fails for any reason only leaves the place and time out.
      const hidden = statusOf(p.status) === "locked"
        && await callAs(this.deps, "getPlan", who, { params: { planId } }).then(() => false, () => true);
      return { ok: true, alreadyIn: p.already && !invited, ...(backIn ? { backIn } : {}), ...(hidden ? { hidden } : {}) };
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === "plan_full") return { ok: false, reason: "full" };
        if (e.code === "plan_closed" || e.status === 403) return { ok: false, reason: "closed" };
        if (e.status === 404) return { ok: false, reason: "not_found" };
      }
      throw e;
    }
  }

  private async member(planId: string, memberRef: string): Promise<{ who: Caller; state: string } | null> {
    if (!UUID.test(planId)) return null;
    const who = await this.caller(memberRef);
    if (!who) return null;
    const [m] = await this.deps.db.service(null, (tx) => tx<{ state: string }[]>`
      select state from public.plan_members where plan_id = ${planId} and user_id = ${who.userId} and join_approved`);
    return m ? { who, state: m.state } : null;
  }

  async isMember(planId: string, memberRef: string): Promise<boolean> {
    return (await this.member(planId, memberRef)) !== null;
  }

  async memberVotes(planId: string, memberRef: string): Promise<Record<string, Vote>> {
    const m = await this.member(planId, memberRef);
    if (!m) return {};
    const r = await callAs(this.deps, "myVotes", m.who, { params: { planId } });
    return Object.fromEntries(r.votes.map((v) => [v.pitchId, toWaVote(v.value)]));
  }

  async vote(planId: string, memberRef: string, pitchId: string, vote: Vote): Promise<VoteResult> {
    const m = await this.member(planId, memberRef);
    if (!m) return { ok: false, reason: "not_member" };
    if (m.state === "out") return { ok: false, reason: "out" };
    try {
      await callAs(this.deps, "castVote", m.who, { params: { planId, pitchId }, body: { value: vote, via: "whatsapp" } });
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === "plan_closed") return { ok: false, reason: "locked" };
        if (e.status === 404) return { ok: false, reason: "unknown_pitch" };
      }
      throw e;
    }
    const totals = await callAs(this.deps, "planTotals", m.who, { params: { planId } });
    const t = totals.totals.pitches.find((x) => x.pitchId === pitchId);
    const tally: Tally = { in: (t?.love ?? 0) + (t?.in ?? 0), maybe: t?.maybe ?? 0, pass: t?.pass ?? 0 };
    return { ok: true, tally };
  }

  async cantMakeIt(planId: string, memberRef: string): Promise<{ ok: boolean }> {
    const m = await this.member(planId, memberRef);
    if (!m) return { ok: false };
    try {
      await callAs(this.deps, "setMyState", m.who, { params: { planId }, body: { state: "out" } });
      return { ok: true };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false };
      throw e;
    }
  }

  async rejoin(planId: string, memberRef: string): Promise<{ ok: boolean; waitingPosition?: number }> {
    const m = await this.member(planId, memberRef);
    if (!m) return { ok: false };
    try {
      const s = await callAs(this.deps, "setMyState", m.who, { params: { planId }, body: { state: "in" } });
      return s.waitingPosition ? { ok: true, waitingPosition: s.waitingPosition } : { ok: true };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false };
      throw e;
    }
  }

  /** Members still in who have not voted, as every ref the gateway may know them by. */
  async pendingVoters(planId: string): Promise<string[]> {
    if (!UUID.test(planId)) return [];
    const rows = await this.deps.db.service(null, (tx) => tx<{ userId: string; hashes: string[] | null }[]>`
      select m.user_id, (select array_agg(c.phone_hash) from public.whatsapp_contacts c where c.user_id = m.user_id) as hashes
        from public.plan_members m
       where m.plan_id = ${planId} and m.join_approved and m.state <> 'out'
         and not exists (select 1 from public.votes v join public.pitches x on x.id = v.pitch_id
                          where v.plan_id = m.plan_id and v.user_id = m.user_id and x.status = 'active')`);
    return rows.flatMap((r) => [r.userId, ...(r.hashes ?? []).map((h) => `wa:${h}`)]);
  }

  async votedCount(planId: string): Promise<number> {
    if (!UUID.test(planId)) return 0;
    const [r] = await this.deps.db.service(null, (tx) => tx<{ n: number }[]>`
      select count(distinct m.user_id)::int as n from public.plan_members m
        join public.votes v on v.plan_id = m.plan_id and v.user_id = m.user_id
        join public.pitches x on x.id = v.pitch_id and x.status = 'active'
       where m.plan_id = ${planId} and m.join_approved and m.state <> 'out'`);
    return r?.n ?? 0;
  }
}

function statusOf(s: string): PlanStatus {
  if (s === "draft" || s === "gathering" || s === "voting") return "open";
  if (s === "locked" || s === "booking" || s === "booked") return "locked";
  if (s === "cancelled") return "cancelled";
  return "ended";
}

/** Love counts as In on WhatsApp (three buttons: In, Maybe, Pass). */
function toWaVote(v: "love" | "in" | "maybe" | "pass"): Vote {
  return v === "love" ? "in" : v;
}

// ---- Tilly: what happened on WhatsApp, for the booking agent and plan manager -----------------------

interface AgentEventRow {
  stream: "booking" | "member";
  type: string;
  bookingRef?: string;
  planRef?: string;
  payload: Record<string, unknown>;
}

/**
 * What a unit of work tells the agents. Held in memory and written to whatsapp_agent_events in the
 * same transaction as the unit's save (runtime.ts), so a unit that fails after telling them leaves
 * nothing behind and its retry writes each event once.
 */
export class AgentOutbox {
  private rows: AgentEventRow[] = [];

  add(row: AgentEventRow): void {
    this.rows.push({ ...row, payload: jsonable(row.payload) });
  }

  /** The unit is saved, or failed: nothing waits. */
  clear(): void {
    this.rows = [];
  }

  async write(tx: Tx): Promise<void> {
    for (const r of this.rows) {
      await tx`
        insert into public.whatsapp_agent_events (stream, type, booking_ref, plan_ref, payload)
        values (${r.stream}, ${r.type}, ${r.bookingRef ?? null}, ${r.planRef ?? null}, ${tx.json(r.payload as never)})`;
    }
  }
}

/** Each event becomes a whatsapp_agent_events row; B29 (booking) and B28 (plan manager) consume them. */
export class DbTillyClient implements TillyClient {
  constructor(private readonly outbox: AgentOutbox) {}

  async bookingEvent(e: BookingEvent): Promise<void> {
    const { type, ...payload } = e;
    this.outbox.add({ stream: "booking", type, ...("bookingId" in e ? { bookingRef: e.bookingId } : {}), payload });
  }

  async memberEvent(e: MemberEvent): Promise<void> {
    const { type, ...payload } = e;
    this.outbox.add({ stream: "member", type, ...("planId" in e ? { planRef: e.planId } : {}), payload });
  }
}

function jsonable(o: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(o)) as Record<string, unknown>;
}

// ---- Posters: forwarded posters into event_submissions ---------------------------------------------

/** Object storage for poster images. Supabase Storage in staging and production; memory for tests and local runs. */
export interface BlobStore {
  put(bucket: string, path: string, bytes: Buffer, mimeType: string): Promise<void>;
  get(bucket: string, path: string): Promise<Buffer | undefined>;
  remove(bucket: string, path: string): Promise<boolean>;
}

export class MemoryBlobStore implements BlobStore {
  readonly items = new Map<string, { bytes: Buffer; mimeType: string }>();
  async put(bucket: string, path: string, bytes: Buffer, mimeType: string) {
    this.items.set(`${bucket}/${path}`, { bytes, mimeType });
  }
  async get(bucket: string, path: string) {
    return this.items.get(`${bucket}/${path}`)?.bytes;
  }
  async remove(bucket: string, path: string) {
    return this.items.delete(`${bucket}/${path}`);
  }
}

/** Supabase Storage over its REST API with the service key (never in an app). */
export class SupabaseBlobStore implements BlobStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}
  private obj(bucket: string, path: string) {
    return `${this.url.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }
  private headers(extra: Record<string, string> = {}) {
    return { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, ...extra };
  }
  async put(bucket: string, path: string, bytes: Buffer, mimeType: string) {
    const r = await this.f(this.obj(bucket, path), { method: "POST", headers: this.headers({ "content-type": mimeType, "x-upsert": "true" }), body: new Uint8Array(bytes) });
    if (!r.ok) throw new Error(`storage upload failed: HTTP ${r.status}`);
  }
  async get(bucket: string, path: string) {
    const r = await this.f(this.obj(bucket, path), { headers: this.headers() });
    return r.ok ? Buffer.from(await r.arrayBuffer()) : undefined;
  }
  async remove(bucket: string, path: string) {
    const r = await this.f(`${this.url.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: "DELETE",
      headers: this.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ prefixes: [path] }),
    });
    return r.ok;
  }
}

/**
 * The gateway's media store on object storage, with an index in whatsapp_state (kind `media`) so
 * retention can find old images. Images are kept 30 days (the gateway's sweep), owner is the hash.
 */
export class DbMediaStore implements MediaStore {
  constructor(
    private readonly deps: Deps,
    private readonly blobs: BlobStore,
    private readonly bucket: string,
  ) {}

  async put(key: string, bytes: Buffer, mimeType: string, at: Date, owner?: string): Promise<void> {
    await this.blobs.put(this.bucket, key, bytes, mimeType);
    await this.deps.db.service(null, (tx) => tx`
      insert into public.whatsapp_state (kind, key, value)
      values ('media', ${key}, ${tx.json({ at: at.toISOString(), mimeType, ...(owner ? { owner } : {}) })})
      on conflict (kind, key) do update set value = excluded.value, updated_at = now()`);
  }

  async get(key: string) {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ value: { at: string; mimeType: string } }[]>`
      select value from public.whatsapp_state where kind = 'media' and key = ${key}`);
    if (!row) return undefined;
    const bytes = await this.blobs.get(this.bucket, key);
    return bytes ? { bytes, mimeType: row.value.mimeType, at: new Date(row.value.at) } : undefined;
  }

  async delete(key: string): Promise<boolean> {
    const ok = await this.blobs.remove(this.bucket, key);
    const rows = await this.deps.db.service(null, (tx) => tx`delete from public.whatsapp_state where kind = 'media' and key = ${key} returning key`);
    return ok || rows.length > 0;
  }

  async list(): Promise<Array<{ key: string; at: Date; owner?: string }>> {
    const rows = await this.deps.db.service(null, (tx) => tx<{ key: string; value: { at: string; owner?: string } }[]>`
      select key, value from public.whatsapp_state where kind = 'media'`);
    return rows.map((r) => ({ key: r.key, at: new Date(r.value.at), ...(r.value.owner ? { owner: r.value.owner } : {}) }));
  }
}

/**
 * A forwarded poster, after the sender's yes, becomes an event_submissions row (channel whatsapp)
 * for the discovery pipeline and the curator (plan/02 section 3). The image stays in Storage.
 */
export class DbDiscoveryQueue implements DiscoveryQueueClient {
  constructor(private readonly deps: Deps) {}

  async submitPoster(c: PosterCandidate): Promise<{ accepted: boolean; queueId?: string; reason?: string }> {
    return this.deps.db.service(null, async (tx) => {
      const hash = c.submitterRef.startsWith("wa:") ? c.submitterRef.slice(3) : null;
      const [u] = hash
        ? await tx<{ userId: string | null }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${hash}`
        : UUID.test(c.submitterRef)
          ? [{ userId: c.submitterRef }]
          : [];
      const [dup] = await tx<{ id: string }[]>`
        select id from public.event_submissions where channel = 'whatsapp' and payload ->> 'sha256' = ${c.media.sha256}
           and created_at > now() - interval '30 days' limit 1`;
      if (dup) return { accepted: true, queueId: dup.id, reason: "already_received" };
      const [row] = await tx<{ id: string }[]>`
        insert into public.event_submissions (submitter_id, channel, payload, poster_path, consent_reuse_poster, status)
        values (${u?.userId ?? null}, 'whatsapp',
                ${tx.json({ kind: c.kind, source: c.source, caption: c.caption ?? null, forwarded: c.forwarded, sha256: c.media.sha256,
                            mimeType: c.media.mimeType, bytes: c.media.bytes, submitterRef: c.submitterRef, candidateId: c.candidateId,
                            consent: { kind: c.consent.kind, noticeVersion: c.consent.noticeVersion, at: c.consent.at.toISOString() },
                            receivedAt: c.receivedAt.toISOString() })},
                ${c.media.storageKey}, true, 'received')
        returning id`;
      return { accepted: true, queueId: row!.id };
    });
  }
}

// ---- Venue claims and booking-number confirmations by WhatsApp -------------------------------------

export const CLAIM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CLAIM_CODE_DAYS = 7;
export const CLAIM_CODE_MAX_WRONG = 5;

export function claimCodeHash(key: string, code: string): string {
  return createHmac("sha256", key).update(`wa-claim:${code.toUpperCase()}`).digest("hex");
}

/**
 * `ClaimClient` on venue_claims and whatsapp_claim_codes. A right code from the expected number:
 * a claim becomes verified (the claimant becomes the venue's owner or manager); a booking-number
 * code is used up and the gateway records the opt-in. A right code from another number counts as
 * a wrong try (5 and the code is dead), so a code alone is not enough.
 */
export class DbClaimClient implements ClaimClient {
  constructor(private readonly deps: Deps) {}

  async verifyByWhatsapp(input: { code: string; phoneHash: PhoneHash; at: Date }): Promise<ClaimCheck> {
    return this.deps.db.service(null, async (tx) => {
      const [c] = await tx<{ id: string; claimId: string; placeId: string; purpose: "claim" | "optin"; expectedHash: string; termsVersion: string;
        bookingOptin: boolean; claimAsked: boolean; venueName: string; userId: string | null; role: string | null; status: string; usedAt: Date | null }[]>`
        select k.id, k.claim_id, k.place_id, k.purpose, k.expected_hash, k.terms_version, k.booking_optin, p.name as venue_name,
               vc.user_id, vc.role, vc.status, k.used_at, vc.whatsapp_bookings as claim_asked
          from public.whatsapp_claim_codes k
          join public.venue_claims vc on vc.id = k.claim_id
          join public.places p on p.id = k.place_id
         where k.code_hash = ${claimCodeHash(this.deps.config.hashKey, input.code)}
           and k.expires_at > now() and k.wrong_tries < ${CLAIM_CODE_MAX_WRONG}
           and (k.used_at is null or k.used_at > now() - interval '1 hour')
         for update of k`;
      if (!c) return { ok: false, reason: "unknown_code" };
      // The same code from the same number again within the hour (a retried unit of work, or the
      // venue sending it twice): the same answer, nothing changes twice. Its yes counts only while
      // nobody switched requests off since: a used code never undoes the page.
      if (c.usedAt) {
        if (c.expectedHash !== input.phoneHash) return { ok: false, reason: "unknown_code" };
        if (c.purpose === "claim" && c.status !== "verified") return { ok: false, reason: "needs_review", venueName: c.venueName };
        if (c.purpose === "optin" && c.status !== "verified") return { ok: false, reason: "unknown_code" };
        if (c.purpose === "optin" && !termsStand(c.termsVersion)) return termsRefusal(c.venueName);
        return rightCode({ ...c, bookingOptin: c.bookingOptin && (await codeSaysYes(tx, c.claimId, c.expectedHash)) });
      }
      if (c.expectedHash !== input.phoneHash) {
        await tx`update public.whatsapp_claim_codes set wrong_tries = wrong_tries + 1, updated_at = now() where id = ${c.id}`;
        return { ok: false, reason: "wrong_number", venueName: c.venueName };
      }
      // Before the code is used up: nothing about it changes.
      if (c.purpose === "optin" && !termsStand(c.termsVersion)) return termsRefusal(c.venueName);
      await tx`update public.whatsapp_claim_codes set used_at = now(), updated_at = now() where id = ${c.id}`;
      if (c.purpose === "claim") {
        if (c.status !== "pending") return { ok: false, reason: "unknown_code" };
        // A venue already claimed by someone else never changes hands on a code alone: the listed
        // number can come from open map data anyone can edit. A person checks it (the claim stays
        // pending in /staff/venue-claims, the code marked used).
        const [other] = await tx`select 1 from public.venue_claims where place_id = ${c.placeId} and status = 'verified' and id <> ${c.claimId}`;
        if (other) {
          await tx`select private.log('venue_claim.needs_review', 'venue_claims', ${c.claimId}, '{"why":"already claimed"}'::jsonb)`;
          return { ok: false, reason: "needs_review", venueName: c.venueName };
        }
        await verifyClaim(tx, c.claimId, c.placeId, c.userId, c.role);
      } else if (c.status !== "verified") {
        return { ok: false, reason: "unknown_code" };
      }
      return rightCode(c);
    });
  }
}

/** Booking requests go on, and the version is recorded, only for the final venue terms. */
const termsStand = (version: string) => VENUE_TERMS.final && version === VENUE_TERMS_VERSION;

/** A booking-number code for terms that do not stand: the draft, or an older version (the venue page gives a new code). */
const termsRefusal = (venueName: string): ClaimCheck => ({ ok: false, reason: VENUE_TERMS.final ? "unknown_code" : "terms_not_final", venueName });

/** The answer to a right code. A claim from before still counts; its booking requests stay off unless its terms stand. */
function rightCode(c: { purpose: "claim" | "optin"; claimId: string; placeId: string; venueName: string; bookingOptin: boolean; claimAsked: boolean; termsVersion: string }): ClaimCheck {
  const yes = c.bookingOptin; // a booking-number code always holds one, until the page says off
  const bookingOptIn = yes && termsStand(c.termsVersion);
  // A code made while the terms were a draft holds no yes: the claim says whether requests were asked for.
  const asked = yes || c.claimAsked;
  return {
    ok: true, purpose: c.purpose, claimId: c.claimId, placeId: c.placeId, venueName: c.venueName, bookingOptIn, termsVersion: c.termsVersion,
    ...(asked && !VENUE_TERMS.final ? { termsNotFinal: true as const } : {}),
  };
}

/**
 * A verified claim: the claimant becomes venue staff, the place shows Claimed. One verified claim per
 * place: an earlier one ends, and its claimant loses their staff rights there (they no longer see
 * the venue's bookings or change its booking number).
 */
export async function verifyClaim(tx: Tx, claimId: string, placeId: string, userId: string | null, role: string | null): Promise<void> {
  const ended = await tx<{ userId: string | null }[]>`
    update public.venue_claims set status = 'ended', ended_at = now(), updated_at = now()
     where place_id = ${placeId} and status = 'verified' and id <> ${claimId}
    returning user_id`;
  // An owner whose account is gone has no claim left to end, but the venue was theirs.
  const [before] = await tx`select 1 from public.venue_claims where place_id = ${placeId} and id <> ${claimId} and verified_at is not null limit 1`;
  if (ended.length || before) {
    // The venue changed hands: everyone else's staff rights there end, and booking requests (guest
    // names, party sizes) stop going to the number the former owner set up, until the new owner
    // switches them on on the venue page. Also when they were already off by a STOP: a START from
    // the old number must not switch them back on. The worker follows the row.
    await tx`delete from public.venue_staff where place_id = ${placeId} and user_id is distinct from ${userId}`;
    const off = await tx`update public.venue_messaging_optins set opted_out_at = coalesce(opted_out_at, now()), off_reason = 'handover', updated_at = now()
                          where place_id = ${placeId} returning id`;
    if (off.length) {
      await tx`insert into public.jobs (kind, payload, priority, max_attempts)
               values ('whatsapp.command', ${tx.json({ name: "venue_optin", placeId })}, 4, 6)`;
    }
  }
  await tx`update public.venue_claims set status = 'verified', verified_at = now(), updated_at = now() where id = ${claimId}`;
  await tx`update public.places set claimed_by = ${userId}, updated_at = now() where id = ${placeId}`;
  if (userId) {
    await tx`insert into public.venue_staff (place_id, user_id, role) values (${placeId}, ${userId}, ${role === "manager" ? "manager" : "owner"})
             on conflict (place_id, user_id) do update set role = excluded.role, updated_at = now()`;
  }
}

/** A fresh claim code: 6 letters and digits that are easy to read out (no I, O, 0, 1). */
export function newClaimCode(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CLAIM_CODE_ALPHABET[b % CLAIM_CODE_ALPHABET.length]).join("");
}

export const newId = () => randomUUID();
