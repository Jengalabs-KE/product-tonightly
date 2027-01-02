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
| `person.ts` | Who is behind a number, and their own setting. The gateway asks it before each message to a person: a no in the app holds from the moment it is saved, whatever becomes of the job. |
| `jobs.ts` | `whatsapp.inbound`, `whatsapp.command`, `whatsapp.tick` (every minute), `whatsapp.sweep` (hourly); `enqueueWhatsapp` for other modules. |
| `contract.ts`, `mount.ts`, `routes.ts` | 17 routes in the contract's form, a binder with B09's rules, and the handlers. |
| `config.ts`, `.env.example` | Settings; staging and production refuse made-up values. |
| `people.ts`, `people.migration.sql` | **The free 1:1 plan flow (WG2).** Plans as rows of `whatsapp_state` (kind `peopleSession`): `loadPeople`, `diffPeople`, `writePeople`. `DbBookingPort`: "Book" is one `whatsapp_agent_events` row (stream `booking`, type `book_requested`). The migration adds the kind to the table's check and must move to `supabase/migrations`. |
| `worker-main.ts`, `server-main.ts` | The WhatsApp worker process; the API with these routes (until `app.ts` mounts them). |

## Routes

The API mounts these only with `WA_WITH_API=1` (`apps/api/src/server-main.ts`). With it, `WA_PHONE_HASH_PEPPER` and `WA_CONTACT_VAULT_KEY` are required, no defaults. Without it, no WhatsApp setting is needed and `GET /venue-claims/open` answers false, so the venue pages show nothing about claims or WhatsApp. A venue still reads its claims (`GET /me/venue-claims`) and booking setting, can withdraw or turn off, and starting a claim or booking requests answers 409 "open soon". There is no webhook.

| Route | Who | What |
| --- | --- | --- |
| `GET /venue-claims/open` | anyone | Whether venues can claim here and use WhatsApp. |
| `POST /venue-claims` | member | Claim a venue: `code` (send `CLAIM <code>` from the listed WhatsApp), `site_link` or `documents` (staff check). Optional `whatsappBookings` with `code`. |
| `GET /me/venue-claims`, `POST /venue-claims/:id/code`, `DELETE /venue-claims/:id` | member | Your claims, a new code, withdraw. |
| `GET /staff/venue-claims`, `POST /staff/venue-claims/:id/decision` | curator, ops, founder | Check claims. The list says whether a code came back (yes or no). Approving a code claim whose code has not come back needs `checkedAnotherWay` and a `reason`, both kept in the audit trail. |
| `GET/PUT/DELETE /venues/:placeId/whatsapp` | venue owner or manager | Booking requests on WhatsApp. PUT answers 409 while the venue terms are a draft (`VENUE_TERMS.final`); after that it needs `termsAccepted: true` and the current `termsVersion`. A number already proven by the venue switches on at once; a new number is pending until the venue sends the code from it. Off closes open requests. The confirm code is shown only in the PUT answer; after a reload, PUT again for a new one (the old one stops working). |
| `POST /staff/venues/:placeId/whatsapp`, `.../pause` | ops, founder | Record a yes given by phone or email (refused after the venue's STOP); pause and resume. |
| `GET/PUT/DELETE /me/whatsapp` | user (PUT: member) | Plan updates on WhatsApp to the account's number. |
| `GET /me/whatsapp/plans`, `GET /me/whatsapp/plans/:planId` | member | Plans this account started in a WhatsApp chat with Tilly (found by the organiser's linked number): status, times, options with their picks, the winner and why, counts in / out / waiting, the join link, the hand-off. Never a hash, a number or a friend's name. Another account's plan id answers 404. |
| `POST /me/whatsapp/plans/:planId/command` | member | `lock` (count the votes now), `cancel`, `walk_in`, `book`: queues a `people_command` job; the worker checks again that this account's number is the organiser's and does what the WhatsApp button does. 404 for a plan that is not yours, 409 for one that has ended, 202 when queued. Booking still asks you to approve the request before anything goes to a venue. |
| `GET /staff/whatsapp/templates`, `PUT /staff/whatsapp/templates/:name` | ops; PUT founder | Templates, Meta status, submission body; mark approved. |
| `GET /staff/whatsapp/status` | ops, founder | Numbers, lease, inbox, failed jobs, stale send claims, today's spend, templates approved. |
| `GET/POST /webhooks/whatsapp` | Meta | The webhook (not in the apps' contract). |

## Commands other modules queue (`enqueueWhatsapp(tx, command)`)

`venue_optin`, `contact_on`, `contact_off`, `marketing_off`, `contact_again` (on again after a no: only what was on before), `add_to_plan`, `plan_invite`, `vote_reminders`, `its_on`,
`plan_reminder`, `notify` (services/notify's hand-over: queue it only through `whatsappNotifyOutbox`; one person, the
gateway's send key, outcome written to the `notifications` row; picked up in the city's or the person's quiet hours it goes back to services/notify, which decides again, unless it may go at any hour or already went out), `booking_request` (with the approval ID: the worker spends it with exactly
`{ placeId, requestedSlot, windowStart, windowEnd, partySize, tableName, notes }` from the bookings
row, so the app must show and approve exactly those), `counter_decision`, `forget`, `forget_hash`, `forget_number` (account deletion), `people_command` (the organiser of a 1:1 plan acts from the app: `lock`, `cancel`, `walk_in`, `book`).

## Run and test

```bash
cd apps/api
pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts   # builds tonightly_b22 first (about 15 s), about 8 minutes
TEST_DB_REUSE=1 pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts   # reuse it
pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b22   # pgTAP incl. b22_whatsapp_test.sql
pnpm exec tsx src/modules/whatsapp/server-main.ts      # API + these routes on API_PORT (5180-5189 locally)
pnpm exec tsx src/modules/whatsapp/worker-main.ts      # the WhatsApp worker
```

Locally nothing reaches Meta: the fake Graph transport records messages. The shared `postgres`
database is never used by these tests. For another local stack, set `SUPABASE_DB_CONTAINER` and
`TEST_DATABASE_URL` (its database must be `tonightly_b22`) together. Run one copy at a time per
database: two runs at once fail each other's tests.

| Test file | What it proves |
| --- | --- |
| `test/plan-flow.test.ts` | A whole Plan: friends join and vote on WhatsApp, B09 locks it, It's on, the venue claims and opts in from its WhatsApp, a booking only after the organiser's tap with matching details (refused without, with other details, or a second time), a worker restart mid-booking, the venue's Yes, delivery status, STOP (and the account's consents), a poster into `event_submissions`, `budget_days`. |
| `test/webhook.test.ts` | Verify token, signature on the raw body, 429 after bad signatures, each event once (also after a restart), old events ignored, sealed inbox, scope class logged without text. |
| `test/routes.test.ts` | Claims, the venue opt-in, STOP only undone by the venue, staff pause and record, WhatsApp on and off, templates refused until approved, every route refuses anonymous callers. |
| `test/runtime.test.ts` | A load that fails half-way is never used or saved; renew keeps the epoch; a take-over waits for a save in progress; one lease holder; a stale holder cannot write or send; a job taken while another worker holds the gateway goes back without losing a try; exact round trip of the state; a failed unit leaves nothing; a crashed send key blocks for good; the sweep. |
| `test/notify-outbox.test.ts` | services/notify's "It's on" reaches WhatsApp once: the same job twice plus the Plan-wide send, a worker restart, a refused send then B24's retry; a row the worker never answers for fails and is not sent later; one handed over just before the quiet hours and picked up after they began waits and goes once (own quiet hours, a restart, a crash after the send, two workers), or is dropped when it no longer fits. |
| `test/review-fixes.test.ts` | Round 3 fixes: a confirmed new booking number replaces the old one and a pause keeps it; STOP then a page "off" (or a change of owner): START does not switch requests back on; a venue's "Stop, we only have space at 9" is not a STOP. Round 2 fixes: a venue that changes hands stops getting requests until the new owner switches them on, and the old number proves nothing; a claim code twice changes rows once; B08's 12-month sweep keeps active people and opted-in venues; a late forget does not wipe someone who wrote again; a profile name with a link is not used; captions stored without numbers. Round 1 fixes: a venue's STOP is not undone by an ops pause; START keeps a pause; a claim on an already-claimed venue waits for staff and verifying it removes the old owner; keycode guesses limited; account deletion clears the gateway; a retried booking request is sent once and still confirms. |

| `test/order-and-crash.test.ts` | One person's messages keep their order when a job is retried, others do not wait, a STOP never waits and an earlier START retried or delivered later does not lift it, one sent later does; a unit whose save failed tells the agents once and keeps the delivery and cost rows of what it sent; a job handed back runs once, also after a crash; a stalled worker never closes a job it no longer holds; a number changed on the page is not written back, also when the new number sent STOP; a venue claim never lifts a STOP. |

| `test/off-holds.test.ts` | "WhatsApp off" holds: a job that can not be carried out is tried until it works, with longer waits and one alarm, also after a stop or a hand-over; nothing is sent meanwhile, also on a second try, after the quiet hours or by a second worker; it reaches people who came in only by a 1:1 plan; on again brings back what was there; a START older than the no does not lift it. |
| `test/no-table.test.ts` | Every way to say no, by how the person came in, by what fails (also WhatsApp itself, and a save), by what happens next (also START, two noes at one moment, on again for a venue), and two venues on one number (also START, before and after the page's off): 701 lines, none wrong. `NO_TABLE_OUT=<file>` writes the table. |
| `test/no-by-other-ways.test.ts` | A no given by STOP or by deleting the account: never dropped, one alarm that names nobody, kept when the deletion is taken back, and what the app says. |
| `test/two-venues.test.ts` | Two venues on one number: nothing goes while one's off still waits, the other's request goes after it, once, also after a restart; its open booking goes on; a venue that moved to another number. A page's off holds against a START or STOP that still waits; a STOP marks both venues; a venue keeps the number that is its owner's own when that account goes. |
| `test/forgotten.test.ts` | A number is forgotten: whose yes ends and what the proof says (account gone, 12 silent months, an account that stays); a START sent before it is not acted on, a STOP is; a deletion asked for twice. |
| `test/jobs-while-off.test.ts` | Every job that can be left for this worker, with WhatsApp never on and switched off after it was on: 27 lines. None is counted by the server's health check (its own SQL is read from the script), none is lost, every no holds on the day WhatsApp comes on. `JOBS_TABLE_OUT=<file>` writes the table. |
| `test/moved-open.test.ts` | A request that is open at a number the venue has left, against every no: while it waits and after it, also after a restart. Then the same in random orders, at noon and at the true time (`MOVED_SEEDS=1-42` runs 84 of them). A new owner after the old one's account went, an "on" while the off is being saved, the off beside staff's step. |
| `test/every-on.test.ts` | Every place that can turn a venue on or change why it is off, with the page's off before, in the middle and after (the list below); a page's yes against a STOP, whenever its job runs and the worker starts anew. |
| `test/random-order.test.ts` | 12 people, 7 words each in a random order from a fixed start, while the worker stands still, dies or fails, messages come late, WhatsApp is down or a save fails. The same for venues, one or two on a number and on a person's own, from three starts, each with the clock at noon and with the true time. `RANDOM_SEED=<n>` tries another order. |

### The 1:1 plan flow's tests (`test-offline/`, no Docker)

```bash
cd apps/api
pnpm exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts               # 16 tests, 9 more skipped without a database
PEOPLE_TEST_PG_URL=postgresql://postgres@127.0.0.1:54499/postgres \
  pnpm exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts             # 25 tests: the same SQL on a real Postgres
```

`PEOPLE_TEST_PG_URL` is any throwaway Postgres 16 (a local one in a scratch folder is enough: no Supabase, no
Docker). The test makes its own database, builds `whatsapp_state` and `whatsapp_agent_events` from the migration file
itself, applies `people.migration.sql` twice, and drops the database. Needs `pnpm --filter @tonightly/huddle-engine
--filter @tonightly/geo --filter @tonightly/contracts build` once (the API imports their built output).

| Test file | What it proves |
| --- | --- |
| `test-offline/people.test.ts` | Plans are written and read back equal; only the plan that changed is written; a worker rebuilt from the rows goes on (cutoff, then lock); the rows hold no number, no message text; an aged-out plan is deleted. Book is one outbox row with the place, time and head count, and nothing about a venue, written with the unit's save (a failed unit leaves none); a Book on WhatsApp sends nothing to anyone but the organiser. The `people_command` job: only the organiser's account acts (another account, a friend's account, a made-up id all get "unknown plan" and change nothing), cancel ends the plan, a second Book is refused. The switch: on locally, off with `WA_PEOPLE_FLOW=0` (a message that would start a plan gets the gateway's answer as before). |
| `test-offline/huddle-parity.test.ts` | The engine's own `decideSimple` and `k1Cutoff`/`k2LockAt`/`k3SuggestionsClose` against the 1:1 flow's copy on 2,000 random plans each: same winner, same reason, same times. |
| `test-offline/people-sql.test.ts` | With a real Postgres: the migration admits the new kind (twice) and still refuses an unknown one; plans written, read back equal, updated in place, deleted; a second worker loads and carries on; the hand-off row; the three routes (list shows counts and the join link but no hash, number or name; a friend's account, an account with no WhatsApp number and a stranger see nothing and get 404; one plan; a command is queued once with the right payload; a command for an ended plan is 409). |

The existing database tests of this module were **not run** for this change (they need the local Supabase stack
and Docker, which the cloud session does not have). What they could notice: `runtime.ts` now also loads and writes
`peopleSession` rows (a read of `whatsapp_state`, and writes only when a plan changed), and the gateway the worker
builds is a `PeopleGateway` (which hands everything that is not a plan message to the old gateway unchanged).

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
5. **A venue's STOP is undone only by the venue** (START from that number); a claim or booking-number code does not lift it, staff cannot,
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
18. **The 1:1 plan flow is on in local and test runs and off in staging and production** until `WA_PEOPLE_FLOW=1`:
    its consent words (C-WAC) are a draft for the advocate, not live (docs/legal/07).
19. **Plans are kept as one JSON row each in `whatsapp_state`** (kind `peopleSession`), written in the gateway's own
    transaction and under its lease, so the plans and the gateway never disagree after a crash. They hold hashes, never
    numbers, never message text, never a friend's name. B08's sweep does not know the kind; the flow deletes aged plans
    itself (a plan 12 months after it ends, the organiser's name after 30 days).
20. **"Book" is a hand-over, not a request.** One `book_requested` row in `whatsapp_agent_events`; the booking agent
    (B29) reads it, asks the organiser to approve (plan/01 6.4) and only then writes to a venue on the venue number.
    Nothing in this part can reach a venue: the flow gets a booking port, not a sender for the venue line.
21. **The app finds an organiser's plans through their linked number** (`whatsapp_contacts.user_id` or
    `whatsapp_member_links`), so only an account that turned on WhatsApp in Settings has any. A plan that is not yours
    is "not found", never "forbidden".
22. **One person's messages are handled in the order they came.** A message waits, without spending a try, while an
    earlier one from the same number waits for its retry (until that one is handled or fails for good). A STOP never
    waits; an earlier START still waiting is then dropped, so it cannot lift the later STOP (unless the person sent it after the STOP).
23. **Agent events are saved with their unit of work** (`AgentOutbox`), so a retry never writes them twice.
24. **A sent message's delivery and cost rows are saved with its send key**, not with the unit: a sent message cannot be
    taken back, so its cost counts even when the unit's save fails.
25. **A number changed in the table wins over the gateway's memory.** A save about the old number leaves the row alone;
    the waiting `venue_optin` command brings the gateway to the new one, as stopped when that number sent STOP.
26. **The person's last word is judged by when they sent it.** `whatsapp_optouts.since` is the time the latest STOP was sent.
    A START lifts it only if it was sent in the same second or later (`OptOutList.lift`); an older one delivered late is
    ignored without an answer. A STOP delivered late always stops, also behind a newer START: when in doubt we do not write.
27. **A job is finished or requeued only by the worker that still holds it** (`worker.ts`: running, and on the same try).
28. **A no in the app is asked for before every message to a person**, and before every new try (`person.ts`), so it does not
    wait for its job. It covers plain messages inside the 24 hours too. Two things still go: the answer to what the person
    wrote after their no, and the answer to STOP. If the setting can not be read, nothing is sent. Venue talk has its own opt-in.
29. **`contact_off` and `marketing_off` are never dropped** (`worker.ts`, `retryOff`): the wait doubles up to an hour, one alarm
    per person while it lasts (audit log `whatsapp_off_failing`, and the server's health check counts it as failed).
30. **A yes or a no in a chat shows in the account whose number it is**, linked or not. A yes the person sent before their no
    in the app is not copied: the no stands, and the gateway's yes is taken back.
31. **A no holds however it is given** (`waits.ts`, `test/no-table.test.ts`). Before every message the sender also asks
    for a no that is not carried out yet: a STOP that came in, an account that is gone, a venue off on its page. The
    webhook marks the job of a message that asks to stop (`stop`: the sender's hash, `stopAt`: when it was sent), so
    the STOP still holds when its words are cleared after 2 days.
32. **None of these jobs is dropped:** a STOP, `contact_off`, `marketing_off`, `venue_optin`, `forget`, `forget_hash`,
    `forget_number`. One alarm for each person or venue, and one for all gone accounts together. No number is in it.
33. **Asking to delete the account is a no to WhatsApp** (`consents/deletion.ts`). It is saved as one, so WhatsApp stays
    off if the person keeps the account, until they say yes again in the app or send START. Before an account goes, the
    nightly sweep queues `forget_number` with the account's own hash of the number; this worker finds the number by it.
    A new start on that number begins with no yes. A venue's booking number is kept for the venue.
34. **The list of consents and `GET /me/whatsapp` say the same** (`held.ts`): a stored no is off; a STOP is off until
    START, whatever the app said since; with no stored answer, a yes from a chat is on while messages go by it.
35. **With WhatsApp off, nothing waits where the health check looks** (`enqueue.ts`, `rest.ts`). Where nobody was ever on
    WhatsApp, a no in the app leaves no job: the saved answer is what counts. Where somebody was, the job stays, and the
    API puts it to rest (due in the year 2100, tries given back), at its start and once a minute while `WA_ENABLED` is not 1.
    This worker wakes them, oldest first, and so does the API while `WA_ENABLED` is 1. A job at rest is still a no that waits, so it holds.
36. **Two venues can share a number.** A page's off is that venue's alone; a STOP is the number's. While the off of one
    still waits, the sender answers `later` for the number: a request goes back in the queue, other words wait with the
    booking, and both go after it. When all venues on the number are off, nothing goes.
37. **A yes ends with the number only if no account that stays has it.** 12 silent months are no answer: the account keeps its
    yes and its link. The proof says why a yes ended: `account-deleted-v1`, `silent-12-months-v1` or `number-removed-v1`.
38. **What was sent before a number was forgotten is not acted on,** but for a STOP, which counts and gets no answer. Each
    account that goes has its own forgetting, also when two in a row had the same number.
39. **Each request to delete the account is a new no.** A START is weighed by the last one.
40. **What a page said comes before what the venue wrote** (`jobs.ts`, `pageFirst`): before a message from a number is read,
    every page's off, change of owner or page's on for a venue on it is carried out. So a START never undoes the page, and a
    STOP also stops a venue that its page had just switched on.
41. **The save has the last look** (`persist.ts`, `venue`). An off by the page or a change of owner that is in the row when the
    gateway saves stands, also one it never heard of: no yes and no STOP is written over it. Only a code that still says yes
    undoes it. A page's off takes the yes from every code of the venue (`whatsapp_claim_codes.booking_optin`), also of a venue
    that has no row yet. The page's off and the save lock the codes first, then the claim, then the row (`waits.ts`,
    `holdCodes`). Staff's step for a claim takes the row before the codes, so the database may end one of the two when they
    meet: the page's off is then tried again by itself. A page's "on" that was said while its off is being saved stays, too.
42. **A number kept for a venue after its account went is forgotten when the last venue on it goes off on its page** (`jobs.ts`,
    `forgetVenueNumber`), unless an account has it, or somebody has written by it since and said yes.
    After a STOP the number stays, like any number that wrote to us itself.
43. **A venue's no ends its open requests, whatever number they were sent to** (`services/whatsapp/src/flows/venue.ts`,
    `closeOpen`). A venue may have moved to another number since. No reminder and no closing words go any more, nor what was
    held back, also after a START. A STOP from a number the venue has left ends what is open there; the venue stays on at its
    new number. While a no still waits, nothing goes for that venue to the old number either (`runtime.ts`, `venuesOn`;
    `waits.ts`, `stopWaitsElsewhere`). The sender says whose request a message is about (`SendOptions.venueId`), so the move of
    one venue does not hold another one on the number. That holds also when the worker has started anew and the venue writes to us before the page's off
    is carried out (`jobs.ts`, `pageFirst`), and for a STOP from the number the venue is moving to while the code from there
    waits for another try: the page says "stopped" at once (`waits.ts`, `stoppedWhileMoving`). Such a STOP counts until the
    move is carried out, the page says something new, or the code runs out (7 days); a pause by staff changes nothing about it. The
    answer to what comes from the old number is no booking message for a venue that has moved and is off. A yes on the page for
    a proven number ends the codes for other numbers that still wait (`routes.ts`, `putVenueWhatsapp`; `persist.ts`). Without a no, an open request goes on at
    the number it was sent to. One that was never sent goes to the number the venue has when it is sent (`sendQueued`); one that
    went out and was not saved stays with the number that has it (`sendRequestTemplate`).
44. **A new owner is a change of owner also when the old owner's account is gone** (`adapters.ts`, `verifyClaim`): it counts
    that somebody else had the venue before. The console's own step in SQL does not do this yet (row in `docs/OPEN-ITEMS.md`).

## Every place that can turn a venue on, or change why it is off

"Off" is the page's off. "Before", "in the middle" (the work is done and not saved yet) and "after" are about when it is
said. Each line has its tests in `test/every-on.test.ts`, under the number given. The last test there fails when the code
gets a place that is not in this list.

| No. | Place | What it writes | Off before it | Off in the middle | Off after it | Test |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | A code from the venue's number, the first time: `gateway.ts` `onClaim`, `adapters.ts` `verifyByWhatsapp` | on | A code from before the off is gone. A new code after it is a new yes: on | The off stands, also with no row yet | Off | 1 |
| 2 | The same code again within the hour, or after a save that failed | on | The code says yes no more: off | Off | Off | 2 |
| 3 | START after the venue's own STOP: `flows/venue.ts` `handleVenueMessage` | on | The off is carried out first: off | Off | Off | 3 |
| 4 | The worker carries out the row: job `venue_optin`, `jobs.ts` `followPage` | on | The row is read inside the unit: off | Off | Off | 4 |
| 5 | The same, because the venue writes before the job has run: `jobs.ts` `pageFirst` | on | Off | Off | Off | 5 |
| 6 | The page's "on": `routes.ts` `putVenueWhatsapp` | on | A new yes by the owner: on | One row, one after the other: the last one counts | Off | 6 |
| 7 | Staff write down a yes by phone or email: `routes.ts` `staffRecordVenueOptIn` | on | A new yes by the venue: on. Never after its STOP | As 6 | Off | 6 |
| 8 | Staff pause and resume: `routes.ts` `staffPauseVenueWhatsapp`, `gateway.ts` `setVenueStatus` | the pause only | Resuming turns nothing on: off | Off | Off | 6 |
| 9 | STOP to either number, a tap on "Stop", or a STOP whose words are gone: `flows/venue.ts` `venueStop`, `stopVenues` | off, "stop" | The page's word stays | It stays | It takes the place of "stop" | 7 |
| 10 | A code from a number that sent STOP: `flows/venue.ts` `registerStoppedVenue` | off, "stop" | The code is gone: the page's word stays. A new code after it: "stop", and a START turns it on | It stays | It takes the place of "stop" | 8 |
| 11 | The page's "on" for a number that sent STOP: `jobs.ts` `followPage` | off, "stop" | It stays | It stays | It takes the place of "stop" | 8 |
| 12 | The page's off: `routes.ts` `deleteVenueWhatsapp`, `flows/venue.ts` `venueOptOut` | off, "page" | It is the off itself | - | - | all |
| 13 | A change of owner: `adapters.ts` `verifyClaim` | off, "handover" | "handover", which only the page undoes too | One row, one after the other | "page" | 9 |
| 14 | The gateway's save, through which 1 to 5 and 8 to 11 go: `persist.ts` `venue` | what they say | Stands | Stands | Stands | 1 to 9 |

A change of owner in the middle of 1, 2, 3, 4 and 9 holds in the same way (tests 7 and 9). These write no venue's state in the
app: the start of the worker (it reads the rows), the nightly sweep (it deletes rows that were off for 7 years), the stand-alone
server and demo of `services/whatsapp` (no page, no database), and the made-up data for tests.
