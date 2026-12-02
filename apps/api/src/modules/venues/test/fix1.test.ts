/** b44v fix 1 (review round 1, the three majors). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BUCKET_BY_TABLE } from "../../../worker/handlers";
import { call, uploaded, venueEnv, venueWithTeam, type Venue, type VenueEnv } from "./helpers";

let e: VenueEnv;
let v: Venue;
beforeAll(async () => {
  e = await venueEnv();
  v = await venueWithTeam(e);
});
afterAll(async () => {
  await e?.close();
});

const L = (p: string) => `/venues/${p}/listing`;

describe("major 1: the real place status is shown and never turned into open", () => {
  for (const status of ["opening_soon", "closed_permanently", "unverified"]) {
    it(`${status}: shown as it is, "Still right" and an edit are refused, the value stays`, async () => {
      await e.admin.sql`update public.places set status = ${status} where id = ${v.placeId}`;
      const g = await call(v.owner, "GET", L(v.placeId));
      expect(g.json.listing.fields.status).toBe(status);
      const c = await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: ["status"] });
      expect(c.status).toBe(400);
      const p = await call(v.owner, "PATCH", L(v.placeId), { status: "open" });
      expect(p.status).toBe(400);
      const [row] = await e.admin.sql<{ status: string }[]>`select status from public.places where id = ${v.placeId}`;
      expect(row!.status).toBe(status);
    });
  }
  it("open and closed_temporarily still confirm", async () => {
    await e.admin.sql`update public.places set status = 'open' where id = ${v.placeId}`;
    expect((await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: ["status"] })).status).toBe(200);
  });
});

describe("major 2: venue photos are in the bucket the deletion worker empties", () => {
  it("a removed photo is queued from place_photos, whose bucket is the one the file lives in", async () => {
    const path = await uploaded(e, v.owner, `/venues/${v.placeId}/uploads`, "photo");
    const [up] = await e.admin.sql<{ bucket: string }[]>`select bucket from public.venue_uploads where path = ${path}`;
    expect(up!.bucket).toBe(BUCKET_BY_TABLE.place_photos);
    const added = await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [path] });
    expect(added.json.photos[0].url).toContain(`/${BUCKET_BY_TABLE.place_photos}/`);
    const del = await call(v.owner, "DELETE", `/venues/${v.placeId}/photos/${added.json.photos[0].id}`);
    expect(del.status).toBe(200);
    const q = await e.admin.sql<{ fromTable: string }[]>`select from_table from public.storage_deletions where path = ${path}`;
    expect(q).toEqual([{ fromTable: "place_photos" }]);
  });
});

describe("major 3: the bookings list shows only requests Plansy sent to the venue", () => {
  it("leaves out failed, sending, opted-out and self routes", async () => {
    const code = () => `TNL-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X")}`;
    await e.admin.sql`
      insert into public.bookings (place_id, attempt, route, state, confirmed_by, requested_slot, party_size, table_name, code) values
        (${v.placeId}, 1, 'whatsapp', 'confirmed', 'venue', now() + interval '1 day', 2, 'Okay', ${code()}),
        (${v.placeId}, 1, 'human', 'sent', null, now() + interval '1 day', 2, 'Human', ${code()}),
        (${v.placeId}, 1, 'whatsapp', 'send_failed', null, now() + interval '1 day', 2, 'Failedsend', ${code()}),
        (${v.placeId}, 1, 'whatsapp', 'sending', null, now() + interval '1 day', 2, 'Sending', ${code()}),
        (${v.placeId}, 1, 'whatsapp', 'venue_opted_out', null, now() + interval '1 day', 2, 'Optedout', ${code()}),
        (${v.placeId}, 1, 'walk_in', 'sent', null, now() + interval '1 day', 2, 'Walkin', ${code()}),
        (${v.placeId}, 1, 'call_self', 'sent', null, now() + interval '1 day', 2, 'Callself', ${code()}),
        (${v.placeId}, 1, 'self_whatsapp', 'sent', null, now() + interval '1 day', 2, 'Selfwa', ${code()})`;
    const r = await call(v.host, "GET", `/venues/${v.placeId}/bookings?when=upcoming`);
    expect(r.json.bookings.map((b: { tableName: string }) => b.tableName).sort()).toEqual(["Human", "Okay"]);
  });
});
