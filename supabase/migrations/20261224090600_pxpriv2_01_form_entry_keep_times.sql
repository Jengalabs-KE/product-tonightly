-- pxpriv2: keep times of form entries carried out.
-- The website's privacy page says how long each kind of form entry is kept. The nightly clean-up
-- (private.retention_sweep) already did most of it; this step adds what was missing. It deletes nothing when it
-- is put in: only the nightly job does. Nothing for public, anon or authenticated. Safe to run again.
--
-- What the clean-up does with each kind afterwards:
--   waitlist           90 days after launch; an entry of somebody who joined the app: 12 months after launch
--   venue_claims       7 years after the claim ends; the contact 12 months after the last change
--   event_submissions  the details when the listing is gone, the contact 12 months after the last change, the row
--                      when both are gone; an entry that never became a listing: 12 months after it was sent
--   takedown_requests  7 years, never while it is open; the contact 12 months after it is closed
--   form_rate          the scrambled connection codes of the spam limit: every night, so within a day

-- 1. Which entries sent in by an organiser are over ----------------------------------------------------
-- Listed: the event, or one it is joined to by a merge, is live. A merged event is hidden while the kept one shows.
-- Gone: none of them is live and one is removed. Hidden for now (a pause, a check): over only once the date is past.
-- The site's form only: what a signed-in person sends in goes with their account.
create or replace function private.event_entries_over() returns table (id uuid)
language sql stable security definer set search_path = '' as $$
  select s.id
    from public.event_submissions s
    left join lateral (
      select bool_or(e.listing_status = 'live') as listed,
             bool_or(e.listing_status = 'removed') as gone,
             max((coalesce(e.ends_at, e.starts_at) at time zone 'Africa/Nairobi')::date) as last_day,
             bool_or(exists (
               -- A removal request still open about this event. Staff's targets and the sender's link both carry the ID.
               select 1 from public.takedown_requests t
                where t.state in ('received', 'hidden', 'escalated')
                  and position(e.id::text in lower(t.targets::text || ' ' || coalesce(t.link, ''))) > 0)) as asked
        from public.events e
       where e.id = any (private.admin_merge_family('event', s.event_id))
    ) l on true
   where s.channel = 'site'
     and not s.consent_reuse_poster            -- the row is the proof of that yes (docs/legal/07, C-POS)
     and not coalesce(l.listed, false)
     and not coalesce(l.asked, false)
     and case when s.status = 'accepted'
              then coalesce(l.gone, false)
                or greatest(s.starts_on, l.last_day) < (now() at time zone 'Africa/Nairobi')::date
              -- Refused, or never handled. No page names a time; 12 months is the owner's to confirm.
              else s.created_at < now() - interval '12 months' end
$$;
revoke all on function private.event_entries_over() from public, anon, authenticated, service_role;

-- 2. The clean-up is not a contact -----------------------------------------------------------------------
-- The 12 months of a contact are counted from updated_at. Emptying an entry at night must not start them again.
drop trigger if exists event_submissions_touch on public.event_submissions;
create trigger event_submissions_touch before update on public.event_submissions
  for each row when (current_setting('tonightly.audit_retention', true) is distinct from 'on')
  execute function public.touch_updated_at();

-- 3. The steps, inside the clean-up that exists ---------------------------------------------------------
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
    ('waitlist.joined', $q$delete from public.waitlist where converted_user_id is not null
        and exists (select 1 from public.cities c where c.launched_on + interval '12 months' <= current_date)$q$),
    ('event_submissions.details', $q$update public.event_submissions s
        set payload = '{}'::jsonb, extracted = null, details = null, ticket_link = null, price = null, starts_at = null,
            event_name = '[removed]', organiser = '[removed]', venue_name = '[removed]', area = '[removed]'
        where s.status = 'accepted' and s.id in (select id from private.event_entries_over())
          and (s.payload <> '{}'::jsonb or num_nonnulls(s.extracted, s.details, s.ticket_link, s.price, s.starts_at) > 0
               or (s.event_name, s.organiser, s.venue_name, s.area) is distinct from ('[removed]', '[removed]', '[removed]', '[removed]'))$q$),
    ('event_submissions', $q$delete from public.event_submissions s
        where s.id in (select id from private.event_entries_over()) and (s.status <> 'accepted' or s.contact_enc is null)$q$),
    ('form_rate', $q$delete from private.form_rate where bucket not like 'all:%'$q$),
$x$ || had);

  -- An open removal request stays, however old.
  had := $x$delete from public.takedown_requests where created_at < now() - interval '7 years'$x$;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for removal requests'; end if;
  def := replace(def, had, had || $x$
        and state in ('removed', 'corrected', 'rejected')$x$);
  execute def;
end $do$;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
grant execute on function private.retention_sweep() to service_role;

comment on table public.waitlist is
  'People waiting for the app. Contact encrypted. Deleted on request, 90 days after launch in their city, or 12 months after launch if they joined.';
