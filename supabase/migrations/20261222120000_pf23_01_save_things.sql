-- Rollback: delete from public.saves where activity_id is not null;
--           alter table public.saves drop constraint saves_one_target;
--           alter table public.saves add constraint saves_one_target check (num_nonnulls(place_id, event_id, collection_id) = 1);
--           alter table public.saves drop column activity_id;
--
-- pf23: a person can save a thing to do (docs/product/20, part 8: saves gains activity_id).
--
-- A save still points at exactly one thing. The row is the person's own: the owner-only policy
-- saves_own and the existing grant on public.saves cover the new column, and it goes with the
-- account (saves cascade from users). A thing to do that is hidden or removed keeps its saves; the
-- API leaves them out of the list, by private.activity_is_listed, as it does for places.

alter table public.saves add column activity_id uuid references public.activities (id) on delete cascade;

alter table public.saves drop constraint saves_one_target;
alter table public.saves add constraint saves_one_target
  check (num_nonnulls(place_id, event_id, collection_id, activity_id) = 1);

create unique index saves_activity_key on public.saves (user_id, activity_id) where activity_id is not null;
create index saves_activity_idx on public.saves (activity_id) where activity_id is not null;
