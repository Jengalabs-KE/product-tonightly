-- pxL2: what a deleted account approved keeps only that it was approved, for what and when.
--
-- An approval stores the sheet as the person saw it, so a table booking's approval holds the name and notes they
-- typed. When the account is deleted the nightly clean-up takes those out, once the approval is used or has run
-- out. Until then it stays as it was. An account that only waits to be deleted is not touched.
-- This step clears nothing when it is put in: the next nightly run does, also for accounts deleted before today.
-- Safe to run again.

-- 1. What stays of an approval's details ------------------------------------------------------------------
-- A list of what may stay, not of what must go: the app may send any key, so a name or a note under a key nobody
-- thought of goes too. A listed key stays only if its value has the right form (a place's ID, a time, a small
-- number), so nothing typed can hide in one.
create or replace function private.approval_kept(details jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(d.key, d.value), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(details) = 'object' then details else '{}'::jsonb end) d
   where case
     when d.key in ('placeId', 'place_id') then
       jsonb_typeof(d.value) = 'string'
       and d.value #>> '{}' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     when d.key in ('slot', 'requestedSlot', 'windowStart', 'windowEnd', 'windowFrom', 'windowTo', 'confirmBy', 'confirm_by') then
       jsonb_typeof(d.value) = 'string'
       and d.value #>> '{}' ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)?$'
     when d.key in ('partySize', 'head_count') then
       jsonb_typeof(d.value) = 'number' and d.value #>> '{}' ~ '^\d{1,3}$'
     else false end
$$;
comment on function private.approval_kept(jsonb) is
  'pxL2: the part of an approval''s details that stays once the account is deleted: place, times, number of people. Never a name or a note.';

-- 2. The one more change the guard allows -------------------------------------------------------------------
-- As built in g2_02, with the step marked pxL2. Only the nightly clean-up, only for an account that is gone, only
-- once the approval is used or has run out, and only down to what approval_kept leaves. The hash is made again from
-- what is left: the old one could be used to test a guess at the name.
create or replace function private.approval_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('tonightly.audit_retention', true) = 'on' and old.created_at < now() - interval '7 years' then
      return old;
    end if;
    raise exception 'user_approvals rows cannot be deleted' using errcode = 'insufficient_privilege';
  end if;
  if old.used_at is null and new.used_at is not null and new.stopped_at is not distinct from old.stopped_at
     and (to_jsonb(new) - 'used_at' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'used_at' - 'updated_at' - 'uses_left') then
    new.used_at := now();
    if old.expires_at < now() then
      raise exception 'approval % has expired', old.id using errcode = 'check_violation';
    end if;
    if old.stopped_at is not null then
      raise exception 'approval % was stopped', old.id using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if old.stopped_at is null and new.stopped_at is not null
     and (to_jsonb(new) - 'stopped_at' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'stopped_at' - 'updated_at' - 'uses_left') then
    new.stopped_at := now();
    return new;
  end if;
  -- pxL2
  if current_setting('tonightly.audit_retention', true) = 'on'
     and (old.used_at is not null or old.expires_at < now())
     and new.details = private.approval_kept(old.details)
     and (to_jsonb(new) - 'details' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'details' - 'updated_at' - 'uses_left')
     and not exists (select 1 from public.users u where u.id = old.user_id) then
    new.details_hash := private.approval_hash(new.details);
    return new;
  end if;
  raise exception 'user_approvals rows are single-use and cannot be changed' using errcode = 'insufficient_privilege';
end $$;

-- 3. The step, inside the clean-up that exists ---------------------------------------------------------------
-- After the accounts that are due tonight, so what they had used goes the same night. The log gets the count.
do $do$
declare
  def text := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  had text := $x$    ('user_approvals', $q$delete from public.user_approvals$x$;
begin
  if position('pxL2' in def) > 0 then return; end if;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for approvals'; end if;
  if position($x$('users.deleted',$x$ in def) not between 1 and position(had in def) then
    raise exception 'private.retention_sweep() does not delete the accounts before the approvals';
  end if;
  def := replace(def, had, $x$    -- pxL2: what a deleted account approved, once used or run out: the name, the notes and anything else typed go.
    ('user_approvals.details', $q$update public.user_approvals a set details = private.approval_kept(a.details)
        where (a.used_at is not null or a.expires_at < now())
          and not exists (select 1 from public.users u where u.id = a.user_id)
          and a.details <> private.approval_kept(a.details)$q$),
$x$ || had);
  execute def;
end $do$;

revoke all on function private.approval_kept(jsonb), private.approval_guard() from public, anon, authenticated, service_role;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
grant execute on function private.retention_sweep() to service_role;

comment on table public.user_approvals is
  'A person''s tap that allows one action. Kept 7 years. Once the account is deleted and the approval is used or has run out, the nightly clean-up leaves only that it was given, for what and when.';
