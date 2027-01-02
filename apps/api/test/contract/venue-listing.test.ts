/**
 * Contract tests (database): the venue listing routes (ps2010, plan/19 row 2.10).
 *
 * - Only an owner or manager of that place, while its claim is verified, may read or write. A
 *   former owner, a host, another venue's staff and a stranger get the same refusal.
 * - The venue's answer wins over open and partner values, survives a bulk reload, and a cleared
 *   field falls back to the next source.
 * - A hidden or removed listing stays so after an edit; a paused venue source writes nothing.
 *
 * Every place, number and link here is made up (numbers in the reserved +254 000 range).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ListingResponse } from "../../src/modules/venue/contract";
import { verifyClaim } from "../../src/modules/whatsapp/adapters";
import { nairobi, seedPlaces, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Answer = { status: number; body: { listing?: ReturnType<typeof ListingResponse.parse>["listing"]; error?: { code: string; message: string } } };
async function call(c: Caller, method: string, path: string, body?: unknown): Promise<Answer> {
  const res = await c.raw(method, path, body);
  return { status: res.status, body: (await res.json()) as Answer["body"] };
}
const get = (c: Caller, p: string) => call(c, "GET", `/venues/${p}/listing`);
const patch = (c: Caller, p: string, b: unknown) => call(c, "PATCH", `/venues/${p}/listing`, b);
const confirm = (c: Caller, p: string, fields: string[], website?: string) => call(c, "POST", `/venues/${p}/listing/confirm`, { fields, website });

/** A verified claim and staff row, as B22's verifyClaim leaves them. */
async function claimFor(placeId: string, userId: string, role: "owner" | "manager" = "owner"): Promise<string> {
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.venue_claims (place_id, user_id, method, status, terms_version, role)
    values (${placeId}, ${userId}, 'code', 'pending', 'V-TERMS-1', ${role}) returning id`;
  await env.deps.db.service(userId, (tx) => verifyClaim(tx, c!.id, placeId, userId, role));
  return c!.id;
}

/** A live place loaded from the open data set, with an open phone and website (single source). */
async function openDataPlace(): Promise<string> {
  const city = await nairobi(env);
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status, status, phone, website, description, source_ids)
    values (${`Test Venue ${randomUUID().slice(0, 6)}`}, 'food',
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, ${city}, 'live', 'open',
            '+254000100001', 'https://open.example/', 'From the open map.', ${env.admin.sql.json({ overture: `ovt-${randomUUID()}` })})
    returning id`;
  return p!.id;
}

async function placeRow(id: string) {
  const [r] = await env.admin.sql<{ phone: string | null; website: string | null; listingStatus: string; status: string; lastVerified: Date | null; parkingNote: unknown }[]>`
    select phone, website, listing_status, status, last_verified,
           (select value from public.place_field_values v where v.place_id = p.id and v.field = 'parking_note' and v.is_current) as parking_note
      from public.places p where id = ${id}`;
  return r!;
}

describe("who may read and write", () => {
  it("the owner and a manager may; a host, a stranger, another venue's staff and a former owner may not, all alike", async () => {
    const [place, other] = await seedPlaces(env, 2);
    const owner = await signIn(env);
    await claimFor(place!, owner.userId);
    const manager = await signIn(env);
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place!}, ${manager.userId}, 'manager')`;
    const host = await signIn(env);
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${place!}, ${host.userId}, 'host')`;
    const stranger = await signIn(env);
    const otherOwner = await signIn(env);
    await claimFor(other!, otherOwner.userId);

    const mine = await get(owner, place!);
    expect(mine.status).toBe(200);
    expect(ListingResponse.parse(mine.body).listing.role).toBe("owner");
    expect((await get(manager, place!)).body.listing?.role).toBe("manager");
    expect((await patch(manager, place!, { parkingNote: "Behind the building." })).status).toBe(200);

    const refusal = (await get(stranger, place!)).body.error;
    expect(refusal?.code).toBe("forbidden");
    for (const who of [host, stranger, otherOwner]) {
      for (const a of [await get(who, place!), await patch(who, place!, { parkingNote: "x" }), await confirm(who, place!, ["parkingNote"])]) {
        expect(a.status).toBe(403);
        expect(a.body.error).toEqual(refusal);
      }
    }
    // A place that does not exist gets the same answer as one that is not yours.
    expect((await get(owner, randomUUID())).body.error).toEqual(refusal);

    // The venue changes hands: the former owner is refused the same way.
    const newOwner = await signIn(env);
    await claimFor(place!, newOwner.userId);
    expect((await get(newOwner, place!)).status).toBe(200);
    const former = await get(owner, place!);
    expect(former.status).toBe(403);
    expect(former.body.error).toEqual(refusal);
    expect((await patch(owner, place!, { parkingNote: "x" })).status).toBe(403);
  });

  it("a staff row without a verified claim is refused (claim ended)", async () => {
    const [place] = await seedPlaces(env, 1);
    const owner = await signIn(env);
    const claimId = await claimFor(place!, owner.userId);
    await env.admin.sql`update public.venue_claims set status = 'ended', ended_at = now() where id = ${claimId}`;
    expect((await get(owner, place!)).status).toBe(403);
    expect((await patch(owner, place!, { parkingNote: "x" })).status).toBe(403);
  });

  it("signed out is 401; a web guest is refused", async () => {
    const [place] = await seedPlaces(env, 1);
    const owner = await signIn(env);
    await claimFor(place!, owner.userId);
    const out = await owner.raw("GET", `/venues/${place}/listing`, undefined, { authorization: "" });
    expect(out.status).toBe(401);
    const guest = await signIn(env, { guest: "Sam" });
    expect((await get(guest, place!)).status).toBe(403);
  });
});

describe("the venue's answer is a source that wins", () => {
  it("beats open and partner values, survives a bulk reload, and a cleared field falls back", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    // A partner's value for the same field (made up), below open data in rank.
    await env.admin.sql`
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence)
      select ${place}, 'phone', to_jsonb('+254000100002'::text), id, 'partner', now(), 0.99 from public.sources where key = 'partner'`;
    await env.admin.sql`select private.recompute_place_fields(${place}::uuid, '{}'::text[], false)`;
    expect((await placeRow(place)).phone).toBe("+254000100001"); // open data before partner

    const before = (await get(owner, place)).body.listing!;
    expect(before.fields.phone).toBe("+254000100001");
    expect(before.sources.phone?.kind).toBe("open");

    const edited = await patch(owner, place, { phone: "+254 000 100 003", parkingNote: "Behind the building." });
    expect(edited.status).toBe(200);
    const l = ListingResponse.parse(edited.body).listing;
    expect(l.fields.phone).toBe("+254000100003");
    expect(l.sources.phone).toMatchObject({ kind: "venue", label: "You" });
    expect(l.fields.parkingNote).toBe("Behind the building.");
    expect(l.lastVerified).not.toBeNull();
    const row = await placeRow(place);
    expect(row.phone).toBe("+254000100003");
    expect(row.parkingNote).toBe("Behind the building.");

    // A bulk reload from the open data set, with a new value: stored as open data, the venue's stays on top.
    await env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.source', 'overture', true)`;
      await tx`update public.places set phone = '+254000100004', website = 'https://open.example/new' where id = ${place}`;
    });
    expect((await placeRow(place)).phone).toBe("+254000100003");
    expect((await placeRow(place)).website).toBe("https://open.example/new"); // not the venue's field: open data updates it
    expect((await get(owner, place)).body.listing!.fields.phone).toBe("+254000100003");

    // Cleared: the next source shows again (open data's latest, then partner's if open data had none).
    const cleared = (await patch(owner, place, { phone: null, parkingNote: null })).body.listing!;
    expect(cleared.fields.phone).toBe("+254000100004");
    expect(cleared.sources.phone?.kind).toBe("open");
    expect(cleared.fields.parkingNote).toBeNull();
    expect((await placeRow(place)).phone).toBe("+254000100004");
    expect((await placeRow(place)).parkingNote).toBeNull();

    // With open data's value purged too, the partner's shows.
    await env.admin.sql`delete from public.place_field_values where place_id = ${place} and field = 'phone' and licence_class = 'open'`;
    await env.admin.sql`select private.recompute_place_fields(${place}::uuid, array['phone'], false)`;
    expect((await get(owner, place)).body.listing!.fields.phone).toBe("+254000100002");
  });

  it("confirm marks fields checked now without changing them; empty and unknown fields are refused", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const ok = await confirm(owner, place, ["website", "description"]);
    expect(ok.status).toBe(200);
    const l = ok.body.listing!;
    expect(l.fields.website).toBe("https://open.example/");
    expect(l.fields.description).toBe("From the open map.");
    expect(l.sources.website?.kind).toBe("venue");
    expect(Date.now() - Date.parse(l.sources.website!.at!)).toBeLessThan(60_000);
    expect(l.lastVerified).not.toBeNull();
    expect((await placeRow(place)).website).toBe("https://open.example/");

    expect((await confirm(owner, place, ["parkingNote"])).status).toBe(400); // nothing there to confirm
    expect((await confirm(owner, place, ["name"])).status).toBe(400);
    expect((await call(owner, "POST", `/venues/${place}/listing/confirm`, { fields: [] })).status).toBe(400);
  });

  it("bad values and unknown fields are refused and change nothing", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    for (const b of [{ hours: { "0": ["25:00-26:00"] } }, { website: "http://open.example/" }, { description: "a".repeat(601) }, { name: "Renamed" }, { listingStatus: "live" }]) {
      const a = await patch(owner, place, b);
      expect(a.status, JSON.stringify(b)).toBe(400);
    }
    expect((await placeRow(place)).website).toBe("https://open.example/");
  });

  it("closed for now is stored with its reopening day and a venue change row", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const reopens = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const l = (await patch(owner, place, { status: "closed_temporarily", reopensOn: reopens })).body.listing!;
    expect(l.fields.status).toBe("closed_temporarily");
    expect(l.fields.reopensOn).toBe(reopens);
    expect((await placeRow(place)).status).toBe("closed_temporarily");
    const [vc] = await env.admin.sql<{ type: string }[]>`select type from public.venue_changes where place_id = ${place}`;
    expect(vc?.type).toBe("closure_temporary");
    const open = (await patch(owner, place, { status: "open" })).body.listing!;
    expect(open.fields.status).toBe("open");
    expect(open.fields.reopensOn).toBeNull();
  });
});

describe("saving the contact card says nothing about the fields that were not changed (pxl6r)", () => {
  const ways = { phone: "+254000100001", whatsapp: "+254000100007", website: "https://Open.example/", instagram: "openhall" } as const;
  type Way = keyof typeof ways;
  async function place() {
    const id = await openDataPlace();
    await env.admin.sql`update public.places set phone = '+254 000 100 001', whatsapp = ${ways.whatsapp}, website = 'https://open.example', instagram = '@OpenHall' where id = ${id}`;
    const owner = await signIn(env);
    await claimFor(id, owner.userId);
    return { id, owner };
  }
  const venues = async (id: string) =>
    (await env.admin.sql<{ field: string }[]>`
      select v.field from public.place_field_values v join public.sources s on s.id = v.source_id where v.place_id = ${id} and s.key = 'venue' order by 1`).map((r) => r.field);
  const onPage = async (id: string) => (await env.admin.sql<{ url: string | null }[]>`select private.place_website_shown(${id}) as url`)[0]!.url;

  it.each(["phone", "whatsapp", "website", "instagram"] as Way[])("an older page sends all four: only %s, the one that changed, becomes the venue's", async (way) => {
    const { id, owner } = await place();
    const typed = { phone: "+254000100010", whatsapp: "+254000100010", website: "https://own.example/", instagram: "ownhall" }[way];
    const l = (await patch(owner, id, { ...ways, [way]: typed })).body.listing!;
    expect(await venues(id)).toEqual([way]);
    for (const f of Object.keys(ways) as Way[]) expect([f, l.sources[f]?.kind]).toEqual([f, f === way ? "venue" : "open"]);
    expect(l.fields[way]).toBe(typed);
    expect(await onPage(id)).toBe(way === "website" ? "https://own.example/" : null);
    expect(l.websiteOnPage).toBe(way === "website");
    // The sources keep their word on the rest: a reload changes it as before.
    if (way !== "phone") {
      await env.admin.sql`update public.places set phone = '+254000100011' where id = ${id}`;
      expect((await placeRow(id)).phone).toBe("+254000100011");
    }
  });

  it("all four as they are: nothing is written and the page is not marked as checked", async () => {
    const { id, owner } = await place();
    const before = await placeRow(id);
    const a = await patch(owner, id, { ...ways });
    expect(a.status).toBe(200);
    expect(await venues(id)).toEqual([]);
    expect((await placeRow(id)).lastVerified).toEqual(before.lastVerified);
    expect(a.body.listing!.websiteOnPage).toBe(false);
  });

  it("the venue confirms an address without typing it: it is the venue's, and on the page; saving again keeps it so", async () => {
    const { id, owner } = await place();
    const l = (await confirm(owner, id, ["website"])).body.listing!;
    expect([l.websiteOnPage, l.sources.website?.kind, await onPage(id)]).toEqual([true, "venue", "https://open.example"]);
    expect(await venues(id)).toEqual(["website"]);
    await patch(owner, id, { ...ways, website: "https://open.example", phone: "+254000100012" });
    expect(await onPage(id)).toBe("https://open.example");
    expect(await venues(id)).toEqual(["phone", "website"]);
    // Cleared: the source's word again, and off the page.
    const cleared = (await patch(owner, id, { website: null })).body.listing!;
    expect([cleared.fields.website, cleared.websiteOnPage]).toEqual(["https://open.example", false]);
  });
});

describe("the venue says its web address is right, in every way it can (pxl6r-fix2)", () => {
  async function place(website: string) {
    const id = await openDataPlace();
    await env.admin.sql`update public.places set phone = '+254000100001', whatsapp = '+254000100007', website = ${website}, instagram = 'openhall' where id = ${id}`;
    const owner = await signIn(env);
    await claimFor(id, owner.userId);
    return { id, owner };
  }
  const onPage = async (id: string) => (await env.admin.sql<{ url: string | null }[]>`select private.place_website_shown(${id}) as url`)[0]!.url;

  it.each(["https://open.example", "https://open.example/", "https://OPEN.example//"])("typed again as %s: it is on the page, as the answer says", async (typed) => {
    for (const more of [{}, { phone: "+254000100010" }]) {
      const { id, owner } = await place("https://open.example");
      const l = (await patch(owner, id, { website: typed, ...more })).body.listing!;
      expect([l.websiteOnPage, l.fields.website, await onPage(id)]).toEqual([true, typed, typed]);
    }
  });

  it.each([["open.example", "https://open.example"], [" www.Open.example/home ", "https://www.Open.example/home"], ["//open.example", "https://open.example"], ["http://open.example", "http://open.example"]])(
    "the tick for '%s' stores it whole and shows it", async (stored, whole) => {
      const { id, owner } = await place(stored);
      const a = await confirm(owner, id, ["website"], stored);
      expect([a.status, a.body.listing!.websiteOnPage, a.body.listing!.fields.website, await onPage(id)]).toEqual([200, true, whole, whole]);
    });

  it("a stored value that is no web address is not confirmed", async () => {
    const { id, owner } = await place("ask at the door");
    expect((await confirm(owner, id, ["website"])).status).toBe(400);
    expect(await onPage(id)).toBeNull();
  });

  it("the tick is about the address the venue saw: another one stored since is refused and not shown", async () => {
    const { id, owner } = await place("https://open.example");
    await env.admin.sql`update public.places set website = 'https://taken-over.example' where id = ${id}`;
    const a = await confirm(owner, id, ["website"], "https://open.example");
    expect([a.status, (a.body as unknown as { error: { message: string } }).error.message]).toEqual([409, "It changed. Check it again."]);
    expect(await onPage(id)).toBeNull();
    expect((await confirm(owner, id, ["website"], "https://taken-over.example")).status).toBe(200);
    expect(await onPage(id)).toBe("https://taken-over.example");
  });
});

describe("a listing that is not live stays so", () => {
  it("hidden and removed listings cannot be edited or confirmed back to life", async () => {
    for (const state of ["hidden", "removed"] as const) {
      const place = await openDataPlace();
      const owner = await signIn(env);
      await claimFor(place, owner.userId);
      await env.admin.sql.begin(async (tx) => {
        await tx`select set_config('tonightly.admin_listing', 'on', true)`;
        await tx`update public.places set listing_status = ${state} where id = ${place}`;
      });
      const a = await patch(owner, place, { phone: "+254000100005" });
      expect(a.status).toBe(409);
      expect((await confirm(owner, place, ["website"])).status).toBe(409);
      const row = await placeRow(place);
      expect(row.listingStatus).toBe(state);
      expect(row.phone).toBe("+254000100001");
    }
  });

  it("a place closed for good is not reopened from here", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await env.admin.sql`update public.places set status = 'closed_permanently' where id = ${place}`;
    expect((await patch(owner, place, { status: "open" })).status).toBe(409);
    expect((await placeRow(place)).status).toBe("closed_permanently");
  });

  it("while the venue source is paused nothing is written", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await env.admin.sql`update public.sources set paused = true where key = 'venue'`;
    try {
      expect((await patch(owner, place, { phone: "+254000100006" })).status).toBe(409);
      const [n] = await env.admin.sql<{ n: number }[]>`
        select count(*)::int as n from public.place_field_values v join public.sources s on s.id = v.source_id
         where v.place_id = ${place} and s.key = 'venue'`;
      expect(n!.n).toBe(0);
    } finally {
      await env.admin.sql`update public.sources set paused = false where key = 'venue'`;
    }
    expect((await patch(owner, place, { phone: "+254000100006" })).status).toBe(200);
  });
});

describe("special days reach open-now (ps2010 fix1, fix2)", () => {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const WEEK = (r: string) => ({ "0": [r], "1": [r], "2": [r], "3": [r], "4": [r], "5": [r], "6": [r] });
  const MON_FRI = WEEK("10:00-23:00");
  /** Open at 19:00 Nairobi on that date, as search, Plans and the place page ask it (null: week unknown). */
  async function openAt(place: string, date: string): Promise<boolean | null> {
    const [r] = await env.admin.sql<{ open: boolean | null }[]>`
      select ranking.open_for(ranking.week_ranges(p.hours),
               case when jsonb_typeof(p.hours -> 'special') = 'array' then p.hours -> 'special' end,
               ${`${date}T19:00:00+03:00`}::timestamptz, 30, 'Africa/Nairobi') as open
        from public.places p where p.id = ${place}`;
    return r!.open;
  }
  const setHours = (place: string, hours: unknown) =>
    env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.source', 'overture', true)`;
      await tx`update public.places set hours = ${tx.json(hours as never)} where id = ${place}`;
    });
  const hoursOf = async (place: string) => (await env.admin.sql<{ hours: unknown }[]>`select hours from public.places where id = ${place}`)[0]!.hours as Record<string, unknown> | null;
  const venueRows = async (place: string, field: string) =>
    (await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.place_field_values v join public.sources s on s.id = v.source_id
       where v.place_id = ${place} and v.field = ${field} and s.key = 'venue'`)[0]!.n;

  it("a closed day makes the place closed that day, and the week on other days is unchanged", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await env.admin.sql`update public.places set hours = ${env.admin.sql.json(MON_FRI)} where id = ${place}`;
    const closed = day(20), other = day(21);
    expect(await openAt(place, closed)).toBe(true);
    const l = (await patch(owner, place, { specialDays: [{ date: closed, ranges: [], note: "Closed" }] })).body.listing!;
    expect(l.fields.specialDays).toEqual([{ date: closed, ranges: [], note: "Closed" }]);
    expect(await openAt(place, closed)).toBe(false);
    expect(await openAt(place, other)).toBe(true);
    // Removed: it opens again. Sending an empty list does the same.
    await patch(owner, place, { specialDays: [] });
    expect(await openAt(place, closed)).toBe(true);
  });

  it("a venue with a special day clears its hours: another source's week shows again (fix2 major)", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await setHours(place, MON_FRI); // open data's week
    const special = day(20), normal = day(21);
    await patch(owner, place, { hours: WEEK("12:00-15:00"), specialDays: [{ date: special, ranges: [], note: "Closed" }] });
    expect(await openAt(place, normal)).toBe(false); // the venue's week: shut at 19:00
    // Ticking Closed on every day sends an all-empty week.
    const l = (await patch(owner, place, { hours: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }, specialDays: [{ date: special, ranges: [], note: "Closed" }] })).body.listing!;
    expect(await openAt(place, normal)).toBe(true); // open data's week is back
    expect(await openAt(place, special)).toBe(false); // the venue's closed day still applies
    expect(l.fields.hours?.["0"]).toEqual(["10:00-23:00"]);
    expect(await venueRows(place, "hours")).toBe(0);
  });

  it("a place with no known week gets a holiday; a week loaded later shows and the holiday still applies", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const holiday = day(20), normal = day(21);
    await patch(owner, place, { hours: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }, specialDays: [{ date: holiday, ranges: [], note: null }] });
    expect(await openAt(place, normal)).toBeNull(); // week unknown
    expect(await openAt(place, holiday)).toBe(false);
    expect(await venueRows(place, "hours")).toBe(0);
    await setHours(place, MON_FRI); // a source loads a week later
    expect(await openAt(place, normal)).toBe(true);
    expect(await openAt(place, holiday)).toBe(false);
  });

  it("a venue's special days alone create no venue hours row; removing the last one leaves no hours when no source has a week", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await patch(owner, place, { specialDays: [{ date: day(20), ranges: ["12:00-15:00"], note: null }] });
    expect(await venueRows(place, "hours")).toBe(0);
    expect(await venueRows(place, "special_days")).toBe(1);
    expect(await openAt(place, day(20))).toBe(false);
    expect(await openAt(place, day(21))).toBeNull(); // unknown, not closed
    await patch(owner, place, { specialDays: [] });
    expect(await hoursOf(place)).toBeNull();
    expect(await openAt(place, day(20))).toBeNull();
  });

  it("another source's special days survive the venue saving its week; a venue date replaces the same date", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const theirs = day(22), mine = day(20), both = day(24);
    await setHours(place, { ...MON_FRI, special: [{ date: theirs, ranges: [] }, { date: both, ranges: [] }] });
    await patch(owner, place, { specialDays: [{ date: mine, ranges: [], note: null }, { date: both, ranges: ["18:00-22:00"], note: null }] });
    expect(await openAt(place, theirs)).toBe(false); // another source's closed day survives the venue's save
    expect(await openAt(place, both)).toBe(true); // the venue's times replace the source's closed day
    await patch(owner, place, { hours: WEEK("12:00-22:00") });
    expect(await openAt(place, mine)).toBe(false);
    expect(await openAt(place, theirs)).toBe(false);
    expect(await openAt(place, day(21))).toBe(true);
    // Pausing the venue source removes its days (and its week).
    await env.admin.sql`update public.sources set paused = true where key = 'venue'`;
    try {
      expect(await openAt(place, mine)).toBe(true);
      expect(await openAt(place, both)).toBe(false);
    } finally {
      await env.admin.sql`update public.sources set paused = false where key = 'venue'`;
    }
  });

  it("a bulk reload does not copy or revive a venue's special day", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const mine = day(20);
    await setHours(place, MON_FRI);
    await patch(owner, place, { specialDays: [{ date: mine, ranges: [], note: null }] });
    // Reload with a new week, then with the same week again.
    await setHours(place, WEEK("11:00-23:30"));
    await setHours(place, WEEK("11:00-23:30"));
    const stored = await env.admin.sql<{ value: { special?: Array<{ date: string }> } }[]>`
      select v.value from public.place_field_values v join public.sources s on s.id = v.source_id
       where v.place_id = ${place} and v.field = 'hours' and s.key = 'overture'`;
    expect(stored.length).toBeGreaterThan(0);
    for (const r of stored) expect((r.value.special ?? []).some((d) => d.date === mine)).toBe(false); // not the loader's own
    expect(await openAt(place, mine)).toBe(false); // still applies
    expect(await openAt(place, day(21))).toBe(true);
    // Removed by the venue: a later reload does not bring it back.
    await patch(owner, place, { specialDays: [] });
    expect(await openAt(place, mine)).toBe(true);
    await setHours(place, WEEK("10:30-23:30"));
    expect(await openAt(place, mine)).toBe(true);
    expect((await hoursOf(place))?.special).toBeUndefined();
  });

  it("a week with no provenance row is kept when a special day is added", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    // As if loaded before provenance: the column holds a week, and no value row says where from.
    await env.admin.sql`delete from public.place_field_values where place_id = ${place} and field = 'hours'`;
    await env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.recompute', 'on', true)`;
      await tx`update public.places set hours = ${tx.json(MON_FRI as never)} where id = ${place}`;
    });
    const mine = day(20);
    await patch(owner, place, { specialDays: [{ date: mine, ranges: [], note: null }] });
    expect(await openAt(place, day(21))).toBe(true);
    expect(await openAt(place, mine)).toBe(false);
    await patch(owner, place, { specialDays: [] });
    expect(await openAt(place, mine)).toBe(true); // the week is still there
  });

  it("saving only the week keeps special days, the venue's and another source's", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    const theirs = day(22), mine = day(20);
    await env.admin.sql`update public.places set hours = ${env.admin.sql.json({ ...MON_FRI, special: [{ date: theirs, ranges: [] }] })} where id = ${place}`;
    await patch(owner, place, { specialDays: [{ date: mine, ranges: [], note: null }] });
    expect(await openAt(place, theirs)).toBe(false);
    await patch(owner, place, { hours: WEEK("12:00-22:00") });
    expect(await openAt(place, mine)).toBe(false);
    expect(await openAt(place, theirs)).toBe(false);
    expect(await openAt(place, day(21))).toBe(true);
  });

  it("a gap-filling source's newer week and special day lose to another open source's", async () => {
    const place = await openDataPlace();
    const date = day(20);
    await setHours(place, { ...MON_FRI, special: [{ date, ranges: [] }] });
    // Wikidata ships paused. Unpaused for this case only: same licence class, fetched later.
    await env.admin.sql`update public.sources set paused = false where key = 'wikidata'`;
    try {
      await env.admin.sql`
        insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
        select p.id, 'hours', ${env.admin.sql.json({ ...WEEK("08:00-09:00"), special: [{ date, ranges: [["18:00", "22:00"]] }] })}, s.id, s.licence_class, p.confidence
          from public.places p, public.sources s where p.id = ${place} and s.key = 'wikidata'`;
      await env.admin.sql`select private.recompute_place_fields(${place})`;
      expect(await openAt(place, day(21))).toBe(true);
      expect(await openAt(place, date)).toBe(false);
    } finally {
      await env.admin.sql`update public.sources set paused = true where key = 'wikidata'`;
    }
  });

  it("confirming hours or special days changes nothing served", async () => {
    const place = await openDataPlace();
    const owner = await signIn(env);
    await claimFor(place, owner.userId);
    await patch(owner, place, { hours: MON_FRI, specialDays: [{ date: day(20), ranges: [], note: "Closed" }] });
    const before = await hoursOf(place);
    expect((await confirm(owner, place, ["hours", "specialDays"])).status).toBe(200);
    expect(await hoursOf(place)).toEqual(before);
    expect(await openAt(place, day(20))).toBe(false);
  });
});
