-- B08 schema v1, part 10: reference data and launch settings.
-- This is a migration, not seed.sql, because every environment (staging, production) needs it.
-- Re-runnable: every insert skips rows that exist.

-- Cities ---------------------------------------------------------------------------------------
-- The Nairobi box is the import box from services/ingest (lng 36.65 to 37.10, lat -1.45 to -1.16).
insert into public.cities (slug, name, country, time_zone, currency, bbox, centre, launched) values
  ('nairobi', 'Nairobi', 'KE', 'Africa/Nairobi', 'KES',
   extensions.st_makeenvelope(36.65, -1.45, 37.10, -1.16, 4326)::extensions.geography,
   extensions.st_setsrid(extensions.st_makepoint(36.8219, -1.2921), 4326)::extensions.geography,
   true)
on conflict (slug) do nothing;

-- Areas: the nine launch areas (plan/07 decision 17, option a). Names and aliases from B11's draft
-- (packages/geo on cloud/tonightly-geo). Polygons are left empty until B11 merges and the founder
-- checks them on the map; B11 fills them in its own migration.
insert into public.areas (city_id, slug, name, aliases)
select c.id, a.slug, a.name, a.aliases
from public.cities c,
  (values
    ('cbd', 'CBD', array['town', 'city centre', 'nairobi cbd', 'downtown']),
    ('westlands', 'Westlands', array[]::text[]),
    ('parklands', 'Parklands', array['highridge']),
    ('gigiri', 'Gigiri', array['village market', 'un gigiri']),
    ('lavington', 'Lavington', array['lavi']),
    ('kileleshwa', 'Kileleshwa', array['riverside']),
    ('kilimani', 'Kilimani', array['kili', 'yaya', 'hurlingham']),
    ('karen', 'Karen', array[]::text[]),
    ('south-b-c', 'South B/C', array['south b', 'south c', 'south b and c'])
  ) as a(slug, name, aliases)
where c.slug = 'nairobi'
on conflict (city_id, slug) do nothing;

-- Categories: the 10 top-level categories of the research taxonomy plus 'other' ("Everyday"),
-- in step with public.is_category() and packages/core/src/categories.ts.
insert into public.categories (slug, name, is_top_level, position, launched_in)
select v.slug, v.name, true, v.pos, array[(select id from public.cities where slug = 'nairobi')]
from (values ('food', 'Food', 1), ('drinks', 'Drinks', 2), ('nightlife', 'Nightlife', 3),
             ('events', 'Events', 4), ('hospitality', 'Stays', 5), ('business', 'Business', 6),
             ('family', 'Family', 7), ('culture', 'Culture', 8), ('wellness', 'Wellness', 9),
             ('getaways', 'Getaways', 10), ('other', 'Everyday', 11)) as v(slug, name, pos)
on conflict (slug) do nothing;

insert into public.categories (slug, parent_id, name, position, launched_in)
select v.parent || '-' || v.slug, p.id, v.name, v.pos, p.launched_in
from (values
  ('food', 'restaurants', 'Restaurants', 1), ('food', 'cafes', 'Cafés', 2), ('food', 'street-food', 'Street food', 3),
  ('drinks', 'bars', 'Bars', 1), ('drinks', 'wine', 'Wine bars', 2), ('drinks', 'craft', 'Craft beer', 3),
  ('drinks', 'rooftops', 'Rooftops', 4),
  ('nightlife', 'clubs', 'Clubs', 1), ('nightlife', 'parties', 'Parties', 2), ('nightlife', 'live-music', 'Live music', 3),
  ('events', 'concerts', 'Concerts', 1), ('events', 'shows', 'Shows', 2), ('events', 'sports', 'Sports', 3),
  ('hospitality', 'hotels', 'Hotels', 1), ('hospitality', 'staycations', 'Staycations', 2),
  ('hospitality', 'brunch', 'Brunch', 3), ('hospitality', 'day-passes', 'Day passes', 4),
  ('business', 'expos', 'Expos', 1), ('business', 'conferences', 'Conferences', 2),
  ('business', 'networking', 'Networking', 3), ('business', 'meetups', 'Meetups', 4),
  ('family', 'kids', 'Kids', 1), ('family', 'markets', 'Markets', 2), ('family', 'parks', 'Parks', 3),
  ('culture', 'art', 'Art', 1), ('culture', 'theatre', 'Theatre', 2), ('culture', 'festivals', 'Festivals', 3),
  ('wellness', 'spas', 'Spas', 1), ('wellness', 'gyms', 'Gyms', 2), ('wellness', 'yoga', 'Yoga', 3),
  ('wellness', 'retreats', 'Retreats', 4),
  ('getaways', 'day-trips', 'Day trips', 1), ('getaways', 'weekends', 'Weekends away', 2)
) as v(parent, slug, name, pos)
join public.categories p on p.slug = v.parent
on conflict (slug) do nothing;

-- Tags: the 2020 Respia vocabulary (knowledge/respia-2020, Tags_feature) grouped as in
-- docs/product/06, plus the research's cross-cutting tags. All start as shared.
insert into public.tags (slug, label, tag_group, status)
select v.slug, v.label, v.grp, 'shared'
from (values
  ('breakfast', 'Breakfast', 'time'), ('brunch', 'Brunch', 'time'), ('lunch', 'Lunch', 'time'),
  ('after-work', 'After work', 'time'), ('dinner', 'Dinner', 'time'), ('late-night', 'Late night', 'time'),
  ('with-friends', 'With friends', 'company'), ('with-family', 'With family', 'company'),
  ('good-for-dates', 'Good for dates', 'company'), ('big-groups', 'Big groups', 'company'),
  ('tasty', 'Tasty', 'taste'), ('delicious', 'Delicious', 'taste'), ('food-not-so-good', 'Food not so good', 'taste'),
  ('small-portions', 'Small portions', 'portion'), ('large-portions', 'Large portions', 'portion'),
  ('chill', 'Chill', 'vibe'), ('casual', 'Casual', 'vibe'), ('fine-dining', 'Fine dining', 'vibe'),
  ('coffee-time', 'Coffee time', 'vibe'), ('foodie', 'Foodie', 'vibe'), ('healthy', 'Healthy', 'vibe'),
  ('nice-music', 'Nice music', 'music'), ('party-music', 'Party music', 'music'),
  ('live-music', 'Live music', 'music'), ('country-music', 'Country music', 'music'),
  ('good-wine', 'Good wine', 'style'), ('good-cocktails', 'Good cocktails', 'style'), ('gourmet', 'Gourmet', 'style'),
  ('great-chef', 'Great chef', 'style'), ('cafe', 'Café', 'style'), ('seafood', 'Seafood', 'style'),
  ('steak', 'Steak', 'style'),
  ('quick-bite', 'Quick bite', 'meal'), ('course-meal', 'Course meal', 'meal'),
  ('self-serve', 'Self serve', 'service'), ('table-service', 'Served at the table', 'service'),
  ('great-service', 'Great service', 'service'), ('slow-service', 'Slow service', 'service'),
  ('vegetarian', 'Vegetarian', 'diet'), ('vegan', 'Vegan', 'diet'), ('halal', 'Halal', 'diet'),
  ('gluten-free', 'Gluten free', 'diet'),
  ('safe-parking', 'Safe parking', 'safety'), ('well-lit', 'Well lit at night', 'safety'),
  ('free', 'Free', 'price'), ('budget', 'Budget', 'price'),
  ('wheelchair-access', 'Wheelchair access', 'access'),
  ('outdoor', 'Outdoor', 'setting'), ('rooftop', 'Rooftop', 'setting'), ('kid-friendly', 'Kid friendly', 'setting'),
  ('dress-code', 'Dress code', 'setting'),
  ('new', 'New', 'other'),
  ('nairobi-food', 'Nairobi food', 'city_food')
) as v(slug, label, grp)
on conflict (slug) do nothing;

-- Launch settings (plan/03 sections 7 to 11) -----------------------------------------------------
-- Feature flags are public so the apps can read them; everything else is for the API and worker.
insert into public.app_config (scope, key, value, is_public, note) values
  -- Feature flags (plan/01 section 5)
  ('global', 'vendor_review_text', 'false', true, 'Vendor review excerpts. Off for EU, UK and US by default.'),
  ('country:KE', 'vendor_review_text', 'false', true,
   'Founder''s call (docs/product/08): recommended on in closed beta, off at public launch. Off until the founder decides.'),
  ('global', 'vendor_sources', 'true', true, 'Founder decided 29 Nov 2026 to bulk-fill from a paid vendor; swappable.'),
  ('global', 'whatsapp_booking', 'false', true, 'On at WhatsApp go-live (B22).'),
  ('global', 'stk_push', 'false', true, 'Sandbox only until V1 and a licensed partner (plan/03 9.2).'),
  ('global', 'deep_search', 'true', true, 'Live web Asks, within the caps below.'),

  -- Caps and breakers (plan/03 section 7)
  ('global', 'caps.user_day', '{"asks":20,"live_asks":5,"large_turns":30,"pages_per_ask":4,"level2_seconds":15}', false, null),
  ('global', 'caps.user_month_tilly_usd', '0.50', false, 'Hard limit per user per month.'),
  ('global', 'caps.plan', '{"pick_runs":1,"more_ideas_runs":2,"booking_attempts":3,"messages_per_booking":6}', false, null),
  ('global', 'budget.company_day_usd', '{"build":5,"beta":15,"launch":40}', false, '[A] plan/03 section 7.'),
  ('global', 'budget.stage', '"build"', false, 'Which company_day_usd line applies now.'),
  ('global', 'budget.breaker', '{"warn":0.70,"trip":1.00,"never_cut":["booking_messages","sign_in_codes","plan_of_tonight_reminders"]}', false, null),
  ('global', 'budget.unit_check', '{"kes_per_monthly_user":25,"months":2}', false, null),

  -- Booking agent (plan/03 section 8)
  ('global', 'booking.timers', '{"t1_peak_min":20,"t1_offpeak_min":30,"t2_min":45,"keep_waiting_min":30,"hard_stop_before_min":120,"counter_hold_min":15,"counter_hold_max_min":60,"counter_reminder_min":10,"clarify_min":10,"not_delivered_min":5,"completed_after_min":180}', false, null),
  ('global', 'booking.rules', '{"min_lead_min":120,"send_window":["09:00","21:00"],"desk_hours":["10:00","23:00"],"max_attempts":3,"max_messages":6,"retries_s":[10,60,300],"confirm_confidence":0.90,"needs_info_rounds":2,"late_draft_after_min":15,"size_change_alone":2}', false, null),
  ('global', 'booking.peak', '{"weekdays":[3,4,5],"from":"17:00","to":"23:00","same_day_after":"16:00"}', false, 'Weekdays: 0 = Monday, so 3-5 is Thursday to Saturday.'),
  ('global', 'approvals.minutes', '{"payment":10,"booking":30}', false, 'plan/01 6.4.'),

  -- Deposits and refunds (plan/03 section 9), sandbox now
  ('global', 'payments.deposit', '{"max_kes":20000,"new_account_max_kes":5000,"new_account_days":7,"failed_per_day_pause":3,"prompts_per_15_min":3,"callback_wait_s":90,"status_query_s":[30,60,120],"poll_every_s":300,"poll_for_min":30,"venue_fee_pct":3}', false, '[A] limits; confirm before live money.'),
  ('global', 'payments.refund_bands', '{"venue_fault_pct":100,"guest_24h_plus_pct":100,"guest_4_to_24h_pct":50,"guest_under_4h_pct":0,"raise_within_min":60,"back_within_h":24,"limit_h":72}', false, null),
  ('global', 'squareup.max_reminders', '2', false, null),

  -- Ranking and Huddle
  ('global', 'huddle.vote_values', '{"love":1.0,"in":0.8,"maybe":0.55,"pass":0}', false, 'docs/product/04.'),
  ('global', 'huddle.vendor_prior', '{"weight_at_zero_takes":1.0,"zero_at_takes":30}', false, 'Never blended into the Tonightly rating.'),
  ('global', 'plans.max_members', '40', false, null),
  ('global', 'ratings.min_takes_for_number', '5', false, 'Below this: "New on Tonightly".'),
  ('global', 'takes.weight', '{"unverified":1,"location":2,"booking":3,"new_account_days":30}', false, null),
  ('global', 'tags.custom_join', '{"users":10,"moderator_yes":true}', false, null),
  ('global', 'finder.stop_after', '{"results":3,"min_confidence":0.80}', false, null),
  ('global', 'feeds.new_this_week_min_confidence', '0.80', false, null),

  -- Verification thresholds: per city (plan/03 section 10). Launch values for Nairobi.
  ('city:nairobi', 'verification.listing', '{"auto_publish":0.90,"queue_min":0.60,"hold_drop_days":7,"urgent_within_h":48,"urgent_due_h":2,"queue_hours":["09:00","23:00"],"new_source_first_items":20}', false, 'The 0.90 line stays for the first three months; lowering it needs the founder''s yes.'),
  ('city:nairobi', 'verification.spot_check', '{"share":0.05}', false, null),
  ('city:nairobi', 'verification.source_breaker', '{"error_rate":0.03,"min_samples":20,"days":7}', false, null),
  ('city:nairobi', 'verification.city_breaker', '{"corrections_per_100":3,"raised_line":0.95}', false, null),
  ('city:nairobi', 'dedup.place', '{"auto_merge":0.90,"queue_min":0.60}', false, null),
  ('city:nairobi', 'dedup.event', '{"start_within_h":3,"title_similarity":0.70,"embedding_similarity":0.85}', false, null),
  ('city:nairobi', 'reports.user', '{"disputed":2,"probably_closed":3,"reported_cancelled":2}', false, 'Trusted users on the same field.'),
  ('city:nairobi', 'stale', '{"event_start_within_days":3,"event_recheck_h":48,"hours_days":30,"status_days":60,"menu_days":90}', false, null),
  ('city:nairobi', 'closure.silence_days', '60', false, null),

  -- Takedowns (plan/03 section 11)
  ('global', 'takedown', '{"hours":24,"hide_verified_min":15,"unverified_read_h":4,"alerts_h":[4,12,20],"founder_alert_h":20}', false, null)
on conflict (scope, key) do nothing;

-- Places loaded before this migration (schema v0) get their city and area.
update public.places p set city_id = c.id
  from public.cities c
 where p.city_id is null and c.bbox is not null and extensions.st_covers(c.bbox, p.location);
