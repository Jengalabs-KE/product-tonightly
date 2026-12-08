-- ps201 part gpl (task pdgpl, plan/19 row 2.1): the Google place-ID job is off until an admin turns it on.
--
-- The `google` source row (place ID only, b08_03) is paused, so `cli.py google-ids` makes no call even
-- when a key is set. Turning it on is the admin console's source switch (paused = false), Nilay's call
-- once his key and billing account exist (plan/18 D2). Opting the source out removes every stored
-- Google ID on the job's next run; `google-ids --forget` does it at once.
update public.sources
   set paused = true,
       schedule = 'daily, IDs only (free SKU), capped per day and month; off by default'
 where key = 'google';
