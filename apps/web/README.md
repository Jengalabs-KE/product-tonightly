# Web app (Next.js)

Consumer web for Tonightly. Later it also holds the venue pages and admin.

First page: every Nairobi place on a map, with a list beside it and a filter by category.

## Run it

From the repo root:

```bash
pnpm install
pnpm db:start && pnpm env:local     # local database and .env.local files
pnpm import:nairobi                 # load the places (once)
pnpm --filter @tonightly/web dev    # http://127.0.0.1:5180
```

`pnpm dev` at the root starts web and mobile together.

## How it works

- `app/api/places/route.ts` asks the database for every place in the Nairobi box (`places_pins`)
  and passes the compact rows on. The browser only talks to this app, never to the database.
- `components/PlacesExplorer.tsx` draws the map with MapLibre GL and OpenFreeMap tiles
  (OpenStreetMap data, free, no key). Places are clustered; click a cluster to zoom in, click a
  place for its name and type. The list shows up to 200 places in the current view.
- "Everyday" (category `other`: shops, services, offices, salons) is off by default so going-out
  places stand out.
- Colours, spacing and fonts come from `@tonightly/tokens`. Fonts: Bricolage Grotesque and
  Plus Jakarta Sans (Google Fonts, OFL), loaded by `next/font`.
- MapLibre v6 runs in a module worker. `scripts/copy-maplibre-worker.mjs` copies it to
  `public/maplibre/` before `dev` and `build`.

## Settings

`.env.local` (written by `pnpm env:local`): `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
Optional: `NEXT_PUBLIC_MAP_STYLE_URL` to use another map style.

## Checks

`pnpm --filter @tonightly/web lint | typecheck | test`. A page screenshot:
`node scripts/page-check.mjs http://127.0.0.1:5180/ shot.png` from the repo root.
