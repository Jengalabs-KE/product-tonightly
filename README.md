# Tonightly

Tonight, sorted. One app for groups to decide where to go (restaurants, bars, events, nights out, parties), with an AI concierge that books and runs the plan. Restart of Respia (2020–2021). Launch city Nairobi; iOS, Android and web.

Start with `CLAUDE.md`, then `HANDOFF.md`.

## Code

| Folder | What | Read |
|---|---|---|
| `apps/web` | Next.js web app: Nairobi places on a map | `apps/web/README.md` |
| `apps/mobile` | Expo app for iOS and Android: the Tonight screen | `apps/mobile/README.md` |
| `packages/tokens` | Design tokens from `brand/tokens.json` | `packages/tokens/README.md` |
| `packages/core` | Shared types and API client | `packages/core/README.md` |
| `services/ingest` | Place imports (Overture Maps), Python + DuckDB in Docker | `services/ingest/README.md` |
| `supabase` | Local database and migrations | `supabase/README.md` |

## Run it

Needs Node 22+, pnpm (via `corepack enable`) and Docker.

```bash
pnpm install
pnpm db:start          # local database, 127.0.0.1 only
pnpm env:local         # write .env.local files
pnpm import:nairobi    # load every Nairobi place
pnpm dev               # web on http://127.0.0.1:5180, Expo web on http://127.0.0.1:5181
pnpm check             # lint, type-check and tests
```
