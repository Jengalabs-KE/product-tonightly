-- B08 schema v1, part 15 (final review, fix 1): guards on what a signed-in user writes directly.
-- A user may write their own user_profiles, user_sensitive, saves, notification_prefs and four
-- columns of users. Three holes:
--   * user_profiles.privacy took any JSON. The public_profiles view cast hide_from_search to a
--     boolean, so one user storing a non-boolean there made every profile list and search fail,
--     for everyone, signed in or not.
--   * users.photo_path took any text. Account deletion hands that path to the API to delete from
--     Storage, and a signed link is built from it, so a user could aim it at someone else's file.
--   * No length limits on text the user types straight into the database.

-- Privacy settings: a fixed shape ------------------------------------------------------------------
-- Keys: visits, takes, plans (everyone | friends | only_me) and hide_from_search (true | false).
-- A later workstream that needs a new setting adds it here in its own migration.
alter table public.user_profiles add constraint user_profiles_privacy_shape check (
  case when jsonb_typeof(privacy) <> 'object' then false else
    (privacy - array['visits', 'takes', 'plans', 'hide_from_search']) = '{}'::jsonb
    and (not privacy ? 'visits' or privacy -> 'visits' in ('"everyone"'::jsonb, '"friends"'::jsonb, '"only_me"'::jsonb))
    and (not privacy ? 'takes'  or privacy -> 'takes'  in ('"everyone"'::jsonb, '"friends"'::jsonb, '"only_me"'::jsonb))
    and (not privacy ? 'plans'  or privacy -> 'plans'  in ('"everyone"'::jsonb, '"friends"'::jsonb, '"only_me"'::jsonb))
    and (not privacy ? 'hide_from_search' or jsonb_typeof(privacy -> 'hide_from_search') = 'boolean')
  end);

-- The view no longer casts: anything that is not the JSON value true counts as "not hidden", so a
-- stored bad value (an old row, a restore) can never raise an error for other people.
create or replace view public.public_profiles with (security_barrier = true) as
  select u.id, u.handle, u.first_name, u.photo_path, u.city_id, u.kind,
         p.bio, p.favourite_cuisine, p.persona
  from public.users u
  left join public.user_profiles p on p.user_id = u.id
  where u.status = 'active' and u.deleted_at is null
    and (auth.uid() is null or not private.is_blocked_between(auth.uid(), u.id))
    and (u.id = auth.uid()
         or (u.kind = 'member' and not coalesce(p.privacy -> 'hide_from_search' = 'true'::jsonb, false))
         or private.shares_group(u.id));

-- Plan settings are written by the API, but the same cast sat in a policy helper. The on/off
-- settings must be real yes/no values, so "anonymous pitches" or "open voting" can never be read
-- the wrong way round, and the helper no longer casts.
alter table public.plans add constraint plans_settings_shape check (
  case when jsonb_typeof(settings) <> 'object' then false else
    coalesce(jsonb_typeof(settings -> 'anonymous_pitches'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'open_voting'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'show_pitched_by'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'tilly_picks'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'anyone_with_link'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'approval_needed'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'pitch_limit'), 'number') = 'number'
  end);
create or replace function private.plan_setting(p uuid, setting text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select settings -> setting = 'true'::jsonb from public.plans where id = p), false)
$$;

-- Profile photo: only a file in the user's own Storage folder -------------------------------------
-- Rule for B09 and the apps: a user's own files live under "<user id>/..." in their bucket (the
-- usual Supabase Storage layout), and photo_path holds that object name. The API (service key) may
-- still store any path, for example a photo it copied in.
create or replace function private.users_owner_write_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.caller_role() in ('anon', 'authenticated')
     and new.photo_path is not null and new.photo_path is distinct from old.photo_path
     and (new.photo_path !~ ('^' || new.id::text || '/[A-Za-z0-9][A-Za-z0-9._/-]*$') or new.photo_path ~ '\.\.') then
    raise exception 'a profile photo must be a file in your own folder' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger users_owner_write_guard before update of photo_path on public.users
  for each row execute function private.users_owner_write_guard();

-- Length limits ------------------------------------------------------------------------------------
alter table public.users
  add constraint users_first_name_length check (char_length(first_name) <= 60),
  add constraint users_photo_path_length check (char_length(photo_path) <= 300);
alter table public.user_profiles
  add constraint user_profiles_cuisine_length check (char_length(favourite_cuisine) <= 80);
alter table public.saves
  add constraint saves_folder_length check (char_length(folder) <= 60);
alter table public.notification_prefs
  add constraint notification_prefs_type_length check (char_length(type) <= 60);

-- Sensitive lists: at most 40 items and 2,000 characters in each list.
alter table public.user_sensitive
  add constraint user_sensitive_lists_short check (
    cardinality(allergies) <= 40 and char_length(array_to_string(allergies, '', '')) <= 2000
    and cardinality(intolerances) <= 40 and char_length(array_to_string(intolerances, '', '')) <= 2000
    and cardinality(diet) <= 40 and char_length(array_to_string(diet, '', '')) <= 2000
    and cardinality(faith_rules) <= 40 and char_length(array_to_string(faith_rules, '', '')) <= 2000
    and cardinality(usual_start_areas) <= 10);
