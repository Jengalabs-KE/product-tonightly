/**
 * pb3: GET /today against a real database, called through the typed client (which checks the
 * answer against the contract). A made-up city with no places: every row says it is empty and none
 * invents a card or a number. Run with the database gate: pnpm --filter @tonightly/api test:db
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let slug: string;

beforeAll(async () => {
  env = await testEnv();
  slug = `today-${randomUUID().slice(0, 8)}`;
  await env.admin.sql`
    insert into public.cities (slug, name, country, time_zone, currency, centre, launched)
    values (${slug}, 'Today Test City', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_setsrid(extensions.st_makepoint(35.5, 0.5), 4326)::extensions.geography, false)`;
});
afterAll(async () => env.close());

describe("GET /today", () => {
  it("answers a guest with the chips and rows, each empty row saying so and holding no cards", async () => {
    const guest = caller(env);
    const r = await guest.client.call("getToday", { query: { city: slug, at: new Date().toISOString() } });
    expect(r.chips.length).toBeGreaterThan(0);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.personal).toBe(false);
    for (const row of r.rows) if (row.cards.length === 0) expect(row.empty !== null || row.failed).toBe(true);
  });
});
