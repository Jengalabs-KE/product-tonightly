-- pxl6r: two things the app must not do with data that only a source gave.
--
-- 1. Show a web address nobody opened. A place's web address is shown when the venue or a person in admin typed it,
--    or when somebody opened it and found it to be the place's own (a row in place_website_checks). The stored value
--    stays in places.website: the loaders use it to find doubles. Every screen and every way out asks
--    private.place_website_shown(place) instead of reading the column.
-- 2. Show a place that is no place to go out to (a block of flats, a school, a "historic site" only one source knows).
--    The rule itself is in the reader (services/ingest, going_out.py). This step gives it a place to write:
--      * the place gets the kind 'everyday' and our category value 'other', as the sorting job does, so each surface
--        that leaves everyday places out leaves it out too. listing_status stays 'live', so a plan, save or booking that
--        holds the place still opens and says its name;
--      * place_rule_hides says why, holds what was there before, and keeps it off the Everyday list and the map as well;
--      * place_rule_changes lists what each run changed, so a run can be undone exactly.
--    Nothing is deleted. A person's choice always wins (private.place_rule_person says which acts are one).
-- The ticket link of an event follows 1 when it is on the web site of its place (private.event_link_may_show).
--
-- It changes no row when it is put in. Locks on places are short (two foreign keys and one trigger); three small indexes
-- hold off writing to the log and to two staff tables while they are made. The program that runs beside it does not know
-- the new tables and goes on as before. Safe to run again.

-- 1. Web addresses -----------------------------------------------------------------------------------

create table if not exists public.place_website_checks (
  place_id        uuid primary key references public.places (id) on delete cascade,
  -- The address that was opened. The mark counts for this address only.
  url             text not null check (length(url) <= 2000 and url ~* '^https?://'),
  checked_by_kind text not null check (checked_by_kind in ('person', 'program')),
  checked_by      uuid references public.users (id) on delete set null,
  how             text not null check (length(how) between 3 and 500),
  checked_at      timestamptz not null default now(),
  check (checked_by_kind = 'person' or checked_by is null)
);
comment on table public.place_website_checks is
  'Who opened a place''s web address and found it to be the place''s own, and when. Goes when the address changes.';

alter table public.place_website_checks enable row level security;
drop policy if exists place_website_checks_staff_read on public.place_website_checks;
create policy place_website_checks_staff_read on public.place_website_checks for select to authenticated
  using (private.is_staff());
revoke all on public.place_website_checks from anon, authenticated;
grant select on public.place_website_checks to authenticated;

-- The address that may be shown; null when nobody vouches for the one we hold. The caller decides first whether the
-- place itself may be seen.
create or replace function private.place_website_shown(p_place uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.website
    from public.places p
   where p.id = p_place and p.listing_status <> 'removed' and p.website ~* '^https?://'
     and (exists (select 1 from public.place_website_checks c where c.place_id = p.id and c.url = p.website)
          or exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                      where v.place_id = p.id and v.field = 'website' and v.is_current and s.key in ('venue', 'staff')
                        and v.value = to_jsonb(p.website)))
$$;

-- A new address takes the mark away, also when the old one comes back later. Looked at when the transaction ends: a
-- loader writes its own value first and the winning one is put back in the same transaction.
create or replace function private.place_website_mark_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.place_website_checks c
   where c.place_id = new.id
     and not exists (select 1 from public.places p
                      where p.id = c.place_id and p.website = c.url and p.listing_status <> 'removed');
  return null;
end $$;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_trigger where tgrelid = 'public.places'::regclass and tgname = 'pxl6r_website_mark_off') then
    create constraint trigger pxl6r_website_mark_off after update of website, listing_status on public.places
      deferrable initially deferred for each row
      when (old.website is distinct from new.website or (new.listing_status = 'removed' and old.listing_status <> 'removed'))
      execute function private.place_website_mark_off();
  end if;
end $$;

-- The staff step: "I opened it, it is the place's own" (p_own), or take the mark off again.
create or replace function private.admin_place_website_check(p_actor uuid, p_place uuid, p_url text, p_own boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  pl record;
begin
  select id, website, listing_status into pl from public.places where id = p_place for update;
  if not found then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if pl.listing_status = 'removed' then
    raise exception 'this place is removed' using errcode = '55000';
  end if;
  if p_own is null then
    raise exception 'say whether the address is the place''s own' using errcode = '22023';
  end if;
  if p_own then
    if pl.website is null or pl.website is distinct from p_url then
      raise exception 'the web address changed since you opened it; look at the new one' using errcode = '55000';
    end if;
    if pl.website !~* '^https?://' then
      raise exception 'only an http or https address can be marked' using errcode = '22023';
    end if;
    insert into public.place_website_checks as c (place_id, url, checked_by_kind, checked_by, how, checked_at)
    values (p_place, pl.website, 'person', p_actor, reason, now())
    on conflict (place_id) do update set url = excluded.url, checked_by_kind = excluded.checked_by_kind,
      checked_by = excluded.checked_by, how = excluded.how, checked_at = excluded.checked_at;
  else
    delete from public.place_website_checks where place_id = p_place;
    if not found then
      raise exception 'this web address has no mark' using errcode = '55000';
    end if;
  end if;
  perform private.admin_log('place.websiteCheck', 'places', p_place::text, v_role,
    jsonb_build_object('own', p_own, 'url', p_url, 'reason', reason));
  return jsonb_build_object('id', p_place, 'shown', private.place_website_shown(p_place) is not null);
end $$;

-- The same for an event's ticket link. A venue's own page is often where the event was read, so the link can be the very
-- address nobody checked. Two addresses are on one site when one host is the other or a part of it. On a site many share
-- (a ticket seller, a social network) only the place's own page there, and what is under it, is the place's.
-- Sources write one address in many ways, so both are read the same way first: without 'https://' (some leave it out),
-- a user name, 'www.' or 'm.', a port, a last slash, blanks around it and capitals. What has no host is on no site.
create or replace function private.web_same_site(p_url text, p_site text) returns boolean
language sql immutable set search_path = '' as $$
  with bare as (
    select n, regexp_replace(lower(v), '^\s*((https?:)?//)?([^/?#@\s]*@)?((www|m)\.(?=[^/?#:\s]*\.))*', '') as a
      from (values (1, p_url), (2, p_site)) x(n, v)
  ), part as (
    select n, rtrim(substring(a from '^[^/?#:\s]+\.[^/?#:\s]+'), '.') as host,
           rtrim(coalesce(substring(a from '^[^/?#\s]+([^?#\s]*)'), ''), '/') as path
      from bare
  ), x as (
    select u.host as uh, s.host as sh, u.path as up, s.path as sp from part u, part s where u.n = 1 and s.n = 2)
  select coalesce(case
    when uh ~ shared and sh ~ shared then uh = sh and (up = sp or (sp <> '' and starts_with(up, sp || '/')))
    else uh = sh or right(uh, length(sh) + 1) = '.' || sh or right(sh, length(uh) + 1) = '.' || uh end, false)
  from x, (select '(^|\.)(ticketsasa\.com|mookh\.com|quicket\.co\.ke|quicket\.com|lu\.ma|luma\.com|hustlesasa\.com|tikiti\.co\.ke|'
    || 'eventbrite\.[a-z.]+|meetup\.com|allevents\.in|facebook\.com|fb\.com|fb\.me|instagram\.com|tiktok\.com|twitter\.com|x\.com|'
    || 'youtube\.com|linktr\.ee|google\.com|goo\.gl|forms\.gle|bit\.ly)$' as shared) k
$$;

-- May this link of the event be shown? Yes, unless it is on its place's web address and nobody vouches for that one. A
-- link that staff typed, or that came from the venue or a partner (who sells the tickets) itself, may.
create or replace function private.event_link_may_show(p_event uuid, p_url text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e left join public.places p on p.id = e.place_id
     where e.id = p_event and e.listing_status <> 'removed'
       and (p.website is null or not private.web_same_site(p_url, p.website)
            or private.place_website_shown(p.id) is not null
            or exists (select 1 from public.event_sources es join public.sources s on s.id = es.source_id
                        where es.event_id = e.id and s.type in ('venue', 'partner') and not s.paused and not s.opted_out
                          and e.ticket_url = p_url
                          and (es.url = p_url or es.evidence ? 'ticket_url' or es.evidence -> 'where' ? 'ticket_url'))
            or exists (select 1 from public.audit_log a
                        where a.target_table = 'events' and a.target_id = e.id::text and a.action = 'admin.event.edit'
                          and a.detail -> 'changes' ->> 'ticket_url' = p_url)
            or exists (select 1 from public.audit_log a
                        where a.action = 'admin.queue.decide' and a.detail #>> '{published,id}' = e.id::text
                          and a.detail -> 'edits' ->> 'ticket_url' = p_url)))
$$;

create or replace function private.event_ticket_shown(p_event uuid) returns text
language sql stable security definer set search_path = '' as $$
  select e.ticket_url from public.events e where e.id = p_event and private.event_link_may_show(e.id, e.ticket_url)
$$;

-- The feeds' event cards carry the ticket link too.
do $$
declare
  def text := pg_catalog.pg_get_functiondef('ranking.event_display(ranking.edoc, ranking.erow, ranking.ctx)'::regprocedure);
  new_def text;
begin
  if def not like '%event_ticket_shown%' then
    new_def := replace(def, '''ticket_url'', e.ticket_url', '''ticket_url'', private.event_ticket_shown(e.id)');
    if new_def = def then raise exception 'pxl6r: the event card is not as expected'; end if;
    execute new_def;
  end if;
end $$;

-- 2. Places hidden by the rule ------------------------------------------------------------------------

create table if not exists public.place_rule_hides (
  place_id    uuid primary key references public.places (id) on delete cascade,
  rule        text not null check (rule in ('historic_site', 'home_name', 'school_name')),
  -- The word in the name, or the source's kind, that the rule went by.
  word        text check (length(word) <= 100),
  state       text not null check (state in ('hidden', 'shown')),
  -- Why it is shown again: a run was undone, somebody in admin chose, or the rule no longer fits.
  shown_why   text check (shown_why in ('undo', 'person', 'rule')),
  run_id      text not null check (length(run_id) between 1 and 80),
  -- The place_kinds row, the category and the category value of ours from before; what a bring-back restores.
  was         jsonb not null default '{}'::jsonb,
  hidden_at   timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((state = 'shown') = (shown_why is not null))
);

create table if not exists public.place_rule_changes (
  run_id     text not null,
  place_id   uuid not null references public.places (id) on delete cascade,
  -- needs_person: the rule fits and the place stays as it is; somebody has to look (`why`).
  change     text not null check (change in ('hidden', 'shown', 'needs_person')),
  rule       text not null,
  word       text,
  -- clear_kind: its source gives a kind that is plainly a place to go. left_over: an old value stands in the way.
  why        text check (why in ('clear_kind', 'left_over', 'error')),
  -- The run that had hidden it before this one, if any: an undo gives the place back to that run.
  hid_by     text,
  at         timestamptz not null default now(),
  undone_at  timestamptz,
  primary key (run_id, place_id),
  check ((change = 'needs_person') = (why is not null))
);
create index if not exists place_rule_changes_place_idx on public.place_rule_changes (place_id);

-- For private.place_rule_person, which is asked for each place the rule could touch.
create index if not exists audit_log_published_idx on public.audit_log ((detail #>> '{published,id}'))
  where action = 'admin.queue.decide';
create index if not exists hand_check_items_place_idx on public.hand_check_items (place_id);
create index if not exists trending_entries_staff_idx on ranking.trending_entries (item_id) where decided_how = 'staff';

alter table public.place_rule_hides enable row level security;
alter table public.place_rule_changes enable row level security;
drop policy if exists place_rule_hides_staff_read on public.place_rule_hides;
create policy place_rule_hides_staff_read on public.place_rule_hides for select to authenticated using (private.is_staff());
drop policy if exists place_rule_changes_staff_read on public.place_rule_changes;
create policy place_rule_changes_staff_read on public.place_rule_changes for select to authenticated using (private.is_staff());
revoke all on public.place_rule_hides, public.place_rule_changes from anon, authenticated;
grant select on public.place_rule_hides, public.place_rule_changes to authenticated;

-- Hidden by the rule right now? The category is part of it: a venue or a person who gives it another one shows it.
create or replace function private.place_rule_hidden(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.place_rule_hides h join public.places p on p.id = h.place_id
                  where h.place_id = p_place and h.state = 'hidden' and p.category = 'other')
$$;

-- Has a person said that this place is right? Then the rule keeps its hands off, also when a run is undone. It counts when
-- staff or the venue chose the place itself or kept it before people. What they say about a thing that hangs on it (its web
-- address, its hours from a page, a deal, a chip, a booking, a report that was turned down) does not.
create or replace function private.place_rule_person(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive ids(id) as (  -- the place, and the records staff or the job joined to it
    select p_place
    union
    select m.merged_id from ids join public.merges m on m.kept_id = ids.id and m.kind = 'place' and m.undone_at is null
  ), open_ids(id) as (  -- those of them that the rule does not hide now
    select ids.id from ids
     where not exists (select 1 from public.place_rule_hides h where h.place_id = ids.id and h.state = 'hidden')
  )
  select
      -- Staff said what kind it is, or set its category.
      exists (select 1 from ids join public.place_kinds k on k.place_id = ids.id where k.method = 'person')
      or exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p_place and v.field in ('category', 'subcategory')
                    and s.key = 'staff' and (v.field = 'subcategory' or coalesce(v.confidence, 0) >= 1))
      -- The venue claimed it, or wrote anything on its page.
      or exists (select 1 from ids join public.places p on p.id = ids.id where p.claimed_by is not null)
      or exists (select 1 from ids join public.venue_claims c on c.place_id = ids.id where c.status = 'verified')
      or exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p_place and s.key = 'venue')
      -- Staff published it from the queue, as it was or with an edit.
      or exists (select 1 from public.audit_log a
                  where a.detail #>> '{published,id}' = any (array(select ids.id::text from ids)) and a.action = 'admin.queue.decide' and a.detail #>> '{published,table}' = 'places'
                    and a.detail ->> 'decision' in ('publish', 'edit_publish')
                    -- Hours or a closure that were approved for a place we had are no word on the place.
                    and not exists (select 1 from public.candidates c
                                     where c.id::text = a.detail ->> 'candidate_id' and c.kind <> 'place'))
      -- Staff put its listing back, on its page or from a report.
      or exists (select 1 from public.audit_log a
                  where a.target_table = 'places' and a.target_id = any (array(select ids.id::text from ids)) and a.action = 'admin.listing.status' and a.detail ->> 'to' = 'live')
      or exists (select 1 from public.reports r
                  where r.target_table = 'places' and r.target_id = any (array(select ids.id from ids)) and r.decision = 'restore')
      -- Staff chose it: it stands in a collection, among the editors' picks or on the trending list they published.
      or exists (select 1 from ids join public.curated_collections c
                    on c.items @> jsonb_build_array(jsonb_build_object('place_id', ids.id)))
      or exists (select 1 from ids join public.editorial_picks e on e.place_id = ids.id)
      or exists (select 1 from ids join ranking.trending_entries t on t.item_id = ids.id
                  where t.kind = 'place' and t.decided_how = 'staff' and t.status = 'published')
      -- These can be done to a place that is hidden now, by somebody who sees that it is: then they do not show it.
      -- Staff corrected any other field, its point on the map too.
      or (not exists (select 1 from public.place_rule_hides h where h.place_id = p_place and h.state = 'hidden')
          and exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                       where v.place_id = p_place and s.key = 'staff' and v.field <> 'category' and coalesce(v.confidence, 0) >= 1))
      -- Staff checked it by hand and said that its kind is right (the last check counts).
      or coalesce((select h.right_category from open_ids join public.hand_check_items h on h.place_id = open_ids.id
                    where h.checked_at is not null order by h.checked_at desc limit 1), false)
      -- Staff put an event there themselves.
      or exists (select 1 from ids join public.events e on e.place_id = ids.id
                   join public.audit_log a on a.target_table = 'events' and a.target_id = e.id::text
                  where a.action = 'admin.event.edit'
                    and a.detail -> 'changes' ->> 'place_id' in (select open_ids.id::text from open_ids))
      or exists (select 1 from ids join public.events e on e.place_id = ids.id
                   join public.audit_log a on a.detail #>> '{published,id}' = e.id::text
                  where a.action = 'admin.queue.decide'
                    and a.detail -> 'edits' ->> 'place_id' in (select open_ids.id::text from open_ids))
$$;

-- A category value of ours that the sorting job left behind without its row in place_kinds (two records were joined).
-- Nothing says whose word it is, so nothing can be written over it: a person has to say what the place is.
create or replace function private.place_rule_left_over(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p_place and v.field = 'category' and s.key = 'staff')
     and not coalesce((select k.category_written from public.place_kinds k where k.place_id = p_place), false)
$$;

-- The rule fits but the place stays as it is: it goes on the run's list for a person. Nothing else changes.
create or replace function private.place_rule_ask(p_place uuid, p_rule text, p_word text, p_run text, p_why text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  insert into public.place_rule_changes as c (run_id, place_id, change, rule, word, why)
  values (p_run, p_place, 'needs_person', p_rule, left(p_word, 100), p_why)
  on conflict (run_id, place_id) do update set rule = excluded.rule, word = excluded.word, why = excluded.why, at = now()
    where c.change = 'needs_person';
  return 'needs_person';
end $$;

-- Hide one place. 'hidden' when it changed something; else why not. p_again: also one whose hiding was undone.
create or replace function private.place_rule_hide(p_place uuid, p_rule text, p_word text, p_run text, p_again boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_src uuid := (select id from public.sources where key = 'staff');
  pl record;
  h public.place_rule_hides;
  before jsonb;
  answer text;
  v_hid text;
begin
  select id, category, subcategory, listing_status into pl from public.places where id = p_place for update;
  if not found or pl.listing_status <> 'live' then
    return 'not_live';
  end if;
  if private.place_rule_person(p_place) then
    return 'person';
  end if;
  select * into h from public.place_rule_hides where place_id = p_place for update;
  if h.state = 'hidden' and pl.category = 'other' then
    return 'already';
  end if;
  if h.shown_why = 'undo' and not coalesce(p_again, false) then
    return 'undone';
  end if;
  if not private.is_going_out(pl.category, pl.subcategory) then
    return 'not_shown';
  end if;
  if private.place_rule_left_over(p_place) then
    return private.place_rule_ask(p_place, p_rule, p_word, p_run, 'left_over');
  end if;
  select jsonb_build_object('kind', to_jsonb(k), 'category', pl.category,
           'ours', (select v.value from public.place_field_values v
                     where v.place_id = p_place and v.source_id = staff_src and v.field = 'category'
                     order by v.fetched_at desc limit 1))
    into before
    from (select 1) one left join public.place_kinds k on k.place_id = p_place;
  answer := private.place_kind_apply(p_place, 'everyday', 'mapped', 0.9,
    case p_rule when 'historic_site' then 'a historic site only one source knows' else 'the name says ' || coalesce(p_word, p_rule) end,
    array[coalesce(p_word, p_rule)]);
  if answer <> 'sorted' then
    raise exception 'place % could not be hidden: %', p_place, answer using errcode = '55000';
  end if;
  insert into public.place_rule_hides as t (place_id, rule, word, state, shown_why, run_id, was, hidden_at, updated_at)
  values (p_place, p_rule, p_word, 'hidden', null, p_run, before, now(), now())
  on conflict (place_id) do update set rule = excluded.rule, word = excluded.word, state = 'hidden', shown_why = null,
    run_id = excluded.run_id, was = excluded.was, hidden_at = now(), updated_at = now();
  -- A run's list holds what it changed against the state before it. Shown and hidden again in one run is no change.
  delete from public.place_rule_changes where run_id = p_run and place_id = p_place and change = 'shown' and undone_at is null
    returning hid_by into v_hid;
  if found then
    update public.place_rule_hides set run_id = coalesce(v_hid, run_id) where place_id = p_place;
  else
    insert into public.place_rule_changes as c (run_id, place_id, change, rule, word, hid_by)
    values (p_run, p_place, 'hidden', p_rule, p_word, nullif(h.run_id, p_run))
    on conflict (run_id, place_id) do update set change = 'hidden', rule = excluded.rule, word = excluded.word, why = null,
      hid_by = coalesce(excluded.hid_by, c.hid_by), at = now(), undone_at = null;
  end if;
  return 'hidden';
end $$;

-- Bring one place back as it was. p_why: 'rule' (a second source came, or the name no longer says it), 'person' (somebody
-- in admin or the venue spoke since) or 'undo'.
create or replace function private.place_rule_show(p_place uuid, p_why text, p_run text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_src uuid := (select id from public.sources where key = 'staff');
  h public.place_rule_hides;
  k public.place_kinds;
  old public.place_kinds;
  v_hid text;
begin
  if p_why is null or p_why not in ('rule', 'undo', 'person') then
    raise exception 'unknown reason %', p_why using errcode = '22023';
  end if;
  perform 1 from public.places where id = p_place for update;
  select * into h from public.place_rule_hides where place_id = p_place for update;
  if h.place_id is null or h.state <> 'hidden' then
    return 'not_hidden';
  end if;
  select * into k from public.place_kinds where place_id = p_place for update;
  if k.method is distinct from 'person' then
    -- Only the job's own value (stored below 1) goes; what a person typed stays.
    delete from public.place_field_values
     where place_id = p_place and source_id = staff_src and field = 'category' and coalesce(confidence, 0) < 1;
    delete from public.place_kinds where place_id = p_place;
    if jsonb_typeof(h.was -> 'kind') = 'object' then
      old := jsonb_populate_record(null::public.place_kinds, h.was -> 'kind');
      if old.decided_by is not null and not exists (select 1 from public.users where id = old.decided_by) then
        old.decided_by := null;
      end if;
      insert into public.place_kinds select (old).*;
      if old.category_written and jsonb_typeof(h.was -> 'ours') = 'string' then
        insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
        values (p_place, 'category', h.was -> 'ours', staff_src, 'ours', least(coalesce(old.confidence, 0.5), 0.99), false);
      end if;
    end if;
    perform private.recompute_place_fields(p_place, '{}', false);
  end if;
  update public.place_rule_hides set state = 'shown', shown_why = p_why, updated_at = now() where place_id = p_place;
  if p_run is not null then
    -- The same: hidden and shown again in one run is no change.
    delete from public.place_rule_changes where run_id = p_run and place_id = p_place and change = 'hidden' and undone_at is null
      returning hid_by into v_hid;
    if found then
      update public.place_rule_hides set run_id = coalesce(v_hid, run_id) where place_id = p_place;
    else
      insert into public.place_rule_changes as c (run_id, place_id, change, rule, word, hid_by)
      values (p_run, p_place, 'shown', h.rule, h.word, h.run_id)
      on conflict (run_id, place_id) do update set change = 'shown', rule = excluded.rule, word = excluded.word, why = null,
        hid_by = excluded.hid_by, at = now(), undone_at = null;
    end if;
  end if;
  return 'shown';
end $$;

-- Undo what one run changed, up to p_limit places at a time; answers how many it went through (0: done). Each place goes
-- back to the state before that run. What a person said since stands.
create or replace function private.place_rule_undo(p_run text, p_limit integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c record;
  n integer := 0;
begin
  for c in select * from public.place_rule_changes where run_id = p_run and undone_at is null and change <> 'needs_person'
            order by place_id limit greatest(coalesce(p_limit, 500), 1) for update loop
    -- A later run may have spoken about the place since: then this run's change is no longer the one in force.
    if c.change = 'hidden' then
      if exists (select 1 from public.place_rule_hides where place_id = c.place_id and run_id = p_run) then
        perform private.place_rule_show(c.place_id, 'undo');
        update public.place_rule_hides set run_id = coalesce(c.hid_by, run_id) where place_id = c.place_id;
      end if;
    else
      -- Hidden again under the run that had hidden it, so that one can still be undone after this one. Shown by a run
      -- after this one, for a reason of its own: that is the state in force. The run that had hidden it is undone itself:
      -- then nothing wants it hidden any more.
      if not exists (select 1 from public.place_rule_changes x
                                where x.place_id = c.place_id and x.change = 'shown' and x.undone_at is null
                                  and x.run_id <> p_run and x.at > c.at)
         and not exists (select 1 from public.place_rule_changes x
                          where x.place_id = c.place_id and x.run_id = c.hid_by and x.change = 'hidden' and x.undone_at is not null) then
        perform private.place_rule_hide(c.place_id, c.rule, c.word, coalesce(c.hid_by, p_run || ':undo'), true);
      end if;
    end if;
    update public.place_rule_changes set undone_at = now() where run_id = p_run and place_id = c.place_id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- A person in admin says what the place is: the rule's row goes. Also for 'everyday': it is then an everyday place like
-- the others, on the Everyday list, and no longer one the rule keeps off it.
create or replace function private.place_rule_person_chose() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.place_rule_hides set state = 'shown', shown_why = 'person', updated_at = now()
   where place_id = new.place_id and state = 'hidden';
  return null;
end $$;
drop trigger if exists pxl6r_person_chose on public.place_kinds;
create trigger pxl6r_person_chose after insert or update on public.place_kinds for each row
  when (new.method = 'person') execute function private.place_rule_person_chose();

-- The sorting job leaves a place the rule hid alone; else a changed source word would show it until the next refresh.
create or replace function private.place_kind_record(
  p_place uuid, p_verdict text, p_method text, p_confidence real, p_why text,
  p_words text[] default '{}', p_suggested text default null
) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_method not in ('mapped', 'model') then
    raise exception 'the job records mapped or model decisions only' using errcode = '22023';
  end if;
  if private.place_rule_hidden(p_place) then
    return 'kept';
  end if;
  return private.place_kind_apply(p_place, p_verdict, p_method, p_confidence, p_why, p_words, p_suggested, null);
end $$;

-- 3. Everyday lists and the map leave them out as well -------------------------------------------------

-- Load the trigram and vector libraries in this session, so the search may keep its settings (as in 20261224090700).
select extensions.similarity('a', 'b'),
       '[1,2]'::extensions.vector operator(extensions.<=>) '[1,2]'::extensions.vector;

do $$
declare
  def text;
  new_def text;
begin
  def := pg_catalog.pg_get_functiondef('private.place_kind_pending(double precision, double precision, double precision, double precision, integer)'::regprocedure);
  if def not like '%place_rule_hidden%' then
    new_def := replace(def, 'where p.listing_status <> ''removed''', 'where p.listing_status <> ''removed'' and not private.place_rule_hidden(p.id)');
    if new_def = def then raise exception 'pxl6r: the pending list is not as expected'; end if;
    execute new_def;
  end if;

  select pg_catalog.pg_get_functiondef(p.oid) into strict def
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'ranking' and p.proname = 'search';
  if def not like '%place_rule_hidden%' then
    new_def := replace(def, 'p.category = any (cats) else everyday end', 'p.category = any (cats) else everyday and not private.place_rule_hidden(p.id) end');
    if new_def = def then raise exception 'pxl6r: the search is not as expected'; end if;
    execute new_def;
  end if;
end $$;

-- A merge copies the values in force to the place that is kept. 'Everyday' as the job or the rule wrote it is about the
-- merged record alone: copied, it would take the kept place off every list. Of a place the rule hid, what its sources
-- say goes along instead, so the kept place has its second source.
do $$
declare
  f text;
  def text;
  new_def text;
begin
  foreach f in array array['admin_record_merge', 'auto_merge_places'] loop
    select pg_catalog.pg_get_functiondef(p.oid) into strict def
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.proname = f;
    continue when def like '%place_rule_hides%';
    new_def := replace(def, 'where v.place_id = p_merged and v.is_current and not s.paused and not s.opted_out',
      $new$where v.place_id = p_merged and not s.paused and not s.opted_out
         and not (v.field = 'category' and s.key = 'staff' and coalesce(v.confidence, 0) < 1)                     -- pxl6r
         and (v.is_current or (v.field = 'category' and s.key not in ('staff', 'venue')                           -- pxl6r
              and exists (select 1 from public.place_rule_hides h where h.place_id = p_merged and h.state = 'hidden')))$new$);
    if new_def = def then raise exception 'pxl6r: % is not as expected', f; end if;
    execute new_def;
  end loop;
end $$;

-- Staff cannot put a hidden place into a collection or the editors' picks; they show it again first.
do $$
declare
  f text;
  def text;
  new_def text;
begin
  foreach f in array array['editorial_problems', 'admin_collection_problems'] loop
    select pg_catalog.pg_get_functiondef(p.oid) into strict def
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.proname = f;
    continue when def like '%place_rule_hidden%';
    new_def := regexp_replace(def, '(\n  if p\.listing_status <> ''live'' then\n    (\w+) :=.*?\n  end if;)',
      E'\\1\n  if private.place_rule_hidden(p_place) then\n    \\2 := \\2 || ''it is hidden as no place to go out to; show it again on its page first''::text;\n  end if;');
    if new_def = def then raise exception 'pxl6r: % is not as expected', f; end if;
    execute new_def;
  end loop;
end $$;

create or replace function public.place_category_counts(min_lng double precision, min_lat double precision, max_lng double precision, max_lat double precision)
returns table (category text, count bigint)
language sql stable set search_path = '' as $$
  select p.category, count(*)
  from public.places p
  where p.listing_status = 'live'
    and p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and (p.category <> 'other' or not private.place_rule_hidden(p.id))
  group by p.category
  order by count(*) desc
$$;

create or replace function public.places_pins(min_lng double precision, min_lat double precision, max_lng double precision, max_lat double precision, cats text[] default null)
returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id,
           'n',  p.name,
           'c',  p.category,
           's',  p.subcategory,
           'x',  round(extensions.st_x(p.location::extensions.geometry)::numeric, 6),
           'y',  round(extensions.st_y(p.location::extensions.geometry)::numeric, 6),
           'a',  p.address)), '[]'::jsonb)
  from public.places p
  where p.listing_status = 'live'
    and p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and (cats is null or p.category = any (cats))
    and (p.category <> 'other' or not private.place_rule_hidden(p.id))
$$;

-- 4. Rights -------------------------------------------------------------------------------------------

revoke execute on function
  private.place_website_shown(uuid), private.place_website_mark_off(),
  private.admin_place_website_check(uuid, uuid, text, boolean, text),
  private.web_same_site(text, text), private.event_link_may_show(uuid, text), private.event_ticket_shown(uuid),
  private.place_rule_hidden(uuid), private.place_rule_person(uuid),
  private.place_rule_left_over(uuid), private.place_rule_ask(uuid, text, text, text, text),
  private.place_rule_hide(uuid, text, text, text, boolean), private.place_rule_show(uuid, text, text),
  private.place_rule_undo(text, integer), private.place_rule_person_chose()
  from public, anon, authenticated, service_role;

-- The app reads as the caller: these answers are about what anybody may see.
grant execute on function private.place_website_shown(uuid), private.place_rule_hidden(uuid),
  private.event_link_may_show(uuid, text), private.event_ticket_shown(uuid)
  to anon, authenticated, service_role;
-- The discovery job asks before it reads a place's own page again.
grant execute on function private.place_website_shown(uuid) to tonightly_discovery;
grant execute on function
  private.admin_place_website_check(uuid, uuid, text, boolean, text), private.place_rule_person(uuid),
  private.place_rule_left_over(uuid), private.place_rule_ask(uuid, text, text, text, text),
  private.place_rule_hide(uuid, text, text, text, boolean), private.place_rule_show(uuid, text, text),
  private.place_rule_undo(text, integer)
  to service_role;
