-- T27: a saved place can keep the TikTok or Instagram link it came from.
-- The link is the person's own private note on their save. It sits on the save row, which only
-- its owner can read (policy saves_own), goes with the save when it is deleted, and goes with the
-- account (saves cascade from users). No view, count or trend reads it.
-- Nothing fetches the link. The check below only keeps the note to the two sites.

alter table public.saves add column source_link text;

alter table public.saves add constraint saves_source_link_shape check (
  source_link is null or (
    char_length(source_link) <= 300
    and source_link ~ '^https://((www\.|m\.|vm\.|vt\.)?(tiktok\.com|instagram\.com)|instagr\.am)(/[^?#[:space:]]*)?$'
  )
);
-- A link goes with a place save only.
alter table public.saves add constraint saves_source_link_place check (source_link is null or place_id is not null);
