/**
 * ps212: the search documents queued in ranking.dirty are rebuilt by the worker every minute.
 *
 * b25_01 promised "the worker calls ranking.refresh_dirty() every minute", but nothing did. The takedown drill
 * (infra/jobs/takedown-drill.sh) found a removed venue's outside facts left in its search document. This test
 * runs the real worker on the new schedule row and checks a queued document is rebuilt from the listing.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { jobHandlers, REFRESH_DIRTY_JOB } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";
import { testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.jobs`;
  await env.admin.sql`update public.job_schedules set next_run_at = now() + interval '1 day'`;
});

describe("the every-minute search document refresh (ps212)", () => {
  it("has a schedule row, every minute, under the same kind as the worker's handler", async () => {
    const rows = await env.admin.sql<{ name: string; kind: string; everyMinute: boolean; enabled: boolean }[]>`
      select name, kind, every = interval '1 minute' as every_minute, enabled from public.job_schedules where name = 'ranking_refresh_dirty'`;
    expect(rows).toEqual([{ name: "ranking_refresh_dirty", kind: REFRESH_DIRTY_JOB, everyMinute: true, enabled: true }]);
    expect(typeof jobHandlers[REFRESH_DIRTY_JOB]).toBe("function");
  });

  it("a due run rebuilds a queued document from the listing", async () => {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, listing_status, currency)
      values ('Test Refresh Dirty Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, 'live', 'KES')
      returning id`;
    // A write the triggers defer (as a bulk load or a takedown's removal does): the doc is queued, not rebuilt.
    await env.admin.sql.begin(async (tx) => {
      await tx`select set_config('ranking.defer', 'on', true)`;
      await tx`update public.places set name = 'Test Refresh Dirty Bar Renamed' where id = ${p!.id}`;
    });
    const queued = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from ranking.dirty where kind = 'place' and id = ${p!.id}`;
    expect(queued[0]!.n).toBe(1);
    await env.admin.sql`update public.job_schedules set next_run_at = now() - interval '1 second' where name = 'ranking_refresh_dirty'`;

    const r = await new Worker(env.deps).tick();
    const job = r.jobs.find((j) => j.kind === REFRESH_DIRTY_JOB);
    expect(job?.outcome).toBe("done");
    const [doc] = await env.admin.sql<{ nameNorm: string }[]>`select name_norm from ranking.place_docs where place_id = ${p!.id}`;
    expect(doc!.nameNorm).toContain("renamed");
    const left = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from ranking.dirty where id = ${p!.id}`;
    expect(left[0]!.n).toBe(0);
    // The next run is a minute later.
    const [next] = await env.admin.sql<{ secs: number }[]>`
      select extract(epoch from (next_run_at - now()))::int as secs from public.job_schedules where name = 'ranking_refresh_dirty'`;
    expect(next!.secs).toBeGreaterThan(30);
    expect(next!.secs).toBeLessThanOrEqual(60);
  });
});
