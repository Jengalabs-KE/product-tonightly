# 01. Architecture

Version 1, 29 Nov 2026. Prices seen 29 Nov 2026; **check** before paying.

## 1. The system in one picture

```
 PEOPLE                                                          OUTSIDE SERVICES
 ------                                                          ----------------
 Phone app (Expo) ─────┐                                     ┌─ Meta WhatsApp Cloud API
 Web app (Next.js) ────┤                                     ├─ SMS provider (sign-in codes)
 Guest vote page ──────┤        ┌──────────────────┐         ├─ Push (Expo push → Apple, Google)
 Venue page ───────────┼─ HTTPS ┤  apps/api        ├─ calls ─┼─ Model provider (Tilly)
 Admin console ────────┤        │  (rules, auth,   │         ├─ Web search + page reader
 Landing site (static) ┘        │   webhooks)      │         ├─ M-Pesa Daraja (sandbox now)
        │                       └───┬──────────┬───┘         └─ Speech-to-text
        │ simple reads, live         │          │
        │ updates (row-level         │          │ enqueue
        │ security)                  │          ▼
        ▼                            │   ┌──────────────┐   uses   packages/huddle-engine
 ┌──────────────────────────────┐    │   │  worker      │ ───────► services/agents (Tilly)
 │ Postgres (Supabase)          │◄───┘   │  jobs+timers │          services/whatsapp
 │ PostGIS · pgvector · Auth    │◄───────┤              │          services/payments
 │ Storage · Realtime           │        └──────────────┘          services/notify
 │ app tables · queue · audit   │
 └───────▲──────────────┬───────┘
         │ writes        │ nightly export (no names, no numbers)
         │ candidates    ▼
 ┌───────┴───────────┐  ┌───────────────────────────┐
 │ services/discovery│  │ Warehouse: Parquet files  │
 │ services/ingest   │  │ + DuckDB (history, facts) │
 │ (Python, on       │  └───────────────────────────┘
 │  jenga-cloud)     │◄── public sources: open map data, feeds, venue pages,
 └───────────────────┘    vendor files, forwarded posters, submissions
```

Two rules shape everything:

1. **Clients never hold power.** Any action with a rule (lock a Plan, send a booking, start a payment, publish a listing) goes through `apps/api`. Clients read simple data straight from Postgres under row-level security, and get live updates from Realtime.
2. **Collection stays apart from messaging.** Discovery runs on `jenga-cloud`, on its own address, with its own keys. The WhatsApp gateway and the official Meta app never share a machine, key or account with it (`docs/product/16`).

## 2. Components

| # | Component | Folder | Language | What it does | MVP note |
| --- | --- | --- | --- | --- | --- |
| 1 | Mobile app | `apps/mobile` | TypeScript, Expo, expo-router | iOS and Android. All consumer flows. Offline plan card. | Route files are one-line re-exports; the code lives in `src/features/<flow>/` so each flow has one owner. |
| 2 | Web app | `apps/web` | Next.js App Router | Consumer web at core-loop parity, place and event pages that search engines can read, the guest vote page, party RSVP, the light venue page. | Route groups `(consumer)`, `(guest)`, `(venue)`, one owner each. Guest page first load under 300 KB. |
| 3 | Admin console | `apps/admin` | Next.js | Verification queue, merges, claims, moderation, takedowns, agent log and pause switches, bookings desk, quality and cost dashboards, sources. | A separate deployment behind single sign-on with two-factor. Never on the public web host. |
| 4 | Landing site | `apps/site` | Static (B05) | Public page, waitlist, venue claim and event forms. | Static host. Waitlist writes through an insert-only table. |
| 5 | API | `apps/api` | TypeScript, Node, a small HTTP framework | Auth session checks, every rule-carrying write, webhooks (WhatsApp, M-Pesa, SMS delivery), the Ask stream, admin actions. | One module folder per domain, one owner each. A typed contract in `packages/contracts`. |
| 6 | Worker | `apps/api` (second entry point) | TypeScript | Jobs and timers: Plan deadlines and auto-lock, booking timers, reminders, notification sending, cache warm-up, Thursday ideas. | A Postgres job queue. Timers are rows, never in-memory. |
| 7 | Database | `supabase/` | SQL | App tables, PostGIS, pgvector, full text, Auth, Storage, Realtime. | Migrations are append-only files (`05`, rule 4). |
| 8 | Group logic | `packages/huddle-engine` | TypeScript (B03) | Time overlap, pitch limits, hard filters, scoring, fairness, tie-breaks, re-plan. Pure functions. | Called by the API and worker. The apps call it only to preview a result. |
| 9 | Tilly | `services/agents` | TypeScript (B04) | Finder router (own data → web → page reading), booking and plan-manager state machines, Take helper, guardrails, cost log. | A library the API and worker import; not a separate server at MVP. |
| 10 | WhatsApp gateway | `services/whatsapp` | TypeScript (B06) | Webhook receiver, sender, templates, opt-in records, scope guard, cost meter, poster intake. | A library mounted by the API (webhook route) and the worker (sender). |
| 11 | Payments | `services/payments` | TypeScript | Square up maths. A payment-provider interface with a Daraja sandbox adapter. Callbacks, status queries, reconciliation. | Sandbox only at MVP. No live money. |
| 12 | Notifications | `services/notify` | TypeScript | One "send" call for push, WhatsApp and SMS. Applies consent, quiet hours and the weekly limits. | Push first; WhatsApp only for day-of messages. |
| 13 | Search and feeds | `packages/ranking` + SQL | TypeScript + SQL | Text, tag, geo and vector search. Feed scoring from `docs/product/05`. | Inside Postgres. No separate engine yet. |
| 14 | Maps and travel | `packages/geo` | TypeScript | Nairobi areas, map style, distance-based travel estimate with time-of-day factors. | MapLibre. Open tiles. No paid routes API at MVP. |
| 15 | Discovery | `services/discovery` | Python 3.12 (B02) | Adapters, normaliser, de-dup, confidence, queue writes, freshness re-checks, takedown and opt-out. | Runs on a schedule on `jenga-cloud`. |
| 16 | Ingest and vendor import | `services/ingest`, `services/vendor-import` | Python + DuckDB | Overture and OpenStreetMap loads. Vendor files with field-level provenance, the review-text switch and the purge job. | The founder buys the data; the code only reads delivered files or a keyed API. |
| 17 | Warehouse | `services/warehouse` | Python + DuckDB | Nightly export to Parquet, history tables, facts and dimensions, cost and quality marts. | Files in object storage. Queried with DuckDB. |
| 18 | Analytics | `packages/analytics` | TypeScript | One typed `track()` for app, web and WhatsApp, matching the tracking plan in `docs/product/18`. | Events go to our own `events_raw` table. An outside product-analytics tool is optional (`07`, decision 14). |
| 19 | Design system | `packages/tokens`, `packages/ui-native`, `packages/ui-web` | TypeScript | Tokens from `brand/tokens.json`; components for app and web. | Light and dark from day one. |
| 20 | Shared types | `packages/core`, `packages/contracts`, `packages/fixtures` | TypeScript | Domain types and API client (B01); request and response schemas; made-up Nairobi data for tests. | |

### Why an API beside Supabase

Row-level security is good at "who may read this row". It is bad at "the Plan locks when quorum is met and the score is computed fairly". Those rules already live in TypeScript (`huddle-engine`, `agents`). One API that imports them keeps each rule in one place, gives webhooks a home, and lets us leave Supabase later without rewriting the apps. Cost: one small always-on process.

### Why no separate search engine yet

Nairobi is about 10,000 places and a few thousand events. Postgres with a full-text index, a trigram index for typos, a vector index for meaning and PostGIS for distance answers in well under 300 ms at that size. Move to a dedicated engine when one of these is true: over 100,000 places, search p95 over 300 ms, or we need typo-tolerant instant search on every keystroke.

## 3. Data flows

### 3.1 A listing becomes live (always fresh)

1. An adapter in `services/discovery` fetches a source (feed, page, vendor file, forwarded poster, form).
2. The normaliser turns it into a candidate Place, Event or venue change with evidence per field. Page text is treated as data only.
3. De-dup matches it to what we have. Confidence is scored (`03`, section 10).
4. Score 0.90 or more and no "always human" flag: written to the live tables, marked with its source. Score 0.60–0.90, or flagged: a row in `verification_queue`. Below 0.60: held for 7 days.
5. The curator approves, edits, merges or rejects in the admin console. Each decision is logged and trains the source's reliability.
6. Live rows update the search columns and embeddings. Feeds pick them up on the next read.
7. Freshness jobs re-check on the schedule in `docs/product/16`. A change (sold out, cancelled, moved) updates the row, notifies people who saved it and any Plan that includes it.

### 3.2 An Ask (finds anything)

1. The app sends text or a voice note to `POST /ask`. Voice goes through speech-to-text first.
2. The finder router (small model) turns it into a structured query and checks caps and the budget breaker.
3. Level 1: search our own tables. Results stream to the screen at once.
4. Fewer than 3 good results: level 2. Web search, read 2–4 pages, extract in a tool-less step, validate.
5. The composer picks from tool results by ID only. Cards are drawn from records, not from model text.
6. Each card is labelled Verified, Found or Unconfirmed, with source and "checked" time.
7. New finds go to `verification_queue`. Misses go to `demand_signals`.
8. The run, its tool calls and its cost are written to `agent_runs` and `agent_tool_calls`.

### 3.3 A Plan, from link to "It's on"

1. Organiser creates a Plan (`POST /plans`). The API writes the Plan, the window and the deadline timer.
2. The share link opens the guest page. The guest enters a first name and phone number, gets a code, and becomes a guest user and a Plan member.
3. Members answer availability and private needs (owner-only rows). Tilly adds up to 3 picks.
4. Pitches and votes are written through the API. Clients see live totals through Realtime on a totals view that never exposes who voted.
5. At the deadline, or when everyone has voted, the worker calls `huddle-engine` with the full private data, writes `plan_results` with the score parts, and locks the Plan.
6. Everyone gets "It's on" by push (or WhatsApp for guests who opted in).

### 3.4 A booking

1. Tilly drafts the request. The organiser sees the exact message details and taps **Send request**.
2. The API writes a `user_approvals` row holding a hash of what was shown. The tool that sends to a venue refuses to run without it.
3. The gateway sends the approved template to an opted-in venue. Status webhooks move the tracker: Sent, Seen.
4. The venue's reply is parsed into a fixed set of answers. The state machine in `03`, section 8 decides the next step. Timers are rows the worker fires.
5. Confirmed: the Plan card updates, members are told, a calendar file is offered.
6. Every step writes `booking_events` and `agent_actions` (the audit log).

### 3.5 Square up

MVP: the app works out each share. Each person pays the organiser from their own M-Pesa and taps "I've paid"; the organiser confirms. No money moves through Tonightly and no payment API is called in production. V1: STK Push to a partner venue's till through a licensed partner, under the rules in `03`, section 9.

### 3.6 Signals to the warehouse

Every screen calls `track()`. Events land in `events_raw` with a pseudonymous user ID and area-level location only. A nightly job on the worker host exports changed rows and events to Parquet. The warehouse builds history tables, facts and dimensions. Marts feed the admin dashboards (quality, cost) and weekly model training.

## 4. Hosting

Free tiers first. Pay only where a free tier would put people's data or the launch at risk.

| Piece | Local | Staging | Production | Monthly cost |
| --- | --- | --- | --- | --- |
| Database, Auth, Storage, Realtime | Supabase in Docker, ports on 127.0.0.1 | Managed Supabase, free project | Managed Supabase, paid project, region closest to Kenya that is offered (check) | Staging $0. Production about $25–35 from February (plan fee plus small compute; check) |
| API and worker | `pnpm dev` | Containers on `jenga-cloud` | One small managed container or VM (two processes) | Staging $0. Production about $7–15 [A] from February |
| Web app and guest page | Port 5180 | Free edge host, staging project | Same host, production project | $0 at our size; about $5 if a paid tier is needed (check that the free tier allows commercial use) |
| Admin console | Port 5186 | On `jenga-cloud` behind an access gateway | Same edge host as a separate project, behind single sign-on | $0 |
| Landing site | Port 5184 | — | Free static host | $0 |
| Discovery, ingest, vendor import | Fixtures | `jenga-cloud` | `jenga-cloud` (public data only) | $0 (the server exists) |
| Warehouse files | Local folder | Object storage, free tier | Object storage | $0 under 10 GB (check) |
| Map tiles | Public open tiles | Same | One Kenya tile file in object storage, or a free open tile service | $0 |
| Push | Expo push | Same | Same | $0 |
| Error tracking, uptime checks | Off | Free plans | Free plans | $0 |
| Mobile builds | Simulator on the Mac | Build service, free plan | Same; a paid month if queues slow the launch | $0; $19 for a paid month (check) |
| CI | — | GitHub Actions, free allowance | Same | $0 if we stay on Linux runners (`08`) |

**Base hosting bill: $0 in December and January; about $35–55 a month from February.** The business plan assumed $50 (`docs/business/02`).

### Where `jenga-cloud` fits

The server has 4 cores, no GPU and room for at most 6 agent sessions.

| It does | It does not |
| --- | --- |
| Agent build sessions (up to 6). | Hold production personal data. |
| The shared local Supabase stack for builders. | Run the production API, database or WhatsApp gateway. |
| Staging API and worker containers. | Share keys or accounts with the official Meta app. |
| Discovery, ingest and vendor import, in staging and production. They handle public business data only and need a machine apart from our messaging. | Run phone simulators. Those run on the Mac. |
| Nightly eval runs and the warehouse build from the pseudonymous export. | |

Load rule: when four or more build sessions are running, heavy batch jobs (full Nairobi import, embedding runs, eval suites) wait until night.

### When to move to bigger managed hosting

| Trigger | Move |
| --- | --- |
| First real users (closed beta, 1 Mar) | Production on the paid managed database and a managed container. Staging stays free. **Do this by 8 Feb.** |
| Over 5,000 monthly users, or API p95 over 500 ms | Larger database compute; second API container. |
| Search p95 over 300 ms or over 100,000 places | Dedicated search engine. |
| Discovery crawl over about 8 hours a night, or a second city | A second worker machine for discovery. |
| Over 50,000 monthly users | Read replica, connection pooler tuning, a queue service, an on-call rota. |
| The regulator or the lawyer requires in-region storage | Move sensitive tables to an in-region provider. |

## 5. Environments

| | Local | Staging | Production |
| --- | --- | --- | --- |
| Purpose | Build and test | The link the founder checks; friends alpha | Beta and public |
| Data | `packages/fixtures`: made-up people and venues, plus open place data | Fixtures plus real public places and events. No real users except the team | Real |
| Branch | Any | `main` after each merge train | A tagged release from `main` |
| Model provider | Recorded fixtures by default | Real key, low spend cap | Real key, production caps |
| WhatsApp | Simulator from B06 | Meta test number | The two live numbers |
| M-Pesa | Mock | Daraja sandbox | Off at MVP |
| Secrets | `.env.local`, never committed | Host secret stores | Host secret stores, separate values |
| Who can deploy | Anyone | The integrator, after merge | The founder's yes, then the integrator |

Rules:

- Three separate sets of keys. A staging key never works in production.
- Staging and production are different database projects. No copy of production data to staging, ever.
- Every environment variable has a line in `.env.example` saying what it is and where to get it.
- Feature flags live in an `app_config` table (per city, per market): vendor review text, vendor sources on or off, WhatsApp booking, deep search, STK Push. Flags change without a release.

## 6. Security model

### 6.1 Sign-in

| Who | How | Notes |
| --- | --- | --- |
| App and web users | Phone number and a one-time code (Supabase Auth with our SMS provider through a send hook). Google and Apple sign-in as well. | If Google sign-in is offered on iOS, Apple sign-in must be too. Codes expire in 5 minutes; 5 tries; rate limits per number, device and IP. |
| Web guests | First name, phone number, one-time code. Creates a user row marked `guest`. Becomes a full account on app install with the same number. | Session lasts for the life of the Plan plus 7 days. |
| Venue staff | The same phone sign-in, then a claim that links the user to a place with a role. | Claim is verified by a code to the listed number, a link from the venue's site, or documents. |
| Admin staff | Single sign-on with two-factor at the access gateway, then a staff role row. | Roles: curator, moderator, ops, founder. |
| Services | The service key, held only by the API, worker and discovery writer. | Never shipped in an app or the web bundle. |

The code channel is a founder decision (`07`, decision 9): SMS first, with a WhatsApp authentication template as a later, cheaper option.

### 6.2 Row-level security

Default: every table has row-level security on and no policy, which means no access. Policies are added on purpose.

| Data | Who may read | Who may write |
| --- | --- | --- |
| Places, events, deals, public Takes, lists | Everyone, including signed-out guests (only rows with status `live`) | API and discovery writer only |
| Profile (public part) | Everyone, subject to the owner's privacy settings | Owner |
| Sensitive profile (allergies, diet, faith, date of birth, start areas) | Owner only. The API reads it with the service key to filter. | Owner |
| Crew and Plan | Members only | API only |
| Private needs in a Plan (budget cap, "not tonight", start area) | Owner only | Owner, through the API |
| Votes | A member sees their own vote. Everyone in the Plan sees totals through a view. Names appear only if the Plan has open voting on. | API only |
| Pitches | Members; the `pitched_by` column is hidden unless "show who pitched" is on | API only |
| Bookings | Plan members (status and details); venue staff of that place (party size, time, first name) | API only |
| Payments | The payer and the organiser (status and amount) | API only |
| Private parties | Host, co-hosts, and guests with an accepted RSVP (address only after acceptance) | API only |
| Verification queue, moderation, takedowns, agent logs | Staff roles | API only |
| Audit tables | Staff roles (read). Users can read their own agent history through an API view. | Insert only; no update or delete for anyone |

Every policy has a test that tries to read as the wrong person (`06`).

### 6.3 Secrets

- Never in git. A secret scan runs in CI and before every merge.
- Server: env files outside the repo, mode 600, one per environment.
- Rotation: on any suspected leak, and at beta start and public launch.
- Keys are narrow: the discovery writer can only insert candidates and update listing tables; it cannot read users.
- Webhooks check signatures (WhatsApp) or a source allow-list plus a secret path (M-Pesa). Replays are ignored by message ID.

### 6.4 The audit log for anything that books or pays

This is the rule from `docs/product/07` ("booking or paying always needs the user's tap"), enforced in code, not in a prompt.

1. **Approval record.** When a user taps Send request, Accept, Cancel or Pay, the API writes `user_approvals`: who, what action, the exact details shown, a hash of those details, when, and an expiry (10 minutes for payments, 30 for bookings).
2. **Tool gate.** The tools that send a booking message, change or cancel a booking, or start a payment take an approval ID. They recompute the hash from what they are about to send. No match, expired, or already used: they refuse and log the refusal.
3. **Action log.** Every agent step writes `agent_actions`: run, agent, tool, target, approval ID, a digest of the request and the response, cost, result, time. Append-only. Each row carries the hash of the row before it, so gaps and edits show.
4. **Follow-ups inside the approval.** The gate allows follow-up messages only when every field stays inside the approved details (same venue, date, size, and a time inside the approved window).
5. **Who can look.** Users see their own history in the app ("What Tilly did"). Staff see the full log in the admin console. Pause switches exist per agent, per venue, per city and for everyone.
6. **Retention.** Booking and payment audit rows are kept 7 years [A, confirm with the lawyer]. They hold IDs and digests, not message bodies.

### 6.5 Other controls

| Risk | Control |
| --- | --- |
| Prompt injection from pages, posters or venue replies | Extraction runs with no tools and a fixed output shape. The planner sees fields, never raw text. Venue replies are sorted into fixed answers. Details in `03`, section 4. |
| Abuse and bots | Phone-verified accounts, rate limits by account, device and IP, caps on Asks, pitches, Takes and follows. |
| Private data in logs | Logs carry IDs, never names, numbers or message text. Phone numbers are stored once, encrypted, with a salted hash for matching. |
| Uploads | Images are size-limited, re-encoded and stripped of location data. Voice notes are deleted when the Take is posted, or after 7 days. |
| Admin misuse | Every admin action is logged with the staff ID. Sensitive profile data is not shown in the console. |
| Lost device | Sessions can be ended from Settings and by staff. |
| Backups | Daily managed backups in production; a restore drill before the beta. |
| Breach | A written plan with owner and contacts before launch; regulator notice within 72 hours (`docs/product/12`). |
