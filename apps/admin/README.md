# Admin console (`apps/admin`, B21)

The tool the curator, moderators, ops and the founder use to keep the hub true: the verification
queue and every screen X1–X11 in `docs/product/11`. Next.js 16, port 5186, never on the public web host.

## Hand-over (30 Nov 2026, branch `oracle/tonightly-admin`)

**Done**

- Screens: Today, X1 verification queue (with daily spot checks), X2 places (field sources, history,
  corrections, merge and split, hide), X3 events and the recurring table, X4 claims, X5 moderation and
  appeals, X6 takedowns with the 24-hour clock, X7 agents (runs, audit trail, pause switches), X8 bookings
  desk, X9 data quality by area, X10 cost and breakers, X11 sources (risk, reliability, opt-outs, the
  review-text and vendor switches per market, the kill switch). Plus the activity log and staff roles.
- Staff sign-in: work email, one-time link or code (Supabase Auth), then the staff role check on every
  page and action. A member, or a suspended staff account, is refused. Optional second factor (TOTP).
  The founder adds people on `/staff` by work email and first name (`staff.add`): that makes the account
  and gives the role, and sends nothing. Sign-in itself never makes an account. Someone else's old
  account at the sign-in service with that address loses its password and sessions.
- Every write is a staff action in `supabase/migrations/20261202170000_b21_01_admin_actions.sql`: the
  database checks the role again, locks the row, checks its state and writes one `audit_log` row
  (`admin.<area>.<verb>`) in the same transaction. The console has no service key and writes no table.
- Tests: 21 unit, 99 database (each file rolled back), 13 browser (F-11 and the 60-items check).
  B08's own suite shows no new failures with this migration (`scripts/b08-suite.sh`: 1,024 coverage
  checks with it, 1,008 without; every other file identical).
- Reviews (three rounds, the cap for a large workstream): round 1 found 1 blocker and 8 majors,
  round 2 0 and 6, round 3 0 and 4 (one a regression from a round 2 fix). A last check of the round 3
  fixes found 2 gaps (raw facts reloaded onto a removed place; merge chains longer than one hop), now
  closed. Everything has a test in `test/db/review-fixes.test.ts`; most minors fixed (see "Open").
- **Touches two B08 objects, for the integrator to review at merge:** it redefines `private.is_staff`
  (same name, arguments and grants: every staff policy now also needs an active account and, for any
  token from a sign-in, which carries `iss`, the second factor `aal2`, unless app_config
  `admin.require_aal2` is false on a local stack), and adds guard triggers on `places`, `events` and
  the tables that hang off them (`place_sources`, `place_photos`, `place_ratings_external`,
  `place_review_excerpts`, `place_field_values`, `event_sources`): a removed listing keeps its status
  and listing fields, and gains no new outside content, whatever loaders, jobs or reports do (only the
  staff actions pass it).

**Measured.** A curator cleared 60 fixture items from the keyboard in 41 s of console time (median
0.6 s, worst 2.6 s an item), so an hour for 60 leaves almost the whole minute per item for reading.

**Stubbed, or waiting for others**

- `packages/contracts` is not on `main` yet. The contract is `src/contract/admin.ts`, written to the
  shape in plan/01; it should move to `packages/contracts/admin` unchanged (B09).
- With `ADMIN_API_URL` set, the API runs every staff action (`POST /admin/actions/{name}`,
  `apps/api/src/modules/admin`), Trending included. Without it, on a developer machine only, a local
  stand-in (`src/server/api/local.ts`) does the same: it checks the token, takes the staff ID from it and
  runs the same database function. It is refused in production. A new action goes in the contract here and
  in the API's copy; a parity test fails if one is missing.
- Replies to takedown requesters: the contact is sealed, so the API must send them (B09 with B24).
  Until then the founder replies from the team inbox and marks it sent.

**Asks for other owners (one line each)**

1. Integrator, `supabase/config.jsonc`: add `http://127.0.0.1:5186` to `auth.additional_redirect_urls`,
   and an email template that shows `{{ .Token }}` (to type the code) or links to
   `<admin>/sign-in/link?token_hash={{ .TokenHash }}&type=email`. Today the local template sends only
   a link to the auth server, so locally staff sign in through `/sign-in/link` (the browser tests do).
2. Integrator: for two-factor in staging and production, turn on `auth.mfa.totp` and set
   `ADMIN_REQUIRE_MFA=true` (default in production). Enrolling a factor is not built here (founder step).
3. B34/B35: deploy behind the access gateway (single sign-on with two-factor) and set
   `ADMIN_GATEWAY_HEADER`, `ADMIN_GATEWAY_JWKS_URL`, `ADMIN_GATEWAY_AUDIENCE` (and the issuer). In
   production the console verifies the gateway's signed token on every request and refuses without it.
   Never set app_config `admin.require_aal2` = false outside local stacks (`scripts/db-apply.sh` sets it
   locally because TOTP is off there).
4. Done (the API serves every action). `POST /admin/actions/{name}` per the contract, refusing tokens without `aal2` (outside local
   runs) and of suspended accounts. The API's own tokens (issuer `tonightly-api`) carry no `aal`, so
   they get no staff access at all; staff use Supabase Auth sessions with the second factor. B09's
   `Db.asUser` sets claims without `iss`, which `is_staff` treats as a database-internal session: add
   `iss: "tonightly-api"` there so its reads get the same check.
5. Integrator: this branch redefines B08's `private.is_staff` (see Done). Staging and production must
   turn TOTP on before staff can read anything (every real token then needs `aal2`). `users.email` is
   readable under B08's staff policy on `users` (the console never reads it).
6. B26/B28 and the integrator: one queue. The console works `verification_queue` + `candidates`
   (plan/02). B02's `discovery_queue` is not shown; B26 should write each item it queues into
   `candidates` and `verification_queue` with the shapes in `src/lib/queue.ts`.

## Data quality by area and the hand check (ps2011, plan/19 row 2.11)

- `/quality` shows ten rows per city: the nine launch areas, then "Rest of the Nairobi box" (places in
  open-data wards, or with no area inside the city box). Per row: live, going out, Everyday, hours,
  phone or website, photos, categories, events in the next 14 days, freshness, and items past their
  maximum age (events once started; Takes and photos after 90 days). Tables by category (Everyday
  apart) and by source follow. An area with no places shows zeros and "none".
- The hand check draws 100 live going-out places spread equally across the ten rows; a short area
  gives its share to the others; fewer in all draws them all and says so. Staff record four yes/no
  answers per place; a place passes only when all four are yes. The mark is 9 in 10, per area and
  overall, "provisional" while any is unchecked. One in five (20 of 100), spread across areas, is
  marked for the founder. A new draw adds a run; earlier runs keep their answers.
- SQL: `supabase/migrations/20261209110000_ps2011_01_data_quality.sql` (views, `hand_check_runs`,
  `hand_check_items`, `private.admin_hand_check_draw` and `_record`). Hand-check answers never go in
  `spot_checks`, so they cannot move the source breaker. The draw rule is mirrored in
  `src/lib/handcheck.ts` (`allocate`); keep the two in step.

## Data quality by source (pu2, plan/19 row U2)

- `/quality/sources` (linked from `/quality`, the nav and `/sources`) has one row per source: state
  (on, paused, opted out, human-only, or "not set up yet" for a plan/19 2.14 source with no row), last
  data received, last run recorded, freshness, rows stored, and the kill switch. Below it, coverage by
  the same ten area rows as `/quality`: live places for a places source, live events for an events
  source, items with trend counts in the last 7 days for a trends source. "none" means zero.
- The switch is the existing `source.update` form on `/sources` (same actions, same rights): anyone on
  the hub may pause, only the founder turns a source back on, a reason is required. There is no second
  switch. Opt-out changes stay on `/sources`.
- Freshness: places sources are stale after 8 days, events after 36 hours, trend counts after 3 hours,
  by the newest row the source stored. "never" when nothing was stored. A paused or opted-out source
  says paused or opted out, not stale. Sources that are not one of the 2.14 jobs (open datasets, our
  own checks) have no limit and are listed apart. The list of 2.14 sources and their keys is
  `src/lib/sourcequality.ts` (`KNOWN_SOURCES`); a key with no row yet shows as not set up, and this page
  never inserts or renames a source.
- "Last data received" is the newest row the source stored in any table that records a source (field
  values, source links, outside IDs, ratings, excerpts, photos, event sightings, buzz counts, venue
  changes, candidates, and the trend tables of the Instagram and TikTok jobs where they exist). "Last
  run recorded" is the newest `discovery_runs` row. The scraper jobs keep their own run record in a file
  on the server, which the console cannot read; for a true last run a job must write a `discovery_runs`
  row (`source_id`, `started_at`, and `finished_at` when it ends, plus its counts) for each run.
- SQL: `supabase/migrations/20261224020500_pu2_01_source_quality.sql` (`admin_source_quality`,
  `admin_source_quality_areas`, helper `private.source_quality_extra`). Same readers as the by-area
  views: curator, ops and founder, with the second factor. The migration ends with a list of the read
  paths that honour a paused source (events and places included). A place the switch hid stays readable
  to the approved members of a plan that already chose it (the winning pitch or a live booking).
  It stays off the map, search and other plans' bookings. Before a plan has a winner, its members see the
  place as no longer listed. Nothing puts a listing live while its sources are all off, a decision to hide
  it made meanwhile stands, and two switches made at once run one after the other. An event with no live source left is hidden too
  (`listing_status`), and both are applied to sources already switched off when the migration runs.
  Tests: `test/unit/sourcequality.test.tsx`, `test/db/sourcequality.test.ts`.

## Weekly summary of the test groups (pt5a)

- `/weekly` (ops and founder) shows one week, Monday to Sunday on Nairobi's clock, and gives it as a
  Markdown file. It is sent to nobody.
- The API counts it (`GET /admin/weekly-summary`, `apps/api/src/modules/weekly`), so it needs
  `ADMIN_API_URL`, and on the API's side `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY`. There is no local
  stand-in.
- The tables are counts only, from the plan, vote, guest and booking tables: no id, name, number,
  message or place leaves the database for them. 1 to 4 reads "fewer than 5"; "held back" hides a second number so that a small
  one cannot be worked out from a total.
- Feedback by screen (pt5) is not a count: it holds the testers' own words, with the day, mood and app
  version, on the page and in the file. The page also shows the pictures they added (the first 100 of
  the week). No name or id is with it, but the words can say who wrote them, so treat the file as private.

## Open (minor, not fixed)

- Splitting an automatic merge (B02's or a loader's) restores the hidden record only; there is no
  audit detail to move IDs back, and "never merge this pair again" is not recorded anywhere B02 reads.
- The local email template sends a link to the auth server, not a code (ask 1).
- Every bulk load that touches a removed place writes one `places_history` row holding the stripped
  row (name, category, location only). Harmless; B01/B27 can skip removed rows in their upserts.
- Two-factor enrolment is not built (founder step with the auth provider's tools).
- An opt-out by social handle reaches `source_optouts` only: B02's `discovery_optouts` has no handle
  kind (ask for B02/B26).
- "Platform requests" (Google, Meta, a ticketer) have no marker in `takedown_requests`; staff escalate
  them, which makes them the founder's.

## Run it

```bash
pnpm install                                   # from the repo root
pnpm --filter @tonightly/admin db:apply        # this branch's migration on the shared local database
pnpm --filter @tonightly/admin seed            # made-up staff, sources, 70 queue items, takedowns…
pnpm --filter @tonightly/admin dev             # http://127.0.0.1:5186
```

`.env.local` (copy `.env.example`): the local API URL and anon key from `pnpm exec supabase status`,
and `ADMIN_LOCAL_DB_URL` for the stand-in. Sign in as `rehema@staff.tonightly.test` (curator),
`tom@…` (moderator), `wairimu@…` (ops) or `jabari@…` (founder); the email arrives in the local inbox
at http://127.0.0.1:54424. `amani@staff.tonightly.test` has no staff role and is refused.

| Command | What it does |
| --- | --- |
| `pnpm test` | Unit tests (no database) |
| `pnpm test:db` | Every staff action against the local database, inside one rolled-back transaction per file |
| `pnpm e2e` | Re-seeds, then F-11 and the 60-items check in Chromium against port 5186 |
| `pnpm shots` | Screenshots of every screen, dark and light (`SHOTS_DIR` or `./shots`) |
| `pnpm seed -- --remove` | Takes the demo rows out (listings with append-only history are set to removed) |
| `pnpm db:unapply` | Takes this migration back off the shared database (other sessions then see plain B08) |
| `bash scripts/b08-suite.sh` | B08's pgTAP suite with and without this migration, each file rolled back; prints new failures |

The shared database is never reset by these scripts. Staff actions taken in the preview leave
`audit_log` rows behind: they are append-only by design.

## How it is built

| Part | Where |
| --- | --- |
| Screens (App Router, server components) | `app/(console)/*` |
| Roles per screen | `src/lib/roles.ts` (follows B08's read policies) |
| Reads, as the staff member under row-level security, columns named | `src/server/data.ts`, `src/lib/columns.ts` |
| Staff actions: one door, checked three times (screen, API, database) | `src/server/actions.ts` → `src/server/api/` → `private.admin_*` |
| Contract | `src/contract/admin.ts` |
| Sign-in, session cookie (httpOnly, SameSite=Strict, 12 h), renewal | `app/sign-in/*`, `src/server/session*.ts`, `proxy.ts` |
| Queue workbench and keys | `src/components/QueueBench.tsx`, `src/lib/queue.ts` |

Queue keys: `a` approve, `e` edit (then Ctrl+Enter), `m` merge, `r` reject (`1`–`8` pick a reason),
`h` hold, `t` take, `j`/`k` next and previous, `Esc` cancel.

### Who can do what (the database enforces it)

| Action | curator | moderator | ops | founder |
| --- | --- | --- | --- | --- |
| Queue, spot checks, places, merges, events, series, claims, takedowns, opt-outs, pause a source | ✓ | | ✓ | ✓ |
| Reports and appeals (a second moderator judges an appeal) | | ✓ | | ✓ |
| Weekly summary of the test groups | | | ✓ | ✓ |
| Pause switches, bookings desk | | | ✓ | ✓ |
| Lift the pause on everything, reject a legal notice, turn a source back on, market switches, kill switch, cost caps, staff roles, suspend a staff account | | | | ✓ |

### Candidate shape (for the writers: B26, B28, user reports)

`candidates.fields` holds the fields in `FIELD_ORDER` (`src/lib/queue.ts`): events need `title`,
`category`, `starts_at` and a venue (`place_id`, `venue_text` or `lat`/`lng`); places need `name`,
`category`, `lat`, `lng`; venue changes need `place_id` and `type`. `candidates.evidence` is
`{ text, url, poster_url, organiser_contact, fields: { <field>: { quote } } }`; the quotes are
highlighted in the source text. Publishing writes the source's values as that source's (so a purge
reaches them) and the curator's edits as our own checks.

### Decisions made here (without asking)

- Publishing a human-checked event labels it Verified (plan/03 section 10.3).
- A merge hides the duplicate (never deletes it), moves its outside IDs and copies its current values
  as losers; the split puts all of that back. A later bulk reload that re-sends the duplicate's outside
  ID can move it back: B27/B01 loaders should check `merges` before re-linking.
- Hold decides the item and marks the candidate `held`; the 7-day drop is the retention sweep's. When
  a second source lifts it, the writer (B26) queues a new item. "Ask the organiser" copies a message;
  nothing is sent from the console.
- Takedowns follow merges (a merged-away record brings in the record it was merged into); a split
  waits until the takedown is decided; nothing merges with or publishes onto a removed or held listing.
  A removed place keeps its outside IDs as links, so the next bulk load finds it and the guard leaves
  it removed. Hiding an escalated request keeps it escalated.
- Takedowns: hide first; remove is final (outside values, ratings, photos, sightings, the poster and
  the embedding go; our own checks stay; nobody but the founder can bring it back); reject or correct
  shows again what the request hid. Remove needs a choice, a yes and a reason. A wrong listing is swapped by
  unticking it and ticking the right one: it is shown again as it was, the right one is hidden, and the
  request stays open. Legal notices, platform and whole-source requests: others may hide
  and escalate, only the founder closes them or takes a hidden listing off them. Opt-outs go on `source_optouts` and B02's
  `discovery_optouts`.
- The desk confirms one table per Plan, only at the time the organiser asked for (another time, even
  inside the window, is the organiser's tap, plan/03 8.5), never while another attempt of the Plan is
  open, and never past the hard stop. A question for the organiser is stored on the booking event they can read.
- An item another staff member took in the last 30 minutes is theirs; "next" skips it. An escalated
  takedown is the founder's to close.
- The bookings desk sends nothing; the worker tells the Plan on the state change (B29 to review).
- The source breaker trips automatically when a spot check pushes a source past 3% wrong in 7 days
  (at least 20 samples); any curator, ops or the founder may reset it.
