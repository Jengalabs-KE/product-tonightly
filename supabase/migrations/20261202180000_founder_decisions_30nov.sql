-- Founder decisions of 30 Nov 2026 (DECISIONS.md) that live in app_config. Settings only: no
-- tables, functions or rights change.

-- #13: a venue's reply that needs the person's answer (declined, another time) respects quiet hours
-- and the daily cap like any other Plan message (services/notify no longer gives it a carve-out).
update public.app_config
   set note = 'B24. Alerts: at most 1 a day and 5 in any 7 days (docs/product/18). Any push: at most 3 a day unless the Plan is tonight (consent wording C-NOT). Quiet hours in the city''s time, except tonight''s Plan. Alerts only for people whose notification consent was given on a wording listed in alert_wordings (C-NOT v1 covers plan updates only); WhatsApp only on a wording in whatsapp_wordings (C-WAR v1 covers one plan only). Booking messages that need the person''s answer follow the same quiet hours and daily cap (founder decision #13, 30 Nov 2026); a held one stays in Activity.',
       updated_at = now()
 where scope = 'global' and key = 'notify.limits';

-- #14: Thursday ideas also on WhatsApp for people who opted in (marketing consent C-MKT and the
-- WhatsApp consent). Off until Meta approves the marketing template `weekend_ideas`.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'notify.thursday_whatsapp', 'false', false,
   'Founder decision #14 (30 Nov 2026): Thursday ideas on WhatsApp (marketing template weekend_ideas) for people with the marketing and WhatsApp consents. Turn on only after Meta approves the template. Risk to the booking number accepted; use a separate number or category if Meta allows (services/whatsapp/GO-LIVE.md).')
on conflict (scope, key) do nothing;

-- #18: free live Asks, 5 a day at beta; review the cost after 4 weeks.
update public.app_config
   set value = jsonb_set(value, '{live_asks}', '5'::jsonb),
       note = 'Free live Asks: 5 a day at beta (founder decision #18, 30 Nov 2026); review the cost after 4 weeks of beta.',
       updated_at = now()
 where scope = 'global' and key = 'caps.user_day';
