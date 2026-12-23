-- pt5: testers' feedback goes into the report store that "Report a problem" uses, not a second one.
--
-- A feedback row is target_table 'app' (it is about the app, not about a listing or a person's post) with
-- status 'noted': there is nothing for staff to decide, so it is in no queue, no count of open reports
-- and no score of a reporter. The person's words are in `note`; `detail` holds the screen's name, the app
-- version, the optional mood and the picture, if they added one. Safe to run again.

alter table public.reports drop constraint if exists reports_target_table_check;
alter table public.reports add constraint reports_target_table_check
  check (target_table in ('takes', 'take_comments', 'venue_replies', 'users', 'party_details', 'events', 'places', 'plan_guest_words', 'app'));
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check
  check (status in ('open', 'reviewing', 'actioned', 'dismissed', 'noted'));
-- 'noted' is for feedback alone: no report about a listing or a person can be put aside with it.
alter table public.reports drop constraint if exists reports_noted_check;
alter table public.reports add constraint reports_noted_check check ((status = 'noted') = (target_table = 'app'));

-- The weekly summary reads one week of it.
create index if not exists reports_feedback_idx on public.reports (created_at) where target_table = 'app';

-- A deleted account takes its feedback with it. Other reports stay, with no name on them
-- (reporter_id is emptied by its foreign key, after this trigger has run).
create or replace function private.drop_feedback_of_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reports where reporter_id = old.id and target_table = 'app';
  return old;
end $$;
revoke execute on function private.drop_feedback_of_user() from public, anon, authenticated;
drop trigger if exists users_drop_feedback on public.users;
create trigger users_drop_feedback before delete on public.users
  for each row execute function private.drop_feedback_of_user();
