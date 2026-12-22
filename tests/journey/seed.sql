-- Made-up places for the journey test. No real venue, number or person.
-- The two "twin" places are the same in everything the decision looks at, so equal votes make a tie.
insert into public.places (id, name, category, subcategory, locality, location, city_id, area_id, listing_status, status,
                           price_per_head_minor, currency, hours, booking_method, phone, whatsapp)
select t.id::uuid, t.name, 'food', 'Restaurant', 'Nairobi',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.265), 4326)::extensions.geography,
       (select id from public.cities where slug = 'nairobi'),
       (select id from public.areas where slug = 'westlands' limit 1),
       'live', 'open', t.price, 'KES',
       (select jsonb_object_agg(d::text, jsonb_build_array('00:00-23:59')) from generate_series(0, 6) d),
       'whatsapp', t.phone, t.whatsapp
  from (values
    ('10000000-0000-4000-8000-000000000001', 'Journey Acacia', 150000, '+254000900001', '+254000910001'),
    ('10000000-0000-4000-8000-000000000002', 'Journey Baobab', 150000, '+254000900002', '+254000910002'),
    ('10000000-0000-4000-8000-000000000003', 'Journey Corner', 190000, '+254000900003', '+254000910003')
  ) as t(id, name, price, phone, whatsapp);
