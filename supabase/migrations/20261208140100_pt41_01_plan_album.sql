-- pt41 (plan/17 T41): a shared photo album on each finished Plan, so the night does not end with a
-- dead link. Members and joined guests of a Plan that has happened add photos and see each other's.
-- Nothing in an earlier migration changes, except private.storage_deletions_due (one more table).

-- 1. The album photos ------------------------------------------------------------------------------
--    One row per photo. Exactly one of user_id (a member) or guest_id (a guest with no account) says
--    who added it. `path` is "<plan id>/<random id>.<ext>" in the private `plan-albums` bucket.
--    `consent_at`: the person ticked "the people in this photo are happy for it to be shared".
--    `ready_at`: the API fetched the upload, checked it is the image it claims to be, and took out its
--    location and camera data (EXIF, XMP and the like). Only ready photos are listed.
--    Removing a photo sets `removed_at` and clears `path`, which queues the file for deletion (the
--    trigger below). Deleting the row (account deletion, a removed guest, a deleted Plan) does too.
create table if not exists public.plan_album_photos (
  id            uuid primary key default gen_random_uuid(),
  plan_id       uuid not null references public.plans (id) on delete cascade,
  user_id       uuid references public.users (id) on delete cascade,
  guest_id      uuid references public.plan_guests (id) on delete cascade,
  path          text unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  content_type  text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  bytes         integer not null check (bytes > 0 and bytes <= 5242880),
  consent_at    timestamptz not null,
  ready_at      timestamptz,
  removed_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_id) = 1),
  check ((removed_at is null) = (path is not null)),
  check (ready_at is null or ready_at >= created_at)
);
create index if not exists plan_album_photos_plan_idx on public.plan_album_photos (plan_id, created_at) where removed_at is null;
create index if not exists plan_album_photos_user_idx on public.plan_album_photos (user_id) where user_id is not null;
create index if not exists plan_album_photos_guest_idx on public.plan_album_photos (guest_id) where guest_id is not null;
alter table public.plan_album_photos enable row level security;   -- no policy: the API's service key only
comment on table public.plan_album_photos is
  'pt41: photos on a happened Plan. Service key only. Paths are queued for Storage deletion when cleared or the row goes.';

-- 2. Files go to the deletion queue when the path is cleared or the row is deleted (B08's trigger) ----
drop trigger if exists plan_album_photos_storage_delete on public.plan_album_photos;
create trigger plan_album_photos_storage_delete after delete or update of path on public.plan_album_photos
  for each row execute function private.queue_storage_delete('path');

-- 3. The queue must not delete a file a row still points at (as for the other tables) --------------
create or replace function private.storage_deletions_due(max_rows integer default 200)
returns table (id bigint, path text, is_folder boolean)
language plpgsql security definer set search_path = '' as $$
begin
  update public.storage_deletions d set done_at = now(), outcome = 'still_in_use'
   where d.done_at is null and not d.is_folder and (
     exists (select 1 from public.users u where u.photo_path = d.path)
     or exists (select 1 from public.take_media m where m.storage_path = d.path)
     or exists (select 1 from public.take_drafts t where t.audio_path = d.path)
     or exists (select 1 from public.place_photos p where p.storage_path = d.path)
     or exists (select 1 from public.event_submissions e where e.poster_path = d.path)
     or exists (select 1 from public.plan_album_photos a where a.path = d.path));
  return query select d.id, d.path, d.is_folder from public.storage_deletions d
                where d.done_at is null order by d.id limit greatest(max_rows, 0);
end $$;
revoke execute on function private.storage_deletions_due(integer) from public, anon, authenticated;

-- 4. The bucket: private, written only through one-time upload links the API signs (as b42_01) -----
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('plan-albums', 'plan-albums', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false;
  end if;
end $$;

-- Data rights: `user_id` is a foreign key to public.users, so private.user_columns() lists it.
-- Download my data then includes a member's album rows, and account deletion removes them (cascade),
-- which queues each file through the trigger above. Guests have no account: their rows go with
-- their plan_guests row (the organiser removing them) or with the Plan.

-- 5. Reporting and taking down one photo (review round 1, finding 4) -------------------------------
--    Someone in a photo has no way to act, and staff could not target it. A viewer's "Report this
--    photo" files a takedown request (channel listing_button) naming the photo, so the 24-hour
--    promise covers it. Staff target `plan_album_photos` on Takedowns: hide sets `held_at` (the photo
--    leaves the album, its file stays so a rejected request can show it again); remove clears `path`,
--    which queues the file for deletion, and the row stays as a record.
alter table public.plan_album_photos add column if not exists held_at timestamptz;
create index if not exists plan_album_photos_plan_idx2 on public.plan_album_photos (plan_id, created_at) where removed_at is null and held_at is null;

create or replace function private.album_photo_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('tonightly.storage_reason', 'album photo takedown', true);
  update public.plan_album_photos set removed_at = coalesce(removed_at, now()), held_at = null, path = null where id = p_id;
  perform set_config('tonightly.storage_reason', '', true);
end $$;
revoke execute on function private.album_photo_remove(uuid) from public, anon, authenticated;

-- B21's takedown tools, as last defined in pex_01_activities, with one more kind of target.
create or replace function private.admin_takedown_targets(p_actor uuid, p_request uuid, p_targets jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  clean jsonb := '[]'::jsonb;
  hid jsonb := '[]'::jsonb;
  hit uuid;
begin
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed' using errcode = '55000';
  end if;
  if p_targets is null or jsonb_typeof(p_targets) <> 'array' then
    raise exception 'targets must be a list' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_targets) loop
    if jsonb_typeof(item) = 'string' then
      clean := clean || jsonb_build_array(item);       -- a link, kept as given
      continue;
    end if;
    if jsonb_typeof(item) <> 'object' or item ->> 'table' is null or item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos')
       or (item ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'each target is a link or {table: places|events|activities|plan_album_photos, id}' using errcode = '22023';
    end if;
    if (item ->> 'table' = 'places' and not exists (select 1 from public.places where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'events' and not exists (select 1 from public.events where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'activities' and not exists (select 1 from public.activities where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'plan_album_photos' and not exists (select 1 from public.plan_album_photos where id = (item ->> 'id')::uuid and removed_at is null)) then
      raise exception 'target % was not found', item ->> 'id' using errcode = 'P0002';
    end if;
    clean := clean || jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', lower(item ->> 'id')));
    -- The same venue or event under every record it is merged with is covered too (things to do are not merged).
    if item ->> 'table' not in ('activities', 'plan_album_photos') then
      clean := clean || coalesce((
        select jsonb_agg(jsonb_build_object('table', item ->> 'table', 'id', f::text))
          from unnest(private.admin_merge_family(rtrim(item ->> 'table', 's'), (item ->> 'id')::uuid)) f
         where not clean @> jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', f::text))), '[]'::jsonb);
    end if;
  end loop;
  if t.hidden_at is not null then
    if exists (select 1 from jsonb_array_elements(t.targets) o where jsonb_typeof(o) = 'object' and not clean @> jsonb_build_array(o)) then
      raise exception 'a hidden listing cannot be dropped from the request; reject or correct the request to show it again'
        using errcode = '55000';
    end if;
    -- Listings added now are hidden at once, like the first ones.
    for item in select * from jsonb_array_elements(clean) loop
      continue when jsonb_typeof(item) <> 'object' or t.targets @> jsonb_build_array(item);
      if item ->> 'table' = 'plan_album_photos' then
        update public.plan_album_photos set held_at = now()
         where id = (item ->> 'id')::uuid and removed_at is null and held_at is null returning id into hit;
      elsif item ->> 'table' = 'activities' then
        update public.activities set listing_status = 'hidden', review_reason = 'takedown'
         where id = (item ->> 'id')::uuid
           and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning id into hit;
      else
        execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
      end if;
      hit := null;
    end loop;
  end if;
  update public.takedown_requests set targets = clean where id = p_request;
  perform private.admin_log('takedown.targets', 'takedown_requests', p_request::text, v_role,
                            jsonb_build_object('targets', clean, 'before', t.targets, 'hid', hid));
  return jsonb_build_object('id', p_request, 'targets', clean);
end $$;

create or replace function private.admin_takedown_act(p_actor uuid, p_request uuid, p_action text, p_reason text default null,
                                                      p_optout_pattern text default null, p_optout_scope text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  new_state text;
  n integer := 0;
  hit uuid;
  hid jsonb := '[]'::jsonb;
  shown jsonb := '[]'::jsonb;
  reason text;
  founders_call boolean;
  dom text;
  why text;
begin
  if p_action is null or p_action not in ('hide', 'remove', 'correct', 'reject', 'escalate') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed (%)', t.state using errcode = '55000';
  end if;
  if p_action = 'hide' and (t.state not in ('received', 'escalated') or t.hidden_at is not null) then
    raise exception 'this request is already %', t.state using errcode = '55000';
  end if;
  -- Legal notices, platform requests and whole-source requests are the founder's the same day
  -- (plan/03 section 11.2). Others may hide them first and escalate; only the founder closes them.
  founders_call := t.legal_notice or t.channel = 'legal' or t.scope in ('source', 'all_from_domain') or t.state = 'escalated';
  if founders_call and v_role <> 'founder' and p_action not in ('hide', 'escalate') then
    raise exception 'only the founder can close a legal notice, a platform or whole-source request, or an escalated request'
      using errcode = '42501';
  end if;
  if p_action in ('reject', 'escalate') then
    reason := private.admin_need_reason(p_reason);
  elsif p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;
  if p_action = 'reject' and p_optout_pattern is not null then
    raise exception 'a rejected request adds no opt-out' using errcode = '22023';
  end if;
  if (p_optout_pattern is null) <> (p_optout_scope is null) then
    raise exception 'give the opt-out pattern and its scope together' using errcode = '22023';
  end if;
  if p_optout_scope = 'domain' and v_role <> 'founder' and private.activity_is_public_suffix(p_optout_pattern) then
    raise exception 'only the founder can opt out a whole public suffix such as co.ke' using errcode = '42501';
  end if;

  new_state := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' when 'correct' then 'corrected'
                             when 'reject' then 'rejected' else 'escalated' end;
  if p_action in ('hide', 'remove')
     and not exists (select 1 from jsonb_array_elements(t.targets) x where jsonb_typeof(x) = 'object') then
    raise exception 'set the listings this request covers first' using errcode = '22023';
  end if;
  if p_action = 'hide' and t.state = 'escalated' then
    new_state := 'escalated';
  end if;
  update public.takedown_requests
     set state = new_state,
         hidden_at = case when p_action in ('hide', 'remove') then coalesce(hidden_at, now()) else hidden_at end,
         decided_by = case when p_action in ('remove', 'correct', 'reject') then p_actor else decided_by end,
         decision_reason = coalesce(reason, decision_reason)
   where id = p_request;

  for item in select * from jsonb_array_elements(t.targets) loop
    continue when jsonb_typeof(item) <> 'object';
    if item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos') then
      raise exception 'a target must be a place, an event, a thing to do or an album photo' using errcode = '22023';
    end if;
    if p_action = 'hide' then
      if item ->> 'table' = 'plan_album_photos' then
        update public.plan_album_photos set held_at = now()
         where id = (item ->> 'id')::uuid and removed_at is null and held_at is null returning id into hit;
      elsif item ->> 'table' = 'activities' then
        update public.activities set listing_status = 'hidden', review_reason = 'takedown'
         where id = (item ->> 'id')::uuid
           and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning id into hit;
      else
        execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    elsif p_action = 'remove' then
      if item ->> 'table' = 'plan_album_photos' then
        perform private.album_photo_remove((item ->> 'id')::uuid);
      elsif item ->> 'table' = 'activities' then
        perform private.admin_remove_activity((item ->> 'id')::uuid, 'takedown');
      else
        perform private.admin_remove_listing(item ->> 'table', (item ->> 'id')::uuid, 'takedown');
      end if;
      n := n + 1;
    end if;
  end loop;

  if p_action in ('reject', 'correct') then
    -- Show again what this request hid (plan/03 section 11.4: a real, open business stays listed),
    -- unless another open request still covers it.
    for item in
      select distinct x from public.audit_log a, jsonb_array_elements(coalesce(a.detail -> 'hid', '[]')) x
       where a.action in ('admin.takedown.hide', 'admin.takedown.targets') and a.target_table = 'takedown_requests'
         and a.target_id = p_request::text
    loop
      continue when item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos');
      continue when private.admin_takedown_hold(item ->> 'table', (item ->> 'id')::uuid) = 'open';
      continue when item ->> 'table' not in ('activities', 'plan_album_photos')
                    and exists (select 1 from public.merges mg where mg.merged_id = (item ->> 'id')::uuid and mg.undone_at is null);
      if item ->> 'table' = 'plan_album_photos' then
        update public.plan_album_photos set held_at = null
         where id = (item ->> 'id')::uuid and removed_at is null and held_at is not null returning id into hit;
      elsif item ->> 'table' = 'activities' then
        -- Shown only if its title, kind, area and point are still held by a readable source. If a
        -- paused or opted-out source took one, the card stays hidden under that reason (a person, or
        -- the unpause of the source, decides), and it is not counted as shown.
        why := private.activity_unreadable_facts((item ->> 'id')::uuid);
        if why is not null then
          update public.activities set review_reason = why
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown';
        else
          update public.activities set listing_status = 'live', review_reason = null
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown' returning id into hit;
        end if;
      else
        execute format('update public.%I set listing_status = ''live'' where id = $1 and listing_status = ''hidden'' returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        shown := shown || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    end loop;
  end if;

  if p_optout_pattern is not null then
    perform private.admin_add_optout(p_optout_pattern, p_optout_scope, p_request);
  end if;
  -- A whole-domain removal also takes the domain's links off every thing to do. It pauses sources that
  -- places and events share, so it is the founder's call and only on `remove`. A curator's domain
  -- opt-out deletes nothing: the opt-out list (source_optouts) already refuses new links.
  if p_action = 'remove' and v_role = 'founder' then
    for dom in
      select x from (
        select p_optout_pattern as x where p_optout_scope = 'domain'
        union
        select x #>> '{}' from jsonb_array_elements(t.targets) x where t.scope = 'all_from_domain' and p_action = 'remove'
                                                                       and jsonb_typeof(x) = 'string') s
       where x is not null
    loop
      dom := regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '');
      if dom ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then
        perform private.activity_remove_by_domain(dom, p_request);
      end if;
    end loop;
  end if;
  perform private.admin_log('takedown.' || p_action, 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', t.state, 'to', new_state, 'listings_changed', n, 'reason', reason,
                                         'hid', case when jsonb_array_length(hid) > 0 then hid end,
                                         'shown_again', case when jsonb_array_length(shown) > 0 then shown end,
                                         'optout', p_optout_pattern, 'legal_notice', t.legal_notice,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', new_state, 'listings_changed', n);
end $$;
