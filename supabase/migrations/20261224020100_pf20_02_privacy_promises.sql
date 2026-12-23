-- pf20 (screen claims U23, U24): two privacy promises the app makes and did not keep.
--
-- U23. Settings says: "Off stops new learning and deletes your taste profile within 24 hours." Off only
-- switched the copy; the weights, tags and vector stayed. A "no" now clears them at once, in the same
-- transaction, whoever writes the answer. The row stays (empty, back to 'onboarding'), so the "no" is
-- still readable and a later taste pick by the person can be saved. No answer at all is not a "no".
create or replace function private.clear_taste(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.taste_profiles
     set category_weights = '{}'::jsonb, top_tags = '{}', taste_vector = null, source = 'onboarding', updated_at = now()
   where user_id = person;
  delete from ranking.taste_neighbours where user_id = person;
end $$;
revoke execute on function private.clear_taste(uuid) from public, anon, authenticated, service_role;

create or replace function private.consent_sets_personalisation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_personalisation(new.user_id);
  update public.taste_profiles set personalisation = private.personalisation_on(new.user_id), updated_at = now()
   where user_id = new.user_id;
  -- The latest answer decides, so an older "no" written late does not clear a newer "yes".
  if not private.personalisation_on(new.user_id) then
    perform private.clear_taste(new.user_id);
  end if;
  return null;
end $$;
revoke execute on function private.consent_sets_personalisation() from public, anon, authenticated, service_role;

-- One time: everyone whose latest answer is already a "no".
select private.clear_taste(t.user_id)
  from public.taste_profiles t
 where exists (select 1 from public.consents c where c.user_id = t.user_id and c.type = 'personalisation')
   and not private.personalisation_on(t.user_id)
   and (t.category_weights <> '{}'::jsonb or t.top_tags <> '{}' or t.taste_vector is not null);

-- U24. The privacy notice says visit checks are kept 7 days. private.b30_nightly() deletes them, but nothing
-- ever ran it. This row makes the worker run it every night (handler takes.nightly in
-- apps/api/src/worker/handlers.ts: trust and weights, then the retention rules). Safe to repeat.
insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('takes_nightly', 'takes.nightly', null, '03:30', private.next_daily('03:30', 'Africa/Nairobi', now()))
on conflict (name) do nothing;
