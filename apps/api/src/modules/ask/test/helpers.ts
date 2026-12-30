import { randomUUID } from "node:crypto";
import { fakeIp, nairobi, signIn, testEnv, type TestEnv } from "../../../../test/helpers";
import {
  BudgetBreaker,
  FixtureProvider,
  FixtureSpeechToText,
  ManualClock,
  NAIROBI,
  createMockTools,
  localDayKey,
  type BudgetAlert,
  type RecordingSet,
} from "../agents";
import { cityDateOf } from "../../../../../../services/agents/src/finder/explore";
import { mountAsk } from "../index";
import { setAskRuntime, type AskRuntime } from "../runtime";
import { MemoryVoiceStore } from "../voice";

export { BudgetBreaker };

export interface AskEnv extends TestEnv {
  rt: AskRuntime;
  model: FixtureProvider;
  stt: FixtureSpeechToText;
  voice: MemoryVoiceStore;
  web: ReturnType<typeof createMockTools>["web"];
  alerts: BudgetAlert[];
  /** Today in Nairobi, as the meters count it. */
  today(): string;
  rebuild(o?: AskSetup): Promise<void>;
}

export interface AskSetup {
  recordings?: RecordingSet;
  liveWeb?: boolean;
  /** No model settings at all, so the Ask is read by rules. */
  noModelKey?: boolean;
}

/** Made-up settings that switch a model host on. It is never called: the fixture model replaces it. */
const MADE_UP_HOST = {
  TILLY_MODEL_PROVIDER: "http",
  TILLY_MODEL_SMALL: "made-up",
  TILLY_MODEL_BASE_URL: "http://model.invalid/v1",
  TILLY_MODEL_API_KEY: "made-up",
};

export async function askEnv(o: AskSetup = {}): Promise<AskEnv> {
  const env = (await testEnv()) as AskEnv;
  mountAsk(env.app, env.deps);
  env.alerts = [];
  env.today = () => localDayKey(new Date(), NAIROBI);
  env.rebuild = async (r = {}) => {
    const clock = new ManualClock(new Date());
    const mock = createMockTools(clock, { next: (p) => `${p}_${randomUUID()}` });
    env.model = new FixtureProvider(r.recordings ?? {});
    env.stt = new FixtureSpeechToText();
    env.voice = new MemoryVoiceStore();
    env.web = mock.web;
    env.rt = await setAskRuntime(env.deps, {
      env: r.noModelKey ? {} : MADE_UP_HOST,
      model: env.model,
      stt: env.stt,
      voice: env.voice,
      ...(r.liveWeb === false ? {} : { web: mock.web, pages: mock.pages }),
      onAlert: (a) => env.alerts.push(a),
    });
  };
  await env.rebuild(o);
  return env;
}

/** One line of the stream, read loosely in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StreamLine = any;

/** POST /ask and read the whole stream. */
export async function ask(env: TestEnv, who: { token?: string | null; ip?: string; deviceId?: string }, body: Record<string, unknown>): Promise<{ status: number; lines: StreamLine[]; type: string | null; json?: unknown }> {
  const res = await env.app.request("http://api.test/ask", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": who.ip ?? fakeIp(),
      ...(who.token ? { authorization: `Bearer ${who.token}` } : {}),
      ...(who.deviceId ? { "x-device-id": who.deviceId } : {}),
    },
    body: JSON.stringify({ mode: "text", conversationId: "c1", channel: "app", ...body }),
  });
  const text = await res.text();
  if (!res.ok) return { status: res.status, lines: [], type: res.headers.get("content-type"), json: JSON.parse(text) };
  return { status: res.status, type: res.headers.get("content-type"), lines: text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as StreamLine) };
}

export async function call(env: TestEnv, who: { token?: string | null; ip?: string }, method: string, path: string, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await env.app.request(`http://api.test${path}`, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": who.ip ?? fakeIp(), ...(who.token ? { authorization: `Bearer ${who.token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

export async function member(env: TestEnv) {
  return signIn(env);
}

/** A member with a saved yes to Tilly: without it nothing goes to the model, the web or speech to text (said-no.test.ts). */
export async function yesMember(env: TestEnv) {
  const m = await member(env);
  const r = await call(env, { token: m.token }, "POST", "/me/consents", { type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "test" });
  if (r.status !== 201) throw new Error(`the yes was not saved: ${r.status}`);
  return m;
}

const OPEN_LATE = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-02:00"]]));

/** Made-up live places in an area with a tag, checked today (no real venue). */
export async function seedTagged(env: TestEnv, o: { area: string; tag: string; category: string; n?: number; priceKes?: number; confidence?: number; diets?: string[] }): Promise<string[]> {
  const city = await nairobi(env);
  const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = ${o.area} limit 1`;
  const [tag] = await env.admin.sql<{ id: string }[]>`
    insert into public.tags (slug, label, tag_group, status) values (${o.tag}, ${o.tag}, 'style', 'shared')
    on conflict (slug) do update set status = 'shared' returning id`;
  const dietIds = [];
  for (const d of o.diets ?? []) {
    const [t] = await env.admin.sql<{ id: string }[]>`select id from public.tags where slug = ${d}`;
    if (t) dietIds.push(t.id);
  }
  const ids: string[] = [];
  for (let i = 0; i < (o.n ?? 3); i++) {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, area_id, listing_status, price_per_head_minor, currency, hours, booking_method, confidence, last_verified)
      values (${`Made-up ${o.tag} ${randomUUID().slice(0, 6)}`}, ${o.category},
              extensions.st_setsrid(extensions.st_makepoint(${36.81 + i * 0.001}, ${-1.268 - i * 0.001}), 4326)::extensions.geography,
              ${city}, ${area!.id}, 'live', ${(o.priceKes ?? 1500) * 100}, 'KES', ${env.admin.sql.json(OPEN_LATE)}, 'walk_in', ${o.confidence ?? 0.9}, now())
      returning id`;
    await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin, weight) values (${p!.id}, ${tag!.id}, 'venue', 1)`;
    for (const d of dietIds) await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin, weight) values (${p!.id}, ${d}, 'venue', 1)`;
    ids.push(p!.id);
  }
  await env.admin.sql`select ranking.refresh_places(${ids}::uuid[])`;
  return ids;
}

/** Adds one more shared tag to made-up places, and refreshes their ranking rows. */
export async function addTag(env: TestEnv, ids: string[], slug: string): Promise<void> {
  const [tag] = await env.admin.sql<{ id: string }[]>`
    insert into public.tags (slug, label, tag_group, status) values (${slug}, ${slug}, 'style', 'shared')
    on conflict (slug) do update set status = 'shared' returning id`;
  for (const id of ids) await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin, weight) values (${id}, ${tag!.id}, 'venue', 1) on conflict do nothing`;
  await env.admin.sql`select ranking.refresh_places(${ids}::uuid[])`;
}

/** [year, month 1-12, day] of the Explore day `daysOut` days after the one `now` is in (Nairobi). */
export function seedDay(now: Date, daysOut: number): [number, number, number] {
  const [y, m, d] = cityDateOf(now, NAIROBI).split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + daysOut));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}

/** A made-up live event at a venue, `daysOut` Explore days from today (Nairobi), starting at 20:00 there. */
export async function seedEvent(
  env: TestEnv,
  o: { tag: string; placeId: string; daysOut: number; status?: string; category?: string; ageLimit?: number },
): Promise<string> {
  const city = await nairobi(env);
  // Explore's day starts at 05:00, so between 00:00 and 05:00 "today" is still yesterday's date.
  const [y, m, d] = seedDay(new Date(), o.daysOut);
  const day = new Date(Date.UTC(y, m - 1, d, 17, 0, 0));
  const [ev] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, subcategories, starts_at, city_id, place_id, listing_status, label, status, age_limit, confidence, last_checked)
    values (${`Made-up ${o.tag} night ${randomUUID().slice(0, 6)}`}, ${o.category ?? "events"}, ${[o.tag.replace(/-/g, "_")]}, ${day}, ${city}, ${o.placeId}, 'live', 'verified',
            ${o.status ?? "scheduled"}, ${o.ageLimit ?? null}, 0.9, now())
    returning id`;
  return ev!.id;
}

export function parse(q: Record<string, unknown>) {
  return { reply: { topic: "going_out", categories: [], tags: [], near: true, diet: [], forGroup: false, language: "en", ...q }, inputTokens: 400, outputTokens: 80 };
}

/** A minimal AAC M4A whose sample tables hold `seconds` of audio (16 kHz, 1,024-sample frames). */
export function m4a(seconds: number): Uint8Array {
  const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const box = (type: string, ...parts: number[][]) => {
    const body = parts.flat();
    return [...be32(8 + body.length), ...[...type].map((c) => c.charCodeAt(0)), ...body];
  };
  const frames = Math.round((seconds * 16000) / 1024);
  // AAC-LC at 16 kHz, mono (the esds AudioSpecificConfig 0x14 0x08).
  const dcd = [0x04, 17, 0x40, 0x15, 0, 0, 0, ...be32(0), ...be32(0), 0x05, 2, 0x14, 0x08];
  const es = [0x03, 3 + dcd.length + 3, 0, 1, 0, ...dcd, 0x06, 1, 2];
  const mp4a = box("mp4a", [0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0], be32(0), [0, 1, 0, 16, 0, 0, 0, 0], be32(16000 * 65536), box("esds", be32(0), es));
  return new Uint8Array([
    ...box("ftyp", [..."M4A "].map((c) => c.charCodeAt(0)), be32(0)),
    ...box("moov", box("trak", box("mdia",
      box("mdhd", be32(0), be32(0), be32(0), be32(16000), be32(0), be32(0)),
      box("hdlr", be32(0), be32(0), [..."soun"].map((c) => c.charCodeAt(0)), be32(0), be32(0), be32(0)),
      box("minf", box("stbl", box("stts", be32(0), be32(1), be32(frames), be32(1024)), box("stsd", be32(0), be32(1), mp4a), box("stsz", be32(0), be32(100), be32(frames)))),
    ))),
  ]);
}
