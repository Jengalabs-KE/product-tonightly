-- ps39 (plan/19 3b.2, T30): area and date advisories.
--
-- Staff set an advisory for one or more areas of a city on one city date: `warn` keeps the area's
-- places with a note, `hide` leaves them out. Today, Explore, Pitch a spot and Tilly read them
-- through the one suggestion engine. The admin screen comes with the new design; until then staff
-- add rows with the service key.
--
-- In the private schema: only the service role reads or writes it, and no person's data is in it.

create table if not exists private.area_advisories (
  id          uuid primary key default gen_random_uuid(),
  -- Null: every city.
  city_id     uuid references public.cities (id) on delete cascade,
  -- Area names as the areas table has them, or '*' for the whole city.
  areas       text[] not null check (cardinality(areas) between 1 and 50),
  on_date     date not null,
  action      text not null check (action in ('warn', 'hide')),
  note        text not null check (char_length(note) between 1 and 200),
  created_at  timestamptz not null default now()
);

create index if not exists area_advisories_on_date on private.area_advisories (on_date);

alter table private.area_advisories enable row level security;
revoke all on private.area_advisories from public, anon, authenticated;
grant select, insert, update, delete on private.area_advisories to service_role;
