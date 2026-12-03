/**
 * The made-up world behind the store screenshots: one fake API (no database, no key, no account)
 * built from the app's own test fakes and the made-up Nairobi of packages/fixtures.
 *
 * Which fake answers what:
 *   /plans...            the plan fake (a Friday dinner with three friends, pitches and votes)
 *   /places/<id>         the hub fake (a full place page)
 *   other /places, /events, /feeds, /search, /me/saves, /auth...   the hub fake
 *   everything else      the Me fake (Takes, Activity, Crews, profile), then the hub fake
 *   POST /ask            the app's fixture Tilly, run here and streamed as the live route would
 *
 * Every date comes from the fixed clock the runner passes in, so two runs give the same screens.
 * Text that only exists to mark data as made-up in tests is replaced by plain venue wording, so a
 * store picture never shows the word "fixture". Nothing here reads a file outside the repository or
 * opens a network connection.
 */
import Module, { createRequire } from "node:module";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const mobile = resolve(here, "../..");

/** Words in the test fakes that must not reach a store picture, and what is shown instead. */
const WORDING = [
  [/Made-up Events \(fixture\)/g, "Nairobi Nights"],
  [/Made-up data \(fixture\)/g, "Venue records"],
  [/Made-up Friend A/g, "Wanjiru"],
  [/Made-up Friend B/g, "Otieno"],
  [/Made-up take number \d+/g, "Great spot for a group, we will be back."],
];

/** The made-up signed-in person (a first name and a handle, nothing real). */
const SHOT_USER = { firstName: "Amani", handle: "amani.ke" };

let loaded = null;

/** Loads the TypeScript test fakes once (they are TypeScript in a package without "type": "module"). */
export function loadFakes() {
  if (loaded) return loaded;
  const fixtures = resolve(mobile, "../../packages/fixtures/dist/src/index.js");
  if (!statSync(fixtures, { throwIfNoEntry: false })) {
    throw new Error("packages/fixtures is not built. Run: pnpm --filter @tonightly/fixtures build");
  }
  // packages/fixtures only names an "import" entry; point that one name at its built file.
  const resolveFilename = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    return request === "@tonightly/fixtures" ? fixtures : resolveFilename.call(this, request, ...rest);
  };
  const load = createRequire(import.meta.url);
  const at = (p) => resolve(mobile, p);
  loaded = {
    hubFake: load(at("src/features/explore/__tests__/hubFake.ts")).hubFake,
    b17World: load(at("src/features/me/__tests__/b17Fake.ts")).b17World,
    b17Take: load(at("src/features/me/__tests__/b17Fake.ts")).take,
    plan: load(at("src/features/plan/__tests__/fakePlanApi.ts")),
    fixtureTilly: load(at("src/features/ask/model/fixtureTilly.ts")).fixtureTilly,
    askWorld: JSON.parse(readFileSync(at("src/features/ask/fixture/world.json"), "utf8")),
    fixtures: load(fixtures),
  };
  return loaded;
}

const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

/** Plain venue wording instead of the test fakes' made-up markers. */
function cleanWording(text) {
  return WORDING.reduce((s, [from, to]) => s.replace(from, to), text);
}

/**
 * A fresh made-up world.
 * @param {{ now: number }} o  now: the fixed clock, in ms.
 */
export function makeWorld({ now }) {
  const { hubFake, b17World, b17Take, plan: planMod, fixtureTilly, askWorld, fixtures } = loadFakes();
  const areaName = new Map(fixtures.AREAS.map((a) => [a.slug, a.name]));
  const clock = () => now;
  // The fixtures lay events out from an anchor day: two days before "now", so the first event
  // (a late-night one) is on tonight's evening.
  const hub = hubFake({ newAccount: false, now: new Date(now - 2 * 86_400_000) });
  const me = b17World();
  const meFetch = me.wrap(hub.fetch);

  // The signed-in person's own Takes: a few places they have been to, newest first.
  const myTakes = [
    ["Ndizi Grill", 4.5, "The garden table fits the whole crew. Good plates, quick service.", 26 * 60],
    ["Kahawa Kitchen", 5, "Brunch here never disappoints. Book ahead on Saturdays.", 3 * 24 * 60],
    ["Limau House", 4, "Relaxed spot, fair prices, and easy to find.", 6 * 24 * 60],
    ["Mango Corner Café", 4.5, "Great coffee and a calm room to catch up.", 9 * 24 * 60],
  ];
  for (const [name, overall, text, minsAgo] of myTakes) {
    const place = hub.places.find((p) => p.name === name);
    if (!place) continue;
    const id = `d54ec9ce-7154-5dc0-a3ce-${String(me.takes.size + 100).padStart(12, "0")}`;
    me.takes.set(id, b17Take({
      id, mine: true, overall, text, target: { kind: "place", placeId: place.id }, commentCount: 0, reactions: { counts: {}, mine: [] },
      author: { id: planMod.ME, handle: SHOT_USER.handle, firstName: SHOT_USER.firstName, photoPath: null },
      verification: { level: "v1", badge: "Visited" }, createdAt: new Date(now - minsAgo * 60_000).toISOString(),
    }));
  }
  // The sample Take b17World ships with is about a place nobody sees elsewhere: leave only these.
  for (const [id, t] of [...me.takes]) if (t.mine && !myTakes.some(([n]) => hub.places.find((p) => p.name === n)?.id === t.target.placeId)) me.takes.delete(id);
  const plans = planMod.fakePlanApi({ now: clock });
  // The app's key-value store on a phone is the keychain; here the caps live in memory.
  const data = new Map();
  const kv = { get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async (k) => void data.delete(k) };
  const tilly = fixtureTilly({ world: askWorld, kv, who: () => "shots", now: clock, delays: { ours: 0, web: 0 } });

  // Feeds in time order from now, so "tonight" is tonight, not a day in the past.
  const upcoming = hub.events
    .filter((e) => Date.parse(e.starts_at) >= now - 3 * 3600_000)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const rank = new Map(upcoming.map((e, i) => [e.id, i]));
  const keepUpcoming = (items) => items.filter((x) => rank.has(x.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id));

  async function viaHub(url, init) {
    const path = new URL(url, "http://api.test").pathname.replace(/^\/api/, "");
    const res = await hub.fetch(url, init);
    if (init?.method && init.method !== "GET") return res;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("json")) return res;
    const data = await res.clone().json();
    if (path === "/events" && Array.isArray(data.events)) data.events = keepUpcoming(data.events);
    if (path.startsWith("/feeds/") && Array.isArray(data.items)) {
      const events = data.items.filter((i) => i.kind === "event");
      if (events.length) data.items = [...keepUpcoming(events), ...data.items.filter((i) => i.kind !== "event")];
    }
    // Areas by name ("Westlands"), not by slug ("westlands").
    for (const row of [...(data.items ?? []), ...(data.results ?? [])]) {
      if (row?.display?.area && areaName.has(row.display.area)) row.display.area = areaName.get(row.display.area);
      // The fakes mark rows with test warnings (unconfirmed allergies, hours not checked); keep only the real age rule.
      if (Array.isArray(row?.flags)) row.flags = row.flags.filter((f) => f === "adults_only");
    }
    return json(res.status, JSON.parse(cleanWording(JSON.stringify(data))));
  }

  /** The session the app saves after a sign-in, with expiry times on the fixed clock. */
  async function fixClock(res) {
    if (!res.ok) return res;
    const body = await res.clone().json();
    if (body.expiresAt) body.expiresAt = new Date(now + 15 * 60_000).toISOString();
    if (body.sessionEndsAt) body.sessionEndsAt = new Date(now + 60 * 86_400_000).toISOString();
    if (body.user) body.user = { ...body.user, ...SHOT_USER, createdAt: new Date(now - 40 * 86_400_000).toISOString() };
    return json(res.status, body);
  }

  /** One request to the fake API. */
  async function api(url, init) {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "") || "/";
    const method = init?.method ?? "GET";
    if (path === "/plans" || path.startsWith("/plans/")) return plans.fetch(url, init);
    if (path.startsWith("/auth/")) return fixClock(await hub.fetch(url, init));
    if (path === "/me" && method === "GET") {
      const res = await hub.fetch(url, init);
      const user = await res.json();
      return json(res.status, { ...user, ...SHOT_USER, createdAt: new Date(now - 40 * 86_400_000).toISOString() });
    }
    if (/^\/places\/[^/]+$/.test(path) || path === "/places" || path === "/events" || /^\/events\/[^/]+$/.test(path)
      || path.startsWith("/feeds/") || path === "/search" || /^\/places\/[^/]+\/(ratings|menu)$/.test(path)) {
      return viaHub(url, init);
    }
    const res = await meFetch(url, init);
    return res;
  }

  /** Signs in on the fake, as the app would, and returns what the app keeps on the phone. */
  async function signIn(deviceId) {
    const post = (path, body) => api(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": deviceId }, body: JSON.stringify(body) });
    await post("/auth/otp/start", { phone: hub.phone, deviceId });
    const s = await (await post("/auth/otp/verify", { phone: hub.phone, code: "123456", deviceId, platform: "web" })).json();
    return { accessToken: s.accessToken, refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user };
  }

  /**
   * A Saturday brunch for three, with three places pitched and every vote in but one of mine.
   * Returns the plan's id.
   */
  async function seedPlan() {
    const { WANJIRU, OTIENO, PLACES } = planMod;
    // Saturday, 11am to 2pm in Nairobi (UTC+3), the day after "now".
    const day = new Date(now + 3 * 3600_000 + 86_400_000).toISOString().slice(0, 10);
    const body = {
      title: "Saturday brunch", occasion: "brunch", planDate: day,
      proposedWindow: { start: `${day}T08:00:00.000Z`, end: `${day}T11:00:00.000Z` },
      memberIds: [WANJIRU, OTIENO],
      deadline: new Date(now + 5 * 3600_000).toISOString(),
    };
    const created = await (await plans.fetch("http://api.test/plans", { method: "POST", body: JSON.stringify(body) })).json();
    const id = created.plan.id;
    plans.as(WANJIRU).join(id);
    plans.as(OTIENO).join(id);
    const grill = plans.as(WANJIRU).pitch(id, PLACES[0].id);
    const oven = plans.as(OTIENO).pitch(id, PLACES[3].id);
    plans.tillyPick(id, PLACES[7].id, "Fits the group's budget and is close to everyone.");
    plans.as(WANJIRU).vote(id, grill, "love");
    plans.as(WANJIRU).vote(id, oven, "in");
    plans.as(OTIENO).vote(id, oven, "love");
    plans.as(OTIENO).vote(id, grill, "maybe");
    for (const who of [WANJIRU, OTIENO]) plans.as(who).works(id);
    // The signed-in person has voted for the grill; the cafe pick is still open for them.
    const vote = { method: "POST", body: JSON.stringify({ value: "love", via: "list" }) };
    await plans.fetch(`http://api.test/plans/${id}/pitches/${grill}/vote`, vote);
    return { planId: id };
  }

  return {
    api,
    signIn,
    seedPlan,
    ask: (req, onEvent) => tilly.ask(req, onEvent),
    askQuota: () => tilly.quota(),
    hub,
    /** A place by its exact name, or null. */
    placeId: (name) => hub.places.find((p) => p.name === name)?.id ?? null,
    /** The first upcoming event with this exact title, or null. */
    eventId: (title) => upcoming.find((e) => e.title === title)?.id ?? null,
  };
}
