-- pxleftshare: a deleted account leaves its part in every bill, with no name and no ID.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.g(n text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $$;
create function pg_temp.person(n text, nm text) returns void language sql as $$
  insert into auth.users (id) values (pg_temp.g(n)) on conflict do nothing;
  insert into public.users (id, first_name) values (pg_temp.g(n), nm) on conflict (id) do update set first_name = excluded.first_name $$;
select pg_temp.person('d01', 'Sal'), pg_temp.person('d02', 'Sal'), pg_temp.person('d03', 'Al');

-- Bob paid. Two people called Sal owe the same; Al owes less. A guest owes too.
insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to, status, pay_to_number, draft, created_at)
values (pg_temp.g('901'), pg_temp.id('plan'), pg_temp.uid('bob'), 700000, 'KES', 'custom', 'organiser', 'open', '+254700000001',
        jsonb_build_object('mode', 'custom', 'members', jsonb_build_array(pg_temp.uid('bob'), pg_temp.g('d01'), pg_temp.g('d02'), pg_temp.g('d03')),
          'fixed', jsonb_build_array(jsonb_build_object('memberId', pg_temp.g('d01'), 'shillings', 2000))), now() - interval '1 hour');
insert into public.square_up_shares (square_up_id, user_id, amount_minor, state, paid_in) values
  (pg_temp.g('901'), pg_temp.uid('bob'), 200000, 'confirmed', null),
  (pg_temp.g('901'), pg_temp.g('d01'), 200000, 'marked_paid', 'mpesa'),
  (pg_temp.g('901'), pg_temp.g('d02'), 200000, 'owed', null),
  (pg_temp.g('901'), pg_temp.g('d03'), 50000, 'owed', null);
insert into public.square_up_guest_shares (square_up_id, first_name, amount_minor) values (pg_temp.g('901'), 'Zed', 50000);
insert into public.plan_messages (id, plan_id, author_id, body) values
  (pg_temp.g('701'), pg_temp.id('plan'), pg_temp.uid('bob'), 'Square up: KSh 7,000 in all. Sal KSh 2,000, Sal KSh 2,000, Al KSh 500, Zed KSh 500. Please send it to Bob on M-Pesa: +254 700 000 001.'),
  (pg_temp.g('702'), pg_temp.id('plan'), pg_temp.uid('bob'), 'Al KSh 500 is what I wrote myself');
create function pg_temp.chat() returns text language sql as $$ select body from public.plan_messages where id = pg_temp.g('701') $$;
create function pg_temp.total() returns bigint language sql as $$
  select (select coalesce(sum(amount_minor), 0) from public.square_up_shares where square_up_id = pg_temp.g('901'))::bigint
       + (select coalesce(sum(amount_minor), 0) from public.square_up_guest_shares where square_up_id = pg_temp.g('901'))::bigint $$;

create temp table gone as select private.delete_account(pg_temp.g('d01')) as r;
select is((select r ->> 'square_up_parts_kept' from gone), '1', 'the report counts the part');
select is(pg_temp.total(), 700000::bigint, 'the parts still add up to the bill');
select results_eq($$ select amount_minor, state, paid_in, guest_id, first_name, paid_bill from public.square_up_guest_shares where square_up_id = pg_temp.g('901') and left_account $$,
  $$ values (200000::bigint, 'marked_paid', 'mpesa', null::uuid, null::text, false) $$, 'the amount and what was said about paying stay; no name, no ID');
select ok((select draft::text not like '%' || pg_temp.g('d01') || '%' from public.square_ups where id = pg_temp.g('901')), 'their ID is out of the saved split');
select is(pg_temp.chat(), 'Square up: KSh 7,000 in all. Sal KSh 2,000, Someone who left KSh 2,000, Al KSh 500, Zed KSh 500. Please send it to Bob on M-Pesa: +254 700 000 001.',
  'the chat: one of two people with the same name and amount');
select private.delete_account(pg_temp.g('d02'));
select is(pg_temp.chat(), 'Square up: KSh 7,000 in all. Someone who left KSh 2,000, Someone who left KSh 2,000, Al KSh 500, Zed KSh 500. Please send it to Bob on M-Pesa: +254 700 000 001.', '...then the other');

-- An account removed without delete_account keeps its part too.
delete from public.users where id = pg_temp.g('d03');
select is(pg_temp.total(), 700000::bigint, 'removed any other way: the parts still add up');
select ok(pg_temp.chat() not like '%Al KSh%', '...and the name is out of the bill message');
select is((select body from public.plan_messages where id = pg_temp.g('702')), 'Al KSh 500 is what I wrote myself', 'what somebody typed themselves is left');
select is((select status || ':' || pay_to_number from public.square_ups where id = pg_temp.g('901')), 'open:+254700000001', 'the bill stays open');

-- The person who paid.
select private.delete_account(pg_temp.uid('bob'));
select is(pg_temp.total(), 700000::bigint, 'the payer goes: the parts still add up');
select is((select count(*)::int from public.square_up_guest_shares where square_up_id = pg_temp.g('901') and paid_bill), 1, '...and their line is marked as the payer''s');
select is((select count(*)::int from public.square_up_shares where square_up_id = pg_temp.g('901')), 0, 'nothing is left under an account');

select throws_ok($$ update public.square_up_guest_shares set first_name = 'Sal' where left_account $$, '23514', null, 'such a part can never have a name');
select isnt(pg_temp.try('carol', $$select private.keep_parts_of_bills('00000000-0000-4000-8000-0000000ca201')$$), 'ok', 'the apps cannot run it');
select isnt(pg_temp.try('service', $$select private.keep_parts_of_bills('00000000-0000-4000-8000-0000000ca201')$$), 'ok', '...nor the API on its own');

-- The names a part went by. d11 was "Kip" when it was posted and is "Kit" now; d12 was "Kit" once too, but was posted as "Lee".
insert into auth.users (id) values (pg_temp.g('d10')), (pg_temp.g('d11')), (pg_temp.g('d12')) on conflict do nothing;
select pg_temp.person('d10', 'Payer'), pg_temp.person('d11', 'Kip'), pg_temp.person('d12', 'Kit');
insert into public.square_ups (id, plan_id, created_by, total_minor, currency, mode, pay_to, status, created_at)
values (pg_temp.g('902'), pg_temp.id('plan'), pg_temp.g('d10'), 600000, 'KES', 'even', 'organiser', 'settled', now() - interval '30 minutes');
insert into public.square_up_shares (square_up_id, user_id, amount_minor) values
  (pg_temp.g('902'), pg_temp.g('d10'), 200000), (pg_temp.g('902'), pg_temp.g('d11'), 200000), (pg_temp.g('902'), pg_temp.g('d12'), 200000);
update public.users set first_name = 'Lee' where id = pg_temp.g('d12');
insert into public.plan_messages (id, plan_id, author_id, body) values
  (pg_temp.g('703'), pg_temp.id('plan'), pg_temp.g('d10'), 'Square up: KSh 6,000 in all. Kip KSh 2,000, Lee KSh 2,000. Please send it to Payer on M-Pesa: +254 700 000 001.');
update public.users set first_name = 'Kit' where id = pg_temp.g('d11');
create function pg_temp.names(n text) returns text[] language sql as $$ select names from public.square_up_shares where square_up_id = pg_temp.g('902') and user_id = pg_temp.g(n) $$;
select is(pg_temp.names('d11'), array['Kip', 'Kit'], 'a part keeps the names it went by');
select isnt(pg_temp.try('carol', 'select names from public.square_up_shares'), 'ok', '...which the apps cannot read');
select is(pg_temp.try('carol', 'select amount_minor, paid_in from public.square_up_shares'), 'ok', '...while the rest reads as before');
select private.delete_account(pg_temp.g('d11'));
create function pg_temp.chat3() returns text language sql as $$ select body from public.plan_messages where id = pg_temp.g('703') $$;
select is(pg_temp.chat3(), 'Square up: KSh 6,000 in all. Someone who left KSh 2,000, Lee KSh 2,000. Please send it to Payer on M-Pesa: +254 700 000 001.', 'the name they were posted under goes');

-- Somebody else once had the name this person was posted under: it goes all the same.
select pg_temp.person('d13', 'Mo'), pg_temp.person('d14', 'Ann');
insert into public.square_up_shares (square_up_id, user_id, amount_minor) values (pg_temp.g('902'), pg_temp.g('d13'), 90000), (pg_temp.g('902'), pg_temp.g('d14'), 90000);
insert into public.plan_messages (id, plan_id, author_id, body) values
  (pg_temp.g('704'), pg_temp.id('plan'), pg_temp.g('d10'), 'Square up: KSh 6,000 in all. Mo KSh 900, Ann KSh 900. Please send it to Payer on M-Pesa: +254 700 000 001.');
update public.users set first_name = 'Mo' where id = pg_temp.g('d14');
select private.delete_account(pg_temp.g('d13'));
select is((select body from public.plan_messages where id = pg_temp.g('704')),
  'Square up: KSh 6,000 in all. Someone who left KSh 900, Ann KSh 900. Please send it to Payer on M-Pesa: +254 700 000 001.', 'a name somebody else has had since does not keep it there');

-- The Plan goes, and its chat with it: the names have no use.
update public.square_ups set plan_id = null where id = pg_temp.g('902');
select is(pg_temp.names('d12'), '{}'::text[], 'the Plan is gone: no names are kept');
update public.users set first_name = 'Leo' where id = pg_temp.g('d12');
select is(pg_temp.names('d12'), '{}'::text[], '...and none are added');

select * from finish();
rollback;
