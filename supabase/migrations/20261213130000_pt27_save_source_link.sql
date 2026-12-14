-- Rollback: alter table public.saves drop constraint saves_source_link_place;
--           alter table public.saves drop constraint saves_source_link_shape;
--           alter table public.saves drop column source_link;
-- (dropping the column also drops the constraints; the links are only a private note.)
--
-- T27: a saved place can keep the TikTok or Instagram link it came from.
-- The link is the person's own private note on their save. It sits on the save row, which only
-- its owner can read (policy saves_own), goes with the save when it is deleted, and goes with the
-- account (saves cascade from users). No view, count or trend reads it.
-- Nothing fetches the link. The check below only keeps the note to the two sites.

begin;
set local lock_timeout = '5s';

alter table public.saves add column source_link text;

alter table public.saves add constraint saves_source_link_shape check (
  source_link is null or (
    char_length(source_link) <= 300
    -- the same hosts the API reader accepts, and a plain ASCII path
    and source_link ~ '^https://(((www\.|m\.|vm\.|vt\.)?tiktok\.com)|((www\.)?instagram\.com)|instagr\.am)(/[A-Za-z0-9._~!$&''()*+,;=:@%/-]*)?$'
    -- no "..", no encoded slash or backslash, no encoded control, bidi or zero-width characters
    and source_link !~* '(\.\.|%2f|%5c|%[01][0-9a-f]|%7f|%e2%80%(8[b-f]|a[89a-e])|%e2%81%a[0-9a-f]|%ef%bb%bf)'
  )
);
-- A link goes with a place save only.
alter table public.saves add constraint saves_source_link_place check (source_link is null or place_id is not null);

commit;
