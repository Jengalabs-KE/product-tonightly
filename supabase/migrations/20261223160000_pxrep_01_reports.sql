-- pxrep: reports about people's safety are read before they are closed, and are never last in the list.
--
-- 1. A decision names the version of the report staff had on screen (`updated_at`). If the report has
--    changed since, or no version is given, the decision is refused and nothing is written.
-- 2. Open party reports saved without a category or due time get them, as the API now saves them.
-- 3. The discovery writer can count the different people behind field reports, without reading who.
--
-- Safe to run again.

-- 1. Deciding a report ------------------------------------------------------------------------------

-- The old form took no version, so it could close words nobody had read.
drop function if exists private.admin_report_decide(uuid, uuid, text, text);

-- Decide a report. Takes and comments: hide (pending a second look), remove or restore. Accounts:
-- suspend or restore. Places and events: hide or restore (for the curator to fix). Parties: hide
-- cancels nothing; it is a warning to the host or a dismissal. A true negative Take is not removed
-- because a venue dislikes it (docs/product/06). As in b21_01, plus the version check.
create or replace function private.admin_report_decide(p_actor uuid, p_report uuid, p_action text, p_reason text, p_seen timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
  new_status text;
begin
  select * into r from public.reports where id = p_report for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status in ('actioned', 'dismissed') then
    raise exception 'this report is already %', r.status using errcode = '55000';
  end if;
  -- The row is locked: words added after this line wait, then file a new report (the API's listing and party routes).
  if p_seen is null or r.updated_at is distinct from p_seen then
    raise exception 'This report has changed since you opened it. Reload the page and read it again before you decide.'
      using errcode = '55000';
  end if;
  if p_action = 'dismiss' or p_action = 'warn' then
    null;
  elsif r.target_table in ('takes', 'take_comments') and p_action in ('hide', 'remove', 'restore') then
    new_status := case p_action when 'hide' then 'hidden_pending' when 'remove' then 'removed' else 'live' end;
    execute format('update public.%I set status = $1 where id = $2', r.target_table) using new_status, r.target_id;
    if not found then
      raise exception 'the reported item is gone' using errcode = 'P0002';
    end if;
  elsif r.target_table = 'users' and p_action in ('suspend', 'restore') then
    if exists (select 1 from public.staff_roles where user_id = r.target_id) and v_role <> 'founder' then
      raise exception 'only the founder can suspend a staff account' using errcode = '42501';
    end if;
    update public.users set status = case p_action when 'suspend' then 'suspended' else 'active' end
     where id = r.target_id and status <> 'deletion_pending';
    if not found then
      raise exception 'the reported account is gone or being deleted' using errcode = 'P0002';
    end if;
  elsif r.target_table in ('places', 'events') and p_action in ('hide', 'restore') then
    if p_action = 'restore' and private.admin_takedown_hold(r.target_table, r.target_id) is not null then
      raise exception 'a takedown covers this listing; it cannot be restored from a report' using errcode = '55000';
    end if;
    execute format('update public.%I set listing_status = $1 where id = $2 and listing_status in (''live'', ''hidden'')',
                   r.target_table) using case p_action when 'hide' then 'hidden' else 'live' end, r.target_id;
    if not found then
      raise exception 'the reported listing is gone or removed' using errcode = 'P0002';
    end if;
  else
    raise exception 'action % does not apply to a report on %', p_action, r.target_table using errcode = '22023';
  end if;
  update public.reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
         decided_by = p_actor, decision = p_action
   where id = p_report;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, p_action, reason, p_actor, false);
  perform private.admin_log('report.decide', 'reports', p_report::text, v_role,
    jsonb_build_object('action', p_action, 'target_table', r.target_table, 'target_id', r.target_id, 'reason', reason));
  return jsonb_build_object('id', p_report, 'action', p_action);
end $$;

revoke execute on function private.admin_report_decide(uuid, uuid, text, text, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function private.admin_report_decide(uuid, uuid, text, text, timestamptz) to service_role;

-- 2. Open party reports without a category or due time ------------------------------------------------

-- The reason is "safety", "harassment", "spam" or "other", with the person's words after a colon.
-- Hours: the live setting, or the API's own numbers (services/trust/src/moderation.ts). Counted from
-- when the report was filed, so an old one shows as overdue.
with todo as (
  select id, created_at,
         case split_part(reason, ':', 1) when 'safety' then 'safety' when 'harassment' then 'harm' when 'spam' then 'spam' else 'other' end as cat
    from public.reports
   where target_table = 'party_details' and status in ('open', 'reviewing') and (category is null or due_by is null)
)
update public.reports r
   set category = coalesce(r.category, t.cat),
       due_by = coalesce(r.due_by, t.created_at + make_interval(hours => coalesce(
                  (private.config_value('moderation.due_hours') ->> t.cat)::integer,
                  case when t.cat in ('safety', 'harm') then 24 else 48 end))),
       first_look_by = coalesce(r.first_look_by, case when t.cat = 'harm' then t.created_at + interval '1 hour' end)
  from todo t
 where t.id = r.id;

-- 3. Different people, not rows ------------------------------------------------------------------------

-- How many people reported a fact wrong on listings the discovery writer made, since `p_since`: each
-- person counts once a listing, however many facts they sent. Deleted accounts can't be told apart, so
-- they count as one a listing. A count only: the writer still cannot read who reported.
create or replace function private.field_report_people(p_since timestamptz)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from (
    select distinct f.target_id, f.user_id
      from public.field_reports f
     where f.created_at > p_since
       and exists (select 1 from public.discovery_items i where i.listing_id = f.target_id)) people
$$;
revoke execute on function private.field_report_people(timestamptz) from public, anon, authenticated, service_role;
grant execute on function private.field_report_people(timestamptz) to tonightly_discovery, service_role;
