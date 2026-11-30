-- B31 part 2: people send us an event or a missing place (J2, O16; docs/product/09 "Where they
-- come from", screen 46). By form, link, pasted text or poster. Tonightly reads what it can, the
-- submitter checks the fields, and the item goes to the verification queue as a candidate. Every
-- submission is checked by a person (plan/03 10.1: a new source, new venues, new promoters).
--
-- Status in both tables: 'received' = read, waiting for the submitter to check the fields (a
-- draft; dropped after 7 days); 'reviewing' = in the queue; 'accepted' or 'rejected' = decided.

-- 1. The source every submission is filed under -------------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, human_only)
values ('submissions', 'form', 'Sent in by Tonightly users', 'submissions', 'ours', 2, 0.5, true)
on conflict (key) do nothing;

-- 2. Events: the link to the queue ---------------------------------------------------------------
alter table public.event_submissions
  add column candidate_id uuid references public.candidates (id) on delete set null;
create index event_submissions_candidate_idx on public.event_submissions (candidate_id) where candidate_id is not null;
create index event_submissions_submitter_idx on public.event_submissions (submitter_id, created_at) where submitter_id is not null;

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

-- 4. The queue's decision comes back to the submission ---------------------------------------------
-- When a curator decides a queue item that came from a submission, the submission says so and the
-- submitter gets a notification. "Hold" is not a decision for the submitter: it stays in review.
create or replace function private.submission_decided() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  outcome text;
  r record;
begin
  if new.state <> 'decided' or old.state = 'decided' or new.candidate_id is null then
    return new;
  end if;
  outcome := case when new.decision in ('publish', 'edit_publish', 'merge') then 'accepted'
                  when new.decision = 'reject' then 'rejected' end;
  if outcome is null then
    return new;
  end if;
  for r in
    update public.event_submissions set status = outcome, decided_at = now(), updated_at = now()
     where candidate_id = new.candidate_id and status = 'reviewing'
    returning id, submitter_id
  loop
    if r.submitter_id is not null then
      insert into public.notifications (user_id, type, payload)
      values (r.submitter_id, 'submission_decided', jsonb_build_object('submissionId', r.id, 'kind', 'event', 'outcome', outcome));
    end if;
  end loop;
  for r in
    update public.place_submissions set status = outcome, decided_at = now(), updated_at = now()
     where candidate_id = new.candidate_id and status = 'reviewing'
    returning id, submitter_id
  loop
    insert into public.notifications (user_id, type, payload)
    values (r.submitter_id, 'submission_decided', jsonb_build_object('submissionId', r.id, 'kind', 'place', 'outcome', outcome));
  end loop;
  return new;
end $$;
revoke execute on function private.submission_decided() from public, anon, authenticated, service_role;

create trigger verification_queue_submission_decided after update of state on public.verification_queue
  for each row execute function private.submission_decided();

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
