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

select * from finish();
rollback;
