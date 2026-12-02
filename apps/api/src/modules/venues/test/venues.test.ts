/**
 * B44v: contract tests for the 17 venue routes. Each route: it works for the venue's team (200 or
 * 201), it refuses someone who is not (403, and a pending claim is not enough), and it refuses a
 * bad body or bad input (400). Plus the rules behind them: an edit publishes at once to the public
 * place page, resets the freshness date and is logged; the venue's answer beats other sources;
 * hosts read only; menu risks read from the menu stay (G4); requests carry the 24-hour clock.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { venueRoutes } from "../../../../../../packages/contracts/src/venues";
import { caller, signIn } from "../../../../test/helpers";
import { call, dish, draftDish, uploaded, venueEnv, venueWithTeam, type Venue, type VenueEnv } from "./helpers";

let e: VenueEnv;
let v: Venue;
let pending: Venue;
const NO_SUCH = "00000000-0000-4000-8000-000000000000";

beforeAll(async () => {
  e = await venueEnv();
  v = await venueWithTeam(e);
  pending = await venueWithTeam(e, { pending: true });
});
afterAll(async () => {
  await e?.close();
});

const L = (p: string) => `/venues/${p}/listing`;

describe("the route table", () => {
  it("has the 17 venue routes, every one for members only", () => {
    expect(Object.keys(venueRoutes)).toHaveLength(17);
    for (const def of Object.values(venueRoutes)) expect(def.access).toBe("member");
  });

  it("every route refuses a signed-out caller (401) and a web guest (403)", async () => {
    const anon = caller(e);
    const guest = await signIn(e, { guest: "Wanjiku" });
    for (const def of Object.values(venueRoutes)) {
      const path = def.path.replace(":placeId", v.placeId).replace(":photoId", NO_SUCH).replace(":draftId", NO_SUCH);
      const body = def.method === "GET" || def.method === "DELETE" ? undefined : {};
      expect((await call(anon, def.method, path, body)).status, `${def.method} ${def.path}`).toBe(401);
      expect((await call(guest, def.method, path, body)).status, `${def.method} ${def.path}`).toBe(403);
    }
  });

  it("no route lets a pending claimant or their team in (verification before edits)", async () => {
    const valid: Record<string, unknown> = {
      updateVenueListing: { priceBand: 2 },
      confirmVenueListing: { fields: ["status"] },
      startVenueUpload: { purpose: "photo", contentType: "image/jpeg", bytes: 10 },
      addVenuePhotos: { paths: ["a/b.jpg"] },
      startMenuExtraction: { link: "https://example.org/m" },
      publishVenueMenu: { items: [] },
      createVenueRequest: { kind: "correct_details", detail: "Something long enough." },
    };
    let checked = 0;
    for (const [name, def] of Object.entries(venueRoutes)) {
      if (!def.path.includes(":placeId")) continue;
      const path = def.path.replace(":placeId", pending.placeId).replace(":photoId", NO_SUCH).replace(":draftId", NO_SUCH);
      for (const who of [pending.owner, pending.manager, pending.host]) {
        const r = await call(who, def.method, path, valid[name]);
        expect(r.status, `${def.method} ${def.path}`).toBe(403);
        checked++;
      }
    }
    expect(checked).toBe(15 * 3);
  });
});

describe("GET /me/venues", () => {
  it("lists verified venues with the caller's role", async () => {
    const r = await call(v.owner, "GET", "/me/venues");
    expect(r.status).toBe(200);
    expect(r.json.venues).toEqual([expect.objectContaining({ placeId: v.placeId, role: "owner", category: "food" })]);
    expect((await call(v.host, "GET", "/me/venues")).json.venues[0].role).toBe("host");
  });
  it("shows nothing to a stranger or to a pending claimant", async () => {
    expect((await call(v.stranger, "GET", "/me/venues")).json.venues).toEqual([]);
    expect((await call(pending.owner, "GET", "/me/venues")).json.venues).toEqual([]);
  });
});

describe("POST /venue-claims/uploads", () => {
  it("gives a one-time link under the claimant's own folder", async () => {
    const r = await call(v.stranger, "POST", "/venue-claims/uploads", { purpose: "claim_document", contentType: "application/pdf", bytes: 5000 });
    expect(r.status).toBe(201);
    expect(r.json.path).toMatch(new RegExp(`^${v.stranger.userId}/[0-9a-f-]+\\.pdf$`));
    expect(r.json.method).toBe("PUT");
    expect(Date.parse(r.json.expiresAt) - Date.now()).toBeLessThanOrEqual(10 * 60_000 + 1000);
  });
  it("refuses a bad body: wrong type, too big, a photo purpose, an unknown field", async () => {
    for (const body of [
      { purpose: "claim_document", contentType: "image/gif", bytes: 10 },
      { purpose: "claim_document", contentType: "application/pdf", bytes: 11 * 1024 * 1024 },
      { purpose: "photo", contentType: "image/jpeg", bytes: 10 },
      { purpose: "claim_document", contentType: "application/pdf", bytes: 10, path: "x" },
    ]) expect((await call(v.stranger, "POST", "/venue-claims/uploads", body)).status).toBe(400);
  });
});

describe("GET /venues/:placeId/listing", () => {
  it("shows the listing to owner, manager and host, with their role", async () => {
    for (const [who, role] of [[v.owner, "owner"], [v.manager, "manager"], [v.host, "host"]] as const) {
      const r = await call(who, "GET", L(v.placeId));
      expect(r.status).toBe(200);
      expect(r.json.listing.role).toBe(role);
      expect(r.json.listing.fields.hours["0"]).toEqual(["10:00-02:00"]);
      expect(r.json.listing.tagOptions.length).toBeGreaterThan(10);
    }
  });
  it("refuses a stranger (403), a bad id (400) and an unknown venue (404)", async () => {
    expect((await call(v.stranger, "GET", L(v.placeId))).status).toBe(403);
    expect((await call(v.owner, "GET", L("not-a-uuid"))).status).toBe(400);
    expect((await call(v.owner, "GET", L(NO_SUCH))).status).toBe(404);
  });
});

describe("PATCH /venues/:placeId/listing", () => {
  it("publishes at once to the public place page, resets the freshness date and logs who changed what", async () => {
    const before = await e.admin.sql<{ lastVerified: Date | null }[]>`select last_verified from public.places where id = ${v.placeId}`;
    expect(before[0]!.lastVerified).toBeNull();
    const r = await call(v.manager, "PATCH", L(v.placeId), {
      phone: "+254 000 100 200",
      instagram: "@Test.Venue",
      priceBand: 3,
      description: "Grill and garden.",
      tags: ["dinner", "lunch"],
      parkingNote: "Parking in the back.",
      hours: { "0": ["12:00-22:00"], "5": ["12:00-23:30", "00:00-01:00"] },
    });
    expect(r.status).toBe(200);
    const f = r.json.listing.fields;
    expect(f).toMatchObject({ phone: "+254 000 100 200", instagram: "test.venue", priceBand: 3, tags: ["dinner", "lunch"], parkingNote: "Parking in the back." });
    expect(f.hours).toEqual({ "0": ["12:00-22:00"], "1": [], "2": [], "3": [], "4": [], "5": ["12:00-23:30", "00:00-01:00"], "6": [] });
    expect(r.json.listing.sources.phone).toMatchObject({ kind: "venue", label: "You" });
    expect(r.json.listing.lastVerified).not.toBeNull();
    expect(r.json.listing.stale).not.toContain("hours");

    // The public place page (B09's getPlace, unchanged) shows the new value at once.
    const pub = await call(caller(e), "GET", `/places/${v.placeId}`);
    expect(pub.status).toBe(200);
    expect(JSON.stringify(pub.json)).toContain("+254 000 100 200");

    const [log] = await e.admin.sql<{ actor: string; detail: { fields: string[] } }[]>`
      select actor, detail from public.audit_log where action = 'venue.listing' and target_id = ${v.placeId} order by seq desc limit 1`;
    expect(log!.actor).toBe(v.manager.userId);
    expect(log!.detail.fields).toEqual(expect.arrayContaining(["phone", "instagram", "tags", "hours"]));
  });

  it("the venue's answer wins over open data, also when open data comes in later", async () => {
    await e.admin.sql`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, fetched_at)
                      select ${v.placeId}, 'phone', '"+254000999999"'::jsonb, s.id, 'open', 1, now() + interval '1 minute' from public.sources s where s.key = 'osm'`;
    await e.admin.sql`select private.recompute_place_fields(${v.placeId})`;
    const [p] = await e.admin.sql<{ phone: string }[]>`select phone from public.places where id = ${v.placeId}`;
    expect(p!.phone).toBe("+254 000 100 200");
  });

  // Regression guard: the freshness-date update must not be read as a load (b08_18 skips it today).
  it("on a place loaded from one source, the venue's value is never credited to that source", async () => {
    const p = await venueWithTeam(e);
    await e.admin.sql`update public.places set source_ids = '{"osm": "node/b44v-test"}'::jsonb where id = ${p.placeId}`;
    const r = await call(p.owner, "PATCH", L(p.placeId), { phone: "+254 000 222 333" });
    expect(r.status).toBe(200);
    const rows = await e.admin.sql<{ key: string; current: boolean }[]>`
      select s.key, v.is_current as current from public.place_field_values v join public.sources s on s.id = v.source_id
       where v.place_id = ${p.placeId} and v.field = 'phone' and v.value = '"+254 000 222 333"'::jsonb`;
    expect(rows).toEqual([{ key: "venue", current: true }]);
  });

  it("a temporary closure keeps the reopening day and records a venue change; opening again clears it", async () => {
    const day = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const r = await call(v.owner, "PATCH", L(v.placeId), { status: "closed_temporarily", reopensOn: day });
    expect(r.status).toBe(200);
    expect(r.json.listing.fields).toMatchObject({ status: "closed_temporarily", reopensOn: day });
    const [c] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_changes where place_id = ${v.placeId} and type = 'closure_temporary'`;
    expect(c!.n).toBe(1);
    const back = await call(v.owner, "PATCH", L(v.placeId), { status: "open" });
    expect(back.json.listing.fields).toMatchObject({ status: "open", reopensOn: null });
  });

  it("clearing a field sends null and clears it", async () => {
    const r = await call(v.owner, "PATCH", L(v.placeId), { parkingNote: null });
    expect(r.status).toBe(200);
    expect(r.json.listing.fields.parkingNote).toBeNull();
  });

  it("refuses a non-owner: stranger, host and pending claimant (403), and changes nothing", async () => {
    for (const who of [v.stranger, v.host]) {
      expect((await call(who, "PATCH", L(v.placeId), { phone: "+254 000 111 111" })).status).toBe(403);
    }
    expect((await call(pending.owner, "PATCH", L(pending.placeId), { phone: "+254 000 111 111" })).status).toBe(403);
    const [p] = await e.admin.sql<{ phone: string | null }[]>`select phone from public.places where id = ${v.placeId}`;
    expect(p!.phone).toBe("+254 000 100 200");
  });

  it("refuses a bad body (400)", async () => {
    const past = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    for (const body of [
      {},
      { name: "New name" },
      { priceBand: 9 },
      { website: "http://example.com" },
      { phone: "call me" },
      { description: "Call 0712 345 678 to book" },
      { hours: { "0": ["25:00-26:00"] } },
      { hours: { "0": ["10:00-11:00", "12:00-13:00", "14:00-15:00", "16:00-17:00"] } },
      { status: "closed_permanently" },
      { tags: ["not-a-real-tag"] },
      { specialDays: [{ date: past, ranges: [], note: null }] },
      { reopensOn: past },
    ]) {
      const r = await call(v.owner, "PATCH", L(v.placeId), body);
      expect(r.status, JSON.stringify(body)).toBe(400);
    }
  });
});

describe("POST /venues/:placeId/listing/confirm", () => {
  it("marks facts as still right by the venue today", async () => {
    const r = await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: ["status", "groupCapacity"].slice(0, 1) });
    expect(r.status).toBe(200);
    expect(r.json.listing.sources.status).toMatchObject({ kind: "venue" });
    expect(r.json.listing.stale).not.toContain("status");
  });
  it("refuses an empty fact, an unknown field (400) and a host (403)", async () => {
    expect((await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: ["groupCapacity"] })).status).toBe(400);
    expect((await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: ["name"] })).status).toBe(400);
    expect((await call(v.owner, "POST", `${L(v.placeId)}/confirm`, { fields: [] })).status).toBe(400);
    expect((await call(v.host, "POST", `${L(v.placeId)}/confirm`, { fields: ["status"] })).status).toBe(403);
  });
});

describe("POST /venues/:placeId/uploads", () => {
  it("gives a one-time link for a photo or a menu page", async () => {
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/uploads`, { purpose: "menu", contentType: "application/pdf", bytes: 2000 });
    expect(r.status).toBe(201);
    expect(r.json.path.startsWith(`${v.placeId}/`)).toBe(true);
    expect(e.files.signed).toContain(`venue-menus/${r.json.path}`);
  });
  it("refuses a stranger or host (403) and a bad body (400)", async () => {
    const ok = { purpose: "photo", contentType: "image/jpeg", bytes: 10 };
    expect((await call(v.stranger, "POST", `/venues/${v.placeId}/uploads`, ok)).status).toBe(403);
    expect((await call(v.host, "POST", `/venues/${v.placeId}/uploads`, ok)).status).toBe(403);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/uploads`, { ...ok, purpose: "claim_document" })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/uploads`, { ...ok, contentType: "application/pdf" })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/uploads`, { ...ok, bytes: 9 * 1024 * 1024 })).status).toBe(400);
  });
});

describe("POST and DELETE /venues/:placeId/photos", () => {
  let photoId = "";
  it("attaches your own finished uploads", async () => {
    const path = await uploaded(e, v.owner, `/venues/${v.placeId}/uploads`, "photo");
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [path] });
    expect(r.status).toBe(201);
    expect(r.json.photos).toEqual([expect.objectContaining({ origin: "venue", url: `http://storage.test/public/venue-photos/${path}` })]);
    photoId = r.json.photos[0].id;
    // An upload is used once.
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [path] })).status).toBe(400);
  });
  it("refuses a file not uploaded, someone else's upload (400) and a stranger (403)", async () => {
    const notUp = await call(v.owner, "POST", `/venues/${v.placeId}/uploads`, { purpose: "photo", contentType: "image/png", bytes: 10 });
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [notUp.json.path] })).status).toBe(400);
    const managers = await uploaded(e, v.manager, `/venues/${v.placeId}/uploads`, "photo");
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [managers] })).status).toBe(400);
    expect((await call(v.stranger, "POST", `/venues/${v.placeId}/photos`, { paths: [managers] })).status).toBe(403);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/photos`, { paths: [] })).status).toBe(400);
  });
  it("deletes only the venue's own photos", async () => {
    const [user] = await e.admin.sql<{ id: string }[]>`
      insert into public.place_photos (place_id, outside_url, origin) values (${v.placeId}, 'https://example.org/p.jpg', 'link_only') returning id`;
    expect((await call(v.stranger, "DELETE", `/venues/${v.placeId}/photos/${photoId}`)).status).toBe(403);
    expect((await call(v.host, "DELETE", `/venues/${v.placeId}/photos/${photoId}`)).status).toBe(403);
    expect((await call(v.owner, "DELETE", `/venues/${v.placeId}/photos/${user!.id}`)).status).toBe(404);
    expect((await call(v.owner, "DELETE", `/venues/${v.placeId}/photos/not-a-uuid`)).status).toBe(400);
    const r = await call(v.owner, "DELETE", `/venues/${v.placeId}/photos/${photoId}`);
    expect(r.status).toBe(200);
    expect(r.json.photos.map((p: { id: string }) => p.id)).toEqual([user!.id]);
  });
});

describe("menu: GET, readings, PUT", () => {
  it("GET shows no menu at first, to the team only", async () => {
    const r = await call(v.host, "GET", `/venues/${v.placeId}/menu`);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ menu: null, draft: null });
    expect((await call(v.stranger, "GET", `/venues/${v.placeId}/menu`)).status).toBe(403);
  });

  let draftId = "";
  it("POST extractions reads a link; GET shows the reading once ready", async () => {
    e.reading = { items: [draftDish("Chicken satay", ["peanut"]), draftDish("Garden salad")] };
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "https://example.org/menu" });
    expect(r.status).toBe(201);
    expect(r.json.draft).toMatchObject({ status: "reading", readFrom: { kind: "link", url: "https://example.org/menu" } });
    draftId = r.json.draft.id;
    await e.venues.idle();
    const g = await call(v.host, "GET", `/venues/${v.placeId}/menu/extractions/${draftId}`);
    expect(g.status).toBe(200);
    expect(g.json.draft.status).toBe("ready");
    expect(g.json.draft.items.map((i: { name: string }) => i.name)).toEqual(["Chicken satay", "Garden salad"]);
  });

  it("POST extractions reads uploaded pages; refuses bad bodies (400) and a stranger or host (403)", async () => {
    const page = await uploaded(e, v.owner, `/venues/${v.placeId}/uploads`, "menu", "application/pdf");
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { paths: [page], link: "https://example.org/m" })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, {})).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "http://example.org/m" })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { paths: ["someone/else.pdf"] })).status).toBe(400);
    expect((await call(v.stranger, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "https://example.org/m" })).status).toBe(403);
    expect((await call(v.host, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "https://example.org/m" })).status).toBe(403);
    // The page upload is still unused and can be read; it replaces the link reading.
    e.reading = { items: [draftDish("Chicken satay", ["peanut"]), draftDish("Garden salad")] };
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { paths: [page] });
    expect(r.status).toBe(201);
    expect(r.json.draft.readFrom).toEqual({ kind: "upload", files: 1 });
    await e.venues.idle();
    expect((await call(v.owner, "GET", `/venues/${v.placeId}/menu/extractions/${draftId}`)).status).toBe(404);
    draftId = r.json.draft.id;
  });

  it("GET extraction refuses a stranger (403) and a bad id (400)", async () => {
    expect((await call(v.stranger, "GET", `/venues/${v.placeId}/menu/extractions/${draftId}`)).status).toBe(403);
    expect((await call(v.owner, "GET", `/venues/${v.placeId}/menu/extractions/nope`)).status).toBe(400);
  });

  let satayId = "";
  it("PUT menu saves; a risk read from the menu can't be dropped (G4)", async () => {
    const drop = await call(v.owner, "PUT", `/venues/${v.placeId}/menu`, { items: [dish("Chicken satay"), dish("Garden salad")], fromDraftId: draftId });
    expect(drop.status).toBe(400);
    expect(drop.json.error.message).toContain("peanut");
    const r = await call(v.owner, "PUT", `/venues/${v.placeId}/menu`, {
      fromDraftId: draftId,
      items: [
        dish("Chicken satay", { mayContain: ["peanut"], allergens: ["peanut"], allergensConfirmed: true }),
        dish("Garden salad", { dietLabels: ["vegan"], allergensConfirmed: true }),
      ],
    });
    expect(r.status).toBe(200);
    expect(r.json.menu.confirmedAt).not.toBeNull();
    const satay = r.json.menu.items.find((i: { name: string }) => i.name === "Chicken satay");
    expect(satay.mayContainFromMenu).toEqual(["peanut"]);
    satayId = satay.id;
    expect(r.json.draft).toBeNull();
    const listing = await call(v.owner, "GET", L(v.placeId));
    expect(listing.json.listing.menu).toMatchObject({ items: 2, confirmed: 2 });
  });

  it("PUT keeps the lock when the dish is renamed back, or saved again without its id", async () => {
    const again = await call(v.owner, "PUT", `/venues/${v.placeId}/menu`, { items: [dish("chicken SATAY")] });
    expect(again.status).toBe(400);
    const byId = await call(v.owner, "PUT", `/venues/${v.placeId}/menu`, { items: [dish("Satay skewers", { id: satayId })] });
    expect(byId.status).toBe(400);
  });

  it("PUT refuses bad dishes (400) and a stranger or host (403)", async () => {
    for (const items of [
      [dish("Cheese toast", { allergens: ["dairy"] })],
      [dish("Milk tart", { dietLabels: ["vegan"], allergens: ["dairy"], allergensConfirmed: true })],
      [dish("Fish curry", { dietLabels: ["vegetarian"], allergens: ["fish"], allergensConfirmed: true })],
      [dish("", {})],
      [dish("Pie", { allergens: ["glitter"], allergensConfirmed: true })],
      [dish("Pie", { id: satayId }), dish("Pie two", { id: satayId })],
    ]) expect((await call(v.owner, "PUT", `/venues/${v.placeId}/menu`, { items })).status, JSON.stringify(items)).toBe(400);
    const ok = { items: [dish("Chicken satay", { mayContain: ["peanut"] })] };
    expect((await call(v.stranger, "PUT", `/venues/${v.placeId}/menu`, ok)).status).toBe(403);
    expect((await call(v.host, "PUT", `/venues/${v.placeId}/menu`, ok)).status).toBe(403);
  });

  it("DELETE extraction throws a reading away; refuses a stranger or host (403) and a bad id (400)", async () => {
    e.reading = { items: [], fail: true };
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/menu/extractions`, { link: "https://example.org/menu" });
    await e.venues.idle();
    const g = await call(v.owner, "GET", `/venues/${v.placeId}/menu/extractions/${r.json.draft.id}`);
    expect(g.json.draft).toMatchObject({ status: "failed", items: [] });
    expect(g.json.draft.failure).toMatch(/couldn't read/);
    expect((await call(v.stranger, "DELETE", `/venues/${v.placeId}/menu/extractions/${r.json.draft.id}`)).status).toBe(403);
    expect((await call(v.host, "DELETE", `/venues/${v.placeId}/menu/extractions/${r.json.draft.id}`)).status).toBe(403);
    expect((await call(v.owner, "DELETE", `/venues/${v.placeId}/menu/extractions/x`)).status).toBe(400);
    expect((await call(v.owner, "DELETE", `/venues/${v.placeId}/menu/extractions/${r.json.draft.id}`)).json).toEqual({ ok: true });
    expect((await call(v.owner, "GET", `/venues/${v.placeId}/menu`)).json.draft).toBeNull();
  });
});

describe("GET /venues/:placeId/bookings", () => {
  it("shows bookings from Plansy, never drafts, notes or old ones, to the team only", async () => {
    const code = () => `TNL-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X")}`;
    await e.admin.sql`
      insert into public.bookings (place_id, attempt, route, state, requested_slot, party_size, table_name, notes, code) values
        (${v.placeId}, 1, 'whatsapp', 'sent', now() + interval '1 day', 4, 'Achieng', 'private note', ${code()}),
        (${v.placeId}, 1, 'whatsapp', 'draft', now() + interval '1 day', 2, 'Draft', null, ${code()}),
        (${v.placeId}, 1, 'call_self', 'completed', now() - interval '5 days', 6, 'Otieno', null, ${code()}),
        (${v.placeId}, 1, 'whatsapp', 'completed', now() - interval '120 days', 3, 'Old', null, ${code()})`;
    const up = await call(v.host, "GET", `/venues/${v.placeId}/bookings?when=upcoming`);
    expect(up.status).toBe(200);
    expect(up.json.bookings).toEqual([expect.objectContaining({ tableName: "Achieng", partySize: 4, state: "sent", route: "whatsapp" })]);
    expect(JSON.stringify(up.json)).not.toContain("private note");
    const past = await call(v.owner, "GET", `/venues/${v.placeId}/bookings?when=past`);
    expect(past.json.bookings.map((b: { tableName: string }) => b.tableName)).toEqual(["Otieno"]);
  });
  it("refuses a stranger (403) and a bad query (400)", async () => {
    expect((await call(v.stranger, "GET", `/venues/${v.placeId}/bookings`)).status).toBe(403);
    expect((await call(v.owner, "GET", `/venues/${v.placeId}/bookings?when=soon`)).status).toBe(400);
  });
});

describe("POST and GET /venues/:placeId/requests", () => {
  it("records a request on the 24-hour clock, marked as from the venue page", async () => {
    const r = await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "remove_photo", detail: "Please remove the old blurry photo.", link: "https://example.org/p.jpg" });
    expect(r.status).toBe(201);
    expect(Date.parse(r.json.request.dueAt) - Date.parse(r.json.request.receivedAt)).toBe(24 * 3600_000);
    const [row] = await e.admin.sql<{ channel: string; requestType: string; scope: string; requesterVerified: boolean; requestedBy: string }[]>`
      select channel, request_type, scope, requester_verified, requested_by from public.takedown_requests where id = ${r.json.request.id}`;
    expect(row).toMatchObject({ channel: "venue_page", requestType: "remove_content", scope: "item", requesterVerified: true, requestedBy: v.owner.userId });
    const list = await call(v.host, "GET", `/venues/${v.placeId}/requests`);
    expect(list.status).toBe(200);
    expect(list.json.requests[0]).toMatchObject({ id: r.json.request.id, kind: "remove_photo", state: "received" });
  });
  it("refuses a bad body (400), a stranger or host (403), and a sixth open request in a day (429)", async () => {
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: "short" })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "make_it_free", detail: "Something long enough." })).status).toBe(400);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: "Something long enough.", link: "ftp://x.org" })).status).toBe(400);
    expect((await call(v.stranger, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: "Something long enough." })).status).toBe(403);
    expect((await call(v.host, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: "Something long enough." })).status).toBe(403);
    expect((await call(v.stranger, "GET", `/venues/${v.placeId}/requests`)).status).toBe(403);
    for (let i = 0; i < 4; i++) expect((await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: `Fix detail number ${i}.` })).status).toBe(201);
    expect((await call(v.owner, "POST", `/venues/${v.placeId}/requests`, { kind: "correct_details", detail: "One more fix please." })).status).toBe(429);
  });
});

describe("GET /venues/:placeId/changes", () => {
  it("shows who on the team changed what, newest first", async () => {
    const r = await call(v.host, "GET", `/venues/${v.placeId}/changes`);
    expect(r.status).toBe(200);
    const actions = r.json.changes.map((c: { action: string }) => c.action);
    expect(actions[0]).toBe("menu");
    expect(actions).toEqual(expect.arrayContaining(["listing", "still_right", "photos_added", "photo_removed"]));
  });
  it("refuses a stranger (403) and a bad id (400)", async () => {
    expect((await call(v.stranger, "GET", `/venues/${v.placeId}/changes`)).status).toBe(403);
    expect((await call(v.owner, "GET", "/venues/x/changes")).status).toBe(400);
  });
});

describe("a claim becomes usable once verified, and stops when it ends", () => {
  it("pending: refused; verified: edits work; ended by a new owner: refused again", async () => {
    const p = await venueWithTeam(e, { pending: true });
    expect((await call(p.owner, "PATCH", L(p.placeId), { priceBand: 2 })).status).toBe(403);
    const { verifyClaim } = await import("../../whatsapp/adapters");
    await e.deps.db.service(null, (tx) => verifyClaim(tx, p.claimId, p.placeId, p.owner.userId, "owner"));
    expect((await call(p.owner, "PATCH", L(p.placeId), { priceBand: 2 })).status).toBe(200);
    // Someone else's claim is verified later: the earlier owner's rights end (B22's rule).
    const [c2] = await e.admin.sql<{ id: string }[]>`
      insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role)
      values (${p.placeId}, ${p.stranger.userId}, 'documents', 'pending', 'VT-1', 'app', 'owner') returning id`;
    await e.deps.db.service(null, (tx) => verifyClaim(tx, c2!.id, p.placeId, p.stranger.userId, "owner"));
    expect((await call(p.owner, "PATCH", L(p.placeId), { priceBand: 3 })).status).toBe(403);
    expect((await call(p.stranger, "PATCH", L(p.placeId), { priceBand: 3 })).status).toBe(200);
  });
});
