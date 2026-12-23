-- pxbill: Square ups from before pf37a that its clean-up left behind. No table or function changes.

-- 1. An open one on which nobody owes any more (the last person who owed deleted their account before pf37a)
--    is settled, and its pay-to number goes. One with a share still owed or waiting is left alone.
select private.settle_square_ups(coalesce(array_agg(id), '{}')) from public.square_ups where status = 'open';

-- 2. pf37a closed the ones whose payer had left the Plan, but left the payer's ID in the saved split.
update public.square_ups
   set draft = private.draft_without_person(draft, created_by), updated_at = now()
 where payer_gone and created_by is not null and draft::text ilike '%' || created_by::text || '%';
