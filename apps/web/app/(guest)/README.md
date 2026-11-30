# Guest pages: plan vote and party RSVP (B19)

A friend taps a WhatsApp link and votes in under a minute, with nothing to install.

## Hand-over (30 Nov 2026, branch `oracle/tonightly-guest`)

**Done:** W1 to W4 on `/p/<code>`, the party invite on `/party/<code>` (local mock until B31), the
WhatsApp link card for both, 55 unit tests, two browser checks, and three Opus review rounds plus a
verification pass (all majors fixed). Screenshots for the taste review: `_e2e/shots/` (phone, light
and dark; two desktop).

**Stubbed:** the party page talks to a local mock, because `packages/contracts` has no party routes.
Without `GUEST_PARTY_MOCK=1` it says "Party invites aren't open yet". The proposed routes are in
`_lib/party.ts` and in `STATUS.md`.

**Changed outside this folder (one line each, for the integrator):**

| File | Change | Why |
| --- | --- | --- |
| `apps/web/package.json` | adds `@tonightly/contracts`, `@tonightly/fixtures`, `@tonightly/ui-web` | the pages use them |
| `apps/web/next.config.ts` | `transpilePackages` adds `@tonightly/contracts` | it ships TypeScript source |
| `apps/web/vitest.config.ts` | `include` adds `app/[(]guest[)]/**/*.test.ts` | runs these tests |
| `pnpm-lock.yaml` | the three workspace links | regenerate at merge |

**Check it:** see "Run it" below. Measured on 30 Nov 2026: first load 270 KB on the wire; link to
"all voted" 12 to 15 s on a throttled 3G profile; the Plan locks and "It's on" shows; the app prompt
shows once; "I can't make it" stays after the lock; party address hidden until the host accepts;
the 18+ check is enforced and its error clears; no console errors.

## What a guest sees

| Screen | Where | What |
| --- | --- | --- |
| W1 Invite | `/p/<code>` | Night card: who invited you, the plan, when, how many. First name, phone, an unticked WhatsApp reminders box, "Send code". If the organiser approves each person, a note says so. A link that has ended, been switched off or never existed shows one "expired" page (no hints). |
| W2 Code | same page | 6-digit code, auto-checks at 6 digits, resend after the API's wait, change number. Wrong, expired and used-up codes each say what to do. |
| Waiting | same page | "Almost in" while the organiser approves; asks again every 15 s. |
| W3 Plan home | same page | The time question (works, a different time on the slider, can't make it); the Huddle vote as a list or one card at a time, saved on each tap, with totals only; pitch a place with the limit counter and a private warning for the pitcher; private needs (budget, not tonight) marked "Only you see this"; "I can't make it" always in the sticky bar. Refreshes every 15 s. |
| It's on | same page | The moon rises once per Plan (still with Reduce Motion: the kit turns animation off), the winner, why it won, when, the address, who is going, directions, add to calendar; booking status when there is one. "Nothing could win" and called-off states too. |
| W4 Get the app | same page | Shown once per Plan after the lock, in this browser. |
| Party invite | `/party/<code>` | Host, party, date, area (never the address), 18+ and plus-one badges. Sign in, then Going, Maybe or Can't go, plus-ones and the host's questions. 18+ parties need "I'm 18 or over" (saved on the account through `updateMe`). The address shows only once the host accepts. |

## How it is built

- **Next.js App Router route group** `(guest)`: its own layout (kit styles, `noindex`, no referrer).
  Pages are server components that read the share-link preview through `@tonightly/contracts`
  (`_lib/server.ts`) for the first paint and the link card; everything else is client components.
- **Components:** all from `@tonightly/ui-web` (Button, TextField, Chip, HuddleVote, SwipeCard,
  RoundVoteButtons, PitchCounter, TimeRangeSlider, SegmentedControl, Notice, Badge, TrustLabel,
  Avatar, Illustration, Mark, Wordmark, ErrorState). `_styles/guest.css` only lays them out, with kit
  tokens.
- **API calls:** every one through the contracts client (`_lib/api.ts`), with `x-device-id`. The
  access token stays in memory; the refresh token and session end time sit in `localStorage`
  (guests stay signed in for the Plan plus 7 days, as B09 sets). Refreshes take turns across tabs
  (Web Locks) so a single-use refresh token is never sent twice. A refused call gets one refresh and
  one retry, then the page goes back to sign-in.
- **Joining:** opening a link while signed in never joins by itself. It goes straight in only for a
  Plan this person joined in this browser, or a closed link (where the API lets only members back in);
  otherwise one tap on "Join as <name>".
- **Weight:** the first screen does not load the API client (and its schemas) or the plan home. They
  load when the guest focuses the form. Fonts come from the root layout (`next/font`).
- **Privacy:** totals only, never names next to votes, but in a small plan the totals can show how each person voted, and the vote card says so (founder decision #4, 30 Nov 2026); private needs read and written only by their owner; the
  pitch warning only for the pitcher; phone shown as its last three digits; the reminders box is
  unticked and uses C-WAR v1 word for word: a tick records "yes"; an unticked box records "no" only
  for a brand-new account, so it never withdraws an earlier "yes"; the link card shows what the
  preview shows (first name, plan, date, count) and the party card only the area.
- **Link card** (`_og/card.tsx`): 1200 × 630 PNG (about 84 KB), night gradient, brand fonts. The two
  TTF files in `_og/fonts/` are OFL (licences beside them).

## Run it

Use your own database and ports; never reset the shared one.

```bash
TEST_DB_NAME=tonightly_b19 bash apps/api/scripts/test-db.sh          # own database
cd apps/api && DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b19 API_PORT=5188 \
  ./node_modules/.bin/tsx src/server.ts > /tmp/api.log &                # API (mock SMS codes go to the log)
DATABASE_URL=... ./node_modules/.bin/tsx src/worker.ts &                 # the worker locks Plans
cd apps/web && NEXT_PUBLIC_API_URL=http://127.0.0.1:5188 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:5189 pnpm build
TONIGHTLY_ENV=local API_URL=http://127.0.0.1:5188 GUEST_PARTY_MOCK=1 ./node_modules/.bin/next start --port 5189 --hostname 127.0.0.1 &
node "app/(guest)/_e2e/flow.mjs"  --web http://127.0.0.1:5189 --api http://127.0.0.1:5188 --db tonightly_b19 --log /tmp/api.log --out shots
node "app/(guest)/_e2e/party.mjs" --web http://127.0.0.1:5189 --log /tmp/api.log --out shots
pnpm --filter @tonightly/web test                                         # unit tests
```

`_e2e/seed.mjs` makes the places (made-up venues from `@tonightly/fixtures`) and a Plan through the
real API, with the organiser on a number in the reserved fake range (+254 000 1…). It refuses the
shared `postgres` database.

## Settings

| Variable | Where | What |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | build | The API the browser calls. Default `http://127.0.0.1:5185`. |
| `API_URL` | server | The API the server calls for previews (falls back to the public one). |
| `NEXT_PUBLIC_SITE_URL` | server | This site's address, for absolute links in the link card. |
| `NEXT_PUBLIC_GET_APP_URL` | build | Where "Get the app" goes. Default `/` until store links exist. |
| `GUEST_PARTY_MOCK` | server | `1` turns on the local party mock, and only when `TONIGHTLY_ENV` is `local` or `test` (unset means off). |
| `TONIGHTLY_ENV` | server | `local`, `test`, `staging` or `production`. |
| `NEXT_PUBLIC_LANDING_URL` | build | The landing site, for the privacy notice link (`/privacy`). Default `http://127.0.0.1:5184`. |

## Not done here (needs someone else)

- Party routes in the API and contracts (B31): see `STATUS.md`.
- A list of a city's areas, for the "start area" private need (no route yet).
- Live totals over Realtime: the page polls every 15 s instead, which keeps `supabase-js` out of the
  first load. Worth revisiting if 15 s feels slow.
- Real store links for "Get the app" (B36), and the production domain for link cards (founder).
- The Playwright stubs in `tests/e2e/web/specs/guest/` belong to B33; the checks here can move there.
