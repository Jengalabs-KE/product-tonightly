# apps/api: the Plansy API and worker (B09)

One service for every write that carries a rule, sign-in, and the worker that runs jobs and timers.
Apps read simple data straight from Postgres under row-level security; anything with a rule goes
through here (plan/01 section 1). Routes and shapes: `packages/contracts`.

## Run it

```bash
pnpm db:start                                   # the shared local Supabase stack (127.0.0.1:54421-54424)
pnpm --filter @tonightly/api dev                # API on http://127.0.0.1:5185
pnpm --filter @tonightly/api dev:worker         # the worker (jobs, timers, nightly sweep)
pnpm --filter @tonightly/api test               # builds its own test database first (about 10 s), then 104 tests
bash apps/api/scripts/test-db.sh                # just rebuild the test database
pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test   # pgTAP, incl. 015
```

Locally the mock SMS provider prints the sign-in code in the API log (fake numbers +254 000 ... only).
Settings: `apps/api/.env.example`. Nothing is needed for local runs.

**Tests use their own database.** Several workstreams share one local stack and may run
`supabase db reset` at any time, so the tests build `tonightly_api_test` on the same Postgres server:
the Supabase-managed schemas are copied from `postgres` and every migration is applied in order.
`TEST_DB_REUSE=1` skips the rebuild.

## How it is built

| Part | Where | Notes |
| --- | --- | --- |
| Route binder | `src/lib/http.ts` | Mounts every contract route: checks who is calling, applies the rate limit, validates params, query and body, runs the handler, and **drops every field the contract does not name** before the response leaves. |
| Database roles | `src/lib/db.ts` | Every query runs in a short transaction with an explicit role: `service(actor)` as the service key for rule-carrying writes (the actor goes to history and audit rows); `asUser(id)` as the signed-in person **under row-level security** for reads of people's data; `asAnon` for visitors. Private needs, votes and hidden pitchers are read as the caller, so the database's own policies stand behind the API. |
| Sign-in | `src/modules/auth` | Phone code run by the API (6 digits, 5 minutes, 5 tries, a new code replaces the old, 30 s between codes, 5 an hour and 10 a day per number, 10 an hour per device, 30 an hour per IP, 15 checks an hour per number). Codes are stored as HMACs. Numbers are sealed with B08's Vault key (`private.set_user_phone`), matched by keyed hash, and **never stored in auth.users**. Google and Apple ID tokens checked with the providers' keys (`jose`), Apple with the hashed nonce. Web guests: a first name and a code; a guest who signs in from the app becomes a full account. |
| Sessions | `src/modules/auth/sessions.ts` | Access tokens (15 min) signed with the project's JWT secret and role `authenticated`, so the same token works for PostgREST and Realtime (checked: PostgREST accepts them). Refresh tokens are single-use and rotate; an old one used again after 10 s ends the session. The API checks the session on every call, so signing out works at once. Guests: the life of their latest Plan plus 7 days. |
| Staff | `src/lib/http.ts`, `modules/auth/routes.ts` | Staff routes need a `staff_roles` row (and, if `STAFF_GATEWAY_SECRET` is set, the gateway's header). Only the founder grants or removes roles; there is always one founder. Every change is in `audit_log`. |
| Plans | `src/modules/plans` | Create (deadline by the engine's rule unless the organiser sets one, timers, the 2020 opening message), share link and preview, join (approval, link off, 40 people, blocks), invites, leave and hand-over, in/maybe/out, time answers and best bands, private needs (owner only), cancel. |
| The engine | `src/modules/plans/engine.ts` | Loads a Plan with everyone's limits for `@tonightly/huddle-engine` (service key, server only), with opening hours in the city's time and travel from `@tonightly/geo`. `publicResult` keeps group-level parts only; flags the group can read say a personal need only as its effect ("doesn't fit everyone's needs"). |
| Lock | `src/modules/plans/lock.ts` | Deadline and nudge timers carry `plans.state_version`; a stale timer does nothing. At the deadline: lock with quorum, extend once by 30 min without, then lock asking the organiser to confirm (`confirmResult`). After any vote, withdrawn pitch or "can't make it" a lock check is queued: everyone voted on everything locks at once. The organiser can lock early with quorum, pick the other place after a coin flip (`pickOtherWinner`, from the stored result), or open a locked Plan again (`reopenPlan`, which clears the votes), for example when nothing could win. Fairness credits are not moved yet (V1). |
| Pitches and votes | `src/modules/pitches`, `src/modules/votes` | Pitch limit, de-dup and pool cap from the engine, a private warning for the pitcher only. One Love per Plan (a newer Love turns the older into In). Totals only, unless open voting is on. |
| Live totals | migration `b09_01` | Triggers broadcast vote totals and status on the private Realtime topic `plan:<id>`; only approved members may listen; the payload never names a voter. |
| Approvals | `src/modules/approvals` | `POST /approvals` records the organiser's or payer's tap with the database's hash of exactly what they saw. `useApproval` (`gate.ts`) is the tool gate for B28/B29: same details or refused, once, and every refusal is logged. |
| Worker | `src/worker` | Postgres job queue (`jobs`, claimed with `FOR UPDATE SKIP LOCKED`, retries with backoff, dead-worker release, dedupe), `job_timers` sweep (only kinds with a handler), schedules: retention sweep 03:00 Nairobi, overdue promises 07:00, file deletions every 15 min, sign-in clean-up hourly, queue clean-up daily. Heartbeats feed `/health`. |
| Module folders for others | `src/modules/{whatsapp,ask,bookings,takes,parties,submissions,privacy}` | Empty, each with a README for B22, B28, B29, B30, B31 and B37. They add handlers in `src/app.ts` (the route table) through B09's owner. |

## Tests (104, plus 35 pgTAP checks in `supabase/tests/015_b09_api_test.sql`)

| File | What it proves |
| --- | --- |
| `test/integration/plan-flow.test.ts` | A whole Plan against the real database: create, a web guest joins by link with an SMS code, answers, needs, pitches, votes, the deadline passes, the worker locks with the engine; also all-voted lock, extension then confirm, early lock. |
| `test/auth/sign-in.test.ts` | Sign-in with the mock SMS provider and every limit in plan/01 6.1, encryption at rest, refresh rotation and reuse, sign-out, guests, Google and Apple, staff roles and the gateway. |
| `test/privacy/no-leak.test.ts` | No endpoint returns another member's private needs or vote: every read, for a member and a guest, before and after the lock; Realtime and stored results too; responses carry only contract fields. |
| `test/contract/*.test.ts` | Every endpoint called through the typed client, which checks each response against the contract; errors in the contract's shape. |
| `test/contract/plan-rules.test.ts` | Rules from the review rounds: removed members stay out, hand-over, invites, re-opening a Plan nothing could win, confirming and picking the other after a coin flip, events, stale pitches, chat paging. |
| `test/worker/worker.test.ts` | Queue, two workers, retries, stale jobs, the dedupe key never jamming the worker, schedules, stale timers, nudges, cancelled Plans, the data jobs. |
| `test/coverage.test.ts` | Every route has a handler and a test. |

The test setup (`test/global-setup.ts`) is safe by default: it never drops a test database that already exists. Three flags choose what happens. `TEST_DB_REUSE=1` uses the existing database as it is and builds nothing. `TEST_DB_REBUILD=1` drops and rebuilds it, which breaks the run of anyone else using the same database. `TEST_DB_FROM_TEMPLATE=1` is the CI mode: it builds a fresh copy of `postgres`. With no flag, a database that does not exist is built, and one that exists stops the run with a message naming both choices. A shared database (`tonightly_api_test`) is never rebuilt without asking the Plansy tests seat first.

## Decisions made here (for review)

1. **The API runs phone sign-in itself** instead of Supabase Auth's SMS hook: the limits in plan/01 6.1
   (per device, per IP, tries) need it, phone numbers stay out of `auth.users`, and the shared local
   stack's Auth config (B08's folder) did not need to change. `auth.users` holds only the account ID.
2. **The API signs access tokens with the project's JWT secret.** Fine for the local stack and for a
   project on the legacy JWT secret. A project on the new asymmetric signing keys needs the API set up
   as a third-party issuer or the legacy secret kept: check before staging (STATUS.md, open items).
3. **Suggestions are anonymous by default** (docs/product/04 D13): new Plans start with "show who
   pitched" off, although B08's column default is on.
4. **Group-visible flags never name a personal need**, budgets included (see "The engine" above).
6. **Invites need the person's link to you:** they follow you, or are in a Crew with you. Following someone yourself, or sharing a Plan, is not enough. People the organiser removed can't rejoin by the link.
8. **The decision shows the group only place facts and vote counts.** Travel times, member-score averages and totals are kept out of `plan_results` (in a small group they give away a start point or a budget); the summary gives the travel time only for groups of 4 or more.
9. **Fairness credits are not moved yet** (V1 in plan/02), so a re-opened or re-picked Plan can never count twice.
10. **Codes go only to the countries in `SMS_COUNTRIES`** (Kenya), IPv6 callers count per /64 (and a /48 has a cap of its own), and company-wide hourly and daily caps stop codes to numbers with no account when reached; existing members are not held back by them.
11. **Live totals count every vote cast**, also by people who later said "can't make it", and their pitches stay listed: changing either at that moment would show the group how they voted. The engine leaves them out when it decides.
7. **A start point needs the location consent;** an area does not.
5. **No account linking by email** for Google and Apple: each is its own account until a person links them.
