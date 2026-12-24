import { memoryTransport, createAnalytics } from "@tonightly/analytics";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { SessionStore } from "@/src/shell/session";
import { fakeApi, fakeAreaId } from "@/src/shell/__tests__/fakeApi";
import { EMPTY_DRAFT, type Draft } from "../model";
import { C_SEN } from "@/src/shell/consents";
import { saveStore } from "@/src/features/explore/hub/saves";
import { movePhoneSaves, prunePhoneSaves, readPhoneSaves, togglePhoneSave } from "../phoneKept";
import { answerConsent, answerFoodNeeds, readLocalAnswers, saveNeeds, saveTaste } from "../save";

async function signedIn() {
  const api = fakeApi();
  const kv = memoryKv();
  const deps = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: deps.deviceId, platform: "android", makeClient: (t) => makeClient(t, deps) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "android", transport, strict: true });
  const userId = (session.getState() as { user: { id: string } }).user.id;
  const d = { api: sessionClient(session, deps), analytics, kv, surface: "android.onboarding", userId };
  return { api, kv, d, transport, analytics };
}

const draft = (p: Partial<Draft>): Draft => ({ ...EMPTY_DRAFT, ...p });

describe("saving the v3 sign-up answers", () => {
  it("the taste pick goes to PUT /me/taste; spend and areas stay on the phone under the account", async () => {
    const { api, kv, d, analytics, transport } = await signedIn();
    await saveTaste(d, draft({ tastes: ["rooftops", "gardens"], budget: "1000_2000", areas: ["kilimani"] }));
    expect(api.callsTo("/me/taste").map((c) => [c.method, c.body])).toEqual([["PUT", { tiles: ["rooftops", "gardens"] }]]);
    expect(await readLocalAnswers(kv, d.userId)).toMatchObject({ tastes: ["rooftops", "gardens"], budget: "1000_2000", areas: ["kilimani"] });
    await analytics.flush();
    expect(transport.sent.map((e) => e.name)).toContain("taste_picked");
    // Money and areas never go to the API: no consent wording covers them yet.
    expect(JSON.stringify(api.writes().map((c) => c.body))).not.toContain("1000_2000");
  });

  it("no tiles picked: nothing is sent to the API", async () => {
    const { api, d } = await signedIn();
    await saveTaste(d, draft({ budget: "under_1000" }));
    expect(api.callsTo("/me/taste")).toHaveLength(0);
  });

  it("food needs are saved only after the C-SEN yes, mapped to the engine's slugs", async () => {
    const { api, d } = await signedIn();
    await saveNeeds(d, draft({ needs: ["halal", "nut_allergy"], sensitiveConsent: null }));
    expect(api.callsTo("/me/sensitive")).toHaveLength(0);
    await answerFoodNeeds(d, true);
    await saveNeeds(d, draft({ needs: ["halal", "nut_allergy", "vegetarian"], sensitiveConsent: true }));
    expect(api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "android.onboarding" }]);
    expect(api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"], diet: ["vegetarian"], faithRules: ["halal"] });
  });

  it("a no to C-SEN records the no and keeps nothing about food", async () => {
    const { api, d } = await signedIn();
    await answerFoodNeeds(d, false);
    await saveNeeds(d, draft({ needs: ["halal"], sensitiveConsent: false }));
    expect(api.callsTo("/me/sensitive")).toHaveLength(0);
    expect(api.savedSensitive()).toBeNull();
  });

  it("food needs go to the account and nowhere else", async () => {
    const { kv, d, analytics, transport } = await signedIn();
    await answerFoodNeeds(d, true);
    await saveNeeds(d, draft({ needs: ["nut_allergy"], sensitiveConsent: true }));
    await analytics.flush();
    expect(transport.sent.map((e) => e.name)).toEqual(["consent_given"]);
    expect(JSON.stringify(kv.data)).not.toMatch(/nut|allerg/);
  });

  it("the spending limit and the areas go to the account, with or without a yes to food needs", async () => {
    const { api, kv, d } = await signedIn();
    await answerFoodNeeds(d, false);
    await saveNeeds(d, draft({ sensitiveConsent: false, spendCap: "1000", avoid: ["karen", "south-b-c"] }));
    expect(api.savedSensitive()).toMatchObject({ maxSpendMinor: 100_000, currency: "KES", cantTravelAreaIds: [fakeAreaId("karen"), fakeAreaId("south-b-c")], allergies: [], diet: [] });
    expect(await readLocalAnswers(kv, d.userId)).toBeNull();
    // Taken back on a second visit: gone from the account too.
    await saveNeeds(d, draft({ sensitiveConsent: false, spendCap: "none", limitsSaved: true }));
    expect(api.savedSensitive()).toMatchObject({ maxSpendMinor: null, cantTravelAreaIds: [] });
  });

  it("an area the server does not know is an error, never a quiet loss", async () => {
    const { api, d } = await signedIn();
    await expect(saveNeeds(d, draft({ avoid: ["nowhere"] }))).rejects.toThrow();
    expect(api.savedSensitive()).toBeNull();
  });

  it("answerConsent stays exported for the other first-use asks", () => {
    expect(typeof answerConsent).toBe("function");
  });
});

describe("no-account saves kept on the phone", () => {
  const A = "0b8c6f6e-1111-4222-8333-444455556666";
  const B = "0b8c6f6e-1111-4222-8333-777788889999";
  const GONE = "0b8c6f6e-1111-4222-8333-000000000000";

  it("toggles on and off, and keeps only ids, names and times", async () => {
    const kv = memoryKv();
    expect(await togglePhoneSave(kv, { placeId: A }, "Leaf Garden")).toBe(true);
    expect(await togglePhoneSave(kv, { eventId: B }, "Sauti Night")).toBe(true);
    expect(await togglePhoneSave(kv, { placeId: A })).toBe(false);
    const list = await readPhoneSaves(kv);
    expect(list.map((s) => [s.target, s.name])).toEqual([[{ eventId: B }, "Sauti Night"]]);
    expect(Object.keys(list[0]!).sort()).toEqual(["name", "savedAt", "target"]);
  });

  it("moves into the account at sign-in: kept on the server, gone from the phone; a gone place is dropped", async () => {
    const { api, kv, d } = await signedIn();
    await togglePhoneSave(kv, { placeId: A }, "Leaf Garden");
    await togglePhoneSave(kv, { eventId: B }, "Sauti Night");
    await togglePhoneSave(kv, { placeId: GONE }, "Closed Bar");
    api.markGone(GONE);
    const { moved, stayed, dropped } = await movePhoneSaves(d.api, kv);
    expect(moved.map((m) => m.name)).toEqual(["Leaf Garden", "Sauti Night"]);
    expect(dropped.map((m) => m.name)).toEqual(["Closed Bar"]);
    expect(stayed).toEqual([]);
    expect(api.savedTargets().sort()).toEqual([A, B].sort());
    expect(await readPhoneSaves(kv)).toEqual([]);
  });

  it("a saved place or thing to do that was taken down leaves the phone with its name; offline keeps everything", async () => {
    const kv = memoryKv();
    await togglePhoneSave(kv, { placeId: A }, "Leaf Garden");
    await togglePhoneSave(kv, { activityId: GONE }, "Closed Bar");
    const api = (status: (id: string) => number | null, errorCode = "not_found") => ({
      call: async (_name: string, opts: { params: { placeId?: string; activityId?: string } }) => {
        const code = status((opts.params.placeId ?? opts.params.activityId)!);
        if (code) throw new ApiCallError(code, errorCode as "not_found", "No such place.");
        return {};
      },
    }) as unknown as Client;
    await prunePhoneSaves(api(() => 503), kv);
    expect((await readPhoneSaves(kv)).map((s) => s.name)).toEqual(["Leaf Garden", "Closed Bar"]);
    // A 404 that is not our API's own answer (a wrong address, say) drops nothing.
    expect(await prunePhoneSaves(api(() => 404, "unknown"), kv)).toHaveLength(2);
    expect((await prunePhoneSaves(api((id) => (id === GONE ? 404 : null)), kv)).map((s) => s.name)).toEqual(["Leaf Garden"]);
    expect((await readPhoneSaves(kv)).map((s) => s.name)).toEqual(["Leaf Garden"]);
  });

  it("a thing to do is kept, moved and dropped as places are", async () => {
    const { api, kv, d } = await signedIn();
    await togglePhoneSave(kv, { activityId: A }, "Made-up pottery class");
    await togglePhoneSave(kv, { activityId: GONE }, "Closed walk");
    expect((await readPhoneSaves(kv)).map((s) => s.target)).toEqual([{ activityId: A }, { activityId: GONE }]);
    api.markGone(GONE);
    const { moved } = await movePhoneSaves(d.api, kv);
    expect(moved.map((m) => m.name)).toEqual(["Made-up pottery class"]);
    expect(api.savedTargets()).toEqual([A]);
    expect(await readPhoneSaves(kv)).toEqual([]);
  });

  it("a save that fails for another reason stays on the phone for next time", async () => {
    const { api, kv, d } = await signedIn();
    await togglePhoneSave(kv, { placeId: A }, "Leaf Garden");
    api.failNext(503, "unavailable", "Try again.");
    const out = await movePhoneSaves(d.api, kv);
    expect(out.moved).toEqual([]);
    expect(out.stayed.map((s) => s.name)).toEqual(["Leaf Garden"]);
    expect((await readPhoneSaves(kv)).map((s) => s.name)).toEqual(["Leaf Garden"]);
  });

  it("signed out, the shared heart store keeps hearts on this phone and calls no API", async () => {
    const kv = memoryKv();
    const api = fakeApi();
    const client = makeClient(() => null, { deviceId: "d", fetch: api.fetch, baseUrl: "http://api.test", validate: true });
    saveStore.reset();
    await saveStore.loadPhone(kv);
    expect(await saveStore.toggle(client, { placeId: A }, "Leaf Garden")).toBe(true);
    expect(saveStore.isSaved({ placeId: A })).toBe(true);
    expect(api.calls).toEqual([]);
    expect((await readPhoneSaves(kv)).map((s) => s.name)).toEqual(["Leaf Garden"]);
    expect(await saveStore.toggle(client, { placeId: A })).toBe(false);
    expect(await readPhoneSaves(kv)).toEqual([]);
    saveStore.reset();
  });
});
