/**
 * Builds the load-test data in a tonightly_b25_* database: the fixture world, plus open-data places
 * copied (read only) from the shared database's Overture import, plus made-up events at those
 * places. Used by bench/bench.ts for the p95 check (plan/04 B25: 10,000 places and 5,000 events).
 *
 *   RANKING_DB_NAME=tonightly_b25_scale bash scripts/db-create.sh --fresh
 *   RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_scale \
 *     npx tsx scripts/load-scale.ts --places 10000 --events 5000
 *
 * The shared database is opened read-only. Place names and addresses there are public business
 * listings from Overture Maps (CDLA-Permissive-2.0); they stay in the database and are not written
 * to git. Events are invented.
 */
import pg from "pg";
import { connect } from "./db.js";
import { loadFixtures } from "./load-fixtures.js";

const arg = (name: string, d: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : d;
};
const PLACES = arg("places", 10_000);
const EVENTS = arg("events", 5_000);
const AT = new Date("2027-02-05T16:00:00Z");

async function main() {
  const db = await connect();
  const shared = new pg.Client({
    connectionString: process.env.SHARED_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres",
    options: "-c default_transaction_read_only=on",
    application_name: "b25-scale-reader",
  });
  await shared.connect();
  try {
    const fx = (await db.query<{ n: number }>("select count(*)::int as n from public.users where first_name = 'Amani'")).rows[0]!.n;
    if (fx === 0) console.log("fixtures", JSON.stringify(await loadFixtures(db)));

    const have = (await db.query<{ n: number }>("select count(*)::int as n from public.places where source_ids ? 'overture'")).rows[0]!.n;
    const want = Math.max(0, PLACES - have);
    let copied = 0;
    if (want > 0) {
      const t0 = Date.now();
      // Food, drinks and nightlife first (what people search for), then the rest; a fixed order.
      const rows = (await shared.query(
        `select name, category, subcategory, extensions.st_astext(location::extensions.geometry) as wkt, address, locality, country,
                website, confidence, source_ids
           from public.places
          where listing_status = 'live' and source_ids ? 'overture'
          order by (category in ('food', 'drinks', 'nightlife')) desc, md5(id::text)
          limit $1`, [want])).rows;
      for (let i = 0; i < rows.length; i += 1000) {
        const chunk = rows.slice(i, i + 1000);
        await db.query("begin");
        await db.query("select set_config('tonightly.source', 'overture', true)");
        await db.query(
          `insert into public.places (name, category, subcategory, location, address, locality, country, website, confidence, source_ids, listing_status, status, first_seen, last_seen)
           select x.name, x.category, x.subcategory, extensions.st_geogfromtext(x.wkt), x.address, x.locality, x.country, x.website,
                  x.confidence, x.source_ids, 'live', 'open', $2::timestamptz - interval '200 days', $2::timestamptz - interval '20 days'
             from jsonb_to_recordset($1::jsonb) as x(name text, category text, subcategory text, wkt text, address text, locality text,
                                                       country text, website text, confidence real, source_ids jsonb)
           on conflict do nothing`,
          [JSON.stringify(chunk), AT.toISOString()]);
        await db.query("commit");
        copied += chunk.length;
      }
      console.log(`copied ${copied} open-data places in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }

    const evHave = (await db.query<{ n: number }>("select count(*)::int as n from public.events where organiser_name = 'Load test (invented)'")).rows[0]!.n;
    const evWant = Math.max(0, EVENTS - evHave);
    if (evWant > 0) {
      const t0 = Date.now();
      await db.query("begin");
      await db.query(
        `with venues as (
           select id, row_number() over (order by md5(id::text)) as rn, count(*) over () as n
             from public.places where listing_status = 'live' and category in ('food', 'drinks', 'nightlife', 'culture', 'events', 'business', 'hospitality')
         ),
         kinds(k, cat, sub, title) as (values
           (0, 'nightlife', 'live-music', 'Live music night'), (1, 'nightlife', 'club', 'Amapiano night'),
           (2, 'drinks', 'bar', 'Quiz night'), (3, 'culture', 'theatre', 'Theatre evening'), (4, 'events', 'concert', 'Concert'),
           (5, 'business', 'meetup', 'Founders meetup'), (6, 'food', 'pop-up', 'Supper club'), (7, 'nightlife', 'comedy', 'Stand-up night'),
           (8, 'family', 'kids', 'Family fun day'), (9, 'culture', 'art', 'Gallery opening'))
         insert into public.events (title, category, subcategories, place_id, city_id, starts_at, ends_at, price_from_minor, currency,
                                    organiser_name, age_limit, status, listing_status, label, confidence, description, first_seen, last_checked)
         select kinds.title || ' #' || g, kinds.cat, array[kinds.sub], v.id, (select id from public.cities where slug = 'nairobi'),
                $2::timestamptz + make_interval(hours => (g * 7) % (24 * 60)) - interval '6 hours',
                $2::timestamptz + make_interval(hours => (g * 7) % (24 * 60)) - interval '3 hours',
                case when g % 4 = 0 then 0 else 50000 * (1 + g % 10) end, 'KES', 'Load test (invented)',
                case when g % 11 = 0 then 18 end,
                case when g % 37 = 0 then 'cancelled' when g % 23 = 0 then 'sold_out' else 'scheduled' end,
                'live', case g % 3 when 0 then 'verified' when 1 then 'found' else 'unconfirmed' end,
                0.6 + (g % 40) / 100.0, 'An invented event for the load test, number ' || g || '.',
                $2::timestamptz - make_interval(days => g % 20), $2::timestamptz - make_interval(hours => g % 96)
           from generate_series(1, $1::int) g
           join kinds on kinds.k = g % 10
           join venues v on v.rn = 1 + (g * 7919) % v.n`,
        [evWant, AT.toISOString()]);
      await db.query("commit");
      console.log(`made ${evWant} events in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
    await db.query("select ranking.refresh_dirty(100000)");
    await db.query("select ranking.refresh_momentum($1)", [AT.toISOString()]);
    await db.query("analyze");
    const c = (await db.query("select (select count(*) from public.places where listing_status = 'live') as places, (select count(*) from public.events where listing_status = 'live') as events, (select count(*) from ranking.place_docs) as place_docs, (select count(*) from ranking.event_docs) as event_docs")).rows[0];
    console.log(JSON.stringify(c));
  } finally {
    await shared.end();
    await db.end();
  }
}

await main();
