import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isNightlifeRow } from "../../src/engine/nightlife.js";
import { applyMixPages, pageBreaksMaximums } from "../../src/mix.js";
import { saveOnboardingTaste } from "../../src/taste.js";
import { AT, inTx, newPerson, openDb, personId, ranking, world } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db.end();
});

const westlands = { lat: -1.2676, lng: 36.8108 };

describe("cold start (docs/product/05)", () => {
  it("a new user gets team collections and city-wide quality first, then personal picks after 3 actions", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const me = await newPerson(db);
      await db.query("insert into public.consents (user_id, type, granted, wording_version, surface) values ($1, 'personalisation', true, 'C-1', 'test')", [me]);
      expect(await saveOnboardingTaste(db, me, { persona: "young_professional", tiles: ["rooftops", "live-music"] })).toBe(true);
      const first = await r.feed(me, "for_you", { at: AT, ...westlands });
      expect(first.coldStart).toBe("new_user");
      expect(first.items.filter((i) => i.reason.curated === true).length).toBeGreaterThanOrEqual(2);
      const places = (await db.query<{ id: string }>("select id from public.places where listing_status = 'live' order by id limit 3")).rows;
      for (const p of places) await db.query("insert into public.saves (user_id, place_id, created_at) values ($1, $2, $3)", [me, p.id, AT]);
      const later = await r.feed(me, "for_you", { at: AT, ...westlands });
      expect(later.coldStart).toBeUndefined();
    });
  });

  it("onboarding answers never replace a learned profile", async () => {
    await inTx(db, async () => {
      const amani = personId("amani");
      await db.query("update public.taste_profiles set source = 'learned' where user_id = $1", [amani]);
      expect(await saveOnboardingTaste(db, amani, { tiles: ["spa"] })).toBe(false);
      expect(await saveOnboardingTaste(db, amani, { tiles: ["spa"] }, true)).toBe(true);
    });
  });

  it("with personalisation off, For You is not personal", async () => {
    const r = ranking(db);
    const res = await r.feed(personId("esther"), "for_you", { at: AT });
    // Not a new user (no new-user prompt), just not personal.
    expect(res.items.every((i) => i.parts.taste === undefined)).toBe(true);
    expect(res.items.some((i) => i.parts.cold_start_reason === "not_personal" || i.parts.cold_start_reason === "new_user")).toBe(true);
  });

  it("someone who follows nobody sees people with their taste and a prompt to start a plan", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const me = await newPerson(db);
      const res = await r.feed(me, "friends", { at: AT });
      expect(res.coldStart).toBe("no_follows");
      expect(res.prompt).toBe("start_plan");
      expect(res.items.length).toBeGreaterThan(0);
      const authors = [...new Set(res.items.map((i) => String(i.display.author_id)))];
      const trust = (await db.query<{ id: string; trust_score: number; takes: string | null }>(
        "select u.id, u.trust_score, p.privacy ->> 'takes' as takes from public.users u left join public.user_profiles p on p.user_id = u.id where u.id = any ($1::uuid[])",
        [authors])).rows;
      for (const t of trust) {
        expect(t.trust_score).toBeGreaterThanOrEqual(0.8);
        expect(t.takes ?? "everyone").toBe("everyone");
      }
    });
  });

  it("a new place gets the New tag, the city-average quality and an exploration slot", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const id = (await db.query<{ id: string }>(
        `insert into public.places (name, category, subcategory, location, listing_status, status, first_seen, confidence, booking_method, hours)
         values ('Zebra Test Kitchen', 'food', 'restaurant', extensions.st_setsrid(extensions.st_makepoint($1, $2), 4326)::extensions.geography,
                 'live', 'open', $3::timestamptz - interval '2 days', 0.95, 'walk_in', '{"fri":[["10:00","23:00"]]}') returning id`,
        [westlands.lng + 0.001, westlands.lat, AT])).rows[0]!.id;
      const q = (await db.query<{ quality: number }>("select quality from ranking.place_docs where place_id = $1", [id])).rows[0]!.quality;
      expect(q).toBeCloseTo(3.8 / 5, 3);
      const near = await r.feed(personId("amani"), "nearby", { at: AT, ...westlands });
      const card = near.items.find((i) => i.id === id);
      expect(card?.display.is_new).toBe(true);
      const fy = await r.feed(personId("amani"), "for_you", { at: AT, ...westlands });
      expect(fy.items.some((i) => i.mix.new_place === true)).toBe(true);
    });
  });
});

describe("feed rules", () => {
  it("For You keeps the mix rules on every page", async () => {
    const r = ranking(db);
    for (const key of ["amani", "kevin", "mwangi", "kamau"]) {
      for (let page = 0; page < 3; page++) {
        const res = await r.feed(personId(key), "for_you", { at: AT, page });
        expect(pageBreaksMaximums(res.items, { page: 10, maxEvents: 2, maxLists: 1 })).toEqual([]);
        if (page === 0) expect(res.items.filter((i) => i.mix.new_to_viewer).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("Friends shows only what each author allows, nothing from a blocked person, at most 3 per author per page", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const amani = personId("amani");
      const res = await r.feed(amani, "friends", { at: AT, pageSize: 50 });
      expect(res.items.length).toBeGreaterThan(0);
      for (const i of res.items) {
        const author = String(i.display.author_id);
        const setting = i.kind === "visit" ? "visits" : "takes";
        const ok = (await db.query<{ ok: boolean }>(
          `select ranking.can_see($1, $2, $3) as ok`, [amani, author, setting])).rows[0]!.ok;
        expect(ok, `${i.kind} by ${author}`).toBe(true);
      }
      const pages = applyMixPages(res.items, { page: 10, maxPerAuthor: 3 });
      for (const p of pages) expect(pageBreaksMaximums(p, { page: 10, maxPerAuthor: 3 })).toEqual([]);
      const firstPage = await r.feed(amani, "friends", { at: AT });
      expect(pageBreaksMaximums(firstPage.items, { page: 10, maxPerAuthor: 3 })).toEqual([]);
      // Block one author: nothing of theirs is left.
      const blocked = String(res.items[0]!.display.author_id);
      await db.query("insert into public.blocks (blocker_id, blocked_id) values ($1, $2)", [blocked, amani]);
      const after = await r.feed(amani, "friends", { at: AT, pageSize: 50 });
      expect(after.items.some((i) => String(i.display.author_id) === blocked)).toBe(false);
      // An author who turns Takes to "only me" disappears too.
      const other = after.items.find((i) => i.kind === "take");
      if (other) {
        await db.query(`update public.user_profiles set privacy = jsonb_set(privacy, '{takes}', '"only_me"') where user_id = $1`, [other.display.author_id]);
        const again = await r.feed(amani, "friends", { at: AT, pageSize: 50 });
        expect(again.items.some((i) => i.kind === "take" && i.display.author_id === other.display.author_id)).toBe(false);
      }
    });
  });

  it("Events tonight lists every live event tonight that the person may go to, sold out last", async () => {
    const r = ranking(db);
    const amani = personId("amani");
    const res = await r.feed(amani, "events_tonight", { at: AT, pageSize: 50, nightlife: true });
    const expected = (await db.query<{ id: string }>(
      `select e.id from public.events e
        where e.listing_status = 'live' and e.status <> 'cancelled'
          and e.starts_at < ranking.tonight_end($1::timestamptz, 'Africa/Nairobi')
          and e.starts_at >= $1::timestamptz
          and (e.place_id is null or exists (select 1 from public.places p where p.id = e.place_id and p.listing_status = 'live'))`, [AT])).rows.map((x) => x.id);
    expect(res.items.map((i) => i.id).sort()).toEqual(expected.sort());
    const soldIdx = res.items.findIndex((i) => i.mix.sold_out);
    if (soldIdx >= 0) expect(res.items.slice(soldIdx).every((i) => i.mix.sold_out)).toBe(true);
    expect(res.items.every((i) => i.display.status !== "cancelled")).toBe(true);
  });

  it("Business this month hides paid events from organisers we do not know until they are checked", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const id = (await db.query<{ id: string }>(
        `insert into public.events (title, category, starts_at, venue_text, venue_location, city_id, listing_status, label, price_from_minor, organiser_name, last_checked)
         values ('Unknown summit', 'business', $1::timestamptz + interval '5 days', 'A hall', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography,
                 (select id from public.cities where slug = 'nairobi'), 'live', 'found', 500000, 'Nobody We Know Ltd', $1) returning id`, [AT])).rows[0]!.id;
      expect((await r.feed(null, "business_this_month", { at: AT, pageSize: 50 })).items.some((i) => i.id === id)).toBe(false);
      await db.query("update public.events set label = 'verified' where id = $1", [id]);
      expect((await r.feed(null, "business_this_month", { at: AT, pageSize: 50 })).items.some((i) => i.id === id)).toBe(true);
    });
  });

  it("Opening soon shows only checked openings, by date; Deals soonest expiry first; New this week only recent and confident", async () => {
    const r = ranking(db);
    const os = await r.feed(null, "opening_soon", { at: AT, pageSize: 50 });
    const dates = os.items.map((i) => String(i.reason.opens_on));
    expect([...dates].sort()).toEqual(dates);
    for (const i of os.items) expect(i.flags).toContain("date_may_change");
    const checked = (await db.query<{ id: string }>("select id from public.places where last_verified is not null")).rows.map((x) => x.id);
    for (const i of os.items) expect(checked).toContain(i.id);

    const deals = await r.feed(null, "deals", { at: AT, pageSize: 50 });
    const ends = deals.items.map((i) => String(i.reason.valid_to));
    expect([...ends].sort()).toEqual(ends);

    const nw = await r.feed(null, "new_this_week", { at: AT, pageSize: 50 });
    expect(nw.items.length).toBeGreaterThan(0);
    for (const i of nw.items) {
      expect(Number(i.parts.confidence)).toBeGreaterThanOrEqual(0.8);
      expect(Number(i.reason.found_days_ago)).toBeLessThanOrEqual(7);
    }
  });

  it("Right Now: open for 90 minutes (or hours not known, after), close by, flagged with no live info", async () => {
    await inTx(db, async () => {
    const r = ranking(db);
    // A place right here with no hours at all, and a high taste score: it must still come after every known-open place.
    await db.query(`insert into public.places (name, category, subcategory, location, listing_status, status, booking_method, confidence)
                    values ('No Hours Test Bar', 'drinks', 'bar', extensions.st_setsrid(extensions.st_makepoint($1, $2), 4326)::extensions.geography,
                            'live', 'open', 'walk_in', 0.9)`, [westlands.lng, westlands.lat]);
    const items = [];
    for (let page = 0; page < 20; page++) {
      const res = await r.feed(personId("amani"), "right_now", { at: AT, ...westlands, pageSize: 50, page, nightlife: true });
      items.push(...res.items);
      if (!res.hasMore) break;
    }
    expect(items.length).toBeGreaterThan(0);
    let seenUnknown = false;
    for (const i of items) {
      expect(Number(i.parts.travel_min)).toBeLessThanOrEqual(30);
      expect(i.flags).toContain("no_live_info");
      if (i.reason.hours === "not_confirmed") seenUnknown = true;
      else expect(seenUnknown, "known-open places come before unknown hours").toBe(false);
    }
    expect(seenUnknown).toBe(true);
    });
  });

  it("Our own feeds hold no bar or club unless the caller asks, and Deals holds no offer on alcohol", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      let withNightlife = 0;
      for (const name of ["for_you", "nearby", "trending", "right_now", "events_tonight", "new_this_week", "opening_soon", "this_weekend"] as const) {
        const plain = await r.feed(personId("amani"), name, { at: AT, ...westlands, pageSize: 50 });
        expect(plain.items.filter((i) => isNightlifeRow(i)).map((i) => i.id), name).toEqual([]);
        withNightlife += (await r.feed(personId("amani"), name, { at: AT, ...westlands, pageSize: 50, nightlife: true })).items.filter((i) => isNightlifeRow(i)).length;
      }
      expect(withNightlife).toBeGreaterThan(0); // the data does hold bars: the rule is what removed them
      const add = (title: string) => db.query(`insert into public.deals (place_id, title, terms, listing_status, valid_to)
        select id, $1, 'Ask the venue.', 'live', $2::date + 3 from public.places where category = 'food' and listing_status = 'live' order by id limit 1`, [title, AT]);
      await add("2-for-1 cocktails until seven");
      await add("Kids eat free on Sunday");
      const titles = (await r.feed(null, "deals", { at: AT, pageSize: 50 })).items.map((i) => String(i.display.deal_title));
      expect(titles).toContain("Kids eat free on Sunday");
      expect(titles).not.toContain("2-for-1 cocktails until seven");
    });
  });

  it("This weekend keeps Saturday and Sunday daytime once the weekend has started", async () => {
    const r = ranking(db);
    const sundayMorning = "2027-02-07T06:00:00Z"; // Sunday 09:00 in Nairobi
    const res = await r.feed(null, "this_weekend", { at: sundayMorning, pageSize: 50 });
    const starts = res.items.filter((i) => i.kind === "event").map((i) => new Date(String(i.display.starts_at)).getTime());
    const daytime = (await db.query<{ n: number }>(
      `select count(*)::int as n from public.events where listing_status = 'live' and status <> 'cancelled'
        and starts_at between $1::timestamptz and '2027-02-07T14:00:00Z' and age_limit is null`, [sundayMorning])).rows[0]!.n;
    if (daytime > 0) expect(starts.some((s) => s < Date.parse("2027-02-07T14:00:00Z"))).toBe(true);
    const w = (await db.query<{ starts: string }>("select starts from ranking.weekend($1, 'Africa/Nairobi')", [sundayMorning])).rows[0]!;
    expect(new Date(w.starts).toISOString()).toBe(new Date(sundayMorning).toISOString());
    const sat = (await db.query<{ starts: string }>("select starts from ranking.weekend('2027-02-06T07:00:00Z', 'Africa/Nairobi')")).rows[0]!;
    expect(new Date(sat.starts).toISOString()).toBe("2027-02-06T07:00:00.000Z");
    const wed = (await db.query<{ starts: string }>("select starts from ranking.weekend('2027-02-03T07:00:00Z', 'Africa/Nairobi')")).rows[0]!;
    expect(new Date(wed.starts).toISOString()).toBe("2027-02-05T14:00:00.000Z");
  });

  it("paging never repeats or skips a card, and stops at the end", async () => {
    const r = ranking(db);
    for (const key of ["amani", "kevin", "baraka"]) {
      for (const f of ["for_you", "nearby", "events_tonight", "friends"] as const) {
        const seen = new Set<string>();
        let page = 0;
        for (; page < 40; page++) {
          const res = await r.feed(personId(key), f, { at: AT, page, ...westlands });
          for (const i of res.items) {
            expect(seen.has(i.kind + i.id), `${key} ${f} page ${page} repeats ${i.id}`).toBe(false);
            seen.add(i.kind + i.id);
          }
          if (!res.hasMore) break;
        }
        const past = await r.feed(personId(key), f, { at: AT, page: page + 1, ...westlands });
        expect(past.items).toEqual([]);
        expect(past.hasMore).toBe(false);
      }
    }
    // Search pages too, including a relaxed area and a words-not-matched fallback.
    for (const q of ["restaurant", "rooftop gigiri", "cinema westlands", ""]) {
      const seen = new Set<string>();
      for (let off = 0; off < 200; off += 10) {
        const res = await r.search(null, { q, at: AT, offset: off, limit: 10, kinds: ["place"] });
        for (const x of res.results) {
          expect(seen.has(x.id), `"${q}" offset ${off} repeats ${x.id}`).toBe(false);
          seen.add(x.id);
        }
        if (!res.hasMore) break;
      }
    }
  });
});

describe("trending", () => {
  async function saves(n: number, place: string, opts: { trust?: number; days?: number[] } = {}) {
    for (let k = 0; k < n; k++) {
      const u = await newPerson(db, { trust: opts.trust ?? 0.5 });
      const day = opts.days ? opts.days[k % opts.days.length]! : (k % 5) + 1;
      await db.query("insert into public.saves (user_id, place_id, created_at) values ($1, $2, $3::timestamptz - make_interval(days => $4) - interval '1 hour')", [u, place, AT, day]);
    }
  }
  const pick = async () => (await db.query<{ id: string }>("select id from public.places where listing_status = 'live' and status = 'open' and age_limit is null order by id limit 1 offset 7")).rows[0]!.id;

  it("needs 15 different trusted people this week", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const place = await pick();
      await saves(14, place);
      await db.query("select ranking.refresh_momentum($1)", [AT]);
      expect((await r.feed(null, "trending", { at: AT })).items.some((i) => i.id === place)).toBe(false);
      await saves(5, place, { trust: 0.1 });
      await db.query("select ranking.refresh_momentum($1)", [AT]);
      expect((await r.feed(null, "trending", { at: AT })).items.some((i) => i.id === place), "low-trust people do not count").toBe(false);
      await saves(1, place);
      await db.query("select ranking.refresh_momentum($1)", [AT]);
      const res = await r.feed(null, "trending", { at: AT });
      const card = res.items.find((i) => i.id === place);
      expect(card).toBeDefined();
      expect(card!.parts.people).toBe(15);
    });
  });

  it("a place that jumps tenfold in a day is held for a person to look at", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const place = await pick();
      await saves(25, place, { days: [0] });
      await db.query("select ranking.refresh_momentum($1)", [AT]);
      const held = (await db.query<{ held: boolean }>("select held from ranking.momentum where id = $1", [place])).rows[0]!;
      expect(held.held).toBe(true);
      expect((await r.feed(null, "trending", { at: AT })).items.some((i) => i.id === place)).toBe(false);
      await db.query("select ranking.release_momentum_hold('place', $1)", [place]);
      expect((await r.feed(null, "trending", { at: AT })).items.some((i) => i.id === place)).toBe(true);
      // The release holds through the next run of the job.
      await db.query("select ranking.refresh_momentum($1)", [AT]);
      expect((await r.feed(null, "trending", { at: AT })).items.some((i) => i.id === place)).toBe(true);
    });
  });
});

describe("bad stored data never breaks a feed", () => {
  it("a team collection with broken items leaves For You and Collections working", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const city = "(select id from public.cities where slug = 'nairobi')";
      await db.query(`insert into public.curated_collections (city_id, occasion, title, items, published) values
        (${city}, 'x', 'Object items', '{"place_id":"x"}', true),
        (${city}, 'x', 'Scalar items', '"oops"', true),
        (${city}, 'x', 'Bad ids', '[{"place_id":"tbd"},{"place_id":null},42]', true)`);
      expect((await r.feed(personId("amani"), "for_you", { at: AT })).items.length).toBeGreaterThan(0);
      expect((await r.feed(null, "collections", { at: AT })).items.length).toBeGreaterThan(0);
    });
  });
});

describe("collections of events", () => {
  const nairobi = "(select id from public.cities where slug = 'nairobi')";

  /** A made-up event, `days` after AT (negative: in the past). */
  async function event(title: string, days: number, opts: { age?: number; status?: string; listing?: string } = {}) {
    return (await db.query<{ id: string }>(
      `insert into public.events (title, category, starts_at, venue_text, venue_location, city_id, listing_status, label, status, age_limit, last_checked)
       values ($1, 'nightlife',$2::timestamptz + make_interval(days => $3), 'A made-up hall', extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography,
               ${nairobi}, $4, 'verified', $5, $6, $2) returning id`,
      [title, AT, days, opts.listing ?? "live", opts.status ?? "scheduled", opts.age ?? null])).rows[0]!.id;
  }
  async function collection(title: string, items: Record<string, string>[], published = true) {
    return (await db.query<{ id: string }>(
      `insert into public.curated_collections (city_id, occasion, title, items, published) values (${nairobi}, 'made-up', $1, $2::jsonb, $3) returning id`,
      [title, JSON.stringify(items), published])).rows[0]!.id;
  }
  const onePlace = async () => (await db.query<{ id: string }>(
    "select id from public.places where listing_status = 'live' and status = 'open' and age_limit is null order by id limit 1")).rows[0]!.id;

  it("an event collection is listed and opens to its upcoming events only", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const soon = await event("Made-up gig", 2);
      const later = await event("Made-up big date", 90);
      const past = await event("Made-up last month", -30);
      const off = await event("Made-up cancelled", 3, { status: "cancelled" });
      const hidden = await event("Made-up hidden", 3, { listing: "hidden" });
      const id = await collection("Made-up live music", [soon, later, past, off, hidden, soon].map((event_id) => ({ event_id })));
      const card = (await r.feed(null, "collections", { at: AT, pageSize: 50 })).items.find((i) => i.id === id);
      expect(card?.kind).toBe("list");
      expect(card?.display).toMatchObject({ title: "Made-up live music", places: 0, events: 2, kind: "curated" });
      const open = await r.feed(null, "collections", { at: AT, collectionId: id });
      expect(open.items.map((i) => i.id).sort()).toEqual([soon, later].sort());
      expect(open.items.every((i) => i.kind === "event" && typeof i.display.title === "string")).toBe(true);
    });
  });

  it("a mixed collection counts and opens both; a place collection is as before", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const place = await onePlace();
      const gig = await event("Made-up gig", 2);
      const mixed = await collection("Made-up mixed", [{ place_id: place }, { event_id: gig }]);
      const places = await collection("Made-up places only", [{ place_id: place }]);
      const list = (await r.feed(null, "collections", { at: AT, pageSize: 50 })).items;
      expect(list.find((i) => i.id === mixed)?.display).toMatchObject({ places: 1, events: 1 });
      const plain = list.find((i) => i.id === places)!;
      expect(plain.display.places).toBe(1);
      expect(plain.display.events).toBeUndefined();
      expect(plain.parts).toEqual({ places: 1 });
      const open = await r.feed(null, "collections", { at: AT, collectionId: mixed });
      expect(open.items.map((i) => `${i.kind}:${i.id}`).sort()).toEqual([`event:${gig}`, `place:${place}`]);
      expect((await r.feed(null, "collections", { at: AT, collectionId: places })).items.map((i) => i.id)).toEqual([place]);
    });
  });

  it("opens a collection in the order the curator built it", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const places = (await db.query<{ id: string }>(
        "select id from public.places where listing_status = 'live' and status = 'open' and age_limit is null and private.is_going_out(category, subcategory) order by id limit 6")).rows.map((p) => p.id);
      const scored = await collection("Made-up order probe", places.map((place_id) => ({ place_id })));
      // Build the list against the ids' own order and reversed, so no score order can match both.
      const open = async (ids: string[]) => {
        const id = await collection("Made-up order", ids.map((place_id) => ({ place_id })));
        return (await r.feed(null, "collections", { at: AT, collectionId: id })).items.map((i) => i.id);
      };
      const shown = (await r.feed(null, "collections", { at: AT, collectionId: scored })).items.map((i) => i.id);
      expect(shown.length).toBeGreaterThan(1);
      const asBuilt = places.filter((p) => shown.includes(p));
      expect(shown).toEqual(asBuilt);
      expect(await open([...places].reverse())).toEqual([...asBuilt].reverse());
    });
  });

  it("unpublished, empty and all-past event collections stay hidden", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const gig = await event("Made-up gig", 2);
      const past = await event("Made-up last month", -30);
      const draft = await collection("Made-up draft", [{ event_id: gig }], false);
      const over = await collection("Made-up over", [{ event_id: past }]);
      const empty = await collection("Made-up empty", []);
      const list = (await r.feed(null, "collections", { at: AT, pageSize: 50 })).items.map((i) => i.id);
      for (const id of [draft, over, empty]) {
        expect(list).not.toContain(id);
        expect((await r.feed(null, "collections", { at: AT, collectionId: id })).items).toEqual([]);
      }
    });
  });

  it("the hard limits apply to events: an 18+ event is not shown to someone under 18", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const minor = await newPerson(db, { saidUnder18: true });
      const adults = await event("Made-up adults night", 2, { age: 18 });
      const id = await collection("Made-up late", [{ event_id: adults }]);
      const allowed = (await db.query<{ breaks: boolean }>("select ranking.event_id_breaks($1, ranking.context($2, $3::jsonb)) as breaks", [adults, minor, JSON.stringify({ at: AT })])).rows[0]!;
      expect(allowed.breaks).toBe(true);
      expect((await r.feed(minor, "collections", { at: AT, pageSize: 50 })).items.some((i) => i.id === id)).toBe(false);
      expect((await r.feed(minor, "collections", { at: AT, collectionId: id })).items).toEqual([]);
      const adult = await newPerson(db);
      expect((await r.feed(adult, "collections", { at: AT, collectionId: id })).items.map((i) => i.id)).toEqual([adults]);
    });
  });
});

describe("listings that change", () => {
  it("a takedown hides a place from search and feeds at once", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const before = await r.search(null, { q: "Lantern Rooftop", at: AT });
      const id = before.results[0]!.id;
      await db.query("update public.places set listing_status = 'hidden' where id = $1", [id]);
      const after = await r.search(null, { q: "Lantern Rooftop", at: AT });
      expect(after.results.some((x) => x.id === id)).toBe(false);
      for (const f of ["for_you", "nearby", "right_now", "collections"] as const) {
        const res = await r.feed(null, f, { at: AT, pageSize: 50, ...(f === "collections" ? { occasion: "rooftop" } : {}) });
        expect(res.items.some((i) => i.id === id), f).toBe(false);
      }
    });
  });

  it("a purge refreshes every document it touched before it returns", async () => {
    await inTx(db, async () => {
      const vendor = world.tables.sources.find((s) => s.type === "vendor")!.id;
      await db.query("select private.purge_source($1, null)", [vendor]);
      expect(Number((await db.query<{ n: string }>("select count(*) as n from ranking.dirty")).rows[0]!.n)).toBe(0);
      const stale = (await db.query<{ n: string }>(
        `select count(*) as n from ranking.place_docs d join public.places p on p.id = d.place_id
          where d.name_norm <> ranking.norm(p.name)`)).rows[0]!;
      expect(Number(stale.n)).toBe(0);
    });
  });

  it("a menu change updates the hard-limit facts at once", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const wanjiru = personId("wanjiru");
      const res = await r.search(wanjiru, { q: "", at: AT, kinds: ["place"], limit: 5 });
      const id = res.results[0]!.id;
      const m = (await db.query<{ id: string }>("insert into public.menus (place_id, source, confirmed_by_venue_at) values ($1, 'venue_upload', $2) returning id", [id, AT])).rows[0]!.id;
      await db.query("insert into public.menu_items (menu_id, name, section, allergens, allergens_confirmed) select $1, 'Peanut dish ' || g, 'Mains', '{peanut}', true from generate_series(1, 3) g", [m]);
      const again = await r.search(wanjiru, { q: "", at: AT, kinds: ["place"], limit: 50 });
      expect(again.results.some((x) => x.id === id)).toBe(false);
    });
  });
});
