# Status

## 30 Nov 2026: B18 consumer web app (on `oracle/tonightly-web`)

### Status

**Done on the branch, pending merge.** Three review rounds (the cap for this size): round 3 found no
blocker; its majors (all small) are fixed and checked. Not yet seen by the founder on a staging link,
so not "ready" in the plan/06 sense. Remaining minors are listed below.

### Done

- **Pages** (`apps/web/app/(consumer)/`, code in `apps/web/src/consumer/`), every component from
  `@tonightly/ui-web`, every API call through `@tonightly/contracts`:
  - Home (Ask bar, events tonight, collections, your plans), Ask results (our own listings, Tilly's
    pick first, Plan this / How to book / Save / Directions on every card, "Wrong or missing?"),
    Explore (search, kind and area chips, list or map), Events (tonight, weekend, week).
  - Place and event pages, server-rendered for search engines: canonical links, JSON-LD, share cards
    (`/cards/...`), hours and open now, trust labels and freshness, closed notices; sitemap and robots.
  - Sign-in with phone and code; Plans list and join by code; new plan with defaults; the plan home
    (time answers, private needs, pitch and vote by list or swipe with one Love, approve joiners, lock,
    Deciding, It's on, re-plan, the plan card, chat, leave, call off); Square up calculator (the
    payments package's maths, on the server; no money moves); Me (name, handle, 18+, theme, devices,
    sign out); privacy settings (audiences, consents, rights); a public "Privacy at a glance" page.
- **Tests**: 24 unit tests; 26 Playwright tests (`pnpm --filter @tonightly/web e2e`): F-2, F-3 and
  F-4 on desktop, F-2 and F-3 on a low-end Android profile (Galaxy S5 size, 4x slower CPU, 1.6 Mbit/s),
  no sideways scroll on a 360px phone on any public page, and page weight on a production build.
  F-4 plays three made-up people through a whole plan to It's on and Square up.
- **Page weight** (production, first load, compressed): JavaScript 241-256 KB, total 371-432 KB.
  Budget set at 270 KB / 450 KB. About 117 KB is React and Next.
- **Own test database**: `pnpm --filter @tonightly/web e2e:db` builds `tonightly_web_test` with
  `apps/api/scripts/test-db.sh` and maps the fixture places and events onto the real tables. The
  shared `postgres` database was not touched. API on 5187 and its worker against it; preview on 5180.
- Lint, types, unit tests and the production build are clean.

### Changed outside the two B18 folders (B18 owns the apps/web skeleton, plan/05 section 3)

`apps/web/package.json` (new deps: contracts, ui-web, geo, payments; dev: Playwright 1.65.1 to match
the installed browsers, fixtures, tsx), `pnpm-lock.yaml`, `apps/web/next.config.ts` (transpile list,
security headers and CSP), `app/layout.tsx` (kit styles, fonts, theme script, default share card),
`app/globals.css`, `app/not-found.tsx`, `vitest.config.ts`, `.gitignore`, `README.md`. B01's
`app/page.tsx` moved into `(consumer)`; B01's `PlacesExplorer` and `/api/places` are left, unused.

### Requests for other workstreams (one line each)

1. **Merge blocker, `services/payments` (B23):** `tsconfig.build.json` needs `"types": ["node"]`
   (Buffer); its build fails in a clean checkout, so turbo's `^build` for `@tonightly/web` fails. Same
   fix as `packages/geo` had.
2. **B09 route:** `GET /areas` (ids and names), and `areaName` on place cards. The web names areas from
   B11's shapes today, and can't offer a plan area or a private start area (screens 21 and 25) without ids.
3. **B09 route:** add `placeName` to event cards; the web looks each venue up.
4. **B09 route:** add `lastChecked` to place cards, so cards can show "Checked 2 days ago".
5. **B09 routes:** a place's ratings by source, Takes list and menu with allergens (F-3 tabs show
   honest empty states until then).
6. **B09 route:** `POST /reports` for "Report a problem" (C11); the web sheet says reports open soon.
7. **B37 routes:** download my data and delete my account, for the privacy page.
8. **B09:** hide 18+ listings from callers who have not said they are 18+ (F-2 step 6); the web can't.
9. **B09, before launch:** set the refresh token as an httpOnly cookie on the API host (path
   `/auth/refresh`, credentials CORS) so web sessions no longer keep it in localStorage.
10. **B09, before launch:** a server-to-server key or trusted forwarded IP for the web server's reads;
    today all server-rendered pages share one per-IP read limit (600 a minute). Reads are cached
    5 minutes and time ranges rounded to soften this.
11. **B10 (ui-web):** the `Icon` map ships all six Phosphor weights of every icon (~38 KB of web JS);
    import only regular, fill and bold. Plain chips (30px) and segmented options (34px) are under the
    40px tap target. The kit's tokens.css has no `--shadow-*` (the web loads `@tonightly/tokens` first).
    Swipe up means Maybe in the kit; docs/product/04 says Love.
12. **B09 (contracts):** a client path that doesn't bundle zod schemas (~41 KB of web JS).
13. **B19:** the plan share link the web shows is `/p/<linkCode>` (`planLinkPath` in
    `src/consumer/plan/words.ts`); merge B18 and B19 together so the link works.
14. **B08/B26 (data):** places closed for good are `listing_status = hidden`, so their pages 404; F-3
    says a closed venue keeps its page. Decide which; the web shows a "Closed for good" notice if served.
15. **B09 route:** a paged list of every live place id and name for the sitemap; today it is built
    from one search per kind and area (50 each), so busy areas are cut short.
16. **B09:** when the organiser sets a deadline, reset `extended` (today a change during the 30-minute
    extension adds 30 minutes; the web hides the control then); and when the time is confirmed, move a
    custom deadline that falls after the agreed start.
17. **B28:** Ask level 2 (live web search, "Searching the web..." row) and Tilly's picks in plans; the
    web hides the Tilly picks switch until then.

### Assumptions (made without asking)

1. Browser calls the API directly; session in localStorage with a cross-tab lock (request 9 replaces it).
2. Live vote totals by polling every 15 seconds while the page is open, not Realtime (lighter page).
3. Ask is level 1 only: our listings, parsed for kind, area, party size, day and budget.
4. Place photos are brand illustrations, labelled as stand-ins.
5. The CSP allows inline scripts (Next streams page data inline; nonces would make every page dynamic).
6. Booking: the web shows the venue's own WhatsApp or phone; nothing says Tilly books until B29.
7. Plan windows run 6am to 2am, at most 18 hours; an event before 6am belongs to the night before.

### Open minors (left after the last round, none blocks use)

- Prices can wrap between "KSh" and the amount on narrow cards (needs a non-breaking space in the
  shared money format).
- `?invite=1` and `?pitch=failed` stay in the plan URL after the notice has shown.
- Pitching from inside a plan searches places only; events are pitched from their own pages.
- A 15-second refresh that started before a vote can show the old vote for a moment, until the queued
  reload lands.
- Explore lists the nearest 48 places per filter with no "more" (the sitemap covers crawling).
- Plan page title says "Plan" on a not-found plan; share-card headlines use a system font, not
  Bricolage Grotesque; the map view loads about 550 KB of script when opened (MapLibre).
- Playwright does not yet cover: asking to join and being approved, keeping an unsaved time answer,
  re-opening a plan after a lock with no winner.

### Founder decisions waiting (new)

- **Vote totals in very small plans.** Members see live totals per pitch ("1 in · 1 pass"). In a plan
  of two, your own vote plus the total shows the other person's vote. Options: show totals only from
  three voters or after the lock (recommended), or keep them live and say so. Today they are live, and
  the privacy page says "vote totals, with no names next to votes".

### Founder said

- Nothing new from Nilay in this session (the work order came as written instructions).

### Review rounds

- **Round 1** (three Opus reviewers: security and privacy, flow correctness, design/accessibility/search):
  no blocker, 15 majors, all fixed: open redirect after sign-in (tab characters), no CSP, joiners stuck
  when approval was on, promises of unbuilt Tilly picks and booking, stale time answers and chat,
  events after midnight, sign-in dropping `?placeId`, reloads dropped after an action, one shared
  read limit for server pages (softened: cached, rounded ranges), F-4 not proving the lock, collection
  labels unreadable, focus ring invisible on night bands, phone tabs as buttons, privacy notice behind
  sign-in, no sitemap. Most minors fixed too.
- **Round 2** (three new Opus reviewers): security found no blocker or major (round 1 fixes held under
  20 redirect payloads and 13 malformed queries). Flows and design found 11 majors, all fixed:
  robots.txt not served from a route group (moved to `app/robots.ts`, share cards left open), an
  unsaved "different time" answer wiped by the refresh, the lock panel stuck on "Deciding" after
  re-opening, no deadline control (now on new plan and the plan home), the map credit under the phone
  tab bar, sideways scroll at 900-959px, hero text over the moon at mid widths, an event caption
  contradicting its freshness line, the privacy page promising a request route that doesn't exist yet,
  cropped event art. Minors fixed: closed-for-now places take no plans and publish no hours, event
  JSON-LD claims no stock and carries an image, no tab marked on other pages, named Love buttons,
  answered counts without pending joiners, chat closed on ended plans, a notice when the first pitch
  fails, the removed member sees "can't find that plan", events after midnight say Tonight, sign-out
  reloads so the device id renews, CSP follows the map style env.
- **Round 3** (two new Opus reviewers, the last round under the cap): flows and security found no
  blocker or major. Design found 3 majors, fixed and checked by hand: focus lost when the pitch sheet
  closed (now returns to "Pitch a spot"), "Suggest to plan" on closed places (one "takes plans" rule
  for every action), the hero moon touching the text at 1100-1140px (now from 1240px, measured clear).
  Minors fixed: Love buttons keep their visible words in their names, deadline choices name the day
  and are kept by label, the control hides during the extension, "Usual hours" for closed places,
  no "answered" count once the time is agreed, named search landmarks, no Sign in button on the sign-in
  page, shorter phone placeholder, map credit starts closed, nights run to 5am in every label, more
  precise specs (event freshness and tickets, kind and area, closed places, the deadline control).

## 30 Nov 2026: B09 API, worker and sign-in (on `oracle/tonightly-api`)

### Done

- `apps/api`: one module folder per domain, 73 routes in a typed contract (`packages/contracts`),
  served on 127.0.0.1:5185 (76 routes after the review rounds). Auth (phone code through a mock SMS provider, Google and Apple ID tokens,
  web guests, staff roles), you and your profile, sensitive profile (needs consent), consents, devices,
  Crews, Plans (create, share link, preview, join, invites, approvals, leave and hand-over, in/maybe/out,
  cancel), availability, private needs, pitches, votes, totals, lock with `@tonightly/huddle-engine`,
  results, plan chat, saves, follows, places and events reads, approvals (the tap) and the tool gate
  helper for B28/B29, health and version.
- The worker (second entry point): Postgres job queue, the `job_timers` sweep (deadlines, nudges,
  auto-lock), schedules for B08's nightly retention sweep (03:00 Nairobi), overdue promises (07:00),
  the file-deletion queue (every 15 min) and clean-ups. Heartbeats show in `/health`.
- Migration `20261130110000_b09_01_api.sql`: sign-in codes, sessions, identities, rate limits, jobs,
  schedules, worker heartbeats, `plans.state_version`, and live Plan totals on a private Realtime
  topic per Plan (members only; counts only).
- Module folders left empty with a README for B22 (whatsapp), B28 (ask), B29 (bookings), B30 (takes),
  B31 (parties, submissions) and B37 (privacy).
- Tests, all on the real local database (an isolated copy, see below): 104 API tests (whole Plan with a
  web guest to a deadline lock, plus all-voted, extension and early lock; sign-in with the mock SMS
  provider and every limit in plan/01 6.1; no endpoint returns another member's private needs or vote;
  every endpoint through the contract-checking client; the worker), 8 contract-package tests, and
  1,674 pgTAP checks (B08's plus 35 new in `015_b09_api_test.sql`). Lint and types clean.
- Checked over the wire on port 5185: sign-in with the mock SMS code, `/me`, `/health`; PostgREST
  accepts the API's access tokens and refuses a tampered one. Server and worker stopped after.

### How the tests run

Three other sessions (admin, ranking, warehouse) share the local stack and can reset it at any time,
so the API tests build their own database, `tonightly_api_test`, on the same Postgres server
(`apps/api/scripts/test-db.sh`, about 10 s): Supabase's managed schemas are copied from `postgres`,
then every migration is applied. pgTAP runs against it with
`supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`.
The shared `postgres` database was not touched.

### Open, for other workstreams

1. **Merge blocker, one line, `packages/geo` (B11's folder):** its build fails in a clean checkout
   (`tsconfig.build.json` has no Node types: `AbortSignal`, `setTimeout`). It still writes `dist/`, so
   the API runs, but Turborepo's `^build` for `@tonightly/api` fails. Fix: add `"types": ["node"]` to
   `packages/geo/tsconfig.build.json` (or `"lib": ["ES2022", "DOM"]`).
2. **Root `.env.example` (integrator):** point to `apps/api/.env.example` for the API's settings.
3. **B08 follow-up:** a signed-in user can still write `user_sensitive` straight through PostgREST
   without the `sensitive_profile` consent (the API checks it and the engine ignores a profile without
   a yes, but the table policy allows the write). A policy check needing the latest consent would close
   it; B08's tests 002 and 008 write the table as a user and would need the consent row first. Also:
   `plan_vote_totals` should leave out members who said "can't make it", as the API's totals now do.
4. **B12, B18, B19 (apps):** use `@tonightly/contracts` `createClient`; send `x-device-id`; refresh before
   `expiresAt`; use the same access token for PostgREST and Realtime (`supabase-js` `accessToken`
   option). Live totals: private channel `plan:<id>`, events `totals` and `status`.
5. **B28/B29:** create Tilly picks and booking sends through the API; the gate is
   `apps/api/src/modules/approvals/gate.ts`. Add booking timer kinds to `TIMER_JOBS` with handlers.
6. **Storage buckets** do not exist yet; the file-deletion job maps tables to `avatars`, `takes`,
   `voice-notes`, `place-photos` and `posters` and records "not_found" until they are made.
7. **Before staging:** check which JWT signing the managed project uses. The API signs with the
   project's JWT secret (legacy HS256); a project on asymmetric keys needs the API registered as a
   third-party issuer.
8. **Product, small:** the 2-hour auto-confirm of the time is applied at the nudge and at the lock, not
   on its own timer (job_timers has no kind for it).

### Assumptions (made without asking)

1. New Plans start with "show who pitched" off: docs/product/04 (D13) says suggestions are anonymous
   by default, although B08's column default is on.
2. Flags the whole Plan can read never name a personal need (diet, faith, allergy, age, "not
   tonight", budget): they say "doesn't fit everyone's needs". The pitcher's private warning keeps the
   detail; when nothing can win, the help line names the blocking limit in general terms, as the spec says.
3. Open voting cannot be turned on after anyone has voted (B08 open item 12), and is off for groups over 12.
4. Google and Apple accounts are not linked to an existing account by email.
5. Sessions: access tokens 15 minutes, members 60 days from the last refresh, guests their latest
   Plan's date plus 7 days. Refresh tokens are single-use; reuse after 10 seconds ends the session.
6. Money goes to the engine in major units (minor / 100), the same for prices and budgets.
7. Opening hours are read as `{"0": ["HH:MM-HH:MM"], ...}` with 0 = Monday in the city's time zone;
   anything else counts as unknown. An event that overlaps the Plan's window counts as open for it.
8. You can invite someone only if they follow you or are in a Crew with you; a start
   point needs the location consent; someone the organiser removed can't rejoin by the link.

### Founder decisions waiting (new)

- **How phone sign-in works (a change from plan/01 6.1, please confirm).** The plan says Supabase Auth
  sends codes through an SMS hook. B09 runs the code sign-in in the API instead and signs sessions
  with the project's JWT secret, so the limits per device and IP and the 5 tries are ours, phone
  numbers never sit in `auth.users`, and the shared stack's Auth settings did not change. The cost:
  sessions are the API's, not Supabase Auth's (the apps pass the API's token to `supabase-js`), and a
  managed project on the new signing keys needs the API set up as a token issuer. Options: keep this
  (recommended), or move to the Auth SMS hook (the limits per device would then need Auth's own).
- SMS provider and sender name (plan/00 accounts #12) and Google/Apple sign-in credentials (#15). Until
  then sign-in works with the mock provider only (fake numbers +254 000 ...).

### Review round 1 (three Opus reviewers: security and privacy, Plan and worker logic, scope and tests)

1 blocker and 10 majors, all fixed with a test that fails without the fix:

- Blocker: a crashed or failed job could collide with its waiting twin on the dedupe key, after which
  every worker pass failed and no deadline would fire. A twin now supersedes it.
- Majors: pitches withdrawn when their pitcher left after the lock (the winner vanished); a Plan where
  nothing could win was a dead end (now `reopenPlan`); events could never win (their time was checked
  against the whole window); no endpoint to confirm a lock without quorum or pick the other after a
  coin flip (now `confirmResult`, `pickOtherWinner`, and the tie message is in the result); anyone
  could pull a person into a Crew or Plan by following them; start points saved without the location
  consent; the per-IP sign-in limit could be skipped by signing in, and the proxy address could be
  faked; removed members could rejoin by the link; chat paging skipped messages written at the same
  moment (now pages by message ID); the budget flag showed the group that someone's cap was low; the
  privacy test never triggered a needs flag (now it does, and checks the warning and the group view).
- Minors also fixed: hand-over skips people who are out, a stale pitch by someone who is out gives way,
  withdrawing a pitch can complete the vote, a new deadline must be before the time and does not reset
  the extension, the time-zone offset is taken at local midnight, one set of vote words in results,
  pitch cards carry the place or event name and price, camelCase privacy settings, the Realtime status
  event has a schema, the client keeps unknown error messages, the gate re-checks the organiser or
  payer, the share-link preview says nothing when the link is off, the test log is no longer tracked,
  a real-shaped phone number in a test replaced.
- Minors left open: refresh-token reuse is caught one rotation back only; a push token moves to the
  account that registers it; the staff gateway header is required in production only; tokens keep
  working for direct database reads up to 15 minutes after sign-out; a number's limits can be spent by
  someone else (an hour's lock-out); the 2-hour auto-confirm of the time runs at the nudge and at the
  lock, not on its own timer.

### Review round 2 (two fresh Opus reviewers: security and privacy; logic, scope and tests)

1 blocker and 7 majors, all fixed with a test that fails without the fix:

- Blocker: the decision showed every pitch's travel times and member-score averages. In a two-person
  Plan one member could work out the other's start point (to about 500 m) and budget. The result now
  holds only place facts (quality, freshness, bookability), vote counts, rank and flags; the summary
  names a travel time only for groups of 4 or more.
- Majors: a shared Plan still counted as knowing someone, so an unanswered invite or a link joiner
  could pull people into Crews and Plans (now only "follows you" or a shared Crew); no cap on SMS cost
  (now a country allow-list, IPv6 counted per /64, company-wide hourly and daily caps that fail
  closed); a sensitive profile written straight through PostgREST without consent was used for
  matching (now ignored without a yes; the table policy itself is B08's, see open item 3); a re-opened
  Plan locked again at once on the old votes (re-open now clears votes, and `getResult` says "no
  decision yet" while open); pick-other left the old winner's words (now rebuilt with the engine's
  `pickOther`); fairness credits counted twice (not moved at all now: V1 in plan/02); totals, Realtime
  and the pitch list counted people who said "can't make it".
- Minors fixed: the 6-letter keycode join (docs/product/04 step 2, with its own guess limit),
  pick-other only for a two-way tie.
- Minors left open: the private pitch warning can be probed by withdrawing and re-pitching (60 an
  hour); consent and the write are in separate transactions for the sensitive profile and start point
  (a withdrawal landing in between can still save once); a deadline job that fails 5 times leaves the
  Plan open with no alarm; no nudges after a re-open; the "two workers" test would pass without
  SKIP LOCKED; B08's `plan_vote_totals` view still counts members who are out.

### Review round 3 (two fresh Opus reviewers; the last round allowed for a large workstream)

No blocker; 5 majors, all fixed with a test that fails without the fix:

- Live totals dropped a member's votes the moment they said "can't make it" (a round-2 change), which
  showed the group exactly how they had voted, and hid their pitch (so the winner could vanish after
  the lock). Totals now count every vote cast and every active pitch stays listed; the engine still
  leaves out-members out when it decides.
- The "nothing fits" line named the private limit ("budget", "allergies"). It now says "everyone's
  needs", naming only place facts (opening hours, group size).
- Anyone could fill the company-wide SMS cap and lock every member out of phone sign-in. The cap now
  applies only to numbers with no account; a whole IPv6 /48 gets a cap of its own.
- Pick-other ran the engine again on changed data and could move the win to a place that was never
  in the tie. It now swaps the two tied pitches in the stored result.
- Minors fixed: IPv4 addresses seen through an IPv6 socket count as themselves; "show who pitched"
  can't be turned on once anyone has pitched; a guest session lasts at most 60 days; the README's
  fairness line; a flaky sign-in test (test phone numbers could collide; now a run-wide counter).
- Minors left open: a member who leaves or is removed takes their votes with them (B08's foreign key
  cascades), so totals change at that moment; a pitch whose pitcher was removed after the lock stays
  listed after a re-open, and votes on it don't count.

**The review cap is reached (3 rounds).** Round 3's fixes are proven by tests (104 API tests, two
clean full runs) but were not re-reviewed. A fourth round would be the founder's call.

### Founder questions from the reviews (small, product)

1. **Votes of people who said "can't make it".** The live totals keep them (privacy: dropping them would
   show how that person voted), but the decision does not count them. So the group can see a vote that
   will not count. Fine as is, or show a neutral "some votes won't count" note?
2. **"Everyone can get there in under N minutes"** is shown only for groups of 4 or more (in smaller
   groups it tells everyone where someone starts). OK?

### Next

- Merge on the Mac after the one-line `packages/geo` build fix (open item 1).
- B12, B14, B18, B19 can build on `packages/contracts`; B28 and B29 on the approval gate and the
  worker's timer kinds.

### Founder said

- 30 Nov (B09 session): carry out B09 fully on `oracle/tonightly-api`; local stack on 54421-54424,
  API on 5185 only; contract tests, a whole-Plan integration test, mock SMS sign-in with limits, and
  tests that no endpoint leaks private needs or votes; Opus reviews until clean; commit and push after
  every step; never push `main`; stop only my own PIDs. Nothing else from Nilay in this run.

## 30 Nov 2026: Fable review of B08 (schema v1, row-level security, audit)

**Ready to merge: yes.** The review found 1 blocker and 9 major issues. All ten are fixed, each with
a test that failed first. `supabase db reset` builds from zero and **1,575 checks pass** in 14 pgTAP
files (was 1,403 in 7). Not merged into `main`.

| Severity | Found | Fixed | Open |
|---|---:|---:|---:|
| Blocker | 1 | 1 | 0 |
| Major | 9 | 9 | 0 |
| Minor | 37 | 12 | 25 (handovers and one founder decision, listed below) |

### What was wrong, and the fix

Each fix is a new migration (`…b08_15` to `…b08_21`). No migration from before the review was edited.
Four older tests were adjusted where they relied on the old behaviour (refunds adding up to 150% of a
payment, the account ID in the warehouse tombstone, a purged source writing again, table-level read rights).

| # | Severity | What a person would have seen | Fix |
|---|---|---|---|
| 1 | Blocker | Any signed-in user could break the profile list and people search for everyone, signed in or not, with one write: a privacy setting that was text instead of yes or no. | Privacy settings have a fixed shape. The profile view no longer fails on a bad value. |
| 2 | Major | A user could point their profile photo at any file. Account deletion tells the API to delete that path, and a signed link is built from it, so a user could have aimed it at another person's file. | A profile photo must be a file in the user's own folder (`<user id>/…`). |
| 3 | Major | The whole Plan can read `plan_results` and a pitch's hard-limit flags. The Huddle engine's full result holds each member's vote, budget fit and travel time, and who failed a limit. Stored as it comes, it would show the group every vote (even with anonymous voting) and private needs. | Those columns refuse per-member keys and any member's ID. The worker stores group-level parts only. |
| 4 | Major | A purged vendor could come back. A load still running during the purge, or the vendor's next run if its adapter did not check the flag, put its places back on the public map after the purge report said they were gone. | A paused, opted-out or purged source cannot write a new row anywhere. A purge waits for a running load, then removes what it wrote. |
| 5 | Major | A venue's own answer was lost on the next bulk reload: the page showed the bulk value again. | Only the columns a statement changes count as that writer's. Winners are put back after every direct write. |
| 6 | Major | A routine update (for example `last_seen`) copied a venue's or vendor's value and stored it as Overture's. A purge or takedown of the real source then left the value behind under another name. | Same fix as 5. A purge now leaves no copy. |
| 7 | Major | Account deletion through the nightly sweep (the normal way) threw away the list of files. Profile photos, voice drafts and Take photos stayed in Storage for good. The 7-day draft rule, hard-deleted Takes, the poster rule and a purge lost their files the same way. | Triggers queue every dropped file in `storage_deletions`. No job can forget. |
| 8 | Major | The warehouse was told to remove a deleted user by account ID. It only knows pseudonymous IDs, and the key is deleted with the account, so it could never find the rows. | The tombstone carries the pseudonymous ID. |
| 9 | Major | If one account failed to delete, every other deletion stopped too, that night and every night after, with no alarm, and the 14 days would be missed for everyone. No such account exists today; one later table that points at `users` with no delete rule would create it. | Each account is deleted on its own. Failures are logged and counted in the sweep report. |
| 10 | Major | Refunds on one payment could add up to more than was paid when two requests arrived together. | The database locks the payment and refuses a refund that passes the amount paid. |

### Smaller things fixed (12)

- A payment intent can now be prepared before the tap, as B23's flow needs (the approval was required
  at creation, which forced a made-up ID). It cannot pass the tap without an approval.
- A payment claim that loses to an open prompt returns no row, as the README says, not an error.
- One open prompt per payer also holds for a payment with no target row.
- A deletion date can be at most 13 days ahead and cannot be pushed back.
- `private.overdue_promises()` lists late deletions, data requests, file deletions and takedowns.
- The takedown clock cannot start in the future or be moved later.
- Who claimed a place, who uploaded a place photo and which staff member checked a venue change are
  no longer readable by the apps. `places.is_claimed` shows the badge.
- Length limits on text a user writes straight into the database.
- Plan settings that decide who sees what must be real yes/no values.
- Deletion also clears booking notes and the contact on kept event submissions, ends open venue
  claims, and removes Plans and Crews with nobody left.
- Analytics rows dated far ahead (a wrong phone clock) now expire after 30 days.
- The service key can read the ranked waitlist view.

### Checked and found sound

- **Grants.** The app roles can call only the two map reads and the yes/no policy helpers. Every
  security-definer function pins its search path. The service key can call only the listed jobs.
- **Row-level security.** Private needs, votes, the pitcher, sensitive profile, party address and phone
  numbers do not leak across Crews or Plans through the tables, the views or filters.
- **Audit chain.** The service key cannot edit, delete, truncate, reorder or add a trigger. Edits,
  gaps and a missing tail are detected. 20 sessions writing at once leave no gap. The database owner
  can still rewrite a chain; only the outside checkpoint catches that (known, B32/B35).
- **Payment claims.** With 20 real sessions at once, exactly one claims the intent and spends one
  tap, and exactly one claims a refund for sending (`supabase/scripts/concurrency-check.sh`).
- **Review-text switch, retention steps, takedown deadline, site forms.** Work as described.

### Measured

- Nairobi import on the fixed schema: 57,837 places, 533,007 field values. First load 1 min 43 s
  (1 min 35 s before the review). Re-import 42 s (65 s before), with no duplicate values.
- The second pass on the fixes found four things, all corrected: a slow per-row check on bulk loads,
  Plan settings that could be misread as text, an unclear error for a non-object privacy value, and
  a party being removed with its host although guests had answered.

### Open, for other workstreams (not blockers for the merge)

1. **Nothing schedules the nightly sweep yet.** Account deletion within 14 days depends on it. The
   worker (or pg_cron, free) must run `private.retention_sweep()` nightly, check
   `private.overdue_promises()` daily and drain `storage_deletions`.
2. **B09:** the service key skips row-level security, so it must apply the review-text switch itself
   (`private.review_text_on`). Keep transactions that write audit rows short and in a fixed order.
3. **B09 and apps:** name columns when reading `places`, `place_photos` and `venue_changes`. User
   files live under `<user id>/`.
4. **Worker (Huddle):** store group-level score parts only. The database refuses the rest.
5. **Loaders (B26, B27):** a stopped source gets error `55000`. Treat it as "stop".
6. **B32:** a `user` tombstone carries the pseudonymous ID.
7. Takes still show `plan_id`, verification evidence and weight to everyone. B09 should decide
   which columns the apps need.
8. A claim that returns no row does not say why (lost the race or tap refused).
9. Events have no per-field provenance: after a purge an event that another source also saw keeps
   its merged text until B26 re-publishes it. A hidden vendor-only place keeps its name and location
   in the hidden row.
10. `places_history` gains one row per place on every re-import. Watch its size.
11. A place with bookings or venue changes cannot be hard-deleted; merges must hide, not delete.
12. Smaller, access: a soft-deleted Crew's member list is still visible to its members for 14 days;
    Takes on a hidden place stay readable; venue staff also see bookings the user made themselves
    (call or walk-in routes); a co-host counts as host before their join is approved; turning open
    voting on later shows votes cast while it was off; a suspended user can still edit their profile.
    These are API rules for B09.
13. Smaller, data: the opt-out check treats `_` and `%` in a pattern as wildcards (false alarms only);
    a user can add any number of notification settings rows; the site forms' overall limit (60 a
    minute) lets a flood block the takedown form (B05 accepted this); the waitlist rule deletes the
    whole list 90 days after the first city launches (fine while Nairobi is the only city); review
    excerpts' planned end of life (12 months after launch) is not a sweep step yet; a column added
    to an audit table later is not covered by its hash; never store a shared file (a default
    avatar) in a file-path column, or it is deleted when its last user changes photo.
14. Smaller, set-up: the service key can read the contact key from Vault directly (Supabase grants
    this), so the key is not hidden from a leaked service key; the v0 to v1 migrations assume no v0
    Plans or votes exist (true everywhere today).

### Founder decisions (unchanged, plus one)

- Still waiting: vendor review text in Kenya, waitlist retention, takedown record retention, M-Pesa
  transaction codes, launch areas (see the B08 section below).
- New, small: a site claim keeps the claimant's name after the contact is deleted at 12 months.
  Say whether the name should go too.

### Founder said

- 30 Nov: review B08 independently and hard; a failing test first for every blocker or major; fix
  in new migrations; run reset and tests until clean; second pass on the fixes; commit and push
  after each fix; write this section; do not merge into `main`.

## 30 Nov 2026: B08 schema v1, row-level security, audit (done, on `oracle/tonightly-schema`)

Fable review done (section above): ready to merge. Details for developers: `supabase/README.md`.

### Done

- **Schema v1 = `plan/02` as 14 new migrations** on top of B01's v0 (v0 extended in place, so the
  Overture import and the web map keep working). 124 tables in `public` (plus daily analytics partitions) and `pseudo.pseudonym_keys`.
  `supabase db reset` builds from zero.
- **Safe by default.** Row-level security on every table; the app roles get no table or function
  rights unless granted on purpose (Supabase's automatic grants are off for migrations). Signed-in
  users write only their own profile, sensitive profile, saves and notification settings; the public
  site key only inserts into its four forms. Everything else goes through the API.
- **Who sees what** follows `plan/01` 6.2: members-only Plans, owner-only private needs and sensitive
  profile (no staff access), own vote plus totals (`plan_vote_totals`), hidden pitcher
  (`plan_pitches`), venue view of bookings (`venue_bookings`), payer and organiser for payments,
  host and accepted guests for parties (never the address), staff roles for queues and logs.
  Public profiles hide people who chose "hide from search" and web guests, except from people
  they share a Plan or Crew with.
- **History** twins for the eight **H** tables. **Audit tables** (`agent_actions`, `booking_events`,
  `payment_events`, `audit_log`) are append-only and hash-chained; positions are handed out under a
  lock; `private.verify_chain` finds gaps and edits; daily checkpoints for a copy outside the database.
- **Data jobs:** purge by source (with per-field provenance and winning values, also reaching B02's
  discovery store), review-text switch (read time, at once), retention sweep (every "kept for" rule,
  each step isolated), account deletion (**within 14 days**, reg. 12 of the Data Protection (General)
  Regulations 2021, per the legal review), data export, opt-out check.
- **Payments (B23):** tables match `services/payments`; the two conditional claims it asked for:
  `private.claim_payment_intent` (created → prompt_sent with the tap spent in one step) and
  `private.claim_refund_send` (only one worker can claim a refund for sending). Plus payer pauses and
  the transaction-reference vault.
- **Folded in:** B05's site forms (waitlist and site claims, events and takedowns; contacts encrypted
  on arrival with a Supabase Vault key; B05's spam limit), B02's discovery queue and history (same
  names), B11's 88 area shapes (nine launch areas as drafts, 79 wards, CC BY 4.0 with attribution).
- **Seeds and settings:** Nairobi, areas, 44 categories (the 10 plus Everyday, with subcategories),
  53 tags (Respia 2020 vocabulary plus the research's cross-cutting tags), 39 `app_config` launch
  values from `plan/03` (caps, booking timers, deposit limits, verification thresholds for Nairobi,
  takedown clock, feature flags).
- **Tests:** 14 pgTAP files, **1,575 checks, all pass** (`supabase test db`; 7 files and 1,403 checks before the Fable review). The coverage test tries
  every table and view as a signed-out visitor and as a signed-in stranger (insert, update, delete,
  read) and pins the grant matrix; the rest test members, organisers, hosts, venue staff and each
  staff role row by row. **Purge drill passes** on fixture data: the vendor's rows are gone
  everywhere, shared places keep their other values, vendor-only listings are hidden, the map and
  pages still load.
- **Real data check:** `pnpm import:nairobi` loads 57,837 places on schema v1 (same counts as B01) in
  about 1 min 43 s, re-run 42 s (B01: 25 s; the extra time is per-field provenance, 533,007 field values).
- **Review:** Opus, three rounds. Round 1: 10 majors, 12 minors. Round 2: 4 majors. All fixed.
  **Round 3 clean** (no blocker or major).

### Running now

- Local Supabase stack on `jenga-cloud` (127.0.0.1:54421 to 54424), on schema v1 with the Nairobi
  places loaded. No preview servers.

### For other workstreams (outside `supabase/`, so not changed here)

1. **Ingest (`services/ingest`):** delete `tests/test_rls.py` (v0 rules; its own docstring says B08
   replaces it): its 4 tests error on v1, the other 27 pass. In `load.py`, add
   `set_config('tonightly.source', 'overture', true)` to the load transaction; without it, a place that
   later gets a second outside ID (for example a Google place ID) refuses Overture updates.
2. **`packages/core` types** still describe v0. Renames are listed in `supabase/README.md`
   (for example `display_name` → `first_name`, votes `love`/`in`/`maybe`/`pass`).
3. **B09 API:** use `private.use_approval` with the exact details to send, the payment claims, and
   `tonightly.actor` when acting for a user. Account deletion: set `users.deleted_at` (at most 13 days
   ahead); the nightly sweep completes it and queues the files in `storage_deletions` for the worker.
4. **B26 discovery go-live:** set `discovery_sources.source_ref` for every source; publish into
   places, events and venue changes; re-merge items a purge sends back to `pending`.
5. **B32/B35:** a daily job that copies `private.audit_checkpoint()` and `audit_anchors` outside the
   database from go-live, keeping every copy. Until then the audit chain does not protect against
   the database owner.
6. **B25:** vector indexes on `places.embedding` and `events.embedding` once the embedding size is
   chosen.

### Assumptions (made without asking)

1. Rows in `places` are publications, so new places default to `live` (raw finds wait in
   `candidates`); events and deals default to `candidate`.
2. A row's `id` in `users` is the auth ID. Phone numbers are encrypted by the API (`phone_enc`) with a
   salted hash; the sensitive profile is protected by owner-only access and disk encryption, not
   column encryption (the owner must be able to write it directly).
3. Proof records outlive the account with a bare ID that links to nothing: consents, approvals,
   payments, venue claims, data requests, agent actions and staff decisions.
4. Data requests are due in 7 days by default; a deletion can never be due later than 14.
5. Soft-deleted Takes and Crews are hard-deleted after 14 days. A purge removes every old version of
   each touched listing, not only the purged source's values (simpler and safe for takedowns).
6. Pausing a source clears its values from places at once but does not hide places (unpausing
   restores them); a purge hides.
7. Site contact details are encrypted with a key held in Supabase Vault and created by the first
   migration in each environment.

### Founder decisions waiting

- **Vendor review text in Kenya** (`vendor_review_text`, `country:KE`): set **off** until you decide
  (the data plan recommends on in closed beta, off at public launch).
- **Waitlist retention:** plan/02 says 90 days after launch unless they joined (built); B05's privacy
  page says 12 months. The page should match before launch.
- **Takedown records:** plan/02 keeps them 7 years as proof (built); B05's page says 12 months. Built
  as: the record stays 7 years, the requester's contact is deleted 12 months after closing.
- **M-Pesa transaction codes for reversals** (B23 question 1): built as an encrypted vault kept 30
  days; drop it if refunds go through the partner's own reference.
- **Launch areas:** the nine shapes are B11's drafts; they need your check on the map (decision 17).

### Next

- Merge on the Mac (the Fable review is done and clean).
- The handovers above and the open list in the Fable review section.

### Founder said

- Nothing from Nilay directly in this run. Orchestrator notes during the run: account deletion within
  14 days (legal review, reg. 12); payment intent and refund-send claims must be conditional updates.
  Both are built and tested.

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
  (tokens 4, core 4, web 5, mobile 3, ingest 31: category rules, a transform and load test on a
  small fake fixture, and row level security tests as signed-in users).
- **Review:** one Opus review round found 2 majors (category mapping against the research
  taxonomy; security rules let a user put a plan in someone else's crew and vote on pitches they
  can't see) and 7 minors. Both majors and 6 minors are fixed; the pin payload size is a known limit
  (item 8 below). Round 2 was **clean** (no blocker or major); its small points are fixed too
  (sports fields and bridges to Everyday, flea markets to Family, events can't be Everyday).
- **Merged `main` into the branch** (product docs, data plan, build plan, B03 Huddle engine) so the
  mapping could follow the research. `packages/huddle-engine` is left out of the pnpm workspace;
  merge train 1 (B07) adds it.
- READMEs in each app, package and service, and in `supabase/`.

### Nairobi place counts (Overture 2026-11-18.0)

| Category | Places |
|---|---:|
| food | 3,040 |
| hospitality (shown as "Stays") | 1,367 |
| wellness | 1,345 |
| culture | 1,220 |
| drinks | 817 |
| nightlife | 573 |
| events | 323 |
| family | 313 |
| getaways | 163 |
| business | 10 |
| other (shown as "Everyday": shops, services, offices, salons, sports fields) | 48,666 |
| **total** | **57,837** |

Business is small on purpose: in the research it means expos, conferences and meetups, so from
Overture it only gets the venues (10 coworking spaces). Business events come from discovery (B02).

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

1. **Categories.** The 10 follow the research taxonomy (merged from `main` mid-run). Places that fit
   none of them go to an 11th value, `other` (84% of places), shown as "Everyday" and switched off
   on the map by default. Salons, barbers and tattoo parlours are `other`, not wellness. Tour-operator
   offices are `other`, not getaways. Markets are family. Party and event vendors are `other`.
   Getaways by drive time cannot come from a place's type; that is later work. The Overture
   category is kept as `subcategory`, so a remap loses nothing.
2. **Field names.** Schema v0 keeps the brief's names (plus `locality`, `country`, and on
   `place_sources` `attribution` and `release`). `plan/02-data-model.md` says schema v1 (B08)
   extends v0 with per-field provenance, `place_external_ids` and `last_verified`, so I did not
   build v1 here. `users.home_city` was dropped: location needs consent and a private table (B08).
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
- Sign-in and the first group flow (crews, plans, pitches, votes) on top of schema v0. For the
  crews brief: schema v0 lets a crew owner add any user directly; members should accept an invite
  first (consent).
- Google Places live look-up by place ID (needs a key; Google bills per call, so the cost needs a
  decision by Nilay).
- CI for `pnpm check` (GitHub Actions minutes on a private repo are limited on the free plan).

### Founder said

- 29 Nov: "Carry out B01 fully. Commit and push the branch after every finished step. Record
  anything Nilay says in a Founder said section of STATUS.md."

## B02 discovery pipeline (branch `oracle/tonightly-discovery`, 30 Nov 2026)

### Done and working

- `services/discovery/`: Python 3.12 package (uv, pytest). 71 tests pass offline in about 2 seconds.
- Six adapters behind one interface (`fetch() -> list[RawItem]`), each recording source, URL, licence and fetched_at:
  - Luma city and calendar iCal feeds. **Live:** the public Nairobi city feed returned 9 real events.
  - Generic iCal and RSS/Atom feeds. **Live:** one public Luma organiser calendar read through it.
  - schema.org Event and LocalBusiness JSON-LD from a seed list. **Live:** two public Luma event pages read.
  - Vendor import in Apify Google Maps format, from a JSON file.
  - Poster to event: interface, stub reader, output checks, second pass.
  - User, venue and promoter submissions.
- Normaliser to the Event and Place shapes in docs 16 and 08 (KES, 10-category taxonomy, age limit, area, source links, our own one-line description).
- De-duplication with merge records that keep every source link and can be undone. On fixtures, one party seen on Luma, the venue's calendar and a ticket page becomes one event with 3 sources.
- Confidence score exactly as in doc 16, plus recency, and the publish / human check / reject rules, including every "always human" case in doc 16.
- Freshness re-check job (cancelled, sold out, moved, removed, closed), the doc 16 schedule, the stale rule, and `last_checked` on every item.
- Takedown (item, domain, URL, venue, organiser) that hides the item and its sources at once and adds the target to the opt-out list; vendor kill switch (`purge-source`).
- SQL for the sources, items, item sources, merges, queue, history, opt-outs, takedowns and re-checks tables in `services/discovery/sql/`. Applied twice without errors on Postgres 17 with PostGIS (the Supabase image already on the server, in a throwaway container).
- CLI: `discovery run --source luma --city nairobi --dry-run` prints what would be published, queued or rejected. Also `recheck`, `queue`, `resolve` (including merging a duplicate), `undo-merge`, `takedown`, `purge-source`, `sources`.
- `services/discovery/README.md`: adapters, scoring, freshness, takedown, how to add a source.

### Results

- Offline, all adapters (`--fixtures tests/fixtures --now 2026-12-03T09:00+03:00`): 27 raw items, 24 records, 2 merges. 2 published (0.97 each: a party seen on 3 sources, a restaurant whose own page agrees with the vendor), 17 to a person, 5 rejected or held. robots.txt block, bot-check page and opt-out all honoured.
- Live, Luma Nairobi (30 Nov): 9 events, all to a person, because a new source's first 20 items always go to a person. Score 0.68 to 0.72. Hosts who may be private people are withheld.

### Reviews (repo rule 7: repeat until clean)

- Round 1 (Opus): 2 blockers, 5 major, 7 minor. Blockers: a purged source came back on the next run; the next run could undo a re-check (a "moved" event could go live without a person). All fixed.
- Round 2 (Opus): 3 major, 3 minor, all from round-1 fixes (reinstated events stuck as cancelled, the "merged" resolution, one bad form field stopping a run). All fixed.
- Round 3 (Opus): clean, no blocker or major. Its 3 minor points are fixed too.
- Every finding has a regression test in `services/discovery/tests/test_review_regressions.py`.

### Stubbed

- **AI poster reader:** no AI key. `StubPosterReader` reads saved readings. Plug in a real model via `PosterReader.read()`.
- **Vendor data:** no vendor key or account. The adapter reads an Apify export file from `var/vendor/`.
- **Known venues:** only published places in the store plus a state file. B01's verified places should feed it.

### Assumptions (no questions asked mid-run)

- uv was not installed on the server and the system Python has no pip. uv was installed with pip into a scratch virtual environment outside the repo; nothing system-wide changed. Install uv properly on the server (free) before the next workstream.
- Starting reliability for types doc 16 does not name: organiser calendar 0.8, vendor 0.8, venue form 0.75, promoter form 0.7, forwarded poster 0.4.
- Organiser names are kept only when they look like a business or group, or come from the venue or promoter. Names that may be a person are withheld. Business events with no named organiser then go to a person.
- Vendor places are not forced to a person as "new venues" (it is a bulk base load), but they usually score 0.6 to 0.9 until a second source agrees. Agreement with B01's Overture places should lift most to publish.
- Online-only events are rejected (Tonightly lists places to go).
- "Busy venue" (weekly re-check) means 200 or more reviews until we have our own usage data.
- Fixtures are synthetic: fictional venues and organisers in the same formats as the real feeds, no personal data.

### Next

1. Merge: move `sql/001_discovery_queue_and_history.sql` into `supabase/migrations` after B01, and switch the store to Postgres.
2. Feed B01's verified Overture places into the venue registry, and match vendor places to them.
3. Ops: check the first 20 Luma items so `luma:nairobi` can be onboarded; build the seed list of venue, organiser and ticketing pages (robots.txt checked).
4. Plug in a real poster reader (vision model) and the vendor key when the founder decides.
5. Two doc 16 always-human rules are not built: "brand-new domain" for business events (needs a WHOIS or domain-age check) and "18+ with explicit imagery" (we never download images, so it needs the poster reader).
6. Schedule `run` and `recheck` (cron on jenga-cloud) once the database is shared.

## Founder said

- 29 Nov 2026: carry out brief B02 fully in this worktree on `oracle/tonightly-discovery`; commit and push the branch after every finished step; record anything the founder says here.

## 29 Nov 2026

- Done: repo, knowledge base (old Respia record + 2026 research), working name.
- Running: product docs, business plan, brand.
- Next: visual presentation, build plan (Fable), build workstreams.

## B05 landing site (branch `oracle/tonightly-site`)

- Done: step 1, Astro project in `apps/site/` (stand-alone `package.json`), brand tokens copied in as CSS variables, share card, favicon and app icons built from `brand/logo/`.
- Done: step 2, form rules and stores. Local JSON store for dev; Supabase store for later (insert-only, row-level security, rate-limit trigger, ops ranking view) in `apps/site/supabase/migrations/0001_site_forms.sql`, tested on a throwaway Postgres 16. Spam guard: honeypot, minimum fill time, rate limit. 11 unit tests (`npm test`).
- Done: step 3, the landing page: hero ("Tonight, sorted."), the problem, the two promises, fair by design, how a plan works (Crew, Pitch, Huddle, It's on, Tilly books, Square up), categories, venues and organisers, FAQ (privacy, Kenya Data Protection Act, how listings are checked, sources, takedowns), waitlist, footer. Inline SVG illustrations; made-up venues only.
- Done: step 4, pages for venue claims (`/venues/`), event submissions (`/organisers/`), removal and correction requests (`/takedown/`), privacy (`/privacy/`), plus thank-you and 404 pages, sitemap and robots. 9 end-to-end checks against the dev store pass (`npm run e2e`).
- Done: step 5, accessibility and speed. Lighthouse on phones: 99-100 in every category on every page; pages weigh 80-103 KB. axe finds no WCAG A/AA problems on any page, light or dark, phone or desktop.
- Done: step 6, screenshots in `apps/site/shots/` (phone and desktop, light and dark, every page), checked for polish; `apps/site/README.md` with run, check and deploy steps (Cloudflare Pages or Netlify; nothing signed up or deployed).
- Done: review round 1 (Opus, independent). 3 major issues and 13 minor ones, all fixed except one minor that is accepted:
  - Major fixes: the event date check moved from a CHECK to an insert trigger, so staff can still update old rows. The privacy wording on spam hashing now matches the code: the salt changes daily and a pg_cron job deletes the counters. The headline copy no longer makes absolute promises ("Ask for what you want", "Just ask. Tilly goes looking", "What's on tonight in one app").
  - Minor fixes: focus and announcements after sending; an up-front notice and a disabled button when no store is set; nothing posts when JavaScript is off on the live site; the share text is accurate; `.env` is read for `SITE_URL`; clearer error messages, including a separate "busy" message; the consent wording now lists every purpose and asks for 18 or over; retention notes agree; the rate limit can't be dodged by faking a header; WhatsApp opt-in needs a phone number; a neutral honeypot field name.
  - Accepted (minor): a refused insert rolls back its rate-limit count, so someone could test many contacts to see who is on the waitlist. Fix later with a database function, if the founder wants it.
- Done: review round 2 (Opus): no blocker or major issues left, so reviews stop (rule 7). Its minors are fixed too: the status message region is announced by screen readers, the rate limit reads only Cloudflare's visitor header (without it, only the overall limit applies), and the clean-up job step warns instead of failing where pg_cron is missing.
- B05 is finished and pushed. Waiting for review and merge on the Mac (merge order: after B01).
- Next (founder's decisions): pick the domain and the free host (Cloudflare Pages or Netlify); create a Supabase project and run `apps/site/supabase/migrations/0001_site_forms.sql`; a data-protection lawyer reads the privacy page; add the company's legal name and a privacy contact email. Steps are in `apps/site/README.md`.
- Next (at merge): move the SQL into `supabase/migrations/`, and switch the CSS tokens to B01's shared tokens package.

### Assumptions (B05)

- **Astro, not Next.js.** The site is mostly reading. Astro ships plain HTML and CSS with no JavaScript framework, so it reads without JavaScript and scores well on phones. Next.js static export ships React to every page for no gain here.
- Fonts are self-hosted from the free Fontsource packages (same OFL fonts as Google Fonts), so the site makes no third-party requests.
- The share card is drawn at build time with Satori and Sharp (both free, MIT/Apache).
- The Supabase SQL lives in `apps/site/supabase/` because B01 owns the root `supabase/` folder; move it at merge.
- The browser inserts straight into Supabase with the public key (no server needed on a static host). The key can only insert; nobody can read the list from the browser. So the page cannot show a live waitlist place; it shows the person's referral code and how referrals move them up. The dev store does show a place.
- Saying "you're already on the list" to a repeat sign-up reveals that a number is on the waitlist. Low risk; accepted.
- The rate limit reads the visitor's address from the request headers (Cloudflare's header first). Check which header Supabase passes once the project exists.
- Added a fourth form for removal and correction requests (`takedown_requests`, 24-hour deadline column), because the site promises takedowns within 24 hours and there is no contact email yet. Optional `PUBLIC_CONTACT_EMAIL` shows an email on the privacy page once one exists.
- Copy avoids absolute claims ("every event", "finds anything"), as `docs/product/12` section 10 asks. The promises read "What's on tonight, checked today" and "Ask for anything. Tilly goes and finds it."
- The privacy page and FAQ need a Kenyan data-protection lawyer's check before the site goes live, and the company's legal name and contact should be added then.
- Without JavaScript, every page reads fine; sending a form needs JavaScript on the live site (static hosts have no server). The dev server also accepts plain form posts.
- Placeholder site address `https://tonightly.example` until the founder picks a domain (`SITE_URL`).

### Founder said (B05 session)

- 29 Nov: carry out B05 fully; commit and push the branch after every finished step; record anything I say here.
