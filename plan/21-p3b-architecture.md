# 21. P3b architecture note (plan/19 round R1, fix round 1)

This note answers the solution architect review in `.review/pr1-r1.md` (1 blocker, 17 majors). The P3b builds follow it. It changes no code. It is written in rounds: this is the first fix. A fresh reviewer checks it next.

How to read it: each area says what exists, the design the builds follow, and what is still risky. Facts about code come from the review, or from my own read of the named file. Where I have not checked, the text says "not checked".

Nothing here is bought, signed up for or switched on. Decisions are Nilay's. DECISIONS #46 and repo rule 1 are not changed.

## 1. Data pipeline (plan/19 2.1 to 2.13)

**What exists.** `services/ingest` loads Overture and OpenStreetMap into the place store, one row per field per source. `services/discovery` reads venue sites and ticket sites through a polite fetcher. `services/vendor-import` is off. `public.sources` is the one source registry, with `paused`, `opted_out` and `market_switches`, and a trigger that refuses writes from a paused source. `private.purge_source` removes a source from a fixed list of tables.

**Design the builds follow.**
- Every source job is a plug-in with one function that returns records. It never opens its own HTTP client, robots parser or switch reader. One shared package, `services/sourcekit`, owns that (finding 7, owned by 2.12):
  - `gate(source_key)` reads `public.sources` (paused, opted out, market switch, policy) before the first request and between pages. It returns Allowed or Refused with a reason.
  - `PoliteFetcher` is lifted out of `services/discovery/fetch.py`: robots, gap per host, honest user agent, Retry-After, stop on 401, 403, 429, CAPTCHA or login.
  - `record_run()` writes `public.source_runs`.
  - The provenance writer.
- Discovery's TOML `enabled` stays only as a build default. The database row is the switch.
- One matcher decides "same place": the `services/ingest` matcher, used by every Python job through `sourcekit` (review finding 22).
- One owner for `private.recompute_place_fields` and the field-winner order: the 2.2 part. Other parts only add data (a column value or a `sources` row). They never `create or replace` that function. At merge time a check fails if two open part branches touch the same `create or replace function` (finding 9).
- Every table that holds source data is listed in a registry, `private.source_tables(table, source_column, takedown_action)`. `purge_source` loops over the registry, not a fixed list. A pgTAP test fails when any table with a `source_id` column is missing from the registry (finding 8). The 2.13 takedown drill removes one item per registered table.
- Free photos (2.4) are links plus credit. Commons photos show only after a curator approves each one, until a face check exists (review finding 19).

**Open risks.** The "events for the next 14 days" check depends on the discovery answers in plan/18. Area counts are not measured yet. Storage-object deletion on purge (photos in the storage bucket) was not traced by the review.

## 2. Scraper jobs in 2.14 against DECISIONS #46

**Design.** One source policy table (finding 3). It lives in `public.sources.policy` (jsonb) and is mirrored in plan/18. `sourcekit` refuses any request the row does not allow. The shared discovery fetcher keeps refusing Google Maps and every social host, unchanged. The Google Maps, TikTok Creative Center and Instagram jobs get their own host list in their own job and are reachable from nowhere else.

Stop signals for every job, handled by `sourcekit`: 401, 403, 429, a CAPTCHA or bot-check page, a login redirect, an Instagram challenge or checkpoint. Each one stops that source for the run, writes `stop_reason` in `source_runs`, alerts, and is never retried around. No stealth, fingerprint or impersonation package goes in a lock file. Google Maps and TikTok pages use plain Playwright.

### Source policy table

Fields: `allowed` (yes, off, blocked), `named_in_46`, `robots` (`obey` for web pages, `api_policy` for documented APIs and dumps, **open question 1**), `terms`, `login`, `hosts`, `rate`, `stores`. "not checked" means nobody has read it for this note. `allowed: off` means the job ships paused and makes no live request until Nilay or a terms read clears it.

| Job | allowed | named_in_46 | robots | terms | login | hosts | rate | stores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pdovt Overture, OSM | yes | no (free open data) | api_policy (files) | open licences (CDLA, ODbL) | none | not checked | file download | places facts |
| pdgeo GeoNames | off until Q1 | no (free open data) | blocked by robots today (`Disallow: /` on the download host, per the review) | CC BY | none | GeoNames download host | 5 s per host, 429 back-off | area names |
| pdwkd Wikidata | off until Q1 | no (free open data) | blocked by robots on the query service (`Disallow: /sparql`); `Special:EntityData` and the JSON dump are the robots-allowed routes | CC0 | none | Wikidata hosts | per API policy | place ids, facts; humans excluded |
| pdgpl Google Places API | off until Q2 | no | api_policy | Google platform terms: not usable with scraped Google content while a key is held | key (needs a billing account) | Google API host | hard daily quota at free caps | place ids and facts |
| pdgmp Google Maps public pages | off until Q2 | yes | obey (google.com/robots.txt allows `/maps/place/` for `*`, read 8 Dec by the reviewer) | Google terms, risk accepted by #46 | none | own list, never in the shared fetcher | slow, back-off; not set | ratings, counts, hours, status, ids |
| pdven venue sites | yes | yes | obey | venue site terms, risk accepted by #46 | none | each venue's own site | polite fetcher, 5 s per host | facts, links, business contacts |
| pdvev venue event pages | yes | yes | obey | as pdven | none | each venue's own site | polite fetcher | events (own-event purge still to build, ps03 round 1) |
| pdnls Nairobi listing sites | off | not clear ("venue and event sites" may not cover listings) | obey | not checked | none | not checked | not checked | event facts |
| pdall allevents.in | off | no | obey | bars any crawl, scrape or spider (plan/18 line 104) | none | not checked | none | nothing |
| pdmtp Meetup | off | no | api_policy | may need a paid plan (not checked) | account | not checked | not checked | event facts |
| pdebr Eventbrite API | off | no | api_policy | public search closed in 2019 (plan/18 line 110); organisers who connect their own account only | account | not checked | not checked | event facts |
| pdmap Mapillary | off until Q1 | no (free) | blocked by robots today (`Disallow: /`) | CC BY-SA | account or key (not checked) | not checked | not checked | image links (people may be blurred; not checked) |
| pdwmc Commons photos | yes | no (free) | api_policy | licence allow-list | none | Commons hosts | 2 s, maxlag | photo links and credit, shown after curator approval |
| pdig Instagram (Instaloader) | off until custody rule is built | yes, Nilay's own personal account only | not applicable (own session, library) | Instagram terms, risk accepted by #46 | Nilay's own session, he logs in himself | `instagram.com` only, own list | daily cap, waits 30 s or more (pdig build) | counts per venue, hashtag, area and day; no handles, captions, photos |
| pdttc TikTok Creative Center | off until checked | yes | obey | TikTok terms, risk accepted by #46 | none (if a login wall exists the job is not built) | own list, TikTok trend pages | not set | trend counts |
| pdmeta Meta hashtag API | off | no | api_policy | Meta terms; waits for Meta verification | official API | Meta API hosts | 30 hashtags per 7 days | counts |
| pdrdt Reddit counts | off | no | api_policy | commercial use needs an agreement | account | not checked | not checked | counts |
| pdytb YouTube counts | off | no | api_policy | YouTube terms | a key in a Google Cloud project that only Nilay can create; not the Places project | not checked | free quota | counts |
| pdgtr Google Trends | off | no | not applicable | no free public API; library calls unofficial endpoints | none | not checked | not checked | counts |
| pdwpv Wikipedia pageviews | yes | no (free API) | api_policy | CC0 data | none | Wikimedia API host | per API policy | counts |
| pdmus music charts | off | not clear (source not named) | not checked | not checked | not checked | not checked | not checked | counts |
| pdswp | not judged in the review | | | | | | | |

All 22 job names from the review's job-by-guardrail table are in the table above. Findings 20 and 21 (TikTok Kenya check; Eventbrite, YouTube, music charts accounts) are covered by the `off` rows and by "Lines for the build briefs".

## 3. The import route (plan/20, on `origin/oracle/ps03`)

**What exists.** A design only: deliveries (manifest plus records) in a git-ignored inbox, field allow-lists, scrubbing, source keys `own.<platform>.<tool>`, licence rank last, kill and market switches, per-item, per-place and per-source takedown, a block list. Round 1 found 9 majors, still open.

**Design the builds follow (finding 11).**
- The 2.14 jobs run under `sourcekit`. The ones that read social or Google pages with Nilay's own session or our own browser, the (b), (c) and (d) jobs, do not write straight into the stores. They write a delivery (manifest plus records) into the inbox and the import route loads it. One set of allow-lists, scrubbing, ranking-last, purge and block rules covers both. This is a "server-run own source" mode in plan/20.
- Social platforms deliver trend counts only. Own sources use a neutral key (`own.instagram.1`).
- The Google check in plan/20 S12 becomes the shared gate rule in open question 2.
- The nine open majors on plan/20 are fixed before 2.9 is built.

**What must change in plan/20 (not edited here, it lives on another branch):** add the "server-run own source" mode; fix the 9 open majors (events not hidden on pause, purge leaving event titles, social sources not limited to counts, and the rest in `ps03-r1.md`); replace the S12 Google check with the shared gate.

**Open risks.** Backups keep purged data until they age out. The restore runbook must re-run every purge since the backup date.

## 4. Server jobs

**What exists.** An example cron file that nothing installs; discovery's own cron installer; a job queue in the API worker; `healthcheck.sh` every 5 minutes (api, database, queue, disk). It does not check data freshness. `services/ingest` has no schedule, no lock and no retry.

**Design the builds follow (owned by the 2.12 part; findings 10, 23, 24).**
- One wrapper, `infra/jobs/run-job.sh <job>`: `flock` per job (so a weekly run and a hand run cannot overlap), `timeout`, environment from a mode 600 file, exit code mapped to `source_runs.outcome`, alert through `infra/monitoring/alert.sh`, heartbeat.
- A table `public.source_runs` (source, started, finished, outcome, items, stop reason), written by `record_run()`.
- One installer, `infra/jobs/install-cron.sh`, one line per job. **It is not run on the server until Nilay says yes** (as `infra/monitoring/README.md` says).
- Retries: none around a block. A failed run retries at the next scheduled run, up to 3 in a row, then the source is paused and an alert says so.
- Freshness: `healthcheck.sh` reads `source_runs` and alerts per source past its schedule plus grace (places 8 days, events 2 days, trends 3 hours).
- Disk: each job deletes its downloads after a good load and keeps one previous copy. A weekly `docker image prune`.
- Secrets: `deploy.sh` refuses to run unless `.env.staging` is mode 600 and owned by the deploy user (review finding 25).
- The Instagram session follows the custody rule in section 10.

**Open risks.** The free server's disk and memory with a headless browser and a small local model running at night. Schedule the browser jobs and the model batch apart.

## 5. Suggestion engine and trending

**What exists.** `packages/ranking` (SQL search and 12 feeds), "Trending now" (scheduled, with decay and guards), an unscheduled `momentum` table behind the `trending` feed, a buzz label, a 50-ask bench. The Finder router and the huddle engine each score places with their own weights.

**Design the builds follow.**
- One trending score (finding 12, plan/19 2.8). "Trending now" is the one. `ranking.feed('trending')` reads `ranking.trending_lists`. `momentum` is dropped or becomes one input to it. Outside counts from the 2.14 jobs enter only as `buzz_mention` rows in `ranking.buzz_observations`, with the existing caps, never straight into the score. Buzz stays a label.
- One suggestion engine (finding 13, plan/19 3b.2). `packages/ranking` (SQL) owns relevance and the candidate score for every path. `packages/huddle-engine` owns only group fit (who can go, reach, budget, votes) on top of ranking's order. The Finder router keeps grounding and filtering only and uses ranking's score. `ranking.explore()` is built in 3b.2 and scored on the 50-ask set (`packages/ranking/bench/queries.ts`), 15 asks in Swahili or Sheng.
- One going-out filter in SQL (finding 14, plan/19 1.3): `ranking.is_going_out(category)`, backed by the 2.3 category map, applied inside `ranking.search` and `ranking.feed` for every caller. A test per feed checks that no everyday category comes back. P1 rows may already be built: check them on `main` before building.
- Also in 3b.2: a test where an allergy in the profile removes a place from a Finder answer (review finding 30).

**Open risks.** Trending needs real people before anything shows. On staging the Trending row will be empty unless demo signals are seeded on staging only.

## 6. Decision rules and group flow

**First pass only. A Fable pass is still owed for the decision rules** (repo rule 4 names the hardest rules for Fable). The review's open items for it: tie-break order and the "more than half passed" rule against the made-up group simulation; an organiser override the member cannot reach; the time-out ladder when the organiser is the only member.

**What exists.** `packages/huddle-engine` has the legacy `decide` (used by the lock flow) and `v2.decidePlan` (used by the group loop), and a copy of the Simple-mode pick lives in `services/whatsapp`. Their tie-breaks differ (finding 15).

**Design the builds follow (3b.3).** `v2.decidePlan` is the only rule. The lock flow moves onto it. `services/whatsapp` calls the package, or keeps its copy only with the parity test extended to open mode. The 3.4 simulation runs on that one function. Group-loop nudges and reminders go through `services/notify` and its per-plan cap (review finding 29).

## 7. Booking agent, venue messages, payments

**First pass only. A Fable pass is still owed for the booking agent and for payments.** Open items for it: counter-offers and deposits; venue STOP and opt-out across numbers; two Plans booking the same slot; reconciling the sandbox payment adapter against a real Daraja sandbox before T47.

**What exists.** A pure 27-state machine (`booking/state-machine.ts`, T01 to T82 in `booking/DESIGN.md`), an agent that uses its own state set and keeps bookings, send counts and seen reply ids in memory, a gateway whose send-idempotency store is in memory too (finding 16).

**Design the builds follow (P4 step 5).** Bookings and their send keys live in the database: one row per booking, a `state_version`, a unique send key per message. The agent is a thin executor over `state-machine.ts` alone. The gateway checks the durable key before calling Meta. Reply reading stays rules-first. Payments stay sandbox, "pay the venue directly" (DECISIONS #37).

## 8. Security and privacy

**Design (3b.4).** Review findings 1, 25 and 26 first, before any new secret lands on the server: the custody rule (section 10), `.env.staging` mode 600, and a second marker for the staging sign-in switch plus a refusal when `TONIGHTLY_ENV` is unset. Findings 27 (staff two-factor enrolment before beta), 28 (per-IP guest join limit) and 31 (contact-match consent check) follow. The DPIA gets a section for the 2.14 jobs (done in this round).

**Open risks.** Every agent session on `jenga-cloud` can read what the job user can read. The custody rule is the only thing between agents and Nilay's Instagram login.

## 9. Free AI setup (FA1 to FA5)

**What exists.** One OpenAI-compatible adapter with one host per tier, retries on the same host, tier fallback, rules-only answers when the model is down, `redactPII` at some call sites.

**Design the builds follow.**
- An ordered provider list per tier. On 429 or a quota error the adapter moves to the next host with no retry on the same one. A per-host breaker rests a host until its reset time. Finder retries are 0. A test walks the chain to the rules-only answer. No paid host is in any chain without Nilay's yes (finding 17, plan/19 1.11).
- One prompt choke point in the model provider wrapper: it runs `redactPII` on every prompt and system text and refuses a prompt that still contains personal data. The guest's first name is dropped from the venue-reply prompt. The review helper's transcript is redacted. A test drives every task through a recording provider and asserts that no phone, email, M-Pesa code or seeded name reaches the recorded prompt (finding 18, plan/19 1.14).
- The AI Studio key lives in its own project with billing off (review finding 32).

## 10. The Instagram custody rule, library rule and pdig check

### Custody rule (finding 1)

A saved Instaloader session is a live login cookie. Whoever reads the file can act as Nilay on Instagram. Agents and build sessions share the server. So, before Nilay logs in:

- **(a) Own personal account only.** The account is Nilay's own personal account, nothing else. The task line's old wording about a saved "business" login is dropped everywhere.
- **(b) Separate owner.** The session file lives outside every repo and container mount, owned by a separate Unix user (for example `plansy-ig`) with mode 600. The job runs as that user through one fixed wrapper that agent users can start but cannot read.
- **(c) No agent touches it.** Agents never `cat`, copy, log or mount the file. The review checks for any such step.
- **(d) A challenge stops everything.** An Instagram "challenge" or "checkpoint" answer stops the job, pauses the source and alerts Nilay. The job never answers it.

**Nilay does not log in until (b) is built and checked.** The Instaloader login in "Nilay's own items" waits for this.

### Library rule and empty-folder test (finding 2)

The brief for pdig names the library route only: `Instaloader(download_pictures=False, download_videos=False, download_video_thumbnails=False, download_geotags=False, download_comments=False, save_metadata=False, compress_json=False)`, posts iterated in memory. Counts per venue and hour are computed in memory. Distinct posters become a keyed hash at once (as `ranking.buzz_observations.voice_key`). A test asserts the job's working folder is empty after a run. A keyed hash of a handle is still pseudonymous personal data under the Kenya DPA (see the DPIA section).

### pdig check against findings 1 and 2

Read from `origin/oracle/pdig` (read only, nothing merged or copied). Paths are under `services/discovery/src/discovery/trends/`.

| Rule | Met, with file and line |
| --- | --- |
| 1a own personal account, no "business" | Cannot be told from the code. The job reads whatever session file exists. Its own wording says "Nilay's own session" (`config.py:27`, `client.py:10`). The word "business" in the code is about the venue accounts it reads (`client.py:219-228`, `job.py:227`), not Nilay's login. |
| 1b separate Unix user, mode 600, outside mounts | **Not met.** The file is read from the running user's home, `~/.config/instaloader/session-<user>` (`client.py:68-69`). No owner or mode check was found (grep for `stat` and `chmod` in `client.py` finds none; `state.py` uses 0o600 only for its own lock file). `login_hint` says Nilay logs in "as the user that runs this job" (`client.py:10`). |
| 1c agents never read it | Partly. The job reads the file with an unpickler that refuses every object but a cookie dict (`client.py:77-108`) and never prints a cookie (`client.py:15-17`). Nothing stops an agent user reading the file. |
| 1d challenge stops, pauses, alerts, never answered | Met for stop and alert: a challenge writes a halt file, raises one alert, and later runs refuse until a person clears it (`job.py:184-185`, `guard.py:160-165`). **Pausing the source in `public.sources`: cannot be told** from the lines read. |
| 2 library mode, no downloads | Met. `Instaloader(...)` with every download and metadata flag off, no retries, no sleeps (`client.py:176-180`). |
| 2 counts in memory, distinct posters | Partly. Poster is in memory only and only counted (`client.py:39`, `store.py:133-136`); `voice_key` is the fixed string `"*"` (`store.py:148`, `:175`), so there is **no keyed hash**: the count of different posters goes in a column. Whether that fits the `buzz_observations` rule is a build-brief question, not a defect. |
| 2 empty working folder test | **Not met as worded.** `test_no_personal_data_anywhere` lists every file under the test folder (`tests/test_trends.py:373-392`), and a check at `:364-366` skips the session and config folders. There is no test that the job's own working folder is empty. No `dirname_pattern` is set, so the library's default folder is the current directory (not checked). |

### Gaps to send to the pdig brief

Add a separate-user check (1b), an owner-and-mode check on the session file at start (refuse if not mode 600 or not owned by the job user), a test that a challenge also sets `paused` on the `public.sources` row, and the empty-folder test (2).

## 11. Findings 1 to 18

States: "rule written" (this note holds the rule; code is still to build unless the state says otherwise), "waits for Nilay", "code still to build". Every build row says the rule is written here and the code is still to build; I have not built anything.

| # | Rule that answers it | plan/19 row that owns the build | Test that proves the build | State |
| --- | --- | --- | --- | --- |
| 1 Instagram custody | Section 10 (a to d) | 2.14, Nilay's own items | Session file owner and mode check at start; agents' check; challenge sets pause | rule written; code still to build; Nilay's login waits |
| 2 Instaloader library mode | Section 10 | 2.14 | Empty working folder after a run; no handles stored | rule written; code still to build (pdig partly meets it, section 10) |
| 3 One source policy | Section 2 table; shared fetcher refusals unchanged | 2.5 | A job without a policy row is refused by `gate` | rule written; code still to build |
| 4 robots on APIs and dumps | Open question 1 | Nilay's own items; 2.12 | Policy `robots` value read by `sourcekit` | waits for Nilay |
| 5 Google route | Open question 2 | Nilay's own items; 2.14 | Shared gate refuses a `google_maps` source while a Places key is set, and the reverse | waits for Nilay |
| 6 Jobs outside #46 | Open question 3 | 2.14; Nilay's own items | `gate` refuses an `off` source; no live request | waits for Nilay |
| 7 No shared runner | Section 1 `sourcekit` | 2.12 | `gate` checked before and between pages; pause stops the next page | rule written; code still to build |
| 8 Purge misses new tables | Section 1 `private.source_tables` | 2.12, 2.13 | pgTAP: every table with `source_id` is registered; the drill covers each | rule written; code still to build |
| 9 Same function redefined | Section 1, one owner | 2.2 | A merge check: no two open parts redefine one function | rule written; code still to build |
| 10 No scheduler or freshness | Section 4 | 2.12 | `source_runs` written; healthcheck alerts past schedule plus grace | rule written; code still to build; cron waits for Nilay's yes |
| 11 Import route vs server jobs | Section 3 | 2.9 | A server-run job's output loads only through the import route | rule written; code still to build; plan/20 change needed |
| 12 Three trending systems | Section 5 | 2.8 | `ranking.feed('trending')` reads `trending_lists`; outside counts only via `buzz_observations` | rule written; code still to build |
| 13 Three engines | Section 5 | 3b.2 | The 50-ask set scores one engine; the same place ranks the same on Today, Tilly and a Plan | rule written; code still to build |
| 14 No going-out filter | Section 5 | 1.3 | Per feed: no everyday category comes back | rule written; code still to build (check `main`) |
| 15 Three decision rules | Section 6 (Fable pass owed) | 3b.3 | The 3.4 simulation on one function; parity test | rule written (first pass); code still to build |
| 16 Booking in memory | Section 7 (Fable pass owed) | P4 step 5 | A restart between send and record sends no second message | rule written (first pass); code still to build |
| 17 No provider chain | Section 9 | 1.11 | A test walks the chain to the rules-only answer | rule written; code still to build (check `main`) |
| 18 PII reaches prompts | Section 9 | 1.14 | A recording provider sees no phone, email, M-Pesa code or seeded name | rule written; code still to build (check `main`) |

The minor findings (19 to 33) are not part of this fix. Most are named in the sections above; the rest are for the part that owns the area.

## Open questions for Nilay

None of these is decided. Each ships in its safe state until Nilay answers.

**Q1 (finding 4). Does robots.txt govern documented APIs and data dumps, or only crawling of web pages?**
- Option A: robots.txt governs crawling of web pages only. Documented dumps and APIs follow their own published API policy (user agent, rate, licence). GeoNames, Wikidata and Mapillary can then collect.
- Option B: robots.txt governs everything we fetch. Those three jobs stay stopped, and the "All the data" must-have rests on fewer sources.
- Recommendation: A, recorded per source in the policy table. It is what most data users do, and each source's own API policy still applies.
- Safe state until he answers: pdgeo, pdwkd and pdmap ship paused, as built, and make no live request. Briefs name the robots-allowed route where one exists (Wikidata `Special:EntityData` for ids we already hold through OSM `wikidata=` tags; the Wikidata JSON dump).

**Q2 (finding 5). Google Places API (pdgpl) or Google Maps public pages (pdgmp)?**
- Both cannot run under the repo's guards. Google's platform terms bar using Google Maps content obtained outside its services while a key is held, and the repo already refuses the pair (`guard_google_key`, plan/20 S12). #46 names Maps pages, so neither is dropped here.
- Option A: Maps public pages (pdgmp). No key, no billing account. The risk is terms risk that #46 already accepts.
- Option B: Places API (pdgpl). Needs a billing-enabled key from Nilay's Google account. Hard daily quotas at the free caps, set in the console by Nilay, and an alert at 80%. The key must never share a project with the AI Studio key.
- Recommendation: A, because #46 names it, it needs no key and no billing, and it keeps the free AI key safe (review finding 32).
- Safe state: both ship off. The brief for the one not chosen stays parked. The shared gate refuses a `google_maps` source while a Places key is set, and the reverse.

**Q3 (finding 6). pdall (allevents.in), pdgtr (Google Trends), pdrdt (Reddit), pdmtp (Meetup).**
- They are outside #46 or may need an account or money. Option A: Nilay names any of them in #46 after a terms read. Option B: they stay off.
- Recommendation: B for pdall (its terms bar crawling) and pdgtr (unofficial Google endpoints); for pdrdt and pdmtp, a terms read first, then Nilay decides whether an account or a paid plan is acceptable (decision 40, repo rule 3).
- Safe state: all four ship off, with no live request. Each brief's first step is the terms read, recorded in the policy table.

## Lines for the build briefs

Add these sentences. The task lines and part briefs live with the orchestrator.

- **pdig:** "The account is Nilay's own personal account, nothing else. The session file lives outside every repo and container mount, owned by a separate Unix user (for example `plansy-ig`) with mode 600; the job runs as that user through one fixed wrapper that agent users can start but not read. Agents never cat, copy, log or mount it. The job refuses to start if the file is not mode 600 and owned by that user. An Instagram challenge or checkpoint stops the job, pauses the source and alerts Nilay; the job never answers it. Nilay logs in only after this is built and checked."
- **pdig:** "Use the library route only: `Instaloader(download_pictures=False, download_videos=False, download_video_thumbnails=False, download_geotags=False, download_comments=False, save_metadata=False, compress_json=False)`, posts iterated in memory. Distinct posters become a keyed hash at once. A test asserts the job's working folder is empty after a run."
- **pdgeo, pdwkd, pdmap:** "Ships paused. Do not make a live request until Nilay answers open question 1 in plan/21. Use the robots-allowed route where one exists."
- **pdgpl, pdgmp:** "Do not run both. Nilay picks one Google route (plan/21, open question 2). The other brief stays parked."
- **pdall, pdgtr, pdrdt, pdmtp:** "Ships off, with no live request, until Nilay names it in #46 or a terms read clears it. The first step is the terms read, recorded in the policy table."
- **pdttc:** "First step: check that Kenya is listed and which trend pages need a login. If Kenya is not listed or the data sits behind a login, do not build the job; record the gap in plan/19."
- **pdebr, pdytb, pdmus:** "State the account the job needs and who creates it, record the terms read, and ship off until then. The YouTube key is never made in the Places project."
- **pdwmc:** "Commons photos show only after a curator approves each one, until a face check exists."
- **Every job brief:** "Call `sourcekit.gate(source_key)` before the first request and between pages. Open no HTTP client of your own. Register every table you add in `private.source_tables`. Do not redefine `private.recompute_place_fields`. Write changes with the Write or Edit tool, never a shell heredoc."
- **2.12 part:** "Own `services/sourcekit`, the source-table registry, `infra/jobs/run-job.sh`, `public.source_runs` and the freshness check. Do not install cron on the server until Nilay says yes."
