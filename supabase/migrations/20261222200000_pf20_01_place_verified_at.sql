-- pf20-fix1 (U4, U5): a card can say "Open now" only when a person or the venue checked the place in the
-- last 7 days. `checked_at` falls back to the last time an import saw the row, which is not a check, so the
-- card also gets `verified_at`: the real check, left out when there was none. Nothing else changes.
create or replace function ranking.place_display(d ranking.pdoc, p ranking.prow, c ranking.ctx) returns jsonb
language sql stable parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', p.name, 'category', p.category, 'subcategory', p.subcategory,
    'area', (select a.name from public.areas a where a.id = p.area_id),
    'lat', extensions.st_y(p.location::extensions.geometry), 'lng', extensions.st_x(p.location::extensions.geometry),
    'distance_km', round((extensions.st_distance(p.location, c.origin) / 1000)::numeric, 2),
    'travel_min', round(ranking.travel_min(extensions.st_distance(p.location, c.origin) / 1000, c)),
    'from', c.origin_kind,
    'price_band', p.price_band, 'price_per_head_minor', p.price_per_head_minor, 'currency', p.currency,
    'status', p.status, 'booking_method', p.booking_method, 'is_claimed', p.is_claimed,
    'rating', case when d.take_count >= c.min_takes then round(d.own_rating::numeric, 1) end,
    'take_count', d.take_count,
    'open_now', ranking.open_from(d.week_open, d.specials, c.week_min, 1, c.at, c.tz),
    'checked_at', coalesce(p.last_verified, p.last_seen),
    'verified_at', p.last_verified,
    'source', d.source_label,
    'is_new', p.first_seen > c.at - interval '30 days' and not d.is_bulk))
$$;
