/** Contract tests: you, profiles, sensitive profile, consents, devices, follows, saves. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("you", () => {
  it("getMe and updateMe", async () => {
    const a = await signIn(env);
    const me = await a.client.call("getMe");
    expect(me).toMatchObject({ id: a.userId, kind: "member", language: "en", declared18Plus: false, saidUnder18: false });
    const handle = `t_${a.userId.slice(0, 8)}`;
    const up = await a.client.call("updateMe", { body: { firstName: "Wambui", handle, declared18Plus: true, language: "sw", photoPath: `${a.userId}/me.jpg` } });
    expect(up).toMatchObject({ firstName: "Wambui", handle, declared18Plus: true, language: "sw", photoPath: `${a.userId}/me.jpg` });
    await expectApiError(a.client.call("updateMe", { body: { photoPath: "someone-else/me.jpg" } }), 400);
    await expectApiError(a.client.call("updateMe", { body: { photoPath: `${a.userId}/../x.jpg` } }), 400);
    await expectApiError(a.client.call("updateMe", { body: { handle: "NO CAPS" } }), 400);
    const b = await signIn(env);
    await expectApiError(b.client.call("updateMe", { body: { handle } }), 409);
    await expectApiError(caller(env).client.call("getMe"), 401, "unauthorised");
  });

  it("unknown fields are refused, not stored", async () => {
    const a = await signIn(env);
    const r = await a.raw("PATCH", "/me", { firstName: "X", kind: "member", status: "active" });
    expect(r.status).toBe(400);
    const body = (await r.json()) as { error: { code: string; issues: unknown[] }; version?: string };
    expect(body.error.code).toBe("bad_request");
    expect(body.error.issues.length).toBeGreaterThan(0);
  });

  it("profile and privacy settings", async () => {
    const a = await signIn(env);
    const p0 = await a.client.call("getMyProfile");
    expect(p0.privacy).toEqual({ visits: "friends", takes: "everyone", plans: "friends", hideFromSearch: false });
    const p1 = await a.client.call("updateMyProfile", { body: { bio: "Nyama choma fan", persona: "student", privacy: { hideFromSearch: true } } });
    expect(p1).toMatchObject({ bio: "Nyama choma fan", persona: "student", privacy: { hideFromSearch: true, takes: "everyone" } });
    // Hidden from search: a stranger can't see the profile.
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("getUser", { params: { userId: a.userId } }), 404);
    await a.client.call("updateMyProfile", { body: { privacy: { hideFromSearch: false } } });
    // Hidden people cannot be followed by strangers either.
    await a.client.call("updateMyProfile", { body: { privacy: { hideFromSearch: true } } });
    await expectApiError(stranger.client.call("follow", { params: { userId: a.userId } }), 404);
    await a.client.call("updateMyProfile", { body: { privacy: { hideFromSearch: false } } });
    expect((await stranger.client.call("getUser", { params: { userId: a.userId } })).id).toBe(a.userId);
  });

  it("the sensitive profile needs consent, and withdrawing clears it at once", async () => {
    const a = await signIn(env);
    await expectApiError(a.client.call("putMySensitive", { body: { allergies: ["peanut"] } }), 403, "consent_needed");
    expect((await a.client.call("getMySensitive")).sensitive).toBeNull();
    const c = await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "onboarding" } });
    expect(c.consent).toMatchObject({ type: "sensitive_profile", granted: true });
    const s = await a.client.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegetarian"] } });
    expect(s.sensitive).toMatchObject({ allergies: ["peanut"], diet: ["vegetarian"], faithRules: [], dateOfBirth: null });
    const s2 = await a.client.call("putMySensitive", { body: { faithRules: ["halal"] } });
    expect(s2.sensitive).toMatchObject({ allergies: ["peanut"], faithRules: ["halal"] });
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: false, wordingVersion: "v1", surface: "settings" } });
    expect((await a.client.call("getMySensitive")).sensitive).toBeNull();
    const list = await a.client.call("listConsents");
    expect(list.consents).toEqual([expect.objectContaining({ type: "sensitive_profile", granted: false })]);
    await expectApiError(a.client.call("recordConsent", { body: { type: "contacts" as never, granted: true, wordingVersion: "has space", surface: "x" } }), 400);
  });

  it("a save based on food facts the account no longer holds is refused, and nothing is lost", async () => {
    const a = await signIn(env);
    const none = { allergies: [], diet: [], faithRules: [] };
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "settings" } });
    await a.client.call("putMySensitive", { body: { allergies: ["peanut", "shellfish"], was: none } });
    await expectApiError(a.client.call("putMySensitive", { body: { allergies: [], faithRules: ["halal"], was: none } }), 409, "conflict");
    expect((await a.client.call("getMySensitive")).sensitive).toMatchObject({ allergies: ["peanut", "shellfish"], faithRules: [] });
    // In any order; and a build that does not send it still saves.
    await a.client.call("putMySensitive", { body: { faithRules: ["halal"], was: { ...none, allergies: ["shellfish", "peanut"] } } });
    await a.client.call("putMySensitive", { body: { diet: ["vegan"] } });
    expect((await a.client.call("getMySensitive")).sensitive).toMatchObject({ allergies: ["peanut", "shellfish"], faithRules: ["halal"], diet: ["vegan"] });
  });

  describe("a build that does not say what its save is based on", () => {
    type Food = { allergies: string[]; diet: string[]; faithRules: string[] };
    const NONE: Food = { allergies: [], diet: [], faithRules: [] };
    /** Someone with a yes, and what is on the account. */
    async function person(start: Partial<Food>) {
      const a = await signIn(env);
      await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "settings" } });
      await a.client.call("putMySensitive", { body: { ...NONE, ...start, was: NONE } });
      const food = async (): Promise<Food> => {
        const s = (await a.client.call("getMySensitive")).sensitive;
        return { allergies: [...(s?.allergies ?? [])].sort(), diet: [...(s?.diet ?? [])].sort(), faithRules: [...(s?.faithRules ?? [])].sort() };
      };
      return { a, food, old: (f: Partial<Food>) => a.client.call("putMySensitive", { body: { ...NONE, ...f } }) };
    }

    it("cannot take away an allergy that its sign-up page does not show, and is told it is not saved", async () => {
      const { a, food, old } = await person({ allergies: ["peanut", "tree_nut", "gluten", "shellfish"] });
      await expectApiError(old({ allergies: ["gluten"] }), 409, "conflict");
      expect((await food()).allergies).toEqual(["gluten", "peanut", "shellfish", "tree_nut"]);
      // Its page has read the account: shellfish is sent too. What has a button there can be taken off.
      await old({ allergies: ["gluten", "shellfish"] });
      expect((await food()).allergies).toEqual(["gluten", "shellfish"]);
      // Peanut alone has no tick there.
      await old({ allergies: ["gluten", "shellfish", "peanut"] });
      await expectApiError(old({ allergies: ["shellfish"] }), 409, "conflict");
      await expectApiError(old({}), 409, "conflict");
      expect((await food()).allergies).toEqual(["gluten", "peanut", "shellfish"]);
      // A build that says what it is based on takes off what the person chose.
      await a.client.call("putMySensitive", { body: { allergies: ["peanut"], was: { ...NONE, allergies: ["gluten", "peanut", "shellfish"] } } });
      expect((await food()).allergies).toEqual(["peanut"]);
      await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: false, wordingVersion: "v1", surface: "settings" } });
      expect((await food()).allergies).toEqual([]);
    });

    it("cannot take away a diet or a faith choice that its sign-up page does not show", async () => {
      const all = { allergies: [], diet: ["vegan", "vegetarian"], faithRules: ["halal", "kosher"] };
      const { a, food, old } = await person(all);
      await expectApiError(old({ diet: ["vegetarian"], faithRules: ["halal", "kosher"] }), 409, "conflict");
      await expectApiError(old({ diet: ["vegan", "vegetarian"], faithRules: ["halal"] }), 409, "conflict");
      expect(await food()).toEqual(all);
      // Vegetarian and halal have a button there.
      await old({ diet: ["vegan"], faithRules: ["kosher"] });
      expect(await food()).toEqual({ allergies: [], diet: ["vegan"], faithRules: ["kosher"] });
      // Today's build takes them off.
      await a.client.call("putMySensitive", { body: { ...NONE, was: { allergies: [], diet: ["vegan"], faithRules: ["kosher"] } } });
      expect(await food()).toEqual(NONE);
    });

    it("still adds a need, and saves a limit, whatever else is on the account", async () => {
      const { a, food, old } = await person({ allergies: ["shellfish"], diet: ["vegan"] });
      await old({ allergies: ["peanut", "shellfish", "tree_nut"], diet: ["vegan"], faithRules: ["halal"] });
      await a.client.call("putMySensitive", { body: { maxSpendMinor: 100_000, currency: "KES" } });
      expect(await food()).toEqual({ allergies: ["peanut", "shellfish", "tree_nut"], diet: ["vegan"], faithRules: ["halal"] });
    });
  });

  it("two devices adding an allergy at the same moment: one is refused and reads again, and both stay", async () => {
    const a = await signIn(env);
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "settings" } });
    const add = async (allergy: string): Promise<void> => {
      for (;;) {
        const s = (await a.client.call("getMySensitive")).sensitive;
        const was = { allergies: s?.allergies ?? [], diet: s?.diet ?? [], faithRules: s?.faithRules ?? [] };
        try {
          await a.client.call("putMySensitive", { body: { allergies: [...was.allergies, allergy], was } });
          return;
        } catch (e) {
          if ((e as { status?: number }).status !== 409) throw e;
        }
      }
    };
    // The spending limit is in the same row: saving it at that moment puts no old list back.
    const limit = (n: number) => a.client.call("putMySensitive", { body: { maxSpendMinor: n, currency: "KES" } });
    const all = ["peanut", "shellfish", "sesame", "egg", "soy", "fish"];
    for (let i = 0; i < all.length; i += 2) await Promise.all([add(all[i]!), add(all[i + 1]!), limit(100_000 + i)]);
    expect([...(await a.client.call("getMySensitive")).sensitive!.allergies].sort()).toEqual([...all].sort());
  });

  it("the sign-up taste pick sets the starting taste; personalisation follows the C-PER answer", async () => {
    const a = await signIn(env);
    const t0 = await a.client.call("putMyTaste", { body: { tiles: ["rooftops", "gardens", "not-a-tile"] } });
    expect(t0).toEqual({ saved: true, categoryWeights: { drinks: 0.8, food: 0.8 }, topTags: ["rooftop", "garden", "outdoor"], personalised: false });
    const row = async () => (await env.admin.sql<{ cw: Record<string, number>; tags: string[]; on: boolean; source: string }[]>`
      select category_weights as cw, top_tags as tags, personalisation as on, source from public.taste_profiles where user_id = ${a.userId}`)[0];
    // the stored list is a set: ranking.set_onboarding_taste dedupes with `select distinct`, so it comes back sorted
    expect(await row()).toMatchObject({ cw: { drinks: 0.8, food: 0.8 }, tags: ["garden", "outdoor", "rooftop"], on: false, source: "onboarding" });
    await a.client.call("recordConsent", { body: { type: "personalisation", granted: true, wordingVersion: "c-per-1", surface: "ios.onboarding" } });
    const t1 = await a.client.call("putMyTaste", { body: { tiles: ["late-nights"] } });
    expect(t1).toMatchObject({ saved: true, personalised: true });
    expect(await row()).toMatchObject({ cw: { nightlife: 0.8 }, on: true });
    expect((await a.raw("PUT", "/me/taste", { tiles: ["Rooftops!"] })).status).toBe(400);
    await expectApiError(caller(env).client.call("putMyTaste", { body: { tiles: [] } }), 401, "unauthorised");
  });

  it("the taste picks can be read back, by their owner only; none after a no to personalisation", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    expect(await a.client.call("getMyTaste")).toEqual({ tiles: null });
    await a.client.call("putMyTaste", { body: { tiles: ["rooftops", "brunch", "late-nights"] } });
    expect((await a.client.call("getMyTaste")).tiles!.sort()).toEqual(["brunch", "late-nights", "rooftops"]);
    expect(await b.client.call("getMyTaste")).toEqual({ tiles: null });
    // Picked nothing, on purpose: known, and empty.
    await b.client.call("putMyTaste", { body: { tiles: [] } });
    expect(await b.client.call("getMyTaste")).toEqual({ tiles: [] });
    await a.client.call("recordConsent", { body: { type: "personalisation", granted: false, wordingVersion: "c-per-1", surface: "ios.settings" } });
    expect(await a.client.call("getMyTaste")).toEqual({ tiles: null });
    await expectApiError(caller(env).client.call("getMyTaste"), 401, "unauthorised");
  });

  it("withdrawing location clears start points in your Plans", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "lunch", planDate: "2099-01-01", proposedWindow: { start: "2099-01-01T09:00:00Z", end: "2099-01-01T11:00:00Z" } } });
    // A point needs the location consent first.
    await expectApiError(a.client.call("putNeeds", { params: { planId: plan.id }, body: { startPoint: { lat: -1.28, lng: 36.81 } } }), 403, "consent_needed");
    await a.client.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "v1", surface: "plan" } });
    await a.client.call("putNeeds", { params: { planId: plan.id }, body: { startPoint: { lat: -1.28, lng: 36.81 } } });
    const n = await a.client.call("getNeeds", { params: { planId: plan.id } });
    expect(n.needs!.startPoint).not.toBeNull();
    await a.client.call("recordConsent", { body: { type: "location", granted: false, wordingVersion: "v1", surface: "settings" } });
    expect((await a.client.call("getNeeds", { params: { planId: plan.id } })).needs!.startPoint).toBeNull();
    await expectApiError(a.client.call("putNeeds", { params: { planId: plan.id }, body: { startPoint: { lat: -1.28, lng: 36.81 } } }), 403, "consent_needed");
  });

  it("devices for push", async () => {
    const a = await signIn(env);
    const d = await a.client.call("registerDevice", { body: { pushToken: `ExponentPushToken[${a.userId}]`, platform: "ios", appVersion: "0.1.0" } });
    expect(d.device).toMatchObject({ platform: "ios", appVersion: "0.1.0" });
    const again = await a.client.call("registerDevice", { body: { pushToken: `ExponentPushToken[${a.userId}]`, platform: "ios" } });
    expect(again.device.id).toBe(d.device.id);
    const b = await signIn(env);
    await expectApiError(b.client.call("removeDevice", { params: { deviceId: d.device.id } }), 404);
    await a.client.call("removeDevice", { params: { deviceId: d.device.id } });
    await expectApiError(a.client.call("removeDevice", { params: { deviceId: d.device.id } }), 404);
    const g = await signIn(env, { guest: "Wairimu" });
    await expectApiError(g.client.call("registerDevice", { body: { pushToken: "ExponentPushToken[guest-x]", platform: "web" } }), 403, "guest_not_allowed");
  });
});

describe("follows", () => {
  it("follow, list both ways, unfollow; never yourself, never across a block", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    await a.client.call("updateMe", { body: { firstName: "Kamau" } });
    expect(await b.client.call("follow", { params: { userId: a.userId } })).toEqual({ following: true });
    expect(await b.client.call("follow", { params: { userId: a.userId } })).toEqual({ following: true });
    expect((await b.client.call("listFollowing")).users.map((u) => u.id)).toEqual([a.userId]);
    expect((await a.client.call("listFollowers")).users.map((u) => u.id)).toEqual([b.userId]);
    expect(await b.client.call("unfollow", { params: { userId: a.userId } })).toEqual({ following: false });
    expect((await b.client.call("listFollowing")).users).toEqual([]);
    await expectApiError(a.client.call("follow", { params: { userId: a.userId } }), 400);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${a.userId}, ${b.userId})`;
    await expectApiError(b.client.call("follow", { params: { userId: a.userId } }), 404);
    const guest = await signIn(env, { guest: "Moraa" });
    await expectApiError(a.client.call("follow", { params: { userId: guest.userId } }), 404);
  });
});

describe("saves", () => {
  it("save a place and an event, twice is fine, unsave; hidden places can't be saved", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const eventId = await seedEvent(env, placeId!);
    const a = await signIn(env);
    const s1 = await a.client.call("createSave", { body: { placeId: placeId! } });
    const s2 = await a.client.call("createSave", { body: { placeId: placeId!, folder: "Date night" } });
    expect(s2.save.id).toBe(s1.save.id);
    expect(s2.save.folder).toBe("Date night");
    await a.client.call("createSave", { body: { eventId } });
    expect((await a.client.call("listSaves")).saves).toHaveLength(2);
    await expectApiError(a.client.call("createSave", { body: { placeId: placeId!, eventId } as never }), 400);
    await a.client.call("deleteSave", { params: { saveId: s1.save.id } });
    await expectApiError(a.client.call("deleteSave", { params: { saveId: s1.save.id } }), 404);
    const [hidden] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden!}`;
    await expectApiError(a.client.call("createSave", { body: { placeId: hidden! } }), 404);
  });
});
