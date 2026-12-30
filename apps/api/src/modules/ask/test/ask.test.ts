import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classifyKey } from "../../../../../../services/agents/src/finder/classify";
import { tomorrowEvening } from "../../../../test/helpers";
import { fakeIp } from "../../../../test/helpers";
import type { RecordingSet } from "../agents";
import { waNumber } from "../catalog";
import { ask, askEnv, call, m4a, yesMember as member, parse, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
// "cosy" is a word the rules do not understand, so with a model on the model reads these Asks (a plain
// "rooftop bar in Westlands" is read by the rules first and never reaches the model: ps114).
const ROOFTOP = "a cosy rooftop bar in Westlands";
const SUSHI = "a cosy sushi place in Westlands";

beforeAll(async () => {
  env = await askEnv();
  await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
});
afterAll(async () => {
  await env?.close();
});

async function reset(recordings: RecordingSet = {}, o: { noModelKey?: boolean } = {}) {
  await env.rebuild({ recordings, ...o });
  await env.admin.sql`delete from public.budget_days`;
  await env.admin.sql`update public.app_config set value = '{}' where key = 'tilly.service_day_usd'`;
}

const RECORDED: RecordingSet = {
  [classifyKey(ROOFTOP)]: parse({ intent: "venue", categories: ["drinks"], tags: ["rooftop"], area: "Westlands" }),
  [classifyKey(SUSHI)]: parse({ intent: "food", categories: ["food"], tags: ["sushi"], area: "Westlands" }),
};

describe("POST /ask streams the answer in order", () => {
  beforeEach(() => reset(RECORDED));

  it("run, understood, searching ours, options, answer, and logs the run", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    expect(r.status).toBe(200);
    expect(r.type).toMatch(/application\/x-ndjson/);
    expect(r.lines.map((l) => (l.type === "searching" || l.type === "options" ? `${l.type}:${l.step ?? l.level}` : l.type))).toEqual([
      "run",
      "understood",
      "searching:ours",
      "options:1",
      "answer",
    ]);
    const run = r.lines[0] as { runId: string; quota: { asksLeft: number; liveLeft: number } };
    expect(run.quota).toEqual({ asksLeft: 20, asksPerDay: 20, liveLeft: 5, livePerDay: 5 });
    const answer = (r.lines.at(-1) as { answer: Record<string, unknown>; quota: { asksLeft: number } }).answer;
    expect(answer).toMatchObject({ kind: "options", runId: run.runId, requestId: run.runId, levelReached: 1 });
    expect(answer).not.toHaveProperty("cost");
    expect(answer).not.toHaveProperty("meta");
    const options = answer.options as { title: string; category: string; sources: { url: string }[]; actions: { kind: string }[] }[];
    expect(options.length).toBeGreaterThanOrEqual(3);
    expect(options.length).toBeLessThanOrEqual(5);
    expect(options.every((o) => o.title.startsWith("Made-up rooftop") && o.category === "drinks")).toBe(true);
    expect(options[0]!.sources[0]!.url).toMatch(/^\/places\//);
    expect((r.lines.at(-1) as { quota: { asksLeft: number } }).quota.asksLeft).toBe(19);

    const [row] = await env.admin.sql<{ agent: string; levelUsed: number; outcome: string; costMicroUsd: number; parsedIntent: { tags: string[] }; userId: string }[]>`
      select agent, level_used, outcome, cost_micro_usd, parsed_intent, user_id from public.agent_runs where id = ${run.runId}`;
    expect(row).toMatchObject({ agent: "finder", levelUsed: 1, outcome: "options:model", userId: m.userId });
    expect(row!.costMicroUsd).toBeGreaterThan(0);
    expect(row!.parsedIntent.tags).toEqual(["rooftop"]);
    const [t] = await env.admin.sql<{ body: string }[]>`select body from public.ask_texts where run_id = ${run.runId}`;
    expect(t!.body).toBe(ROOFTOP);
    const [u] = await env.admin.sql<{ count: number; cost: number }[]>`
      select count, cost_micro_usd as cost from public.usage_counters where user_id = ${m.userId} and meter = 'asks' and day = ${env.today()}::date`;
    expect(u).toMatchObject({ count: 1 });
    expect(u!.cost).toBeGreaterThan(0);
  });

  it("goes to the web when our data is short, and the search spend lands on the breaker", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    const steps = r.lines.map((l) => (l.type === "searching" ? `searching:${l.step}` : l.type));
    expect(steps).toContain("searching:web");
    const answer = (r.lines.at(-1) as { answer: { levelReached: number } }).answer;
    expect(answer.levelReached).toBe(2);
    expect(env.web.calls).toHaveLength(1);
    const days = await env.admin.sql<{ service: string; spendMicroUsd: number }[]>`select service, spend_micro_usd from public.budget_days order by service`;
    const search = days.find((d) => d.service === "search")!;
    expect(search.spendMicroUsd).toBe(5000); // the reservation was swapped for the real $0.005
    const [u] = await env.admin.sql<{ count: number }[]>`
      select count from public.usage_counters where user_id = ${m.userId} and meter = 'live_asks' and day = ${env.today()}::date`;
    expect(u!.count).toBe(1);
  });

  it("a follow-up chip refines the earlier answer without a model call", async () => {
    const m = await member(env);
    const first = await ask(env, { token: m.token }, { text: ROOFTOP });
    const runId = (first.lines[0] as { runId: string }).runId;
    const calls = env.model.calls.length;
    const r = await ask(env, { token: m.token }, { text: "Cheaper", followUpOf: runId });
    expect(env.model.calls.length).toBe(calls);
    const understood = r.lines.find((l) => l.type === "understood") as { summary: string[] };
    expect(understood.summary).toContain("Under KES 1,500");
  });

  it("rejects a bad body before streaming", async () => {
    const r = await ask(env, {}, { text: "", mode: "text" });
    expect(r.status).toBe(400);
  });
});

describe("caps (plan/03 section 7, founder decision #18)", () => {
  beforeEach(() => reset(RECORDED));

  it("the 21st Ask of the day is refused politely and costs nothing", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count) values (${m.userId}, ${env.today()}::date, 'asks', 20)`;
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    expect((r.lines.at(-1) as { answer: { kind: string; message: string } }).answer).toMatchObject({ kind: "rate_limited", message: expect.stringMatching(/20 Asks/) });
    expect(env.model.calls).toHaveLength(0);
  });

  it("after 5 live Asks the person gets our data and an honest note", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count) values (${m.userId}, ${env.today()}::date, 'live_asks', 5)`;
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    const a = (r.lines.at(-1) as { answer: { levelReached: number; notes: string[] } }).answer;
    expect(a.levelReached).toBe(1);
    expect(a.notes.join(" ")).toMatch(/today’s live web searches/);
    expect(env.web.calls).toHaveLength(0);
  });

  it("over $0.50 of Tilly this month: data and cache only", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count, cost_micro_usd) values (${m.userId}, ${env.today()}::date, 'pages', 0, 499000)`;
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    expect((r.lines.at(-1) as { answer: { notes: string[] } }).answer.notes.join(" ")).toMatch(/this month/);
    expect(env.web.calls).toHaveLength(0);
  });

  it("two live Asks at the same moment with one left: only one searches", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count) values (${m.userId}, ${env.today()}::date, 'live_asks', 4)`;
    await Promise.all([ask(env, { token: m.token }, { text: SUSHI }), ask(env, { token: m.token }, { text: SUSHI })]);
    expect(env.web.calls.length).toBe(1);
    const [u] = await env.admin.sql<{ count: number }[]>`select count from public.usage_counters where user_id = ${m.userId} and meter = 'live_asks'`;
    expect(u!.count).toBe(5);
  });
});

describe("the breaker demo: trip it, see data-only answers", () => {
  beforeEach(() => reset(RECORDED));

  it("tier S tripped: no model call, the Ask is read by rules, our data answers", async () => {
    const m = await member(env);
    await env.rt.budget.force("tier_s", true);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    const a = (r.lines.at(-1) as { answer: { kind: string; levelReached: number; notes: string[]; options: unknown[] } }).answer;
    expect(env.model.calls).toHaveLength(0);
    expect(a.kind).toBe("options");
    expect(a.options.length).toBeGreaterThan(0);
    expect(a.notes.join(" ")).toMatch(/Live search is busy/);
    expect(a.notes.join(" ")).toMatch(/our listings only/);
    const [row] = await env.admin.sql<{ outcome: string }[]>`select outcome from public.agent_runs where id = ${(r.lines[0] as { runId: string }).runId}`;
    expect(row!.outcome).toBe("options:rules");
  });

  it("search tripped: the model still reads the Ask, but nothing is searched or read", async () => {
    const m = await member(env);
    await env.rt.budget.force("search", true);
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    expect(env.model.calls).toHaveLength(1);
    expect(env.web.calls).toHaveLength(0);
    expect((r.lines.at(-1) as { answer: { levelReached: number } }).answer.levelReached).toBe(1);
    await env.rt.budget.force("search", false);
  });

  it("spend crosses 70% (one alert) then the cap (trip), then Asks are data-only", async () => {
    await env.admin.sql`update public.app_config set value = '{"search": 0.012}' where key = 'tilly.service_day_usd'`;
    const a = await member(env);
    const b = await member(env);
    const c = await member(env);
    await ask(env, { token: a.token }, { text: SUSHI });
    expect(env.alerts).toEqual([]);
    await env.rebuild({ recordings: RECORDED }); // fresh caches, so the second Ask searches again
    await ask(env, { token: b.token }, { text: SUSHI });
    expect(env.alerts.map((x) => `${x.service}:${x.kind}`)).toEqual(["search:warning_70"]);
    await env.rebuild({ recordings: RECORDED });
    const r = await ask(env, { token: c.token }, { text: SUSHI });
    expect(env.web.calls).toHaveLength(0);
    // $0.010 of $0.012 settled: the next $0.005 search cannot fit, so the breaker trips, and says so once.
    const [row] = await env.admin.sql<{ breakerState: string; alert100At: Date | null }[]>`select breaker_state, alert_100_at from public.budget_days where service = 'search'`;
    expect(row!.breakerState).toBe("tripped");
    expect(row!.alert100At).not.toBeNull();
    expect(env.alerts.map((x) => `${x.service}:${x.kind}`)).toEqual(["search:warning_70", "search:tripped_100"]);
    env.alerts.length = 0;
    await env.rebuild({ recordings: RECORDED });
    await ask(env, { token: c.token }, { text: SUSHI });
    expect(env.alerts).toEqual([]); // not sent again
    expect((r.lines.at(-1) as { answer: { notes: string[] } }).answer.notes.join(" ")).toMatch(/Live search is busy/);
  });

  it("no model key at all: every Ask is read by rules and answered from our data", async () => {
    await reset({}, { noModelKey: true });
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    const a = (r.lines.at(-1) as { answer: { kind: string; notes: string[] } }).answer;
    expect(a.kind).toBe("options");
    expect(a.notes.join(" ")).toMatch(/our listings only/);
  });
});

describe("round 1 review: money and data rules", () => {
  beforeEach(() => reset(RECORDED));

  it("the monthly cap is hard: parallel live Asks at $0.495 cannot pass $0.50", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count, cost_micro_usd) values (${m.userId}, ${env.today()}::date, 'pages', 0, 495000)`;
    await Promise.all(Array.from({ length: 5 }, () => ask(env, { token: m.token }, { text: SUSHI })));
    const [sum] = await env.admin.sql<{ total: number }[]>`select sum(cost_micro_usd)::int as total from public.usage_counters where user_id = ${m.userId}`;
    expect(sum!.total).toBeLessThanOrEqual(500_000);
    expect(env.web.calls).toHaveLength(0);
  });

  it("a voice note longer than a minute is refused before the host is called, whatever its size, and deleted", async () => {
    const m = await member(env);
    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 2_000, seconds: 59.6 });
    expect(up.status).toBe(201);
    const path = up.json.voicePath as string;
    // Three hours of near-silent audio in a tiny file: the sample table says so.
    env.voice.files.set(path, { contentType: "audio/mp4", data: m4a(3 * 3600) });
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path });
    expect((r.lines.at(-1) as { type: string; message: string })).toMatchObject({ type: "error", message: expect.stringMatching(/too long/) });
    expect(env.stt.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
    // Formats whose length cannot be read are not accepted at all.
    expect((await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/ogg", bytes: 2_000, seconds: 3 })).status).toBe(400);
    // The register row stays until the upload link has expired, so a late re-upload is swept too.
    const [reg] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.ask_voice_uploads where path = ${path}`;
    expect(reg!.n).toBe(1);
  });

  it("voice notes that never reach Tilly are swept after a day", async () => {
    const { sweepVoiceNotes } = await import("../voice");
    const m = await member(env);
    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 10, seconds: 3 });
    const path = up.json.voicePath as string;
    env.voice.files.set(path, { contentType: "audio/mp4", data: new Uint8Array(10) });
    await env.admin.sql`update public.ask_voice_uploads set created_at = now() - interval '4 hours' where path = ${path}`;
    expect(await sweepVoiceNotes(env.deps, env.voice)).toBeGreaterThanOrEqual(1);
    expect(env.voice.files.has(path)).toBe(false);
  });

  it("places closed for now or not open yet are never offered", async () => {
    const ids = await seedTagged(env, { area: "Karen", tag: "salsa-night", category: "nightlife", n: 3 });
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${ids[0]!}`;
    await env.admin.sql`update public.places set status = 'opening_soon' where id = ${ids[1]!}`;
    await env.admin.sql`select ranking.refresh_places(${ids}::uuid[])`;
    await env.rebuild({ recordings: { [classifyKey("a cosy salsa night in Karen")]: parse({ intent: "venue", categories: ["nightlife"], tags: ["salsa_night"], area: "Karen" }) } });
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: "a cosy salsa night in Karen" });
    const a = (r.lines.at(-1) as { answer: { options?: { refId: string; cautions: string[] }[]; closest?: unknown[] } }).answer;
    const opts = a.options ?? [];
    expect(opts.map((o) => o.refId)).not.toContain(ids[0]);
    expect(opts.map((o) => o.refId)).toContain(ids[2]);
    expect([...opts, ...((a.closest ?? []) as { refId: string }[])].map((o) => o.refId)).not.toContain(ids[1]);
  });

  it("a place taken down after an answer was cached is not shown again", async () => {
    const ids = await seedTagged(env, { area: "Lavington", tag: "takedown-test", category: "food", n: 3 });
    const rec = { [classifyKey("takedown test in Lavington")]: parse({ intent: "food", categories: ["food"], tags: ["takedown_test"], area: "Lavington" }) };
    await env.rebuild({ recordings: rec });
    const m = await member(env);
    const first = await ask(env, { token: m.token }, { text: "takedown test in Lavington" });
    expect(((first.lines.at(-1) as { answer: { options: { refId: string }[] } }).answer.options ?? []).map((o) => o.refId)).toContain(ids[0]);
    await env.admin.sql`update public.places set listing_status = 'removed' where id = ${ids[0]!}`;
    const again = await ask(env, { token: m.token }, { text: "takedown test in Lavington" });
    const a = (again.lines.at(-1) as { answer: { cached: boolean; options?: { refId: string }[] } }).answer;
    expect(a.cached).toBe(true);
    expect((a.options ?? []).map((o) => o.refId)).not.toContain(ids[0]);
  });

  it("every answer carries the run's id as runId (what B15's phone reads) and requestId (B04's name)", async () => {
    const m = await member(env);
    await env.admin.sql`insert into public.usage_counters (user_id, day, meter, count) values (${m.userId}, ${env.today()}::date, 'asks', 20)`;
    const limited = await ask(env, { token: m.token }, { text: ROOFTOP });
    const runId = (limited.lines[0] as { runId: string }).runId;
    expect((limited.lines.at(-1) as { answer: Record<string, unknown> }).answer).toMatchObject({ kind: "rate_limited", runId, requestId: runId });

    // An answer emptied by a takedown just before it is sent is rebuilt in the API: it keeps the id.
    const ids = await seedTagged(env, { area: "Kileleshwa", tag: "runid-test", category: "food", n: 3 });
    await env.rebuild({ recordings: { [classifyKey("runid test in Kileleshwa")]: parse({ intent: "food", categories: ["food"], tags: ["runid_test"], area: "Kileleshwa" }) } });
    const other = await member(env);
    await ask(env, { token: other.token }, { text: "runid test in Kileleshwa" });
    await env.admin.sql`update public.places set listing_status = 'removed' where id = any(${ids}::uuid[])`;
    const again = await ask(env, { token: other.token }, { text: "runid test in Kileleshwa" });
    const againId = (again.lines[0] as { runId: string }).runId;
    expect((again.lines.at(-1) as { answer: Record<string, unknown> }).answer).toMatchObject({ kind: "no_results", runId: againId, requestId: againId });
  });

  it("Message the venue opens wa.me with the number in international form", () => {
    expect(waNumber("0712 345 678")).toBe("254712345678");
    expect(waNumber("+254 712-345-678")).toBe("254712345678");
    expect(waNumber("254712345678")).toBe("254712345678");
    expect(waNumber("712345678")).toBe("254712345678"); // the 0 left off
    expect(waNumber("612345678")).toBeNull(); // nine digits, but no Kenyan number starts 6
    expect(waNumber("call us")).toBeNull();
    expect(waNumber(null)).toBeNull();
  });

  it("visitors behind one shared IP each get their own 10 Asks", async () => {
    const ip = fakeIp();
    for (let i = 0; i < 10; i++) await ask(env, { ip, deviceId: "phone-a-" + ip }, { text: ROOFTOP });
    const b = await ask(env, { ip, deviceId: "phone-b-" + ip }, { text: ROOFTOP });
    expect((b.lines.at(-1) as { answer: { kind: string } }).answer.kind).not.toBe("rate_limited");
  });

  it("takedown lists are honoured by the page reader's opt-out check (source_optouts, discovery_optouts)", async () => {
    const { isOptedOut } = await import("../runtime");
    await env.admin.sql`insert into public.source_optouts (pattern, scope) values ('takendown.example', 'domain') on conflict do nothing`;
    await env.admin.sql`insert into public.source_optouts (pattern, scope) values ('https://www.listing.example/venue/42', 'url') on conflict do nothing`;
    await env.admin.sql`insert into public.source_optouts (pattern, scope) values ('nation-made-up.example/events/x', 'url') on conflict do nothing`;
    await env.admin.sql`insert into public.discovery_optouts (kind, value) values ('domains', 'https://www.private-club.example') on conflict do nothing`;
    expect(await isOptedOut(env.deps, "takendown.example")).toBe(true);
    expect(await isOptedOut(env.deps, "www.takendown.example")).toBe(true);
    expect(await isOptedOut(env.deps, "events.takendown.example.")).toBe(true);
    expect(await isOptedOut(env.deps, "private-club.example")).toBe(true);
    expect(await isOptedOut(env.deps, "listing.example", "https://listing.example/venue/42?x=1")).toBe(true);
    expect(await isOptedOut(env.deps, "listing.example", "https://listing.example/venue/7")).toBe(false);
    expect(await isOptedOut(env.deps, "listing.example", "https://listing.example/venue/420")).toBe(false);
    expect(await isOptedOut(env.deps, "nation-made-up.example", "https://nation-made-up.example/events/x/")).toBe(true);
    expect(await isOptedOut(env.deps, "nation-made-up.example", "http://www.nation-made-up.example/events/x/photos")).toBe(true);
    expect(await isOptedOut(env.deps, "fine.example")).toBe(false);
  });

  it("an opt-out given as a link stops the page however the link is typed", async () => {
    const { isOptedOut } = await import("../runtime");
    const sql = env.admin.sql;
    await sql`insert into public.source_optouts (pattern, scope) values ('https://m.typed-p1.example/venue/42/?igsh=1', 'url'), ('https://m.host-p1.example/', 'domain') on conflict do nothing`;
    await sql`insert into public.discovery_optouts (kind, value) values ('urls', 'http://www.found-p1.example/Page/?utm_source=qr'), ('domains', 'm.site-p1.example') on conflict do nothing`;
    const page = (host: string, path: string) => isOptedOut(env.deps, host, `https://${host}${path}`);
    expect(await page("typed-p1.example", "/venue/42")).toBe(true);
    expect(await page("www.typed-p1.example", "/Venue/42/?fbclid=2#x")).toBe(true);
    expect(await page("m.typed-p1.example", "/venue/42/menu")).toBe(true);
    expect(await page("typed-p1.example", "/venue/420")).toBe(false);
    expect(await page("typed-p1.example", "/venue/7")).toBe(false);
    expect(await page("typed-p1.example", "/")).toBe(false);
    expect(await page("found-p1.example", "/page")).toBe(true);
    expect(await page("host-p1.example", "/any")).toBe(true);
    expect(await page("www.site-p1.example", "/any")).toBe(true);
    expect(await page("nothost-p1.example", "/any")).toBe(false);
  });

  it("the phone's feedback body (with runId) is accepted; a different runId is not", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    const runId = (r.lines[0] as { runId: string }).runId;
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { runId, kind: "missing", note: "x" })).status).toBe(200);
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { runId: crypto.randomUUID(), kind: "missing", note: "x" })).status).toBe(400);
  });

  it("a wrong-card report must name a place, an event or a live find", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    const runId = (r.lines[0] as { runId: string }).runId;
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { kind: "wrong", refId: "made-up", note: "x" })).status).toBe(400);
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { kind: "wrong", refId: "live:some-find", note: "gone" })).status).toBe(200);
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { kind: "wrong", refId: "live:0712 345 678", note: "x" })).status).toBe(400);
  });
});

describe("signed-out visitors", () => {
  beforeEach(() => reset(RECORDED));

  it("get 10 Asks a day from our data, never a paid search", async () => {
    const ip = fakeIp();
    const deviceId = `dev-${crypto.randomUUID()}`;
    const q = await call(env, { ip }, "GET", "/ask/quota");
    expect(q.json).toEqual({ asksLeft: 10, asksPerDay: 10, liveLeft: 0, livePerDay: 0 });
    const r = await ask(env, { ip, deviceId }, { text: SUSHI });
    const a = (r.lines.at(-1) as { answer: { levelReached: number; notes: string[] } }).answer;
    expect(a.levelReached).toBe(1);
    expect(a.notes.join(" ")).toMatch(/Sign in/);
    expect(env.web.calls).toHaveLength(0);
    for (let i = 0; i < 9; i++) await ask(env, { ip, deviceId }, { text: ROOFTOP });
    const last = await ask(env, { ip, deviceId }, { text: ROOFTOP });
    expect((last.lines.at(-1) as { answer: { kind: string } }).answer.kind).toBe("rate_limited");
  });

  it("cannot ask by voice", async () => {
    const r = await ask(env, {}, { mode: "voice", voicePath: `${crypto.randomUUID()}/${crypto.randomUUID()}.m4a` });
    expect(r.status).toBe(401);
  });
});

describe("voice Asks (tier STT)", () => {
  beforeEach(() => reset(RECORDED));

  it("upload link, then the note is heard, answered and deleted", async () => {
    const m = await member(env);
    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 3, seconds: 4 });
    expect(up.status).toBe(201);
    const path = up.json.voicePath as string;
    expect(path.startsWith(`${m.userId}/`)).toBe(true);
    const audio = m4a(4);
    env.voice.files.set(path, { contentType: "audio/mp4", data: audio });
    env.stt.add(audio, { text: ROOFTOP, language: "en", seconds: 4 });
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path });
    expect(r.lines.slice(0, 2).map((l) => l.type)).toEqual(["run", "heard"]);
    expect((r.lines[1] as { text: string }).text).toBe(ROOFTOP);
    expect((r.lines.at(-1) as { answer: { kind: string } }).answer.kind).toBe("options");
    expect(env.voice.files.has(path)).toBe(false);
    expect(env.voice.removed).toContain(path);
    const [stt] = await env.admin.sql<{ spendMicroUsd: number }[]>`select spend_micro_usd from public.budget_days where service = 'stt'`;
    expect(stt!.spendMicroUsd).toBeGreaterThan(0);
  });

  it("someone else's note is refused", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: `${crypto.randomUUID()}/${crypto.randomUUID()}.m4a` });
    expect(r.status).toBe(403);
  });
});

describe("feedback: wrong or missing", () => {
  beforeEach(() => reset(RECORDED));

  it("missing becomes demand for the area (intent only); wrong goes to the queue; only on your own answers", async () => {
    const m = await member(env);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    const runId = (r.lines[0] as { runId: string }).runId;
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { kind: "missing", note: "the new place on Waiyaki Way" })).status).toBe(200);
    const [d] = await env.admin.sql<{ unansweredAsks: number; exampleIntents: unknown[] }[]>`
      select d.unanswered_asks, d.example_intents from public.demand_signals d join public.areas a on a.id = d.area_id where a.name = 'Westlands' and d.category = 'drinks'`;
    expect(d!.unansweredAsks).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(d!.exampleIntents)).not.toContain("Waiyaki");
    const opt = ((r.lines.at(-1) as { answer: { options: { refId: string }[] } }).answer.options[0]!).refId;
    expect((await call(env, { token: m.token }, "POST", `/ask/${runId}/feedback`, { kind: "wrong", refId: opt, note: "closed now, call 0712 345 678" })).status).toBe(200);
    const [q] = await env.admin.sql<{ reasonCodes: string[]; fields: { note: string } }[]>`
      select q.reason_codes, c.fields from public.verification_queue q join public.candidates c on c.id = q.candidate_id
       where c.fields ->> 'subject_id' = ${opt}`;
    expect(q!.reasonCodes).toEqual(["user_report"]);
    expect(q!.fields.note).not.toContain("345 678");
    const other = await member(env);
    expect((await call(env, { token: other.token }, "POST", `/ask/${runId}/feedback`, { kind: "missing", note: "x" })).status).toBe(404);
  });
});

describe("Take helper", () => {
  beforeEach(() => reset({ ...RECORDED, "review.draft:the cocktails were great but the music was too loud": { reply: { text: "The cocktails were great but the music was too loud.", scores: [{ criterion: "drinks", score: 4, quote: "the cocktails were great" }], tags: [], personalData: [] } } }));

  it("drafts from notes and never posts", async () => {
    const m = await member(env);
    const [place] = await seedTagged(env, { area: "Kilimani", tag: "cocktail-bar", category: "drinks", n: 1 });
    const r = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, text: "the cocktails were great but the music was too loud" });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ heard: null, text: "The cocktails were great but the music was too loud.", scores: [{ criterion: "drinks", score: 4 }] });
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.takes where author_id = ${m.userId}`;
    expect(n!.n).toBe(0);
  });

  it("with tier S tripped it gives the person's own words back, cleaned, with no model", async () => {
    const m = await member(env);
    const [place] = await seedTagged(env, { area: "Kilimani", tag: "cocktail-bar", category: "drinks", n: 1 });
    await env.rt.budget.force("tier_s", true);
    const r = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, text: "um the the cocktails were great" });
    expect(r.json).toMatchObject({ text: "The cocktails were great", scores: [], checks: [expect.stringMatching(/busy/)] });
    expect(env.model.calls).toHaveLength(0);
  });
});

describe("Tilly picks for a Plan", () => {
  beforeEach(() => reset(RECORDED));

  it("adds up to 3 picks that fit the group, then caps: once, plus 2 more-ideas runs", async () => {
    const m = await member(env);
    const [westlands] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Westlands' limit 1`;
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", areaId: westlands!.id, ...tomorrowEvening() } });
    const first = await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" });
    expect(first.status).toBe(200);
    expect(first.json.kind).toBe("picked");
    const picks = first.json.picks as { pitchId: string; reason: string; flags: string[] }[];
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.length).toBeLessThanOrEqual(3);
    for (const p of picks) expect(p.reason).toMatch(/needs|Worth a look/);
    const rows = await env.admin.sql<{ byTilly: boolean; source: string; pitchedBy: string | null }[]>`select by_tilly, source, pitched_by from public.pitches where plan_id = ${plan.id}`;
    expect(rows.every((r) => r.byTilly && r.source === "tilly" && r.pitchedBy === null)).toBe(true);
    expect((await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" })).json.kind).toBe("capped");
    // "More ideas" swaps Tilly's unliked picks; Tilly never has more than 3 active (the engine's rule).
    const more = await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "more_ideas" });
    expect(["picked", "nothing_fits"]).toContain(more.json.kind);
    const [active] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where plan_id = ${plan.id} and by_tilly and status = 'active'`;
    expect(active!.n).toBeLessThanOrEqual(3);
    const [p] = await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${plan.id}`;
    expect(p!.status).toBe("voting");
    const other = await member(env);
    expect((await call(env, { token: other.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" })).status).toBe(404);
  });

  it("never pushes a member's pitch out of a full pool, and never picks a place closed for now", async () => {
    const m = await member(env);
    const [karen] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Karen' limit 1`;
    const ids = await seedTagged(env, { area: "Karen", tag: "garden-bar", category: "drinks", n: 4 });
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${ids[0]!}`;
    await env.admin.sql`select ranking.refresh_places(${ids}::uuid[])`;
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", areaId: karen!.id, ...tomorrowEvening() } });
    const fill = await seedTagged(env, { area: "Karen", tag: "filler", category: "food", n: 12 });
    for (const pid of fill) {
      await env.admin.sql`insert into public.pitches (plan_id, place_id, pitched_by, source) values (${plan.id}, ${pid}, ${m.userId}, 'search')`;
    }
    const r = await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" });
    expect(r.status).toBe(200);
    expect(r.json.kind).toBe("nothing_fits");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where plan_id = ${plan.id} and status = 'active' and not by_tilly`;
    expect(n!.n).toBe(12);
    const [closed] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where place_id = ${ids[0]!}`;
    expect(closed!.n).toBe(0);
  });

  it("respects the Plan's Tilly picks switch", async () => {
    const m = await member(env);
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", settings: { tillyPicks: false }, ...tomorrowEvening() } });
    // No body at all is fine (the trigger defaults to picks).
    const res = await env.app.request(`http://api.test/plans/${plan.id}/tilly-picks`, { method: "POST", headers: { authorization: `Bearer ${m.token}`, "x-forwarded-for": fakeIp() } });
    expect(((await res.json()) as { kind: string }).kind).toBe("off");
  });
});
