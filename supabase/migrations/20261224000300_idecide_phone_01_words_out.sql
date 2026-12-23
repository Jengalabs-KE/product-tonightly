-- idecide-phone: a phone number or private detail in a reported guest suggestion does not stay with the desk.
--
--  * The desk's copy (plan_guest_word_reports) can lose its words. The report, the reason, the decision, the
--    times and the ids stay for the 3 years.
--  * Closing a report made for "phone number or private details" takes the words out, whatever the decision.
--    Any other report on a guest's words can be closed with "remove", which does the same.
--  * admin_report_words_remove takes them out of a report closed earlier.
--  * The reason staff type is kept for years in the log, so it may not repeat the number or the words.
--
-- Safe to run again. It replaces private.admin_report_decide (pxrep_01), with the lines on plan_guest_words added.

-- 1. A copy without its words --------------------------------------------------------------------------
alter table public.plan_guest_word_reports alter column text drop not null;
alter table public.plan_guest_word_reports add column if not exists text_removed_at timestamptz;
alter table public.plan_guest_word_reports drop constraint if exists plan_guest_word_reports_text_or_removed;
alter table public.plan_guest_word_reports add constraint plan_guest_word_reports_text_or_removed
  check ((text is null) = (text_removed_at is not null));
comment on column public.plan_guest_word_reports.text is
  'What the guest typed. Null once staff took it out, because it held a phone number or private details.';

-- 2. The reason may not repeat them ----------------------------------------------------------------------
-- A number counts by its last 7 digits, so spaces, dashes and a country code make no difference.
create or replace function private.admin_words_not_in_reason(p_report uuid, p_reason text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  words text := (select c.text from public.plan_guest_word_reports c where c.report_id = p_report);
begin
  if (char_length(words) >= 10 and position(lower(words) in lower(p_reason)) > 0)
     or exists (select 1 from regexp_matches(words, '(\d(?:[^[:alnum:]]*\d){6,})', 'g') m
                 where position(right(regexp_replace(m[1], '\D', '', 'g'), 7) in regexp_replace(p_reason, '\D', '', 'g')) > 0) then
    raise exception 'The reason is kept for years. Leave out the number and the words themselves.' using errcode = '22023';
  end if;
end $$;

-- 3. Closing a report ------------------------------------------------------------------------------------
create or replace function private.admin_report_decide(p_actor uuid, p_report uuid, p_action text, p_reason text, p_seen timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
  new_status text;
  words_out boolean := false;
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
  if r.target_table = 'plan_guest_words' then
    perform private.admin_words_not_in_reason(p_report, reason);
    words_out := r.reason = 'personal_data' or p_action = 'remove';
  end if;
  if p_action = 'dismiss' or p_action = 'warn' or (r.target_table = 'plan_guest_words' and p_action = 'remove') then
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
  if words_out then
    update public.plan_guest_word_reports set text = null, text_removed_at = now() where report_id = p_report and text is not null;
    words_out := found;
  end if;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, p_action, reason, p_actor, false);
  perform private.admin_log('report.decide', 'reports', p_report::text, v_role,
    jsonb_build_object('action', p_action, 'target_table', r.target_table, 'target_id', r.target_id, 'reason', reason)
    || case when words_out then '{"words_removed": true}'::jsonb else '{}'::jsonb end);
  return jsonb_build_object('id', p_report, 'action', p_action);
end $$;

-- 4. A report closed earlier -----------------------------------------------------------------------------
create or replace function private.admin_report_words_remove(p_actor uuid, p_report uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
begin
  select * into r from public.reports where id = p_report and target_table = 'plan_guest_words' for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status not in ('actioned', 'dismissed') then
    raise exception 'This report is still open. Close it, and take the words out as you do.' using errcode = '55000';
  end if;
  perform private.admin_words_not_in_reason(p_report, reason);
  update public.plan_guest_word_reports set text = null, text_removed_at = now() where report_id = p_report and text is not null;
  if not found then
    raise exception 'The words are already taken out of this report.' using errcode = '55000';
  end if;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, 'remove', reason, p_actor, false);
  perform private.admin_log('report.removeWords', 'reports', p_report::text, v_role,
    jsonb_build_object('target_table', r.target_table, 'target_id', r.target_id, 'reason', reason));
  return jsonb_build_object('id', p_report, 'words_removed', true);
end $$;

revoke execute on function private.admin_words_not_in_reason(uuid, text), private.admin_report_words_remove(uuid, uuid, text),
  private.admin_report_decide(uuid, uuid, text, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function private.admin_report_words_remove(uuid, uuid, text),
  private.admin_report_decide(uuid, uuid, text, text, timestamptz) to service_role;
