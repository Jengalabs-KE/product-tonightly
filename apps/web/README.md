# Web app (Next.js)

Plansy on the web. Route groups, one owner each (plan/05):

| Group | What | Owner |
| --- | --- | --- |
| `app/(consumer)/` + `src/consumer/` | The consumer web: home, Ask, Explore, events, place and event pages, sign-in, the whole Plan flow, Square up, Me, privacy | B18 |
| `app/(guest)/` | Guest vote page from a WhatsApp link (`/p/<linkCode>`), party RSVP | B19 |
| `app/(venue)/` | The light venue page | B20 |

Root files (`app/layout.tsx`, `globals.css`, `not-found.tsx`, `next.config.ts`) are shared web config (B18).

## Run it

```bash
pnpm install                                   # from the repo root
pnpm db:start                                  # the shared local Supabase stack
pnpm --filter @tonightly/web e2e:db            # builds tonightly_web_test, a copy with made-up Nairobi (never the shared db)
# API on its own port against that database (the API's default is 5185):
cd apps/api && TONIGHTLY_ENV=local API_PORT=5187 DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_web_test pnpm dev
NEXT_PUBLIC_API_URL=http://127.0.0.1:5187 API_URL=http://127.0.0.1:5187 pnpm --filter @tonightly/web dev     # http://127.0.0.1:5180
```

Sign in with a fake number (`+254 000 xxx xxx`); the API's mock SMS prints the code in its log.

Settings: `NEXT_PUBLIC_API_URL` or `NEXT_PUBLIC_TONIGHTLY_API_URL` (the API as browsers reach it, a full
address or a path on this site such as `/_api`; the guest pages read the first, consumer pages either), `API_URL` or `TONIGHTLY_API_URL` (as this server reaches it, optional), `NEXT_PUBLIC_SITE_URL` (canonical links and share cards, read at build and by the
server; **set it in a production build**. Staging leaves it out on purpose: links then use the address the page
was opened by), `NEXT_PUBLIC_LANDING_URL` (the landing site, for the full notices and the removal form; not set: the app's own
`/privacy` and the support email), `NEXT_PUBLIC_MAP_STYLE_URL` and `NEXT_PUBLIC_MAP_STYLE_DARK_URL` (map styles, OpenFreeMap by default).

## How the consumer web works

- Every component comes from `@tonightly/ui-web`; `src/consumer/consumer.css` only lays them out.
  Links that look like buttons or chips reuse the kit's classes (`components/links.tsx`).
- Every API call goes through `@tonightly/contracts`. Public pages (home, Explore, events, place and event
  pages) are rendered on the server with cached reads (`lib/server-api.ts`) and carry canonical links,
  JSON-LD and share cards (`/cards/...`). Private pages (plans, Me) render in the browser.
- Sign-in and the session: `src/consumer/session/`. The browser calls the API directly; the session is
  in localStorage, shared by tabs, refreshed under a browser lock. See STATUS.md for why and what changes
  before launch.
- Plans: `src/consumer/plan/`. One plan home walks time answers, private needs, pitches, votes (list and
  a simple swipe), lock, It's on, the plan card, Square up and chat. It refreshes every 15 seconds while open.

## Checks

```bash
pnpm --filter @tonightly/web lint
pnpm --filter @tonightly/web typecheck
pnpm --filter @tonightly/web test            # unit tests, then the first-screen check below
pnpm --filter @tonightly/web test <file>     # that file only
pnpm --filter @tonightly/web first-screen    # builds, then fails if any page's first screen passes 300 KB
pnpm --filter @tonightly/web e2e             # Playwright F-2, F-3, F-4, small phones (starts or reuses API, worker, web)
E2E_PROD=1 pnpm --filter @tonightly/web e2e  # against `next build && next start` on 5180: adds page weight
node src/consumer/e2e/shots.mjs <dir> / /explore   # screenshots, phone and desktop, light and dark
```

**First screens stay under 300 KB.** `scripts/first-screen-check.mjs` measures every page with no database.
Browser code gets the API client from `src/consumer/lib/lazy-client.ts`, never `createClient` directly: the
client carries every schema (about 65 KB compressed), and a single value import of a schema module does the
same. If a new page needs data to draw, add its reply to `scripts/first-screen-replies.json`.

`components/PlacesExplorer.tsx`, `lib/` and `app/api/places` are B01's first map page. Nothing links to
them now; they can go once the integrator agrees.
