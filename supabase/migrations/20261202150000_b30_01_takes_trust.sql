-- B30 Takes, trust and moderation (owner: B30). docs/product/06, plan/02 section 8, plan/03 10.3.
-- New tables and columns only; no other workstream's migration is edited. Every rule-carrying
-- write goes through the API (apps/api/src/modules/takes); this file holds what the database must
-- keep true whichever path writes: the place stats, the notices and the comment vote counts.

-- 1. Takes: the comments switch, custom tags waiting for the shared list, dated edits ---------------
alter table public.takes
  add column comments_off  boolean not null default false,
  add column custom_tags   text[] not null default '{}',     -- typed tags not yet on the shared list
  add column edited_at     timestamptz,                      -- "the update is dated"
  -- The venue's reply window, fixed by its first reply: deleting and posting again does not reopen it.
  add column venue_reply_until timestamptz;
alter table public.takes
  add constraint takes_tags_max check (cardinality(tags) <= 15),
  add constraint takes_custom_tags_max check (cardinality(custom_tags) <= 5),
  add constraint takes_body_length check (char_length(body) <= 2000);
create index takes_author_target_idx on public.takes (author_id, place_id, event_id, created_at desc);

-- 2. Signals for the fake-review checks (staff only; kept 90 days) ----------------------------------
-- Keyed hashes of the device and the network a Take was posted from. Never the raw values.
create table public.take_signals (
  take_id       uuid primary key references public.takes (id) on delete cascade,
  device_hash   text,
  network_hash  text,
  flags         text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index take_signals_device_idx on public.take_signals (device_hash) where device_hash is not null;
create index take_signals_network_idx on public.take_signals (network_hash) where network_hash is not null;

-- 3. Location checks: only a passed result, never the position (kept 7 days, as long as it counts) ----
create table public.take_location_checks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  place_id     uuid not null references public.places (id) on delete cascade,
  passed       boolean not null,
  hours_known  boolean not null default false,
  checked_at   timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index take_location_checks_user_idx on public.take_location_checks (user_id, place_id, checked_at desc);

-- 4. Up and down votes on comments (G10) -------------------------------------------------------------
create table public.take_comment_votes (
  comment_id  uuid not null references public.take_comments (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  value       smallint not null check (value in (-1, 1)),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index take_comment_votes_user_idx on public.take_comment_votes (user_id);

-- 5. Who used a custom tag (a tag joins the shared list after 10 different people and a yes) -------
create table public.tag_uses (
  tag_id      uuid not null references public.tags (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (tag_id, user_id)
);
create index tag_uses_user_idx on public.tag_uses (user_id);

-- 6. Reports: category, due time, where it came from; venue replies can be reported ----------------
alter table public.reports drop constraint reports_target_table_check;
alter table public.reports add constraint reports_target_table_check
  check (target_table in ('takes', 'take_comments', 'venue_replies', 'users', 'party_details', 'events', 'places'));
alter table public.moderation_actions
  add column category text check (category in ('harm', 'fraud', 'spam', 'dispute', 'safety', 'legal', 'other')),
  -- An appeal decision names the decision it judges, so it settles that notice and no other.
  add column appeal_of uuid references public.moderation_actions (id) on delete set null,
  -- Whose post or account the decision was about, kept when the post is later deleted (trust score).
  -- No foreign key on purpose: one would put these staff records (staff ID, internal reason) into the
  -- person's data export (private.user_columns). A trigger on users clears it when the account goes.
  add column target_author uuid;
create index moderation_actions_target_author_idx on public.moderation_actions (target_author) where target_author is not null;
alter table public.reports
  add column category              text check (category in ('harm', 'fraud', 'spam', 'dispute', 'safety', 'legal', 'other')),
  add column source                text not null default 'user' check (source in ('user', 'auto', 'pattern', 'venue')),
  add column note                  text check (char_length(note) <= 500),
  add column detail                jsonb not null default '{}'::jsonb,
  add column due_by                timestamptz,
  add column first_look_by         timestamptz,
  add column moderation_action_id  uuid references public.moderation_actions (id) on delete set null,
  -- When the decision on the report was made (set only when its status or decision changes, unlike
  -- updated_at, which any write touches).
  add column decided_at            timestamptz;
create index reports_open_due_idx on public.reports (due_by) where status in ('open', 'reviewing');
create index reports_target_idx on public.reports (target_table, target_id);
-- One open report per person and item: reporting twice does not jump the queue.
create unique index reports_one_open_per_reporter on public.reports (reporter_id, target_table, target_id)
  where status in ('open', 'reviewing') and reporter_id is not null;
-- One open system report per item and reason (an edit that keeps the number does not add another).
create unique index reports_one_open_system on public.reports (target_table, target_id, reason)
  where status in ('open', 'reviewing') and reporter_id is null;

-- 7. Notices to authors, with one appeal per decision ----------------------------------------------
create table public.moderation_notices (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.users (id) on delete cascade,
  target_table          text not null check (target_table in ('takes', 'take_comments', 'venue_replies', 'users')),
  target_id             uuid not null,
  action                text not null check (action in ('hide', 'remove', 'warn', 'suspend')),
  category              text not null check (category in ('harm', 'fraud', 'spam', 'dispute', 'safety', 'legal', 'other')),
  auto                  boolean not null default false,          -- hidden automatically (a phone number)
  message               text not null,
  moderation_action_id  uuid references public.moderation_actions (id) on delete set null,
  report_id             uuid references public.reports (id) on delete set null,
  appeal_state          text not null default 'none'
                        check (appeal_state in ('none', 'requested', 'upheld', 'overturned', 'closed')),
  appeal_text           text check (char_length(appeal_text) <= 1000),
  appealed_at           timestamptz,
  appeal_until          timestamptz not null,
  appeal_decided_at     timestamptz,                             -- who judged is in moderation_actions (staff only)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index moderation_notices_user_idx on public.moderation_notices (user_id, created_at desc);
create index moderation_notices_target_idx on public.moderation_notices (target_table, target_id);
create index moderation_notices_appeals_idx on public.moderation_notices (appealed_at) where appeal_state = 'requested';
create unique index moderation_notices_one_per_action on public.moderation_notices (moderation_action_id)
  where moderation_action_id is not null;

-- 8. Place stats: live Take count, the spread behind the number, removals for breaking the rules ----
alter table public.place_stats
  add column take_count          integer not null default 0,
  add column rating_spread       jsonb not null default '{}'::jsonb,  -- {"1": n, ..., "5": n}
  add column takes_removed_90d   integer not null default 0,
  add column takes_refreshed_at  timestamptz;

-- 9. Settings (live values; the API falls back to the same numbers) --------------------------------
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'takes.limits', '{"per_day":5,"per_target_days":30,"reply_edit_hours":48}', true,
   'B30. docs/product/06 rate limits: 5 Takes a day, 1 per venue per 30 days (edits allowed).'),
  ('global', 'takes.location_check', '{"radius_m":150,"max_accuracy_m":100,"valid_days":7,"unknown_hours_pass":true}', false,
   'B30. V1 Location: the phone was at the venue during opening hours in the last 7 days. Only the result is stored.'),
  ('global', 'moderation.due_hours', '{"harm":24,"fraud":72,"spam":48,"dispute":168,"safety":24,"legal":24,"other":48}', false,
   'B30. docs/product/06 Moderation time targets. Harm gets a first look within 1 hour.')
on conflict (scope, key) do nothing;

-- 10. The place stats from Takes ----------------------------------------------------------------------
-- The Tonightly rating is the weighted mean of live Takes. Each Take counts its stored weight
-- (verification level x new-account share) times its author's trust share: full at trust 0.5 or
-- more, less below, nothing under the trust line (ranking.quality.min_author_trust, as B25). The
-- trust share is applied here, never stored on the public Take, so a Take never reveals its
-- author's internal trust score. Under `ratings.min_takes_for_number` live Takes the rating is
-- null: the place shows "New on Tonightly" (docs/product/06, Display rules).
create or replace function private.b30_trust_share(trust real, min_trust real) returns numeric
language sql immutable set search_path = '' as $$
  select case when coalesce(trust, 0.5) >= 0.5 then 1::numeric
              when coalesce(trust, 0.5) >= min_trust then (coalesce(trust, 0.5) / 0.5)::numeric
              else 0::numeric end
$$;

create or replace function private.b30_refresh_place_stats(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  min_trust real := coalesce((private.config_value('ranking.quality') ->> 'min_author_trust')::real, 0.2);
  min_n int := coalesce((private.config_value('ratings.min_takes_for_number', (select city_id from public.places where id = p)) #>> '{}')::int, 5);
  n_live int;
  v_rating numeric;
  v_counts jsonb;
  v_spread jsonb;
  v_criteria jsonb;
  v_removed int;
begin
  if p is null or not exists (select 1 from public.places where id = p) then
    return;
  end if;
  select count(*),
         sum(k.overall * k.weight::numeric * private.b30_trust_share(u.trust_score, min_trust))
           / nullif(sum(k.weight::numeric * private.b30_trust_share(u.trust_score, min_trust)), 0)
    into n_live, v_rating
    from public.takes k left join public.users u on u.id = k.author_id
   where k.place_id = p and k.status = 'live' and k.deleted_at is null;

  select jsonb_build_object('v0', count(*) filter (where verification_level = 'v0'),
                            'v1', count(*) filter (where verification_level = 'v1'),
                            'v2', count(*) filter (where verification_level = 'v2'),
                            'v3', count(*) filter (where verification_level = 'v3'),
                            'total', count(*)),
         jsonb_build_object('1', count(*) filter (where overall < 2), '2', count(*) filter (where overall >= 2 and overall < 3),
                            '3', count(*) filter (where overall >= 3 and overall < 4), '4', count(*) filter (where overall >= 4 and overall < 5),
                            '5', count(*) filter (where overall = 5))
    into v_counts, v_spread
    from public.takes where place_id = p and status = 'live' and deleted_at is null;

  select coalesce(jsonb_object_agg(c.key, jsonb_build_object('avg', round(c.avg, 1), 'n', c.n)), '{}'::jsonb) into v_criteria
    from (select e.key, sum(e.value::numeric * k.weight::numeric * private.b30_trust_share(u.trust_score, min_trust))
                          / nullif(sum(k.weight::numeric * private.b30_trust_share(u.trust_score, min_trust)), 0) as avg, count(*) as n
            from public.takes k left join public.users u on u.id = k.author_id
            cross join lateral jsonb_each_text(k.criteria) e
           where k.place_id = p and k.status = 'live' and k.deleted_at is null and k.weight > 0
             and coalesce(u.trust_score, 0.5) >= min_trust and e.value ~ '^[0-9.]+$'
           group by e.key) c
   where c.avg is not null;

  -- "We removed X reviews for breaking our rules" (fraud removals, 90 days, no names).
  select count(distinct k.id) into v_removed
    from public.takes k
    join public.moderation_actions ma on ma.target_table = 'takes' and ma.target_id = k.id
   where k.place_id = p and k.status = 'removed' and ma.action = 'remove' and ma.created_at > now() - interval '90 days'
     and (ma.category = 'fraud'
          or (ma.category is null and exists (select 1 from public.reports r where r.target_table = 'takes'
                                               and r.target_id = k.id and r.category = 'fraud')));

  insert into public.place_stats as s (place_id, tonightly_rating, criteria_averages, take_counts, take_count, rating_spread,
                                       takes_removed_90d, takes_refreshed_at)
  -- One decimal, as shown: a finer public number would let someone work back to one author's trust share.
  values (p, case when n_live >= min_n then round(v_rating, 1) end, v_criteria, v_counts, n_live, v_spread, v_removed, now())
  on conflict (place_id) do update set
    tonightly_rating = excluded.tonightly_rating, criteria_averages = excluded.criteria_averages,
    take_counts = excluded.take_counts, take_count = excluded.take_count, rating_spread = excluded.rating_spread,
    takes_removed_90d = excluded.takes_removed_90d, takes_refreshed_at = excluded.takes_refreshed_at, updated_at = now();

  -- Tags on the place page from tag picks (origin 'takes'). Rows from the venue or extraction stay.
  with used as (
    select t.id as tag_id, count(*) as n
      from public.takes k cross join lateral unnest(k.tags) s(slug)
      join public.tags t on t.slug = s.slug and t.status = 'shared'
     where k.place_id = p and k.status = 'live' and k.deleted_at is null
     group by t.id
  )
  insert into public.place_tags (place_id, tag_id, weight, origin, count)
  select p, u.tag_id, round(u.n::numeric / greatest(n_live, 1), 3), 'takes', u.n from used u
  on conflict (place_id, tag_id) do update set weight = excluded.weight, count = excluded.count, updated_at = now()
    where public.place_tags.origin = 'takes';
  delete from public.place_tags pt
   where pt.place_id = p and pt.origin = 'takes'
     and not exists (select 1 from public.takes k join public.tags t on t.slug = any (k.tags)
                     where k.place_id = p and k.status = 'live' and k.deleted_at is null and t.id = pt.tag_id);
end $$;

-- Statement-level triggers: a sweep that changes many Takes refreshes each place once.
create or replace function private.b30_takes_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if tg_op = 'INSERT' then
    for p in select distinct place_id from new_rows where place_id is not null loop
      perform private.b30_refresh_place_stats(p);
    end loop;
  elsif tg_op = 'DELETE' then
    for p in select distinct place_id from old_rows where place_id is not null loop
      perform private.b30_refresh_place_stats(p);
    end loop;
  else
    for p in select distinct x.place_id from (select place_id from new_rows union select place_id from old_rows) x
             where x.place_id is not null loop
      perform private.b30_refresh_place_stats(p);
    end loop;
  end if;
  return null;
end $$;
create trigger takes_b30_stats_ins after insert on public.takes
  referencing new table as new_rows for each statement execute function private.b30_takes_changed();
create trigger takes_b30_stats_upd after update on public.takes
  referencing old table as old_rows new table as new_rows for each statement execute function private.b30_takes_changed();
create trigger takes_b30_stats_del after delete on public.takes
  referencing old table as old_rows for each statement execute function private.b30_takes_changed();

-- 11. Comment vote counts -----------------------------------------------------------------------------
create or replace function private.b30_comment_votes_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c uuid := coalesce(new.comment_id, old.comment_id);
begin
  update public.take_comments set
    up_count = (select count(*) from public.take_comment_votes v where v.comment_id = c and v.value = 1),
    down_count = (select count(*) from public.take_comment_votes v where v.comment_id = c and v.value = -1)
   where id = c;
  if tg_op = 'UPDATE' and new.comment_id is distinct from old.comment_id then
    update public.take_comments set
      up_count = (select count(*) from public.take_comment_votes v where v.comment_id = old.comment_id and v.value = 1),
      down_count = (select count(*) from public.take_comment_votes v where v.comment_id = old.comment_id and v.value = -1)
     where id = old.comment_id;
  end if;
  return null;
end $$;
create trigger take_comment_votes_count after insert or update or delete on public.take_comment_votes
  for each row execute function private.b30_comment_votes_changed();
create trigger take_comment_votes_touch before update on public.take_comment_votes
  for each row execute function public.touch_updated_at();
create trigger take_signals_touch before update on public.take_signals
  for each row execute function public.touch_updated_at();
create trigger moderation_notices_touch before update on public.moderation_notices
  for each row execute function public.touch_updated_at();

-- 12. Notices: every hide, removal, warning or suspension tells the author why, with one appeal --------
-- Written here, not in the API, so a decision made in the admin console (B21) tells the author too.
create or replace function private.b30_notice_text(target text, action text, category text, auto boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when auto and target = 'take_comments' then 'We hid your comment because it seems to include a phone number. A person will '
                          || 'check it within a day. You can delete it and post it again without the number.'
    when auto then format('We hid your %s because it seems to include a phone number. A person will check it within a day. '
                          || 'Edit it to take the number out and it comes back at once.', w.thing)
    when action = 'hide' then format('We hid your %s while we check it, because %s. You can appeal once.', w.thing, w.why)
    when action = 'remove' then format('We removed your %s because %s. You can appeal once.', w.thing, w.why)
    when action = 'warn' then format('This is a warning: your %s was reported and %s. Nothing was removed. You can appeal once.', w.thing, w.why)
    when action = 'suspend' then format('We suspended your account because %s. You can appeal once.', w.why)
    else format('We looked at a report on your %s.', w.thing)
  end
  from (select
          case target when 'takes' then 'Take' when 'take_comments' then 'comment' when 'venue_replies' then 'reply' else 'account' end as thing,
          case category
            when 'harm' then 'it broke our rules on hate, threats, sexual or illegal content, or other people''s personal details'
            when 'fraud' then 'it looked fake or paid for. Venues may not reward reviews'
            when 'spam' then 'it was spam or not about the place or event'
            when 'dispute' then 'it did not follow our review rules'
            when 'safety' then 'it needed a check by our team'
            when 'legal' then 'of a legal notice we received'
            else 'it did not follow our community rules'
          end as why) w
$$;

create or replace function private.b30_author_of(target text, id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case target
    when 'takes' then (select author_id from public.takes where takes.id = b30_author_of.id)
    when 'take_comments' then (select author_id from public.take_comments where take_comments.id = b30_author_of.id)
    when 'venue_replies' then (select staff_user_id from public.venue_replies where venue_replies.id = b30_author_of.id)
    when 'users' then (select users.id from public.users where users.id = b30_author_of.id)
  end
$$;

create or replace function private.b30_on_moderation_action() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
  cat text;
  nid uuid;
  rid uuid;
begin
  if new.target_table not in ('takes', 'take_comments', 'venue_replies', 'users') then
    return null;
  end if;
  if new.action in ('hide', 'remove', 'warn', 'suspend') then
    who := private.b30_author_of(new.target_table, new.target_id);
    if who is null then
      return null;                         -- a "former user" Take: nobody to tell
    end if;
    cat := coalesce(new.category,
                    (select r.category from public.reports r where r.target_table = new.target_table
                       and r.target_id = new.target_id and r.category is not null order by r.created_at desc limit 1),
                    'other');
    -- A new decision replaces an automatic hide that was still waiting: that notice needs no appeal.
    update public.moderation_notices set appeal_state = 'closed'
     where target_table = new.target_table and target_id = new.target_id and auto and appeal_state = 'none';
    -- A removal supersedes an earlier hide: the author appeals the removal instead.
    -- Its reports' appeals close with it, so the console cannot overturn the removal through them.
    if new.action = 'remove' then
      with closed as (
        update public.moderation_notices set appeal_state = 'closed'
         where target_table = new.target_table and target_id = new.target_id and action = 'hide'
           and appeal_state in ('none', 'requested')
        returning report_id, moderation_action_id
      )
      update public.reports r set appeal_state = 'none'
       where r.appeal_state = 'requested'
         and (r.id in (select report_id from closed where report_id is not null)
              or r.moderation_action_id in (select moderation_action_id from closed where moderation_action_id is not null));
    end if;
    -- A decision made straight in the database (the admin console) has already closed its report:
    -- link the two, so the author's appeal reaches that report.
    select r.id into rid from public.reports r
     where r.target_table = new.target_table and r.target_id = new.target_id and r.decided_by = new.staff_id
       and r.decision = new.action and r.moderation_action_id is null
     order by r.updated_at desc limit 1;
    if rid is not null then
      update public.reports set moderation_action_id = new.id where id = rid;
    end if;
    insert into public.moderation_notices (user_id, target_table, target_id, action, category, message,
                                           moderation_action_id, report_id, appeal_until)
    values (who, new.target_table, new.target_id, new.action, cat,
            private.b30_notice_text(new.target_table, new.action, cat, false), new.id, rid, now() + interval '30 days')
    returning id into nid;
    insert into public.notifications (user_id, type, payload, channel)
    values (who, 'moderation_notice', jsonb_build_object('notice_id', nid), 'in_app');
    update public.moderation_actions set notice_sent = true where id = new.id;
  elsif new.action in ('appeal_upheld', 'appeal_overturned') then
    -- The notice being judged: named by the API for this transaction (`tonightly.appeal_notice`),
    -- or else the oldest open appeal on the item that matches appeal_of (the admin console judges
    -- one appeal at a time).
    for nid, who in
      update public.moderation_notices n set appeal_state = substr(new.action, 8), appeal_decided_at = now()
       where n.appeal_state = 'requested'
         and n.id = coalesce(nullif(current_setting('tonightly.appeal_notice', true), '')::uuid,
                    (select m.id from public.moderation_notices m
                      where m.target_table = new.target_table and m.target_id = new.target_id and m.appeal_state = 'requested'
                        and (new.appeal_of is null or m.moderation_action_id = new.appeal_of)
                      -- The console marks the judged report first: prefer the notice linked to it.
                      order by (m.report_id is not null and m.report_id = (
                                 select r.id from public.reports r where r.target_table = new.target_table
                                    and r.target_id = new.target_id and r.appeal_state = substr(new.action, 8)
                                  order by r.updated_at desc limit 1)) desc,
                               m.appealed_at
                      limit 1))
      returning n.id, n.user_id
    loop
      insert into public.notifications (user_id, type, payload, channel)
      values (who, 'moderation_appeal', jsonb_build_object('notice_id', nid, 'outcome', substr(new.action, 8)), 'in_app');
    end loop;
  elsif new.action = 'restore' then
    -- The restore ends every moderator's decision on the item, so their appeals close. The automatic
    -- phone-number notice closes only when the item really is back (a number left in the text keeps
    -- it hidden, and that notice still applies).
    declare back boolean :=
      (new.target_table = 'takes' and exists (select 1 from public.takes where id = new.target_id and status = 'live'))
      or (new.target_table = 'take_comments' and exists (select 1 from public.take_comments where id = new.target_id and status = 'live'))
      or (new.target_table = 'users' and exists (select 1 from public.users where id = new.target_id and status = 'active'));
    begin
      with closed as (
        update public.moderation_notices set appeal_state = 'closed'
         where target_table = new.target_table and target_id = new.target_id and appeal_state in ('none', 'requested')
           and (back or not auto)
        returning report_id, moderation_action_id
      )
      update public.reports r set appeal_state = 'none'
       where r.appeal_state = 'requested'
         and (r.id in (select report_id from closed where report_id is not null)
              or r.moderation_action_id in (select moderation_action_id from closed where moderation_action_id is not null));
    end;
  end if;
  return null;
end $$;
create trigger moderation_actions_b30_notice after insert on public.moderation_actions
  for each row execute function private.b30_on_moderation_action();

create or replace function private.b30_action_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.target_author is null and new.target_table in ('takes', 'take_comments', 'venue_replies', 'users') then
    new.target_author := private.b30_author_of(new.target_table, new.target_id);
  end if;
  return new;
end $$;
create trigger moderation_actions_b30_author before insert on public.moderation_actions
  for each row execute function private.b30_action_author();

create or replace function private.b30_report_decided() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status or new.decision is distinct from old.decision then
    new.decided_at := case when new.status in ('open') then null else now() end;
  end if;
  return new;
end $$;
create trigger reports_b30_decided before update on public.reports
  for each row execute function private.b30_report_decided();

-- When an account is deleted, the decisions about it no longer name it.
create or replace function private.b30_forget_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.moderation_actions set target_author = null where target_author = old.id;
  return null;
end $$;
create trigger users_b30_forget_author after delete on public.users
  for each row execute function private.b30_forget_author();

-- Is the item held by a moderator? A hide still under review (B30), or a hide or removal that was
-- decided and not undone since (the admin console marks its hides 'actioned'; an upheld automatic
-- hide is 'actioned' too). Used before anything is put back on its own.
create or replace function private.b30_held(p_table text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reports r
     where r.target_table = p_table and r.target_id = p_id
       and (r.status = 'reviewing'
            or (r.status = 'actioned' and r.decision in ('hide', 'remove') and coalesce(r.appeal_state, 'none') <> 'overturned'
                and r.decided_at >= coalesce((select max(ma.created_at) from public.moderation_actions ma
                                              where ma.target_table = p_table and ma.target_id = p_id
                                                and ma.action in ('restore', 'appeal_overturned')), '-infinity'))))
$$;

-- 13. Nightly: retention for B30's rows, and the 90-day removal counts roll forward --------------------
create or replace function private.b30_nightly() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  n bigint;
  p uuid;
begin
  delete from public.take_signals where created_at < now() - interval '90 days';
  get diagnostics n = row_count; rep := rep || jsonb_build_object('take_signals', n);
  delete from public.take_location_checks where checked_at < now() - interval '7 days';
  get diagnostics n = row_count; rep := rep || jsonb_build_object('take_location_checks', n);
  delete from public.moderation_notices where created_at < now() - interval '3 years';
  get diagnostics n = row_count; rep := rep || jsonb_build_object('moderation_notices', n);
  n := 0;
  for p in select place_id from public.place_stats where takes_removed_90d > 0 loop
    perform private.b30_refresh_place_stats(p);
    n := n + 1;
  end loop;
  rep := rep || jsonb_build_object('places_refreshed', n);
  return rep;
end $$;

-- 14. Row-level security and rights ---------------------------------------------------------------------
alter table public.take_signals          enable row level security;
alter table public.take_location_checks  enable row level security;
alter table public.take_comment_votes    enable row level security;
alter table public.tag_uses              enable row level security;
alter table public.moderation_notices    enable row level security;

create policy take_signals_staff_read on public.take_signals for select to authenticated
  using (private.is_staff(array['moderator', 'founder']));
create policy take_location_checks_own_read on public.take_location_checks for select to authenticated
  using (user_id = auth.uid());
create policy take_comment_votes_own_read on public.take_comment_votes for select to authenticated
  using (user_id = auth.uid());
create policy tag_uses_staff_read on public.tag_uses for select to authenticated
  using (private.is_staff(array['moderator', 'founder']));
create policy moderation_notices_read on public.moderation_notices for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['moderator', 'founder']));

-- Writes: API only. Reads: through the policies above. Nothing for signed-out visitors.
revoke all on public.take_signals, public.take_location_checks, public.take_comment_votes, public.tag_uses,
  public.moderation_notices from anon, authenticated;
grant select on public.take_signals, public.take_location_checks, public.take_comment_votes, public.tag_uses,
  public.moderation_notices to authenticated;
grant all on public.take_signals, public.take_location_checks, public.take_comment_votes, public.tag_uses,
  public.moderation_notices to service_role;

-- Which staff member decided or judged is never on a notice (it is in moderation_actions, staff
-- only), so neither the notice's reader nor the person's data export shows it. (reports.decided_by
-- is B08's column, read by the admin console as staff; see STATUS.md.)


revoke execute on function private.b30_refresh_place_stats(uuid), private.b30_takes_changed(), private.b30_trust_share(real, real),
  private.b30_comment_votes_changed(), private.b30_notice_text(text, text, text, boolean), private.b30_author_of(text, uuid),
  private.b30_on_moderation_action(), private.b30_action_author(), private.b30_forget_author(), private.b30_held(text, uuid),
  private.b30_report_decided(),
  private.b30_nightly() from public, anon, authenticated, service_role;
grant execute on function private.b30_refresh_place_stats(uuid), private.b30_notice_text(text, text, text, boolean),
  private.b30_author_of(text, uuid), private.b30_held(text, uuid), private.b30_nightly() to service_role;
