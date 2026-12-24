-- pxterms: who agreed to which document, in which version, and when. Until now the tick at sign-up
-- stayed on the person's own device.
--
-- One row per account, document and version. The time is the database's own, never the caller's. A row
-- never changes. Handled as `consents` is today: a bare account ID with no foreign key, so the record
-- outlives the account; in the person's data export; removed by the nightly sweep with the same step.
-- Unlike `consents`, only the person reads their rows; staff do not.
--
-- Safe to run twice.

create table if not exists public.terms_records (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  document    text not null check (document in ('terms_of_use', 'privacy_notice')),
  version     text not null,
  created_at  timestamptz not null default now(),   -- when the server took it
  constraint terms_records_version_check check (version ~ case document when 'terms_of_use' then '^TOU-[0-9]{1,4}$' else '^PN-[0-9]{1,4}$' end),
  constraint terms_records_once unique (user_id, document, version)
);
comment on table public.terms_records is
  'pxterms: proof of what an account agreed to. Append-only. user_id has no foreign key on purpose: once the account is gone the ID links to nothing.';

drop trigger if exists terms_records_time on public.terms_records;
create trigger terms_records_time before insert on public.terms_records
  for each row execute function private.force_created_at();
drop trigger if exists terms_records_append_only on public.terms_records;
create trigger terms_records_append_only before update or delete on public.terms_records
  for each row execute function private.block_change();
drop trigger if exists terms_records_no_truncate on public.terms_records;
create trigger terms_records_no_truncate before truncate on public.terms_records
  for each statement execute function private.block_truncate();

alter table public.terms_records enable row level security;
revoke all on public.terms_records from public, anon, authenticated, service_role;
grant select on public.terms_records to authenticated;
grant select, insert on public.terms_records to service_role;
drop policy if exists terms_records_own_read on public.terms_records;
create policy terms_records_own_read on public.terms_records for select to authenticated
  using (user_id = auth.uid());

-- The data map (export, deletion) and the nightly sweep each get one line, beside the one for `consents`.
-- Added to the functions as they stand, so nothing another change put in them is lost. Their rights stay.
do $do$
declare
  def text;
  had text;
begin
  def := pg_get_functiondef('private.user_columns()'::regprocedure);
  if position('terms_records' in def) = 0 then
    had := $x$('consents', 'user_id', true),$x$;
    if position(had in def) = 0 then raise exception 'private.user_columns() has no line for consents'; end if;
    execute replace(def, had, had || E'\n    ' || $x$('terms_records', 'user_id', true),$x$);
  end if;

  def := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  if position('terms_records' in def) = 0 then
    had := $x$('consents', $q$delete from public.consents where created_at < now() - interval '7 years'$q$),$x$;
    if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for consents'; end if;
    execute replace(def, had, had || E'\n    ' || replace(had, 'consents', 'terms_records'));
  end if;
end $do$;
