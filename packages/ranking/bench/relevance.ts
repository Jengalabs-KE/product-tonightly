/**
 * Runs the 50 relevance queries against tonightly_b25 (fixtures loaded) and prints what passed.
 *   pnpm --filter @tonightly/ranking relevance            # text and trigram only
 *   pnpm --filter @tonightly/ranking relevance -- --embed # also the local hashing embedder
 */
import { createRanking } from "../src/client.js";
import { HashingEmbedder } from "../src/embeddings/hashing.js";
import { connect } from "../scripts/db.js";
import { buildWorld } from "@tonightly/fixtures";
import { CASES, judge, loadFacts } from "./queries.js";

export const RELEVANCE_AT = "2027-02-05T16:00:00Z"; // Friday 19:00 in Nairobi, fixture launch week

export async function runRelevance(db: Awaited<ReturnType<typeof connect>>, embed = false) {
  const ranking = createRanking({ db, ...(embed ? { embedder: new HashingEmbedder(), embedTimeoutMs: 2000 } : {}) });
  const facts = await loadFacts(db);
  const people = buildWorld().tables.users;
  const idOf = (key?: string) => (key ? people.find((u) => u.fixture_key === `person:${key}`)!.id : null);
  const out: { q: string; group: string; viewer?: string; pass: boolean; want: string; got: string[] }[] = [];
  for (const c of CASES) {
    const res = await ranking.search(idOf(c.viewer), { q: c.q, at: RELEVANCE_AT, limit: 10 });
    out.push({
      q: c.q,
      group: c.group,
      viewer: c.viewer,
      pass: judge(c, res.results, facts),
      want: c.want,
      got: res.results.slice(0, 5).map((r) => String(r.display.name ?? r.display.title)),
    });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  try {
    const rows = await runRelevance(db, process.argv.includes("--embed"));
    for (const r of rows) console.log(`${r.pass ? "pass" : "FAIL"}  [${r.group}] ${r.q}${r.pass ? "" : `\n      want: ${r.want}\n      got:  ${r.got.join(" | ")}`}`);
    const passed = rows.filter((r) => r.pass).length;
    console.log(`\n${passed} of ${rows.length} queries pass`);
    process.exitCode = passed === rows.length ? 0 : 1;
  } finally {
    await db.end();
  }
}
