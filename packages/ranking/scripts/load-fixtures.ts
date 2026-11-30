/**
 * Loads B33's made-up Nairobi (@tonightly/fixtures) into this workstream's own database,
 * tonightly_b25, in B08's real column names. Idempotent: it clears the rows it loaded before
 * (fixture IDs only) and loads them again. Never run it against the shared database.
 *
 *   pnpm --filter @tonightly/ranking db:fixtures
 *
 * The fixtures were written before B08 (their SQL targets a shadow schema), so this file maps
 * names: fixture sources to B08 source types, privacy words ("public" → "everyone"), weekday
 * names to numbers, taste maps to category weights and top tags. Everything is invented data.
 */
import { buildWorld } from "@tonightly/fixtures";
import { connect } from "./db.js";

type Row = Record<string, unknown>;
type Db = Awaited<ReturnType<typeof connect>>;

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SOURCE_TYPE: Record<string, string> = {
  fixture: "staff",
  vendor: "vendor",
  open_data: "dataset",
  venue_claim: "venue",
  public_page: "site",
  partner: "partner",
  form: "form",
};
const TAG_GROUP: Record<string, string> = {
  vibe: "vibe",
  safety: "safety",
  diet: "diet",
  time: "time",
  group: "company",
  access: "access",
  cross: "other",
};
const CATEGORIES = new Set(["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways"]);

/** Insert rows through jsonb_to_recordset. `cols` maps column → SQL type; `expr` overrides the select expression. */
async function load(db: Db, table: string, rows: Row[], cols: Record<string, string>, expr: Record<string, string> = {}, conflict = ""): Promise<number> {
  if (rows.length === 0) return 0;
  const names = Object.keys(cols);
  const recordDef = names.map((c) => `"${c}" ${cols[c]}`).join(", ");
  const select = names.map((c) => expr[c] ?? `x."${c}"`).join(", ");
  let total = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => Object.fromEntries(names.map((c) => [c, r[c] ?? null])));
    const res = await db.query(
      `insert into ${table} (${names.map((c) => `"${c}"`).join(", ")})
       select ${select} from jsonb_to_recordset($1::jsonb) as x(${recordDef}) ${conflict}`,
      [JSON.stringify(chunk)],
    );
    total += res.rowCount ?? 0;
  }
  return total;
}

const point = (l: { lat: number; lng: number } | null | undefined) => (l ? `SRID=4326;POINT(${l.lng} ${l.lat})` : null);
const range = (w: { start: string; end: string } | null | undefined) => (w ? `[${w.start},${w.end})` : null);

export async function loadFixtures(db: Db, opts: { anchor?: Date } = {}): Promise<Record<string, number>> {
  const world = buildWorld(opts.anchor ? { anchor: opts.anchor } : {});
  const t = world.tables;
  const counts: Record<string, number> = {};

  await db.query("begin");
  try {
    await db.query("select set_config('tonightly.source', 'staff', true)");
    await clear(db, world);

    // Reference: the city and areas exist (B08 seed); map fixture IDs onto them.
    const city = (await db.query("select id from public.cities where slug = 'nairobi'")).rows[0]?.id as string;
    const cityOf = () => city;
    const fixtureAreas = t.areas;
    for (const a of fixtureAreas) {
      await db.query(
        `insert into public.areas (city_id, slug, name, polygon)
         values ($1, $2, $3, extensions.st_multi(extensions.st_geomfromgeojson($4))::extensions.geography)
         on conflict (city_id, slug) do update set polygon = coalesce(public.areas.polygon, excluded.polygon)`,
        [city, a.slug, a.name, JSON.stringify({ type: "Polygon", coordinates: [a.polygon] })],
      );
    }
    const areaRows = (await db.query("select id, slug from public.areas where city_id = $1", [city])).rows as { id: string; slug: string }[];
    const areaBySlug = new Map(areaRows.map((r) => [r.slug, r.id]));
    const areaMap = new Map(fixtureAreas.map((a) => [a.id, areaBySlug.get(a.slug)!]));
    const area = (id: string | null | undefined) => (id ? (areaMap.get(id) ?? null) : null);

    // Tags: reuse B08's by slug, add the rest.
    await load(db, "public.tags", t.tags.map((x) => ({ id: x.id, slug: x.slug, label: x.slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), tag_group: TAG_GROUP[x.group] ?? "other", status: "shared" })),
      { id: "uuid", slug: "text", label: "text", tag_group: "text", status: "text" }, {}, "on conflict (slug) do update set tag_group = case when excluded.tag_group = 'diet' then 'diet' else public.tags.tag_group end");
    const tagRows = (await db.query("select id, slug from public.tags")).rows as { id: string; slug: string }[];
    const tagBySlug = new Map(tagRows.map((r) => [r.slug, r.id]));
    const tagMap = new Map(t.tags.map((x) => [x.id, tagBySlug.get(x.slug)!]));

    counts.sources = await load(db, "public.sources", t.sources.map((s, i) => ({
      id: s.id, key: `fx-${i}-${s.type.replace(/_/g, "-")}`, type: SOURCE_TYPE[s.type] ?? "site", name: s.name,
      url_or_handle: s.url_or_handle, risk_tier: s.risk_tier, reliability: s.reliability_score, licence_class: s.licence_class,
      opted_out: s.opt_out, paused: s.paused, market_switches: s.market_switches,
    })), { id: "uuid", key: "text", type: "text", name: "text", url_or_handle: "text", risk_tier: "smallint", reliability: "real", licence_class: "text", opted_out: "boolean", paused: "boolean", market_switches: "jsonb" });

    counts.places = await load(db, "public.places", t.places.map((p) => ({
      ...p, location: point(p.location), area_id: area(p.area_id), city_id: cityOf(), locality: p.area,
      whatsapp: p.whatsapp_number, instagram: p.instagram_handle,
    })), {
      id: "uuid", name: "text", category: "text", subcategory: "text", location: "text", address: "text", locality: "text",
      country: "text", phone: "text", website: "text", hours: "jsonb", price_band: "smallint", status: "text", city_id: "uuid",
      area_id: "uuid", whatsapp: "text", instagram: "text", opens_on: "date", price_per_head_minor: "bigint", currency: "text",
      booking_method: "text", group_capacity: "integer", age_limit: "smallint", description: "text", listing_status: "text",
      confidence: "real", last_verified: "timestamptz", first_seen: "timestamptz", last_seen: "timestamptz",
    }, { location: "extensions.st_geogfromtext(x.location)", country: "'KE'" });

    counts.place_tags = await load(db, "public.place_tags", t.place_tags.map((x) => ({ ...x, tag_id: tagMap.get(x.tag_id) })),
      { place_id: "uuid", tag_id: "uuid", weight: "real", origin: "text", count: "integer" }, {}, "on conflict do nothing");
    counts.menus = await load(db, "public.menus", t.menus as unknown as Row[],
      { id: "uuid", place_id: "uuid", source: "text", fetched_at: "timestamptz", page_hash: "text", confirmed_by_venue_at: "timestamptz" });
    counts.menu_items = await load(db, "public.menu_items", t.menu_items.map((i) => ({ ...i, allergens: i.allergens_confirmed ? i.allergens : [] })),
      { id: "uuid", menu_id: "uuid", name: "text", section: "text", price_minor: "bigint", diet_labels: "jsonb", allergens: "jsonb", allergens_confirmed: "boolean" },
      { diet_labels: "array(select jsonb_array_elements_text(x.diet_labels::jsonb))", allergens: "array(select jsonb_array_elements_text(x.allergens::jsonb))" });
    // jsonb_to_recordset reads arrays as JSON text; the overrides above unpack them.
    const vendorSource = t.sources.find((s) => s.type === "vendor")!.id;
    counts.place_ratings_external = await load(db, "public.place_ratings_external", t.place_ratings_external.map((r) => ({
      id: r.id, place_id: r.place_id, source_id: vendorSource, rating: r.rating, rating_count: r.count, as_of: r.as_of,
    })), { id: "uuid", place_id: "uuid", source_id: "uuid", rating: "numeric", rating_count: "integer", as_of: "date" }, {}, "on conflict do nothing");
    counts.place_stats = await load(db, "public.place_stats", t.place_stats.map((s) => ({ ...s, reply_median_min: s.reply_time_median_min })),
      { place_id: "uuid", tonightly_rating: "numeric", save_count: "integer", plan_wins: "integer", reply_median_min: "real", confirm_rate: "real", bookability: "real" });
    counts.deals = await load(db, "public.deals", t.deals.map((d) => ({
      id: d.id, place_id: d.place_id, title: d.terms.slice(0, 60), terms: d.terms, days: d.days.map((w) => WEEKDAYS.indexOf(w)),
      valid_from: d.valid_from, valid_to: d.valid_to, source_id: d.source_id, is_offer_label: d.labelled_as_offer, listing_status: "live",
    })), { id: "uuid", place_id: "uuid", title: "text", terms: "text", days: "jsonb", valid_from: "date", valid_to: "date", source_id: "uuid", is_offer_label: "boolean", listing_status: "text" },
      { days: "array(select jsonb_array_elements_text(x.days)::smallint)" });

    counts.event_series = await load(db, "public.event_series", t.event_series.map((s) => ({ ...s, city_id: cityOf(), organiser_name: s.organiser })),
      { id: "uuid", city_id: "uuid", title: "text", organiser_name: "text", usual_month: "smallint", usual_place_id: "uuid", recurrence_rule: "text" });
    counts.events = await load(db, "public.events", t.events.map((e) => ({
      ...e, city_id: cityOf(), organiser_name: e.organiser, venue_location: e.place_id ? null : point(e.location),
      venue_text: e.place_id ? e.venue_text : (e.venue_text ?? "Venue to be announced"),
    })), {
      id: "uuid", series_id: "uuid", title: "text", category: "text", subcategories: "jsonb", place_id: "uuid", venue_text: "text",
      venue_location: "text", city_id: "uuid", starts_at: "timestamptz", ends_at: "timestamptz", time_zone: "text", price_tiers: "jsonb",
      price_from_minor: "bigint", currency: "text", ticket_url: "text", affiliate_tag: "text", organiser_name: "text", performers: "jsonb",
      age_limit: "smallint", dress_code: "text", status: "text", listing_status: "text", label: "text", confidence: "real",
      description: "text", first_seen: "timestamptz", last_checked: "timestamptz",
    }, {
      subcategories: "array(select jsonb_array_elements_text(x.subcategories))",
      performers: "array(select jsonb_array_elements_text(x.performers))",
      venue_location: "extensions.st_geogfromtext(x.venue_location)",
      category: "case when x.category = 'other' then 'events' else x.category end",
    });
    counts.event_sources = await load(db, "public.event_sources", t.event_sources.map((s) => ({ ...s, poster_url: s.poster_link })),
      { id: "uuid", event_id: "uuid", source_id: "uuid", url: "text", first_seen: "timestamptz", last_checked: "timestamptz", evidence: "jsonb", confidence: "real", poster_url: "text" },
      {}, "on conflict do nothing");

    // People. Phones stay out: the fixture numbers are fake, but this database does not need them.
    await load(db, "auth.users", t.users.map((u) => ({ id: u.id })), { id: "uuid" }, {}, "on conflict do nothing");
    counts.users = await load(db, "public.users", t.users.map((u) => ({
      ...u, status: u.status === "deleted" ? "deletion_pending" : u.status, city_id: cityOf(),
    })), { id: "uuid", kind: "text", first_name: "text", city_id: "uuid", declared_18_plus: "boolean", language: "text", trust_score: "real", status: "text" });
    const audience = (v: string) => (v === "public" ? "everyone" : v === "crews" ? "friends" : v);
    counts.user_profiles = await load(db, "public.user_profiles", t.user_profiles.map((p) => ({
      ...p, home_area_id: area(p.home_area_id), persona: p.persona === "founder_or_executive" ? "founder_exec" : p.persona,
      privacy: { visits: audience(p.privacy.visits), takes: audience(p.privacy.takes), plans: audience(p.privacy.plans), hide_from_search: p.privacy.hide_from_search },
    })), { user_id: "uuid", bio: "text", favourite_cuisine: "text", home_area_id: "uuid", persona: "text", privacy: "jsonb" });
    counts.user_sensitive = await load(db, "public.user_sensitive", t.user_sensitive.map((s) => ({
      ...s, usual_start_areas: s.usual_start_area_ids.map(area).filter(Boolean), usual_spend_minor: s.usual_spend_per_head_minor, currency: "KES",
    })), { user_id: "uuid", allergies: "jsonb", intolerances: "jsonb", diet: "jsonb", faith_rules: "jsonb", date_of_birth: "date", usual_start_areas: "jsonb", usual_spend_minor: "bigint", currency: "text" }, {
      allergies: "array(select jsonb_array_elements_text(x.allergies))", intolerances: "array(select jsonb_array_elements_text(x.intolerances))",
      diet: "array(select jsonb_array_elements_text(x.diet))", faith_rules: "array(select jsonb_array_elements_text(x.faith_rules))",
      usual_start_areas: "array(select jsonb_array_elements_text(x.usual_start_areas)::uuid)",
    });
    counts.taste_profiles = await load(db, "public.taste_profiles", t.taste_profiles.map((p) => {
      const entries = Object.entries(p.taste).sort((a, b) => b[1] - a[1]);
      return {
        user_id: p.user_id,
        category_weights: Object.fromEntries(entries.filter(([k]) => CATEGORIES.has(k))),
        top_tags: [...new Set([...entries.filter(([k]) => !CATEGORIES.has(k)).map(([k]) => k), ...p.top_tags])],
        source: p.source, personalisation: p.personalisation_on,
      };
    }), { user_id: "uuid", category_weights: "jsonb", top_tags: "jsonb", source: "text", personalisation: "boolean" },
      { top_tags: "array(select jsonb_array_elements_text(x.top_tags))" });
    counts.follows = await load(db, "public.follows", t.follows as unknown as Row[], { follower_id: "uuid", followed_id: "uuid" }, {}, "on conflict do nothing");

    counts.crews = await load(db, "public.crews", t.crews.map((c) => ({ ...c, city_id: cityOf() })), { id: "uuid", name: "text", created_by: "uuid", city_id: "uuid", repeat_rule: "text" });
    counts.crew_members = await load(db, "public.crew_members", t.crew_members.map((m) => ({ ...m, role: m.role === "admin" ? "owner" : "member", joined_at: m.joined })),
      { crew_id: "uuid", user_id: "uuid", role: "text", joined_at: "timestamptz", fairness_credit: "real" }, {}, "on conflict do nothing");
    counts.plans = await load(db, "public.plans", t.plans.map((p) => ({
      ...p, city_id: cityOf(), area_id: area(p.area_id), plan_date: p.date, proposed_window: range(p.proposed_window), agreed_window: range(p.agreed_window),
    })), {
      id: "uuid", crew_id: "uuid", organiser_id: "uuid", title: "text", kind: "text", occasion: "text", city_id: "uuid", area_id: "uuid",
      plan_date: "date", proposed_window: "tstzrange", agreed_window: "tstzrange", deadline: "timestamptz", extended: "boolean", status: "text",
    });
    counts.plan_members = await load(db, "public.plan_members", t.plan_members as unknown as Row[],
      { plan_id: "uuid", user_id: "uuid", role: "text", state: "text", joined_via: "text", join_approved: "boolean", answered_at: "timestamptz" },
      {}, "on conflict (plan_id, user_id) do update set state = excluded.state, role = excluded.role");
    counts.plan_private_needs = await load(db, "public.plan_private_needs", t.plan_private_needs.map((n) => ({
      ...n, budget_cap_minor: n.budget_cap_minor, currency: "KES", start_area_id: area(n.start_area_id), start_point: point(n.start_point),
    })), { plan_id: "uuid", user_id: "uuid", budget_cap_minor: "bigint", currency: "text", not_tonight: "jsonb", start_area_id: "uuid", start_point: "text" },
      { not_tonight: "array(select jsonb_array_elements_text(x.not_tonight))", start_point: "extensions.st_geogfromtext(x.start_point)" });
    counts.pitches = await load(db, "public.pitches", t.pitches.map((p) => ({
      id: p.id, plan_id: p.plan_id, place_id: p.target_type === "place" ? p.target_id : null, event_id: p.target_type === "event" ? p.target_id : null,
      pitched_by: p.pitched_by === "tilly" ? null : p.pitched_by, by_tilly: p.pitched_by === "tilly", source: p.source, status: p.status,
    })), { id: "uuid", plan_id: "uuid", place_id: "uuid", event_id: "uuid", pitched_by: "uuid", by_tilly: "boolean", source: "text", status: "text" });
    const plansById = new Map(t.plans.map((p) => [p.id, p]));
    counts.plan_results = await load(db, "public.plan_results", t.plan_results.map((r) => ({
      id: r.id, plan_id: r.plan_id, winning_pitch_id: r.winning_pitch_id, locked_how: "deadline", engine_version: "fixture", weights_version: "fixture",
      created_at: plansById.get(r.plan_id)?.deadline ?? null,
    })), { id: "uuid", plan_id: "uuid", winning_pitch_id: "uuid", locked_how: "text", engine_version: "text", weights_version: "text", created_at: "timestamptz" },
      { created_at: "coalesce(x.created_at, now())" });

    counts.takes = await load(db, "public.takes", t.takes.map((k) => ({
      ...k, place_id: k.target_type === "place" ? k.target_id : null, event_id: k.target_type === "event" ? k.target_id : null,
      body: k.text, created_at: k.posted_at, verification_evidence: {},
    })), {
      id: "uuid", author_id: "uuid", place_id: "uuid", event_id: "uuid", plan_id: "uuid", overall: "numeric", criteria: "jsonb", body: "text",
      language: "text", tags: "jsonb", verification_level: "text", verification_evidence: "jsonb", weight: "real", status: "text",
      is_safety_report: "boolean", created_at: "timestamptz",
    }, { tags: "array(select jsonb_array_elements_text(x.tags))" });
    counts.visits = await load(db, "public.visits", t.visits.map((v) => ({
      ...v, place_id: v.target_type === "place" ? v.target_id : null, event_id: v.target_type === "event" ? v.target_id : null, visit_date: v.date,
      created_at: `${v.date}T18:00:00Z`,
    })), { id: "uuid", user_id: "uuid", place_id: "uuid", event_id: "uuid", plan_id: "uuid", visit_date: "date", evidence: "text", shared: "boolean", created_at: "timestamptz" });
    const anchor = new Date(world.meta.anchor);
    counts.saves = await load(db, "public.saves", t.saves.map((s, i) => ({
      id: s.id, user_id: s.user_id, place_id: s.target_type === "place" ? s.target_id : null, event_id: s.target_type === "event" ? s.target_id : null,
      folder: s.collection, created_at: new Date(anchor.getTime() - ((i % 20) + 1) * 86_400_000).toISOString(),
    })), { id: "uuid", user_id: "uuid", place_id: "uuid", event_id: "uuid", folder: "text", created_at: "timestamptz" }, {}, "on conflict do nothing");

    // Team collections: four occasions, built from the fixture tags (curated content, not people).
    const curated = [
      { slug: "date-night", title: "Places for good dates", occasion: "date-night" },
      { slug: "good-for-groups", title: "Big group friendly", occasion: "good-for-groups" },
      { slug: "weekend-brunch", title: "Sunday brunch", occasion: "weekend-brunch" },
      { slug: "late-night", title: "Late night eats", occasion: "late-night" },
    ];
    for (const [i, c] of curated.entries()) {
      const items = t.places.filter((p) => p.listing_status === "live" && p.tag_slugs.includes(c.slug)).slice(0, 12).map((p) => ({ place_id: p.id, note: `A team pick for ${c.title.toLowerCase()}.` }));
      await db.query(
        `insert into public.curated_collections (id, city_id, occasion, title, items, published) values ($1, $2, $3, $4, $5, true)`,
        [`00000000-0000-4b25-8000-00000000c0${String(i).padStart(2, "0")}`, city, c.occasion, c.title, JSON.stringify(items)],
      );
    }
    counts.curated_collections = curated.length;

    await db.query("select ranking.refresh_all()");
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
  return counts;
}

/** Remove what a previous load put in (fixture rows only), children first. */
async function clear(db: Db, world: ReturnType<typeof buildWorld>): Promise<void> {
  const t = world.tables;
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
  const users = ids(t.users);
  await db.query("delete from public.curated_collections where id::text like '00000000-0000-4b25-8000-00000000c0%'");
  await db.query("delete from public.saves where user_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.visits where user_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.takes where id = any ($1::uuid[])", [ids(t.takes)]);
  await db.query("delete from public.plans where id = any ($1::uuid[])", [ids(t.plans)]);
  await db.query("delete from public.crews where id = any ($1::uuid[])", [ids(t.crews)]);
  await db.query("delete from public.follows where follower_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.taste_profiles where user_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.user_sensitive where user_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.user_profiles where user_id = any ($1::uuid[])", [users]);
  await db.query("delete from public.users where id = any ($1::uuid[])", [users]);
  await db.query("delete from auth.users where id = any ($1::uuid[])", [users]);
  await db.query("delete from public.events where id = any ($1::uuid[])", [ids(t.events)]);
  await db.query("delete from public.event_series where id = any ($1::uuid[])", [ids(t.event_series)]);
  await db.query("delete from public.deals where id = any ($1::uuid[])", [ids(t.deals)]);
  await db.query("delete from public.places where id = any ($1::uuid[])", [ids(t.places)]);
  await db.query("delete from public.place_ratings_external where source_id = any ($1::uuid[])", [ids(t.sources)]);
  await db.query("delete from public.sources where id = any ($1::uuid[])", [ids(t.sources)]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  try {
    const counts = await loadFixtures(db);
    console.log(JSON.stringify(counts));
  } finally {
    await db.end();
  }
}
