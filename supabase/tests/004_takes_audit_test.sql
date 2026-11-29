-- Takes, privacy settings, staff queues, history and the hash-chained audit tables.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Takes -------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.takes'), 1::bigint, 'signed out, only the live Take shows');
select is(pg_temp.rows('carol', format('select 1 from public.takes where id = %L', pg_temp.id('take_pending'))), 0::bigint,
          'a Take waiting for moderation is hidden from others');
select is(pg_temp.rows('alice', 'select 1 from public.takes'), 2::bigint, 'the author sees their own Takes in any state');
select is(pg_temp.rows('mo', 'select 1 from public.takes'), 2::bigint, 'a moderator sees every Take');
select is(pg_temp.try('alice', format('update public.takes set overall = 5 where id = %L', pg_temp.id('take_live'))), '42501',
          'Takes are written through the API (caps, verification), not directly');
update public.user_profiles set privacy = privacy || '{"takes":"friends"}' where user_id = pg_temp.uid('alice');
select is(pg_temp.rows('anon', 'select 1 from public.takes'), 0::bigint, 'friends-only Takes are hidden from the public');
insert into public.follows values (pg_temp.uid('alice'), pg_temp.uid('bob')), (pg_temp.uid('bob'), pg_temp.uid('alice'));
select is(pg_temp.rows('bob', format('select 1 from public.takes where id = %L', pg_temp.id('take_live'))), 1::bigint,
          'a friend (both follow each other) sees them');
insert into public.follows values (pg_temp.uid('carol'), pg_temp.uid('alice'));
select is(pg_temp.rows('carol', 'select 1 from public.takes'), 0::bigint, 'a one-way follower does not');
insert into public.take_comments (take_id, author_id, body) values (pg_temp.id('take_live'), pg_temp.uid('bob'), 'Test comment');
select is(pg_temp.rows('anon', 'select 1 from public.take_comments'), 0::bigint, 'comments follow the Take''s visibility');
select is(pg_temp.rows('bob', 'select 1 from public.take_comments'), 1::bigint, '...so a friend sees them');
update public.user_profiles set privacy = privacy || '{"takes":"everyone"}' where user_id = pg_temp.uid('alice');

update public.takes set overall = 3.5 where id = pg_temp.id('take_live');
select is(pg_temp.rows('mo', format('select 1 from public.takes_history where row_id = %L and (row_data ->> ''overall'')::numeric = 4.5', pg_temp.id('take_live'))),
          1::bigint, 'an edit keeps the old version in takes_history');
select is(pg_temp.rows('alice', 'select 1 from public.takes_history'), 0::bigint, 'history is for moderators, not users');
select throws_ok($$ update public.takes set overall = 4.25 $$, '23514', null, 'scores are in half steps');

-- Visits ---------------------------------------------------------------------------------------------
insert into public.visits (user_id, place_id, visit_date, evidence, shared) values
  (pg_temp.uid('bob'), pg_temp.id('P1'), current_date, 'self', true),
  (pg_temp.uid('bob'), pg_temp.id('P1'), current_date - 1, 'self', false);
select is(pg_temp.rows('bob', 'select 1 from public.visits'), 2::bigint, 'you see all your own visits');
select is(pg_temp.rows('alice', 'select 1 from public.visits'), 1::bigint, 'a friend sees only shared visits');
select is(pg_temp.rows('carol', 'select 1 from public.visits'), 0::bigint, 'a stranger sees none (default: friends)');

-- Staff queues -------------------------------------------------------------------------------------
insert into public.candidates (id, kind, fields, source_id)
values ('00000000-0000-4000-8000-00000000ca11', 'event', '{}', (select id from public.sources where key = 'partner'));
insert into public.verification_queue (candidate_id, reason_codes, due_by)
values ('00000000-0000-4000-8000-00000000ca11', array['new_venue'], now() + interval '2 hours');
insert into public.takedown_requests (channel, scope, requester_contact_enc, received_at)
values ('email', 'item', '\x01', now() - interval '1 hour');
select is(pg_temp.rows('sam', 'select 1 from public.verification_queue'), 1::bigint, 'a curator sees the verification queue');
select is(pg_temp.rows('carol', 'select 1 from public.verification_queue'), 0::bigint, 'a user does not');
select is(pg_temp.rows('vince', 'select 1 from public.verification_queue'), 0::bigint, 'venue staff do not');
select is(pg_temp.rows('sam', 'select 1 from public.takedown_requests'), 1::bigint, 'a curator sees takedowns');
select is(pg_temp.rows('mo', 'select 1 from public.takedown_requests'), 0::bigint, 'a moderator does not (not their queue)');
select is((select due_at - received_at from public.takedown_requests), interval '24 hours', 'a takedown is due 24 hours after it arrives');
update public.takedown_requests set due_at = due_at + interval '3 days';
select is((select due_at - received_at from public.takedown_requests), interval '24 hours', 'and the deadline cannot be pushed back');
select throws_ok($$ update public.takedown_requests set state = 'rejected' $$, '23514', null, 'a rejection needs a reason');

-- Agent history --------------------------------------------------------------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.my_agent_actions'), 1::bigint, 'a user sees what Tilly did for them');
select is(pg_temp.rows('alice', 'select 1 from public.my_agent_actions'), 0::bigint, 'and not what Tilly did for others');
select is(pg_temp.rows('bob', 'select 1 from public.agent_actions'), 0::bigint, 'the full log (digests, costs) is staff only');
select is(pg_temp.rows('fran', 'select 1 from public.agent_actions'), 1::bigint, 'the founder reads the full log');

-- Audit chains: append-only for everyone, and tampering shows ---------------------------------------
insert into public.agent_actions (actor, on_behalf_of, action, result) values
  ('booking', pg_temp.uid('alice'), 'booking.transition', 'done'),
  ('booking', pg_temp.uid('alice'), 'whatsapp.sendTemplate', 'refused');
select is(private.verify_chain('agent_actions'), null, 'the agent_actions chain checks out');
select is(private.verify_chain('booking_events'), null, 'the booking_events chain checks out');
select is(private.verify_chain('payment_events'), null, 'the payment_events chain checks out');
select is(private.verify_chain('audit_log'), null, 'the audit_log chain checks out');
select is((select count(*)::int from public.agent_actions a join public.agent_actions b on b.seq = a.seq + 1 where b.prev_hash = a.row_hash),
          (select count(*)::int - 1 from public.agent_actions), 'each row carries the hash of the row before it');
select is(pg_temp.try('service', 'update public.agent_actions set result = ''done'''), '42501', 'the service key cannot change an audit row');
select is(pg_temp.try('service', 'delete from public.agent_actions'), '42501', 'or delete one');
select throws_ok($$ update public.agent_actions set result = 'done' $$, '42501', null, 'nor can the database owner through SQL');
select throws_ok($$ truncate public.agent_actions $$, '42501', null, 'truncate is refused');
select throws_ok($$ truncate public.booking_events $$, '42501', null, 'truncate is refused on booking_events');
insert into public.payment_events (intent_id, kind) values (pg_temp.id('intent'), 'callback');
insert into public.venue_changes (place_id, type) values (pg_temp.id('P1'), 'new_menu');
select throws_ok($$ delete from public.payment_events $$, '42501', null, 'payment_events is append-only');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'the audit log is append-only');
select throws_ok($$ delete from public.venue_changes $$, '42501', null, 'venue changes are append-only');
set local tonightly.audit_retention = 'on';
select throws_ok($$ delete from public.agent_actions $$, '42501', null, 'the retention switch cannot delete rows younger than 7 years');
reset tonightly.audit_retention;
select is(private.trim_audit('agent_actions'), 0::bigint, 'nothing is old enough for the retention job to trim');

select is((select array_agg(seq order by seq) from public.agent_actions), array[1::bigint, 2, 3],
          'positions are handed out one by one with no gaps');
select is(pg_temp.try('service', 'insert into public.audit_anchors (table_name, last_seq, last_hash, rows_removed) values (''agent_actions'', 1, ''\x00'', 1)'),
          '42501', 'the service key cannot plant an anchor');
select is(pg_temp.try('service', 'truncate public.agent_actions'), '42501', 'or truncate an audit table');
select is(pg_temp.try('service', 'create trigger x before insert on public.agent_actions for each row execute function private.block_any_delete()'),
          '42501', 'or add a trigger to one');
alter table public.agent_actions add column test_extra text;
select is(private.verify_chain('agent_actions'), null, 'adding a column later does not break the chain of old rows');
insert into public.agent_actions (actor, action, result, test_extra) values ('booking', 'booking.transition', 'done', 'x');
select is(private.verify_chain('agent_actions'), null, '...nor of new ones');
create temp table cp as select * from private.audit_checkpoint() where table_name = 'agent_actions';
select ok(private.chain_contains('agent_actions', (select last_seq from cp), (select last_hash from cp), (select taken_at from cp)),
          'the daily checkpoint is found in the chain');

-- Tampering needs the database owner to switch the guard off. Each kind is detected.
alter table public.agent_actions disable trigger agent_actions_append_only;
delete from public.agent_actions where seq = (select max(seq) from public.agent_actions);
alter table public.agent_actions enable trigger agent_actions_append_only;
select isnt(private.verify_chain('agent_actions'), null, 'deleting the newest row is detected (the head remembers it)');

select ok(not private.chain_contains('agent_actions', (select last_seq from cp), (select last_hash from cp), (select taken_at from cp)),
          'and the outside checkpoint no longer matches');
alter table public.agent_actions disable trigger agent_actions_append_only;
update public.agent_actions set result = 'done' where result = 'refused';
alter table public.agent_actions enable trigger agent_actions_append_only;
select isnt(private.verify_chain('agent_actions'), null, 'an edited audit row breaks the chain and is found');

-- The owner deletes old rows and plants an anchor that explains them away: the recent outside copy still disagrees.
alter table public.agent_actions disable trigger agent_actions_append_only;
delete from public.agent_actions;
alter table public.agent_actions enable trigger agent_actions_append_only;
insert into public.audit_anchors (table_name, last_seq, last_hash, rows_removed)
select 'agent_actions', h.last_seq, h.last_hash, 3 from private.audit_heads h where h.table_name = 'agent_actions';
select ok(not private.chain_contains('agent_actions', (select last_seq from cp), (select last_hash from cp), (select taken_at from cp)),
          'a planted anchor cannot explain away rows newer than 7 years: the outside copy still disagrees');
select is(pg_temp.try('service', 'select private.sweep_step(''select 1'')'), '42501', 'the service key cannot run SQL through the sweep helper');
select is(pg_temp.try('service', 'select private.make_audit(''places'')'), '42501', 'or call the audit-table builder');
select is(pg_temp.try('service', 'select * from private.audit_heads'), '42501', 'or read the chain heads directly');
select is(pg_temp.try('service', 'select private.verify_chain(''audit_log'')'), 'ok', 'but it can check a chain');

select * from finish();
rollback;
