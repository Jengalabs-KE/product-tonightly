/**
 * Latency check for plan/04 B25: p95 under 300 ms on 10,000 places and 5,000 events, on the server.
 * Measures what the API would see: the client call (parsing, query embedding, the database call and
 * the mix rules), sequentially and with 4 callers at once.
 *
 *   RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_scale npx tsx bench/bench.ts
 */
import { buildWorld } from "@tonightly/fixtures";
import pg from "pg";
import { createRanking } from "../src/client.js";
import { HashingEmbedder } from "../src/embeddings/hashing.js";
import { FEEDS, type FeedName } from "../src/types.js";
import { databaseUrl } from "../scripts/db.js";
import { CASES } from "./queries.js";

const AT = "2027-02-05T16:00:00Z";
const EXTRA = ["pizza", "restaurant westlands", "bar", "coffee", "hotel", "live music tonight", "cheap eats under 1000", "sushi kilimani",
  "brunch karen", "club", "", "rooftop", "vegetarian", "church", "school", "pharmacy", "nyama choma south b", "wine", "comedy", "gym"];
const SPOTS = [
  { lat: -1.2676, lng: 36.8108 }, { lat: -1.2921, lng: 36.8219 }, { lat: -1.2900, lng: 36.7836 },
  { lat: -1.3197, lng: 36.7076 }, { lat: -1.2630, lng: 36.8530 }, { lat: -1.3121, lng: 36.8388 },
];

function pct(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] ?? 0;
}

async function main() {
  const pool = new pg.Pool({ connectionString: databaseUrl(), max: 4, application_name: "b25-bench" });
  const counts = (await pool.query("select (select count(*) from public.places where listing_status = 'live')::int as places, (select count(*) from public.events where listing_status = 'live')::int as events, (select count(*) from ranking.place_docs where embedding is not null)::int as embedded")).rows[0];
  const world = buildWorld();
  const viewers: (string | null)[] = [null, ...world.tables.users.filter((u) => u.kind === "member").map((u) => u.id)];
  const plain = createRanking({ db: pool });
  // A stand-in for a paid provider: the hashing embedder behind a 150 ms network delay.
  const slow = new HashingEmbedder();
  const slowEmbedder = { model: slow.model, dims: slow.dims, embed: async (t: string[]) => { await new Promise((r) => setTimeout(r, 150)); return slow.embed(t); } };
  const withVec = createRanking({ db: pool, embedder: slowEmbedder, embedTimeoutMs: 250 });
  const plans = world.tables.plans.filter((p) => ["voting", "gathering", "locked"].includes(p.status));
  const queries = [...CASES.map((c) => c.q), ...EXTRA];
  type Job = { op: string; run: () => Promise<unknown> };
  const jobs: Job[] = [];
  let k = 0;
  for (let round = 0; round < 4; round++) {
    for (const q of queries) {
      const v = viewers[k++ % viewers.length]!;
      const spot = SPOTS[k % SPOTS.length]!;
      jobs.push({ op: "search", run: () => plain.search(v, { q, at: AT, ...spot }) });
      jobs.push({ op: "search+vector (150 ms provider)", run: () => withVec.search(v, { q, at: AT, ...spot }) });
      if (k % 4 === 0) jobs.push({ op: "search page 3", run: () => plain.search(v, { q, at: AT, ...spot, offset: 40, limit: 20 }) });
    }
    // Chips with no words (area far away, type, diet), and a Plan's limits.
    jobs.push({ op: "search chips", run: () => plain.search(null, { at: AT, filters: { areaIds: [], subcategories: ["restaurant"], openNow: true, maxPriceMinor: 300000 } }) });
    for (const pl of plans) jobs.push({ op: "search in a Plan", run: () => plain.search(pl.organiser_id, { q: "dinner", at: AT, planId: pl.id }) });
    for (const pl of plans) jobs.push({ op: "feed in a Plan", run: () => plain.feed(pl.organiser_id, "events_tonight", { at: AT, planId: pl.id }) });
    for (const f of ["for_you", "nearby", "events_tonight"] as const) {
      jobs.push({ op: `feed:${f} page 4`, run: () => plain.feed(viewers[(k++) % viewers.length]!, f, { at: AT, page: 4, ...SPOTS[k % SPOTS.length]! }) });
    }
    for (const f of FEEDS) {
      for (let i = 0; i < 6; i++) {
        const v = viewers[k++ % viewers.length]!;
        const spot = SPOTS[k % SPOTS.length]!;
        jobs.push({ op: `feed:${f}`, run: () => plain.feed(v, f as FeedName, { at: AT, ...spot, ...(f === "collections" && i % 2 ? { occasion: "date-night" } : {}) }) });
      }
    }
  }
  // Warm up (plans and caches), then measure.
  for (const j of jobs.slice(0, 40)) await j.run();
  const times = new Map<string, number[]>();
  const record = (op: string, ms: number) => times.set(op, [...(times.get(op) ?? []), ms]);
  const t0 = Date.now();
  for (const j of jobs) {
    const s = performance.now();
    await j.run();
    record(j.op, performance.now() - s);
  }
  const seqWall = Date.now() - t0;
  const concurrent: number[] = [];
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const j = queue.shift()!;
      const s = performance.now();
      await j.run();
      concurrent.push(performance.now() - s);
    }
  }));
  const all = [...times.values()].flat();
  const lines = [...times.entries()].sort().map(([op, xs]) =>
    `| ${op} | ${xs.length} | ${pct(xs, 50).toFixed(0)} | ${pct(xs, 95).toFixed(0)} | ${Math.max(...xs).toFixed(0)} |`);
  console.log(`Data: ${counts.places} live places, ${counts.events} live events, ${counts.embedded} place vectors.`);
  console.log(`Sequential: ${all.length} calls in ${(seqWall / 1000).toFixed(1)} s.\n`);
  console.log("| Call | Runs | p50 ms | p95 ms | Max ms |\n| --- | ---: | ---: | ---: | ---: |");
  console.log(lines.join("\n"));
  console.log(`| **All, one at a time** | ${all.length} | ${pct(all, 50).toFixed(0)} | **${pct(all, 95).toFixed(0)}** | ${Math.max(...all).toFixed(0)} |`);
  console.log(`| **All, 4 at once** | ${concurrent.length} | ${pct(concurrent, 50).toFixed(0)} | **${pct(concurrent, 95).toFixed(0)}** | ${Math.max(...concurrent).toFixed(0)} |`);
  const load = (await import("node:os")).loadavg();
  console.log(`\nServer load average while running: ${load.map((x) => x.toFixed(2)).join(", ")} (4 cores, shared with other sessions).`);
  await pool.end();
  process.exitCode = pct(all, 95) < 300 ? 0 : 1;
}

await main();
