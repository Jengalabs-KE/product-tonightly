# Local database (Supabase)

Postgres 17 with PostGIS and pgvector, plus Auth, Storage, Realtime and Studio, all in Docker.

## Run it

```bash
pnpm db:start      # starts the stack, every port on 127.0.0.1 only
pnpm env:local     # writes .env.local files with the local URL and keys
pnpm db:reset      # rebuilds the database from supabase/migrations
pnpm db:stop
```

Always start with `pnpm db:start`, not `supabase start` on its own. The plain CLI binds ports to all
network interfaces; our script makes the Docker network bind to 127.0.0.1 and stops the stack if any
port is exposed.

| What | Address |
|---|---|
| API (REST, Auth, Storage) | http://127.0.0.1:54421 |
| Postgres | postgresql://postgres:postgres@127.0.0.1:54422/postgres |
| Studio | http://127.0.0.1:54423 |
| Mail test inbox | http://127.0.0.1:54424 |

Ports are in the 544xx range so this stack does not clash with other projects on the server.

## Schema v0

`supabase/migrations/20261129000000_schema_v0.sql`:

- `places`: one row per real place, with `category` (one of our 10), `location` (PostGIS point),
  `source_ids`, `confidence`, `status`, `first_seen`, `last_seen`.
- `place_sources`: one row per source record, with the licence and attribution it carries and the raw
  facts we are allowed to keep. Not readable by the apps.
- `events`, `users`, `crews`, `crew_members`, `plans`, `pitches`, `votes`, `takes` (reviews), `saves`.
- Functions for the apps: `places_pins(bbox, cats)` (compact JSON for the map) and
  `place_category_counts(bbox)`.

Row level security is on for every table. Places, events and takes are public to read; people data is
visible to the person and their crew only.
