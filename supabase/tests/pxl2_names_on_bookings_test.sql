-- pxL2: whose name stands on a booking, and what goes from bookings and from requests to the desk when an account
-- is deleted. All people and words are made up. The orders of many accounts are in apps/api (pxl2-deleted-accounts).
begin;
select * from no_plan();
\ir _fixtures.psql

-- alice organises the plan; bob, dave, carol and fran are in it.
insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.id('plan'), pg_temp.uid('carol'), 'member', 'in'), (pg_temp.id('plan'), pg_temp.uid('fran'), 'member', 'in');
update public.bookings set state = 'declined' where plan_id = pg_temp.id('plan');
create temp table b (n text primary key, id uuid not null default gen_random_uuid());
create sequence pg_temp.codes;
create or replace function pg_temp.book(p_n text, p_who text, p_name text, p_note text, p_state text default 'declined') returns uuid language plpgsql as $$
declare i uuid;
begin
  insert into b (n) values (p_n) returning id into i;
  insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, notes, code)
  values (i, pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid(p_who), 1, 'self_whatsapp', p_state, now() + interval '2 days', 2, p_name, p_note,
          'TNL-Q' || lpad(nextval('pg_temp.codes')::text, 4, '0'));
  return i;
end $$;
create or replace function pg_temp.row_of(p_n text) returns text language sql as $$
  select concat_ws(' | ', coalesce(k.table_name, '-'), coalesce(k.notes, '-'),
                   coalesce((select u.first_name from public.users u where u.id = k.name_by), '-'))
    from public.bookings k join b on b.id = k.id where b.n = p_n $$;
create or replace function pg_temp.organiser(p_who text) returns void language sql as $$
  update public.plans set organiser_id = pg_temp.uid(p_who) where id = pg_temp.id('plan') $$;

-- Whose name it is ------------------------------------------------------------------------------------------------
select pg_temp.book('handed', 'alice', 'Made-up Asker', 'Made-up note');
select is(pg_temp.row_of('handed'), 'Made-up Asker | Made-up note | Test Alice', 'a new booking: the name is of who asked');
select pg_temp.book('no name', 'alice', null, 'Made-up note');
select is(pg_temp.row_of('no name'), '- | Made-up note | -', 'no name, nobody''s');
select pg_temp.organiser('bob');
update public.bookings set state_version = state_version + 1 where id = (select id from b where n = 'handed');
select is(pg_temp.row_of('handed'), 'Made-up Asker | Made-up note | Test Alice', 'a new organiser alone changes nothing');
update public.bookings set table_name = 'Test Bob' where id = (select id from b where n = 'handed');
select is(pg_temp.row_of('handed'), 'Test Bob | Made-up note | Test Bob', 'a name set later is the organiser''s, wherever it is set');

-- The deletion clears by that ---------------------------------------------------------------------------------------
select pg_temp.book('told', 'alice', 'Made-up Asker', 'Made-up note');
update public.bookings set table_name = 'Test Bob' where id = (select id from b where n = 'told');
select pg_temp.book('of dave', 'dave', 'Test Bob', 'Made-up note of dave');
select private.delete_account(pg_temp.uid('bob'));
select is(pg_temp.row_of('handed'), '- | Made-up note | -', 'the new organiser is deleted: their name goes, the note of who asked stays');
select is(pg_temp.row_of('of dave'), 'Test Bob | Made-up note of dave | Test Dave', 'the same letters typed by somebody else are not theirs');
select pg_temp.organiser('dave');
update public.bookings set table_name = 'Test Dave' where id = (select id from b where n = 'told');

-- Rows from before the column -----------------------------------------------------------------------------------------
select pg_temp.book('older, carol', 'dave', 'Test Carol', 'Made-up note of dave');
select pg_temp.book('older, spaces', 'dave', ' Test Carol ', null);
select pg_temp.book('older, asked', 'carol', 'Made-up typed', 'Made-up note of carol');
select pg_temp.book('older, somebody else', 'dave', 'Test Caroline', 'Made-up note of dave');
insert into public.plans (id, organiser_id, title, status, plan_date) values
  ('00000000-0000-4000-8000-000000000a77', pg_temp.uid('fran'), 'Test other', 'voting', current_date + 3),
  ('00000000-0000-4000-8000-000000000a78', pg_temp.uid('fran'), 'Test left', 'voting', current_date + 3);
select pg_temp.book('older, other plan', 'fran', 'Test Carol', null);
select pg_temp.book('older, plan they left', 'fran', 'Test Carol', null);
update public.bookings set plan_id = '00000000-0000-4000-8000-000000000a77' where id = (select id from b where n = 'older, other plan');
update public.bookings set plan_id = '00000000-0000-4000-8000-000000000a78' where id = (select id from b where n = 'older, plan they left');
update public.bookings set name_by = null where id in (select id from b where n like 'older%');
select private.name_older_bookings();
insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
select pg_temp.uid('carol'), 'booking_send', 'bookings', id, '{"partySize": 2}', '', now() + interval '5 minutes' from b where n = 'older, plan they left';
select private.delete_account(pg_temp.uid('carol'));
select is(pg_temp.row_of('older, asked'), '- | - | -', 'an older row: whatever they typed themselves goes');
-- Until this round the first name decided here. Whose it is comes from the record now: dave and fran typed these.
select is(pg_temp.row_of('older, carol'), 'Test Carol | Made-up note of dave | Test Dave', 'the same first name, typed by somebody who stays: it stays');
select is(pg_temp.row_of('older, spaces'), ' Test Carol  | - | Test Dave', '...also with spaces around it');
select is(pg_temp.row_of('older, plan they left'), 'Test Carol | - | Test Fran', '...and in a plan they left');
select is(pg_temp.row_of('older, somebody else'), 'Test Caroline | Made-up note of dave | Test Dave', '...and a longer name');
select is(pg_temp.row_of('older, other plan'), 'Test Carol | - | Test Fran', '...and in a plan they had no part in');

-- The one who asked goes, the new organiser's name stays.
select private.delete_account(pg_temp.uid('alice'));
select is(pg_temp.row_of('told'), 'Test Dave | - | Test Dave', 'who asked is deleted: their note goes, the organiser''s own name stays');

-- A request to the desk -------------------------------------------------------------------------------------------------
create temp table d (n text primary key, id uuid not null default gen_random_uuid());
insert into d (n) values ('open'), ('handled'), ('of fran');
alter table public.booking_desk_requests disable trigger booking_desk_requests_insert;
insert into public.booking_desk_requests (id, plan_id, kind, place_id, requested_slot, party_size, note, asked_by, asked_at, alarm_at, status, handled_by, handled_at)
select d.id, pg_temp.id('plan'), x.kind, pg_temp.id('P1'), now() + interval '2 days', 2, 'Made-up words ' || d.n, pg_temp.uid(x.who), now(), now() + interval '15 minutes',
       x.status, pg_temp.uid(x.by), case when x.status <> 'open' then now() end
  from d join (values ('open', 'hold', 'dave', 'open', null), ('handled', 'change', 'dave', 'handled', 'mo'), ('of fran', 'change', 'fran', 'dropped', null)) x (n, kind, who, status, by) using (n);
alter table public.booking_desk_requests enable trigger booking_desk_requests_insert;
create or replace function pg_temp.desk() returns text language sql as $$
  select string_agg(concat_ws(' ', d.n || ':', coalesce(r.note, '-'), coalesce(r.asked_by::text, 'nobody'), coalesce(r.handled_by::text, 'nobody'), r.status), '; ' order by d.n)
    from public.booking_desk_requests r join d on d.id = r.id $$;
create temp table desk_before as select pg_temp.desk() as was, (select jsonb_agg(to_jsonb(r) - 'asked_by' - 'handled_by' - 'note' - 'updated_at' order by r.id) from public.booking_desk_requests r) as rest;

select throws_ok(format($$update public.booking_desk_requests set %s where id = (select id from d where n = 'handled')$$, x), '42501', null, 'not while the account is there: ' || x)
  from unnest(array['asked_by = null', 'note = null', 'asked_by = null, note = null', 'handled_by = null', $$note = 'x'$$, $$asked_by = pg_temp.uid('fran')$$,
                    'asked_by = null, party_size = 3']) x;
select pg_temp.service();
select throws_ok($$update public.booking_desk_requests set asked_by = null, note = null$$, '42501', null, 'the service key cannot either');
reset role;
select set_config('tonightly.audit_retention', 'on', true);
select throws_ok($$update public.booking_desk_requests set asked_by = null, note = null where id = (select id from d where n = 'open')$$, '42501', null, '...nor with the clean-up''s setting on');
select set_config('tonightly.audit_retention', 'off', true);
select is(pg_temp.desk(), (select was from desk_before), 'nothing has changed');

update public.users set deleted_at = now() - interval '1 minute' where id = pg_temp.uid('dave');
select is(private.retention_sweep() ->> 'users.deleted', '1', 'an account that asked the desk for a table is deleted when its time has come');
select is(pg_temp.desk(), format('handled: - nobody %s handled; of fran: Made-up words of fran %s nobody dropped; open: - nobody nobody open', pg_temp.uid('mo'), pg_temp.uid('fran')),
          'the person and the note are gone; somebody else''s request is whole');
select lives_ok($$select private.delete_account(pg_temp.uid('mo'))$$, 'so is an account that handled one');
select is(pg_temp.desk(), format('handled: - nobody nobody handled; of fran: Made-up words of fran %s nobody dropped; open: - nobody nobody open', pg_temp.uid('fran')), '...and only that link goes');
select is((select jsonb_agg(to_jsonb(r) - 'asked_by' - 'handled_by' - 'note' - 'updated_at' order by r.id) from public.booking_desk_requests r), (select rest from desk_before),
          'when, where and for how many stay as they were');

-- Who may do it ---------------------------------------------------------------------------------------------------------
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['private.booking_name_by()']) f;
select ok(not has_function_privilege(r, 'private.delete_account(uuid,boolean)', 'execute'), r || ' cannot delete an account') from unnest(array['anon', 'authenticated']) r;

select * from finish();
rollback;
