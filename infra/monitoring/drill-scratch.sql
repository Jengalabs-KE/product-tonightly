-- Run as supabase_admin in the empty drill database, BEFORE the restore. It sets up what Supabase sets up in every
-- project database, as apps/api/scripts/test-db.sh and the staging init do, but loads no migration and no data.
-- The dump holds only our schemas, so the extensions and vault they refer to must already be there.
create schema if not exists extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;
grant all on schema extensions to postgres with grant option;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create schema if not exists vault;
create extension if not exists supabase_vault with schema vault;
grant usage on schema vault to postgres with grant option;
grant usage on schema vault to service_role;
grant select on vault.decrypted_secrets to postgres with grant option;
grant select, insert, update, delete on vault.secrets to postgres with grant option;
grant execute on all functions in schema vault to postgres with grant option;
-- Supabase's own defaults for what supabase_admin makes in public, as test-db.sh sets them in staging. The dump names them, but
-- the restore runs as postgres, which may not set them ("permission denied to change default privileges").
alter default privileges for role supabase_admin in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on sequences to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on functions to postgres, anon, authenticated, service_role;
-- ranking.search carries SET pg_trgm.word_similarity_threshold; without this grant the restore as postgres loses that function.
grant set on parameter "pg_trgm.word_similarity_threshold" to postgres;
