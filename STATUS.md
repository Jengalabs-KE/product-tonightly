# Status

## 30 Nov 2026: B08 schema v1, row-level security, audit (done, on `oracle/tonightly-schema`)

Waiting for the orchestrator's Fable review, then merge. Details for developers: `supabase/README.md`.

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
- **Tests:** 7 pgTAP files, **1,403 checks, all pass** (`supabase test db`). The coverage test tries
  every table and view as a signed-out visitor and as a signed-in stranger (insert, update, delete,
  read) and pins the grant matrix; the rest test members, organisers, hosts, venue staff and each
  staff role row by row. **Purge drill passes** on fixture data: the vendor's rows are gone
  everywhere, shared places keep their other values, vendor-only listings are hidden, the map and
  pages still load.
- **Real data check:** `pnpm import:nairobi` loads 57,837 places on schema v1 (same counts as B01) in
  about 90 s, re-run 63 s (was 25 s: the extra time is per-field provenance, 533,007 field values).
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
   `tonightly.actor` when acting for a user. Account deletion: set `users.deleted_at`; the nightly
   sweep completes it and returns Storage paths to delete.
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

- Fable review of policies and audit design (orchestrator), then merge.
- The handovers above.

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
