-- Data export, account deletion (both Take choices) and the retention sweep, on fixture accounts.
begin;
select * from no_plan();
\ir _fixtures.psql

-- More of bob's data across tables, so export and deletion have something to find.
insert into public.devices (user_id, push_token, platform) values (pg_temp.uid('bob'), 'test-token-bob', 'android');
insert into public.take_drafts (author_id, draft_text) values (pg_temp.uid('bob'), 'Test draft');
insert into public.takes (place_id, author_id, overall, body) values (pg_temp.id('P1'), pg_temp.uid('bob'), 4, 'Bob test take');
insert into public.user_sensitive (user_id, diet) values (pg_temp.uid('bob'), array['vegan']);
insert into public.saves (user_id, place_id) values (pg_temp.uid('bob'), pg_temp.id('P1'));
insert into public.consents (user_id, type, granted, wording_version, surface)
values (pg_temp.uid('bob'), 'contacts', true, 'v1', 'settings');
insert into pseudo.pseudonym_keys (user_id) values (pg_temp.uid('bob'));
create temp table bob_key as select pseudo_id from pseudo.pseudonym_keys where user_id = pg_temp.uid('bob');
insert into public.agent_runs (id, agent, user_id, trigger) values ('00000000-0000-4000-8000-0000000a6e01', 'finder', pg_temp.uid('bob'), 'ask');
insert into public.ask_texts (run_id, body) values ('00000000-0000-4000-8000-0000000a6e01', 'Test ask text');
insert into public.data_requests (user_id, type) values (pg_temp.uid('bob'), 'delete');

insert into public.whatsapp_contacts (id, phone_hash, user_id) values ('00000000-0000-4000-8000-0000000c0a01', 'test-hash-bob', pg_temp.uid('bob'));
insert into public.whatsapp_messages (contact_id, direction, body) values ('00000000-0000-4000-8000-0000000c0a01', 'inbound', 'BOB-WA-BODY');
insert into public.take_media (take_id, storage_path) select id, 'takes/bob-photo.jpg' from public.takes where body = 'Bob test take';
insert into public.collections (id, owner_id, title) values ('00000000-0000-4000-8000-0000000c0b01', pg_temp.uid('bob'), 'Bob list');
insert into public.collection_items (collection_id, place_id, note) values ('00000000-0000-4000-8000-0000000c0b01', pg_temp.id('P1'), 'BOB-NOTE');
insert into public.refunds (intent_id, amount_minor, reason, who_acts, due_by) values (pg_temp.id('intent'), 300000, 'venue_declined', 'partner', now());
insert into public.blocks values (pg_temp.uid('carol'), pg_temp.uid('bob'));
insert into public.contact_matches values (pg_temp.uid('dave'), pg_temp.uid('bob'));
update public.users set photo_path = 'avatars/bob.jpg' where id = pg_temp.uid('bob');
update public.places set claimed_by = pg_temp.uid('bob') where id = pg_temp.id('P1');
-- An edit made on bob's behalf, so a history row names bob.
select set_config('tonightly.actor', pg_temp.uid('bob')::text, true);
update public.places set description = 'Edited for bob' where id = pg_temp.id('P1');
select set_config('tonightly.actor', '', true);

-- Export ---------------------------------------------------------------------------------------
create temp table export as select private.export_user_data(pg_temp.uid('bob')) as doc;
select is((select doc #>> '{account,first_name}' from export), 'Test Bob', 'the export has the account');
select ok((select doc -> 'tables' ? 'user_sensitive.user_id' from export), 'the export has the sensitive profile');
select ok((select doc -> 'tables' ? 'votes.user_id' from export), 'the export has votes');
select ok((select doc -> 'tables' ? 'plan_private_needs.user_id' from export), 'the export has private needs');
select ok((select doc -> 'tables' ? 'takes.author_id' from export), 'the export has Takes');
select ok((select doc -> 'tables' ? 'consents.user_id' from export), 'the export has consent records');
select ok((select doc -> 'tables' ? 'payment_intents.payer_id' from export), 'the export has payments');
select ok((select doc -> 'tables' ? 'agent_actions.on_behalf_of' from export), 'the export has what Tilly did');
select ok((select doc::text like '%Test ask text%' from export), 'the export has the raw words the user said to Tilly');
select ok((select doc::text like '%BOB-WA-BODY%' from export), 'the export has their WhatsApp messages');
select ok((select doc::text like '%bob-photo.jpg%' from export), 'the export has their Take photos');
select ok((select doc::text like '%BOB-NOTE%' from export), 'the export has the notes on their lists');
select ok((select doc -> 'tables' ? 'refunds' from export), 'the export has refunds owed to them');
select ok(not (select doc -> 'tables' ? 'blocks.blocked_id' from export), 'the export does not say who blocked them');
select ok(not (select doc -> 'tables' ? 'contact_matches.matched_user_id' from export), 'or who has their number');
select ok(not (select doc::text like '%Test Alice%' from export), 'the export holds nothing about other people''s names');
select is(pg_temp.try('bob', format('select private.export_user_data(%L)', pg_temp.uid('alice'))), '42501',
          'a user cannot export someone else''s data (only the API can call it)');

-- Deletion: bob deletes the account and asks for the Takes to be removed ---------------------------------------
select is(pg_temp.try('bob', format('select private.delete_account(%L)', pg_temp.uid('alice'))), '42501',
          'a user cannot call account deletion directly');
create temp table del as select private.delete_account(pg_temp.uid('bob'), false) as r;
select is((select (r ->> 'takes_deleted')::int from del), 1, 'their Take is deleted');
select is((select count(*)::int from public.users where id = pg_temp.uid('bob')), 0, 'the account row is gone');
select is((select count(*)::int from auth.users where id = pg_temp.uid('bob')), 0, 'the sign-in account (and its sessions) is gone');
select is((select count(*)::int from pseudo.pseudonym_keys where user_id = pg_temp.uid('bob')), 0,
          'the pseudonym key is gone, so warehouse rows can no longer be linked');
select is((select count(*)::int from public.ask_texts where run_id = '00000000-0000-4000-8000-0000000a6e01'), 0, 'raw Ask text is gone');
select is((select count(*)::int from public.plan_messages where body = 'Test message'), 0, 'chat lines are gone');
select is((select count(*)::int from public.takes_history where row_data ->> 'body' = 'Bob test take'), 0, 'no old version of the Take is left');

-- Nothing that links to bob is left, except the records kept on purpose as bare IDs.
create temp table leftovers as select c.table_name, c.column_name, c.kept_after_deletion, 0 as n from private.user_columns() c;
do $$ declare r record; k int; begin
  for r in select * from leftovers loop
    execute format('select count(*) from public.%I where %I = %L', r.table_name, r.column_name,
                   '00000000-0000-4000-8000-000000000b0b') into k;
    update leftovers set n = k where table_name = r.table_name and column_name = r.column_name;
  end loop; end $$;
select is((select array_agg(table_name || '.' || column_name) from leftovers where not kept_after_deletion and n > 0), null,
          'no row in any table still points at the deleted user');
select set_eq($$ select table_name from leftovers where kept_after_deletion and n > 0 $$,
              array['consents', 'data_requests', 'payment_intents', 'agent_actions'],
              'only proof records remain, holding an ID that links to nothing');
select is((select count(*)::int from public.whatsapp_messages where body = 'BOB-WA-BODY'), 0, 'their WhatsApp messages are gone');
select is((select count(*)::int from public.places_history where changed_by = pg_temp.uid('bob')), 0, 'no history row names them');
select is((select count(*)::int from public.places_history where row_data ->> 'claimed_by' = pg_temp.uid('bob')::text), 0,
          'no old version of a place they claimed names them, including the one the deletion itself wrote');
select ok((select r -> 'storage_paths' @> '["avatars/bob.jpg", "takes/bob-photo.jpg"]'::jsonb from del),
          'the files the API must delete from Storage are returned');
select is((select status from public.data_requests where user_id = pg_temp.uid('bob') and type = 'delete'), 'done', 'the deletion request is marked done');
select is((select count(*)::int from public.warehouse_tombstones t where t.kind = 'user' and t.target_id = (select pseudo_id from bob_key)), 1,
          'the warehouse is told to remove the user, by pseudonymous ID');
select is((select count(*)::int from public.audit_log where action = 'account_deleted' and target_id = pg_temp.uid('bob')::text), 1,
          'the deletion is in the audit log');
select is((select count(*)::int from public.plans where id = pg_temp.id('plan')), 1, 'other people''s Plan stays');
select is((select count(*)::int from public.votes where pitch_id = pg_temp.id('pitch')), 1, '...with their votes');

-- Deletion: alice keeps the Takes as "former user" --------------------------------------------------
select is((private.delete_account(pg_temp.uid('alice'), true) ->> 'takes_anonymised')::int, 2, 'their Takes are anonymised');
select is((select count(*)::int from public.takes where id = pg_temp.id('take_live') and author_id is null and former_user), 1,
          'the Take stays as "former user"');
select is((select count(*)::int from public.takes_history where row_data ->> 'author_id' = pg_temp.uid('alice')::text), 0,
          'no old version names them');
select is((select organiser_id from public.plans where id = pg_temp.id('plan')), null, 'Plans they organised lose the link to them');
select is((select count(*)::int from public.user_sensitive where user_id = pg_temp.uid('alice')), 0, 'their sensitive profile is gone');
select is((select table_name from public.bookings where id = pg_temp.id('booking')), null, 'the booking no longer holds their name');

-- Retention sweep ----------------------------------------------------------------------------------
insert into public.devices (user_id, push_token, platform, last_seen) values
  (pg_temp.uid('carol'), 'test-token-old', 'ios', now() - interval '100 days'),
  (pg_temp.uid('carol'), 'test-token-new', 'ios', now());
insert into public.notifications (user_id, type, created_at) values (pg_temp.uid('carol'), 'test', now() - interval '91 days');
insert into public.take_drafts (author_id, draft_text, created_at) values (pg_temp.uid('carol'), 'Old draft', now() - interval '8 days');
insert into public.agent_runs (id, agent, user_id, trigger) values ('00000000-0000-4000-8000-0000000a6e02', 'finder', pg_temp.uid('carol'), 'ask');
insert into public.ask_texts (run_id, body, created_at) values ('00000000-0000-4000-8000-0000000a6e02', 'Old ask', now() - interval '91 days');
insert into public.whatsapp_messages (direction, body, created_at) values ('inbound', 'Old body', now() - interval '31 days');
insert into public.plans (id, organiser_id, title, plan_date) values
  ('00000000-0000-4000-8000-000000000a09', pg_temp.uid('carol'), 'Old plan', current_date - 400),
  ('00000000-0000-4000-8000-000000000a08', pg_temp.uid('carol'), 'Last month', current_date - 40);
insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor)
values ('00000000-0000-4000-8000-000000000a08', pg_temp.uid('carol'), 100000);
insert into public.answer_cache (key, expires_at) values ('old', now() - interval '1 hour');
select private.ensure_events_raw_partitions(1);
insert into public.events_raw (name, occurred_at) values ('test.old', now() - interval '40 days'), ('test.new', now());

insert into public.takes (id, place_id, author_id, overall, body, deleted_at)
values ('00000000-0000-4000-8000-000000000f09', pg_temp.id('P1'), pg_temp.uid('carol'), 3, 'Deleted take', now() - interval '15 days');
insert into public.whatsapp_contacts (phone_hash, opted_out, last_inbound_at) values ('test-optout', true, now() - interval '2 years');
-- A phone with its clock 20 days ahead: the row waits in the default partition until its day comes.
insert into public.events_raw (name, occurred_at) values ('test.ahead', now() + interval '20 days');
select throws_ok(format($$insert into public.data_requests (user_id, type, due_date) values (%L, 'delete', current_date + 20)$$, pg_temp.uid('dave')),
          '23514', null, 'a deletion request can never be due later than 14 days (reg. 12)');
select is((select due_date from public.data_requests where user_id = pg_temp.uid('bob') and type = 'delete'), current_date + 7,
          'requests are due in 7 days by default');
insert into public.data_requests (user_id, type, detail) values (pg_temp.uid('dave'), 'delete', '{"keep_takes": false}');
update public.users set deleted_at = now() where id = pg_temp.uid('dave');
create temp table sweep as select private.retention_sweep() as r;
select is((select count(*)::int from public.users where id = pg_temp.uid('dave')), 0,
          'an account marked for deletion is completed by the next nightly sweep, well inside 14 days');
select is((select status from public.data_requests where user_id = pg_temp.uid('dave')), 'done', '...and its request is marked done');
select is((select count(*)::int from public.takes where id = '00000000-0000-4000-8000-000000000f09'), 0,
          'a Take the author deleted is hard-deleted after 14 days');
select is((select count(*)::int from public.takes_history where row_id = '00000000-0000-4000-8000-000000000f09'), 0, '...with its old versions');
select is((select count(*)::int from public.whatsapp_contacts where phone_hash = 'test-optout'), 1, 'a WhatsApp opt-out is never swept away');
select is((select count(*)::int from jsonb_each_text((select r from sweep)) e where e.value like 'failed:%'), 0, 'no sweep step failed');
select lives_ok($$ select private.ensure_events_raw_partitions(25) $$,
                'when that day''s partition is made, the early row is moved in first, so nothing fails');
select is((select count(*)::int from public.events_raw_default where name = 'test.ahead'), 0, '...it left the default partition');
select is((select count(*)::int from public.events_raw where name = 'test.ahead'), 1, '...and is still there');
select is((select count(*)::int from public.devices where push_token = 'test-token-old'), 0, 'devices unseen for 90 days are removed');
select is((select count(*)::int from public.devices where push_token = 'test-token-new'), 1, 'recent devices stay');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid('carol')), 0, 'notifications go after 90 days');
select is((select count(*)::int from public.take_drafts where author_id = pg_temp.uid('carol')), 0, 'drafts and their audio go after 7 days');
select is((select count(*)::int from public.ask_texts where run_id = '00000000-0000-4000-8000-0000000a6e02'), 0, 'raw Ask text goes after 90 days');
select is((select count(*)::int from public.agent_runs where id = '00000000-0000-4000-8000-0000000a6e02'), 1, '...the run row stays 12 months');
select is((select count(*)::int from public.whatsapp_messages where body is not null), 0, 'WhatsApp bodies go after 30 days');
select is((select count(*)::int from public.whatsapp_messages), 1, '...the row stays');
select is((select count(*)::int from public.plans where id = '00000000-0000-4000-8000-000000000a09'), 0, 'Plans go 12 months after their date');
select is((select count(*)::int from public.plans where id = '00000000-0000-4000-8000-000000000a08'), 1, 'a Plan from last month stays');
select is((select count(*)::int from public.plan_private_needs where plan_id = '00000000-0000-4000-8000-000000000a08'), 0,
          'private needs go 30 days after the Plan date');
select is((select count(*)::int from public.answer_cache where key = 'old'), 0, 'expired cached answers go');
select is((select count(*)::int from public.events_raw where name = 'test.old'), 0, 'analytics events go after 30 days');
select is((select count(*)::int from public.events_raw where name = 'test.new'), 1, 'recent analytics events stay');
select ok((select r ? 'devices' and r ? 'plans' and r ? 'agent_actions' and r ? 'consents' from sweep),
          'the sweep reports rows removed per table');
select is((select count(*)::int from public.audit_log where action = 'retention_sweep'), 1, 'the sweep is in the audit log');
select is(private.verify_chain('audit_log'), null, 'and the audit chain still checks out');

select * from finish();
rollback;
