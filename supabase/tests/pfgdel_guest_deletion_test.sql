-- pfgdel: a guest with only a link deletes what Plansy keeps about them. The rules by stage are tested through
-- the API (apps/api/test/guests/my-data.test.ts); here: the list of tables is complete, and who may run it.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.g(n text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
create function pg_temp.guest(n text, k text, nm text) returns void language sql as $$
  insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state)
  values (pg_temp.g(n), pg_temp.id('plan'), k, nm, encode(sha256(n::bytea), 'hex'), k = 'named', 'in') $$;

-- 1. Every table that points at a guest is known. If this fails you added one: a table that cascades is emptied by
-- private.delete_guest by itself; one that is set to null needs a line there. Then add it to the list here and to
-- what the guest is shown (apps/api/src/modules/guests/my-data.ts).
select set_eq('select table_name || ''.'' || column_name || '' '' || on_delete from private.guest_columns()', array[
  'votes.guest_id cascade', 'plan_slot_answers.guest_id cascade', 'plan_cants.guest_id cascade', 'plan_rejects.guest_id cascade',
  'plan_repick_asks.guest_id cascade', 'plan_guest_limits.guest_id cascade', 'plan_guest_still_coming.guest_id cascade',
  'plan_seat_line.guest_id cascade', 'plan_album_photos.guest_id cascade',
  'pitches.guest_id set null', 'square_up_guest_shares.guest_id set null'], 'every table that names a guest is on the list');
select is((select array_agg(c.table_name::text || '.' || c.column_name order by 1) from information_schema.columns c
            where c.table_schema in ('public', 'pseudo') and c.column_name ~ 'guest_?id'
              and not exists (select 1 from private.guest_columns() g where g.table_name = c.table_name and g.column_name = c.column_name)),
          null, 'no table keeps a guest''s ID without a foreign key');

-- 2. A guest who joined by the link --------------------------------------------------------------------------
select pg_temp.guest('a01', 'light', 'Zuri');
select pg_temp.guest('a02', 'light', 'Stays');
select is(private.delete_guest(pg_temp.id('party'), pg_temp.g('a01')), null, 'not on another Plan');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('a01')), 'deleted', 'the guest is deleted');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('a01')), null, 'a second time does nothing');
select is((select array_agg(first_name) from public.plan_guests where id in (pg_temp.g('a01'), pg_temp.g('a02'))), array['Stays'], 'the other guest stays');

-- 3. A name the organiser added ------------------------------------------------------------------------------
select pg_temp.guest('b01', 'named', 'Baraka');
update public.plan_guests set first_name = 'Barry' where id = pg_temp.g('b01');
update public.plan_guests set first_name = 'Bee' where id = pg_temp.g('b01');
select is((select added_name from public.plan_guests where id = pg_temp.g('b01')), 'Baraka', 'the organiser''s name is kept when the person changes it');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('b01')), 'name_stays', 'the name stays with the organiser');
select is((select first_name || ':' || state || ':' || coalesce(token_hash, '-') || ':' || coalesce(added_name, '-') from public.plan_guests where id = pg_temp.g('b01')),
          'Baraka:in:-:-', '...as they typed it, with nobody joined on it');
select is(private.delete_guest(pg_temp.id('plan'), pg_temp.g('b01')), null, 'a name nobody joined with cannot be deleted here');
update public.plan_guests set first_name = 'Baraka K' where id = pg_temp.g('b01');
select is((select added_name from public.plan_guests where id = pg_temp.g('b01')), null, 'nothing is kept when nobody has joined with it');

-- 4. Who may run it --------------------------------------------------------------------------------------------
select isnt(pg_temp.try('alice', format('select private.delete_guest(%L, %L)', pg_temp.id('plan'), pg_temp.g('a02'))), 'ok', 'a signed-in person cannot call it');
select is(pg_temp.try('service', format('select private.delete_guest(%L, %L)', pg_temp.id('plan'), pg_temp.g('a02'))), 'ok', 'the API can');

select * from finish();
rollback;
