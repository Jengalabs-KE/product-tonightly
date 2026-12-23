/**
 * pu2: the Data quality page per source. The two views (rows stored, newest stored time, last
 * recorded run, coverage by area), who may read them, and the read paths that must stop serving a
 * paused source (plan/19 row U2: "a switch turns it off and its data stops showing").
 * Runs in one rolled-back transaction (harness.ts). Written without a database in the session that
 * built it: expect to adjust small details at the server gate.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, expectOk } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const keyOf = async (id: string) => (await db.one<{ key: string }>(`select key from public.sources where id = $1`, [id])).key;

type SourceRow = {
  source_id: string; key: string; paused: boolean; opted_out: boolean; human_only: boolean;
  stored_rows: string; newest_stored_at: Date | null; runs_recorded: string; last_run_started_at: Date | null; last_run_finished_at: Date | null;
};
async function sourceRow(id: string, who: "curator" | "ops" | "founder" = "curator"): Promise<SourceRow | undefined> {
  return (await db.asUser<SourceRow>(who, `select * from public.admin_source_quality where source_id = $1`, [id]))[0];
}

const pause = (sourceId: string) => db.act("curator", "source.update", { sourceId, changes: { paused: true }, reason: "Fixture pause" }).then(expectOk);
const resume = (sourceId: string) => db.act("founder", "source.update", { sourceId, changes: { paused: false }, reason: "Fixture resume" }).then(expectOk);

/** An event from the page source, as a scraper job stores one. */
async function eventFromPage(opts: { hoursAgo?: number } = {}): Promise<void> {
  const ago = opts.hoursAgo ?? 0;
  await db.q(
    `insert into public.event_sources (event_id, source_id, url, first_seen, last_checked, created_at)
     values ($1, $2, $3, now() - $4::interval, now() - $4::interval, now() - $4::interval)`,
    [db.world.event, db.world.page, `https://events.example.test/${randomUUID()}`, `${ago} hours`],
  );
}

describe("per source: rows stored, newest stored time, last recorded run", () => {
  it("every source has a row; one that stored nothing has zero rows and no time", async () => {
    const r = (await sourceRow(db.world.page))!;
    expect(r).toMatchObject({ key: await keyOf(db.world.page), paused: false, opted_out: false, human_only: false });
    expect(Number(r.stored_rows)).toBe(0);
    expect(r.newest_stored_at).toBeNull();
    expect(Number(r.runs_recorded)).toBe(0);
    expect(r.last_run_started_at).toBeNull();
    expect(r.last_run_finished_at).toBeNull();
    const all = await db.asUser<{ key: string }>("curator", `select key from public.admin_source_quality`);
    for (const k of ["overture", "osm", "google", "partner", "venue", "user", "staff"]) expect(all.map((x) => x.key)).toContain(k);
  });

  it("a source that stored rows shows them and the time of the newest", async () => {
    const r = (await sourceRow(db.world.vendor))!;
    expect(Number(r.stored_rows)).toBeGreaterThan(0);
    expect(r.newest_stored_at).toBeInstanceOf(Date);
  });

  it("the newest time is the newest fetch time; a row stored later by other means (a photo, an edit) does not make it fresher", async () => {
    await db.q(`insert into public.place_photos (place_id, outside_url, origin, source_id, created_at) values ($1, 'https://photos.example.test/p.jpg', 'link_only', $2, now() - interval '1 hour')`, [db.world.place, db.world.page]);
    await eventFromPage({ hoursAgo: 2 });
    const r = (await sourceRow(db.world.page))!;
    expect(Number(r.stored_rows)).toBe(2);
    const two = (await db.one<{ t: Date }>(`select now() - interval '2 hours' as t`)).t;
    expect(r.newest_stored_at!.getTime()).toBe(two.getTime());
  });

  it("the last run is the newest row in discovery_runs, and only that: nothing is made up", async () => {
    await db.q(`insert into public.discovery_runs (source_id, started_at, finished_at) values ($1, '2026-12-01T10:00:00Z', '2026-12-01T10:05:00Z'), ($1, '2026-12-02T10:00:00Z', null)`, [db.world.page]);
    const r = (await sourceRow(db.world.page))!;
    expect(Number(r.runs_recorded)).toBe(2);
    expect(r.last_run_started_at!.toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(r.last_run_finished_at!.toISOString()).toBe("2026-12-01T10:05:00.000Z");
    // A source with no run row has no run time.
    expect((await sourceRow(db.world.vendor))!.last_run_started_at).toBeNull();
  });

  it("a paused source keeps its row, its count and its time, and says paused", async () => {
    await eventFromPage({ hoursAgo: 3 });
    await pause(db.world.page);
    const r = (await sourceRow(db.world.page))!;
    expect(r.paused).toBe(true);
    expect(Number(r.stored_rows)).toBe(1);
    expect(r.newest_stored_at).not.toBeNull();
  });

  it("the optional trend tables (pdig, pdttc) are read only where they exist", async () => {
    const r = await db.one<{ extra_rows: string; extra_newest: Date | null }>(`select * from private.source_quality_extra($1)`, [db.world.page]);
    expect(Number(r.extra_rows)).toBe(0);
    expect(r.extra_newest).toBeNull();
  });
});

describe("per source and area: events and recent trend items", () => {
  it("live events from the source are counted in the event's area row", async () => {
    await eventFromPage();
    const key = await keyOf(db.world.page);
    const rows = await db.asUser<{ city_id: string; area_key: string; events: string; trend_items: string }>(
      "curator", `select city_id, area_key, events, trend_items from public.admin_source_quality_areas where source = $1`, [key]);
    expect(rows.reduce((s, r) => s + Number(r.events), 0)).toBe(1);
    expect(rows.every((r) => r.city_id === db.world.nairobi)).toBe(true);
  });

  it("a hidden event is not counted", async () => {
    await eventFromPage();
    await db.q(`update public.events set listing_status = 'hidden' where id = $1`, [db.world.event]);
    const rows = await db.asUser("curator", `select 1 from public.admin_source_quality_areas where source = $1`, [await keyOf(db.world.page)]);
    expect(rows).toEqual([]);
  });

  it("items with buzz counts in the last 7 days are counted; older ones are not", async () => {
    const batch = [{ kind: "event", item_id: db.world.event, source_id: db.world.page, family: "instagram", channel: "hashtag", voice_key: "*", voices: 1, mentions: 5, observed_at: new Date().toISOString() }];
    const r = await db.one<{ r: { written: number; skipped: number } }>(`select ranking.record_buzz($1::jsonb) as r`, [JSON.stringify(batch)]);
    expect(r.r).toEqual({ written: 1, skipped: 0 });
    const key = await keyOf(db.world.page);
    const sum = async () =>
      (await db.asUser<{ trend_items: string }>("curator", `select trend_items from public.admin_source_quality_areas where source = $1`, [key])).reduce((s, x) => s + Number(x.trend_items), 0);
    expect(await sum()).toBe(1);
    await db.q(`update ranking.buzz_observations set observed_at = now() - interval '8 days' where source_id = $1`, [db.world.page]);
    expect(await sum()).toBe(0);
  });

  it("a source with nothing has no row here: the page fills in zeros", async () => {
    expect(await db.asUser("curator", `select 1 from public.admin_source_quality_areas where source = $1`, [await keyOf(db.world.vendor)])).toEqual([]);
  });
});

describe("rights", () => {
  it("only curator, ops and founder read the views; not a moderator, a member or a suspended account", async () => {
    await eventFromPage();
    const key = await keyOf(db.world.page);
    const reads = [`select 1 from public.admin_source_quality where key = '${key}'`, `select 1 from public.admin_source_quality_areas where source = '${key}'`];
    for (const sql of reads) {
      for (const who of ["curator", "ops", "founder"] as const) expect((await db.asUser(who, sql)).length, `${who}: ${sql}`).toBeGreaterThan(0);
      for (const who of ["moderator", "member", "suspended"] as const) expect(await db.asUser(who, sql), `${who}: ${sql}`).toEqual([]);
    }
  });

  it("with the second factor required, an aal1 token reads nothing and an aal2 token reads", async () => {
    await db.q(`update public.app_config set value = 'true' where scope = 'global' and key = 'admin.require_aal2'`);
    const sql = `select 1 from public.admin_source_quality`;
    expect(await db.asUser("curator", sql, [], "aal1", "https://auth.example.test")).toEqual([]);
    expect((await db.asUser("curator", sql, [], "aal2", "https://auth.example.test")).length).toBeGreaterThan(0);
  });

  it("the helper the view calls answers zero to a signed-in user who is not staff", async () => {
    const r = await db.asUser<{ extra_rows: string; extra_newest: Date | null }>("member", `select * from private.source_quality_extra($1)`, [db.world.page]);
    expect(r).toHaveLength(1);
    expect(Number(r[0]!.extra_rows)).toBe(0);
    expect(r[0]!.extra_newest).toBeNull();
  });

  it("any staff role may pause (source.update), only the founder turns a source back on", async () => {
    for (const who of ["curator", "ops"] as const) {
      expectOk(await db.act(who, "source.update", { sourceId: db.world.page, changes: { paused: true }, reason: "Fixture pause" }));
      const back = await db.act(who, "source.update", { sourceId: db.world.page, changes: { paused: false }, reason: "Fixture resume" });
      expect(back.ok, `${who} turns it back on`).toBe(false);
      await resume(db.world.page);
    }
  });
});

// Read paths: a paused source's data stops showing --------------------------------------------------------
// One test per path from plan/19 row U2 (see the end of the pu2 migration).

describe("a paused source's data stops showing", () => {
  /** A live place whose phone came from the page source (as a loader writes it). */
  async function placeWithPhone(): Promise<string> {
    await db.q(`select set_config('tonightly.source', $1, true)`, [await keyOf(db.world.page)]);
    const row = await db.one<{ id: string }>(
      `insert into public.places (name, category, location, listing_status, phone, source_ids)
       values ('Pause Test Bar (fixture)', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'live', '+254700000001', '{}')
       returning id`,
    );
    await db.q(`select set_config('tonightly.source', '', true)`);
    return row.id;
  }

  const countAsMember = async (sql: string, values: unknown[]) => Number((await db.asUser<{ n: string }>("member", sql, values))[0]!.n);
  /** The review-text switch is read by the place's city; make sure the fixture place has one. */
  const inNairobi = (place: string) => db.q(`update public.places set city_id = $2 where id = $1 and city_id is null`, [place, db.world.nairobi]);

  it("places: a field only the paused source gave is cleared at once, and comes back when it is turned on", async () => {
    const place = await placeWithPhone();
    const phone = async () => (await db.one<{ phone: string | null }>(`select phone from public.places where id = $1`, [place])).phone;
    expect(await phone()).toBe("+254700000001");
    await pause(db.world.page);
    expect(await phone()).toBeNull();
    await resume(db.world.page);
    expect(await phone()).toBe("+254700000001");
  });

  it("places: a place only a paused (non-vendor) source named is hidden at once, and shown again when it is turned on", async () => {
    const place = await placeWithPhone();
    const sql = `select count(*) as n from public.places where id = $1`;
    expect(await countAsMember(sql, [place])).toBe(1);
    await pause(db.world.page);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [place])).listing_status).toBe("hidden");
    expect(await countAsMember(sql, [place])).toBe(0);
    await resume(db.world.page);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [place])).listing_status).toBe("live");
    expect(await countAsMember(sql, [place])).toBe(1);
  });

  it("places: a place another live source also names stays live when one source is paused", async () => {
    const place = await placeWithPhone();
    const osm = (await db.one<{ id: string }>(`select id from public.sources where key = 'osm'`)).id;
    await db.q(`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence) select $1, 'name', to_jsonb('Pause Test Bar (fixture)'::text), id, licence_class, 0.5 from public.sources where id = $2`, [place, osm]);
    await pause(db.world.page);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [place])).listing_status).toBe("live");
  });

  it("places: a place staff hid stays hidden when the source comes back on", async () => {
    const place = await placeWithPhone();
    await db.q(`update public.places set listing_status = 'hidden' where id = $1`, [place]);
    await pause(db.world.page);
    await resume(db.world.page);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [place])).listing_status).toBe("hidden");
  });

  describe("plans keep the places they chose (fix1a)", () => {
    const seen = async (who: "member" | "suspended", place: string) =>
      Number((await db.asUser<{ n: string }>(who, `select count(*) as n from public.places where id = $1`, [place]))[0]!.n);
    /** Reads as a signed-out visitor (role anon, no user). */
    async function seenAnon(place: string): Promise<number> {
      await db.client.query("savepoint as_anon");
      try {
        await db.client.query(`select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('request.jwt.claim.sub', '', true)`);
        await db.client.query("set local role anon");
        return Number((await db.client.query(`select count(*) as n from public.places where id = $1`, [place])).rows[0].n);
      } finally {
        await db.client.query("rollback to savepoint as_anon");
        await db.client.query("reset role");
      }
    }
    async function planFor(organiser: "member" | "suspended"): Promise<string> {
      return (await db.one<{ id: string }>(
        `insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'booking') returning id`,
        [db.world.users[organiser], db.world.nairobi, `fx${randomUUID().slice(0, 8)}`],
      )).id;
    }
    const pitch = (plan: string, place: string, who: "member" | "suspended", status = "active") =>
      db.q(`insert into public.pitches (plan_id, place_id, pitched_by, status) values ($1, $2, $3, $4)`, [plan, place, db.world.users[who], status]);
    /** The place's pitch wins the plan's vote: only the winner keeps a switched-off place. */
    const win = (plan: string, place: string) =>
      db.q(`update public.plans set decided_pitch_id = (select id from public.pitches where plan_id = $1 and place_id = $2), status = 'locked' where id = $1`, [plan, place]);

    it("a member of a plan that chose the place reads it while its source is paused; a stranger, a signed-out reader and a member of another plan do not", async () => {
      const place = await placeWithPhone();
      const planA = await planFor("member");
      await pitch(planA, place, "member");
      await win(planA, place);
      await pause(db.world.page);
      expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [place])).listing_status).toBe("hidden");
      expect(await seen("member", place)).toBe(1);
      expect(await seen("suspended", place)).toBe(0); // not in any plan
      expect(await seenAnon(place)).toBe(0);
      const planB = await planFor("suspended"); // a member of another plan, which did not choose it
      expect(planB).not.toBe(planA);
      expect(await seen("suspended", place)).toBe(0);
    });

    it("a place a plan only withdrew or replaced is not kept; a booking keeps it", async () => {
      const place = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, place, "member", "withdrawn");
      await pause(db.world.page);
      expect(await seen("member", place)).toBe(0);
      await db.q(
        `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
         values ($1, $2, $3, 1, 'whatsapp', 'sent', now() + interval '6 hours', 4, $4)`,
        [plan, place, db.world.users.member, `TNL-${randomUUID().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`],
      );
      expect(await seen("member", place)).toBe(1);
    });

    // pu2 fix2 (review finding 2): the rule is limited to plans still running, the winning or still-open pitch,
    // live bookings and members who are not "out".
    const bookingFor = (plan: string, place: string, state: string) =>
      db.q(
        `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, confirmed_by)
         values ($1, $2, $3, 1, 'whatsapp', $4, now() + interval '6 hours', 4, $5, case when $4::text = 'confirmed' then 'user_reported' end)`,
        [plan, place, db.world.users.member, state, `TNL-${randomUUID().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`],
      );

    for (const state of ["happened", "cancelled", "expired"]) {
      it(`a plan that is ${state} no longer keeps the place`, async () => {
        const place = await placeWithPhone();
        const plan = await planFor("member");
        await pitch(plan, place, "member");
        await win(plan, place);
        await pause(db.world.page);
        expect(await seen("member", place)).toBe(1);
        await db.q(`update public.plans set status = $2 where id = $1`, [plan, state]);
        expect(await seen("member", place)).toBe(0);
      });
    }

    it("a plan more than 12 hours past its night no longer keeps the place", async () => {
      const place = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, place, "member");
      await win(plan, place);
      await pause(db.world.page);
      await db.q(`update public.plans set agreed_window = tstzrange(now() - interval '40 hours', now() - interval '30 hours') where id = $1`, [plan]);
      expect(await seen("member", place)).toBe(0);
      await db.q(`update public.plans set agreed_window = tstzrange(now() + interval '1 hour', now() + interval '5 hours') where id = $1`, [plan]);
      expect(await seen("member", place)).toBe(1);
    });

    it("an active pitch that lost the vote does not keep the place; the winner does", async () => {
      const lost = await placeWithPhone();
      const won = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, lost, "member");
      await pitch(plan, won, "member");
      await win(plan, won);
      await pause(db.world.page);
      expect(await seen("member", lost)).toBe(0); // still an active pitch, but it lost
      expect(await seen("member", won)).toBe(1);
    });

    for (const state of ["declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released"]) {
      it(`a booking in the state ${state} does not keep the place`, async () => {
        const place = await placeWithPhone();
        const plan = await planFor("member");
        await bookingFor(plan, place, state);
        await pause(db.world.page);
        expect(await seen("member", place)).toBe(0);
      });
    }

    it("a confirmed booking keeps the place", async () => {
      const place = await placeWithPhone();
      const plan = await planFor("member");
      await bookingFor(plan, place, "confirmed");
      await pause(db.world.page);
      expect(await seen("member", place)).toBe(1);
    });

    it("a member who said out does not read the place", async () => {
      const place = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, place, "member");
      await win(plan, place);
      await pause(db.world.page);
      expect(await seen("member", place)).toBe(1);
      await db.q(`update public.plan_members set state = 'out' where plan_id = $1 and user_id = $2`, [plan, db.world.users.member]);
      expect(await seen("member", place)).toBe(0);
    });

    it("a place a merge removed stays hidden for the plan member too", async () => {
      const place = await placeWithPhone();
      const other = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, place, "member");
      await win(plan, place);
      await pause(db.world.page);
      expect(await seen("member", place)).toBe(1);
      await db.q(`insert into public.merges (kind, kept_id, merged_id) values ('place', $1, $2)`, [other, place]);
      expect(await seen("member", place)).toBe(0);
    });

    it("a place a plan only replaced is not kept", async () => {
      const place = await placeWithPhone();
      const plan = await planFor("member");
      await pitch(plan, place, "member", "replaced");
      await pause(db.world.page);
      expect(await seen("member", place)).toBe(0);
    });

    it("a place staff hid, or a takedown holds, stays hidden for the plan member too", async () => {
      const staffHid = await placeWithPhone();
      const planA = await planFor("member");
      await pitch(planA, staffHid, "member");
      await db.q(`update public.places set listing_status = 'hidden' where id = $1`, [staffHid]);
      await pause(db.world.page);
      expect(await seen("member", staffHid)).toBe(0);
      await resume(db.world.page);

      const taken = await placeWithPhone();
      await pitch(planA, taken, "member");
      await win(planA, taken);
      await pause(db.world.page);
      expect(await seen("member", taken)).toBe(1);
      await db.q(
        `insert into public.takedown_requests (channel, scope, legal_notice, due_at, targets, state)
         values ('email', 'item', false, now(), $1::jsonb, 'hidden')`,
        [JSON.stringify([{ table: "places", id: taken }])],
      );
      expect(await seen("member", taken)).toBe(0);
    });
  });

  it("a paused vendor source's places are hidden (B27's rule for vendor sources)", async () => {
    await pause(db.world.vendor);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [db.world.place])).listing_status).toBe("hidden");
  });

  it("ratings: a signed-in reader no longer sees a rating from a paused source", async () => {
    await db.q(`insert into public.app_config (scope, key, value, is_public) values ('city:nairobi', 'vendor_sources', 'true', true) on conflict (scope, key) do update set value = excluded.value`);
    await db.q(`insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of) values ($1, $2, 4.2, 120, current_date)`, [db.world.place, db.world.page]);
    const sql = `select count(*) as n from public.place_ratings_external where place_id = $1`;
    expect(await countAsMember(sql, [db.world.place])).toBe(1);
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.place])).toBe(0);
    await resume(db.world.page);
    expect(await countAsMember(sql, [db.world.place])).toBe(1);
  });

  it("review excerpts: a signed-in reader no longer sees an excerpt from a paused source", async () => {
    await inNairobi(db.world.place);
    await db.q(`insert into public.app_config (scope, key, value, is_public) values ('country:KE', 'vendor_review_text', 'true', true) on conflict (scope, key) do update set value = excluded.value`);
    await db.q(`insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market) values ($1, $2, 'A made-up excerpt (fixture)', 4, current_date, 'KE')`, [db.world.place, db.world.page]);
    const sql = `select count(*) as n from public.place_review_excerpts where place_id = $1`;
    expect(await countAsMember(sql, [db.world.place])).toBe(1);
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.place])).toBe(0);
  });

  it("photos: a photo from a paused source stops showing; a photo with no source (the venue's own) stays", async () => {
    await db.q(`insert into public.place_photos (place_id, outside_url, origin, source_id) values ($1, 'https://photos.example.test/s.jpg', 'link_only', $2)`, [db.world.place, db.world.page]);
    await db.q(`insert into public.place_photos (place_id, outside_url, origin, consent_kind, consent_at, page_url) values ($1, 'https://photos.example.test/own.jpg', 'venue', 'venue_site_written', now(), 'https://venue.example.test/')`, [db.world.place]);
    const sql = `select count(*) as n from public.place_photos where place_id = $1`;
    expect(await countAsMember(sql, [db.world.place])).toBe(2);
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.place])).toBe(1);
    await resume(db.world.page);
    expect(await countAsMember(sql, [db.world.place])).toBe(2);
  });

  it("events: an event only a paused source found leaves the public list at once, and comes back when it is turned on", async () => {
    await eventFromPage();
    const sql = `select count(*) as n from public.events where id = $1`;
    expect(await countAsMember(sql, [db.world.event])).toBe(1);
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.event])).toBe(0);
    expect(Number((await db.asUser<{ n: string }>("curator", sql, [db.world.event]))[0]!.n)).toBe(1);
    await resume(db.world.page);
    expect(await countAsMember(sql, [db.world.event])).toBe(1);
  });

  it("events: an event with no source row (a venue's own) and one another live source found stay on the list", async () => {
    const sql = `select count(*) as n from public.events where id = $1`;
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.event])).toBe(1);
    await resume(db.world.page);
    await eventFromPage();
    await db.q(`insert into public.event_sources (event_id, source_id, url) select $1, id, 'https://osm.example.test/e' from public.sources where key = 'osm'`, [db.world.event]);
    await pause(db.world.page);
    expect(await countAsMember(sql, [db.world.event])).toBe(1);
  });

  it("trend counts: a paused source's rows are refused, and its counts no longer feed the hourly buzz", async () => {
    // One made-up count is enough for a label here: the thresholds are not what this test is about.
    await db.q(`insert into public.app_config (scope, key, value) values ('global', 'ranking.buzz', '{"min_mentions":1,"min_families":1,"min_family_voices":1,"min_score":0}')
                on conflict (scope, key) do update set value = excluded.value`);
    const row = (mentions: number) => ({ kind: "event", item_id: db.world.event, source_id: db.world.page, family: "whatsapp", channel: "poster", voice_key: "*", voices: 5, mentions, observed_at: new Date(Date.now() - 3600_000).toISOString() });
    const record = (batch: unknown[]) => db.one<{ r: { written: number; skipped: number } }>(`select ranking.record_buzz($1::jsonb) as r`, [JSON.stringify(batch)]).then((x) => x.r);
    expect(await record([row(5)])).toEqual({ written: 1, skipped: 0 });
    const labelled = async () => Number((await db.one<{ n: string }>(`select count(*) as n from ranking.buzz where kind = 'event' and id = $1`, [db.world.event])).n);
    await db.q(`select ranking.refresh_buzz()`);
    expect(await labelled()).toBe(1);
    await pause(db.world.page);
    expect(await record([row(6)])).toEqual({ written: 0, skipped: 1 });
    await db.q(`select ranking.refresh_buzz()`);
    expect(await labelled()).toBe(0);
  });
});

// Fix round 1 (review pl2-pu2-r1) -------------------------------------------------------------------------
const status = async (table: "places" | "events", id: string) =>
  (await db.one<{ s: string }>(`select listing_status as s from public.${table} where id = $1`, [id])).s;
const osmId = async () => (await db.one<{ id: string }>(`select id from public.sources where key = 'osm'`)).id;
const nameFrom = (place: string, source: string, name = "Fix Test Bar (fixture)") =>
  db.q(`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
        select $1, 'name', to_jsonb($3::text), id, licence_class, 0.5 from public.sources where id = $2`, [place, source, name]);
const lose = (place: string, source: string) =>
  db.q(`delete from public.place_field_values where place_id = $1 and source_id = $2`, [place, source]);
/** A map point from one source; not the vendor's, and not the middle of the city. */
const spotFrom = (place: string, source: string) =>
  db.q(`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
        select $1, 'location', to_jsonb(extensions.st_setsrid(extensions.st_makepoint(36.81, -1.29), 4326)::extensions.geography), id, licence_class, 0.5
          from public.sources where id = $2`, [place, source]);
const spot = async (place: string) => {
  const p = await db.one<{ x: string; y: string }>(
    `select round(extensions.st_x(location::extensions.geometry)::numeric, 5) as x, round(extensions.st_y(location::extensions.geometry)::numeric, 5) as y
       from public.places where id = $1`, [place]);
  return [Number(p.x), Number(p.y)];
};
/** A live place only the page source names. */
const pagePlace = () => db.placeFrom(db.world.page, "Fix Test Bar (fixture)", "drinks", -1.28, 36.8);
const report = async (table: "places" | "events", id: string) =>
  (await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, $2, $3, 'spam') returning id`,
    [db.world.users.curator2, table, id])).id;
const hideByReport = async (table: "places" | "events", id: string) => {
  const reportId = await report(table, id);
  return db.act("moderator", "report.decide", { reportId, seen: await db.seen(reportId), action: "hide", reason: "Fixture hide" });
};
const listing = (table: "places" | "events", id: string, to: string) =>
  db.act("curator", "listing.status", { table, id, status: to, reason: "Fixture decision" });
/** One place and one event, each only from the page source, which is then paused. */
async function switchedOff(): Promise<{ places: string; events: string }> {
  const places = await pagePlace();
  await eventFromPage();
  await pause(db.world.page);
  return { places, events: db.world.event };
}
const TABLES = ["places", "events"] as const;

describe("fix 1: a decision to hide made during a pause is not undone by the switch", () => {
  for (const table of TABLES) {
    it(`${table}: a report decided "hide" stays hidden when the source comes back`, async () => {
      const ids = await switchedOff();
      expectOk(await hideByReport(table, ids[table]));
      await resume(db.world.page);
      expect(await status(table, ids[table])).toBe("hidden");
    });

    it(`${table}: staff can record a hide on a listing only the switch hid`, async () => {
      const ids = await switchedOff();
      expectOk(await listing(table, ids[table], "hidden"));
      await resume(db.world.page);
      expect(await status(table, ids[table])).toBe("hidden");
      expect((await listing(table, ids[table], "hidden")).ok).toBe(false);
    });

    it(`${table}: set live during the pause, then hidden, stays hidden`, async () => {
      const ids = await switchedOff();
      expectOk(await listing(table, ids[table], "live"));
      expectOk(await listing(table, ids[table], "hidden"));
      await resume(db.world.page);
      expect(await status(table, ids[table])).toBe("hidden");
    });
  }

  it("a vendor place a moderator hid during the pause stays hidden too", async () => {
    await pause(db.world.vendor);
    expectOk(await hideByReport("places", db.world.place));
    await resume(db.world.vendor);
    expect(await status("places", db.world.place)).toBe("hidden");
  });
});

describe("fix 2: a listing is not put live while its only source is off", () => {
  for (const table of TABLES) {
    it(`${table}: staff set live keeps it hidden until the source is back`, async () => {
      const ids = await switchedOff();
      const r = expectOk(await listing(table, ids[table], "live"));
      expect(r.listing_status).toBe("hidden");
      expect(await status(table, ids[table])).toBe("hidden");
      await resume(db.world.page);
      expect(await status(table, ids[table])).toBe("live");
    });

    it(`${table}: a rejected takedown does not put it live`, async () => {
      const places = await pagePlace();
      await eventFromPage();
      const id = table === "places" ? places : db.world.event;
      const t = (await db.one<{ id: string }>(`insert into public.takedown_requests (channel, scope, legal_notice, due_at) values ('email', 'item', false, now()) returning id`)).id;
      expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table, id }] }));
      expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
      await pause(db.world.page);
      expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: "A real listing" }));
      expect(await status(table, id)).toBe("hidden");
      await resume(db.world.page);
      expect(await status(table, id)).toBe("live");
    });
  }

  it("places: an undone merge does not put the split place live", async () => {
    const split = await pagePlace();
    const m = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: split, reason: "Same venue" }));
    await pause(db.world.page);
    expectOk(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: "Two venues" }));
    expect(await status("places", split)).toBe("hidden");
    await resume(db.world.page);
    expect(await status("places", split)).toBe("live");
  });

  it("events: an undone merge does not put the split event live", async () => {
    await eventFromPage();
    const kept = (await db.one<{ id: string }>(
      `insert into public.events (title, category, starts_at, place_id, listing_status, label, status, city_id)
       select title || ' (kept)', category, starts_at, place_id, 'live', label, status, city_id from public.events where id = $1 returning id`,
      [db.world.event])).id;
    const m = expectOk(await db.act("curator", "merge.create", { kind: "event", keptId: kept, mergedId: db.world.event, reason: "Same night" }));
    await pause(db.world.page);
    expectOk(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: "Two nights" }));
    expect(await status("events", db.world.event)).toBe("hidden");
    await resume(db.world.page);
    expect(await status("events", db.world.event)).toBe("live");
  });

  it("places: losing the live source's name value hides a place left with a paused source only", async () => {
    const place = await pagePlace();
    await nameFrom(place, await osmId());
    await pause(db.world.page);
    expect(await status("places", place)).toBe("live");
    await lose(place, await osmId());
    expect(await status("places", place)).toBe("hidden");
    await resume(db.world.page);
    expect(await status("places", place)).toBe("live");
  });
});

describe("a purged place does not come back when another source is switched on", () => {
  /** A live place only the page source names, chosen by a plan the member is in. */
  async function chosenPlace(): Promise<string> {
    const place = await pagePlace();
    const plan = (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'voting') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
    const pitch = (await db.one<{ id: string }>(`insert into public.pitches (plan_id, place_id, pitched_by, status) values ($1, $2, $3, 'active') returning id`,
      [plan, place, db.world.users.member])).id;
    await db.q(`update public.plans set decided_pitch_id = $2, status = 'locked' where id = $1`, [plan, pitch]);
    return place;
  }
  const seen = async (place: string) => (await db.asUser("member", `select 1 from public.places where id = $1`, [place])).length;
  const purge = () => db.act("founder", "source.purge", { sourceId: db.world.page, reason: "Fixture notice" }).then(expectOk);
  async function switchAnother(): Promise<void> {
    await pause(await osmId());
    await resume(await osmId());
  }
  async function staysGone(place: string): Promise<void> {
    expect(await status("places", place)).toBe("hidden");
    expect(await seen(place)).toBe(0);
    await switchAnother();
    expect(await status("places", place)).toBe("hidden");
    expect(await seen(place)).toBe(0);
  }

  it("places: a purge of a running source", async () => {
    const place = await chosenPlace();
    await purge();
    await staysGone(place);
  });

  it("places: a purge of a source that was already paused", async () => {
    const place = await chosenPlace();
    await pause(db.world.page);
    expect(await seen(place)).toBe(1);
    await purge();
    await staysGone(place);
  });

  it("places: a paused source's name value is deleted", async () => {
    const place = await chosenPlace();
    await pause(db.world.page);
    await lose(place, db.world.page);
    await staysGone(place);
  });
});

describe("a place with no name left stays gone, for our own scrapers and vendors too", () => {
  async function switchAnother(): Promise<void> {
    await pause(await osmId());
    await resume(await osmId());
  }
  /** One of our own scrapers, running, with Kenya on. */
  async function ownScraper(): Promise<string> {
    const own = (await db.one<{ id: string }>(
      `insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
       values ('own.web.fixgone', 'own', 'Test own web pages', 'https://web.example.test/gone', 'own_collected', 4, true, '{}') returning id`)).id;
    await db.q(`insert into public.own_sources (source_id, platform, kinds, credit_label) values ($1, 'web', '{places}', 'Test web pages')`, [own]);
    expectOk(await db.act("founder", "source.update", { sourceId: own, changes: { market_switches: { KE: true } }, reason: "Kenya on for the made-up test" }));
    await resume(own);
    return own;
  }
  async function staysGone(place: string): Promise<void> {
    expect(await status("places", place)).toBe("hidden");
    await switchAnother();
    expect(await status("places", place)).toBe("hidden");
    expect((await db.asUser("member", `select 1 from public.places where id = $1`, [place])).length).toBe(0);
  }

  it("an own scraper's place taken down while the scraper is paused", async () => {
    const own = await ownScraper();
    const place = await db.placeFrom(own, "Gone Test Bar (fixture)", "drinks", -1.28, 36.8);
    await db.q(`update public.places set city_id = $2 where id = $1`, [place, db.world.nairobi]);
    await pause(own);
    await db.q(`select private.own_item_takedown($1, 'place', $2)`, [own, place]);
    expect((await db.q(`select 1 from public.place_field_values where place_id = $1 and field = 'name'`, [place])).length).toBe(0);
    await staysGone(place);
  });

  it("a paused vendor's values for one place are deleted", async () => {
    await pause(db.world.vendor);
    await lose(db.world.place, db.world.vendor);
    await staysGone(db.world.place);
  });

  it("a purged place is not open to a plan that never chose it", async () => {
    const place = await pagePlace();
    const plan = async () => (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'voting') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
    const chose = await plan();
    const other = await plan();
    const pitch = (await db.one<{ id: string }>(`insert into public.pitches (plan_id, place_id, pitched_by, status) values ($1, $2, $3, 'active') returning id`,
      [chose, place, db.world.users.member])).id;
    await db.q(`update public.plans set decided_pitch_id = $2, status = 'locked' where id = $1`, [chose, pitch]);
    const open = async (p: string) => (await db.one<{ o: boolean }>(`select private.place_open_to_plan($1, $2) as o`, [place, p])).o;
    await pause(db.world.page);
    expect(await open(other)).toBe(false);
    expectOk(await db.act("founder", "source.purge", { sourceId: db.world.page, reason: "Fixture notice" }));
    expect(await status("places", place)).toBe("hidden");
    expect(await open(other)).toBe(false);
    expect(await open(chose)).toBe(true);
  });

  it("a vendor purge does not strand a place another paused source names and places on the map", async () => {
    await nameFrom(db.world.place, db.world.page);
    await spotFrom(db.world.place, db.world.page);
    await pause(db.world.page);
    await pause(db.world.vendor);
    expectOk(await db.act("founder", "source.purge", { sourceId: db.world.vendor, reason: "Fixture notice" }));
    expect(await status("places", db.world.place)).toBe("hidden");
    await resume(db.world.page);
    expect(await status("places", db.world.place)).toBe("live");
    expect(await spot(db.world.place)).toEqual([36.81, -1.29]);
  });

  // A purge replaces the source's map point with the middle of the city (review pl2-pu2-c2, finding 1).
  const purge = (source: string) => db.act("founder", "source.purge", { sourceId: source, reason: "Fixture notice" }).then(expectOk);
  const pinned = async (place: string) =>
    JSON.stringify(await db.asUser("member", `select public.places_pins(36.5, -1.6, 37.3, -1.0) as p`)).includes(place);
  async function offTheMap(place: string): Promise<void> {
    expect(await status("places", place)).toBe("hidden");
    expect(await pinned(place)).toBe(false);
  }

  for (const [order, before] of [
    ["the page source was paused first", ["page", "vendor"]],
    ["the vendor was paused first", ["vendor", "page"]],
    ["the vendor was still running", ["page"]],
  ] as const) {
    it(`a purged place stays off the map when a source with no map point is back: ${order}`, async () => {
      await nameFrom(db.world.place, db.world.page);
      for (const s of before) await pause(db.world[s]);
      await purge(db.world.vendor);
      await offTheMap(db.world.place);
      await resume(db.world.page);
      await offTheMap(db.world.place);
    });
  }

  it("the same when the purged source is one of our own scrapers", async () => {
    const own = await ownScraper();
    const place = await db.placeFrom(own, "Gone Test Bar (fixture)", "drinks", -1.28, 36.8);
    await db.q(`update public.places set city_id = $2 where id = $1`, [place, db.world.nairobi]);
    await nameFrom(place, db.world.page);
    await pause(db.world.page);
    await pause(own);
    await purge(own);
    await resume(db.world.page);
    await offTheMap(place);
  });

  it("the same when the purged source gave only the map point", async () => {
    const place = await pagePlace();
    await db.q(`update public.places set city_id = $2 where id = $1`, [place, db.world.nairobi]);
    await db.q(`delete from public.place_field_values where place_id = $1 and field = 'location'`, [place]);
    await spotFrom(place, db.world.vendor);
    await pause(db.world.page);
    await purge(db.world.vendor);
    await resume(db.world.page);
    await offTheMap(place);
  });

  it("the same when the vendor's market was switched off and on around the purge", async () => {
    const market = (on: boolean) => db.q(
      `insert into public.app_config (scope, key, value) values ('country:KE', 'vendor_sources', to_jsonb($1::boolean))
       on conflict (scope, key) do update set value = excluded.value`, [on]);
    await market(true);
    await db.q(`update public.places set city_id = $2 where id = $1`, [db.world.place, db.world.nairobi]);
    await nameFrom(db.world.place, db.world.page);
    await pause(db.world.page);
    await market(false);
    expect(await status("places", db.world.place)).toBe("hidden");
    await purge(db.world.vendor);
    // Only B27's list has it: the market switch hid it, not a source's own switch.
    expect((await db.q(`select 1 from private.source_switched_off_places where place_id = $1`, [db.world.place])).length).toBe(0);
    await resume(db.world.page);
    await offTheMap(db.world.place);
    await market(true);
    await offTheMap(db.world.place);
  });

  it("a running source that adds only a name does not put it on the map; its map point does", async () => {
    await nameFrom(db.world.place, db.world.page);
    await pause(db.world.page);
    await purge(db.world.vendor);
    await nameFrom(db.world.place, await osmId());
    await offTheMap(db.world.place);
    await spotFrom(db.world.place, await osmId());
    await db.q(`select private.recompute_place_fields($1, '{}', false)`, [db.world.place]);
    expect(await status("places", db.world.place)).toBe("live");
    expect(await spot(db.world.place)).toEqual([36.81, -1.29]);
    expect(await pinned(db.world.place)).toBe(true);
  });

  // The plan page builds its Directions button from the point a member reads (review pl2-pu2-lastchk, finding 1).
  for (const [order, first, second] of [
    ["the page was paused first", "page", "vendor"],
    ["the vendor was paused first", "vendor", "page"],
  ] as const) it(`a plan that chose a purged place does not send its members to the middle of the city; a real map point brings it back: ${order}`, async () => {
    const place = db.world.place;
    await nameFrom(place, db.world.page);
    const plan = (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'voting') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
    await db.q(`insert into public.pitches (plan_id, place_id, pitched_by, status) values ($1, $2, $3, 'active')`, [plan, place, db.world.users.member]);
    await db.q(`update public.plans set decided_pitch_id = (select id from public.pitches where plan_id = $1), status = 'locked' where id = $1`, [plan]);
    const read = () => db.asUser<{ id: string }>("member", `select id from public.places where id = $1`, [place]);
    const real = await spot(place);
    await pause(db.world[first]);
    await pause(db.world[second]);
    expect(await status("places", place)).toBe("hidden");
    // Only switched off, by the page's switch: the plan keeps the place. (B27's list for vendors never kept one.)
    if (second === "page") expect(await read()).toHaveLength(1);
    expect(await spot(place)).toEqual(real);
    await purge(db.world.vendor);
    expect(await spot(place)).not.toEqual(real);
    expect(await read()).toHaveLength(0);
    await resume(db.world.page);
    expect(await status("places", place)).toBe("hidden");
    expect(await read()).toHaveLength(0);
    await spotFrom(place, db.world.page);
    await db.q(`select private.recompute_place_fields($1, '{}', false)`, [place]);
    expect(await read()).toHaveLength(1);
    expect(await spot(place)).toEqual([36.81, -1.29]);
  });

  it("a map point alone does not show a place that no source names any more", async () => {
    await pause(db.world.vendor);
    await lose(db.world.place, db.world.vendor);
    await spotFrom(db.world.place, await osmId());
    await offTheMap(db.world.place);
  });
});

describe("fix 4: before a plan is decided, members see a switched-off place as no longer listed", () => {
  it("an active pitch alone does not keep it; the winning pitch does", async () => {
    const place = await pagePlace();
    const plan = (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'voting') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
    const pitch = (await db.one<{ id: string }>(`insert into public.pitches (plan_id, place_id, pitched_by, status) values ($1, $2, $3, 'active') returning id`,
      [plan, place, db.world.users.member])).id;
    await pause(db.world.page);
    const seen = async () => (await db.asUser("member", `select 1 from public.places where id = $1`, [place])).length;
    const open = async () => (await db.one<{ o: boolean }>(`select private.place_open_to_plan($1, $2) as o`, [place, plan])).o;
    expect(await seen()).toBe(0);
    expect(await open()).toBe(false);
    await db.q(`update public.plans set decided_pitch_id = $2, status = 'locked' where id = $1`, [plan, pitch]);
    expect(await seen()).toBe(1);
    expect(await open()).toBe(true);
  });
});

describe("fix 5: a place a running source names is shown", () => {
  it("a vendor and a site both named it; only the vendor comes back", async () => {
    await nameFrom(db.world.place, db.world.page);
    await pause(db.world.vendor);
    await pause(db.world.page);
    expect(await status("places", db.world.place)).toBe("hidden");
    await resume(db.world.vendor);
    expect(await status("places", db.world.place)).toBe("live");
  });

  it("a running source starts to name a place the switch hid", async () => {
    const place = await pagePlace();
    await pause(db.world.page);
    await nameFrom(place, await osmId());
    expect(await status("places", place)).toBe("live");
  });

  it("a live place merged into a switched-off one leaves the venue listed", async () => {
    const off = await pagePlace();
    await pause(db.world.page);
    const live = await db.placeFrom(await osmId(), "Fix Test Bar (fixture)", "drinks", -1.28, 36.8);
    expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: off, mergedId: live, reason: "Same venue" }));
    expect(await status("places", off)).toBe("live");
  });

  it("an open source and one of our own scrapers both named it; the open one comes back", async () => {
    const own = (await db.one<{ id: string }>(
      `insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
       values ('own.web.fixtest', 'own', 'Test own web pages', 'https://web.example.test/fix', 'own_collected', 4, true, '{}') returning id`)).id;
    await db.q(`insert into public.own_sources (source_id, platform, kinds, credit_label) values ($1, 'web', '{places}', 'Test web pages')`, [own]);
    expectOk(await db.act("founder", "source.update", { sourceId: own, changes: { market_switches: { KE: true } }, reason: "Kenya on for the made-up test" }));
    await resume(own);
    const place = await pagePlace();
    await db.q(`update public.places set city_id = $2 where id = $1`, [place, db.world.nairobi]);
    await nameFrom(place, own);
    await pause(db.world.page);
    await pause(own);
    expect(await status("places", place)).toBe("hidden");
    await resume(db.world.page);
    expect(await status("places", place)).toBe("live");
  });
});
