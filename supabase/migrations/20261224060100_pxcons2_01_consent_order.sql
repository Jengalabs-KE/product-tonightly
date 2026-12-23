-- pxcons2: the latest answer to a consent is the one the database took last, not the one with the
-- latest time on it. A clock can step back, and `at` is the start of the transaction, so by time an
-- older answer could win over a newer one.

-- 1. The order ---------------------------------------------------------------------------------------
-- The API takes the person's lock for a consent before it writes an answer, so for one person and one
-- consent `seq` is also the order in which the answers were saved. Gaps mean nothing.
-- Safe to run twice: all of this happens once, in one block, while `seq` is not yet the database's own.
do $do$
begin
  if exists (select 1 from pg_catalog.pg_attribute
              where attrelid = 'public.consents'::regclass and attname = 'seq' and attidentity = 'a') then
    return;
  end if;

  alter table public.consents add column seq bigint;

  -- Answers from before this change keep the order they were read in until now. The table is
  -- append-only; its guard is off for this one statement. No answer and no time changes.
  alter table public.consents disable trigger consents_append_only;
  update public.consents c set seq = o.n
    from (select id, row_number() over (order by at, created_at, ctid) as n from public.consents) o
   where o.id = c.id;
  alter table public.consents enable trigger consents_append_only;

  alter table public.consents alter column seq set not null;
  alter table public.consents alter column seq add generated always as identity;
  perform setval(pg_get_serial_sequence('public.consents', 'seq'), (select coalesce(max(seq), 0) + 1 from public.consents), false);
end $do$;
comment on column public.consents.seq is 'The order answers were saved in. The highest one per person and type is the latest answer.';

create unique index if not exists consents_latest_idx on public.consents (user_id, type, seq desc);
drop index if exists public.consents_user_type_idx;

-- 2. The database's own rule for personal picks ------------------------------------------------------
create or replace function private.personalisation_on(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from public.consents c
                    where c.user_id = person and c.type = 'personalisation'
                    order by c.seq desc limit 1), false)
$$;

-- 3. The warehouse's people table --------------------------------------------------------------------
-- `personalisation_on` was read from the taste profile, and a person without one counted as on. A "no"
-- deletes the profile, so everyone who said no was exported as on. Now it is the latest answer; no
-- answer is off. The other four also go by the order. The time below is when this ran: everyone counts
-- as changed once, so the next export replaces what the warehouse holds. A second run leaves the view
-- alone, so that time does not move.
do $do$
begin
  if pg_get_viewdef('wh_export.users'::regclass) ~ '\mseq\M' then
    return;
  end if;
  execute format($view$
create or replace view wh_export.users with (security_barrier = true) as
  select k.pseudo_id as user_pid, u.kind, u.status, u.city_id, u.language, u.declared_18_plus,
         u.created_at::date as signup_date, p.persona, p.home_area_id,
         coalesce((p.privacy ->> 'hide_from_search')::boolean, false) as hidden_from_search,
         coalesce((select c.granted from public.consents c where c.user_id = u.id and c.type = 'personalisation'
                   order by c.seq desc limit 1), false) as personalisation_on,
         (select c.granted from public.consents c where c.user_id = u.id and c.type = 'location'
          order by c.seq desc limit 1) as consent_location,
         (select c.granted from public.consents c where c.user_id = u.id and c.type = 'notifications'
          order by c.seq desc limit 1) as consent_notifications,
         (select c.granted from public.consents c where c.user_id = u.id and c.type = 'marketing'
          order by c.seq desc limit 1) as consent_marketing,
         (select c.granted from public.consents c where c.user_id = u.id and c.type = 'whatsapp_reminders'
          order by c.seq desc limit 1) as consent_whatsapp_reminders,
         greatest(u.updated_at, p.updated_at, t.updated_at,
                  (select max(c.created_at) from public.consents c where c.user_id = u.id),
                  %L::timestamptz) as _changed_at
  from public.users u
  join pseudo.pseudonym_keys k on k.user_id = u.id
  left join public.user_profiles p on p.user_id = u.id
  left join public.taste_profiles t on t.user_id = u.id
$view$, now());
end $do$;

-- 4. For the one-time clean-up of older withdrawals ---------------------------------------------------
-- (apps/api/src/modules/consents/cleanup.ts). The service key cannot read or clear the taste lists
-- itself. Counts only; `clear_taste` (pf20) removes one person's list and taste.
create or replace function private.taste_lists_after_no() returns table (user_id uuid, places integer)
language sql stable security definer set search_path = '' as $$
  select n.user_id, count(*)::integer from ranking.taste_neighbours n
   where (select c.granted from public.consents c where c.user_id = n.user_id and c.type = 'personalisation'
          order by c.seq desc limit 1) = false
   group by n.user_id
$$;
revoke execute on function private.taste_lists_after_no() from public, anon, authenticated;
grant execute on function private.taste_lists_after_no() to service_role;
grant execute on function private.clear_taste(uuid) to service_role;
