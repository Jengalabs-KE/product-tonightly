-- ps212: a removed listing's discovery record keeps no title and no location (on top of ps2013's drill),
-- its history stays append-only for everything else, and the search-document rebuild is scheduled.
-- Made-up rows only.
begin;
select plan(8);

create temp table k on commit drop as select gen_random_uuid() as gone, gen_random_uuid() as stays;
insert into public.events (id, city_id, title, starts_at, listing_status, venue_text)
select k.gone, (select id from public.cities where slug = 'nairobi'), 'PS212 Gone Night', now() + interval '2 days', 'live', 'Made Up Hall' from k
union all
select k.stays, (select id from public.cities where slug = 'nairobi'), 'PS212 Stays Night', now() + interval '2 days', 'live', 'Made Up Hall' from k;

insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, venue_name,
                                    location, listing_table, listing_id, first_seen, last_checked)
select v.id, 'event', v.title, 'nightlife', 'scheduled', 0.9, 'publish', 'live', '{"blurb":"made up"}', 'Made Up Hall',
       extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'events', v.listing, now(), now()
  from k, lateral (values ('ps212_gone', 'PS212 Gone Night', k.gone), ('ps212_stays', 'PS212 Stays Night', k.stays)) v (id, title, listing);
insert into public.discovery_history (item_id, action, detail) values ('ps212_stays', 'discovered', '{}');

update public.events set listing_status = 'removed' where id = (select gone from k);

select is((select title from public.discovery_items where id = 'ps212_gone'), '', 'removed: no title');
select ok((select location is null from public.discovery_items where id = 'ps212_gone'), 'removed: no location');
select is((select listing_id from public.discovery_items where id = 'ps212_gone'), (select gone from k), 'removed: the link stays');
update public.discovery_items set title = 'PS212 Gone Night', visibility = 'live' where id = 'ps212_gone';
select is((select visibility || ':' || title from public.discovery_items where id = 'ps212_gone'), 'taken_down:', 'reload: stays empty');
select is((select title from public.discovery_items where id = 'ps212_stays'), 'PS212 Stays Night', 'another item keeps its title');
select ok((select location is not null from public.discovery_items where id = 'ps212_stays'), 'another item keeps its location');
select throws_ok($$delete from public.discovery_history where item_id = 'ps212_stays'$$, '42501', null,
                 'another item''s history is still append-only');
select is((select every from public.job_schedules where name = 'ranking_refresh_dirty' and kind = 'ranking.refresh_dirty'),
          interval '1 minute', 'the search-document rebuild runs every minute');

select * from finish();
rollback;
