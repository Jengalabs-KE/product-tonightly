/**
 * Which rung of the cost ladder answered each Ask, counted from `agent_runs` (pbp73).
 *
 * 100 made-up Asks go through the real finder (services/agents fixtures), each run is written by the
 * Ask stream's own `recordRun`, and `countRungs` reads the count per rung back from the database.
 * Needs the test database (Docker): `pnpm --filter @tonightly/api test:db`, then this file.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIXTURE_MIX, runFixtureAsks, type FixtureAsk } from "../../../services/agents/test/fixtures/rung-asks";
import { countRungs } from "../src/modules/ask/store";
import { recordRun, type Asker } from "../src/modules/ask/stream";
import { testEnv, type TestEnv } from "./helpers";

let env: TestEnv;
let asks: FixtureAsk[];
let runIds: string[];
let from: Date;

// A visitor with no sign-in: the run has no user, and nothing is kept in `ask_texts`.
const visitor = { user: { userId: "dev:rung-fixture", city: "Nairobi", channel: "app", limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: false, phoneVerified: false }, member: false } as Asker;

beforeAll(async () => {
  env = await testEnv();
  await env.admin.sql`delete from public.agent_runs where agent = 'finder'`;
  from = new Date(Date.now() - 60_000);
  asks = await runFixtureAsks();
  runIds = [];
  for (const a of asks) {
    const id = randomUUID();
    runIds.push(id);
    await recordRun(env.deps, visitor, { ...a.answer, requestId: id }, a.text, "ask_text");
  }
});
afterAll(async () => {
  await env?.close();
});

describe("the rung that answered each Ask", () => {
  it("100 fixture Asks give a count per rung in agent_runs", async () => {
    expect(asks).toHaveLength(100);
    const counts = await countRungs(env.deps, from);
    expect(counts).toEqual({ ...FIXTURE_MIX, unknown: 0 });
    expect(Object.values(counts).reduce((s, n) => s + n, 0)).toBe(100);
  });

  it("counts only the window asked for", async () => {
    const later = await countRungs(env.deps, new Date(Date.now() + 60_000));
    expect(Object.values(later).reduce((s, n) => s + n, 0)).toBe(0);
    const closed = await countRungs(env.deps, from, new Date(from.getTime() + 1));
    expect(Object.values(closed).reduce((s, n) => s + n, 0)).toBe(0);
  });

  it("a run that is not a finder outcome is counted as unknown, not as a rung", async () => {
    await env.admin.sql`insert into public.agent_runs (agent, trigger, outcome) values ('finder', 'fixture', 'something else')`;
    const counts = await countRungs(env.deps, from);
    expect(counts.unknown).toBe(1);
    await env.admin.sql`delete from public.agent_runs where agent = 'finder' and trigger = 'fixture'`;
  });

  it("no request text is stored in the run: the words kept are the rung and the kind of answer", async () => {
    const rows = await env.admin.sql<{ id: string; outcome: string; rest: string; intent: string }[]>`
      select id, outcome, (to_jsonb(r) - 'parsed_intent' - 'outcome')::text as rest, coalesce(parsed_intent::text, '') as intent
        from public.agent_runs r where id = any(${runIds}::uuid[])`;
    expect(rows).toHaveLength(100);
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const [i, a] of asks.entries()) {
      const row = byId.get(runIds[i]!)!;
      const text = a.text.toLowerCase();
      expect(row.outcome, a.text).toMatch(/^[a-z_]+(:cached)?:(model|rules|cache|none)$/);
      // Every column but the parsed intent holds none of the words; the parsed intent holds the parse, never the sentence.
      for (const word of text.split(/\s+/).filter((w) => w.length > 4)) {
        expect(row.rest.toLowerCase(), `${a.text}: ${word}`).not.toContain(word);
        expect(row.outcome.toLowerCase(), `${a.text}: ${word}`).not.toContain(word);
      }
      expect(row.intent.toLowerCase(), a.text).not.toContain(text);
    }
    const [t] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.ask_texts where run_id = any(${runIds}::uuid[])`;
    expect(t!.n).toBe(0);
  });
});
