import { VENUE_TERMS, VENUE_TERMS_NOT_FINAL, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { isoReq, iso, type Tx } from "../../lib/db";
import { agentOff, ASK_CITY, OFF } from "../../lib/agent-pause";
import { ApiError, conflict, forbidden, notFound } from "../../lib/errors";
import { toE164 } from "../../lib/phone";
import { retrying } from "../consents/retry";
import { latestRow, lockConsent } from "../consents/switch";
import { CLAIM_CODE_DAYS, claimCodeHash, newClaimCode, verifyClaim } from "./adapters";
import type { WhatsappConfig } from "./config";
import type { whatsappRoutes } from "./contract";
import { whatsappAnswer } from "./held";
import { tellWhatsapp } from "./enqueue";
import { enqueueWhatsapp } from "./jobs";
import { stoppedWhileMoving, stopWaits } from "./waits";
import { PEOPLE_KIND } from "./people";
import { summarySession, type Session } from "../../../../../services/whatsapp/src/people/index";
import { PhoneHasher, TEMPLATES, type TemplateName, templateSubmission } from "./lib";
import type { ExtraHandlers } from "./mount";
import { syncTemplates } from "./runtime";

type Routes = typeof whatsappRoutes;

const digitsOf = (input: string) => toE164(input).slice(1);
const endsWith = (digits: string) => digits.slice(-4);

interface ClaimRow {
  id: string;
  placeId: string;
  placeName: string;
  method: "code" | "site_link" | "documents";
  role: string | null;
  status: "pending" | "verified" | "rejected" | "ended";
  whatsappBookings: boolean;
  createdAt: Date;
  verifiedAt: Date | null;
  venueLink: string | null;
  evidencePaths: string[];
  claimantFirstName: string | null;
  userId: string | null;
  codeCameBack: boolean;
}

const claimView = (c: ClaimRow) => ({
  id: c.id,
  placeId: c.placeId,
  placeName: c.placeName,
  method: c.method,
  role: c.role,
  status: c.status,
  whatsappBookings: c.whatsappBookings,
  createdAt: isoReq(c.createdAt),
  verifiedAt: iso(c.verifiedAt),
});

async function loadClaim(tx: Tx, claimId: string): Promise<ClaimRow | null> {
  const [c] = await tx<ClaimRow[]>`
    select vc.id, vc.place_id, p.name as place_name, vc.method, vc.role, vc.status, vc.whatsapp_bookings, vc.created_at, vc.verified_at,
           vc.venue_link, vc.evidence_paths, u.first_name as claimant_first_name, vc.user_id,
           exists (select 1 from public.whatsapp_claim_codes k where k.claim_id = vc.id and k.purpose = 'claim' and k.used_at is not null) as code_came_back
      from public.venue_claims vc join public.places p on p.id = vc.place_id left join public.users u on u.id = vc.user_id
     where vc.id = ${claimId} and vc.channel = 'app'`;
  return c ?? null;
}

async function requireVenueStaff(tx: Tx, placeId: string, userId: string): Promise<void> {
  const [r] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.venue_staff where place_id = ${placeId} and user_id = ${userId} and role in ('owner', 'manager')) as ok`;
  if (!r?.ok) throw forbidden("Only the venue's owner or manager can change this. Claim the venue first.");
}

async function venueWhatsapp(tx: Tx, placeId: string) {
  const [o] = await tx<{ phoneHash: string | null; number: string; optedInAt: Date; optedOutAt: Date | null; paused: boolean; how: "claim_flow" | "inbound_message" | "recorded_call" | "recorded_email"; stopped: boolean }[]>`
    select o.phone_hash, o.whatsapp_number as number, o.opted_in_at, o.opted_out_at, o.paused, o.how,
           exists (select 1 from public.whatsapp_optouts x where x.phone_hash = o.phone_hash) as stopped
      from public.venue_messaging_optins o where o.place_id = ${placeId} and o.channel = 'whatsapp'`;
  // A STOP counts from the moment it came in, also while it is still to be handled, and also from the number the venue is
  // moving to while that move waits.
  const stopped = o && (o.stopped || (o.phoneHash !== null && (await stopWaits(tx, o.phoneHash)) !== null) || (await stoppedWhileMoving(tx, [placeId])));
  const [pending] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.whatsapp_claim_codes where place_id = ${placeId} and purpose = 'optin' and used_at is null and expires_at > now()`;
  const state: "off" | "pending" | "on" | "paused" | "stopped" = !o
    ? pending!.n > 0 ? "pending" : "off"
    : stopped ? "stopped" : o.optedOutAt ? (pending!.n > 0 ? "pending" : "off") : o.paused ? "paused" : "on";
  return {
    state,
    numberEndsWith: o ? endsWith(o.number.replace(/\D/g, "")) : null,
    optedInAt: o && !o.optedOutAt ? isoReq(o.optedInAt) : null,
    how: o && !o.optedOutAt ? o.how : null,
    confirm: null,
  };
}

async function audit(tx: Tx, action: string, table: string, id: string, detail: Record<string, unknown>) {
  await tx`select private.log(${action}, ${table}, ${id}, ${tx.json(detail as never)})`;
}

type OwnRoutes = Pick<Routes, "listMyVenueClaims" | "withdrawVenueClaim" | "getVenueWhatsapp" | "deleteVenueWhatsapp">;

/** What a venue may always do: read its claims and booking setting, withdraw, turn off. Needs no WhatsApp setting. */
export const venueOwnHandlers: ExtraHandlers<OwnRoutes> = {
  listMyVenueClaims: async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<{ id: string }[]>`
      select id from public.venue_claims where user_id = ${user.userId} and channel = 'app' order by created_at desc limit 50`);
    const claims = await deps.db.service(user.userId, async (tx) => Promise.all(rows.map(async (r) => claimView((await loadClaim(tx, r.id))!))));
    return { claims };
  },

  withdrawVenueClaim: async ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const c = await loadClaim(tx, params.claimId);
      if (!c || c.userId !== user.userId) throw notFound("No such claim.");
      if (c.status !== "pending") throw conflict("conflict", "Only a claim that is still waiting can be withdrawn.");
      await tx`update public.venue_claims set status = 'ended', ended_at = now(), updated_at = now() where id = ${c.id}`;
      await tx`delete from public.whatsapp_claim_codes where claim_id = ${c.id} and used_at is null`;
      return { ok: true as const };
    }),

  getVenueWhatsapp: async ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireVenueStaff(tx, params.placeId, user.userId);
      return { whatsapp: await venueWhatsapp(tx, params.placeId) };
    }),

  // Again when the database broke a deadlock: staff's step for another claim takes the row before the codes.
  deleteVenueWhatsapp: async ({ deps, user, params }) =>
    retrying(() => deps.db.service(user.userId, async (tx) => {
      await requireVenueStaff(tx, params.placeId, user.userId);
      // The codes first (waits.ts, holdCodes): one that is being handled right now no longer says yes when it is saved.
      await tx`delete from public.whatsapp_claim_codes where place_id = ${params.placeId} and purpose = 'optin' and used_at is null`;
      await tx`update public.whatsapp_claim_codes set booking_optin = false, updated_at = now() where place_id = ${params.placeId} and booking_optin`;
      const known = await tx`update public.venue_messaging_optins set opted_out_at = coalesce(opted_out_at, now()), off_reason = 'page', updated_at = now()
                where place_id = ${params.placeId} and channel = 'whatsapp'`;
      // A venue that never had it on is nothing to the gateway.
      if (known.count) await enqueueWhatsapp(tx, { name: "venue_optin", placeId: params.placeId });
      await audit(tx, "venue_whatsapp.off", "venue_messaging_optins", params.placeId, {});
      return { whatsapp: await venueWhatsapp(tx, params.placeId) };
    })),
};

export function whatsappHandlers(cfg: WhatsappConfig): ExtraHandlers<Routes> {
  const g = cfg.gateway;
  const hasher = new PhoneHasher(g.phoneHashPepper);
  /** Claim and confirm codes come in on the venue number when there is one (they are booking talk). */
  const codeNumber = g.venueDisplayNumber ?? g.displayNumber;
  const codeLink = (code: string) => `https://wa.me/${codeNumber}?text=${encodeURIComponent(`CLAIM ${code}`)}`;

  async function issueCode(deps: Deps, tx: Tx, a: { claimId: string; placeId: string; purpose: "claim" | "optin"; expectedHash: string; numberDigits: string; termsVersion: string; bookingOptIn: boolean }) {
    await tx`delete from public.whatsapp_claim_codes where claim_id = ${a.claimId} and purpose = ${a.purpose} and used_at is null`;
    const code = newClaimCode();
    const [row] = await tx<{ expiresAt: Date }[]>`
      insert into public.whatsapp_claim_codes (claim_id, place_id, purpose, code_hash, expected_hash, terms_version, booking_optin, expires_at)
      values (${a.claimId}, ${a.placeId}, ${a.purpose}, ${claimCodeHash(deps.config.hashKey, code)}, ${a.expectedHash}, ${a.termsVersion},
              ${a.bookingOptIn}, now() + make_interval(days => ${CLAIM_CODE_DAYS}))
      returning expires_at`;
    return { code, link: codeLink(code), numberEndsWith: endsWith(a.numberDigits), expiresAt: isoReq(row!.expiresAt) };
  }

  return {
    ...venueOwnHandlers,

    // ---- Claims ---------------------------------------------------------------------------------
    venueClaimsOpen: async () => ({ open: true }),

    startVenueClaim: async ({ deps, user, body }) => {
      if (!VENUE_TERMS.final) throw conflict("conflict", VENUE_TERMS_NOT_FINAL);
      await deps.limiter.hit([{ name: "venue_claim.day", windowSeconds: 86400, max: 5 }], `user:${user.userId}`);
      return deps.db.service(user.userId, async (tx) => {
        // Only the WhatsApp number on the listing takes a code (a landline cannot send one).
        const [p] = await tx<{ id: string; listed: string | null; status: string }[]>`
          select id, whatsapp as listed, listing_status as status from public.places where id = ${body.placeId}`;
        if (!p || p.status !== "live") throw notFound("We couldn't find that venue.");
        const [mine] = await tx<{ id: string }[]>`
          select id from public.venue_claims where place_id = ${p.id} and user_id = ${user.userId} and status in ('pending', 'verified') and channel = 'app'`;
        if (mine) throw conflict("conflict", "You already have a claim for this venue.");
        // Documents are uploaded under the claimant's own folder in the venue-claims bucket.
        if (body.documentPaths?.some((d) => !d.startsWith(`${user.userId}/`) || d.includes(".."))) throw forbidden("Upload the documents from the venue page first.");
        let listedDigits: string | null = null;
        if (body.method === "code") {
          try {
            listedDigits = p.listed ? digitsOf(p.listed) : null;
          } catch {
            listedDigits = null;
          }
          if (!listedDigits) throw conflict("conflict", "This venue has no WhatsApp number on its listing. Verify with a link from your website or with documents.");
        }
        const [c] = await tx<{ id: string }[]>`
          insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role, whatsapp_bookings, venue_link, evidence_paths)
          values (${p.id}, ${user.userId}, ${body.method}, 'pending', ${body.termsVersion}, 'app', ${body.role}, ${body.whatsappBookings},
                  ${body.siteLink ?? null}, ${body.documentPaths ?? []})
          returning id`;
        const whatsappCode = listedDigits
          ? await issueCode(deps, tx, { claimId: c!.id, placeId: p.id, purpose: "claim", expectedHash: hasher.hash(listedDigits), numberDigits: listedDigits, termsVersion: body.termsVersion, bookingOptIn: body.whatsappBookings })
          : null;
        await audit(tx, "venue_claim.started", "venue_claims", c!.id, { method: body.method });
        return { claim: claimView((await loadClaim(tx, c!.id))!), whatsappCode };
      });
    },

    newVenueClaimCode: async ({ deps, user, params }) => {
      await deps.limiter.hit([{ name: "venue_claim.code.hour", windowSeconds: 3600, max: 5 }], `user:${user.userId}`);
      return deps.db.service(user.userId, async (tx) => {
        const c = await loadClaim(tx, params.claimId);
        if (!c || c.userId !== user.userId) throw notFound("No such claim.");
        if (c.status !== "pending" || c.method !== "code") throw conflict("conflict", "This claim doesn't take a WhatsApp code.");
        const [p] = await tx<{ listed: string | null }[]>`select whatsapp as listed from public.places where id = ${c.placeId}`;
        const listed = p?.listed ? digitsOf(p.listed) : null;
        if (!listed) throw conflict("conflict", "This venue has no WhatsApp number on its listing.");
        const [t] = await tx<{ termsVersion: string }[]>`select terms_version from public.venue_claims where id = ${c.id}`;
        // A draft is never stored on a new code, nor a yes to it. The claim row still says what they asked for.
        const stored = VENUE_TERMS.final ? { termsVersion: t!.termsVersion, bookingOptIn: c.whatsappBookings } : { termsVersion: "none", bookingOptIn: false };
        const whatsappCode = await issueCode(deps, tx, { claimId: c.id, placeId: c.placeId, purpose: "claim", expectedHash: hasher.hash(listed), numberDigits: listed, ...stored });
        return { claim: claimView(c), whatsappCode };
      });
    },

    staffListVenueClaims: async ({ deps, user, query }) => {
      const claims = await deps.db.service(user.userId, async (tx) => {
        const ids = await tx<{ id: string }[]>`
          select id from public.venue_claims where channel = 'app' and status = ${query.status} order by created_at limit 200`;
        return Promise.all(ids.map(async (r) => (await loadClaim(tx, r.id))!));
      });
      return {
        claims: claims.map((c) => ({ ...claimView(c), siteLink: c.venueLink, documentPaths: c.evidencePaths ?? [], claimantFirstName: c.claimantFirstName, codeCameBack: c.method === "code" && c.codeCameBack })),
      };
    },

    staffDecideVenueClaim: async ({ deps, user, params, body }) =>
      deps.db.service(user.userId, async (tx) => {
        const c = await loadClaim(tx, params.claimId);
        if (!c) throw notFound("No such claim.");
        if (c.status !== "pending") throw conflict("conflict", "This claim was already decided.");
        const needsCheck = body.decision === "verify" && c.method === "code" && !c.codeCameBack;
        if (needsCheck && !(body.checkedAnotherWay && body.reason)) {
          throw conflict("conflict", "The code has not come back from the listed number. Check the claim another way, then say so and give a reason.");
        }
        if (body.decision === "verify") await verifyClaim(tx, c.id, c.placeId, c.userId, c.role);
        else await tx`update public.venue_claims set status = 'rejected', ended_at = now(), updated_at = now() where id = ${c.id}`;
        await tx`delete from public.whatsapp_claim_codes where claim_id = ${c.id} and used_at is null`;
        await audit(tx, `venue_claim.${body.decision === "verify" ? "verified" : "rejected"}`, "venue_claims", c.id, {
          by: "staff",
          ...(body.reason ? { reason: body.reason } : {}),
          ...(needsCheck ? { checked_another_way: true } : {}),
        });
        return { claim: claimView((await loadClaim(tx, c.id))!), whatsappCode: null };
      }),

    // ---- Venue WhatsApp booking opt-in -----------------------------------------------------------
    putVenueWhatsapp: async ({ deps, user, params, body }) => {
      // The version is stored as proof, so it needs final terms and a yes to exactly those.
      if (!VENUE_TERMS.final) throw conflict("conflict", VENUE_TERMS_NOT_FINAL);
      if (!body.termsAccepted || body.termsVersion !== VENUE_TERMS_VERSION) throw conflict("conflict", "Reload this page, then tick the box for the venue terms and try again.");
      await deps.limiter.hit([{ name: "venue_whatsapp.hour", windowSeconds: 3600, max: 10 }], `user:${user.userId}`);
      // Again when the database broke a deadlock, as for the page's off.
      return retrying(() => deps.db.service(user.userId, async (tx) => {
        await requireVenueStaff(tx, params.placeId, user.userId);
        const digits = digitsOf(body.whatsappNumber);
        const hash = hasher.hash(digits);
        const [claim] = await tx<{ id: string }[]>`
          select id from public.venue_claims where place_id = ${params.placeId} and status = 'verified' order by verified_at desc limit 1`;
        if (!claim) throw forbidden("Claim the venue first.");
        // Proven: the venue already wrote to us from this number (its claim code, or an earlier opt-in it confirmed).
        // Proof counts only for the current claim (a former owner's number proves nothing now) or an
        // opt-in from this number that is still on.
        const [proof] = await tx<{ ok: boolean; stopped: boolean }[]>`
          select (exists (select 1 from public.whatsapp_claim_codes where claim_id = ${claim.id} and expected_hash = ${hash} and used_at is not null)
                  or exists (select 1 from public.venue_messaging_optins where place_id = ${params.placeId} and phone_hash = ${hash}
                              and how in ('claim_flow', 'inbound_message') and opted_out_at is null)) as ok,
                 exists (select 1 from public.whatsapp_optouts where phone_hash = ${hash}) as stopped`;
        if (proof!.ok && !proof!.stopped) {
          const evidence = `venue_claims:${claim.id}:terms:${body.termsVersion}`;
          // This yes is newer than any code for another number that still waits: none of them moves the venue any more.
          await tx`delete from public.whatsapp_claim_codes where place_id = ${params.placeId} and purpose = 'optin' and used_at is null`;
          await tx`update public.whatsapp_claim_codes set booking_optin = false, updated_at = now() where place_id = ${params.placeId} and booking_optin and used_at is not null and expected_hash <> ${hash}`;
          await tx`
            insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
            values (${params.placeId}, 'whatsapp', ${`+${digits}`}, now(), 'claim_flow', ${evidence}, ${hash}, ${`user:${user.userId}`})
            on conflict (place_id, channel) do update set whatsapp_number = excluded.whatsapp_number, opted_in_at = now(), how = 'claim_flow',
              evidence_ref = excluded.evidence_ref, phone_hash = excluded.phone_hash, recorded_by = excluded.recorded_by, opted_out_at = null, off_reason = null,
              updated_at = now()`;
          await enqueueWhatsapp(tx, { name: "venue_optin", placeId: params.placeId });
          await audit(tx, "venue_whatsapp.on", "venue_messaging_optins", params.placeId, { how: "claim_flow" });
          return { whatsapp: await venueWhatsapp(tx, params.placeId) };
        }
        // Not proven yet (or the number sent STOP): the venue confirms from the number itself.
        const confirm = await issueCode(deps, tx, { claimId: claim.id, placeId: params.placeId, purpose: "optin", expectedHash: hash, numberDigits: digits, termsVersion: body.termsVersion, bookingOptIn: true });
        await audit(tx, "venue_whatsapp.pending", "venue_messaging_optins", params.placeId, {});
        return { whatsapp: { ...(await venueWhatsapp(tx, params.placeId)), state: "pending" as const, numberEndsWith: endsWith(digits), confirm } };
      }));
    },

    staffRecordVenueOptIn: async ({ deps, user, params, body }) =>
      deps.db.service(user.userId, async (tx) => {
        const [p] = await tx<{ id: string }[]>`select id from public.places where id = ${params.placeId}`;
        if (!p) throw notFound("No such venue.");
        const digits = digitsOf(body.whatsappNumber);
        const hash = hasher.hash(digits);
        // The venue's own STOP: on the opt-out list, or its last word on booking requests was a withdrawal on WhatsApp.
        const [stop] = await tx`
          select 1 where exists (select 1 from public.whatsapp_optouts where phone_hash = ${hash})
             or (select granted = false and source = 'whatsapp_reply' from public.whatsapp_consent_log
                  where phone_hash = ${hash} and kind = 'venue_booking_requests' order by seq desc limit 1)`;
        if (stop) throw conflict("conflict", "This venue sent STOP. Only the venue can turn booking requests back on: START from its WhatsApp.");
        await tx`
          insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
          values (${params.placeId}, 'whatsapp', ${`+${digits}`}, now(), ${body.how}, ${body.evidenceRef}, ${hash}, ${`staff:${user.userId}`})
          on conflict (place_id, channel) do update set whatsapp_number = excluded.whatsapp_number, opted_in_at = now(), how = excluded.how,
            evidence_ref = excluded.evidence_ref, phone_hash = excluded.phone_hash, recorded_by = excluded.recorded_by, opted_out_at = null, off_reason = null,
            updated_at = now()`;
        await enqueueWhatsapp(tx, { name: "venue_optin", placeId: params.placeId });
        await audit(tx, "venue_whatsapp.recorded", "venue_messaging_optins", params.placeId, { how: body.how });
        return { whatsapp: await venueWhatsapp(tx, params.placeId) };
      }),

    staffPauseVenueWhatsapp: async ({ deps, user, params, body }) =>
      deps.db.service(user.userId, async (tx) => {
        const rows = await tx`update public.venue_messaging_optins set paused = ${body.paused}, updated_at = now()
                               where place_id = ${params.placeId} and channel = 'whatsapp' returning id`;
        if (!rows.length) throw notFound("This venue has no WhatsApp booking set up.");
        await enqueueWhatsapp(tx, { name: "venue_optin", placeId: params.placeId });
        await audit(tx, body.paused ? "venue_whatsapp.paused" : "venue_whatsapp.resumed", "venue_messaging_optins", params.placeId, {});
        return { whatsapp: await venueWhatsapp(tx, params.placeId) };
      }),

    // ---- The person's own WhatsApp updates -------------------------------------------------------
    getMyWhatsapp: async ({ deps, user }) => ({ whatsapp: await myWhatsapp(deps, user.userId, g) }),

    putMyWhatsapp: async ({ deps, user, body }) => {
      await retrying(() => deps.db.service(user.userId, async (tx) => {
        const [u] = await tx<{ hasPhone: boolean }[]>`select phone_enc is not null as has_phone from public.users where id = ${user.userId}`;
        if (!u?.hasPhone) throw new ApiError(409, "consent_needed", "Sign in with your phone number first, so we know where to send updates.");
        await lockConsent(tx, user.userId, "whatsapp_reminders");
        await lockConsent(tx, user.userId, "marketing");
        await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values
                 (${user.userId}, 'whatsapp_reminders', true, ${body.noticeVersion}, 'app'),
                 (${user.userId}, 'marketing', ${body.marketing}, ${body.noticeVersion}, 'app')`;
        await enqueueWhatsapp(tx, { name: "contact_on", userId: user.userId, marketing: body.marketing, noticeVersion: body.noticeVersion });
      }));
      return { whatsapp: await myWhatsapp(deps, user.userId, g) };
    },

    deleteMyWhatsapp: async ({ deps, user }) => {
      await retrying(() => deps.db.service(user.userId, async (tx) => {
        await lockConsent(tx, user.userId, "whatsapp_reminders");
        await lockConsent(tx, user.userId, "marketing");
        await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values
                 (${user.userId}, 'whatsapp_reminders', false, 'wa-off-v1', 'app'),
                 (${user.userId}, 'marketing', false, 'wa-off-v1', 'app')`;
        await tellWhatsapp(tx, { name: "contact_off", userId: user.userId, noticeVersion: "wa-off-v1" });
      }));
      return { whatsapp: await myWhatsapp(deps, user.userId, g) };
    },

    // ---- The person's WhatsApp plans (free 1:1 Tilly) -------------------------------------------------
    listMyWhatsappPlans: async ({ deps, user }) => {
      const rows = await myPlanRows(deps, user.userId, null);
      return { plans: rows.map((s) => planView(s, g.displayNumber)) };
    },

    getMyWhatsappPlan: async ({ deps, user, params }) => {
      const [s] = await myPlanRows(deps, user.userId, params.planId);
      if (!s) throw notFound("We couldn't find that plan.");
      return { plan: planView(s, g.displayNumber) };
    },

    commandMyWhatsappPlan: async ({ deps, user, params, body }) => {
      await deps.limiter.hit([{ name: "wa_plan_command.hour", windowSeconds: 3600, max: 60 }], `user:${user.userId}`);
      const [s] = await myPlanRows(deps, user.userId, params.planId);
      if (!s) throw notFound("We couldn't find that plan.");
      if (s.status === "cancelled" || s.status === "closed") throw conflict("conflict", "That plan has ended.");
      // The worker would drop it: say so now. Calling a plan off is always taken.
      if (body.action !== "cancel" && (await agentOff(deps, "plan_manager", ASK_CITY))) throw conflict("conflict", OFF.chatPlan);
      await deps.db.service(user.userId, (tx) => enqueueWhatsapp(tx, { name: "people_command", planId: s.id, userId: user.userId, action: body.action }));
      return { queued: true as const };
    },

    // ---- Staff ------------------------------------------------------------------------------------
    staffListWhatsappTemplates: async ({ deps, user }) =>
      deps.db.service(user.userId, async (tx) => {
        await syncTemplates(tx);
        const rows = await tx<{ name: string; category: "utility" | "marketing"; version: number; metaStatus: "draft" | "pending" | "approved" | "rejected" | "paused"; body: string }[]>`
          select distinct on (name) name, category, version, meta_status, body from public.message_templates
           where language = 'en' order by name, version desc`;
        return {
          templates: rows
            .filter((r) => r.name in TEMPLATES)
            .map((r) => ({ name: r.name, category: r.category, version: r.version, status: r.metaStatus, body: r.body, submission: templateSubmission(TEMPLATES[r.name as TemplateName]) })),
        };
      }),

    staffSetWhatsappTemplate: async ({ deps, user, params, body }) =>
      deps.db.service(user.userId, async (tx) => {
        if (!(params.name in TEMPLATES)) throw notFound("No such template.");
        await syncTemplates(tx);
        const [r] = await tx<{ name: string; category: "utility" | "marketing"; version: number; metaStatus: "draft" | "pending" | "approved" | "rejected" | "paused"; body: string }[]>`
          update public.message_templates set meta_status = ${body.status}, updated_at = now()
           where id = (select id from public.message_templates where name = ${params.name} and language = 'en' order by version desc limit 1)
          returning name, category, version, meta_status, body`;
        await audit(tx, "whatsapp_template.status", "message_templates", params.name, { status: body.status, version: r!.version });
        return { name: r!.name, category: r!.category, version: r!.version, status: r!.metaStatus, body: r!.body, submission: templateSubmission(TEMPLATES[params.name as TemplateName]) };
      }),

    staffWhatsappStatus: async ({ deps, user }) =>
      deps.db.service(user.userId, async (tx) => {
        const [lease] = await tx<{ holder: string; leaseUntil: Date }[]>`select holder, lease_until from public.whatsapp_lease where name = 'gateway'`;
        const [n] = await tx<{ waiting: number; failed: number; stale: number; events: number; approved: number; total: number }[]>`
          select (select count(*)::int from public.whatsapp_inbound where handled_at is null) as waiting,
                 (select count(*)::int from public.jobs where kind = 'whatsapp.inbound' and state = 'failed') as failed,
                 (select count(*)::int from public.whatsapp_send_keys where state = 'claimed' and claimed_at < now() - interval '15 minutes') as stale,
                 (select count(*)::int from public.whatsapp_agent_events where consumed_at is null) as events,
                 (select count(*)::int from (select distinct on (name) name, meta_status from public.message_templates where language = 'en'
                                             order by name, version desc) t where meta_status = 'approved') as approved,
                 (select count(distinct name)::int from public.message_templates where language = 'en') as total`;
        const [day] = await tx<{ day: string; spend: number; cap: number; breaker: string }[]>`
          select to_char(day, 'YYYY-MM-DD') as day, spend_micro_usd as spend, cap_micro_usd as cap, breaker_state as breaker
            from public.budget_days where service = 'whatsapp' order by day desc limit 1`;
        return {
          enabled: cfg.enabled,
          numbers: { people: `…${endsWith(g.displayNumber)}`, venue: g.venueDisplayNumber ? `…${endsWith(g.venueDisplayNumber)}` : null },
          lease: lease ? { holder: lease.holder, until: isoReq(lease.leaseUntil) } : null,
          inboxWaiting: n!.waiting,
          inboxFailed: n!.failed,
          staleSendClaims: n!.stale,
          agentEventsOpen: n!.events,
          today: day ? { day: day.day, spendUsd: day.spend / 1e6, capUsd: day.cap / 1e6, breaker: day.breaker } : null,
          templatesApproved: n!.approved,
          templatesTotal: n!.total,
        };
      }),
  };
}

/**
 * What the app says about WhatsApp for this account. "Off" is true as soon as it is saved: the gateway asks the
 * same answer before each message (person.ts). The same rules as the list of consents (held.ts).
 */
async function myWhatsapp(deps: Deps, userId: string, g: WhatsappConfig["gateway"]) {
  return deps.db.service(userId, async (tx) => {
    const planUpdates = (await whatsappAnswer(tx, deps, userId, await latestRow(tx, userId, "whatsapp_reminders")))?.granted === true;
    const marketing = planUpdates && (await latestRow(tx, userId, "marketing"))?.granted === true;
    return { planUpdates, marketing, chatLink: `https://wa.me/${g.displayNumber}` };
  });
}

/**
 * The 1:1 plans this account started on WhatsApp (their number is linked to the account when they turn on
 * WhatsApp updates in the app). A plan is found only by its organiser's number, so another account's plan id
 * answers "not found". The rows carry phone hashes; only counts and the options leave through `planView`.
 */
async function myPlanRows(deps: Deps, userId: string, planId: string | null): Promise<Session[]> {
  const rows = await deps.db.service(userId, async (tx) => {
    const hashes = (
      await tx<{ phoneHash: string }[]>`
        select phone_hash from public.whatsapp_contacts where user_id = ${userId}
        union select phone_hash from public.whatsapp_member_links where member_ref = ${userId}`
    ).map((h) => h.phoneHash);
    if (!hashes.length) return [] as { value: Session }[];
    return tx<{ value: Session }[]>`
      select value from public.whatsapp_state
       where kind = ${PEOPLE_KIND} and value ->> 'organiser' = any(${hashes}::text[]) and (${planId}::text is null or key = ${planId})
       order by value ->> 'createdAt' desc limit 20`;
  });
  return rows.map((r) => r.value);
}

function planView(s: Session, display: string) {
  const v = summarySession(s);
  return { ...v, joinLink: `https://wa.me/${display}?text=${encodeURIComponent(`JOIN ${s.code}`)}` };
}
