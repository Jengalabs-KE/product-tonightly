import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../../../api/src/app";
import { loadConfig } from "../../../../api/src/config";
import { makeDeps } from "../../../../api/src/deps";
import { connect, type Db } from "../../../../api/src/lib/db";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, silentLogger } from "../../../../api/src/lib/providers";
import { C_CON, C_LOC } from "../consents";
import { AVOID_AREAS, EMPTY_DRAFT } from "../../features/onboarding/model";
import { answerConsent, answerFoodNeeds, readSaved, saveNeeds, saveTaste } from "../../features/onboarding/save";
import { makeClient, sessionClient } from "../api";
import { memoryKv } from "../kv.web";
import { SessionStore } from "../session";

const DB = process.env.MOBILE_IT_DB ?? "tonightly_mobile_it";
const URL_ = `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT ?? 54422}/${DB}`;

let db: Db;
let app: ReturnType<typeof buildApp>;
let sms: MockSmsProvider;

beforeAll(() => {
  const config = loadConfig({ TONIGHTLY_ENV: "test", DATABASE_URL: URL_, TRUST_PROXY: "1", SMS_MAX_PER_HOUR: "100000", SMS_MAX_PER_DAY: "100000" });
  sms = new MockSmsProvider();
  db = connect(URL_, { max: 4 });
  app = buildApp(makeDeps({ config, db, sms, idTokens: JoseIdTokenVerifier.local({ keys: [] }, {}), storage: new MemoryStorage(), log: silentLogger }));
});
afterAll(async () => {
  await db?.close();
});

function phone(): string {
  return `+2540001${String(Math.floor(Math.random() * 100_000)).padStart(5, "0")}`;
}

function client() {
  const ip = `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const f = ((url: string, init?: RequestInit) =>
    app.request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), "x-forwarded-for": ip } })) as typeof fetch;
  const kv = memoryKv();
  const cd = { deviceId: `it-device-${Math.random().toString(36).slice(2, 10)}`, fetch: f, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "android", makeClient: (t) => makeClient(t, cd) });
  return { session, api: sessionClient(session, cd), kv };
}

describe("the app against the real API", () => {
  it("signs in by phone code, onboards, and the database holds exactly what was agreed", async () => {
    const { session, api, kv } = client();
    await session.restore();
    const p = phone();
    const start = await session.startPhone(p);
    expect(start.sent).toBe(true);
    const s = await session.verifyPhone(p, sms.lastCode(p)!);
    expect(s.isNewAccount).toBe(true);
    const userId = s.user.id;

    const transport = memoryTransport();
    const analytics = createAnalytics({ platform: "android", transport, strict: true });
    const d = { api, analytics, kv, surface: "android.onboarding", userId };
    const draft = { ...EMPTY_DRAFT, needs: ["vegetarian", "halal", "nut_allergy"], sensitiveConsent: true, budget: "1000_2000" as const, areas: ["kilimani"], tastes: ["brunch"] };
    await saveTaste(d, draft);
    await answerFoodNeeds(d, true);
    await saveNeeds(d, draft);
    await answerConsent(d, C_LOC, true);
    await answerConsent(d, C_CON, false);

    const [taste] = await db.service(null, (tx) => tx`select top_tags, source from public.taste_profiles where user_id = ${userId}`);
    expect(taste).toEqual({ topTags: ["brunch", "weekend-brunch"], source: "onboarding" });
    const [sens] = await db.service(null, (tx) => tx`select allergies, diet, faith_rules, usual_spend_minor::int as spend, currency from public.user_sensitive where user_id = ${userId}`);
    // The budget stays on the phone: no consent wording covers it yet.
    expect(sens).toEqual({ allergies: ["peanut", "tree_nut"], diet: ["vegetarian"], faithRules: ["halal"], spend: null, currency: null });
    const consents = await db.service(null, (tx) => tx`select type, granted, wording_version, surface from public.consents where user_id = ${userId} order by at, type`);
    expect(consents).toEqual([
      { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "android.onboarding" },
      { type: "location", granted: true, wordingVersion: "c-loc-1", surface: "android.onboarding" },
      { type: "contacts", granted: false, wordingVersion: "c-con-1", surface: "android.onboarding" },
    ]);
    // Phone numbers never land in auth.users (B09), and the app never stored one.
    expect(JSON.stringify(kv.data)).not.toContain(p);
  });

  it("without the C-SEN tick nothing sensitive is stored, and the API would refuse it anyway", async () => {
    const { session, api, kv } = client();
    await session.restore();
    const p = phone();
    await session.startPhone(p);
    const s = await session.verifyPhone(p, sms.lastCode(p)!);
    const d = { api, analytics: createAnalytics({ platform: "android", transport: memoryTransport(), strict: true }), kv, surface: "android.onboarding", userId: s.user.id };
    await answerFoodNeeds(d, false);
    await saveNeeds(d, { ...EMPTY_DRAFT, needs: ["gluten_free"], sensitiveConsent: false });
    await saveTaste(d, { ...EMPTY_DRAFT, budget: "under_1000" });
    const rows = await db.service(null, (tx) => tx`select 1 from public.user_sensitive where user_id = ${s.user.id}`);
    expect(rows).toHaveLength(0);
    await expect(api.call("putMySensitive", { body: { allergies: ["gluten"] } })).rejects.toMatchObject({ status: 403 });

    // The spending limit and the areas are saved all the same, and read back for the page.
    await saveNeeds(d, { ...EMPTY_DRAFT, sensitiveConsent: false, spendCap: "1000", avoid: AVOID_AREAS.map((a) => a.slug) });
    const [limits] = await db.service(null, (tx) => tx`select max_spend_minor::int as cap, currency, cardinality(cant_travel_areas) as areas, allergies from public.user_sensitive where user_id = ${s.user.id}`);
    expect(limits).toEqual({ cap: 100_000, currency: "KES", areas: AVOID_AREAS.length, allergies: [] });
    expect(await readSaved(d)).toEqual({ consent: false, needs: null, other: { diet: [], allergies: [] }, limits: { spendCap: "1000", avoid: AVOID_AREAS.map((a) => a.slug) } });
  });

  it("refreshes, survives a restart, and signs out for real", async () => {
    const { session, api, kv } = client();
    await session.restore();
    const p = phone();
    await session.startPhone(p);
    const s = await session.verifyPhone(p, sms.lastCode(p)!);
    expect(await session.refresh()).toBe(true);
    const me = await api.call("getMe");
    expect(me.id).toBe(s.user.id);

    // Restart: a new store on the same keychain refreshes on first use.
    const f = ((url: string, init?: RequestInit) => app.request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), "x-forwarded-for": "10.8.0.1" } })) as typeof fetch;
    const cd = { deviceId: "it-restart-device", fetch: f, baseUrl: "http://api.test", validate: true };
    const again = new SessionStore({ kv, deviceId: cd.deviceId, platform: "android", makeClient: (t) => makeClient(t, cd) });
    await again.restore();
    const api2 = sessionClient(again, cd);
    expect((await api2.call("getMe")).id).toBe(s.user.id);

    const token = await again.getAccessToken();
    await again.signOut();
    const res = await app.request("http://api.test/me", { headers: { authorization: `Bearer ${token}`, "x-forwarded-for": "10.8.0.1" } });
    expect(res.status).toBe(401);
  });

  it.each(["1 second", "3 days"])("a lost refresh answer, tried again %s later, keeps the person signed in", async (ago) => {
    let lose = false;
    const f = (async (url: string, init?: RequestInit) => {
      const res = await app.request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), "x-forwarded-for": "10.8.0.2" } });
      if (lose && String(url).endsWith("/auth/refresh")) {
        lose = false;
        throw new TypeError("Network request failed");
      }
      return res;
    }) as typeof fetch;
    const kv = memoryKv();
    const cd = { deviceId: `it-lost-${ago.replace(" ", "-")}`, fetch: f, baseUrl: "http://api.test", validate: true };
    const open = () => new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
    const first = open();
    await first.restore();
    const p = phone();
    await first.startPhone(p);
    const s = await first.verifyPhone(p, sms.lastCode(p)!);
    lose = true;
    expect(await first.refresh()).toBe(false);
    expect(lose).toBe(false);
    await db.sql`update public.api_sessions set rotated_at = rotated_at - ${ago}::interval where id = ${s.sessionId}`;
    // The app was closed meanwhile and opens again.
    const again = open();
    await again.restore();
    expect((await sessionClient(again, cd).call("getMe")).id).toBe(s.user.id);
    expect(again.getState().status).toBe("signedIn");
    expect(await again.refresh()).toBe(true);
  });
});
