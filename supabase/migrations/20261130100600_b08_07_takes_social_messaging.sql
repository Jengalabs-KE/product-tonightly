-- B08 schema v1, part 7: Takes, Seen, saves, lists, reports, notifications, WhatsApp
-- (plan/02 sections 8 and 9).

-- Who may see a person's visits, Takes or plans: their privacy setting, blocks, and "friends"
-- meaning people who follow each other.
create or replace function private.audience_allows(owner uuid, setting text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when owner is null then true                          -- "former user" Takes
    when owner = auth.uid() then true
    when auth.uid() is not null and private.is_blocked_between(owner, auth.uid()) then false
    -- Same defaults as a new user_profiles row: Takes for everyone, the rest for friends.
    else case coalesce((select p.privacy ->> setting from public.user_profiles p where p.user_id = owner),
                       case setting when 'takes' then 'everyone' else 'friends' end)
           when 'everyone' then true
           when 'friends' then auth.uid() is not null
                and exists (select 1 from public.follows a where a.follower_id = owner and a.followed_id = auth.uid())
                and exists (select 1 from public.follows b where b.follower_id = auth.uid() and b.followed_id = owner)
           else false end
  end
$$;
grant execute on function private.audience_allows(uuid, text) to anon, authenticated;

-- Takes (H): extend v0 -------------------------------------------------------------------------
alter table public.takes rename column user_id to author_id;
alter table public.takes rename column rating to overall;
alter table public.takes drop constraint takes_user_id_fkey;
alter table public.takes drop constraint if exists takes_rating_check;
alter table public.takes alter column author_id drop not null;
alter table public.takes alter column place_id drop not null;
alter table public.takes alter column overall type numeric(2, 1);
alter table public.takes
  add constraint takes_author_fkey foreign key (author_id) references public.users (id) on delete set null,
  add constraint takes_overall_check check (overall between 1 and 5 and overall * 2 = trunc(overall * 2)),
  add column event_id               uuid references public.events (id) on delete cascade,
  add column criteria               jsonb not null default '{}'::jsonb,     -- four scores
  add column language               text,
  add column tags                   text[] not null default '{}',
  add column verification_level     text not null default 'v0' check (verification_level in ('v0', 'v1', 'v2', 'v3')),
  add column verification_evidence  jsonb not null default '{}'::jsonb,     -- booking ID or location-check result only
  add column weight                 real not null default 1,
  add column status                 text not null default 'live' check (status in ('live', 'hidden_pending', 'removed')),
  add column is_safety_report       boolean not null default false,
  add column former_user            boolean not null default false,
  add column deleted_at             timestamptz;
alter table public.takes add constraint takes_one_target check (num_nonnulls(place_id, event_id) = 1);
create index takes_target_status_idx on public.takes (place_id, status, created_at desc);
create index takes_event_status_idx on public.takes (event_id, status, created_at desc);
select private.add_history('takes');
drop policy if exists "takes are public" on public.takes;
drop policy if exists "own take" on public.takes;

create or replace function private.take_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.takes k where k.id = t
    and ((k.status = 'live' and k.deleted_at is null and private.audience_allows(k.author_id, 'takes'))
         or k.author_id = auth.uid()))
$$;
grant execute on function private.take_visible(uuid) to anon, authenticated;

create table public.take_media (
  id            uuid primary key default gen_random_uuid(),
  take_id       uuid not null references public.takes (id) on delete cascade,
  storage_path  text not null,
  dish_tag      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index take_media_take_idx on public.take_media (take_id);

create table public.take_drafts (
  id               uuid primary key default gen_random_uuid(),
  author_id        uuid not null references public.users (id) on delete cascade,
  transcript       text,
  draft_text       text,
  suggested        jsonb not null default '{}'::jsonb,      -- scores and tags
  audio_path       text,                                    -- deleted on post or after 7 days
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index take_drafts_author_idx on public.take_drafts (author_id);

create table public.take_reactions (
  take_id     uuid not null references public.takes (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  kind        text not null check (kind in ('yummy', 'helpful', 'found_it', 'want_to_go', 'happy_you_went', 'love_your_writing')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (take_id, user_id, kind)
);

create table public.take_comments (
  id          uuid primary key default gen_random_uuid(),
  take_id     uuid not null references public.takes (id) on delete cascade,
  author_id   uuid not null references public.users (id) on delete cascade,
  parent_id   uuid references public.take_comments (id) on delete cascade,  -- only the Take's author replies
  body        text not null check (char_length(body) <= 1000),
  up_count    integer not null default 0,
  down_count  integer not null default 0,
  status      text not null default 'live' check (status in ('live', 'hidden_pending', 'removed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index take_comments_take_idx on public.take_comments (take_id);

create table public.venue_replies (
  id             uuid primary key default gen_random_uuid(),
  take_id        uuid not null unique references public.takes (id) on delete cascade,
  place_id       uuid not null references public.places (id) on delete cascade,
  staff_user_id  uuid references public.users (id) on delete set null,
  body           text not null check (char_length(body) <= 1000),
  edited_until   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.visits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  place_id    uuid references public.places (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  plan_id     uuid references public.plans (id) on delete set null,
  visit_date  date not null,                        -- day only
  evidence    text not null check (evidence in ('booking', 'location_check', 'self')),
  shared      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(place_id, event_id) = 1)
);
create index visits_user_date_idx on public.visits (user_id, visit_date);
create index visits_place_idx on public.visits (place_id);

-- Saves: extend v0 (a save can now be a place, an event or a list).
create table public.collections (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.users (id) on delete cascade,
  title             text not null check (char_length(title) <= 80),
  is_public         boolean not null default false,
  paid_partnership  boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index collections_owner_idx on public.collections (owner_id);

alter table public.saves drop constraint saves_pkey;
alter table public.saves alter column place_id drop not null;
alter table public.saves
  add column id             uuid not null default gen_random_uuid() primary key,
  add column event_id       uuid references public.events (id) on delete cascade,
  add column collection_id  uuid references public.collections (id) on delete cascade,
  add column folder         text,
  add column updated_at     timestamptz not null default now();
alter table public.saves add constraint saves_one_target check (num_nonnulls(place_id, event_id, collection_id) = 1);
create unique index saves_place_key on public.saves (user_id, place_id) where place_id is not null;
create unique index saves_event_key on public.saves (user_id, event_id) where event_id is not null;
create unique index saves_collection_key on public.saves (user_id, collection_id) where collection_id is not null;
drop policy if exists "own saves" on public.saves;

create table public.collection_items (
  id             uuid primary key default gen_random_uuid(),
  collection_id  uuid not null references public.collections (id) on delete cascade,
  place_id       uuid references public.places (id) on delete cascade,
  event_id       uuid references public.events (id) on delete cascade,
  note           text check (char_length(note) <= 300),
  position       integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (num_nonnulls(place_id, event_id) = 1)
);
create unique index collection_items_place_key on public.collection_items (collection_id, place_id) where place_id is not null;
create unique index collection_items_event_key on public.collection_items (collection_id, event_id) where event_id is not null;

create table public.curated_collections (
  id          uuid primary key default gen_random_uuid(),
  city_id     uuid references public.cities (id) on delete restrict,
  occasion    text,
  title       text not null,
  items       jsonb not null default '[]'::jsonb,
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid references public.users (id) on delete set null,
  target_table  text not null check (target_table in ('takes', 'take_comments', 'users', 'party_details', 'events', 'places')),
  target_id     uuid not null,
  target_field  text,
  reason        text not null,
  status        text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  decided_by    uuid,
  decision      text,
  appeal_state  text check (appeal_state in ('none', 'requested', 'upheld', 'overturned')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index reports_status_idx on public.reports (status);

create table public.moderation_actions (
  id            uuid primary key default gen_random_uuid(),
  target_table  text not null,
  target_id     uuid not null,
  action        text not null,
  reason        text not null,
  staff_id      uuid not null,
  notice_sent   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index moderation_actions_target_idx on public.moderation_actions (target_table, target_id);

-- Notifications and messaging ------------------------------------------------------------------

create table public.notification_prefs (
  user_id      uuid not null references public.users (id) on delete cascade,
  type         text not null check (type ~ '^[a-z_]+$'),
  push         boolean not null default true,
  whatsapp     boolean not null default false,
  quiet_hours  int4range,                         -- minutes after local midnight, e.g. [1380,1860)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, type)
);

create table public.notifications (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.users (id) on delete cascade,
  type                text not null,
  payload             jsonb not null default '{}'::jsonb,
  channel             text check (channel in ('push', 'whatsapp', 'sms', 'in_app')),
  state               text not null default 'queued' check (state in ('queued', 'sent', 'delivered', 'opened', 'suppressed')),
  suppression_reason  text check (suppression_reason in ('limit', 'quiet_hours', 'no_consent')),
  cost_minor          bigint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at);
create index notifications_queued_idx on public.notifications (state) where state = 'queued';

create table public.whatsapp_contacts (
  id               uuid primary key default gen_random_uuid(),
  phone_hash       text not null unique,
  user_id          uuid references public.users (id) on delete set null,
  last_inbound_at  timestamptz,
  opted_out        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.whatsapp_messages (
  id              uuid primary key default gen_random_uuid(),
  contact_id      uuid references public.whatsapp_contacts (id) on delete set null,
  direction       text not null check (direction in ('outbound', 'inbound')),
  template_name   text not null default 'freeform',
  category        text check (category in ('utility', 'service', 'authentication', 'marketing')),
  wa_message_id   text unique,
  status          text check (status in ('sent', 'delivered', 'read', 'failed')),
  intent_class    text check (intent_class in ('plan', 'vote', 'booking', 'poster', 'find', 'help', 'other')),
  cost_minor      bigint not null default 0,
  body            text,                              -- dropped after 30 days
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index whatsapp_messages_contact_idx on public.whatsapp_messages (contact_id, created_at);

create table public.message_templates (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  language     text not null,
  category     text not null check (category in ('utility', 'service', 'authentication', 'marketing')),
  body         text not null,
  meta_status  text not null default 'draft' check (meta_status in ('draft', 'pending', 'approved', 'rejected', 'paused')),
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (name, language, version)
);

-- Row-level security ---------------------------------------------------------------------------

alter table public.take_media          enable row level security;
alter table public.take_drafts         enable row level security;
alter table public.take_reactions      enable row level security;
alter table public.take_comments       enable row level security;
alter table public.venue_replies       enable row level security;
alter table public.visits              enable row level security;
alter table public.collections         enable row level security;
alter table public.collection_items    enable row level security;
alter table public.curated_collections enable row level security;
alter table public.reports             enable row level security;
alter table public.moderation_actions  enable row level security;
alter table public.notification_prefs  enable row level security;
alter table public.notifications       enable row level security;
alter table public.whatsapp_contacts   enable row level security;
alter table public.whatsapp_messages   enable row level security;
alter table public.message_templates   enable row level security;

-- Public Takes: live, not deleted, and allowed by the author's privacy setting. Authors see their
-- own in any state; moderators see all. Writes: API only.
create policy takes_read on public.takes for select to anon, authenticated
  using ((status = 'live' and deleted_at is null and private.audience_allows(author_id, 'takes'))
         or author_id = auth.uid() or private.is_staff(array['moderator', 'founder']));
create policy takes_history_read on public.takes_history for select to authenticated
  using (private.is_staff(array['moderator', 'founder']));
create policy take_media_read on public.take_media for select to anon, authenticated
  using (private.take_visible(take_id));
create policy take_drafts_own_read on public.take_drafts for select to authenticated
  using (author_id = auth.uid());
create policy take_reactions_read on public.take_reactions for select to authenticated
  using (private.take_visible(take_id));
create policy take_comments_read on public.take_comments for select to anon, authenticated
  using ((status = 'live' and private.take_visible(take_id)) or author_id = auth.uid()
         or private.is_staff(array['moderator', 'founder']));
create policy venue_replies_read on public.venue_replies for select to anon, authenticated
  using (private.take_visible(take_id));
create policy visits_read on public.visits for select to authenticated
  using (user_id = auth.uid() or (shared and private.audience_allows(user_id, 'visits')));

-- Saves: the owner manages their own directly (the one simple write the apps make themselves).
create policy saves_own on public.saves for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy collections_read on public.collections for select to anon, authenticated
  using (is_public or owner_id = auth.uid());
create policy collection_items_read on public.collection_items for select to anon, authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id
                 and (c.is_public or c.owner_id = auth.uid())));
create policy curated_collections_read on public.curated_collections for select to anon, authenticated
  using (published or private.is_staff());
create policy reports_read on public.reports for select to authenticated
  using (reporter_id = auth.uid() or private.is_staff(array['moderator', 'founder']));
create policy moderation_actions_staff_read on public.moderation_actions for select to authenticated
  using (private.is_staff(array['moderator', 'founder']));

create policy notification_prefs_own on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy whatsapp_contacts_staff_read on public.whatsapp_contacts for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy whatsapp_messages_staff_read on public.whatsapp_messages for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy message_templates_staff_read on public.message_templates for select to authenticated
  using (private.is_staff(array['ops', 'founder']));

grant select on public.takes, public.take_media, public.take_comments, public.venue_replies,
  public.collections, public.collection_items, public.curated_collections to anon, authenticated;
grant select on public.takes_history, public.take_drafts, public.take_reactions, public.visits,
  public.reports, public.moderation_actions, public.notifications, public.whatsapp_contacts,
  public.whatsapp_messages, public.message_templates to authenticated;
grant select, insert, update, delete on public.saves, public.notification_prefs to authenticated;
