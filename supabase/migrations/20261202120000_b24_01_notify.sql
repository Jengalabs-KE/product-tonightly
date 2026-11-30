-- B24 notifications. services/notify is the one sender for push, WhatsApp and SMS. This file adds
-- what it needs to B08's notification tables, without changing B08's files:
--
--   1. notifications: a de-duplication key, a "not before" time (quiet hours), a short lease while a
--      send is in flight, the rendered text, the push tickets and receipts, sent/delivered/opened
--      times, and the wider list of reasons a message was held back.
--   2. notification_prefs: Crews whose Thursday ideas and memories a person has muted.
--   3. app_config: the limits (1 alert push a day, 5 a week, 3 pushes a day of any kind unless the
--      Plan is tonight, quiet hours 23:00-09:00) and the reminder times.
--   4. job_schedules: the worker runs delivery, receipts, reminders and the daily alerts.
--   5. A trigger that wakes delivery as soon as anyone queues a notification.
--
-- Times come from services/notify (it passes its own clock), so the dry run can play a week.

-- 1. notifications -----------------------------------------------------------------------------

alter table public.notifications
  -- tonight: about a Plan the person is in that is today (no daily cap; quiet hours only from 3
  -- hours before it starts); plan: about a Plan the person is in or is invited to; alert: what we
  -- start ourselves (ideas, new places); account: sign-in. Set when the message is decided.
  add column class          text check (class in ('tonight', 'plan', 'alert', 'account')),
  -- One message per key per person: "review_nudge:<plan>", "thursday_plan:<week>".
  add column dedupe_key     text check (char_length(dedupe_key) <= 200),
  -- Held for quiet hours (or a retry) until this time.
  add column deliver_after  timestamptz,
  -- Set while a send is in flight; a lease older than 5 minutes is taken back by the next run.
  add column claimed_at     timestamptz,
  add column attempts       smallint not null default 0 check (attempts between 0 and 20),
  -- The words the person saw: {"title": "...", "body": "...", "url": "tonightly://..."}.
  add column content        jsonb check (content is null or jsonb_typeof(content) = 'object'),
  -- One entry per device: {"device_id", "ticket_id", "status", "error", "receipt", "checked_at"}.
  -- Device IDs and Expo ticket IDs only, never the push token.
  add column deliveries     jsonb not null default '[]'::jsonb check (jsonb_typeof(deliveries) = 'array'),
  add column sent_at        timestamptz,
  add column delivered_at   timestamptz,
  add column opened_at      timestamptz,
  add column last_error     text check (char_length(last_error) <= 300);

alter table public.notifications drop constraint notifications_state_check;
alter table public.notifications add constraint notifications_state_check
  check (state in ('queued', 'sending', 'sent', 'delivered', 'opened', 'suppressed', 'failed'));

-- B08's three reasons, plus: the person turned this type off; no way to reach them (no device,
-- no WhatsApp); the moment passed or the Plan changed; the account is suspended or being deleted.
alter table public.notifications drop constraint notifications_suppression_reason_check;
alter table public.notifications add constraint notifications_suppression_reason_check
  check (suppression_reason in ('limit', 'quiet_hours', 'no_consent', 'type_off', 'no_channel', 'stale', 'account_inactive'));
alter table public.notifications add constraint notifications_suppressed_has_reason
  check ((state = 'suppressed') = (suppression_reason is not null));

create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
-- Delivery picks up what is due; counting reads what was sent in a window.
create index notifications_due_idx on public.notifications (deliver_after nulls first, created_at)
  where state in ('queued', 'sending');
create index notifications_user_sent_idx on public.notifications (user_id, sent_at) where sent_at is not null;
create index notifications_receipts_idx on public.notifications (sent_at) where state = 'sent' and channel = 'push';

comment on column public.notifications.class is
  'B24: tonight, plan, alert or account; decides which limits and quiet hours apply.';
comment on column public.notifications.deliveries is
  'B24: per device, the Expo ticket and receipt. Device IDs only, never push tokens.';

-- 2. notification_prefs ------------------------------------------------------------------------
-- The row with type 'all' holds the person's master switches and their own quiet hours; a row per
-- type overrides it. muted_crews: Crews whose Thursday ideas or memories this person skips.
alter table public.notification_prefs
  add column muted_crews uuid[] not null default '{}' check (cardinality(muted_crews) <= 100);

-- 3. app_config --------------------------------------------------------------------------------
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'notify.limits',
   '{"alert_push_per_day": 1, "alert_push_per_week": 5, "push_per_day": 3,
     "quiet": {"from": "23:00", "to": "09:00"},
     "tonight": {"before_h": 3, "after_h": 12},
     "max_attempts": 4,
     "alert_wordings": ["c-not-2"],
     "whatsapp_wordings": ["c-war-2"]}'::jsonb,
   true,
   'B24. Alerts: at most 1 a day and 5 in any 7 days (docs/product/18). Any push: at most 3 a day unless the Plan is tonight (consent wording C-NOT). Quiet hours in the city''s time, except tonight''s Plan. Alerts only for people whose notification consent was given on a wording listed in alert_wordings (C-NOT v1 covers plan updates only); WhatsApp only on a wording in whatsapp_wordings (C-WAR v1 covers one plan only). Booking messages that need the person''s answer are never held.'),
  ('global', 'notify.schedule',
   '{"day_before_at": "18:00", "before_h": 2, "party_before_h": 3, "leave_now_min": 45,
     "review_nudge_at": "10:00", "thursday_at": "16:00", "alerts_at": "11:00",
     "new_near_you_days": 7, "taste_min": 0.5, "active_crew_days": 60}'::jsonb,
   false,
   'B24. When reminders and alerts go out (docs/product/03 E2, E9, Q8; 09; 18).')
on conflict (scope, key) do nothing;

-- 4. job_schedules -----------------------------------------------------------------------------
insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('notify_drain',         'notify.drain',         interval '1 minute',   null,    now() + interval '1 minute'),
  ('notify_receipts',      'notify.receipts',      interval '15 minutes', null,    now() + interval '15 minutes'),
  ('notify_reminders',     'notify.reminders',     interval '5 minutes',  null,    now() + interval '5 minutes'),
  ('notify_review_nudges', 'notify.review_nudges', null,                  '10:00', private.next_daily('10:00', 'Africa/Nairobi', now())),
  ('notify_alerts',        'notify.alerts',        null,                  '11:00', private.next_daily('11:00', 'Africa/Nairobi', now())),
  ('notify_thursday',      'notify.thursday_ideas', null,                 '16:00', private.next_daily('16:00', 'Africa/Nairobi', now()))
on conflict (name) do nothing;

-- 5. Wake delivery when something is queued ------------------------------------------------------
-- Once per statement. It takes no unique-key lock (a conflicting insert would make every
-- transaction that queues a notification wait for every other open one until it commits): it adds
-- a drain job only if none is waiting, so an occasional second job is possible and harmless. The
-- worker only claims kinds it has a handler for, so this does nothing until B09 mounts
-- services/notify's handlers. The dry run sets tonightly.notify_dry_run so it wakes nothing.
create or replace function private.notify_wake() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('tonightly.notify_dry_run', true), '') = 'on' then
    return null;
  end if;
  if exists (select 1 from new_rows n where n.state = 'queued' and n.deliver_after is null)
     and not exists (select 1 from public.jobs j where j.kind = 'notify.drain' and j.state = 'queued') then
    insert into public.jobs (kind, payload, priority, max_attempts)
    values ('notify.drain', '{}'::jsonb, 3, 3);
  end if;
  return null;
end $$;
revoke execute on function private.notify_wake() from public, anon, authenticated, service_role;

create trigger notifications_wake after insert on public.notifications
  referencing new table as new_rows for each statement execute function private.notify_wake();
