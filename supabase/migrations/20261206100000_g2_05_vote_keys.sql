-- G2 keys (review finding 12): every table has a primary key, and a quick re-pick vote no longer
-- collides with a person's pick or open vote on the same place (plan/02, row votes).
--
--  * votes and plan_slot_answers get an `id` primary key.
--  * votes is unique per (pitch, person, kind): a re-pick vote sits beside the pick or open vote.
--  * pick and vote stay one row per person per place: an open vote on a picked place replaces the
--    pick (the API upsert infers this partial index), so nobody is counted twice.
--  * guest votes keep their own rule (one vote per pitch, one pick per plan), unchanged.

alter table public.votes add column id uuid primary key default gen_random_uuid();
alter table public.plan_slot_answers add column id uuid primary key default gen_random_uuid();

alter table public.votes drop constraint votes_pitch_user_key;
alter table public.votes add constraint votes_pitch_user_kind_key unique (pitch_id, user_id, kind);
create unique index votes_pitch_user_pick_vote_key on public.votes (pitch_id, user_id)
  where kind in ('pick', 'vote');
