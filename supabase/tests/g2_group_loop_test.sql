-- G2: the group loop schema. Modes and shapes, In / Maybe / Pass, guests and their token, who sees
-- whose name, only the organiser approves, Can't, slots, re-pick asks. Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Plan G: alice organises; bob is in; dave is invited and has not said "I'm in".
create or replace function pg_temp.g(name text) returns uuid language sql immutable as $$
  select case name
    when 'plan'  then '00000000-0000-4000-8000-0000000a9201'::uuid
    when 'other' then '00000000-0000-4000-8000-0000000a9202'::uuid
    when 'rsvp'  then '00000000-0000-4000-8000-0000000a9203'::uuid
    when 'when'  then '00000000-0000-4000-8000-0000000a9204'::uuid
    when 'draft' then '00000000-0000-4000-8000-0000000a9205'::uuid
    when 'A'     then '00000000-0000-4000-8000-0000000a92a1'::uuid
    when 'B'     then '00000000-0000-4000-8000-0000000a92a2'::uuid
    when 'R'     then '00000000-0000-4000-8000-0000000a92a3'::uuid
    when 'lina'  then '00000000-0000-4000-8000-0000000a92c1'::uuid   -- light guest, in
    when 'max'   then '00000000-0000-4000-8000-0000000a92c2'::uuid   -- light guest, not yet in
    when 'brian' then '00000000-0000-4000-8000-0000000a92c3'::uuid   -- named guest, they know: no
    when 'cleo'  then '00000000-0000-4000-8000-0000000a92c4'::uuid   -- named guest, they know: yes
    when 'olga'  then '00000000-0000-4000-8000-0000000a92c5'::uuid   -- light guest of the other plan
  end
$$;

insert into public.plans (id, organiser_id, title, status, plan_date, link_code) values
  (pg_temp.g('plan'), pg_temp.uid('alice'), 'Test G2', 'voting', current_date + 2, 'g2TestLink'),
  (pg_temp.g('other'), pg_temp.uid('dave'), 'Test G2 other', 'voting', current_date + 2, 'g2OtherLink'),
  (pg_temp.g('draft'), pg_temp.uid('alice'), 'Test G2 draft', 'draft', current_date + 2, 'g2DraftLink');
insert into public.plans (id, organiser_id, title, status, plan_date, shape) values
  (pg_temp.g('rsvp'), pg_temp.uid('alice'), 'Test G2 rsvp', 'locked', current_date + 2, 'rsvp');
insert into public.plans (id, organiser_id, title, status, plan_date, mode, shape) values
  (pg_temp.g('when'), pg_temp.uid('alice'), 'Test G2 when', 'voting', current_date + 2, 'open', 'pick_time');
insert into public.plan_members (plan_id, user_id, role, state) values
  (pg_temp.g('plan'), pg_temp.uid('bob'), 'member', 'in'),
  (pg_temp.g('plan'), pg_temp.uid('dave'), 'member', 'invited'),
  (pg_temp.g('rsvp'), pg_temp.uid('bob'), 'member', 'in');
insert into public.pitches (id, plan_id, place_id, pitched_by) values
  (pg_temp.g('A'), pg_temp.g('plan'), pg_temp.id('P1'), pg_temp.uid('alice')),
  (pg_temp.g('B'), pg_temp.g('plan'), pg_temp.id('P2'), pg_temp.uid('alice')),
  (pg_temp.g('R'), pg_temp.g('rsvp'), pg_temp.id('P1'), pg_temp.uid('alice'));
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state) values
  (pg_temp.g('lina'), pg_temp.g('plan'), 'light', 'Test Lina', private.guest_token_hash('test-token-lina-0123456789abcdef'), false, 'in'),
  (pg_temp.g('max'), pg_temp.g('plan'), 'light', 'Test Max', private.guest_token_hash('test-token-max-0123456789abcdef'), false, 'invited'),
  (pg_temp.g('brian'), pg_temp.g('plan'), 'named', 'Test Brian', null, false, 'in'),
  (pg_temp.g('cleo'), pg_temp.g('plan'), 'named', 'Test Cleo', null, true, 'in'),
  (pg_temp.g('olga'), pg_temp.g('other'), 'light', 'Test Olga', private.guest_token_hash('test-token-olga-0123456789abcdef'), false, 'in');

-- 1. Modes and shapes ----------------------------------------------------------------------------
select is((select mode || '/' || shape from public.plans where id = pg_temp.id('plan')), 'simple/pick_place',
  'an old plan reads back as Simple mode, pick_place');
select is(pg_temp.try('service', format($$insert into public.plans (organiser_id, title, mode) values (%L, 'x', 'vote')$$,
  pg_temp.uid('alice'))), '23514', 'a mode other than simple or open is refused');
select is(pg_temp.try('service', format($$insert into public.plans (organiser_id, title, shape) values (%L, 'x', 'pick_time')$$,
  pg_temp.uid('alice'))), '23514', 'a "when?" shape needs the open vote ("More options")');
select is(pg_temp.try('service', format($$insert into public.plans (organiser_id, title, shape, deadline) values (%L, 'x', 'rsvp', now() + interval '1 hour')$$,
  pg_temp.uid('alice'))), '23514', 'an RSVP plan has no cutoff');
select is(pg_temp.try('service', format($$insert into public.plans (organiser_id, title, rsvp_by) values (%L, 'x', now() + interval '1 day')$$,
  pg_temp.uid('alice'))), '23514', 'RSVP by belongs to shape D only');
select is(pg_temp.try('service', format($$update public.plans set lock_reason = 'all_voted' where id = %L$$, pg_temp.g('plan'))),
  '23514', 'the automatic "everyone voted" lock is not a lock reason any more');
select is(pg_temp.try('service', format($$update public.plans set settings = settings || '{"suggest_another":"yes"}' where id = %L$$, pg_temp.g('plan'))),
  '23514', '"Suggest another" is a real yes or no');

-- 2. Votes: In, Maybe or Pass ----------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value) values (%L, %L, %L)$$,
  pg_temp.g('A'), pg_temp.uid('bob'), v)), '23514', format('a vote of %s is refused', v))
from unnest(array['yes', 'no', 'fine', 'veto', 'cant', '']) as v;
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, 'love', %L)$$,
  pg_temp.g('A'), pg_temp.uid('bob'), k)), '23514', format('Love is refused on a %s', k))
from unnest(array['pick', 'repick']) as k;
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, value) values (%L, %L, 'love')$$,
  pg_temp.g('A'), pg_temp.g('lina'))), '23514', 'Love is refused from a guest');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, %L, 'vote')$$,
  pg_temp.g('A'), pg_temp.uid('bob'), v)), 'ok', format('a vote of %s is taken', v))
from unnest(array['maybe']) as v;
select is(pg_temp.try('service', format($$update public.votes set value = %L where pitch_id = %L and user_id = %L$$,
  v, pg_temp.g('A'), pg_temp.uid('bob'))), 'ok', format('a vote can change to %s', v))
from unnest(array['in', 'pass']) as v;
select is(pg_temp.try('service', format($$update public.votes set value = 'nope' where pitch_id = %L and user_id = %L$$,
  pg_temp.g('A'), pg_temp.uid('bob'))), '23514', 'a vote cannot change to anything else');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, 'pass', 'pick')$$,
  pg_temp.g('B'), pg_temp.uid('alice'))), '23514', 'a Simple mode pick is an In');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, 'in', 'tap')$$,
  pg_temp.g('B'), pg_temp.uid('alice'))), '23514', 'a vote kind other than pick, vote or repick is refused');
-- The B09 upsert still works on the (pitch, member) key.
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, plan_id, value, via) values (%L, %L, %L, 'in', 'list')
  on conflict (pitch_id, user_id) do update set value = excluded.value$$, pg_temp.g('A'), pg_temp.uid('bob'), pg_temp.g('plan'))),
  'ok', 'the API''s vote upsert on (pitch, member) still works');
select is((select value from public.votes where pitch_id = pg_temp.g('A') and user_id = pg_temp.uid('bob')), 'in', '...and changed the vote');
-- Simple mode: one pick per person per plan.
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, 'in', 'pick')$$,
  pg_temp.g('A'), pg_temp.uid('alice'))), 'ok', 'the organiser picks A');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, value, kind) values (%L, %L, 'in', 'pick')$$,
  pg_temp.g('B'), pg_temp.uid('alice'))), '23505', '...and cannot pick B as well');
-- Guests vote too, once per place, and only on their own plan.
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, value, kind, via) values (%L, %L, 'in', 'pick', 'guest_page')$$,
  pg_temp.g('A'), pg_temp.g('lina'))), 'ok', 'a light guest picks A');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, value, kind) values (%L, %L, 'pass', 'vote')$$,
  pg_temp.g('A'), pg_temp.g('lina'))), '23505', '...once per place');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, value, kind) values (%L, %L, 'in', 'pick')$$,
  pg_temp.g('B'), pg_temp.g('lina'))), '23505', '...and one pick per plan');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, guest_id, value) values (%L, %L, 'in')$$,
  pg_temp.g('A'), pg_temp.g('olga'))), '23503', 'a guest of another plan cannot vote here');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, user_id, guest_id, value) values (%L, %L, %L, 'in')$$,
  pg_temp.g('B'), pg_temp.uid('dave'), pg_temp.g('max'))), '23514', 'a vote belongs to one person');
select is(pg_temp.try('service', format($$insert into public.votes (pitch_id, value) values (%L, 'in')$$, pg_temp.g('B'))),
  '23514', 'a vote belongs to someone');
select is(pg_temp.rows('bob', format('select 1 from public.plan_vote_totals where pitch_id = %L and in_count = 3', pg_temp.g('A'))), 1::bigint,
  'a guest''s vote counts in the totals members read');
select is((private.plan_totals_payload(pg_temp.g('plan')) ->> 'voters')::int, 3, 'the live totals count the guest among the voters');

-- 3. Guest access: only through a valid link or token ------------------------------------------
select is(pg_temp.rows('anon', format('select 1 from public.%I', t)), -1::bigint, format('signed out, %s is closed', t))
from unnest(array['plans', 'plan_members', 'plan_guests', 'votes', 'pitches', 'plan_cants', 'plan_slots', 'plan_slot_answers',
                  'plan_repick_asks', 'plan_changes', 'plan_guest_names', 'plan_cant_counts', 'plan_vote_totals']) as t;
select is(pg_temp.try('anon', $$select private.guest_plan_card('g2TestLink', 'test-token-lina-0123456789abcdef')$$), '42501',
  'a signed-out browser cannot call the card itself (the API does, with the service key)');
select is(pg_temp.try('carol', $$select private.guest_plan_card('g2TestLink', null)$$), '42501', 'nor can a signed-in user');
select is(pg_temp.try('service', $$select private.guest_plan_card('g2TestLink', null)$$), 'ok', 'the API can');
select is(private.guest_plan_card(null, null), null, 'no link, no token: nothing');
select is(private.guest_plan_card('g2NoSuchLink', null), null, 'a wrong link: nothing');
select is(private.guest_plan_card('g2NoSuchLink', 'test-token-lina-0123456789abcdef'), null, 'a good token with a wrong link: nothing');
select is(private.guest_plan_card('g2TestLink', 'test-token-wrong-0123456789abcdef'), null, 'a good link with a wrong token: nothing');
select is(private.guest_plan_card('g2TestLink', 'test-token-olga-0123456789abcdef'), null, 'another plan''s guest token: nothing');
select is(private.guest_plan_card('g2DraftLink', null), null, 'a plan not yet shared: nothing');
select is(private.guest_plan_card('g2TestLink', null) -> 'names', 'null'::jsonb, 'the link alone shows no names');
select is((private.guest_plan_card('g2TestLink', null) ->> 'inCount')::int, 5,
  'the link shows a count (alice, bob, Lina, Brian, Cleo)');
select is(private.guest_plan_card('g2TestLink', null) ->> 'organiser', 'Test Alice', '...and the organiser''s first name');
select is(jsonb_array_length(private.guest_plan_card('g2TestLink', null) -> 'options'), 2, '...and the options to pick from');
select is(private.guest_plan_card('g2TestLink', 'test-token-max-0123456789abcdef') -> 'names', 'null'::jsonb,
  'a guest who has not said "I''m in" sees no names');
select is(private.guest_plan_card('g2TestLink', 'test-token-lina-0123456789abcdef') -> 'names',
  '["Test Alice", "Test Bob", "Test Cleo", "Test Lina"]'::jsonb,
  'after "I''m in": first names of who is in, and a named guest only when "they know"');
select is((private.guest_plan_card('g2TestLink', 'test-token-lina-0123456789abcdef') ->> 'plusGuests')::int, 1,
  'Brian, who does not know, is "+1 guest"');
select ok(position('Test Brian' in private.guest_plan_card('g2TestLink', 'test-token-lina-0123456789abcdef')::text) = 0,
  'Brian''s name is nowhere in the card');
update public.plans set settings = settings || '{"anyone_with_link":false}' where id = pg_temp.g('plan');
select is(private.guest_plan_card('g2TestLink', null), null, 'with "anyone with the link" off, the link alone shows nothing');
select isnt(private.guest_plan_card('g2TestLink', 'test-token-lina-0123456789abcdef'), null, '...a guest''s token still works');
update public.plans set settings = settings || '{"anyone_with_link":true}', link_code = 'g2NewLink', link_reset_at = now()
 where id = pg_temp.g('plan');
select is(private.guest_plan_card('g2TestLink', null), null, 'after a link reset the old link shows nothing');
select isnt(private.guest_plan_card('g2NewLink', null), null, '...and the new one works');
select is(pg_temp.try('service', format($$insert into public.plan_guests (plan_id, kind, first_name) values (%L, 'light', 'Test X')$$,
  pg_temp.g('plan'))), '23514', 'a light guest always has a token');
select is(pg_temp.try('service', format($$insert into public.plan_guests (plan_id, kind, first_name, token_hash) values (%L, 'light', 'Test X', 'plain-token')$$,
  pg_temp.g('plan'))), '23514', 'only a hash is stored, never the token');
select is(pg_temp.try('service', format($$update public.plan_guests set token_hash = %L where id = %L$$,
  private.guest_token_hash('t'), pg_temp.g('brian'))), '23514', 'a name chip cannot be claimed unless "they know"');

-- 4. Who sees guests' names -----------------------------------------------------------------------
select is(pg_temp.try('alice', 'select token_hash from public.plan_guests'), '42501', 'nobody in the app reads a token hash');
select is(pg_temp.rows('alice', format('select id, first_name from public.plan_guests where plan_id = %L', pg_temp.g('plan'))), 4::bigint,
  'the organiser sees every guest by name');
select is(pg_temp.rows('bob', 'select id, first_name from public.plan_guests'), 0::bigint, 'a member does not read the guest table');
select is(pg_temp.rows('bob', format('select 1 from public.plan_guest_names where plan_id = %L', pg_temp.g('plan'))), 3::bigint,
  'a member who is in sees the guests who are in');
select is(pg_temp.rows('bob', format('select 1 from public.plan_guest_names where id = %L and first_name is null', pg_temp.g('brian'))), 1::bigint,
  '...with the named guest who does not know as "+1 guest" (no name)');
select is(pg_temp.rows('bob', format('select 1 from public.plan_guest_names where id = %L and first_name = %L', pg_temp.g('cleo'), 'Test Cleo')), 1::bigint,
  '...and the one who knows by name');
select is(pg_temp.rows('dave', format('select 1 from public.plan_guest_names where plan_id = %L', pg_temp.g('plan'))), 0::bigint,
  'a member who has not said "I''m in" sees no guest names');
select is(pg_temp.rows('carol', 'select 1 from public.plan_guest_names'), 0::bigint, 'a stranger sees none');
select is(pg_temp.rows('dave', format('select 1 from public.plan_guests where plan_id = %L', pg_temp.g('other'))), 1::bigint,
  'dave organises the other plan and sees its guest');

-- 5. Co-organiser, and only the organiser approves -----------------------------------------------
select is(pg_temp.try('service', format($$update public.plans set co_organiser_id = %L where id = %L$$, pg_temp.uid('carol'), pg_temp.g('plan'))),
  '23503', 'a co-organiser must be a member');
select is(pg_temp.try('service', format($$update public.plans set co_organiser_id = %L where id = %L$$, pg_temp.uid('bob'), pg_temp.g('plan'))),
  'ok', 'bob becomes co-organiser');
select is((select role from public.plan_members where plan_id = pg_temp.g('plan') and user_id = pg_temp.uid('bob')), 'co_organiser',
  '...and his membership says so');
select is(pg_temp.rows('bob', format('select id, first_name from public.plan_guests where plan_id = %L', pg_temp.g('plan'))), 4::bigint,
  'the co-organiser sees the guests');
insert into public.plan_members (plan_id, user_id, state, join_approved) values (pg_temp.g('plan'), pg_temp.uid('carol'), 'in', false);
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, state, join_approved)
values ('00000000-0000-4000-8000-0000000a92c9', pg_temp.g('plan'), 'light', 'Test Waiting', private.guest_token_hash('test-token-wait-0123456789abcdef'), 'in', false);
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_members set join_approved = true where plan_id = %L and user_id = %L$$,
  pg_temp.uid('bob'), pg_temp.g('plan'), pg_temp.uid('carol'))), '42501', 'the co-organiser cannot approve a join');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', '', true); update public.plan_members set join_approved = true where plan_id = %L and user_id = %L$$,
  pg_temp.g('plan'), pg_temp.uid('carol'))), '42501', 'nor can the API without naming the organiser');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_guests set join_approved = true where id = '00000000-0000-4000-8000-0000000a92c9'$$,
  pg_temp.uid('dave'))), '42501', 'a member cannot approve a guest');
select is(private.guest_plan_card('g2NewLink', 'test-token-wait-0123456789abcdef') -> 'names', 'null'::jsonb,
  'a guest waiting for approval sees no names');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_members set join_approved = true where plan_id = %L and user_id = %L$$,
  pg_temp.uid('alice'), pg_temp.g('plan'), pg_temp.uid('carol'))), 'ok', 'the organiser approves a member');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_guests set join_approved = true where id = '00000000-0000-4000-8000-0000000a92c9'$$,
  pg_temp.uid('alice'))), 'ok', '...and a guest');
select is(pg_temp.try('carol', format($$update public.plan_members set join_approved = true where plan_id = %L$$, pg_temp.g('plan'))),
  '42501', 'no app role writes memberships');
select is(pg_temp.try('alice', format($$update public.plan_guests set they_know = true where id = %L$$, pg_temp.g('brian'))),
  '42501', 'not even the organiser writes guests directly (the API does)');

-- 6. Can't -----------------------------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.plan_cants (pitch_id, user_id, source, reason) values (%L, %L, 'member', 'Test reason')$$,
  pg_temp.g('A'), pg_temp.uid('dave'))), 'ok', 'dave can''t do A, with a private reason');
select is((select plan_id from public.plan_cants where user_id = pg_temp.uid('dave')), pg_temp.g('plan'), 'the Can''t takes its pitch''s plan');
select is(pg_temp.try('service', format($$insert into public.plan_cants (pitch_id, user_id, source) values (%L, %L, 'member')$$,
  pg_temp.g('B'), pg_temp.uid('dave'))), '23505', 'one Can''t per person per plan');
select is(pg_temp.try('service', format($$insert into public.plan_cants (pitch_id, guest_id, source) values (%L, %L, 'member')$$,
  pg_temp.g('B'), pg_temp.g('lina'))), '23514', 'a guest''s Can''t is a guest''s (it does not remove the place)');
select is(pg_temp.try('service', format($$insert into public.plan_cants (pitch_id, guest_id, source) values (%L, %L, 'guest')$$,
  pg_temp.g('B'), pg_temp.g('lina'))), 'ok', 'Lina can''t do B');
select is(pg_temp.try('service', format($$insert into public.plan_cants (pitch_id, user_id, source) values (%L, %L, 'member')$$,
  pg_temp.g('R'), pg_temp.uid('bob'))), '23514', 'an RSVP plan has no Can''t');
select is(pg_temp.rows('dave', 'select reason from public.plan_cants'), 1::bigint, 'dave reads his own Can''t');
select is(pg_temp.rows('alice', 'select reason from public.plan_cants'), 0::bigint, 'the organiser does not read who or why');
select is(pg_temp.rows('alice', format('select 1 from public.plan_cant_counts where pitch_id = %L and member_cants = 1', pg_temp.g('A'))), 1::bigint,
  '...only the count per place');
select is(pg_temp.rows('carol', 'select 1 from public.plan_cant_counts'), 0::bigint, 'carol, a plain member, sees no counts');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_cants set override = 'keep', overridden_by = %L where user_id = %L$$,
  pg_temp.uid('bob'), pg_temp.uid('bob'), pg_temp.uid('dave'))), '42501', 'the co-organiser cannot keep a place after a Can''t');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_cants set override = 'keep', overridden_by = %L where user_id = %L$$,
  pg_temp.uid('alice'), pg_temp.uid('bob'), pg_temp.uid('dave'))), '42501', '...nor in the organiser''s name with the wrong person recorded');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', %L, true); update public.plan_cants set override = 'keep', overridden_by = %L where user_id = %L$$,
  pg_temp.uid('alice'), pg_temp.uid('alice'), pg_temp.uid('dave'))), 'ok', 'the organiser keeps it');
select is(pg_temp.try('service', format($$select set_config('tonightly.actor', '', true); insert into public.plan_cants (pitch_id, guest_id, source, override, overridden_by) values (%L, %L, 'guest', 'remove', %L)$$,
  pg_temp.g('A'), pg_temp.g('cleo'), pg_temp.uid('alice'))), '42501', 'an override cannot ride in on the insert without the organiser acting');

-- 7. Slots ---------------------------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.plan_slots (plan_id, position, starts_at) values (%L, 1, now() + interval '1 day')$$,
  pg_temp.g('plan'))), '23514', 'a "where?" plan has no time slots');
select is(pg_temp.try('service', format($$insert into public.plan_slots (plan_id, position, starts_at) values (%L, %s, now() + interval '1 day' + %s * interval '1 hour')$$,
  pg_temp.g('when'), n, n)), 'ok', format('slot %s on a "when?" plan', n)) from generate_series(1, 3) n;
select is(pg_temp.try('service', format($$insert into public.plan_slots (plan_id, position, starts_at) values (%L, 4, now() + interval '2 days')$$,
  pg_temp.g('when'))), '23514', 'at most 3 slots');
select is(pg_temp.try('service', format($$insert into public.plan_slots (plan_id, position, starts_at) values (%L, 1, now() + interval '3 days')$$,
  pg_temp.g('when'))), '23505', 'one slot per position');
select is(pg_temp.try('service', format($$insert into public.plan_slot_answers (slot_id, plan_id, user_id) select id, plan_id, %L from public.plan_slots where plan_id = %L and position = 1$$,
  pg_temp.uid('bob'), pg_temp.g('when'))), '23503', 'only a member of that plan answers a slot');
select is(pg_temp.try('service', format($$insert into public.plan_slot_answers (slot_id, plan_id, user_id) select id, %L, %L from public.plan_slots where plan_id = %L and position = 1$$,
  pg_temp.g('plan'), pg_temp.uid('bob'), pg_temp.g('when'))), '23503', '...and a slot of another plan cannot be passed off as this one''s');

-- 8. Re-pick asks ---------------------------------------------------------------------------------
-- Asks come after the lock, from members who are in (g2_06): lock both plans, and dave says he is in.
update public.plans set status = 'locked' where id in (pg_temp.g('plan'), pg_temp.g('other'));
update public.plan_members set state = 'in' where plan_id = pg_temp.g('plan') and user_id = pg_temp.uid('dave');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.g('plan'), pg_temp.uid('alice'))), '23514', 'the organiser does not ask for a re-pick');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.g('rsvp'), pg_temp.uid('bob'))), '23514', 'an RSVP plan takes no asks');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.g('plan'), pg_temp.uid('dave'))), 'ok', 'dave asks');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_dear')$$,
  pg_temp.g('plan'), pg_temp.uid('dave'))), '23505', 'one ask per person');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (%L, %L, 'too_dear')$$,
  pg_temp.g('plan'), pg_temp.g('lina'))), 'ok', 'Lina asks (the second)');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_dear')$$,
  pg_temp.g('plan'), pg_temp.uid('carol'))), '23514', 'a third ask is refused');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip, free) values (%L, %L, 'my_limit', true)$$,
  pg_temp.g('plan'), pg_temp.uid('carol'))), 'ok', '...but a late joiner''s limit ask is free');
select is(pg_temp.rows('dave', 'select 1 from public.plan_repick_asks'), 1::bigint, 'the asker sees their own ask');
select is(pg_temp.rows('carol', format('select 1 from public.plan_repick_asks where user_id = %L', pg_temp.uid('dave'))), 0::bigint,
  'another member does not see it');
select is(pg_temp.rows('alice', format('select 1 from public.plan_repick_asks where plan_id = %L', pg_temp.g('plan'))), 3::bigint,
  'the organiser sees every ask');
update public.plans set repick_asks_on = false where id = pg_temp.g('other');
insert into public.plan_members (plan_id, user_id, state) values (pg_temp.g('other'), pg_temp.uid('bob'), 'in');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.g('other'), pg_temp.uid('bob'))), '23514', 'no asks when the organiser turned them off');
update public.plans set repick_asks_on = true, repick_close_at = now() - interval '1 minute' where id = pg_temp.g('other');
select is(pg_temp.try('service', format($$insert into public.plan_repick_asks (plan_id, user_id, reason_chip) values (%L, %L, 'too_far')$$,
  pg_temp.g('other'), pg_temp.uid('bob'))), '23514', 'no asks after K16');

-- 9. Results and the change log hold no member data -------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.plan_results (plan_id, locked_how, lock_reason, engine_version, weights_version, why)
  values (%L, 'early_agree', 'early_agree', 't', 't', %L)$$, pg_temp.g('plan'), jsonb_build_object('step', 2, 'by', pg_temp.g('lina'))::text)),
  '23514', 'the why line cannot name a guest by ID');
select is(pg_temp.try('service', format($$insert into public.plan_results (plan_id, locked_how, engine_version, weights_version, counts)
  values (%L, 'deadline', 't', 't', '{"guestIds": []}')$$, pg_temp.g('plan'))), '23514', 'counts cannot carry a list of guests');
select is(pg_temp.try('service', format($$insert into public.plan_results (plan_id, locked_how, lock_reason, engine_version, weights_version, why, counts)
  values (%L, 'early_agree', 'early_agree', 't', 't', '{"step": 2, "line": "Test Grill won. 3 of 5 picked it."}', '{"A": {"in": 3}}')$$,
  pg_temp.g('plan'))), 'ok', 'group-level why and counts are stored');
insert into public.plan_changes (plan_id, what, by_user, summary) values (pg_temp.g('plan'), 'place', pg_temp.uid('alice'), 'Test change');
select is(pg_temp.rows('bob', format('select 1 from public.plan_changes where plan_id = %L', pg_temp.g('plan'))), 1::bigint, 'members read what changed');
select is(pg_temp.rows('carol', format('select 1 from public.plan_changes where plan_id = %L', pg_temp.g('other'))), 0::bigint, 'strangers do not');

-- 10. Removing a guest takes their votes, Can't and ask with them ---------------------------------------
delete from public.plan_guests where id = pg_temp.g('lina');
select is((select count(*)::int from public.votes where guest_id = pg_temp.g('lina'))
        + (select count(*)::int from public.plan_cants where guest_id = pg_temp.g('lina'))
        + (select count(*)::int from public.plan_repick_asks where guest_id = pg_temp.g('lina')), 0,
  'a removed guest leaves no vote, Can''t or ask behind');

select * from finish();
rollback;
