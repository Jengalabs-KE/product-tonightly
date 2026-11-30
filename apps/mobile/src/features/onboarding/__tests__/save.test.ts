import { memoryTransport, createAnalytics } from "@tonightly/analytics";
import { describe, expect, it } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { SessionStore } from "@/src/shell/session";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { C_LOC } from "../consents";
import { EMPTY_DRAFT, type Draft } from "../model";
import { answerConsent, readLocalAnswers, saveDiet, saveNight, savePersona } from "../save";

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
  const d = { api: sessionClient(session, deps), analytics, kv, surface: "android.onboarding" };
  return { api, kv, d, transport, analytics };
}

const draft = (p: Partial<Draft>): Draft => ({ ...EMPTY_DRAFT, ...p });

describe("saving onboarding answers", () => {
  it("saves the persona on the profile", async () => {
    const { api, d } = await signedIn();
    await savePersona(d, draft({ persona: "student" }));
    expect(api.callsTo("/me/profile")[0]).toMatchObject({ method: "PATCH", body: { persona: "student" } });
    await savePersona(d, draft({ persona: null }));
    expect(api.callsTo("/me/profile")).toHaveLength(1);
  });

  it("with the C-SEN tick: records the consent first, then the profile; tracks only that an allergy was set", async () => {
    const { api, d, analytics, transport } = await signedIn();
    await saveDiet(d, draft({ sensitiveConsent: true, diet: ["vegetarian", "halal"], allergies: ["peanut"] }));
    const paths = api.calls.map((c) => c.path).filter((p) => p.startsWith("/me"));
    expect(paths).toEqual(["/me/consents", "/me/sensitive"]);
    expect(api.callsTo("/me/consents")[0]!.body).toEqual({ type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "android.onboarding" });
    expect(api.callsTo("/me/sensitive")[0]!.body).toEqual({ allergies: ["peanut"], diet: ["vegetarian"], faithRules: ["halal"] });
    await analytics.flush();
    const names = transport.sent.map((e) => e.name);
    expect(names).toEqual(["consent_given", "allergy_set"]);
    expect(JSON.stringify(transport.sent)).not.toMatch(/peanut|halal|vegetarian/);
  });

  it("without the tick (Skip): records a no and saves nothing", async () => {
    const { api, d } = await signedIn();
    await saveDiet(d, draft({ sensitiveConsent: false, diet: ["vegan"], allergies: ["gluten"] }));
    expect(api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "sensitive_profile", granted: false });
    expect(api.callsTo("/me/sensitive")).toHaveLength(0);
  });

  it("budget goes to the private profile only with the consent; areas and tastes stay on the phone", async () => {
    const a = await signedIn();
    await saveNight(a.d, draft({ sensitiveConsent: true, budget: "1000_2500", areas: ["westlands"], tastes: ["rooftops", "brunch"] }));
    expect(a.api.callsTo("/me/sensitive")[0]!.body).toEqual({ usualSpendMinor: 250_000, currency: "KES" });
    expect(await readLocalAnswers(a.kv)).toEqual({ areas: ["westlands"], tastes: ["rooftops", "brunch"], budget: null });
    await a.analytics.flush();
    expect(a.transport.sent.find((e) => e.name === "taste_picked")?.properties).toEqual({ count: 2 });

    const b = await signedIn();
    await saveNight(b.d, draft({ sensitiveConsent: false, budget: "under_1000" }));
    expect(b.api.callsTo("/me/sensitive")).toHaveLength(0);
    expect((await readLocalAnswers(b.kv))!.budget).toBe("under_1000");

    const c = await signedIn();
    await saveNight(c.d, draft({ sensitiveConsent: true, budget: null }));
    expect(c.api.callsTo("/me/sensitive")).toHaveLength(0);
  });

  it("records a consent answer with its wording version", async () => {
    const { api, d } = await signedIn();
    await answerConsent(d, C_LOC, false);
    expect(api.callsTo("/me/consents")[0]!.body).toEqual({ type: "location", granted: false, wordingVersion: "c-loc-1", surface: "android.onboarding" });
  });
});
