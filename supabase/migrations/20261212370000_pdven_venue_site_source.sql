-- pdven (plan/19 rows 2.5 and 2.14a, DECISIONS 46): venues' own websites as a source of opening hours,
-- menus and prices, read by services/venue-crawl from sites cleared one by one.
--
-- The kill switch is the row's `paused` / `opted_out` flags: paused or opted out, the job makes no
-- request and writes nothing, and b08_17 makes the database refuse new rows from it (55000). The row
-- starts paused: Nilay or an admin turns it on once the first venue page is cleared and listed.
-- Licence class `public_page`: a venue's own claim, our checks and open data all rank above it, so a
-- value from a venue's website never replaces those (private.licence_rank).
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('venue_site', 'site', 'Venue websites (cleared one by one)', 'services/venue-crawl/config/sites.toml',
        'public_page', 2, 0.7, 'weekly, change-checked first', true)
on conflict (key) do nothing;
