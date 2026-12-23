-- pwfix-map (walk finding M4): an event in a search or feed answer carries its spot, as a place does,
-- so the map can pin it. The spot is the venue place's, else the event's own; an event with neither
-- still has no lat or lng (jsonb_strip_nulls drops them).
create or replace function ranking.event_display(d ranking.edoc, e ranking.erow, c ranking.ctx) returns jsonb
language sql stable parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'title', e.title, 'category', e.category, 'subcategories', to_jsonb(e.subcategories),
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'time_zone', e.time_zone,
    'venue', coalesce((select p.name from public.places p where p.id = e.place_id), e.venue_text),
    'place_id', e.place_id,
    'lat', extensions.st_y(d.location::extensions.geometry), 'lng', extensions.st_x(d.location::extensions.geometry),
    'area', (select a.name from public.areas a where a.id = d.area_id),
    'distance_km', round((extensions.st_distance(d.location, c.origin) / 1000)::numeric, 2),
    'travel_min', round(ranking.travel_min(extensions.st_distance(d.location, c.origin) / 1000, c)),
    'from', c.origin_kind,
    'price_from_minor', e.price_from_minor, 'currency', e.currency, 'ticket_url', e.ticket_url,
    'status', e.status, 'label', e.label, 'checked_at', e.last_checked, 'age_limit', greatest(e.age_limit, e.venue_age_limit),
    'organiser', e.organiser_name))
$$;
