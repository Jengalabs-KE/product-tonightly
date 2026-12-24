-- pxrefresh: a refresh whose answer is lost on the network no longer signs the phone out.
--
-- The API can work out the current refresh token again, but only from the token before it, this
-- row's salt and its own secret key together. Nothing here is a token, and reading this table alone
-- gives nobody a way in. `rotation_seen_at` says the current token reached its owner: from then on
-- the token before it, used again, is a copy and ends the session, as before.
--
-- Safe to run again.

alter table public.api_sessions
  add column if not exists rotation         integer not null default 0,
  add column if not exists rotation_salt    text,
  add column if not exists rotation_seen_at timestamptz,
  add column if not exists resent_refresh_hashes text[];

-- Looked up by one hash, like prev_refresh_hash. Most sessions never have a lost answer and stay out of it.
create index if not exists api_sessions_resent_idx on public.api_sessions using gin (resent_refresh_hashes)
  where resent_refresh_hashes is not null;

comment on column public.api_sessions.rotation is
  'pxrefresh: how many times the refresh token was renewed. Access tokens carry it.';
comment on column public.api_sessions.rotation_salt is
  'pxrefresh: random value the current refresh token was made with. Null: this token cannot be sent again.';
comment on column public.api_sessions.rotation_seen_at is
  'pxrefresh: when a call first used an access token from the latest renewal. Null: its answer may have been lost.';
comment on column public.api_sessions.resent_refresh_hashes is
  'pxrefresh: hashes of old refresh tokens whose lost answer was sent again. One of these, used after a further renewal, ends the session.';
comment on column public.api_sessions.device_hash is
  'Keyed hash of the device ID sent at sign-in, then at each renewal. Only that device may get a lost answer again.';
