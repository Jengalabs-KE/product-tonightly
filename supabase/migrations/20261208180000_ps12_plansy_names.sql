-- ps12: the product is called Plansy. Words people can see, kept in rows, now say Plansy.
-- Only display text changes. Keys, ids, slugs and setting names stay as they are.

-- Source names (staff and the source credits).
update public.sources set name = 'Plansy users'  where key = 'user'        and name = 'Tonightly users';
update public.sources set name = 'Plansy checks' where key = 'staff'       and name = 'Tonightly checks';
update public.sources set name = 'Sent in by Plansy users' where key = 'submissions' and name = 'Sent in by Tonightly users';

-- The credit shown wherever the launch-area shapes are drawn.
update public.areas
   set attribution = replace(attribution, 'launch-area cuts: Tonightly (draft)', 'launch-area cuts: Plansy (draft)')
 where attribution like '%launch-area cuts: Tonightly (draft)%';

-- Notes that explain a setting to staff.
update public.app_config
   set note = replace(note, 'Tonightly rating', 'Plansy rating')
 where key = 'huddle.vendor_prior' and note like '%Tonightly rating%';
update public.app_config
   set note = replace(note, 'New on Tonightly', 'New on Plansy')
 where key = 'ratings.min_takes_for_number' and note like '%New on Tonightly%';
