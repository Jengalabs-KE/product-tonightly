import type { z } from "zod";
import type { FoodFacts, Privacy, Profile, PublicProfile, Sensitive } from "@tonightly/contracts";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { loadMe, loadMeTx } from "../auth/accounts";
import { tasteFromOnboarding, tilesFromTags } from "../../../../../packages/ranking/src/taste";
import { latestConsent } from "../consents/routes";
import { lockPersonalisation, personalisationCopy, readConsent, refuseAfterNo, syncPersonalisationCopy } from "../consents/switch";

type ProfileT = z.infer<typeof Profile>;
type SensitiveT = z.infer<typeof Sensitive>;
type FoodFactsT = z.infer<typeof FoodFacts>;
type PublicProfileT = z.infer<typeof PublicProfile>;

type PrivacyT = z.infer<typeof Privacy>;
type DbPrivacy = { visits: PrivacyT["visits"]; takes: PrivacyT["takes"]; plans: PrivacyT["plans"]; hide_from_search: boolean };
const DEFAULT_PRIVACY: DbPrivacy = { visits: "friends", takes: "everyone", plans: "friends", hide_from_search: false };

/** The database keeps B08's snake_case keys; the contract speaks camelCase. */
const privacyOut = (p: DbPrivacy): PrivacyT => ({ visits: p.visits, takes: p.takes, plans: p.plans, hideFromSearch: p.hide_from_search });
function privacyIn(cur: DbPrivacy, p: Partial<PrivacyT>): DbPrivacy {
  return {
    visits: p.visits ?? cur.visits,
    takes: p.takes ?? cur.takes,
    plans: p.plans ?? cur.plans,
    hide_from_search: p.hideFromSearch ?? cur.hide_from_search,
  };
}

/** Whether two lists hold the same facts, in any order. */
const sameFacts = (a: string[], b: string[]) => new Set(a).size === new Set(b).size && a.every((x) => b.includes(x));
const sameFood = (a: FoodFactsT, b: FoodFactsT) => sameFacts(a.allergies, b.allergies) && sameFacts(a.diet, b.diet) && sameFacts(a.faithRules, b.faithRules);

/** What the sign-up page of app builds before `was` has a button for: a need shows as ticked only when all of it is saved. */
const SIGN_UP_NEEDS = [["halal"], ["vegetarian"], ["no_pork"], ["peanut", "tree_nut"], ["gluten"]];
/**
 * What such a build's save leaves out and its sign-up page has no button for. That page may not have read the account,
 * and the same build's Privacy page sends the same body for a real removal: the two cannot be told apart.
 */
function leftOutUnseen(cur: FoodFactsT, sent: Partial<FoodFactsT>): string[] {
  const saved = [...cur.allergies, ...cur.diet, ...cur.faithRules];
  const shown = new Set(SIGN_UP_NEEDS.filter((n) => n.every((k) => saved.includes(k))).flat());
  return (["allergies", "diet", "faithRules"] as const).flatMap((l) => {
    const list = sent[l];
    return list ? cur[l].filter((k) => !list.includes(k) && !shown.has(k)) : [];
  });
}

/** Fields of the sensitive profile's row that are plain limits. The rest needs the sensitive_profile consent. */
const NOT_SENSITIVE: ReadonlySet<string> = new Set<keyof SensitiveT>(["maxSpendMinor", "currency", "cantTravelAreaIds"]);

async function readDbProfile(tx: Tx, userId: string) {
  const [p] = await tx<{ bio: string | null; favouriteCuisine: string | null; homeAreaId: string | null; persona: ProfileT["persona"]; privacy: DbPrivacy }[]>`
    select bio, favourite_cuisine, home_area_id, persona, privacy from public.user_profiles where user_id = ${userId}`;
  return p ?? { bio: null, favouriteCuisine: null, homeAreaId: null, persona: null, privacy: DEFAULT_PRIVACY };
}

async function readProfile(tx: Tx, userId: string): Promise<ProfileT> {
  const p = await readDbProfile(tx, userId);
  return { ...p, privacy: privacyOut({ ...DEFAULT_PRIVACY, ...p.privacy }) };
}

async function readSensitive(tx: Tx, userId: string): Promise<SensitiveT | null> {
  const [s] = await tx<(Omit<SensitiveT, "dateOfBirth"> & { dateOfBirth: string | null })[]>`
    select allergies, intolerances, diet, faith_rules, to_char(date_of_birth, 'YYYY-MM-DD') as date_of_birth,
           usual_start_areas, usual_spend_minor, currency,
           max_spend_minor, cant_travel_areas as cant_travel_area_ids
      from public.user_sensitive where user_id = ${userId}`;
  return s ?? null;
}

/** Public profiles through the view, as the caller: hidden and blocked people never come back. */
export async function publicProfiles(tx: Tx, ids: string[]): Promise<PublicProfileT[]> {
  if (ids.length === 0) return [];
  return tx<PublicProfileT[]>`
    select id, handle, first_name, photo_path, city_id, kind, bio, favourite_cuisine, persona
      from public.public_profiles where id = any(${ids}::uuid[]) order by first_name, id`;
}

export const userHandlers: Handlers = {
  getMe: handler("getMe", ({ deps, user }) => loadMe(deps, user.userId)),

  updateMe: handler("updateMe", async ({ deps, user, body }) => {
    if (body.photoPath !== undefined && body.photoPath !== null) {
      // The same rule the database applies to direct writes: a file in your own folder.
      const p = body.photoPath;
      if (!p.startsWith(`${user.userId}/`) || p.includes("..") || p.length <= user.userId.length + 1)
        throw bad("A profile photo must be a file in your own folder.");
    }
    if (body.handle !== undefined && user.kind === "guest") throw new ApiError(403, "guest_not_allowed", "Get the app to pick a handle.");
    return deps.db.service(user.userId, async (tx) => {
      const sets: Record<string, unknown> = {};
      if (body.firstName !== undefined) sets.first_name = body.firstName;
      if (body.handle !== undefined) sets.handle = body.handle;
      if (body.cityId !== undefined) sets.city_id = body.cityId;
      if (body.language !== undefined) sets.language = body.language;
      // "I'm under 18" is kept as its own value (pxanyage). An installed app from before it can still send the old
      // 18 or older answer: there, a "no" says the same thing. Its "yes" is a sign-in tick, so it never switches the protection off: only the
      // person's own switch does. Taking it back leaves no answer, never a "yes".
      const under18 = body.saidUnder18 ?? (body.declared18Plus === false ? true : undefined);
      if (under18 !== undefined) sets.said_under_18 = under18;
      if (under18) sets.declared_18_plus = false;
      else if (body.declared18Plus !== undefined) sets.declared_18_plus = tx`${body.declared18Plus} and not said_under_18`;
      if (body.photoPath !== undefined) sets.photo_path = body.photoPath;
      if (Object.keys(sets).length) {
        try {
          await tx`update public.users set ${tx(sets)}, updated_at = now() where id = ${user.userId}`;
        } catch (e) {
          if ((e as { code?: string }).code === "23505") throw conflict("conflict", "That handle is taken.");
          throw e;
        }
      }
      return loadMeTx(tx, user.userId);
    });
  }),

  getMyProfile: handler("getMyProfile", ({ deps, user }) => deps.db.asUser(user.userId, (tx) => readProfile(tx, user.userId))),

  updateMyProfile: handler("updateMyProfile", ({ deps, user, body }) =>
    deps.db.asUser(user.userId, async (tx) => {
      const cur = await readDbProfile(tx, user.userId);
      const next = {
        bio: body.bio !== undefined ? body.bio : cur.bio,
        favourite_cuisine: body.favouriteCuisine !== undefined ? body.favouriteCuisine : cur.favouriteCuisine,
        home_area_id: body.homeAreaId !== undefined ? body.homeAreaId : cur.homeAreaId,
        persona: body.persona !== undefined ? body.persona : cur.persona,
        privacy: privacyIn({ ...DEFAULT_PRIVACY, ...cur.privacy }, body.privacy ?? {}),
      };
      await tx`insert into public.user_profiles (user_id, bio, favourite_cuisine, home_area_id, persona, privacy)
               values (${user.userId}, ${next.bio}, ${next.favourite_cuisine}, ${next.home_area_id}, ${next.persona}, ${tx.json(next.privacy)})
               on conflict (user_id) do update set bio = excluded.bio, favourite_cuisine = excluded.favourite_cuisine,
                 home_area_id = excluded.home_area_id, persona = excluded.persona, privacy = excluded.privacy, updated_at = now()`;
      return readProfile(tx, user.userId);
    }),
  ),

  // Owner only. Read and written as the person, under their own row-level policy.
  getMySensitive: handler("getMySensitive", async ({ deps, user }) => ({
    sensitive: await deps.db.asUser(user.userId, (tx) => readSensitive(tx, user.userId)),
  })),

  putMySensitive: handler("putMySensitive", async ({ deps, user, body }) => {
    const { was, ...fields } = body;
    return {
      sensitive: await deps.db.asUser(user.userId, async (tx) => {
        // Read in the save's own transaction, so a withdrawal cannot land in between.
        const consent = await latestConsent(tx, user.userId, "sensitive_profile");
        // The spending limit and the areas are not health or belief facts: they need no such yes (as in a Plan's needs).
        if (!consent?.granted && Object.keys(fields).some((k) => !NOT_SENSITIVE.has(k)))
          throw new ApiError(403, "consent_needed", "Say yes to keeping your allergies, diet and faith rules first (sensitive_profile).");
        // One save at a time for each person: the row is read, changed and written back whole. The lock is its own
        // statement, so the read after it sees a save that finished while this one waited.
        await tx`select pg_advisory_xact_lock(hashtext(${`user_sensitive:${user.userId}`}))`;
        const cur = (await readSensitive(tx, user.userId)) ?? {
          allergies: [], intolerances: [], diet: [], faithRules: [], dateOfBirth: null, usualStartAreas: [], usualSpendMinor: null, currency: null,
          maxSpendMinor: null, cantTravelAreaIds: [],
        };
        if (was && !sameFood(was, cur)) throw conflict("conflict", "Your food needs changed somewhere else. Look at them again, then save.");
        const n = { ...cur, ...fields };
        // An older app build does not say what its lists are based on. One that leaves out a fact its sign-up page cannot
        // show is refused whole: nothing is lost, and it never says "saved" for something that was not removed. Once its
        // page has read the account it sends those facts too, and saves. Turning food needs off still deletes everything.
        if (!was && leftOutUnseen(cur, fields).length > 0)
          throw conflict("conflict", "Not saved. Your account holds a food need that this version of the app can't take off. Go back and open this page again, or update the app.");
        await tx`insert into public.user_sensitive (user_id, allergies, intolerances, diet, faith_rules, date_of_birth,
                                                    usual_start_areas, usual_spend_minor, currency, max_spend_minor, cant_travel_areas)
                 values (${user.userId}, ${n.allergies}, ${n.intolerances}, ${n.diet}, ${n.faithRules}, ${n.dateOfBirth},
                         ${n.usualStartAreas}, ${n.usualSpendMinor}, ${n.currency}, ${n.maxSpendMinor}, ${n.cantTravelAreaIds})
                 on conflict (user_id) do update set allergies = excluded.allergies, intolerances = excluded.intolerances,
                   diet = excluded.diet, faith_rules = excluded.faith_rules, date_of_birth = excluded.date_of_birth,
                   usual_start_areas = excluded.usual_start_areas, usual_spend_minor = excluded.usual_spend_minor,
                   currency = excluded.currency, max_spend_minor = excluded.max_spend_minor,
                   cant_travel_areas = excluded.cant_travel_areas, updated_at = now()`;
        return readSensitive(tx, user.userId);
      }),
    };
  }),

  // Read back for Interests on a new sign-in: a save there replaces the whole pick, so the app must know it first.
  getMyTaste: handler("getMyTaste", ({ deps, user }) =>
    deps.db.service(user.userId, async (tx) => {
      // After a no the profile is on its way out (consents/cleanup.ts): it is not read any more.
      if ((await readConsent(tx, user.userId, "personalisation"))?.granted === false) return { tiles: null };
      const [t] = await tx<{ tags: string[] }[]>`select top_tags as tags from public.taste_profiles where user_id = ${user.userId}`;
      return { tiles: t ? tilesFromTags(t.tags) : null };
    }),
  ),

  // The sign-up taste pick (pb2). Stored through ranking.set_onboarding_taste, which never replaces a
  // learned profile. The profile's personalisation copy then follows the person's latest C-PER answer
  // (no answer means not used), so a taste pick alone never turns personalisation on. After a no the pick
  // is not stored (`saved` is false); the answer is still 200, so sign-up goes on.
  putMyTaste: handler("putMyTaste", async ({ deps, user, body }) => {
    const p = tasteFromOnboarding({ tiles: body.tiles, ...(body.persona ? { persona: body.persona } : {}) });
    return deps.db.service(user.userId, async (tx) => {
      await lockPersonalisation(tx, user.userId);
      const latest = await readConsent(tx, user.userId, "personalisation");
      if (latest?.granted === false) return { saved: false, categoryWeights: p.categoryWeights, topTags: p.topTags, personalised: false };
      const [r] = await tx<{ ok: boolean }[]>`
        select ranking.set_onboarding_taste(${user.userId}, ${tx.json(p.categoryWeights)}, ${p.topTags}::text[], false) as ok`;
      const personalised = personalisationCopy(latest);
      await syncPersonalisationCopy(tx, user.userId, personalised);
      return { saved: r?.ok === true, categoryWeights: p.categoryWeights, topTags: p.topTags, personalised };
    });
  }),

  getUser: handler("getUser", async ({ deps, user, params }) => {
    const [p] = await deps.db.asUser(user.userId, (tx) => publicProfiles(tx, [params.userId]));
    if (!p) throw notFound("No such person, or they keep their profile private.");
    return p;
  }),

  registerDevice: handler("registerDevice", async ({ deps, user, body }) => {
    const [d] = await deps.db.service(user.userId, async (tx) => {
      await refuseAfterNo(tx, user.userId, "notifications", "Notifications are off. Turn them on in Settings first.");
      return tx<{ id: string; platform: "ios" | "android" | "web"; appVersion: string | null; lastSeen: Date }[]>`
      insert into public.devices (user_id, push_token, platform, app_version, last_seen)
      values (${user.userId}, ${body.pushToken}, ${body.platform}, ${body.appVersion ?? null}, now())
      on conflict (push_token) do update set user_id = excluded.user_id, platform = excluded.platform,
        app_version = excluded.app_version, last_seen = now(), updated_at = now()
      returning id, platform, app_version, last_seen`;
    });
    return { device: { ...d!, lastSeen: isoReq(d!.lastSeen) } };
  }),

  removeDevice: handler("removeDevice", async ({ deps, user, params }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx`
      delete from public.devices where id = ${params.deviceId} and user_id = ${user.userId} returning id`);
    if (rows.length === 0) throw notFound("No such device.");
    return { ok: true as const };
  }),
};

export { iso };
