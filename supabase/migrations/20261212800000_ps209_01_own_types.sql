-- ps209 (plan/19 row 2.9, design plan/20): the import route for data Nilay collects himself.
-- Part 1: a new source type and licence class, the licence rank, and the run log's new modes.
--
-- S1. `type = 'own'` and `licence_class = 'own_collected'`. Not `vendor`: B27's global
--     `vendor_sources` switch pauses every vendor source, and its Google tile reads licence class
--     `vendor`. Own data must not ride on either (plan/20 section 3.1).
-- S10. The run log (B27's `vendor_import_runs`) takes events, trend counts and market switches.
--
-- Inline checks have generated names, so each is found by what it says before it is replaced.

create or replace function private.ps209_drop_check(p_table regclass, p_contains text) returns integer
language plpgsql set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select c.conname from pg_catalog.pg_constraint c
            where c.conrelid = p_table and c.contype = 'c'
              and pg_catalog.pg_get_constraintdef(c.oid) like '%' || p_contains || '%' loop
    execute format('alter table %s drop constraint %I', p_table, r.conname);
    n := n + 1;
  end loop;
  return n;
end $$;

-- S1: source type ------------------------------------------------------------------------------
select private.ps209_drop_check('public.sources', '''social_account''');
alter table public.sources add constraint sources_type_check
  check (type in ('dataset', 'site', 'social_account', 'feed', 'vendor', 'form', 'partner', 'venue', 'user',
                  'staff', 'own'));

-- S1: licence class on sources and on every per-value table ---------------------------------------
select private.ps209_drop_check('public.sources', '''public_page''');
alter table public.sources add constraint sources_licence_class_check
  check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page', 'own_collected'));

select private.ps209_drop_check('public.place_field_values', '''public_page''');
alter table public.place_field_values add constraint place_field_values_licence_class_check
  check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page', 'own_collected'));

select private.ps209_drop_check('public.activity_field_values', '''public_page''');
alter table public.activity_field_values add constraint activity_field_values_licence_class_check
  check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page', 'own_collected'));

-- A source of type `own` is always `own_collected`, and the other way round.
alter table public.sources add constraint sources_own_is_own_collected
  check ((type = 'own') = (licence_class = 'own_collected'));

-- S1: licence rank. Own data ranks last (choice C1): it only fills a field no other running source
-- gives. Same signature as B08's, so every recompute follows.
create or replace function private.licence_rank(licence_class text) returns smallint
language sql immutable set search_path = '' as $$
  select case licence_class when 'venue' then 1 when 'ours' then 2 when 'open' then 3
                            when 'partner' then 4 when 'public_page' then 5 when 'vendor' then 6
                            when 'own_collected' then 7 else 9 end::smallint
$$;

-- S10: run log modes -----------------------------------------------------------------------------
select private.ps209_drop_check('public.vendor_import_runs', '''source_switch''');
alter table public.vendor_import_runs add constraint vendor_import_runs_mode_check
  check (mode in ('import', 'refresh', 'reviews', 'decisions', 'purge', 'source_switch', 'text_switch', 'drill',
                  'takedown', 'events', 'trends', 'market_switch'));
comment on table public.vendor_import_runs is
  'B27 and ps209: one row per vendor or own-data import, refresh, purge or switch. Counts and file hashes only; no content.';

drop function private.ps209_drop_check(regclass, text);
