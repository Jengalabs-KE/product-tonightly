-- ps204 (review finding): the data-quality photo counts (ps2011) count only photos a place page may
-- show. A removed venue photo keeps its row (the record of the takedown), and a venue photo without a
-- consent record is never shown, so neither is counted. The filter is that of the place_photos_read
-- policy (ps204); the live-place part is already in the view. Nothing else in the view changes, and
-- replacing it keeps its grants.

create or replace view public.admin_quality_coverage with (security_barrier = true) as
  with pa as (
    select q.city_id, q.area_key,
           count(*) filter (where q.listing_status = 'live')                                          as live_places,
           count(*) filter (where q.listing_status = 'live' and q.category <> 'other')                as going_out,
           count(*) filter (where q.listing_status = 'live' and q.category = 'other')                 as everyday,
           count(*) filter (where q.listing_status = 'live' and q.hours is not null)                  as with_hours,
           count(*) filter (where q.listing_status = 'live' and (q.phone is not null or q.website is not null)) as with_contact,
           count(*) filter (where q.listing_status = 'live' and q.price_band is not null)             as with_price,
           count(*) filter (where q.listing_status = 'live'
                              and exists (select 1 from public.place_photos f where f.place_id = q.place_id
                                            and f.removed_at is null
                                            and (f.source_id is null or private.source_readable(f.source_id))
                                            and (f.origin <> 'venue' or (f.consent_kind is not null and f.consent_at is not null)))) as with_photos,
           count(distinct q.category) filter (where q.listing_status = 'live' and q.category <> 'other') as going_out_categories,
           count(*) filter (where q.listing_status = 'live' and q.last_verified > now() - interval '90 days') as checked_90d,
           count(*) filter (where q.listing_status = 'live' and q.last_seen < now() - interval '60 days')     as stale_60d,
           count(*) filter (where q.listing_status = 'live' and q.status = 'unverified')              as status_unverified,
           count(*) filter (where q.listing_status = 'live' and q.category <> 'other' and q.status <> 'closed_permanently') as drawable
      from private.quality_place_area q
     group by q.city_id, q.area_key
  ), ev as (
    select e.city_id, e.area_key,
           count(*) filter (where e.starts_at >= now() and e.starts_at < now() + interval '14 days')  as events_next_14d,
           count(*) filter (where e.starts_at between now() and now() + interval '3 days'
                              and (e.last_checked is null or e.last_checked < now() - interval '48 hours')) as events_not_rechecked,
           count(*) filter (where e.starts_at < now())                                                as events_past_start
      from private.quality_event_area e
     where e.listing_status = 'live'
     group by e.city_id, e.area_key
  ), tk as (
    select coalesce(q.city_id, e.city_id) as city_id, coalesce(q.area_key, e.area_key) as area_key, count(*) as takes_over_90d
      from public.takes t
      left join private.quality_place_area q on q.place_id = t.place_id
      left join private.quality_event_area e on e.event_id = t.event_id
     where t.status = 'live' and t.deleted_at is null
       and coalesce(t.edited_at, t.created_at) < now() - interval '90 days'
       and coalesce(q.city_id, e.city_id) is not null
     group by 1, 2
  ), ph as (
    select q.city_id, q.area_key, count(*) as photos_over_90d
      from public.place_photos f
      join private.quality_place_area q on q.place_id = f.place_id
     where q.listing_status = 'live' and f.created_at < now() - interval '90 days'
       and f.removed_at is null
       and (f.source_id is null or private.source_readable(f.source_id))
       and (f.origin <> 'venue' or (f.consent_kind is not null and f.consent_at is not null))
     group by q.city_id, q.area_key
  )
  select r.city_id, r.area_key, r.area_name, r.area_order, r.area_id,
         coalesce(pa.live_places, 0)          as live_places,
         coalesce(pa.going_out, 0)            as going_out,
         coalesce(pa.everyday, 0)             as everyday,
         coalesce(pa.with_hours, 0)           as with_hours,
         coalesce(pa.with_contact, 0)         as with_contact,
         coalesce(pa.with_price, 0)           as with_price,
         coalesce(pa.with_photos, 0)          as with_photos,
         coalesce(pa.going_out_categories, 0) as going_out_categories,
         coalesce(pa.checked_90d, 0)          as checked_90d,
         coalesce(pa.stale_60d, 0)            as stale_60d,
         coalesce(pa.status_unverified, 0)    as status_unverified,
         coalesce(pa.drawable, 0)             as drawable,
         coalesce(ev.events_next_14d, 0)      as events_next_14d,
         coalesce(ev.events_not_rechecked, 0) as events_not_rechecked,
         coalesce(ev.events_past_start, 0)    as events_past_start,
         coalesce(tk.takes_over_90d, 0)       as takes_over_90d,
         coalesce(ph.photos_over_90d, 0)      as photos_over_90d
    from private.quality_area_rows r
    left join pa on pa.city_id = r.city_id and pa.area_key = r.area_key
    left join ev on ev.city_id = r.city_id and ev.area_key = r.area_key
    left join tk on tk.city_id = r.city_id and tk.area_key = r.area_key
    left join ph on ph.city_id = r.city_id and ph.area_key = r.area_key
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;
