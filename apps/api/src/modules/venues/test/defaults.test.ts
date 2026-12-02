/**
 * B44v without anything switched on: no menu reader and no Storage. The routes still answer
 * plainly (a reading fails with "type your dishes in", uploads say "open soon"), and the module
 * calls no outside service but the API's own Storage.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../../app";
import { mountVenues } from "../index";
import { call, venueEnv, venueWithTeam, type Venue, type VenueEnv } from "./helpers";
import { caller } from "../../../../test/helpers";

let e: VenueEnv;
let v: Venue;

beforeAll(async () => {
  e = await venueEnv({ reader: null });
  v = await venueWithTeam(e);
});
afterAll(async () => {
  await e?.close();
});

describe("defaults", () => {
  it("with no menu reader, a reading fails with a plain message and the venue types dishes in", async () => {
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "https://example.org/menu" });
    expect(r.status).toBe(201);
    await e.venues.idle();
    const g = await call(v.owner, "GET", `/venues/${v.placeId}/menu`);
    expect(g.json.draft).toMatchObject({ status: "failed", items: [] });
    expect(g.json.draft.failure).toMatch(/isn't switched on yet/);
  });

  it("with no Storage, uploads answer 503 'open soon' and nothing is recorded", async () => {
    const app = buildApp(e.deps);
    mountVenues(app, e.deps, { files: null });
    const owner = caller(e, { token: v.owner.token });
    const raw = (path: string, body: unknown) =>
      app.request(`http://api.test${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${owner.token}`, "x-forwarded-for": owner.ip }, body: JSON.stringify(body) });
    const r = await raw(`/venues/${v.placeId}/uploads`, { purpose: "photo", contentType: "image/jpeg", bytes: 10 });
    expect(r.status).toBe(503);
    const c = await raw("/venue-claims/uploads", { purpose: "claim_document", contentType: "application/pdf", bytes: 10 });
    expect(c.status).toBe(503);
    const [n] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_uploads where user_id = ${v.owner.userId}`;
    expect(n!.n).toBe(0);
  });

  it("no paid service: the module's only outbound calls go to the API's own Storage URL", () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), "..");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    for (const f of files) {
      const src = readFileSync(join(dir, f), "utf8");
      const fetches = src.match(/this\.f\(|fetch\(/g) ?? [];
      if (f === "storage.ts") {
        // Every call is built on the configured Storage URL (`this.url`).
        for (const line of src.split("\n").filter((l) => l.includes("this.f("))) expect(line).toContain("${this.url}/storage/v1/");
      } else {
        expect(fetches, f).toEqual([]);
      }
      // No outside hosts written into the code (example.org and storage.test are test-only names).
      const hosts = (src.match(/https?:\/\/[a-z0-9.-]+/gi) ?? []).filter((h) => !/storage\.test|example\.org/.test(h));
      expect(hosts, f).toEqual([]);
    }
  });
});
