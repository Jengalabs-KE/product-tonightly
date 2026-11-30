import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
    expect(res.coldStart).toBe("new_user");
    expect(res.items.every((i) => i.parts.taste === undefined)).toBe(true);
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
    const res = await r.feed(amani, "events_tonight", { at: AT, pageSize: 50 });
    const expected = (await db.query<{ id: string }>(
      `select e.id from public.events e
        where e.listing_status = 'live' and e.status <> 'cancelled'
          and e.starts_at < ranking.tonight_end($1::timestamptz, 'Africa/Nairobi')
          and coalesce(e.ends_at, e.starts_at + interval '3 hours') > $1::timestamptz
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
    const r = ranking(db);
    const res = await r.feed(personId("amani"), "right_now", { at: AT, ...westlands, pageSize: 50 });
    expect(res.items.length).toBeGreaterThan(0);
    let seenUnknown = false;
    for (const i of res.items) {
      expect(Number(i.parts.travel_min)).toBeLessThanOrEqual(30);
      expect(i.flags).toContain("no_live_info");
      if (i.reason.hours === "not_confirmed") seenUnknown = true;
      else expect(seenUnknown, "known-open places come before unknown hours").toBe(false);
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
