# Status

## 30 Nov 2026: B01 code skeleton and Nairobi places import (done, on `oracle/tonightly-skeleton`)

### Done

- **Monorepo:** pnpm workspaces + Turborepo. `pnpm install && pnpm dev` starts the web app
  (http://127.0.0.1:5180) and Expo web (http://127.0.0.1:5181) together.
- **Database:** local Supabase (Postgres 17, PostGIS, pgvector, Auth, Storage, Realtime, Studio).
  Schema v0: `places`, `place_sources` (licence and attribution per row), `events`, `users`,
  `crews`, `crew_members`, `plans`, `pitches`, `votes`, `takes`, `saves`, with row level security
  and `first_seen` / `last_seen`. Every port is bound to 127.0.0.1 (checked by `pnpm db:start`).
- **Nairobi import:** `pnpm import:nairobi` loads every Overture place in the Nairobi box
  (release 2026-11-18.0) in about 25 seconds. Reruns update in place and keep `first_seen`.
- **Web:** Nairobi places on a MapLibre map (OpenFreeMap tiles, free, no key), clustered and
  coloured by category, list of places in view, search by name, filter by category with counts.
- **Mobile:** Expo SDK 58 + expo-router. Boots to the "Tonight" home screen in brand colours and
  fonts, light and dark, with live place counts. iOS, Android and web bundles build.
- **Packages:** `@tonightly/tokens` (from `brand/tokens.json`, for React Native and CSS variables),
  `@tonightly/core` (shared types Place, Event, Crew, Plan, Pitch, Vote, Take, and the API client).
- **Checks:** `pnpm check` runs lint, type-check and tests in every package: 14 of 14 pass
  (tokens 4, core 4, web 5, mobile 3, ingest 21 including a load test on a small fake fixture).
- READMEs in each app, package and service, and in `supabase/`.

### Nairobi place counts (Overture 2026-11-18.0)

| Category | Places |
|---|---:|
| business (shown as "Everyday") | 46,127 |
| food | 3,040 |
| wellness | 3,032 |
| getaways | 1,257 |
| hospitality (shown as "Stays") | 1,227 |
| culture | 1,220 |
| drinks | 817 |
| nightlife | 573 |
| events | 323 |
| family | 221 |
| **total** | **57,837** |

Licences: 57,251 places CDLA-Permissive-2.0 only; 366 also CC0-1.0 (AllThePlaces); 220 also
Apache-2.0 (Foursquare, attribution kept).

### Run it

```bash
pnpm install
pnpm db:start          # local database, 127.0.0.1 only
pnpm env:local         # writes .env.local files with the local URL and keys
pnpm import:nairobi    # load Nairobi places
pnpm dev               # web on :5180, Expo web on :5181
pnpm check             # lint, type-check, tests
```

### Running now

- The local Supabase stack is still up on `jenga-cloud` (ports 54421 to 54424, 127.0.0.1 only)
  with the Nairobi places loaded, so the next workstream can use it. Stop it with `pnpm db:stop`.
- No preview servers are running.

### Assumptions and choices (made without asking, as the brief said)

1. **Categories.** The brief points to `knowledge/research/2026-11-29-venues-hospitality-business-discovery.md`,
   but that file does not exist. I wrote the mapping from Overture's taxonomy myself
   (`services/ingest/tonightly_ingest/categories.py`). `business` is the catch-all for everyday
   places (shops, services, offices, clinics, places of worship): 80% of all places. The map labels
   it "Everyday" and starts with it switched off. Party and event vendors (1,168) count as business,
   not events. The Overture category is kept as `subcategory`, so remapping loses nothing.
2. **Field names.** `docs/product/` is still empty, so the schema uses the brief's names. I added
   `locality`, `country`, and on `place_sources` `attribution` and `release`.
3. **Ingest runs in Docker.** The server has no pip. Installing `uv` or pip on the host was blocked
   by the permission check, so the Python 3.12 + DuckDB worker runs in a `python:3.12-slim`
   container (`services/ingest/bin/run.sh`). Only Docker is needed on any machine.
4. **Host changes.** pnpm 12 is enabled through corepack (`~/.local/bin/pnpm`). Playwright uses the
   Chromium already in `~/.cache/ms-playwright` for page checks (`scripts/page-check.mjs`).
5. **Supabase ports.** The Supabase CLI publishes on 0.0.0.0 by default. `pnpm db:start` creates
   the Docker network with a 127.0.0.1 bind first and stops the stack if anything is exposed.
   Ports moved to 54421–54424 so they do not clash with other projects. Edge functions and the
   analytics container are off.
6. **Open or closed.** Overture gives an operating status for only 407 places; the rest are stored
   as `unverified`. Permanently closed places are kept but not shown.
7. **Versions.** TypeScript 6.0 (typescript-eslint does not support 7 yet), ESLint 9, React 19.3.0
   pinned for web and mobile (what Expo SDK 58 expects), Next.js 16, MapLibre GL 6.
8. **Map payload.** The web app loads all 57,837 pins at once (3.4 MB gzipped). Fine for Nairobi;
   move to vector tiles before adding more cities.
9. **Expo on the server** binds to 127.0.0.1 (`--localhost`). On the Mac, `pnpm --filter @tonightly/mobile start`
   serves phones on the same network. The Hermes compiler has no ARM Linux build, so a native bundle
   check here needs `--no-bytecode`; a Mac does not.
10. No keys were used or needed. `.env.example` has empty slots for Google Places, the AI model,
    booking and ticket partners and a maps vendor.

### Next

- Spot-check about 100 Nairobi places against reality, as the research asked. Signals to watch:
  2,889 places have no Overture category, and 960 "historic sites" look noisy.
- Merge OpenStreetMap for Kenya (ODbL share-alike needs its own table; see the data plan).
- Mark places that drop out of a new Overture release; schedule a quarterly re-sync.
- Build plan (Fable) may change the stack; the code is split so apps, packages and services move
  separately.
- Sign-in and the first group flow (crews, plans, pitches, votes) on top of schema v0.
- Google Places live look-up by place ID (needs a key; Google bills per call, so the cost needs a
  decision by Nilay).
- CI for `pnpm check` (GitHub Actions minutes on a private repo are limited on the free plan).

### Founder said

- 29 Nov: "Carry out B01 fully. Commit and push the branch after every finished step. Record
  anything Nilay says in a Founder said section of STATUS.md."

## 29 Nov 2026

- Done: repo, knowledge base (old Respia record + 2026 research), working name.
- Running: product docs, business plan, brand.
- Next: visual presentation, build plan (Fable), build workstreams.
