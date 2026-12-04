-- pex31: the consent record is the single personalisation switch (docs/product/20, part 6).
--
-- The latest `personalisation` row in public.consents decides. No row is a no: consent must be
-- explicit (Kenya Data Protection Act 2019). public.taste_profiles.personalisation is only a copy
-- of that answer, and the database keeps it so, whoever writes:
--   * a write to a profile (insert or update) takes the value from the consent record, whatever the
--     writer sent;
--   * a new personalisation answer updates the person's profile, if they have one.
-- Ranking reads the copy, so a "no" is in force from the next request. public.consents itself is
-- unchanged (append-only proof).

-- "Latest" is the same order the API reads (latestConsent): at desc, created_at desc.
-- Nobody but the owner of these functions may call it: it answers for any person, so the app roles
-- (and the service key, which has no caller for it yet) get no execute right.
create or replace function private.personalisation_on(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from public.consents c
                    where c.user_id = person and c.type = 'personalisation'
                    order by c.at desc, c.created_at desc limit 1), false)
$$;
revoke execute on function private.personalisation_on(uuid) from public, anon, authenticated, service_role;

-- Making a profile and answering the question must not run past each other: without a lock, a new
-- profile could miss a "no" that is not committed yet, while that "no" finds no profile to update.
-- Both take the same lock for the person until commit. The key space is small (256) so that a bulk
-- load in one transaction cannot fill the lock table. Updates of an existing profile need no lock:
-- the row lock orders them, and the trigger reads the consent record after it has the row.
create or replace function private.lock_personalisation(person uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtext('pex31.personalisation'), hashtext(person::text) & 255)
$$;
revoke execute on function private.lock_personalisation(uuid) from public, anon, authenticated, service_role;

create or replace function private.taste_profile_consent_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.lock_personalisation(new.user_id);
  end if;
  new.personalisation := private.personalisation_on(new.user_id);
  return new;
end $$;
revoke execute on function private.taste_profile_consent_copy() from public, anon, authenticated, service_role;

create or replace trigger taste_profiles_consent_copy before insert or update on public.taste_profiles
  for each row execute function private.taste_profile_consent_copy();

-- No profile yet: nothing happens (this never makes a profile).
create or replace function private.consent_sets_personalisation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_personalisation(new.user_id);
  update public.taste_profiles set personalisation = private.personalisation_on(new.user_id), updated_at = now()
   where user_id = new.user_id;
  return null;
end $$;
revoke execute on function private.consent_sets_personalisation() from public, anon, authenticated, service_role;

create or replace trigger consents_personalisation_copy after insert on public.consents
  for each row when (new.type = 'personalisation') execute function private.consent_sets_personalisation();

-- One time, after the triggers so nothing slips between: every existing copy takes the latest answer
-- (no answer: false). updated_at moves so the nightly export sees the change.
-- backfill:start
update public.taste_profiles t set personalisation = private.personalisation_on(t.user_id), updated_at = now()
 where t.personalisation is distinct from private.personalisation_on(t.user_id);
-- backfill:end
