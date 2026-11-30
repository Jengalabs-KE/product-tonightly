import { routes } from "@tonightly/contracts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { takeHandlers, runTakesNightly } from "../index";
import { takeRoutes, type TakeRouteName } from "../contract";
import { CRITERION_KEYS } from "../../../../../../services/trust/src";
import { CriterionKey } from "../contract";
import { quick, takesEnv, weightOf, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

describe("trust score v0 and the nightly job", () => {
  it("raises trust for helpful Takes and the weight follows; a new account counts fully after 30 days", async () => {
    const author = await env.person({ ageDays: 20, trust: 0.35 });
    const { take } = await author.api.call("createTake", quick(await env.place()));
    expect(await weightOf(env, take.id)).toBe(0.25); // 1 x 0.25 for a new account
    const fans = await Promise.all(Array.from({ length: 5 }, () => env.person()));
    for (const f of fans) await f.api.call("reactToTake", { params: { takeId: take.id, kind: "helpful" } });
    await env.admin.sql`update public.users set created_at = now() - interval '40 days' where id = ${author.userId}`;
    const rep = await runTakesNightly(env.deps);
    expect(rep.scoresChanged).toBeGreaterThanOrEqual(1);
    const [u] = await env.admin.sql<{ t: number }[]>`select trust_score as t from public.users where id = ${author.userId}`;
    // 0.35 base + 0.15 x 40/180 age + 0.05 x 1/20 history + 0.15 x 5/25 helpful = 0.416
    expect(Number(u!.t)).toBeCloseTo(0.416, 3);
    // Past 30 days the Take counts fully; trust is applied in the rating, not stored on the Take.
    expect(await weightOf(env, take.id)).toBe(1);
  });

  it("removes location checks after 30 days and fake-review signals after 90", async () => {
    const p = await env.person();
    const place = await env.place();
    await env.admin.sql`insert into public.take_location_checks (user_id, place_id, passed, checked_at) values
      (${p.userId}, ${place}, true, now() - interval '31 days'), (${p.userId}, ${place}, true, now() - interval '1 day')`;
    const { take } = await p.api.call("createTake", quick(place));
    await env.admin.sql`update public.take_signals set created_at = now() - interval '91 days' where take_id = ${take.id}`;
    const rep = await runTakesNightly(env.deps);
    expect(Number(rep.take_location_checks)).toBeGreaterThanOrEqual(1);
    expect(await env.admin.sql`select 1 from public.take_location_checks where user_id = ${p.userId}`).toHaveLength(1);
    expect(await env.admin.sql`select 1 from public.take_signals where take_id = ${take.id}`).toHaveLength(0);
  });
});

describe("contract coverage for the Takes module", () => {
  const names = Object.keys(takeRoutes) as TakeRouteName[];

  it("every route has a handler and every handler a route", () => {
    expect(Object.keys(takeHandlers).sort()).toEqual([...names].sort());
  });

  it("every route is called by a test", () => {
    const dir = join(__dirname);
    const src = readdirSync(dir).filter((f) => f.endsWith(".test.ts")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
    const called = new Set([...src.matchAll(/call\("([A-Za-z]+)"/g)].map((m) => m[1]!));
    expect(names.filter((n) => !called.has(n))).toEqual([]);
  });

  it("no route clashes with another Takes route or with B09's routes", () => {
    const keys = names.map((n) => `${takeRoutes[n].method} ${takeRoutes[n].path}`);
    expect(new Set(keys).size).toBe(keys.length);
    const theirs = new Set(Object.values(routes).map((r) => `${r.method} ${r.path}`));
    expect(keys.filter((k) => theirs.has(k))).toEqual([]);
    expect(names.filter((n) => n in routes)).toEqual([]);
  });

  it("keeps the contract's criterion keys in step with the rules package", () => {
    expect([...CriterionKey.options].sort()).toEqual([...CRITERION_KEYS].sort());
  });
});
