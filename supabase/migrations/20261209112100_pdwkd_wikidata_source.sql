-- pdwkd: Wikidata as a place source (services/ingest/tonightly_ingest/wikidata.py, DECISIONS #46).
--
-- 1. The `wikidata` source row: the job's kill switch. It ships PAUSED. On 8 Dec 2026
--    https://query.wikidata.org/robots.txt said "User-agent: * / Disallow: /sparql", so the live query
--    is not allowed for us today. Unpausing it is Nilay's decision, once a robots-allowed way in is
--    chosen (see services/ingest/README.md, "Wikidata"). While paused, the job reads nothing, and the
--    database refuses new rows from it (migration b08_17, error 55000).
-- 2. Gap-filling sources. Wikidata is open data, like Overture and OpenStreetMap, so by licence class
--    alone it would tie with them, and the newer fetch would win. A source marked `fills_gaps_only`
--    now loses every tie inside its licence class: it shows a value only where no other source in
--    that class has one. A venue's own answer and our checks already rank above all open data.

alter table public.sources add column if not exists fills_gaps_only boolean not null default false;
comment on column public.sources.fills_gaps_only is
  'Its values are shown only where no other source of the same licence class has a value (recompute_place_fields).';

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule,
                            paused, fills_gaps_only)
values ('wikidata', 'dataset', 'Wikidata (CC0; venue facts only)', 'https://www.wikidata.org', 'open', 1, 0.6,
        'monthly', true, true)
on conflict (key) do update set fills_gaps_only = true;

-- Same as b08_09, with one more sort key: fills_gaps_only (false first) right after the licence rank.
create or replace function private.recompute_place_fields(p uuid, lost_fields text[] default '{}',
                                                          hide_on_required boolean default true)
returns boolean language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  f text;
  v jsonb;
  hide boolean := false;
  was text := current_setting('tonightly.recompute', true);
begin
  perform set_config('tonightly.recompute', 'on', true);
  update public.place_field_values set is_current = false where place_id = p and is_current;
  update public.place_field_values v set is_current = true
    from (select pv.id, row_number() over (partition by pv.field
                   order by private.licence_rank(pv.licence_class), s.fills_gaps_only,
                            pv.confidence desc nulls last, pv.fetched_at desc) as rn
          from public.place_field_values pv join public.sources s on s.id = pv.source_id
          where pv.place_id = p and not s.paused and not s.opted_out) r
   where r.id = v.id and r.rn = 1;

  foreach f in array private.place_field_columns() loop
    select value into v from public.place_field_values where place_id = p and field = f and is_current;
    if found then
      execute format('update public.places set %1$I = (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I
                      where id = $2 and %1$I is distinct from (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I',
                     f, f) using v, p;
    elsif f = any (lost_fields) then
      if f in ('name', 'category', 'location') then
        hide := hide_on_required;
      elsif f = 'status' then
        update public.places set status = 'unverified' where id = p and status <> 'unverified';
      else
        execute format('update public.places set %1$I = null where id = $1 and %1$I is not null', f) using p;
      end if;
    end if;
  end loop;

  if hide then
    update public.places set listing_status = 'hidden' where id = p and listing_status = 'live';
  end if;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  return hide;
end $$;
