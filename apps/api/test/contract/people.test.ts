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
    expect(me).toMatchObject({ id: a.userId, kind: "member", language: "en", declared18Plus: false });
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

describe("blocks", () => {
  it("block hides each side from the other and ends follows; list and unblock; never yourself or a stranger", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    await b.client.call("updateMe", { body: { firstName: "Wairimu" } });
    await a.client.call("follow", { params: { userId: b.userId } });
    await b.client.call("follow", { params: { userId: a.userId } });
    expect((await a.client.call("getUser", { params: { userId: b.userId } })).id).toBe(b.userId);

    expect(await a.client.call("blockUser", { params: { userId: b.userId } })).toEqual({ blocked: true });
    expect(await a.client.call("blockUser", { params: { userId: b.userId } })).toEqual({ blocked: true });
    // Both sides stop seeing each other, and following ends both ways.
    await expectApiError(a.client.call("getUser", { params: { userId: b.userId } }), 404);
    await expectApiError(b.client.call("getUser", { params: { userId: a.userId } }), 404);
    expect((await a.client.call("listFollowing")).users).toEqual([]);
    expect((await b.client.call("listFollowing")).users).toEqual([]);

    const list = await a.client.call("listBlocks");
    expect(list.blocked).toHaveLength(1);
    expect(list.blocked[0]).toMatchObject({ id: b.userId, firstName: "Wairimu" });
    expect((await b.client.call("listBlocks")).blocked).toEqual([]);

    expect(await a.client.call("unblockUser", { params: { userId: b.userId } })).toEqual({ blocked: false });
    expect((await a.client.call("listBlocks")).blocked).toEqual([]);
    expect((await a.client.call("getUser", { params: { userId: b.userId } })).id).toBe(b.userId);

    await expectApiError(a.client.call("blockUser", { params: { userId: a.userId } }), 400);
    expect(await a.client.call("blockUser", { params: { userId: "00000000-0000-4000-8000-000000000000" } })).toEqual({ blocked: true });
    expect((await a.client.call("listBlocks")).blocked).toEqual([]);
    const guest = await signIn(env, { guest: "Moraa" });
    await expectApiError(guest.client.call("blockUser", { params: { userId: a.userId } }), 403);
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
