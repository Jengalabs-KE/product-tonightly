-- pxpriv2: keep times of form entries carried out.
-- The website's privacy page says how long each kind of form entry is kept. The nightly clean-up
-- (private.retention_sweep) already did most of it; this step adds what was missing. It deletes nothing when it
-- is put in: only the nightly job does. Nothing for public, anon or authenticated. Safe to run again.
--
-- The rules, once in words:
--   waitlist           90 days after launch (a setting). Whatever the setting says, and also for somebody who joined the
--                      app: 12 months after launch at the latest.
--   venue_claims       7 years after the claim ends. Its contact: 12 months after the last change.
--   event_submissions  (the site's form only)
--     listed           The words stay while the listing is live. They go when it is removed; when it is only hidden, or
--                      there is none, once its last night is past. A merged listing counts as the one it was merged into.
--     refused          The words go 12 months after it was sent.
--     waiting          Received or in review: it goes when it was sent 12 months ago, and its last change is 12 months
--                      old, and its last night is past. All three.
--     held             An open removal request about the event or its venue holds the entry. So does a yes to reuse a
--                      poster, as proof, for 7 years after it was sent.
--     contact          12 months after the last change, whatever the words do. The row goes when words and contact are over.
--   takedown_requests  7 years after the day it was closed, never while it is open. Its contact: 12 months after that day.
--   form_rate          The scrambled connection codes of the spam limit: every night, so within a day. Last step of all,
--                      so that nobody who sends a form waits for the rest of the clean-up.

-- 1. Which entries sent in by an organiser are over ----------------------------------------------------
-- The site's form only: what a signed-in person sends in goes with their account.
create or replace function private.event_entries_over() returns table (id uuid)
language sql stable security definer set search_path = '' as $$
  -- Every ID named by a removal request still open. Staff's targets and the sender's link both carry it.
  with asked as materialized (
    select distinct (m.hit)[1]::uuid as id
      from public.takedown_requests t,
           regexp_matches(lower(t.targets::text || ' ' || coalesce(t.link, '')),
                          '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'g') as m(hit)
     where t.state in ('received', 'hidden', 'escalated')
  ),
  -- Each event an entry is about, once, with all it is joined to by merges. A merged event is hidden while the kept
  -- one shows.
  about as materialized (
    select x.event_id,
           bool_or(e.listing_status = 'live') as listed,
           -- The kept listing's own state decides, not that of one merged into it.
           bool_or(e.listing_status = 'removed' and not exists (
             select 1 from public.merges g where g.kind = 'event' and g.merged_id = e.id and g.undone_at is null)) as gone,
           (max(greatest(coalesce(e.ends_at, e.starts_at),
                         (select max(coalesce(n.ends_at, n.starts_at)) from public.event_sessions n where n.event_id = e.id)))
              at time zone 'Africa/Nairobi')::date as last_day,
           bool_or(e.id in (select a.id from asked a)
                   or exists (select 1 from unnest(private.admin_merge_family('place', e.place_id)) v(id)
                               where v.id in (select a.id from asked a))) as asked
      from (select distinct event_id from public.event_submissions where channel = 'site' and event_id is not null) x
     cross join lateral unnest(private.admin_merge_family('event', x.event_id)) f(id)
      join public.events e on e.id = f.id
     group by x.event_id
  )
  select s.id
    from public.event_submissions s
    left join about l on l.event_id = s.event_id
   where s.channel = 'site'
     and not coalesce(l.listed, false)
     and not coalesce(l.asked, false)
     and (not s.consent_reuse_poster or s.created_at < now() - interval '7 years')   -- the proof (docs/legal/07, rule 10)
     and case s.status
           when 'accepted' then coalesce(l.gone, false)
                             or greatest(s.starts_on, l.last_day) < (now() at time zone 'Africa/Nairobi')::date
           -- No page names a time for the two below; 12 months is the owner's to confirm.
           when 'rejected' then s.created_at < now() - interval '12 months'
           else s.created_at < now() - interval '12 months' and s.updated_at < now() - interval '12 months'
                and greatest(s.starts_on, l.last_day) < (now() at time zone 'Africa/Nairobi')::date end
$$;
revoke all on function private.event_entries_over() from public, anon, authenticated, service_role;

-- 2. The clean-up is not a contact -----------------------------------------------------------------------
-- The 12 months of a contact are counted from updated_at. Emptying an entry at night must not start them again.
drop trigger if exists event_submissions_touch on public.event_submissions;
create trigger event_submissions_touch before update on public.event_submissions
  for each row when (current_setting('tonightly.audit_retention', true) is distinct from 'on')
  execute function public.touch_updated_at();

-- 3. The day a removal request was closed ---------------------------------------------------------------
-- Set here for every way a request is closed (the console, one item at a time, a purge), so none of them changes.
alter table public.takedown_requests add column if not exists closed_at timestamptz;
comment on column public.takedown_requests.closed_at is
  'When it was removed, corrected or rejected; empty while it is open. The 7 years, and the 12 months of the contact, count from here.';
create or replace function private.takedown_closed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state not in ('removed', 'corrected', 'rejected') then
    new.closed_at := null;
  elsif tg_op = 'INSERT' then
    new.closed_at := coalesce(new.closed_at, now());
  elsif old.state not in ('removed', 'corrected', 'rejected') then
    new.closed_at := now();
  end if;
  return new;
end $$;
revoke all on function private.takedown_closed_at() from public, anon, authenticated, service_role;
drop trigger if exists takedown_requests_closed_at on public.takedown_requests;
create trigger takedown_requests_closed_at before insert or update of state on public.takedown_requests
  for each row execute function private.takedown_closed_at();

-- Requests closed before this step get the best day on record: the log of the closing; else the end of the purge that
-- answered it, if nothing changed before that; else the last change, which can only be later than the real day.
alter table public.takedown_requests disable trigger takedown_requests_touch;
update public.takedown_requests t
   set closed_at = coalesce(
         (select max(a.created_at) from public.audit_log a
           where a.target_table = 'takedown_requests' and a.target_id = t.id::text and a.action like 'admin.takedown.%'
             and (a.detail ->> 'to' in ('removed', 'corrected', 'rejected') or a.detail ->> 'closed' = 'true')),
         (select least(max(p.finished_at), t.updated_at) from public.purge_runs p where p.takedown_request_id = t.id),
         t.updated_at)
 where t.closed_at is null and t.state in ('removed', 'corrected', 'rejected');
alter table public.takedown_requests enable trigger takedown_requests_touch;

-- 4. The steps, inside the clean-up that exists ---------------------------------------------------------
do $do$
declare
  def text := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  had text;
begin
  if position('pxpriv2' in def) > 0 then return; end if;

  -- Two runs at once: the second waits, then finds nothing left to do.
  had := $x$  perform set_config('tonightly.audit_retention', 'on', true);$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() does not start as expected'; end if;
  def := replace(def, had, $x$  perform pg_advisory_xact_lock(hashtext('private.retention_sweep'));   -- pxpriv2$x$ || E'\n' || had);

  -- After the contact steps, so an entry whose contact goes tonight can go tonight.
  had := $x$    -- Events
    ('event_submissions.poster_path',$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for posters'; end if;
  def := replace(def, had, $x$    -- pxpriv2: the rest of what the website's privacy page says about its forms.
    ('waitlist.12_months', $q$delete from public.waitlist where exists (select 1 from public.cities c where c.launched_on + interval '12 months' <= current_date)$q$),
    ('event_submissions.details', $q$update public.event_submissions s
        set payload = '{}'::jsonb, extracted = null, details = null, ticket_link = null, price = null, starts_at = null,
            event_name = '[removed]', organiser = '[removed]', venue_name = '[removed]', area = '[removed]'
        where s.status in ('accepted', 'rejected') and s.id in (select id from private.event_entries_over())
          and (s.payload <> '{}'::jsonb or num_nonnulls(s.extracted, s.details, s.ticket_link, s.price, s.starts_at) > 0
               or (s.event_name, s.organiser, s.venue_name, s.area) is distinct from ('[removed]', '[removed]', '[removed]', '[removed]'))$q$),
    ('event_submissions', $q$delete from public.event_submissions s
        where s.id in (select id from private.event_entries_over()) and s.contact_enc is null$q$),
$x$ || had);

  -- A removal request: everything counts from the day it was closed. An open one has no such day and stays.
  had := $x$delete from public.takedown_requests where created_at < now() - interval '7 years'$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for removal requests'; end if;
  def := replace(def, had, $x$delete from public.takedown_requests where closed_at < now() - interval '7 years'$x$);
  had := $x$ and state in ('removed', 'corrected', 'rejected')
          and updated_at < now() - interval '12 months'$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for the contact of a removal request'; end if;
  def := replace(def, had, $x$ and closed_at < now() - interval '12 months'$x$);

  -- The very last step: a form entry from a connection whose code was just removed waits until the clean-up ends.
  had := $x$
  ) as s(label, sql) loop$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() does not end its steps as expected'; end if;
  def := replace(def, had, $x$,
    ('form_rate', $q$delete from private.form_rate where bucket not like 'all:%'$q$)$x$ || had);
  execute def;
end $do$;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
grant execute on function private.retention_sweep() to service_role;

comment on table public.waitlist is
  'People waiting for the app. Contact encrypted. Deleted on request, 90 days after launch in their city, and 12 months after launch at the latest.';
