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
| `GET/PUT/DELETE /venues/:placeId/whatsapp` | venue owner or manager | Booking requests on WhatsApp: a number already proven by the venue switches on at once; a new number is pending until the venue sends the code from it. Off closes open requests. The confirm code is shown only in the PUT answer; after a reload, PUT again for a new one (the old one stops working). |
| `POST /staff/venues/:placeId/whatsapp`, `.../pause` | ops, founder | Record a yes given by phone or email (refused after the venue's STOP); pause and resume. |
| `GET/PUT/DELETE /me/whatsapp` | user (PUT: member) | Plan updates on WhatsApp to the account's number. |
| `GET /staff/whatsapp/templates`, `PUT /staff/whatsapp/templates/:name` | ops; PUT founder | Templates, Meta status, submission body; mark approved. |
| `GET /staff/whatsapp/status` | ops, founder | Numbers, lease, inbox, failed jobs, stale send claims, today's spend, templates approved. |
| `GET/POST /webhooks/whatsapp` | Meta | The webhook (not in the apps' contract). |

## Commands other modules queue (`enqueueWhatsapp(tx, command)`)

`venue_optin`, `contact_on`, `contact_off`, `add_to_plan`, `plan_invite`, `vote_reminders`, `its_on`,
`plan_reminder`, `notify` (services/notify's hand-over: queue it only through `whatsappNotifyOutbox`; one person, the
gateway's send key, outcome written to the `notifications` row), `booking_request` (with the approval ID: the worker spends it with exactly
`{ placeId, requestedSlot, windowStart, windowEnd, partySize, tableName, notes }` from the bookings
row, so the app must show and approve exactly those), `counter_decision`, `forget` (account deletion).

## Run and test

```bash
cd apps/api
pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts   # builds tonightly_b22 first (about 15 s), 47 tests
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
| `test/runtime.test.ts` | A load that fails half-way is never used or saved; renew keeps the epoch; a take-over waits for a save in progress; one lease holder; a stale holder cannot write or send; a job taken while another worker holds the gateway goes back without losing a try; exact round trip of the state; a failed unit leaves nothing; a crashed send key blocks for good; the sweep. |
| `test/notify-outbox.test.ts` | services/notify's "It's on" reaches WhatsApp once: the same job twice plus the Plan-wide send, a worker restart, a refused send then B24's retry; a row the worker never answers for fails and is not sent later. |
| `test/review-fixes.test.ts` | Round 3 fixes: a confirmed new booking number replaces the old one and a pause keeps it; STOP then a page "off" (or a change of owner): START does not switch requests back on; a venue's "Stop, we only have space at 9" is not a STOP. Round 2 fixes: a venue that changes hands stops getting requests until the new owner switches them on, and the old number proves nothing; a claim code twice changes rows once; B08's 12-month sweep keeps active people and opted-in venues; a late forget does not wipe someone who wrote again; a profile name with a link is not used; captions stored without numbers. Round 1 fixes: a venue's STOP is not undone by an ops pause; START keeps a pause; a claim on an already-claimed venue waits for staff and verifying it removes the old owner; keycode guesses limited; account deletion clears the gateway; a retried booking request is sent once and still confirms. |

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
5. **A venue's STOP is undone only by the venue** (START, or a code from that number); staff cannot,
   and replaying the opt-in row (a pause change) never does. An ops pause stays until ops lift it.
6. **Routes live here in the contract's form** until B09 moves them into `packages/contracts`; the
   binder in `mount.ts` copies B09's rules.
7. **A claimed venue never changes hands on a code alone.** The listed number can come from open map
   data anyone can edit, so a code claim on a venue someone else already claimed waits for staff.
   The first claim of an unclaimed venue by its listed WhatsApp is automatic (founder question below).
8. **Only the WhatsApp worker that holds the lease takes WhatsApp jobs**; a job that finds the lease
   gone goes back to the queue without spending a try. The lease is renewed during long work.
9. **The booking approval is spent inside the unit of work.** A retry of the same request after a
   failed save finds its own spent tap and goes on; the request still goes out once (its send key).
10. **The daily cap comes from `WA_DAILY_BUDGET_USD`**, not yet from `app_config` (plan/03 section 7);
    the breaker state is written to `budget_days` either way. Booking and plan-of-tonight messages
    are never cut, also at the hard stop (plan/03 section 7).
11. **Account deletion:** B08's deletion and retention remove `whatsapp_contacts` rows; triggers in
    `b22_01` queue a `forget` for the worker so its memory never writes a number back.
12. **The table owns the ops pause and a venue-page opt-out.** The gateway never writes `paused`, and never
    clears an opt-out made on the page after its own record. A venue's START undoes only its own STOP.
13. **A venue that changes hands** stops getting booking requests until the new owner switches them on;
    only proof from the current claim counts.
14. **Contacts' `last_inbound_at` is the last time the number wrote** (never cleared), so B08's 12-month
    rule removes only people silent for 12 months; an opted-in venue's number is kept.
15. **Why a venue's requests are off is kept** (`venue_messaging_optins.off_reason`: its own STOP, the
    venue page, or a change of owner). The venue's START undoes only its own STOP.
16. **The stored number follows the confirmed number** (the row's hash): a job never switches a venue
    back to a number that does not match it.
17. **Command results say who was not reached** (`memberRef`, `ok`), for the caller's push fallback.
