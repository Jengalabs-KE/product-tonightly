-- pf22-fix1: two people who reported the same thing could not both delete their accounts.
--
-- Deleting an account empties `reporter_id` on the person's reports. `reports_one_open_system` then
-- counted those rows as system reports and allowed only one open one per item and reason, so the
-- second deletion failed every night (23505) until staff closed a report.
--
-- The index is meant for the reports the system files itself. It now covers only those.
drop index if exists public.reports_one_open_system;
create unique index reports_one_open_system on public.reports (target_table, target_id, reason)
  where status in ('open', 'reviewing') and reporter_id is null and source in ('auto', 'pattern');
