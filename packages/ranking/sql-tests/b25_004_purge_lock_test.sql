-- B25: a purge takes the refresh lock the moment it starts, before it refreshes any document, so it
-- can never hold document rows the worker is waiting for while itself waiting for the lock.
begin;
select * from no_plan();
select ok(not exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()
                      and objid = (hashtext('ranking.refresh')::bigint & 4294967295)::oid),
  'a fresh transaction holds no refresh lock');
insert into public.purge_runs (source_id) values ((select id from public.sources where key = 'osm'));
select ok(exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted
                    and objid = (hashtext('ranking.refresh')::bigint & 4294967295)::oid),
  'the purge row takes it at once');
select * from finish();
rollback;
