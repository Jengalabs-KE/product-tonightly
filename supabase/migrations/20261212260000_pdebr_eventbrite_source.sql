-- pdebr: the Eventbrite API source starts paused (DECISIONS #46: a kill switch per source).
--
-- The discovery writer creates one public.sources row per discovery source the first time it runs, not
-- paused. This row is made first, paused, with the same key and handle the writer uses, so the writer finds
-- it and leaves `paused` alone: switching `enabled = true` in the city config is not enough to read
-- Eventbrite; staff must also unpause this row (B21). Licence class 'partner': facts read through the
-- platform's own API under its terms, not a public page.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('eventbrite:nairobi', 'site', 'Eventbrite API (listed organisations, venues and events only)',
        'discovery:eventbrite:nairobi', 'partner', 2, 0.9, 'nightly', true)
on conflict (key) do nothing;
