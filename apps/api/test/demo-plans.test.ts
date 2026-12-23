/**
 * The staging demo plans script (apps/api/scripts/demo-plans.mjs, plan/19 item 1.6): one made-up Plan
 * per stage, made through the real API with the staging seeded sign-in. Made-up people and places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, testEnv, fakeIp, type TestEnv } from "./helpers";

interface Row { stage: string; title?: string; planId?: string; linkCode?: string | null; status?: string; reused?: boolean; skipped?: string }
type Api = (method: string, path: string, body?: unknown, token?: string) => Promise<unknown>;
type Sql = (text: string) => Promise<string>;
interface DemoModule {
  STAGES: string[];
  DEMO_PEOPLE: { key: string; role: string; phone: string; firstName: string }[];
  UNREACHABLE: Record<string, string>;
  parseArgs(argv: string[]): { api: string; db: string; container: string };
  checkDbName(db: string): string;
  httpApi(base: string, fetchImpl: typeof fetch, headers?: Record<string, string>): Api;
  makeDemoPlans(a: { api: Api; sql: Sql; db: string; log?: (s: string) => void }): Promise<Row[]>;
}

// Loaded at run time: the script is plain dependency-free JavaScript with no type file.
const SCRIPT = new URL("../scripts/demo-plans.mjs", import.meta.url).href;
let demo: DemoModule;

/** The API under test, reached the way the script reaches staging (one fresh caller IP per run). */
function apiFor(env: TestEnv, calls: string[] = [], without?: RegExp): Api {
  const f = ((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${new URL(url).pathname}`);
    // A path the older API does not serve gets the app's own "No such endpoint." answer.
    return env.app.request(without?.test(new URL(url).pathname) ? "http://api.test/not-served" : url, init);
  }) as typeof fetch;
  return demo.httpApi("http://api.test", f, { "x-forwarded-for": fakeIp() });
}

/** Runs one statement on the test database and gives back what `psql -tA` would print. */
function sqlFor(env: TestEnv, seen: string[] = []): Sql {
  return async (text) => {
    seen.push(text);
    const rows = (await env.admin.sql.unsafe(text)) as unknown as Record<string, unknown>[];
    const v = rows[0] ? Object.values(rows[0])[0] : undefined;
    return v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  };
}

const DB = "tonightly_ps16_test";

async function demoPlanCount(env: TestEnv): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where title like 'Demo: %'`;
  return r!.n;
}

let plain: TestEnv; // used for refusals, and as an older API that has no self-booking routes
let withBookings: TestEnv; // the API as buildApp makes it today
beforeAll(async () => {
  demo = (await import(SCRIPT)) as DemoModule;
  plain = await testEnv({ env: "staging", stagingSeedSignIn: true });
  withBookings = await testEnv({ env: "staging", stagingSeedSignIn: true });
});
afterAll(async () => {
  await plain?.close();
  await withBookings?.close();
});

describe("refusals: nothing changes", () => {
  it.each(["postgres", "tonightly", "tonightly_prod", "Tonightly_staging", "x; drop", ""])("--db %j is refused before any call", async (db) => {
    const calls: string[] = [];
    const seen: string[] = [];
    const before = await demoPlanCount(plain);
    await expect(demo.makeDemoPlans({ api: apiFor(plain, calls), sql: sqlFor(plain, seen), db })).rejects.toThrow(/--db/);
    expect(calls).toEqual([]);
    expect(seen).toEqual([]);
    expect(await demoPlanCount(plain)).toBe(before);
  });

  it("accepts names with staging or test in them", () => {
    expect(demo.checkDbName("tonightly_staging")).toBe("tonightly_staging");
    expect(demo.checkDbName(DB)).toBe(DB);
  });

  it("with fewer than three live places it stops before signing anyone in", async () => {
    const calls: string[] = [];
    const before = await demoPlanCount(plain);
    const real = sqlFor(plain);
    // The database as it would be with two live places (the script only reads here).
    const twoPlaces: Sql = async (text) => (text.includes("from public.places") ? JSON.stringify([{ id: randomUUID() }, { id: randomUUID() }]) : real(text));
    await expect(demo.makeDemoPlans({ api: apiFor(plain, calls), sql: twoPlaces, db: DB })).rejects.toThrow(/at least 3.*never adds places.*Nothing was changed/s);
    expect(calls).toEqual([]);
    expect(await demoPlanCount(plain)).toBe(before);
  });

  it("parseArgs needs --api and --db and knows no other flags", () => {
    expect(demo.parseArgs(["--api", "https://api.example/", "--db", "tonightly_staging"])).toEqual({
      api: "https://api.example", db: "tonightly_staging", container: "supabase_db_tonightly",
    });
    expect(() => demo.parseArgs(["--db", "tonightly_staging"])).toThrow(/--api/);
    expect(() => demo.parseArgs(["--api", "http://x"])).toThrow(/--db/);
    expect(() => demo.parseArgs(["--api", "http://x", "--db", "a_test", "--force", "1"])).toThrow(/Unknown option/);
  });
});

describe("the demo people", () => {
  it("are one organiser and two friends on fixed numbers in the fake +254 000 15N NNN range, with invented names", () => {
    expect(demo.DEMO_PEOPLE.map((p) => p.role)).toEqual(["organiser", "friend", "friend"]);
    for (const p of demo.DEMO_PEOPLE) expect(p.phone).toMatch(/^\+25400015\d{4}$/);
    expect(new Set(demo.DEMO_PEOPLE.map((p) => p.phone)).size).toBe(3);
    expect(demo.DEMO_PEOPLE.map((p) => p.firstName)).toEqual(["Plano (demo)", "Voti (demo)", "Swipo (demo)"]);
  });
});

describe("a run against the API", () => {
  let first: Row[];
  const logs: string[] = [];

  beforeAll(async () => {
    await seedPlaces(plain, 3);
  });

  it("without the self-booking routes: every other reachable stage, and says why booking and booked are skipped", async () => {
    const rows = await demo.makeDemoPlans({ api: apiFor(plain, [], /\/bookings(\/|$)/), sql: sqlFor(plain), db: DB, log: (l) => logs.push(l) });
    const by = Object.fromEntries(rows.map((r) => [r.stage, r]));
    expect(rows.map((r) => r.stage)).toEqual(demo.STAGES);
    expect(by.draft!.skipped).toMatch(/never makes a draft/);
    expect(by.booking!.skipped).toMatch(/self bookings/);
    expect(by.booked!.skipped).toMatch(/self bookings/);
    for (const s of ["gathering", "voting", "locked", "happened", "cancelled", "expired"]) {
      expect(by[s], s).toMatchObject({ title: `Demo: ${s}`, status: s });
      expect(by[s]!.linkCode, s).toMatch(/^[A-Za-z0-9_-]{6,16}$/);
    }
    // No token in what the script says.
    expect(logs.join("\n")).not.toMatch(/eyJ|accessToken|refreshToken/);
  });

  it("with the self-booking routes: one plan per reachable stage, each read back with that status", async () => {
    first = await demo.makeDemoPlans({ api: apiFor(withBookings), sql: sqlFor(withBookings), db: DB });
    const reachable = demo.STAGES.filter((s) => !demo.UNREACHABLE[s]);
    expect(reachable).toEqual(["gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"]);
    const made = first.filter((r) => !r.skipped);
    expect(made.map((r) => r.stage)).toEqual(reachable);
    // Read each one back through the API, as the organiser and as a friend.
    const api = apiFor(withBookings);
    const org = demo.DEMO_PEOPLE[0]!;
    const friend = demo.DEMO_PEOPLE[1]!;
    const tokenOf = async (p: { phone: string }) => {
      await api("POST", "/auth/otp/start", { phone: p.phone });
      return ((await api("POST", "/auth/otp/verify", { phone: p.phone, code: "654321" })) as { accessToken: string }).accessToken;
    };
    const orgToken = await tokenOf(org);
    const friendToken = await tokenOf(friend);
    for (const r of made) {
      const read = (await api("GET", `/plans/${r.planId}`, undefined, orgToken)) as { plan: { status: string; title: string; myRole: string; members: { firstName: string | null }[] } };
      expect(read.plan.status, r.stage).toBe(r.stage);
      expect(read.plan.title).toBe(`Demo: ${r.stage}`);
      expect(read.plan.myRole).toBe("organiser");
      const asFriend = (await api("GET", `/plans/${r.planId}`, undefined, friendToken)) as { plan: { status: string; myRole: string } };
      expect(asFriend.plan.status).toBe(r.stage);
      expect(asFriend.plan.myRole).not.toBe("organiser");
      // Only the invented demo names are in a demo plan.
      for (const m of read.plan.members) expect(["Plano (demo)", "Voti (demo)", "Swipo (demo)"]).toContain(m.firstName);
    }
    // The guest link works for an open plan: the public preview a guest sees first.
    const voting = made.find((r) => r.stage === "voting")!;
    const preview = (await api("GET", `/plans/link/${voting.linkCode}`)) as { status: string };
    expect(preview.status).toBe("voting");
  });

  it("a second run makes no duplicates and reuses every plan", async () => {
    const before = await demoPlanCount(withBookings);
    const again = await demo.makeDemoPlans({ api: apiFor(withBookings), sql: sqlFor(withBookings), db: DB });
    expect(await demoPlanCount(withBookings)).toBe(before);
    for (const r of again.filter((x) => !x.skipped)) {
      expect(r.reused, r.stage).toBe(true);
      expect(r.planId).toBe(first.find((f) => f.stage === r.stage)!.planId);
    }
  });

  it("every demo person in the database is on a fake number and has an invented name", async () => {
    const rows = await withBookings.admin.sql<{ firstName: string | null }[]>`
      select distinct u.first_name from public.plan_members m join public.users u on u.id = m.user_id
        join public.plans p on p.id = m.plan_id where p.title like 'Demo: %'`;
    expect(rows.map((r) => r.firstName).sort()).toEqual(["Plano (demo)", "Swipo (demo)", "Voti (demo)"]);
  });
});
