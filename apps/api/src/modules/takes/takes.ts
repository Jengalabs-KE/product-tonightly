import { hideAdultTarget, leaveOut18 } from "../../lib/age";
import { isPlaceStale } from "@tonightly/contracts";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, notFound, rateLimited, unauthorised } from "../../lib/errors";
import {
  CRITERIA,
  CRITERION_LABELS,
  OPTIONAL_CRITERIA,
  TAKE_RULES,
  checkCriteria,
  checkLocation,
  checkPatterns,
  criteriaSetFor,
  AUTO_HOLD_REASONS,
  findEmails,
  hasAbusiveText,
  hasPhoneNumber,
  isCustomTag,
  normaliseCustomTag,
  takeWeight,
  weightConfigFrom,
  type AutoHoldReason,
  type NearbyTake,
  type OtherText,
  type VerificationLevel,
} from "../../../../../services/trust/src";
import { latestConsent } from "../consents/routes";
import { copyConsentedTakePhotos } from "../system/uploads";
import { takeHandler, type TakeHandlers } from "./binder";
import type { CriterionKey } from "./contract";
import {
  DAY_MS,
  autoHide,
  autoHoldsFor,
  conflictError,
  configValue,
  loadTarget,
  releaseAutoHide,
  signalHashes,
  systemReport,
  venueConflict,
  type TargetInfo,
} from "./shared";
import { googleReviewsLink, outsideLink, parseOutside } from "./outside";
import { listTakes, readTake } from "./views";

const LEVEL_RANK: Record<VerificationLevel, number> = { v0: 0, v1: 1, v2: 2, v3: 3 };

interface Limits {
  perDay: number;
  perTargetDays: number;
}
async function takeLimits(tx: Tx): Promise<Limits> {
  const c = (await configValue<Record<string, number>>(tx, "takes.limits")) ?? {};
  return {
    perDay: typeof c.per_day === "number" ? c.per_day : TAKE_RULES.perDay,
    perTargetDays: typeof c.per_target_days === "number" ? c.per_target_days : TAKE_RULES.perTargetDays,
  };
}

/**
 * The best proof of a visit the person has for this target (docs/product/06, Verification):
 * v2 a Plansy booking at the venue that the venue or our desk confirmed (never "confirmed by
 * you", plan/03 8.x), not cancelled, whose time has passed, in the last 30 days, made by the author
 * or by the Plan they said "in" to before the booked time, and not already used by as many Takes as
 * the party had seats; v1 a passed location check at the venue in the last 7 days, while the
 * location consent still stands; else v0. The evidence holds the booking ID or the check result only.
 */
async function bestEvidence(tx: Tx, userId: string, target: TargetInfo, planId: string | null): Promise<{ level: VerificationLevel; evidence: Record<string, string> }> {
  if (!target.venueId) return { level: "v0", evidence: {} };
  const lc = (await configValue<{ valid_days?: number }>(tx, "takes.location_check", target.cityId)) ?? {};
  const window =
    target.kind === "event" && target.startsAt
      ? { from: new Date(target.startsAt.getTime() - 6 * 3_600_000), to: new Date(target.startsAt.getTime() + 12 * 3_600_000) }
      : { from: new Date(Date.now() - TAKE_RULES.bookingEvidenceDays * DAY_MS), to: new Date(Date.now() + 3_600_000) };
  const [b] = await tx<{ id: string }[]>`
    select b.id from public.bookings b
     where b.place_id = ${target.venueId} and b.state in ('confirmed', 'completed') and b.confirmed_by in ('venue', 'human')
       and coalesce(b.confirmed_slot, b.requested_slot) between ${window.from} and ${window.to}
       and coalesce(b.confirmed_slot, b.requested_slot) <= now()
       and (b.requested_by = ${userId}
            or exists (select 1 from public.plan_members m where m.plan_id = b.plan_id and m.user_id = ${userId}
                        and m.join_approved and m.state = 'in' and m.created_at <= coalesce(b.confirmed_slot, b.requested_slot)
                        and m.answered_at is not null and m.answered_at <= coalesce(b.confirmed_slot, b.requested_slot)))
       and (select count(*) from public.takes o
             where o.verification_evidence ->> 'booking_id' = b.id::text and o.author_id <> ${userId} and o.deleted_at is null) < b.party_size
     order by (b.plan_id is not distinct from ${planId}::uuid) desc, coalesce(b.confirmed_slot, b.requested_slot) desc
     limit 1`;
  if (b) return { level: "v2", evidence: { booking_id: b.id } };
  // For an event, the check must fall in the event's own window (not any visit to the venue that week).
  const consent = await latestConsent(tx, userId, "location");
  const isEvent = target.kind === "event" && !!target.startsAt;
  const [c] = consent?.granted
    ? await tx<{ checkedAt: Date }[]>`
        select checked_at from public.take_location_checks
         where user_id = ${userId} and place_id = ${target.venueId} and passed
           and checked_at > now() - make_interval(days => ${lc.valid_days ?? TAKE_RULES.locationCheckDays})
           and (not ${isEvent} or checked_at between ${window.from} and ${window.to})
         order by checked_at desc limit 1`
    : [];
  // Only the result: not the day, which would say when the author was at the venue.
  if (c) return { level: "v1", evidence: { location_check: "pass" } };
  return { level: "v0", evidence: {} };
}

/** Level × new-account share. Trust is applied only when ratings are worked out (never stored on a public Take). */
async function weightFor(tx: Tx, userId: string, level: VerificationLevel): Promise<number> {
  const [u] = await tx<{ ageDays: number }[]>`
    select extract(epoch from now() - created_at) / 86400 as age_days from public.users where id = ${userId}`;
  const cfg = weightConfigFrom(await configValue(tx, "takes.weight"));
  return takeWeight({ level, accountAgeDays: Number(u?.ageDays ?? 0) }, cfg);
}

function criteriaFor(target: TargetInfo, criteria: Partial<Record<CriterionKey, number>> | undefined): Record<string, number> {
  const set = criteriaSetFor(target.kind === "event" ? { kind: "event" } : { kind: "place", category: target.category, subcategory: target.subcategory });
  const c = (criteria ?? {}) as Record<string, number>;
  const problems = checkCriteria(set, c);
  if (problems.length) throw bad("Check the criteria.", problems.map((p) => ({ path: `body.criteria.${p.key}`, message: p.message })));
  return c;
}

/**
 * Shared tags must be on the list. Typed tags are cleaned; one that matches a shared tag counts as
 * that tag, the rest wait as custom tags. Each person who uses a custom tag is counted once.
 */
async function resolveTags(tx: Tx, userId: string, tags: string[] = [], typed: string[] = []): Promise<{ tags: string[]; custom: string[] }> {
  const shared = new Set(tags);
  if (shared.size) {
    const found = await tx<{ slug: string }[]>`select slug from public.tags where slug = any (${[...shared]}::text[]) and status = 'shared'`;
    const missing = [...shared].filter((s) => !found.some((f) => f.slug === s));
    if (missing.length) throw bad("Some tags are not on the list. Send them as custom tags instead.", missing.map((m) => ({ path: "body.tags", message: m })));
  }
  const custom = new Set<string>();
  for (const [i, raw] of typed.entries()) {
    const t = normaliseCustomTag(raw);
    if (!isCustomTag(t)) {
      const why = { too_short: "too short", too_long: "longer than 30 characters", bad_characters: "letters, numbers, spaces, & ' and - only", contact_details: "no phone numbers, handles or addresses", not_allowed: "not allowed" }[t.problem];
      throw bad("Check the custom tags.", [{ path: `body.customTags.${i}`, message: `That tag is ${why}.` }]);
    }
    await tx`insert into public.tags (slug, label, tag_group, status) values (${t.slug}, ${t.label}, 'other', 'pending')
             on conflict (slug) do nothing`;
    const [tag] = await tx<{ id: string; status: string }[]>`select id, status from public.tags where slug = ${t.slug}`;
    if (tag!.status === "rejected") throw bad("Check the custom tags.", [{ path: `body.customTags.${i}`, message: "That tag can't be used." }]);
    if (tag!.status === "shared") {
      shared.add(t.slug);
      continue;
    }
    custom.add(t.slug);
    await tx`insert into public.tag_uses (tag_id, user_id) values (${tag!.id}, ${userId}) on conflict do nothing`;
    await tx`update public.tags set use_count = (select count(*) from public.tag_uses where tag_id = ${tag!.id}) where id = ${tag!.id}`;
  }
  if (shared.size > TAKE_RULES.maxTags) throw bad(`Up to ${TAKE_RULES.maxTags} tags.`);
  return { tags: [...shared], custom: [...custom].filter((s) => !shared.has(s)) };
}

function checkPhotoPaths(userId: string, photos: { path: string; dishTag?: string }[] = []): void {
  const ok = new RegExp(`^${userId}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}\\.(jpe?g|png|webp)$`, "i");
  photos.forEach((p, i) => {
    if (!ok.test(p.path) || p.path.includes(".."))
      throw bad("Check the photos.", [{ path: `body.photos.${i}.path`, message: "Upload photos to your own folder in the takes bucket first (<your id>/<file>.jpg)." }]);
    if (p.dishTag && (hasPhoneNumber(p.dishTag) || findEmails(p.dishTag).length))
      throw bad("Check the photos.", [{ path: `body.photos.${i}.dishTag`, message: "A dish name can't hold a phone number or an email address." }]);
    if (p.dishTag && hasAbusiveText(p.dishTag))
      throw bad("Check the photos.", [{ path: `body.photos.${i}.dishTag`, message: "That dish name is not allowed." }]);
  });
}

/**
 * pf37a: a photo uploaded but not posted is cleared after two days, so a form left open longer can name a
 * file that is gone. Refused, so the person can add it again. The issues name each photo by its place in what
 * was sent; the words carry no number, because the form may also show photos that were not sent. `takeId`: photos already on it are not checked.
 */
async function checkPhotosStillThere(tx: Tx, photos: { path: string }[] = [], takeId: string | null = null): Promise<void> {
  if (!photos.length) return;
  const gone = await tx<{ path: string }[]>`
    select distinct d.path from public.storage_deletions d
     where d.path = any (${photos.map((p) => p.path)}::text[]) and d.outcome = 'deleted'
       and not exists (select 1 from public.take_media m where m.storage_path = d.path and m.take_id = ${takeId}::uuid)`;
  if (!gone.length) return;
  const paths = new Set(gone.map((g) => g.path));
  const at = photos.flatMap((p, i) => (paths.has(p.path) ? [i] : []));
  throw bad(
    at.length === 1 ? "A photo waited too long and was cleared. Remove it and add it again."
      : `${at.length} photos waited too long and were cleared. Remove them and add them again.`,
    at.map((i) => ({ path: `body.photos.${i}.path`, message: "Add this photo again." })),
  );
}

/**
 * T31: the dishes as stored. Spaces are tidied and the same dish twice (any case) is kept once; a
 * name with a phone number, an email or listed words is refused with a 400 that does not repeat it.
 */
export function cleanDishes(dishes: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  dishes.forEach((raw, i) => {
    const name = raw.replace(/\s+/g, " ").trim();
    if (!name) return;
    if (hasPhoneNumber(name) || findEmails(name).length)
      throw bad("Check the dishes.", [{ path: `body.dishes.${i}`, message: "A dish name can't hold a phone number or an email address." }]);
    if (hasAbusiveText(name)) throw bad("Check the dishes.", [{ path: `body.dishes.${i}`, message: "That dish name is not allowed." }]);
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(name);
  });
  return out;
}

/** Runs the fake-review checks on a Take and files one report with every flag found. */
async function runPatterns(tx: Tx, takeId: string): Promise<string[]> {
  const [t] = await tx<{ authorId: string; targetId: string; body: string | null; createdAt: Date; ageDays: number; deviceHash: string | null; networkHash: string | null }[]>`
    select k.author_id, coalesce(k.place_id, k.event_id) as target_id, k.body, k.created_at,
           extract(epoch from k.created_at - u.created_at) / 86400 as age_days, s.device_hash, s.network_hash
      from public.takes k join public.users u on u.id = k.author_id left join public.take_signals s on s.take_id = k.id
     where k.id = ${takeId}`;
  if (!t) return [];
  const sameTarget = await tx<NearbyTake[]>`
    select k.id as take_id, k.author_id, k.created_at, coalesce(extract(epoch from k.created_at - u.created_at) / 86400, 0) as author_age_days,
           s.device_hash, s.network_hash
      from public.takes k left join public.users u on u.id = k.author_id left join public.take_signals s on s.take_id = k.id
     where coalesce(k.place_id, k.event_id) = ${t.targetId} and k.id <> ${takeId} and k.created_at > now() - interval '30 days'
       -- The author's own deleted tries are not other Takes (Undo, then post again, is not a burst).
       and not (k.deleted_at is not null and k.author_id is not distinct from ${t.authorId})
     limit 500`;
  const otherTexts = t.body
    ? await tx<OtherText[]>`
        select k.id as take_id, k.author_id, coalesce(k.place_id, k.event_id) as target_id, k.body as text
          from public.takes k
         where k.id <> ${takeId} and k.body is not null and char_length(k.body) >= 40
           and ((k.author_id = ${t.authorId} and k.created_at > now() - interval '90 days')
                or (k.author_id is distinct from ${t.authorId} and k.created_at > now() - interval '14 days'))
         order by k.created_at desc limit 1000`
    : [];
  const flags = checkPatterns({
    takeId,
    authorId: t.authorId,
    targetId: t.targetId,
    text: t.body,
    createdAt: t.createdAt,
    authorAgeDays: Number(t.ageDays),
    deviceHash: t.deviceHash,
    networkHash: t.networkHash,
    sameTarget: sameTarget.map((s) => ({ ...s, authorAgeDays: Number(s.authorAgeDays) })),
    otherTexts,
  });
  const codes = flags.map((f) => f.code);
  await tx`update public.take_signals set flags = ${codes}::text[] where take_id = ${takeId}`;
  if (flags.length) {
    await systemReport(tx, { table: "takes", id: takeId, reason: "pattern", source: "pattern", detail: { flags } });
  }
  return codes;
}

/**
 * After any write: the automatic checks on the text. A phone number or listed words hide the Take
 * until a person checks; taking them out releases that hold (`openHolds`: the holds open before).
 */
async function textChecks(tx: Tx, takeId: string, authorId: string, text: string | null, openHolds: AutoHoldReason[]): Promise<void> {
  const holds = autoHoldsFor(text);
  for (const reason of holds) await autoHide(tx, { table: "takes", id: takeId, authorId, reason });
  for (const reason of AUTO_HOLD_REASONS) {
    if (!holds.includes(reason) && openHolds.includes(reason)) await releaseAutoHide(tx, "takes", takeId, reason);
  }
  if (text && findEmails(text).length) {
    await systemReport(tx, { table: "takes", id: takeId, reason: "email_address", source: "auto", detail: { found: "email_address" } });
  }
}

const HOW_RATINGS_WORK =
  "The Plansy rating is the average of Takes posted on Plansy. A Take backed by a visit counts twice, " +
  "one backed by a Plansy booking or a receipt three times, and new accounts count less for their first 30 days. " +
  "Under 5 Takes we show \"New on Plansy\" and the Takes instead of a number. Ratings from other sites have their own " +
  "rows and are never mixed in. Ads and payments never change a rating or a Take.";

export const takeCoreHandlers: TakeHandlers = {
  createTake: takeHandler("createTake", async ({ deps, user, body, deviceId, ip }) => {
    const takeId = await deps.db.service(user.userId, async (tx) => {
      // One writer per person at a time, so two posts at once cannot slip past the daily limit.
      await tx`select id from public.users where id = ${user.userId} for update`;
      const target = await loadTarget(tx, body);
      if (!target.live) throw notFound(target.kind === "place" ? "That place isn't listed." : "That event isn't listed.");
      if (target.kind === "event" && target.startsAt && target.startsAt.getTime() > Date.now())
        throw conflict("conflict", "You can write a Take once the event has started.");
      const coi = await venueConflict(tx, user.userId, target);
      if (coi) throw conflictError(coi);

      const lim = await takeLimits(tx);
      const recent = await tx<{ createdAt: Date }[]>`
        select created_at from public.takes where author_id = ${user.userId} and created_at > now() - interval '24 hours'
         order by created_at asc`;
      if (recent.length >= lim.perDay) {
        const wait = Math.ceil((recent[recent.length - lim.perDay]!.createdAt.getTime() + DAY_MS - Date.now()) / 1000);
        throw rateLimited(Math.max(1, wait));
      }
      // A Take the author deleted (Undo or Delete) no longer counts, unless it was hidden when they
      // deleted it, or a person's or a venue's report on it is still open: deleting and posting
      // again must not get round a hide or a report. Reports the system files do not count.
      const [dup] = await tx<{ createdAt: Date; deleted: boolean; hidden: boolean }[]>`
        select created_at, deleted_at is not null as deleted, status <> 'live' as hidden from public.takes k
         where author_id = ${user.userId} and created_at > now() - make_interval(days => ${lim.perTargetDays})
           and (place_id = ${body.placeId ?? null}::uuid or event_id = ${body.eventId ?? null}::uuid)
           and (deleted_at is null or status <> 'live'
                or exists (select 1 from public.reports r where r.target_table = 'takes' and r.target_id = k.id
                             and r.status in ('open', 'reviewing') and r.source in ('user', 'venue')))
         order by created_at desc limit 1`;
      if (dup) {
        const next = new Date(dup.createdAt.getTime() + lim.perTargetDays * DAY_MS).toISOString().slice(0, 10);
        throw conflict(
          "conflict",
          !dup.deleted
            ? `You already have a Take here. Edit that one, or post a new one from ${next}.`
            : dup.hidden
              ? `Your last Take here was hidden before you deleted it. You can post a new one from ${next}.`
              : "Our team is still checking your last Take here.",
        );
      }
      if (body.planId) {
        const [m] = await tx`select 1 from public.plan_members where plan_id = ${body.planId} and user_id = ${user.userId}`;
        if (!m) throw notFound("No such Plan.");
      }

      const criteria = criteriaFor(target, body.criteria);
      const { tags, custom } = await resolveTags(tx, user.userId, body.tags, body.customTags);
      checkPhotoPaths(user.userId, body.photos);
      await checkPhotosStillThere(tx, body.photos);
      const dishes = cleanDishes(body.dishes);
      const { level, evidence } = await bestEvidence(tx, user.userId, target, body.planId ?? null);
      const weight = await weightFor(tx, user.userId, level);
      const text = body.text ? body.text : null;

      const [row] = await tx<{ id: string }[]>`
        insert into public.takes (author_id, place_id, event_id, plan_id, overall, criteria, body, language, tags, custom_tags, dishes,
                                  verification_level, verification_evidence, weight, is_safety_report, visited_on)
        values (${user.userId}, ${body.placeId ?? null}, ${body.eventId ?? null}, ${body.planId ?? null}, ${body.overall},
                ${tx.json(criteria)}, ${text}, ${body.language ?? null}, ${tags}::text[], ${custom}::text[], ${dishes}::text[],
                ${level}, ${tx.json(evidence)}, ${weight}, ${body.isSafetyReport ?? false}, current_date)
        returning id`;
      const id = row!.id;
      // clock_timestamp(): each photo gets its own time, so they show in the order the author chose.
      // ps204: the photos show on the place page only with the author's tick (off by default).
      const consent = body.photoConsent === true;
      for (const p of body.photos ?? []) {
        await tx`insert into public.take_media (take_id, storage_path, dish_tag, created_at, share_consent, share_consent_at)
                 values (${id}, ${p.path}, ${p.dishTag ?? null}, clock_timestamp(), ${consent}, ${consent ? new Date() : null})`;
      }
      const sig = signalHashes(deps, deviceId, ip);
      await tx`insert into public.take_signals (take_id, device_hash, network_hash) values (${id}, ${sig.device}, ${sig.network})`;
      if (body.draftId) {
        // The draft and its voice note go once the Take is posted (docs/product/12).
        await tx`delete from public.take_drafts where id = ${body.draftId} and author_id = ${user.userId}`;
      }
      await textChecks(tx, id, user.userId, text, []);
      if (body.isSafetyReport) {
        await systemReport(tx, { table: "takes", id, reason: "safety_report", source: "auto", detail: { by: "author" } });
      }
      await runPatterns(tx, id);
      return id;
    });
    // ps204: the place-page copy of each consented photo (never fails the post).
    if (body.photoConsent) await copyConsentedTakePhotos(deps, takeId).catch(() => 0);
    const take = await readTake(deps, user.userId, takeId);
    return { take: take! };
  }),

  updateTake: takeHandler("updateTake", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [k] = await tx<{ authorId: string | null; placeId: string | null; eventId: string | null; planId: string | null; status: string; body: string | null; verificationLevel: VerificationLevel; isSafetyReport: boolean }[]>`
        select author_id, place_id, event_id, plan_id, status, body, verification_level, is_safety_report from public.takes
         where id = ${params.takeId} and deleted_at is null for update`;
      if (!k || k.authorId !== user.userId) throw notFound("No such Take.");
      if (k.status === "removed") throw conflict("conflict", "This Take was removed. You can appeal from your notices.");
      const openHolds = (
        await tx<{ reason: AutoHoldReason }[]>`select reason from public.reports where target_table = 'takes' and target_id = ${params.takeId}
                                                and reason = any (${[...AUTO_HOLD_REASONS]}::text[]) and status = 'open' and decided_by is null`
      ).map((r) => r.reason);
      const target = await loadTarget(tx, { placeId: k.placeId, eventId: k.eventId });
      const set: Record<string, unknown> = {};
      if (body.overall !== undefined) set.overall = body.overall;
      if (body.criteria !== undefined) set.criteria = tx.json(criteriaFor(target, body.criteria));
      if (body.text !== undefined) set.body = body.text ? body.text : null;
      if (body.language !== undefined) set.language = body.language;
      if (body.commentsOff !== undefined) set.comments_off = body.commentsOff;
      if (body.isSafetyReport !== undefined) set.is_safety_report = body.isSafetyReport;
      if (body.tags !== undefined || body.customTags !== undefined) {
        const [cur] = await tx<{ tags: string[]; customTags: string[] }[]>`select tags, custom_tags from public.takes where id = ${params.takeId}`;
        const r = await resolveTags(tx, user.userId, body.tags ?? cur!.tags, body.customTags ?? []);
        set.tags = r.tags;
        set.custom_tags = body.customTags !== undefined ? r.custom : [...new Set([...cur!.customTags, ...r.custom])];
      }
      if (body.dishes !== undefined) set.dishes = cleanDishes(body.dishes);
      if (body.photos !== undefined) {
        checkPhotoPaths(user.userId, body.photos);
        await checkPhotosStillThere(tx, body.photos, params.takeId);
        // ps204: a photo added by an edit starts with consent off, unless this same request sends
        // photoConsent: true. The earlier tick cannot cover a picture that did not exist then.
        // Photos the Take already had keep their own consent (unless photoConsent is sent below).
        const consent = body.photoConsent === true;
        const keep = body.photos.map((p) => p.path);
        await tx`delete from public.take_media where take_id = ${params.takeId} and not (storage_path = any (${keep}::text[]))`;
        for (const p of body.photos) {
          // The new order is the order sent (see createTake).
          const [has] = await tx`update public.take_media set dish_tag = ${p.dishTag ?? null}, created_at = clock_timestamp()
                                  where take_id = ${params.takeId} and storage_path = ${p.path} returning id`;
          if (!has) {
            await tx`insert into public.take_media (take_id, storage_path, dish_tag, created_at, share_consent, share_consent_at)
                     values (${params.takeId}, ${p.path}, ${p.dishTag ?? null}, clock_timestamp(), ${consent}, ${consent ? new Date() : null})`;
          }
        }
      }
      if (body.photoConsent !== undefined) {
        // Giving or withdrawing consent covers every photo of the Take; withdrawing takes them off
        // the place page at once. Not an edit of the Take's words, so it is not dated.
        await tx`update public.take_media set share_consent = ${body.photoConsent}, share_consent_at = ${body.photoConsent ? new Date() : null}
                  where take_id = ${params.takeId} and share_consent is distinct from ${body.photoConsent}`;
      }
      // Content changes are dated; switching comments off is not an edit.
      const content = ["overall", "criteria", "body", "tags", "custom_tags", "dishes", "language"].some((c) => c in set) || body.photos !== undefined;
      // A better proof of the visit than before (a booking confirmed since) lifts the level; never lowers it.
      const best = await bestEvidence(tx, user.userId, target, k.planId);
      if (LEVEL_RANK[best.level] > LEVEL_RANK[k.verificationLevel]) {
        set.verification_level = best.level;
        set.verification_evidence = tx.json(best.evidence);
      }
      set.weight = await weightFor(tx, user.userId, (set.verification_level as VerificationLevel | undefined) ?? k.verificationLevel);
      if (content) set.edited_at = new Date();
      const cols = Object.keys(set);
      await tx`update public.takes set ${tx(set as Record<string, never>, cols)} where id = ${params.takeId}`;
      const text = "body" in set ? (set.body as string | null) : k.body;
      if ("body" in set) await textChecks(tx, params.takeId, user.userId, text, openHolds);
      if (body.isSafetyReport && !k.isSafetyReport) {
        await systemReport(tx, { table: "takes", id: params.takeId, reason: "safety_report", source: "auto", detail: { by: "author" } });
      }
      if ("body" in set) await runPatterns(tx, params.takeId);
    });
    // ps204: copies for newly consented photos; a copy that failed before is tried again here.
    await copyConsentedTakePhotos(deps, params.takeId).catch(() => 0);
    const take = await readTake(deps, user.userId, params.takeId);
    return { take: take! };
  }),

  deleteTake: takeHandler("deleteTake", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [k] = await tx<{ status: string }[]>`
        select status from public.takes where id = ${params.takeId} and author_id = ${user.userId} and deleted_at is null for update`;
      if (!k) throw notFound("No such Take.");
      // A Take removed for breaking the rules stays on record (trust, "We removed X reviews"), and so
      // does one a moderator hid while the case is open: appeal instead.
      if (k.status === "removed") throw conflict("conflict", "This Take was removed by our team. You can appeal from your notices.");
      if (k.status === "hidden_pending") {
        const [held] = await tx`select 1 from public.reports where target_table = 'takes' and target_id = ${params.takeId}
                                 and status = 'reviewing'`;
        if (held) throw conflict("conflict", "Our team is checking this Take. You can delete it once they have decided, or appeal from your notices.");
      }
      await tx`update public.takes set deleted_at = now() where id = ${params.takeId}`;
    });
    return { ok: true as const };
  }),

  getTake: takeHandler("getTake", async ({ deps, auth, params, c }) => {
    const take = await readTake(deps, auth?.userId ?? null, params.takeId, await leaveOut18(deps, auth?.userId, c));
    if (!take) throw notFound("No such Take.");
    return { take };
  }),

  listPlaceTakes: takeHandler("listPlaceTakes", async ({ deps, auth, params, query, c }) => {
    await hideAdultTarget(deps, auth?.userId, params, c);
    if (query.view === "network" && !auth) throw unauthorised("Sign in to see Takes from people you follow.");
    return listTakes(deps, auth?.userId ?? null, { placeId: params.placeId, network: query.view === "network" }, query);
  }),

  getPopularDishes: takeHandler("getPopularDishes", async ({ deps, auth, params, query, c }) => {
    await hideAdultTarget(deps, auth?.userId, params, c);
    // The function applies every rule itself: a live place with no takedown, live public Takes only,
    // two different people per dish. It gives names and counts, never who.
    const rows = await deps.db.service(null, (tx) => tx<{ name: string; takes: number }[]>`
      select name, takes from private.place_popular_dishes(${params.placeId}::uuid, ${query.limit ?? 8})`);
    return { placeId: params.placeId, dishes: rows.map((r) => ({ name: r.name, takes: Number(r.takes) })) };
  }),

  listEventTakes: takeHandler("listEventTakes", async ({ deps, auth, params, query, c }) => {
    await hideAdultTarget(deps, auth?.userId, params, c);
    if (query.view === "network" && !auth) throw unauthorised("Sign in to see Takes from people you follow.");
    return listTakes(deps, auth?.userId ?? null, { eventId: params.eventId, network: query.view === "network" }, query);
  }),

  listUserTakes: takeHandler("listUserTakes", async ({ deps, auth, params, query, c }) =>
    listTakes(deps, auth?.userId ?? null, { authorId: params.userId }, query, await leaveOut18(deps, auth?.userId, c)),
  ),

  listMyTakes: takeHandler("listMyTakes", async ({ deps, user, query }) => listTakes(deps, user.userId, { mine: true }, query)),

  getPlaceRatings: takeHandler("getPlaceRatings", async ({ deps, auth, params, c }) => {
    await hideAdultTarget(deps, auth?.userId, params, c);
    const stats = await deps.db.service(null, async (tx) => {
      const [p] = await tx<{ live: boolean; minN: number | null }[]>`
        select private.place_is_live(id) as live, (private.config_value('ratings.min_takes_for_number', city_id) #>> '{}')::int as min_n
          from public.places where id = ${params.placeId}`;
      if (!p?.live) throw notFound("That place isn't listed.");
      const [s] = await tx<{ tonightlyRating: number | null; criteriaAverages: Record<string, { avg: number; n: number }>; takeCounts: Record<string, number>; takeCount: number; ratingSpread: Record<string, number>; takesRemoved90d: number }[]>`
        select tonightly_rating::float8 as tonightly_rating, criteria_averages, take_counts, take_count, rating_spread, takes_removed_90d
          from public.place_stats where place_id = ${params.placeId}`;
      // The outside rating: the function applies every switch itself (never read the tables directly).
      const [v] = await tx<{ items: unknown }[]>`select private.place_vendor_ratings(${params.placeId}::uuid, null) as items`;
      // Only `system = 'google'` holds Google place IDs (b08_03, source "place ID only"); vendor and
      // fixture IDs are never sent to Google. A paused or opted-out Google source gives no link.
      const [g] = await tx<{ externalId: string; name: string }[]>`
        select e.external_id, pl.name from public.place_external_ids e
          join public.places pl on pl.id = e.place_id
          join public.sources s on s.key = 'google' and not s.paused and not s.opted_out
         where e.place_id = ${params.placeId} and e.system = 'google'
         order by e.updated_at desc limit 1`;
      return { s, minN: p.minN ?? TAKE_RULES.minTakesForNumber, vendor: v?.items, google: g ?? null };
    });
    const reviewsLink = stats.google ? googleReviewsLink(stats.google.externalId, stats.google.name) : null;
    const parsed = parseOutside(stats.vendor);
    const outside = parsed ? { ...parsed, moreUrl: outsideLink(parsed, reviewsLink) } : null;
    const s = stats.s;
    const counts = s?.takeCounts ?? {};
    const n = s?.takeCount ?? 0;
    const lvl = { v0: counts.v0 ?? 0, v1: counts.v1 ?? 0, v2: counts.v2 ?? 0, v3: counts.v3 ?? 0 };
    const rated = n >= stats.minN && s?.tonightlyRating !== null && s?.tonightlyRating !== undefined;
    const spread = s?.ratingSpread ?? {};
    let friends: { rating: number; count: number } | null = null;
    if (auth) {
      const [f] = await deps.db.asUser(auth.userId, (tx) => tx<{ avg: number | null; n: number }[]>`
        select avg(k.overall)::float8 as avg, count(*)::int as n from public.takes k
         where k.place_id = ${params.placeId} and k.status = 'live' and k.deleted_at is null
           and private.audience_allows(k.author_id, 'takes')
           and k.author_id in (select followed_id from public.follows where follower_id = ${auth.userId})`);
      if (f && f.n > 0 && f.avg !== null) friends = { rating: Math.round(f.avg * 10) / 10, count: f.n };
    }
    const rating = rated ? Math.round(Number(s!.tonightlyRating) * 10) / 10 : null;
    return {
      placeId: params.placeId,
      tonightly: {
        state: rated ? ("rated" as const) : ("new" as const),
        label: rated ? `${rating!.toFixed(1)} from ${n} Takes` : "New on Plansy",
        rating,
        count: n,
        verifiedShare: n ? Math.round(((lvl.v1 + lvl.v2 + lvl.v3) / n) * 100) / 100 : 0,
        byLevel: lvl,
        spread: { "1": spread["1"] ?? 0, "2": spread["2"] ?? 0, "3": spread["3"] ?? 0, "4": spread["4"] ?? 0, "5": spread["5"] ?? 0 },
        criteria: rated
          ? Object.entries(s!.criteriaAverages ?? {}).map(([key, v]) => ({
              key,
              label: CRITERION_LABELS[key as keyof typeof CRITERION_LABELS] ?? key,
              average: Math.round(Number(v.avg) * 10) / 10,
              count: Number(v.n),
            }))
          : [],
      },
      friends,
      removedForRules: s && s.takesRemoved90d > 0 ? s.takesRemoved90d : null,
      howRatingsWork: HOW_RATINGS_WORK,
      outside,
      reviewsLink,
    };
  }),

  getCriteria: takeHandler("getCriteria", async ({ deps, query }) => {
    const target = await deps.db.service(null, (tx) => loadTarget(tx, query));
    if (!target.live) throw notFound("That isn't listed.");
    const set = criteriaSetFor(target.kind === "event" ? { kind: "event" } : { kind: "place", category: target.category, subcategory: target.subcategory });
    return {
      set,
      criteria: CRITERIA[set].map((key) => ({ key, label: CRITERION_LABELS[key] })),
      optional: OPTIONAL_CRITERIA.map((key) => ({ key, label: CRITERION_LABELS[key] })),
    };
  }),

  listTags: takeHandler("listTags", async ({ deps }) => {
    const rows = await deps.db.asAnon((tx) => tx<{ slug: string; label: string; tagGroup: string }[]>`
      select slug, label, tag_group from public.tags where status = 'shared' order by tag_group, label`);
    const groups = new Map<string, { slug: string; label: string }[]>();
    for (const r of rows) groups.set(r.tagGroup, [...(groups.get(r.tagGroup) ?? []), { slug: r.slug, label: r.label }]);
    return { groups: [...groups].map(([group, tags]) => ({ group, tags })) };
  }),

  createLocationCheck: takeHandler("createLocationCheck", async ({ deps, user, body }) => {
    const row = await deps.db.service(user.userId, async (tx) => {
      // Read in the save's own transaction, so a withdrawal cannot land in between.
      const consent = await latestConsent(tx, user.userId, "location");
      if (!consent?.granted) throw new ApiError(403, "consent_needed", "Say yes to sharing your location first. We keep only whether you were there, never where.");
      const target = await loadTarget(tx, { placeId: body.placeId });
      if (!target.live || target.lat === null || target.lng === null) throw notFound("That place isn't listed.");
      const cfg = (await configValue<{ radius_m?: number; max_accuracy_m?: number; valid_days?: number; unknown_hours_pass?: boolean }>(tx, "takes.location_check", target.cityId)) ?? {};
      const now = new Date();
      // Hours older than the shared 7-day limit are not known, and unknown hours pass: nobody is turned away on old hours.
      const [checked] = await tx<{ lastVerified: Date | null }[]>`select last_verified from public.places where id = ${body.placeId}`;
      const hours = isPlaceStale(iso(checked?.lastVerified ?? null), now) ? null : target.hours;
      let result = checkLocation(
        { phone: body.location, accuracyM: body.accuracyM, venue: { lat: target.lat, lng: target.lng }, hours, at: now, timeZone: target.timeZone },
        cfg.radius_m ?? TAKE_RULES.locationRadiusM,
        cfg.max_accuracy_m ?? TAKE_RULES.locationMaxAccuracyM,
      );
      if (result.passed && !result.hoursKnown && cfg.unknown_hours_pass === false) result = { passed: false, why: "closed" };
      // Only a passed result is stored, and never the position in the request. A failed check is not kept.
      if (!result.passed) return { id: null, checkedAt: now, result, validDays: 0 };
      const [r] = await tx<{ id: string; checkedAt: Date }[]>`
        insert into public.take_location_checks (user_id, place_id, passed, hours_known)
        values (${user.userId}, ${body.placeId}, true, ${result.hoursKnown})
        returning id, checked_at`;
      return { ...r!, result, validDays: cfg.valid_days ?? TAKE_RULES.locationCheckDays };
    });
    return {
      check: {
        id: row.id,
        placeId: body.placeId,
        passed: row.result.passed,
        why: row.result.passed ? null : row.result.why,
        checkedAt: isoReq(row.checkedAt),
        validUntil: row.result.passed ? iso(new Date(row.checkedAt.getTime() + row.validDays * DAY_MS)) : null,
      },
    };
  }),
};
