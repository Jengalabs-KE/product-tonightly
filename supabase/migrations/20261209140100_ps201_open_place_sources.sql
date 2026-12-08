-- ps201: Foursquare open places (FSQ OS Places) as a source beside Overture and OpenStreetMap.
--
-- Licence: Apache 2.0. We may store the rows; every place_sources row keeps the licence and the
-- Foursquare notice. The kill switch is the row's existing `paused` / `opted_out` flags: the loader
-- reads nothing while either is on. The `google` row (place ID only) already exists.

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule)
values ('fsq', 'dataset', 'Foursquare Open Source Places', 'https://opensource.foursquare.com/os-places/',
        'open', 1, 0.75, 'weekly, when a new file is in the data folder')
on conflict (key) do nothing;
