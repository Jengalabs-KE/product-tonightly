-- B08 schema v1, part 11: B05's landing-site forms (apps/site/supabase/migrations/0001_site_forms.sql),
-- folded in. The site posts with the public key straight to four tables: waitlist, venue_claims,
-- event_submissions and takedown_requests, sending the same columns as before.
-- What changes from B05's file:
--   * venue_claims, event_submissions and takedown_requests already exist (plan/02). They gain the
--     site's columns, and a site row is marked channel 'site' (or 'site_form').
--   * Contact details are encrypted on arrival (plan/02: "contact ... encrypted") with a key held in
--     Supabase Vault, plus a keyed hash for matching. The plain column is emptied before the row is
--     stored. Duplicates are still refused under a constraint whose name contains "contact", which
--     is what the site reads as "already on the list".
--   * The spam limit and the event-date check are B05's, unchanged. The hourly pg_cron clean-up is
--     replaced by the nightly retention sweep (the limit trigger also clears old counters itself).

-- The contact key ------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'tonightly_contact_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'tonightly_contact_key',
                                'Encrypts contact details sent through the public site forms');
  end if;
end $$;

create or replace function private.contact_key() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'tonightly_contact_key'
$$;

create or replace function private.normalise_contact(contact text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(contact), '[\s().-]', '', 'g'))
$$;

create or replace function private.encrypt_contact(contact text) returns bytea
language sql stable security definer set search_path = '' as $$
  select extensions.pgp_sym_encrypt(btrim(contact), private.contact_key())
$$;

create or replace function private.contact_hash(contact text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(private.normalise_contact(contact), private.contact_key(), 'sha256'), 'hex')
$$;

-- For ops: read a contact back (service key only).
create or replace function private.decrypt_contact(enc bytea) returns text
language sql stable security definer set search_path = '' as $$
  select extensions.pgp_sym_decrypt(enc, private.contact_key())
$$;

-- Moves the plain contact into the encrypted column. Shared by the four form tables.
create or replace function private.seal_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  plain text := j ->> 'contact';
begin
  if plain is null then
    return new;
  end if;
  if char_length(btrim(plain)) not between 5 and 254 then
    raise exception 'contact must be 5 to 254 characters' using errcode = '23514';
  end if;
  new := jsonb_populate_record(new, jsonb_build_object(
    'contact', null,
    'contact_enc', '\x' || encode(private.encrypt_contact(plain), 'hex'),
    'contact_hash', private.contact_hash(plain)));
  return new;
end $$;

-- Waitlist ---------------------------------------------------------------------------------------
create table public.waitlist (
  id                 bigint generated always as identity primary key,
  name               text check (char_length(name) <= 60),
  contact            text check (contact is null),        -- the site sends it; seal_contact empties it
  contact_type       text not null check (contact_type in ('phone', 'email')),
  contact_enc        bytea not null,
  contact_hash       text not null,
  area               text not null check (char_length(area) between 2 and 40),
  persona            text not null check (persona in ('student', 'professional', 'family', 'visitor')),
  referral_code      text not null check (referral_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  referred_by        text check (referred_by ~ '^[A-HJ-NP-Z2-9]{6}$'),
  consent_version    text not null check (char_length(consent_version) <= 20),
  invited_at         timestamptz,
  converted_user_id  uuid references public.users (id) on delete cascade,   -- joined the app
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint waitlist_referral_code_key unique (referral_code),
  constraint waitlist_no_self_referral check (referred_by is null or referred_by <> referral_code)
);
create unique index waitlist_contact_key on public.waitlist (contact_hash);
comment on table public.waitlist is
  'People waiting for Tonightly. Contact encrypted. Deleted on request, and 90 days after launch in their city unless they joined.';

-- The three plan/02 tables take the site's columns ------------------------------------------------
alter table public.venue_claims
  add column channel            text not null default 'app' check (channel in ('app', 'site')),
  add column venue_name         text check (char_length(venue_name) between 1 and 120),
  add column area               text check (char_length(area) between 2 and 40),
  add column claimant_name      text check (char_length(claimant_name) between 1 and 80),
  add column role               text check (role in ('owner', 'manager', 'staff', 'agency')),
  add column contact            text check (contact is null),
  add column contact_type       text check (contact_type in ('phone', 'email')),
  add column contact_enc        bytea,
  add column contact_hash       text,
  add column venue_link         text check (char_length(venue_link) <= 500 and venue_link ~* '^https?://'),
  add column whatsapp_bookings  boolean not null default false,
  add column consent_version    text check (char_length(consent_version) <= 20);
alter table public.venue_claims alter column place_id drop not null, alter column user_id drop not null,
  alter column method drop not null, alter column terms_version drop not null;
alter table public.venue_claims add constraint venue_claims_shape check (
  (channel = 'app' and place_id is not null and user_id is not null and method is not null and terms_version is not null)
  or (channel = 'site' and venue_name is not null and area is not null and claimant_name is not null and role is not null
      and contact_type is not null and consent_version is not null));   -- contact_enc is cleared after 12 months
alter table public.venue_claims add constraint venue_claims_whatsapp_needs_phone
  check (not whatsapp_bookings or contact_type = 'phone' or channel = 'app');

alter table public.event_submissions
  add column event_name       text check (char_length(event_name) between 1 and 120),
  add column organiser        text check (char_length(organiser) between 1 and 120),
  add column starts_on        date,
  add column starts_at        time,
  add column venue_name       text check (char_length(venue_name) between 1 and 120),
  add column area             text check (char_length(area) between 2 and 40),
  add column category         text check (category in ('food', 'drinks', 'nightlife', 'events', 'hospitality', 'business',
                                'family', 'culture', 'wellness', 'getaways')),
  add column ticket_link      text check (char_length(ticket_link) <= 500 and ticket_link ~* '^https?://'),
  add column price            text check (char_length(price) <= 40),
  add column details          text check (char_length(details) <= 600),
  add column contact          text check (contact is null),
  add column contact_type     text check (contact_type in ('phone', 'email')),
  add column contact_enc      bytea,
  add column contact_hash     text,
  add column has_rights       boolean,
  add column consent_version  text check (char_length(consent_version) <= 20);
alter table public.event_submissions add constraint event_submissions_site_shape check (
  channel <> 'site' or (event_name is not null and organiser is not null and starts_on is not null and venue_name is not null
    and area is not null and category is not null and contact_type is not null
    and has_rights and consent_version is not null));

alter table public.takedown_requests
  add column subject          text check (char_length(subject) between 1 and 300),
  add column link             text check (char_length(link) <= 500 and link ~* '^https?://'),
  add column request_type     text check (request_type in ('remove_listing', 'correct', 'stop_reading', 'remove_content',
                                'remove_my_data', 'other')),
  add column relation         text check (relation in ('venue', 'organiser', 'creator', 'person', 'other')),
  add column details          text check (char_length(details) <= 1000),
  add column contact          text check (contact is null),
  add column contact_type     text check (contact_type in ('phone', 'email')),
  add column contact_hash     text,
  add column consent_version  text check (char_length(consent_version) <= 20);

alter table public.takedown_requests add constraint takedown_requests_site_shape check (
  channel <> 'site_form' or (subject is not null and request_type is not null and relation is not null
    and contact_type is not null and consent_version is not null));

-- A row from the app roles is always a site row, whatever it claims.
create or replace function private.site_row_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.caller_role() in ('anon', 'authenticated') then
    if tg_table_name = 'venue_claims' then
      new.channel := 'site';
    elsif tg_table_name = 'event_submissions' then
      new.channel := 'site';
    elsif tg_table_name = 'takedown_requests' then
      new.channel := 'site_form';
      new.scope := case new.request_type when 'stop_reading' then 'all_from_domain' else 'item' end;
      new.targets := case when new.link is null then '[]'::jsonb else jsonb_build_array(new.link) end;
      new.legal_notice := false;
      new.requester_verified := false;
    end if;
  end if;
  return new;
end $$;

-- takedown_requests keeps its encrypted contact in requester_contact_enc.
create or replace function private.seal_takedown_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.contact is not null then
    if char_length(btrim(new.contact)) not between 5 and 254 then
      raise exception 'contact must be 5 to 254 characters' using errcode = '23514';
    end if;
    new.requester_contact_enc := private.encrypt_contact(new.contact);
    new.contact_hash := private.contact_hash(new.contact);
    new.contact := null;
  end if;
  return new;
end $$;

create trigger waitlist_seal before insert on public.waitlist for each row execute function private.seal_contact();
create trigger venue_claims_site before insert on public.venue_claims for each row execute function private.site_row_defaults();
create trigger venue_claims_seal before insert on public.venue_claims for each row execute function private.seal_contact();
create trigger event_submissions_site before insert on public.event_submissions for each row execute function private.site_row_defaults();
create trigger event_submissions_seal before insert on public.event_submissions for each row execute function private.seal_contact();
create trigger takedown_requests_site before insert on public.takedown_requests for each row execute function private.site_row_defaults();
create trigger takedown_requests_seal before insert on public.takedown_requests for each row execute function private.seal_takedown_contact();

-- B05's spam limit (unchanged) -------------------------------------------------------------------
-- One salt per day. Yesterday's salt is overwritten, so old hashes can't be matched to an address.
create table private.secrets (name text primary key, value text not null, day date not null);
create table private.form_rate (
  bucket       text primary key,           -- salted hash of connection + form, or 'all:<form>'
  hits         integer not null,
  window_start timestamptz not null
);
revoke all on private.secrets, private.form_rate from public, anon, authenticated, service_role;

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

-- Only rows from the public API are counted (the headers are set only there).
create trigger site_rate_limit before insert on public.waitlist          for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.venue_claims      for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.event_submissions for each row execute function private.site_rate_limit();
create trigger site_rate_limit before insert on public.takedown_requests for each row execute function private.site_rate_limit();

-- Events must be dated from yesterday (Nairobi time) onwards when they are sent in from the site.
create or replace function private.event_date_on_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- starts_on is sent only by the site form (triggers run in name order, so channel may not be set yet).
  if new.starts_on is not null and new.starts_on < (now() at time zone 'Africa/Nairobi')::date - 1 then
    raise exception 'event date is in the past' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger event_date_on_insert before insert on public.event_submissions
  for each row execute function private.event_date_on_insert();

-- Insert-only access for the site ----------------------------------------------------------------
alter table public.waitlist enable row level security;

grant insert (name, contact, contact_type, area, persona, referral_code, referred_by, consent_version)
  on public.waitlist to anon, authenticated;
grant insert (venue_name, area, claimant_name, role, contact, contact_type, venue_link, whatsapp_bookings, consent_version)
  on public.venue_claims to anon, authenticated;
grant insert (event_name, organiser, starts_on, starts_at, venue_name, area, category, ticket_link, price, details, contact,
  contact_type, has_rights, consent_version) on public.event_submissions to anon, authenticated;
grant insert (subject, link, request_type, relation, details, contact, contact_type, consent_version)
  on public.takedown_requests to anon, authenticated;

create policy site_insert on public.waitlist for insert to anon, authenticated with check (true);
create policy site_insert on public.venue_claims for insert to anon, authenticated with check (channel = 'site');
create policy site_insert on public.event_submissions for insert to anon, authenticated with check (channel = 'site');
create policy site_insert on public.takedown_requests for insert to anon, authenticated with check (channel = 'site_form');
create policy waitlist_staff_read on public.waitlist for select to authenticated using (private.is_staff(array['ops', 'founder']));
grant select on public.waitlist to authenticated;

-- Ops view (service key only): join order, moved up 10 places for each friend who joined with
-- your code.
create view private.waitlist_ranked as
with counted as (
  select w.id, w.name, w.contact_type, w.area, w.persona, w.referral_code, w.referred_by, w.invited_at,
         w.converted_user_id, w.created_at,
         row_number() over (order by w.created_at, w.id) as joined_order,
         (select count(*) from public.waitlist r where r.referred_by = w.referral_code) as referrals
  from public.waitlist w
)
select rank() over (order by joined_order - 10 * referrals, joined_order) as place, *
from counted;
revoke all on private.waitlist_ranked from public, anon, authenticated;

-- "Delete me from the waitlist": by contact, as the person gives it.
create or replace function private.delete_waitlist_contact(p_contact text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.waitlist where contact_hash = private.contact_hash(p_contact);
  get diagnostics n = row_count;
  perform private.log('waitlist_deleted', 'waitlist', null, jsonb_build_object('rows', n));
  return n;
end $$;

-- Launch date per city, for the waitlist rule.
alter table public.cities add column launched_on date;
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'waitlist.keep_days_after_launch', '90', false, 'plan/02: deleted 90 days after public launch unless they joined.')
on conflict (scope, key) do nothing;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;
-- The triggers run these as their owner; nothing here is callable by the app roles.
grant execute on function private.actor(), private.caller_role(), private.is_staff(text[]),
  private.is_blocked_between(uuid, uuid), private.flag_on(text, uuid), private.flag_on_country(text, char),
  private.place_is_live(uuid), private.source_readable(uuid), private.is_venue_staff(uuid, text[]),
  private.review_text_on(uuid, char), private.event_is_live(uuid), private.is_crew_member(uuid),
  private.is_plan_member(uuid), private.is_plan_host(uuid), private.is_plan_organiser(uuid),
  private.plan_setting(uuid, text), private.has_accepted_rsvp(uuid), private.audience_allows(uuid, text),
  private.take_visible(uuid), private.booking_plan(uuid), private.shares_group(uuid)
  to anon, authenticated;
