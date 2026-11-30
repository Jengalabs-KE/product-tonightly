# whatsapp (B22): the WhatsApp gateway inside the API

**Status (30 Nov 2026): built and tested on made-up data; the live step waits for the founder's Meta account** (`services/whatsapp/GO-LIVE.md`).

`services/whatsapp` (B06, extended by B22) is the gateway: scope guard, flows, sender, templates.
This folder runs it in the API: the Meta webhook, a WhatsApp worker that holds the gateway, its
state in the database, and the routes the venue page (B20), the app and staff need.

## How it fits

```
Meta ──POST /webhooks/whatsapp──▶ API: signature on the raw body ─▶ whatsapp_inbound (sealed, once per event) ─▶ job
                                                                                                                │
API routes (claims, opt-in, WhatsApp on/off, staff) ─▶ tables + a whatsapp.command job ────────────────────────┤
B24, B29 and others ─▶ enqueueWhatsapp(tx, command) ───────────────────────────────────────────────────────────┤
                                                                                                                ▼
WhatsApp worker (one at a time: the lease) ─▶ gateway in memory ─▶ flows ─▶ Meta (send keys claimed in the database first)
                    │                                      │
                    │ loads its rows on start               └─ adapters: Plans and votes through B09's handlers,
                    └─ writes only the rows that changed,      posters to event_submissions, booking and member
                       with the lease checked, per unit        events to whatsapp_agent_events, claims to venue_claims
```

| File | What it does |
| --- | --- |
| `webhook.ts` | GET: Meta's subscription check. POST: signature, parse, each event stored once (sealed with the gateway key) and a job queued. Repeats do nothing; events older than 7 days are ignored; too many bad signatures from one address get 429. |
| `runtime.ts` | The worker's gateway: lease, load, run one unit of work, save the diff in one transaction with the lease checked; any failure drops memory and the next unit starts from the database. Template approvals from `message_templates`; spend into `budget_days`. |
| `persist.ts` | The gateway's rows to and from the tables (contacts, opt-outs, consent log, links, plan threads, venue opt-ins, booking threads, message status and cost, small state). |
| `lease.ts` | The lease with an epoch, and the send keys (claimed before a send, at most once). |
| `adapters.ts` | `HuddleClient` on the real Plans (a WhatsApp person gets a guest account, or their own account if the number has one), `TillyClient` to the agent outbox, posters to `event_submissions` and Storage, claim codes. |
| `call.ts` | Calls B09's route handlers in process as a person, so a WhatsApp join or vote follows the app's rules exactly. |
| `jobs.ts` | `whatsapp.inbound`, `whatsapp.command`, `whatsapp.tick` (every minute), `whatsapp.sweep` (hourly); `enqueueWhatsapp` for other modules. |
| `contract.ts`, `mount.ts`, `routes.ts` | 17 routes in the contract's form, a binder with B09's rules, and the handlers. |
| `config.ts`, `.env.example` | Settings; staging and production refuse made-up values. |
| `worker-main.ts`, `server-main.ts` | The WhatsApp worker process; the API with these routes (until `app.ts` mounts them). |

## Routes

| Route | Who | What |
| --- | --- | --- |
| `POST /venue-claims` | member | Claim a venue: `code` (send `CLAIM <code>` from the listed WhatsApp), `site_link` or `documents` (staff check). Optional `whatsappBookings` with `code`. |
| `GET /me/venue-claims`, `POST /venue-claims/:id/code`, `DELETE /venue-claims/:id` | member | Your claims, a new code, withdraw. |
| `GET /staff/venue-claims`, `POST /staff/venue-claims/:id/decision` | curator, ops, founder | Check site-link and document claims. |
| `GET/PUT/DELETE /venues/:placeId/whatsapp` | venue owner or manager | Booking requests on WhatsApp: a number already proven by the venue switches on at once; a new number is pending until the venue sends the code from it. Off closes open requests. |
| `POST /staff/venues/:placeId/whatsapp`, `.../pause` | ops, founder | Record a yes given by phone or email (refused after the venue's STOP); pause and resume. |
| `GET/PUT/DELETE /me/whatsapp` | user (PUT: member) | Plan updates on WhatsApp to the account's number. |
| `GET /staff/whatsapp/templates`, `PUT /staff/whatsapp/templates/:name` | ops; PUT founder | Templates, Meta status, submission body; mark approved. |
| `GET /staff/whatsapp/status` | ops, founder | Numbers, lease, inbox, failed jobs, stale send claims, today's spend, templates approved. |
| `GET/POST /webhooks/whatsapp` | Meta | The webhook (not in the apps' contract). |

## Commands other modules queue (`enqueueWhatsapp(tx, command)`)

`venue_optin`, `contact_on`, `contact_off`, `add_to_plan`, `plan_invite`, `vote_reminders`, `its_on`,
`plan_reminder`, `booking_request` (with the approval ID: the worker spends it with exactly
`{ placeId, requestedSlot, windowStart, windowEnd, partySize, tableName, notes }` from the bookings
row, so the app must show and approve exactly those), `counter_decision`, `forget` (account deletion).

## Run and test

```bash
cd apps/api
pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts   # builds tonightly_b22 first (about 15 s), 33 tests
TEST_DB_REUSE=1 pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts   # reuse it
pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b22   # pgTAP incl. b22_whatsapp_test.sql
pnpm exec tsx src/modules/whatsapp/server-main.ts      # API + these routes on API_PORT (5180-5189 locally)
pnpm exec tsx src/modules/whatsapp/worker-main.ts      # the WhatsApp worker
```

Locally nothing reaches Meta: the fake Graph transport records messages. The shared `postgres`
database is never used by these tests.

| Test file | What it proves |
| --- | --- |
| `test/plan-flow.test.ts` | A whole Plan: friends join and vote on WhatsApp, B09 locks it, It's on, the venue claims and opts in from its WhatsApp, a booking only after the organiser's tap with matching details (refused without, with other details, or a second time), a worker restart mid-booking, the venue's Yes, delivery status, STOP (and the account's consents), a poster into `event_submissions`, `budget_days`. |
| `test/webhook.test.ts` | Verify token, signature on the raw body, 429 after bad signatures, each event once (also after a restart), old events ignored, sealed inbox, scope class logged without text. |
| `test/routes.test.ts` | Claims, the venue opt-in, STOP only undone by the venue, staff pause and record, WhatsApp on and off, templates refused until approved, every route refuses anonymous callers. |
| `test/runtime.test.ts` | One lease holder; a stale holder cannot write or send; exact round trip of the state; a failed unit leaves nothing; a crashed send key blocks for good; the sweep. |

## Decisions made here (for review)

1. **One worker holds the gateway, state in the database.** The gateway's flows are synchronous over
   in-memory stores (B06). Rather than rewrite them, the worker loads the rows once, runs each unit
   and writes the diff, under a lease that every write and every send-key claim checks. Scale limit:
   the whole state is in one process's memory; fine for tens of thousands of contacts. Past that,
   shard by number or move stores to async repositories.
2. **At most once.** A send key claimed before a crash keeps blocking that message (a second send is
   worse than a missed one for a venue). Stale claims show in `/staff/whatsapp/status` and the sweep's report.
3. **WhatsApp proves the number.** A person who joins by WhatsApp gets a web-guest account, or their
   own account if the number already has one, without an SMS code: WhatsApp has proved they hold it.
4. **Claims and booking numbers are proven by a message from the number**, never by a message to it
   (`CLAIM <code>` from the venue's WhatsApp): no template to a business that did not opt in, and a
   claimant who only knows the listed number cannot pass. Five wrong-number tries kill a code.
5. **A venue's STOP is undone only by the venue** (START, or a code from that number); staff cannot.
6. **Routes live here in the contract's form** until B09 moves them into `packages/contracts`; the
   binder in `mount.ts` copies B09's rules.
