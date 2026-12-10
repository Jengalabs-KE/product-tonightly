-- pt26 (plan/17 T26): vibe tags on Takes, and the Explore quick chips.
--
-- What this does:
--   1. The four vibe tags are shared tags. All four already exist in the 2020 vocabulary
--      (b08_10_reference_seed), so no twin is added: date night is 'good-for-dates', chill is 'chill',
--      with friends is 'with-friends', quick bite is 'quick-bite'. A pending one is made shared; a
--      rejected one stays rejected (moderation wins). The apps show them as Date night, Chill, With
--      friends and Quick bite (VIBE_TAGS in packages/contracts/src/discovery.ts).
--      The place page reads them from public.place_tags (origin 'takes'), which b30's trigger already
--      writes from live Takes and clears when the last live Take with the tag goes.
--   2. ranking.search (b25_02) gets one new filter and one stricter one. Everything else is copied
--      unchanged, so a caller that sends neither gets the same results as before.
--        * filters.vibes [slug, ...]: places only, and each slug must be carried by the place's live
--          Takes (place_tags origin 'takes', weight > 0, tag shared). Tags a venue or an extraction
--          added do not count. Read live from place_tags, not from the search documents, so a vibe
--          goes from the results as soon as the last live Take with it goes.
--        * filters.min_rating now means the rating people see (Takes, at least ratings.min_takes_for_number
--          of them, one decimal), so a place with no shown rating is left out. Before, it compared the
--          shrunk quality score, which every place has (the city average), so "4 or more" could keep
--          places nobody had rated. Web and phone Search also send min_rating ("Plansy rating 4 and
--          up"), so they get the shown-rating meaning too.
--      Open now already leaves out unknown hours (ranking.open_from is null for them) and a price cap
--      already leaves out an unknown price (null <= cap is not true): both unchanged.
--
-- Going-out only (plan/17 F2): filters.going_out = true leaves places of category 'other' (everyday
-- places) out, in every place candidate branch and in the final filter, so everyday places cannot use
-- up a branch limit. Events are not touched. On its own it is not a filter: place_only and has_filters
-- do not change. A caller that does not send it gets the same results as before.
--
-- Merge with ps13 (going-out rule, 20261208170000_ps13_going_out.sql): this copy carries it too. The
-- `everyday` declaration, the `(everyday or private.is_going_out(...))` condition in the use_vec count and
-- in each of the three place candidate branches that ps13 changed (word match, nearest browse, category
-- boost), and the two `case when private.is_going_out(...) then ... else everyday end` conditions (the
-- chip branch and the final filter). So search shows going-out places unless category 'other' is asked
-- for, and going_out above still works on top.
--
-- Merge with ps25: ranking.search is replaced here in full, starting from main's latest definition in
-- 20261212091000_ps25_freshness.sql (which this file sorts after), so this copy carries ps25's event
-- start-time rule too (ev_explicit, ev_from, the three event candidate clauses and the window check in
-- the event rows step).

-- 1. The four vibe tags --------------------------------------------------------------------------------

insert into public.tags (slug, label, tag_group, status) values
  ('good-for-dates', 'Good for dates', 'company', 'shared'),
  ('chill',          'Chill',          'vibe',    'shared'),
  ('with-friends',   'With friends',   'company', 'shared'),
  ('quick-bite',     'Quick bite',     'meal',    'shared')
on conflict (slug) do nothing;

update public.tags set status = 'shared', updated_at = now()
 where slug in ('good-for-dates', 'chill', 'with-friends', 'quick-bite') and status = 'pending';

-- 2. Search ----------------------------------------------------------------------------------------------
-- req: as b25_02, plus filters.vibes [slug, ...] (see above).

-- Load the trigram and vector libraries in this session, so the search function may set their
-- settings for its own run (as in 20261201120100_b25_02_search.sql).
select extensions.similarity('a', 'b'),
       '[1,2]'::extensions.vector operator(extensions.<=>) '[1,2]'::extensions.vector;

create or replace function ranking.search(viewer uuid, req jsonb)
returns table (kind text, id uuid, score real, relevance real, parts jsonb, flags text[], display jsonb)
language plpgsql stable security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.45
set hnsw.ef_search = 100
set hnsw.iterative_scan = relaxed_order
as $$
declare
  c ranking.ctx := ranking.context(viewer, req);
  f jsonb := coalesce(req -> 'filters', '{}'::jsonb);
  w jsonb := coalesce(private.config_value('search.weights', c.city_id), '{}'::jsonb);
  q text := left(coalesce(req ->> 'q', ''), 200);
  qn text := ranking.norm(left(coalesce(req ->> 'q', ''), 200));
  words text[];
  q_or tsquery;
  q_and tsquery;
  qv extensions.vector(1024);
  kinds text[] := coalesce(ranking.json_words(req -> 'kinds'), '{}');
  lim integer := least(greatest(coalesce(ranking.as_num(req ->> 'limit'), 20), 1), 50)::int;
  off integer := least(greatest(coalesce(ranking.as_num(req ->> 'offset'), 0), 0), 500)::int;
  cats text[] := ranking.json_words(f -> 'categories');
  -- ps13: everyday places only when asked for.
  everyday boolean := coalesce('other' = any (ranking.json_words(f -> 'categories')), false);
  subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(f -> 'subcategories')) x);
  tags_all text[] := ranking.json_words(f -> 'tags_all');
  tags_any text[] := ranking.json_words(f -> 'tags_any');
  -- pt26: vibe tags that the place's live Takes must carry (every one of them).
  vibes text[] := array(select x from unnest(ranking.json_words(f -> 'vibes')) x limit 12);
  boost_subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(req -> 'boost' -> 'subcategories')) x);
  boost_cats text[] := ranking.json_words(req -> 'boost' -> 'categories');
  want_diets text[] := array(select ranking.diet_key(x) from unnest(ranking.json_words(f -> 'diets')) x);
  want_free text[] := array(select ranking.allergen_key(x) from unnest(ranking.json_words(f -> 'allergen_free')) x);
  area_ids uuid[];
  exclude_ids uuid[] := array(select ranking.as_uuid(x) from jsonb_array_elements_text(
                          case when jsonb_typeof(req -> 'exclude_ids') = 'array' then req -> 'exclude_ids' else '[]'::jsonb end) x
                        where ranking.as_uuid(x) is not null limit 100);
  radius_m float8 := ranking.clamp(ranking.as_num(f ->> 'radius_km'), 0.05, 200) * 1000;
  max_travel real := ranking.clamp(ranking.as_num(f ->> 'max_travel_min'), 1, 600);
  open_at timestamptz := case when f ->> 'open_now' = 'true' then c.at else ranking.as_time(f ->> 'open_at') end;
  open_for integer := least(greatest(coalesce(ranking.as_num(f ->> 'open_for_min'), 60), 1), 1440)::int;
  open_min integer;
  -- pt26: the shown rating (0 to 5), not the quality score. Zero or missing: no rating filter.
  min_r real := ranking.clamp(ranking.as_num(f ->> 'min_rating'), 0, 5);
  max_price bigint := ranking.clamp(ranking.as_num(f ->> 'max_price_minor'), 0, 1e12)::bigint;
  max_band smallint := ranking.clamp(ranking.as_num(f ->> 'max_price_band'), 1, 4)::smallint;
  bookable boolean := coalesce(f ->> 'bookable' = 'true', false);
  -- ps25: an explicit `from` keeps "on during the range"; no `from` means "starts from now on".
  ev_explicit boolean := ranking.as_time(f ->> 'from') is not null;
  ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at);
  -- pt26: leave everyday places (category 'other') out. On its own it is not a filter: it does not
  -- change place_only or has_filters, and events are not touched.
  going_out boolean := coalesce(f ->> 'going_out' = 'true', false);
  ev_to timestamptz := coalesce(ranking.as_time(f ->> 'to'), c.at + interval '60 days');
  -- Filters only places have: with any of these set, events are left out.
  place_only boolean := jsonb_typeof(f -> 'tags_all') = 'array' and jsonb_array_length(f -> 'tags_all') > 0
                        or ranking.as_num(f ->> 'min_rating') > 0 or ranking.as_num(f ->> 'max_price_band') > 0
                        or f ->> 'bookable' = 'true'
                        or (jsonb_typeof(f -> 'diets') = 'array' and jsonb_array_length(f -> 'diets') > 0)
                        or (jsonb_typeof(f -> 'allergen_free') = 'array' and jsonb_array_length(f -> 'allergen_free') > 0)
                        or (jsonb_typeof(f -> 'vibes') = 'array' and jsonb_array_length(f -> 'vibes') > 0);
  has_filters boolean;
  w_rel real := coalesce((w ->> 'relevance')::real, 0.55);
  w_q real := coalesce((w ->> 'quality')::real, 0.15);
  w_t real := coalesce((w ->> 'taste')::real, 0.15);
  w_d real := coalesce((w ->> 'distance')::real, 0.15);
  w_tag real := coalesce((w ->> 'tag_boost')::real, 0.25);
  w_sub real := coalesce((w ->> 'type_boost')::real, 0.25);
  pen real := coalesce((w ->> 'unconfirmed_penalty')::real, 0.10);
  browse boolean;
  use_vec boolean := false;
begin
  if cardinality(kinds) = 0 then kinds := array['place', 'event']; end if;
  if place_only then kinds := array_remove(kinds, 'event'); end if;
  if open_at is not null then open_min := ranking.week_minute(open_at, c.tz); end if;
  area_ids := array(select ranking.as_uuid(x) from jsonb_array_elements_text(case when jsonb_typeof(f -> 'area_ids') = 'array' then f -> 'area_ids' else '[]'::jsonb end) x
                    where ranking.as_uuid(x) is not null);
  if jsonb_typeof(req -> 'q_embedding') = 'array' and jsonb_array_length(req -> 'q_embedding') = 1024 then
    begin
      qv := (req ->> 'q_embedding')::extensions.vector(1024);
    exception when others then
      qv := null;  -- a broken vector: search on the words
    end;
  end if;
  has_filters := cardinality(area_ids) > 0 or cardinality(cats) > 0 or cardinality(subs) > 0 or cardinality(tags_all) > 0
                 or cardinality(want_diets) > 0 or cardinality(want_free) > 0 or cardinality(vibes) > 0;
  words := array(select x from unnest(string_to_array(qn, ' ')) x where length(x) >= 2 limit 12);
  browse := cardinality(words) = 0 and qv is null;
  if not browse and cardinality(words) > 0 then
    -- Every word, stemmed or whole; the last word also as a prefix while it is being typed.
    q_or := to_tsquery('ranking.en', array_to_string(words, ' | '))
         || to_tsquery('ranking.simple', array_to_string(words[1:cardinality(words) - 1]
              || case when length(words[cardinality(words)]) >= 4 then words[cardinality(words)] || ':*'
                      else words[cardinality(words)] end, ' | '));
    q_and := to_tsquery('ranking.en', array_to_string(words, ' & '));
  end if;
  -- Meaning search earns its cost when the words alone find little ("somewhere cosy for a first date").
  if qv is not null then
    select count(*) < 20 into use_vec from (
      select 1 from ranking.place_docs d
       where d.city_id = c.city_id and (everyday or private.is_going_out(d.category, d.subcategory))
         and ((q_or is not null and d.doc operator(pg_catalog.@@) q_or) or (length(qn) >= 3 and qn operator(extensions.<%) d.name_norm))
       limit 20) x;
  end if;

  if 'place' = any (kinds) then
    return query
    with cand as (
      -- Word matches: the 1,000 best by text rank go on to the full score.
      (select d.place_id from ranking.place_docs d
        where d.city_id = c.city_id and q_or is not null and d.doc operator(pg_catalog.@@) q_or
          and (not going_out or d.category <> 'other')
          and (everyday or private.is_going_out(d.category, d.subcategory))
        order by ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32) desc limit 1000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
         and (not going_out or d.category <> 'other')
      union
      select vn.id from ranking.vector_neighbours('place', case when use_vec then qv end, c.city_id, 60) vn
       where not going_out or not exists (select 1 from ranking.place_docs g where g.place_id = vn.id and g.category = 'other')
      union
      -- Browsing (no words): the 2,000 nearest by the location index, and, when chips are set, up to
      -- 5,000 that match the chips anywhere in the city (an area chip far away, a rare type).
      (select d.place_id from ranking.place_docs d
        where browse and d.city_id = c.city_id
          and (not going_out or d.category <> 'other')
          and (everyday or private.is_going_out(d.category, d.subcategory))
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 2000)
      union
      (select d.place_id from ranking.place_docs d
        where browse and has_filters and d.city_id = c.city_id
          and (not going_out or d.category <> 'other')
          and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
          and case when private.is_going_out(d.category, d.subcategory)
                   then cardinality(cats) = 0 or d.category = any (cats) else everyday end
          and (cardinality(subs) = 0 or d.features && array(select 't:' || x from unnest(subs) x))
          and (cardinality(tags_all) = 0 or d.features @> array(select 't:' || ranking.norm(x) from unnest(tags_all) x))
          -- A wide net for vibes (any origin); the exact live-Takes rule is in rows below.
          and (cardinality(vibes) = 0 or d.tag_slugs @> vibes)
          and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
          and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 5000)
      union
      -- Vibes from live Takes, read straight from place_tags (the search documents may lag a moment).
      (select pt.place_id from public.place_tags pt
         join public.tags t on t.id = pt.tag_id and t.slug = vibes[1]
         join ranking.place_docs d on d.place_id = pt.place_id
        where browse and cardinality(vibes) > 0 and pt.origin = 'takes' and pt.weight > 0 and d.city_id = c.city_id
          and (not going_out or d.category <> 'other')
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 5000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(tags_any) > 0
         and d.tag_slugs && tags_any
         and (not going_out or d.category <> 'other')
      union
      -- A word that leans to a category ("dinner", "sundowners"): the nearest places of that category.
      (select d.place_id from ranking.place_docs d
        where cardinality(boost_cats) > 0 and d.city_id = c.city_id and d.category = any (boost_cats)
          and (not going_out or d.category <> 'other')
          and (everyday or private.is_going_out(d.category, d.subcategory))
        order by d.location operator(extensions.<->) c.origin limit 300)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(boost_subs) > 0
         and d.features && array(select 't:' || s from unnest(boost_subs) s)
         and (not going_out or d.category <> 'other')
    ),
    rows as (
      select row(d.place_id, d.city_id, d.area_id, d.category, d.subcategory, d.location, d.name_norm, d.features, d.feat_sv, d.tag_slugs, d.tag_strength, d.diet_yes, d.diet_no, d.allergen_safe, d.allergen_unsafe, d.week_open, d.specials, d.own_rating, d.take_count, d.quality, d.source_label, d.is_bulk)::ranking.pdoc as d,
             row(p.id, p.name, p.category, p.subcategory, p.location, p.area_id, p.city_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.booking_method, p.is_claimed, p.age_limit, p.group_capacity, p.first_seen, p.last_seen, p.last_verified, p.confidence, p.opens_on, p.listing_status)::ranking.prow as p,
             extensions.st_distance(p.location, c.origin) / 1000 as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0
                              when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                -- A close name match is what the person meant ("cinamon cafe").
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                -- A type the words name lifts in proportion to how much of the query it explains.
                + case when cardinality(boost_subs) > 0 and ranking.norm(d.subcategory) = any (boost_subs)
                       then w_sub * least(1, cardinality(string_to_array(ranking.norm(d.subcategory), ' '))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.place_docs d on d.place_id = cand.place_id
      join public.places p on p.id = d.place_id
      where p.listing_status = 'live' and p.status <> 'closed_permanently'
        and not (p.id = any (exclude_ids))
        and not ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
        and (not going_out or p.category <> 'other')
        and case when private.is_going_out(p.category, p.subcategory)
                 then cardinality(cats) = 0 or p.category = any (cats) else everyday end
        and (cardinality(subs) = 0 or ranking.norm(p.subcategory) = any (subs))
        and (cardinality(tags_all) = 0 or d.tag_slugs @> tags_all)
        -- pt26: every vibe asked for is carried by this place's live Takes right now.
        and (cardinality(vibes) = 0 or not exists (
              select 1 from unnest(vibes) v
               where not exists (select 1 from public.place_tags pt join public.tags t on t.id = pt.tag_id
                                  where pt.place_id = p.id and pt.origin = 'takes' and pt.weight > 0
                                    and t.slug = v and t.status = 'shared')))
        and (cardinality(area_ids) = 0 or p.area_id = any (area_ids))
        and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
        and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
        and (radius_m is null or ranking.within(p.location, c.origin, radius_m))
        and (max_price is null or p.price_per_head_minor <= max_price)
        and (max_band is null or p.price_band <= max_band)
        -- pt26: the rating people see; no shown rating, not in the results.
        and (min_r is null or min_r <= 0
             or (d.take_count >= c.min_takes and d.own_rating is not null and round(d.own_rating::numeric, 1) >= min_r))
        and (not bookable or p.booking_method in ('whatsapp', 'partner', 'tickets', 'call'))
        and (open_at is null or ranking.open_from(d.week_open, d.specials, open_min, open_for, open_at, c.tz))
    ),
    scored as (
      select r.*,
             least(1, greatest(0, 1 - r.km / 15))::real as dist,
             ranking.travel_min(r.km, c) as travel,
             case when cardinality(tags_any) = 0 then 0
                  else (select count(*) from unnest(tags_any) t where t = any ((r.d).tag_slugs))::real / cardinality(tags_any) end as tagm,
             ranking.unconfirmed(r.d, c) as unconf
      from rows r
      where max_travel is null or ranking.travel_min(r.km, c) <= max_travel
    ),
    final as (
      select s.*,
             (case when browse
                   then 0.40 * (s.d).quality + 0.30 * coalesce(s.taste, 0.5) + 0.30 * s.dist
                   else w_rel * s.rel + w_q * (s.d).quality + w_t * coalesce(s.taste, 0.5) + w_d * s.dist
              end
              + w_tag * s.tagm
              - case when s.unconf then pen else 0 end
              -- Closed for now goes down, unless the person typed its name (they want its page).
              - case when (s.p).status = 'closed_temporarily'
                          and (length(qn) < 2 or extensions.word_similarity(qn, (s.d).name_norm) < 0.7) then 0.3 else 0 end)::real as total
      from scored s
      where browse or s.rel >= 0.05
    )
    select 'place'::text, (x.p).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'quality', round(((x.d).quality)::numeric, 3),
             'taste', round(x.taste::numeric, 3), 'distance', round(x.dist::numeric, 3), 'tags', round(x.tagm::numeric, 3),
             'unconfirmed_penalty', case when x.unconf then pen end)),
           ranking.place_flags(x.d, x.p, c),
           ranking.place_display(x.d, x.p, c)
    -- Flags and display only for the rows returned.
    from (select * from final f order by f.total desc, (f.p).id
          limit case when 'event' = any (kinds) then lim + off else lim end
          offset case when 'event' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.p).id;
  end if;

  if 'event' = any (kinds) then
    return query
    with cand as (
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
         and q_or is not null and d.doc operator(pg_catalog.@@) q_or
      union
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
         and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
      union
      select vn.id from ranking.vector_neighbours('event', case when use_vec then qv end, c.city_id, 60) vn
      union
      select d.event_id from ranking.event_docs d
       where browse and d.city_id = c.city_id and d.starts_at < ev_to
         and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
    ),
    rows as (
      select row(d.event_id, d.city_id, d.place_id, d.area_id, d.category, d.subcategories, d.location, d.starts_at, d.ends_at, d.name_norm, d.features, d.feat_sv, d.organiser_norm, d.organiser_events, d.source_reliability)::ranking.edoc as d,
             row(e.id, e.title, e.category, e.subcategories, e.place_id, e.venue_text, e.starts_at, e.ends_at, e.time_zone, e.price_from_minor, e.currency, e.ticket_url, e.status, e.label, e.confidence, e.last_checked, e.first_seen, e.age_limit, e.organiser_name, e.series_id, e.listing_status, vp.age_limit)::ranking.erow as e,
             case when d.location is null then null else extensions.st_distance(d.location, c.origin) / 1000 end as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0 when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                + case when cardinality(boost_subs) > 0 and d.features && array(select 't:' || s from unnest(boost_subs) s)
                       then w_sub * least(1, (select max(cardinality(string_to_array(s, ' '))) from unnest(boost_subs) s
                                              where ('t:' || s) = any (d.features))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.event_docs d on d.event_id = cand.event_id
      join public.events e on e.id = d.event_id
      left join public.places vp on vp.id = e.place_id
      left join ranking.place_docs vd on vd.place_id = e.place_id
      where e.listing_status = 'live' and e.status <> 'cancelled'
        and not (e.id = any (exclude_ids))
        -- ps25: the time window holds for every candidate, meaning-search ones included.
        and d.starts_at < ev_to
        and (d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))
        -- An event at a place that is not live (taken down, purged) is not shown.
        and (e.place_id is null or vp.listing_status = 'live')
        and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
        and (cardinality(cats) = 0 or e.category = any (cats))
        and (cardinality(subs) = 0 or d.features && array(select 't:' || s from unnest(subs) s))
        and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
        and (radius_m is null or (d.location is not null and ranking.within(d.location, c.origin, radius_m)))
        and (max_price is null or coalesce(e.price_from_minor, 0) <= max_price)
        and (open_at is null or (e.starts_at <= open_at + make_interval(mins => open_for) and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= open_at))
    ),
    final as (
      select r.*,
             (case when browse
                   then 0.35 * greatest(0, 1 - extract(epoch from ((r.e).starts_at - c.at)) / 86400 / 14)
                        + 0.25 * coalesce(r.taste, 0.5)
                        + 0.20 * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + 0.20 * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
                   else w_rel * r.rel
                        + w_q * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + w_t * coalesce(r.taste, 0.5)
                        + w_d * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
              end
              - case when (r.e).status = 'sold_out' then 0.2 else 0 end)::real as total
      from rows r
      where (browse or r.rel >= 0.05)
        and (max_travel is null or r.km is null or ranking.travel_min(r.km, c) <= max_travel)
    )
    select 'event'::text, (x.e).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'taste', round(x.taste::numeric, 3))),
           array_remove(array_remove(array[
             case when (x.e).status = 'sold_out' then 'sold_out' end,
             case when (x.e).status in ('postponed', 'moved', 'expected') then (x.e).status end,
             case when greatest((x.e).age_limit, (x.e).venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,
             case when (x.e).label = 'unconfirmed' then 'unconfirmed' end], null), null),
           ranking.event_display(x.d, x.e, c)
    from (select * from final f order by f.total desc, (f.e).id
          limit case when 'place' = any (kinds) then lim + off else lim end
          offset case when 'place' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.e).id;
  end if;
end $$;

-- create or replace keeps b25_04's grant (service_role only); said again so this file stands alone.
revoke execute on function ranking.search(uuid, jsonb) from public, anon, authenticated;
grant execute on function ranking.search(uuid, jsonb) to service_role;
