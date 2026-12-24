-- pf37a: account deletion also removes the pay-to number, the person's ID in Square up drafts, and photos
-- uploaded for a Take but never posted. A payer who leaves a Plan has their open Square up cancelled.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.g(n text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
create function pg_temp.up(who text, n text) returns text language sql immutable as $$ select pg_temp.uid(who) || '/' || pg_temp.g(n) || '.jpg' $$;
create function pg_temp.queued(p text) returns int language sql as $$
  select count(*)::int from public.storage_deletions where path = p and done_at is null $$;
create function pg_temp.su(n text, who text, plan uuid, st text) returns void language sql as $$
  insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to, status, pay_to_number, draft)
  values (pg_temp.g(n), plan, pg_temp.uid(who), 1000, 'KES', 'by_item', 'organiser', st, case st when 'open' then '+254700000001' end,
          jsonb_build_object('mode', 'by_item', 'members', jsonb_build_array(pg_temp.uid(who), pg_temp.uid('dave')),
            'items', jsonb_build_array(jsonb_build_object('id', '1', 'sharedBy', jsonb_build_array(pg_temp.uid(who))))));
  insert into public.square_up_shares (square_up_id, user_id, amount_minor)
  select pg_temp.g(n), pg_temp.uid(w), 500 from unnest(array[who, 'dave']) w $$;

-- Carol joins, so the Plan outlives the others.
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.id('plan'), pg_temp.uid('carol'), 'member', 'in');

-- A payer leaves -------------------------------------------------------------------------------------------
select pg_temp.su('901', 'bob', pg_temp.id('plan'), 'open');
select pg_temp.su('902', 'bob', pg_temp.id('plan'), 'settled');
delete from public.plan_members where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('dave');
select is((select status from public.square_ups where id = pg_temp.g('901')), 'open', 'someone else leaving does not touch the Square up');
delete from public.plan_members where plan_id = pg_temp.id('plan') and user_id = pg_temp.uid('bob');
select is((select status || ':' || coalesce(pay_to_number, '-') from public.square_ups where id = pg_temp.g('901')), 'cancelled:-',
          'the payer leaves: the open Square up is cancelled and the number cleared');
select ok((select draft::text not like '%' || pg_temp.uid('bob') || '%' from public.square_ups where id = pg_temp.g('901')), '...and their ID is out of the split');
select ok((select payer_gone from public.square_ups where id = pg_temp.g('901')), '...and marked, so the others still read it');
select is((select status || ':' || payer_gone from public.square_ups where id = pg_temp.g('902')), 'settled:false', 'a settled one stays settled');

-- A payer deletes their account ------------------------------------------------------------------------------
select pg_temp.su('903', 'alice', pg_temp.id('plan'), 'open');
select pg_temp.su('904', 'alice', pg_temp.id('party'), 'settled');
select pg_temp.su('909', 'alice', pg_temp.id('plan'), 'cancelled');
insert into public.upload_links (bucket, path, user_id, created_at)
select 'takes', pg_temp.up('alice', n), pg_temp.uid('alice'), now() - interval '1 day' from unnest(array['801', '802']) n;
insert into public.upload_links (bucket, path, user_id) values ('takes', pg_temp.up('alice', '803'), pg_temp.uid('alice'));
insert into public.upload_links (bucket, path, user_id, created_at) values ('takes', pg_temp.up('carol', '804'), pg_temp.uid('carol'), now() - interval '1 day');
insert into public.take_media (take_id, storage_path) values (pg_temp.id('take_live'), pg_temp.up('alice', '801'));
create temp table gone as select private.delete_account(pg_temp.uid('alice'), true) as r;

select is((select count(*)::int from public.square_ups where pay_to_number is not null), 0, 'no pay-to number is left');
select is((select status || ':' || (created_by is null)::text from public.square_ups where id = pg_temp.g('903')), 'cancelled:true', 'the open one is cancelled');
select ok((select payer_gone from public.square_ups where id = pg_temp.g('903')), '...and marked, so the others still read it');
select ok((select not payer_gone from public.square_ups where id = pg_temp.g('909')), 'one dropped by hand before is not');
select is((select status || ':' || (created_by is null)::text from public.square_ups where id = pg_temp.g('904')), 'settled:true', 'a settled one stays, without them');
select is((select count(*)::int from public.square_ups where draft::text like '%' || pg_temp.uid('alice') || '%'), 0, 'their ID is in no split');
select is((select draft -> 'members' ->> 1 from public.square_ups where id = pg_temp.g('904')), pg_temp.uid('dave')::text, 'the others stay in the split');
select is((select count(*)::int from public.take_media where take_id = pg_temp.id('take_live')), 1, 'keep my reviews: a posted photo stays');   -- under a new name (pxeight)
select is(pg_temp.queued(pg_temp.up('alice', '802')), 1, 'a photo never posted is queued');
select is((select from_table from public.storage_deletions where path = pg_temp.up('alice', '802')), 'take_media', '...for the bucket of Take photos');
select ok((select (r -> 'storage_paths') ? pg_temp.up('alice', '802') from gone), '...and named in the answer');
select is((select count(*)::int from private.storage_deletions_due(1000) where path = pg_temp.up('alice', '802')), 1, 'the worker gets it at once');
select is(pg_temp.queued(pg_temp.up('alice', '803')), 1, 'one whose link still works is queued too');
select is((select count(*)::int from private.storage_deletions_due(1000) where path = pg_temp.up('alice', '803')), 0, '...and waits until the link runs out');
select is(pg_temp.queued(pg_temp.up('carol', '804')), 0, 'other people''s uploads are left alone');

-- A member (not the payer) deletes their account: the live Square up goes on without their ID.
select pg_temp.su('905', 'carol', pg_temp.id('plan'), 'open');
select private.delete_account(pg_temp.uid('dave'));
select is((select status || ':' || pay_to_number from public.square_ups where id = pg_temp.g('905')), 'open:+254700000001', 'someone else''s Square up stays open');
select is((select count(*)::int from public.square_ups where draft::text like '%' || pg_temp.uid('dave') || '%'), 0, '...without the ID of the member who deleted their account');

-- The last person who owes deletes their account ---------------------------------------------------------------
create function pg_temp.person(n text) returns void language sql as $$
  insert into auth.users (id) values (pg_temp.g(n)) on conflict do nothing;
  insert into public.users (id, first_name) values (pg_temp.g(n), 'Test ' || n) on conflict do nothing $$;
select pg_temp.person(n) from unnest(array['d01', 'd02', 'd03', 'd04']) n;
insert into public.square_up_guest_shares (square_up_id, first_name, amount_minor, state) values (pg_temp.g('905'), 'Test guest', 500, 'marked_paid');
update public.square_up_shares set state = 'confirmed' where square_up_id = pg_temp.g('905');
insert into public.square_up_shares (square_up_id, user_id, amount_minor) values (pg_temp.g('905'), pg_temp.g('d01'), 500);
select private.delete_account(pg_temp.g('d01'));
select is((select status from public.square_ups where id = pg_temp.g('905')), 'open', 'a guest still owes: it stays open');
update public.square_up_guest_shares set state = 'confirmed' where square_up_id = pg_temp.g('905');
insert into public.square_up_shares (square_up_id, user_id, amount_minor) values (pg_temp.g('905'), pg_temp.g('d02'), 500);
select private.delete_account(pg_temp.g('d02'));
select is((select status || ':' || coalesce(pay_to_number, '-') from public.square_ups where id = pg_temp.g('905')), 'open:+254700000001', 'the last one who owes goes: the part is still owed, so it stays open (pxleftshare)');
select is((select count(*)::int from public.square_up_guest_shares where square_up_id = pg_temp.g('905') and left_account and state = 'owed'), 1, '...with their part');
update public.square_up_guest_shares set state = 'waived' where square_up_id = pg_temp.g('905') and state = 'owed';
select private.settle_square_ups(array[pg_temp.g('905')]);
select is((select status || ':' || coalesce(pay_to_number, '-') from public.square_ups where id = pg_temp.g('905')), 'settled:-', 'let off: nobody owes any more, so it is settled and the number is cleared');

-- An account removed without delete_account, and a deleted Plan ------------------------------------------------
insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to, status, pay_to_number, draft)
values (pg_temp.g('906'), pg_temp.id('plan'), pg_temp.g('d03'), 1000, 'KES', 'even', 'organiser', 'open', '+254700000001', jsonb_build_object('members', jsonb_build_array(pg_temp.g('d03'))));
delete from public.users where id = pg_temp.g('d03');
select is((select status || ':' || coalesce(pay_to_number, '-') || ':' || payer_gone from public.square_ups where id = pg_temp.g('906')), 'cancelled:-:true', 'the payer''s row goes any other way: closed, number cleared, still readable');
select ok((select draft::text not like '%' || pg_temp.g('d03') || '%' from public.square_ups where id = pg_temp.g('906')), '...and their ID is out of the split');
insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to, status, pay_to_number)
values (pg_temp.g('907'), pg_temp.id('party'), pg_temp.g('d04'), 1000, 'KES', 'even', 'organiser', 'open', '+254700000001');
delete from public.plans where id = pg_temp.id('party');
select is((select status || ':' || coalesce(pay_to_number, '-') || ':' || payer_gone from public.square_ups where id = pg_temp.g('907')), 'cancelled:-:false', 'its Plan is deleted: closed and the number cleared');
select isnt(pg_temp.try('carol', $$select private.settle_square_ups('{}')$$), 'ok', 'the apps cannot settle one directly');

-- The nightly clean-up, for everyone ---------------------------------------------------------------------------
insert into public.takes (id, place_id, author_id, overall) values (pg_temp.g('f21'), pg_temp.id('P1'), pg_temp.uid('carol'), 4);
insert into public.take_media (take_id, storage_path) values (pg_temp.g('f21'), pg_temp.up('carol', '805'));
insert into public.upload_links (bucket, path, user_id, created_at) values
  ('takes', pg_temp.up('carol', '805'), pg_temp.uid('carol'), now() - interval '3 days'),
  ('takes', pg_temp.up('carol', '806'), pg_temp.uid('carol'), now() - interval '3 days'),
  ('avatars', pg_temp.up('carol', '807'), pg_temp.uid('carol'), now() - interval '3 days');
select is(pg_temp.try('service', $$select private.queue_unposted_uploads(null, interval '2 days')$$), 'ok', 'the worker can run it');
select is(pg_temp.queued(pg_temp.up('carol', '806')), 1, 'an old upload never posted is queued');
select is(pg_temp.queued(pg_temp.up('carol', '804')), 0, 'a day-old one is not');
select is(pg_temp.queued(pg_temp.up('carol', '805')), 0, 'a posted one is not');
select is(pg_temp.queued(pg_temp.up('carol', '807')), 0, 'a profile photo is not');
select is(private.queue_unposted_uploads(null, interval '2 days'), 0::bigint, 'a second run finds nothing');
select isnt(pg_temp.try('carol', $$select private.queue_unposted_uploads(null, interval '0')$$), 'ok', 'the apps cannot');

select * from finish();
rollback;
