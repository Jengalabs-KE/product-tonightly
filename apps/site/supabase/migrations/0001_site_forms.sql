-- Tonightly public site: waitlist, venue claims, event submissions and takedown requests.
-- For Supabase (Postgres 15+). Not run yet: the founder has no Supabase project. When B01's
-- supabase/ folder is merged, move this file to supabase/migrations/ with the next number.
--
-- Security model: the site uses the public "anon" key. Row-level security lets that key INSERT
-- only. It cannot read, change or delete any row, and it can only fill the columns granted below.
-- Ops read the tables with the service role (dashboard or server code), never from the browser.
--
-- Spam guard: a trigger limits entries per connection (5 an hour per form) and per form overall
-- (60 a minute). The connection is kept only as a hash with a salt that is replaced every day, and
-- an hourly job deletes counters older than a day (pg_cron; Supabase has it on the free plan).
-- Known limit: a refused insert (duplicate, bad data) rolls its counter back, so failed tries are
-- not counted. Moving the insert into a security-definer function that catches errors would fix it.
--
-- Retention (privacy page): waitlist rows are deleted on request, and no later than 12 months after
-- the app opens in the person's city. Claims and events: while the listing exists; contact details
-- 12 months after last contact. Takedown requests: 12 months after they are closed.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- tables

create table public.waitlist (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  name            text check (char_length(name) <= 60),
  contact         text not null check (char_length(contact) between 5 and 254),
  contact_type    text not null check (contact_type in ('phone', 'email')),
  area            text not null check (char_length(area) between 2 and 40),
  persona         text not null check (persona in ('student', 'professional', 'family', 'visitor')),
  referral_code   text not null check (referral_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  referred_by     text check (referred_by ~ '^[A-HJ-NP-Z2-9]{6}$'),
  consent_version text not null check (char_length(consent_version) <= 20),
  invited_at      timestamptz,
  constraint waitlist_contact_key unique (contact),
  constraint waitlist_referral_code_key unique (referral_code),
  constraint waitlist_no_self_referral check (referred_by is null or referred_by <> referral_code)
);
comment on table public.waitlist is 'People waiting for Tonightly. Personal data: delete on request; delete all 12 months after launch in their city.';

-- Status shared by the three queues the verification team works through.
create table public.venue_claims (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  status            text not null default 'new' check (status in ('new', 'checking', 'verified', 'rejected')),
  venue_name        text not null check (char_length(venue_name) between 1 and 120),
  area              text not null check (char_length(area) between 2 and 40),
  claimant_name     text not null check (char_length(claimant_name) between 1 and 80),
  role              text not null check (role in ('owner', 'manager', 'staff', 'agency')),
  contact           text not null check (char_length(contact) between 5 and 254),
  contact_type      text not null check (contact_type in ('phone', 'email')),
  venue_link        text check (char_length(venue_link) <= 500 and venue_link ~* '^https?://'),
  whatsapp_bookings boolean not null default false,
  consent_version   text not null check (char_length(consent_version) <= 20),
  constraint venue_claims_whatsapp_needs_phone check (not whatsapp_bookings or contact_type = 'phone')
);

create table public.event_submissions (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  status          text not null default 'new' check (status in ('new', 'checking', 'verified', 'rejected')),
  event_name      text not null check (char_length(event_name) between 1 and 120),
  organiser       text not null check (char_length(organiser) between 1 and 120),
  starts_on       date not null,  -- "today or later" is checked on insert only (trigger below)
  starts_at       time,
  venue_name      text not null check (char_length(venue_name) between 1 and 120),
  area            text not null check (char_length(area) between 2 and 40),
  category        text not null check (category in ('food', 'drinks', 'nightlife', 'events', 'hospitality', 'business', 'family', 'culture', 'wellness', 'getaways')),
  ticket_link     text check (char_length(ticket_link) <= 500 and ticket_link ~* '^https?://'),
  price           text check (char_length(price) <= 40),
  details         text check (char_length(details) <= 600),
  contact         text not null check (char_length(contact) between 5 and 254),
  contact_type    text not null check (contact_type in ('phone', 'email')),
  has_rights      boolean not null check (has_rights),
  consent_version text not null check (char_length(consent_version) <= 20)
);

-- Takedowns are answered within 24 hours (product doc 16). due_by makes the deadline visible.
create table public.takedown_requests (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  due_by          timestamptz not null default now() + interval '24 hours',
  status          text not null default 'new' check (status in ('new', 'checking', 'done', 'rejected')),
  subject         text not null check (char_length(subject) between 1 and 300),
  link            text check (char_length(link) <= 500 and link ~* '^https?://'),
  request_type    text not null check (request_type in ('remove_listing', 'correct', 'stop_reading', 'remove_content', 'remove_my_data', 'other')),
  relation        text not null check (relation in ('venue', 'organiser', 'creator', 'person', 'other')),
  details         text check (char_length(details) <= 1000),
  contact         text not null check (char_length(contact) between 5 and 254),
  contact_type    text not null check (contact_type in ('phone', 'email')),
  consent_version text not null check (char_length(consent_version) <= 20)
);

-- ---------------------------------------------------------------- insert-only access

alter table public.waitlist          enable row level security;
alter table public.venue_claims      enable row level security;
alter table public.event_submissions enable row level security;
alter table public.takedown_requests enable row level security;

revoke all on public.waitlist, public.venue_claims, public.event_submissions, public.takedown_requests from anon, authenticated;

grant insert (name, contact, contact_type, area, persona, referral_code, referred_by, consent_version)
  on public.waitlist to anon, authenticated;
grant insert (venue_name, area, claimant_name, role, contact, contact_type, venue_link, whatsapp_bookings, consent_version)
  on public.venue_claims to anon, authenticated;
grant insert (event_name, organiser, starts_on, starts_at, venue_name, area, category, ticket_link, price, details, contact, contact_type, has_rights, consent_version)
  on public.event_submissions to anon, authenticated;
grant insert (subject, link, request_type, relation, details, contact, contact_type, consent_version)
  on public.takedown_requests to anon, authenticated;

-- No select, update or delete policy exists, so those are refused for anon and authenticated.
create policy site_insert on public.waitlist          for insert to anon, authenticated with check (true);
create policy site_insert on public.venue_claims      for insert to anon, authenticated with check (true);
create policy site_insert on public.event_submissions for insert to anon, authenticated with check (true);
create policy site_insert on public.takedown_requests for insert to anon, authenticated with check (true);

-- ---------------------------------------------------------------- rate limit

-- One salt per day. Yesterday's salt is overwritten, so old hashes can't be matched to an address.
create table private.secrets (name text primary key, value text not null, day date not null);

create table private.form_rate (
  bucket       text primary key,           -- salted hash of connection + form, or 'all:<form>'
  hits         integer not null,
  window_start timestamptz not null
);

create or replace function private.bump(p_bucket text, p_window interval) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into private.form_rate as r (bucket, hits, window_start) values (p_bucket, 1, now())
  on conflict (bucket) do update set
    hits         = case when r.window_start < now() - p_window then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end
  returning hits into n;
  return n;
end $$;

create or replace function private.site_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  headers json := nullif(current_setting('request.headers', true), '')::json;
  conn    text;
  salt    text;
begin
  if headers is null then return new; end if;  -- not from the web API (for example an ops import)
  -- Supabase sits behind Cloudflare, which sets cf-connecting-ip. x-forwarded-for is not used:
  -- its first hop can be typed in by the visitor, its last hop is usually a proxy shared by everyone.
  -- Without the header, only the per-form limit for everyone applies. Check it on the live project.
  conn := btrim(coalesce(headers->>'cf-connecting-ip', ''));

  insert into private.secrets as s (name, value, day) values ('rate_salt', gen_random_uuid()::text, current_date)
  on conflict (name) do update set value = case when s.day = current_date then s.value else excluded.value end,
                                   day = current_date
  returning value into salt;

  if private.bump('all:' || tg_table_name, interval '1 minute') > 60 then
    raise exception 'busy' using hint = 'Too many entries right now. Try again in a minute.';
  end if;
  if conn <> '' and private.bump(encode(sha256(convert_to(salt || conn || tg_table_name, 'UTF8')), 'hex'), interval '1 hour') > 5 then
    raise exception 'rate_limited' using hint = 'Too many entries from one connection. Try again in an hour.';
  end if;

  delete from private.form_rate where window_start < now() - interval '1 day';
  return new;
end $$;

create trigger site_rate_limit before insert on public.waitlist          for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.venue_claims      for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.event_submissions for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.takedown_requests for each row execute function private.site_rate_limit();

-- Events must be dated from yesterday (Nairobi time) onwards when they are sent in. A trigger, not
-- a CHECK, so later status updates and restores of past events still work.
create or replace function private.event_date_on_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.starts_on < (now() at time zone 'Africa/Nairobi')::date - 1 then
    raise exception 'event date is in the past' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger event_date_on_insert before insert on public.event_submissions for each row execute function private.event_date_on_insert();

-- Daily clean-up of the spam counters, where pg_cron is available (it is on Supabase).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('site-form-rate-cleanup', '17 * * * *', $job$delete from private.form_rate where window_start < now() - interval '1 day'$job$);
  raise notice 'Hourly clean-up job created.';
exception when others then
  raise warning 'pg_cron is not available (%), so no clean-up job was created. Turn on pg_cron and run the cron.schedule line by hand.', sqlerrm;
end $$;

-- ---------------------------------------------------------------- ops view (service role only)

-- Waitlist order: join order, moved up 10 places for each friend who joined with your code.
create view private.waitlist_ranked as
with counted as (
  select w.*,
         row_number() over (order by w.created_at, w.id) as joined_order,
         (select count(*) from public.waitlist r where r.referred_by = w.referral_code) as referrals
  from public.waitlist w
)
select rank() over (order by joined_order - 10 * referrals, joined_order) as place, *
from counted;
