-- B08 schema v1, part 21 (final review, fix 7): smaller guards.

-- 1. Account IDs readable by everyone ----------------------------------------------------------------
-- places, place_photos and venue_changes are public tables, and each carried an account ID:
-- who claimed the place (the owner's personal account, one join away from their public profile),
-- who uploaded a photo (so, who has been there, whatever their "visits" privacy says), and which
-- staff member checked a change. Those three columns are no longer readable by the app roles.
-- "Is this place claimed?" stays public as places.is_claimed.
-- Note for later workstreams: these three tables now have column-level read rights. A new column
-- on one of them is not readable by the apps until its migration grants it, and the apps name the
-- columns they read (`select=*` is refused), as they already do for pitches and payment_intents.
alter table public.places add column is_claimed boolean generated always as (claimed_by is not null) stored;

do $$
declare
  t record;
  cols text;
begin
  for t in select * from (values ('places', 'claimed_by'), ('place_photos', 'uploaded_by'), ('venue_changes', 'checked_by')) v(tbl, hidden) loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols
      from pg_attribute a
     where a.attrelid = ('public.' || t.tbl)::regclass and a.attnum > 0 and not a.attisdropped and a.attname <> t.hidden;
    execute format('revoke select on public.%I from anon, authenticated', t.tbl);
    execute format('grant select (%s) on public.%I to anon, authenticated', cols, t.tbl);
  end loop;
end $$;

-- 2. The takedown clock (plan/03 11.2) ----------------------------------------------------------------
-- due_at is received_at + 24 hours. received_at could be set in the future, or moved later with an
-- update, which moved the deadline with it. Now it is never later than the moment the row is
-- written and can only move earlier (an email that was read late).
create or replace function private.takedown_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.received_at := least(coalesce(new.received_at, now()), now());
  else
    new.received_at := least(coalesce(new.received_at, old.received_at), old.received_at);
  end if;
  new.due_at := new.received_at + interval '24 hours';
  return new;
end $$;

-- 3. One open prompt per payer (D5), also for a payment with no target row -----------------------------
-- The unique rule on (payer, purpose, target) let any number of open prompts through when the
-- target was empty, because empty values never count as equal.
drop index public.payment_intents_one_open_prompt;
create unique index payment_intents_one_open_prompt on public.payment_intents (payer_id, purpose, target_id)
  nulls not distinct where state = 'prompt_sent';

-- 4. The ops view of the waitlist ------------------------------------------------------------------------
-- "Service key only" in part 11, but the service key was never granted it.
grant select on private.waitlist_ranked to service_role;
