-- B31 part 2: people send us an event or a missing place (J2, O16; docs/product/09 "Where they
-- come from", screen 46). By form, link, pasted text or poster. Tonightly reads what it can, the
-- submitter checks the fields, and the item goes to the verification queue as a candidate. Every
-- submission is checked by a person (plan/03 10.1: a new source, new venues, new promoters).
--
-- Status in both tables: 'received' = read, waiting for the submitter to check the fields (a
-- draft; dropped after 7 days); 'reviewing' = in the queue; 'accepted' or 'rejected' = decided.

-- 1. The source every submission is filed under -------------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, human_only)
-- Filed as 'public_page': a person checks each one, but one user's word never outranks open data or
-- a partner when a field is chosen (B08 licence_rank), so a merge cannot overwrite a listing.
values ('submissions', 'form', 'Sent in by Tonightly users', 'submissions', 'public_page', 2, 0.5, true)
on conflict (key) do nothing;

-- 2. Events: the link to the queue ---------------------------------------------------------------
alter table public.event_submissions
  add column candidate_id uuid references public.candidates (id) on delete set null;
create index event_submissions_candidate_idx on public.event_submissions (candidate_id) where candidate_id is not null;
create index event_submissions_submitter_idx on public.event_submissions (submitter_id, created_at) where submitter_id is not null;
-- One poster, one submission (the API's check alone could race).
create unique index event_submissions_poster_once on public.event_submissions (poster_path) where poster_path is not null;

-- 3. Missing places ------------------------------------------------------------------------------
create table public.place_submissions (
  id            uuid primary key default gen_random_uuid(),
  -- With the account: a deleted account takes its place submissions with it (the queue item stays,
  -- with no link to the person).
  submitter_id  uuid not null references public.users (id) on delete cascade,
  channel       text not null check (channel in ('app', 'web', 'whatsapp')),
  payload       jsonb not null default '{}'::jsonb,   -- what was sent (link or text) and the checked fields
  extracted     jsonb,                                -- what Tonightly read, before the submitter's check
  candidate_id  uuid references public.candidates (id) on delete set null,
  place_id      uuid references public.places (id) on delete set null,   -- the place it became or was merged into
  status        text not null default 'received' check (status in ('received', 'reviewing', 'accepted', 'rejected')),
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (pg_column_size(payload) <= 16384 and (extracted is null or pg_column_size(extracted) <= 16384))
);
create index place_submissions_submitter_idx on public.place_submissions (submitter_id, created_at);
create index place_submissions_candidate_idx on public.place_submissions (candidate_id) where candidate_id is not null;
create index place_submissions_status_idx on public.place_submissions (status);

alter table public.place_submissions enable row level security;
create policy place_submissions_read on public.place_submissions for select to authenticated
  using (submitter_id = auth.uid() or private.is_staff());
grant select on public.place_submissions to authenticated;

-- 4. The queue's decision comes back -------------------------------------------------------------
-- When a curator decides a queue item that came from a submission, the submission says so and the
-- submitter gets a notification. A merge links the submission to the listing it joined.
-- "Hold" waits (the curator asked the organiser, for example); a held candidate is dropped by the
-- nightly sweep after 7 days, and then the submission is closed as not published (below).
create or replace function private.submission_close(p_candidate uuid, outcome text, p_listing uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    update public.event_submissions set status = outcome, decided_at = now(), updated_at = now(),
                                        -- A rejected one is linked to nothing (a ticket-link match may
                                        -- have tied it to another submission's event).
                                        event_id = case when outcome = 'rejected' then null else coalesce(p_listing, event_id) end,
                                        -- A rejected poster is never shown, so its reuse consent ends and
                                        -- the 30-day deletion applies.
                                        consent_reuse_poster = consent_reuse_poster and outcome = 'accepted'
     where candidate_id = p_candidate and status = 'reviewing'
    returning id, submitter_id
  loop
    if r.submitter_id is not null then
      insert into public.notifications (user_id, type, payload)
      values (r.submitter_id, 'submission_decided', jsonb_build_object('submissionId', r.id, 'kind', 'event', 'outcome', outcome));
    end if;
  end loop;
  for r in
    update public.place_submissions set status = outcome, decided_at = now(), updated_at = now(),
                                        place_id = coalesce(p_listing, place_id)
     where candidate_id = p_candidate and status = 'reviewing'
    returning id, submitter_id
  loop
    insert into public.notifications (user_id, type, payload)
    values (r.submitter_id, 'submission_decided', jsonb_build_object('submissionId', r.id, 'kind', 'place', 'outcome', outcome));
  end loop;
end $$;

create or replace function private.submission_decided() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  if new.state <> 'decided' or old.state = 'decided' or new.candidate_id is null then
    return new;
  end if;
  select kind, match_id into c from public.candidates where id = new.candidate_id;
  if new.decision in ('publish', 'edit_publish') then
    perform private.submission_close(new.candidate_id, 'accepted', null);
  elsif new.decision = 'merge' then
    -- B21 records the listing it merged into as the candidate's match.
    perform private.submission_close(new.candidate_id, 'accepted',
      case when c.kind = 'event' and exists (select 1 from public.events where id = c.match_id) then c.match_id
           when c.kind = 'place' and exists (select 1 from public.places where id = c.match_id) then c.match_id end);
  elsif new.decision = 'reject' then
    perform private.submission_close(new.candidate_id, 'rejected', null);
  end if;
  return new;
end $$;

create trigger verification_queue_submission_decided after update of state on public.verification_queue
  for each row execute function private.submission_decided();

-- A candidate dropped while its submission is still in review (a hold that ran out, or the 12-month
-- sweep): the submission is closed as not published, so it never sits "in review" for ever and its
-- poster's 30-day clock starts.
create or replace function private.submission_candidate_dropped() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.submission_close(old.id, 'rejected', null);
  return old;
end $$;
create trigger candidates_submission_dropped before delete on public.candidates
  for each row execute function private.submission_candidate_dropped();

-- A published submitted event: link the submission to it. B21 files the published event's source
-- row under the candidate's source, with the ticket link or "candidate:<id>" as its URL.
create or replace function private.submission_event_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source_id = (select id from public.sources where key = 'submissions') then
    update public.event_submissions s set event_id = new.event_id, updated_at = now()
      from public.candidates c
     where c.id = s.candidate_id and s.event_id is null and s.status = 'reviewing'
       and (new.url = 'candidate:' || c.id::text or new.url = c.fields ->> 'ticket_url');
  end if;
  return new;
end $$;
create trigger event_sources_submission_published after insert on public.event_sources
  for each row execute function private.submission_event_published();

revoke execute on function private.submission_close(uuid, text, uuid), private.submission_decided(),
  private.submission_candidate_dropped(), private.submission_event_published()
  from public, anon, authenticated, service_role;

-- 5. Posters ----------------------------------------------------------------------------------------
-- A private bucket. The API hands out one-time upload links for "<user id>/<random>.<ext>"; nobody
-- reads it but the API and staff. A poster is deleted 30 days after the decision unless the
-- submitter allowed reuse (B08's retention sweep and storage_deletions queue).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('posters', 'posters', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
