# Plansy discovery pipeline

This service keeps Plansy fresh. Every night it reads places and events from public sources, turns each one into one clean record, merges duplicates, scores how sure we are, and decides: publish, send to a person, or reject. What it publishes appears in the app as listings with their source; what it is unsure of waits in the admin console's queue.

**Status (30 Nov 2026, B26 go-live):** built and tested on `oracle/tonightly-discovery-live`. The nightly schedule, the live source list, the writer into the real database and queue, monitoring and alerts all work against a database built from `supabase/migrations`. There is no model key yet: pages that rules cannot read wait for one. The 7-night staging report needs the schedule switched on (below). Status and open items: the B26 section of the root `STATUS.md`.

**B26b-lite (2 Dec 2026, plan/10 section 12):** zero spend everywhere (every money cap is zero, `[spend] zero_spend = true`), a per-source monthly cap, the three ticket sites switched **off** until Nilay says yes per site, Ticketsasa prices read from the page text, the browser allow-list (empty), unchanged pages counted in the night report, and a weekly re-check of the 300 most-viewed places through the change checks.

(Code names stay `tonightly_*` and `discovery` until the rename pass.)

## The nightly go-live in one picture

```
cron, every 15 min ─► discovery tick
   00:00-06:00 server time: every source due tonight, one run, each source with its own page/time/model budget
   every tick:               console decisions back ─► re-checks due (soonest events first) ─► live writer ─► alerts
   first tick after 06:00:   the night report (found, auto-published, queued, held, errors, cost)

per page:  change check (sitemap date, ETag/Last-Modified, main-text hash) ─► rules (iCal, schema.org,
           per-site parsers) ─► keyword pre-filter ─► model, in one nightly batch, only if rules could not read it
```

| Part | File | What it does |
| --- | --- | --- |
| Schedule | `schedule.py` | Night window, cadences (nightly, weekly, monthly), per-source budgets, run rows in `discovery_runs`, heartbeat, night report |
| Live writer | `writer.py` | Auto-published items become live `events`, `places` (our values in `place_field_values`) or `venue_changes`, with one sighting per source; queued items become `candidates` + `verification_queue` rows (the console's queue); curator decisions come back; takedowns, opt-outs, paused and human-only sources honoured; forwarded WhatsApp posters queued |
| Change detection | `pages.py` | Unchanged pages are not parsed again and never reach a model (`discovery_page_state`) |
| Ticketing rules | `adapters/ticketing.py` | Ticketsasa, Mookh, Quicket; each site's quirks fixed by rules. Listing pages go through the change checks too; an unchanged listing gives its events and event links from memory |
| Site list | `sites.py` | Which sites have a parser (all off) and which never get one (Hustlesasa, Eventbrite, Meetup, Facebook, Instagram, TikTok, Google Maps), with the robots.txt and terms notes. The config check and the fetcher refuse anything that points at a never-read site |
| Pre-filter | `prefilter.py` | A caption or page goes to a model only if it has a date word and a time, price or ticket word |
| Model extraction | `extract.py` | Tool-less, fixed output shape, batched, tier S then L; stub provider until there is a key |
| Budgets | `budget.py` | Per source per night and per calendar month (from `discovery_runs` cost); company per day from `app_config` (70% alert, 100% pause). All zero by default (zero spend): free work runs, nothing paid does, and a source that spends anything at its cap stops |
| Top-300 re-check | `toprecheck.py` | Weekly, after the night's sources: the 300 most-viewed places (`mart_place_momentum.views`, `sql/002`) re-checked through the change checks; unchanged pages stop there, a closure goes to a person |
| Browser pages | `render.py` | A headless browser only for hosts in `[render] browser_allow` (empty: none). No browser is installed |
| Monitoring | `monitor.py` | Alerts in `discovery_alerts` (blocked or empty source, budget, breakers, unfinished night, schedule stopped, opt-out violation, queue overdue, writer errors), to a log and an optional webhook |
| robots.txt | `robots.py` | Read by the standard (RFC 9309, longest match), not Python's first-match parser |
| Personal-data scan | `pii.py` | `discovery pii-scan` proves nothing personal is stored |

### Switch the schedule on (staging)

1. `uv sync` in `services/discovery`.
2. Put the database URL in `~/.config/plansy/discovery-nairobi.env` (never in git): `DISCOVERY_DATABASE_URL=postgresql://...`. Optional: `DISCOVERY_ALERT_WEBHOOK=https://...` (any JSON endpoint ops chooses).
3. `bash deploy/install-cron.sh nairobi` (every 15 minutes; `--remove` takes it out; `--print` shows it).
4. After a week: `discovery report --nights 7`. Anytime: `discovery health` (exit 1 when the schedule stopped or a critical alert is open), `discovery alerts`, `discovery pii-scan`.

The database role: the writer runs as `tonightly_discovery` (migration `b26_01`): it can write the discovery store, listings, sightings, candidates and the queue, and it cannot read users, Plans, bookings, payments or messages. Deployment gives the role a login, or the service connection runs `set role tonightly_discovery` (the writer does this itself when the role exists).

### Tests

```bash
uv run pytest                                               # offline, SQLite
bash ../../apps/api/scripts/test-db.sh                       # or TEST_DB_NAME=tonightly_b26 ...
DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b26 uv run pytest
```

The Postgres tests run as the writer's role inside one transaction each and roll back.

Brief: `briefs/B02-discovery-pipeline.md`. Product rules: `docs/product/16-discovery-and-freshness-agents.md`, `08-places-data-plan.md`, `18-data-flywheel-and-warehouse.md`.

## Run it

You need Python 3.12 and [uv](https://docs.astral.sh/uv/).

```bash
cd services/discovery
uv sync
uv run pytest                                   # all tests, offline

# What would happen tonight, without saving anything:
uv run discovery run --source luma --city nairobi --dry-run        # live public Luma feed
uv run discovery run --source all --city nairobi --dry-run \
    --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00      # offline, every adapter
```

Add `-v` to see each score part and every page fetched, or `--json` for machine-readable output.

Other commands:

| Command | What it does |
| --- | --- |
| `discovery run --source all` | Collect, clean, score and save to `var/discovery.db` |
| `discovery recheck` | Re-check due items for cancelled, sold out, moved, closed |
| `discovery queue` | List items waiting for a person |
| `discovery resolve --item ID --resolution approved --reviewer ops-1` | Record a person's decision; trains source reliability. `--resolution merged --same-as OTHER_ID` merges a duplicate into the other item |
| `discovery undo-merge --item ID --reviewer ops-1` | Split a wrong merge back into its records; they are never merged again automatically |
| `discovery takedown --domain X` (or `--item`, `--url`, `--venue`, `--organiser`) `--reason ...` | Hide it and its sources now; add to the opt-out list |
| `discovery purge-source --source vendor:apify --reason ...` | Kill switch: remove one source everywhere |
| `discovery sources` | List the sources set up for a city |
| `discovery seed-probe --sites-file ../../ops/sources/event-feeds.csv --out var/seed-proposals.json` | Seed finder: reads robots.txt and one page of each listed site once; proposes feeds, schema.org events, event sitemaps and social handles (text only). Writes a proposal file only: every row is `switch: off`, nothing is enabled. No key, no database. Social and Google hosts are never asked |

`--source` takes an adapter name (`luma`, `ical`, `rss`, `jsonld`, `vendor`, `poster`, `submissions`), a source id (`luma:nairobi`) or `all`.

## How a run works

```
sources -> adapters -> opt-out filter -> normaliser -> venue match -> de-duplicate -> score -> decide -> store
```

1. **Adapters** read one kind of source and return `RawItem`s. Each records source, URL, licence and `fetched_at`.
2. **Opt-out filter.** The fetcher never fetches an opted-out URL. `BaseAdapter.collect()` then drops anything pointing at an opted-out domain, URL, venue, organiser or place.
3. **Normaliser** makes the Event and Place shapes from the docs: title, start, end, venue, address, area, coordinates, price, currency (KES by default), ticket URL, category from the 10-category taxonomy, age limit, organiser, status and source links. It writes our own one-line description. It never keeps the source's long text.
4. **Venue match** links events to places we already know.
5. **De-duplicate** (`dedupe.py`). Events: same ticket URL, or same venue with start within 3 hours and title similarity of 0.7 or more. Places: within 100 m (300 m for hotels, expo centres) or the same phone, website, Instagram or Google place ID; score 0.9 or more merges, 0.6 to 0.9 goes to a person, below 0.6 stays separate. The most reliable source wins each field. A merge record keeps every member and source link, so it can be undone.
6. **Score and decide** (`scoring.py`, below).
7. **Store** (`store.py`) saves the record, each source's own facts, merges, the queue and history.

## Adapters

| Adapter | Source | Notes |
| --- | --- | --- |
| `luma` | Luma city and calendar iCal feeds | Public. Nairobi: `What's Happening in Nairobi`. The event link comes from the description; the description itself is never stored (it often names private people). |
| `ical` / `rss` | Any venue or organiser `.ics`, RSS or Atom feed | Format is detected per feed. Handles time zones, all-day events, simple repeat rules (daily, weekly with days, monthly), exceptions and cancelled events. RSS dates come from the RSS event module (`ev:startdate`). |
| `jsonld` | schema.org `Event`, `LocalBusiness`, `Restaurant` and similar on pages in a seed list | robots.txt obeyed, rate-limited, logged out. A `Person` organiser is never kept. |
| `vendor` | Google Maps places and reviews from a data vendor (Apify format), read from a JSON export | No vendor key yet. Reviewer names, photos and IDs are dropped. Review text only when the city's `vendor_review_text` switch is on: at most 5 excerpts of 300 characters, shown as "A Google Maps reviewer". |
| `poster` | Posters forwarded with consent, read by a vision model | Interface plus a stub reader (no AI key yet). The model's output is checked against an allowed list of fields. A second pass runs when the first is unsure. Images are never stored, only a hash. |
| `submissions` | The Submit form: users, venues, promoters | The submitter's own contact details are never read. Phone numbers are kept only on a place sent by the venue itself. In production B31 writes form submissions to the queue itself; this adapter is not crawled by the schedule. |
| `ticketing` | Ticketsasa, Mookh, Quicket public pages | Per-site rules (B26). Event links from a public listing page or the sitemap; every event page through change detection. Ticketsasa's markup price is a placeholder, so its price comes from the event page's visible text. **Each site is off (`enabled = false`) until Nilay says yes for it after its terms are read.** Mookh: public pages only, never `/api/`. |
| `whatsapp_posters` | Posters forwarded to the WhatsApp number (B22) | The live writer queues each for the curator; with a model key the reader fills the fields first. |
| `ig_business_discovery` | Newest posts of a list of public Instagram business and creator accounts, through Meta's official Business Discovery API | **Off.** See "Social sources" below. Needs the Meta app and App Review. |
| `ig_connected` | A claimed venue's own Instagram posts, with that venue's own token | **Off.** See "Social sources" below. |

### Rules every adapter follows

- Logged-out access only. No cookies, no login, no proxies.
- Social platforms (Instagram, Facebook, TikTok, X, Threads, LinkedIn, WhatsApp links) are never fetched, whatever link leads there; they come in through their official APIs only.
- robots.txt is read for every host, including `Crawl-delay`, by RFC 9309 (the longest matching rule wins). If robots.txt cannot be read (a server error, a login wall, a bot check, a redirect to a web page), nothing on that host is fetched.
- Private, loopback and link-local addresses are never fetched, even when a page links to one.
- The user agent says who we are: `PlansyDiscoveryBot/0.2 (public pages only; honours robots.txt and opt-outs)`.
- At least 5 seconds between requests to one host (`--min-interval`).
- A 401, 403 or 429, a captcha or bot-check page, or a redirect to a login page stops that host for the rest of the run. We never work around it. Three server errors in a row also stop a host for the run.
- Facts and links only. No posters, photos, captions or long text are copied.
- Phone numbers and emails are removed from all free text. Organiser names that may be a private person are withheld.

## Social sources (Instagram, Facebook Pages, TikTok)

Instagram, Facebook and TikTok are discovery sources through the platforms' official APIs only. No Instagram, Facebook or TikTok page is ever fetched. All four sources are **off** (`enabled = false` in `config/cities/nairobi.toml`), there is no key in git, and no real Meta call is made anywhere in the tests (they use made-up, recorded answers in `tests/fixtures/social/`).

| Source id | Adapter | Reads | List file | Token (environment variable names) |
| --- | --- | --- | --- | --- |
| `ig:business_discovery` | `ig_business_discovery` | The newest posts of public business and creator accounts we name (Instagram API with Facebook Login) | `config/seeds/nairobi-ig-accounts.txt`: one handle per line; add " | personal" after a personal one | `PLANSY_IG_DISCOVERY_TOKEN` and `PLANSY_IG_DISCOVERY_USER_ID` (our own Instagram professional account) |
| `ig:connected` | `ig_connected` | A venue's own posts, after the venue connects its account (Instagram Login, `instagram_business_basic`) | `config/seeds/nairobi-ig-connected.txt`: one line per venue: handle, venue name, token variable name, split by " | " | One variable per venue, named on its line, for example `PLANSY_IG_TOKEN_<VENUE>` |
| `fb_page_connected:nairobi` | `fb_page_connected` | A venue's own Facebook Page, after the venue connects it (`pages_show_list`, `pages_read_engagement`): its upcoming events (dated) and its posts (leads). Meta's Page events edge was not re-checked by plan/10: test with a team Page before promising it | `venues = []` in `config/cities/nairobi.toml`: each `{ id, name, page_id, token_env, account_type = "business", area }` | One variable per venue, named by its `token_env`, for example `PLANSY_FB_TOKEN_<VENUE>` |
| `tiktok_connected:nairobi` | `tiktok_connected` | A venue's own TikTok videos (Display API, `video.list`, a POST), after the venue connects: captions become leads. A trend signal; there is no bulk route | `venues = []` in `config/cities/nairobi.toml`: each `{ id, name, open_id, token_env, account_type = "business", area }` | One variable per venue, named by its `token_env`, for example `PLANSY_TIKTOK_TOKEN_<VENUE>` |

The config holds only the **names** of the variables. A name that is not a plain variable name is ignored. Tokens are never logged: they travel in an `Authorization` header, not in the URL, and any error text has them cut out.

**What a post becomes.** Facts and links only; the caption is never stored. A caption that passes the keyword pre-filter (`prefilter.py`) gives an event lead, or the model-read events when an extractor is set. A caption that announces an opening, move, pop-up or closure gives a venue-change lead. A lead has no date, so it is flagged `social_lead` and always goes to the review queue with the reason "social lead: a person reads the post". It is never auto-published and never rejected for having no date (it is still rejected for the other hard rules, such as a missing title or a place outside the city). Every item has the source, the post link, the licence class and `fetched_at`, and the Instagram handle, so the opt-out list drops it (by venue name or by handle).

**Limits we obey** (plan/10 section 4):

- Rate-limit headers (`X-App-Usage`, `X-Business-Use-Case-Usage`) are read after every call. At `stop_at_percent` (90) or above, or when Meta says when access returns, a 429, or a Meta rate-limit error code, the run stops with a logged reason ("stopped: rate limit ..."). No crash; the rest is read next run, least recently checked first.
- Newest-post check: one call per account, always. For a Facebook Page the same one call also returns the upcoming events' ids and updated times, so a cancelled or retimed event is noticed without a new post. The newest post and the ids already seen are remembered per account in `var/social/<source>-state.json` (ids and times only; written on a real run, not on a dry run). An unchanged account yields nothing new.
- Business accounts only. An account marked `personal` in the list is "not reachable" and never called. An account Meta refuses as not a business account (personal or age-gated) is flagged in the state file and never called again; delete its entry in the state file to try again.
- At most `max_calls_per_run` calls (400). Three failed calls in a row stop the run.
- HTTP goes only through the run's `Fetcher`.

**Before it can run live** (Nilay, plan/10 section 13, all free): finish Meta business verification (step 1); create the Plansy Instagram professional account and Facebook Page and link them (step 2); create a separate discovery app with a privacy policy and data-deletion URL (step 3); pass App Review for `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list` (Business Discovery) and `instagram_business_basic` (venues connect) (step 4). Then put the token and user id in the server's environment (never in git), fill the account list, switch `enabled = true` and run `discovery run --source ig:business_discovery --dry-run` first.

**How the fetcher carries these calls** (`fetch.py`). The official API hosts `graph.facebook.com`, `graph.instagram.com` and `open.tiktokapis.com` are allowed only for a call that carries an `Authorization` header (the social adapters send one; nothing else does). Such a call skips robots.txt (that file governs crawlers of public pages, not token-authenticated API calls), is never cached and never redirected, and keeps every other rule: private addresses, opt-outs, held hosts, spacing between calls and the rest after a 429. The three Meta usage headers (`X-App-Usage`, `X-Page-Usage`, `X-Business-Use-Case-Usage`) reach the adapter, and a 4xx answer from these hosts comes back with its body, so the adapter can tell an expired token (code 190) from other errors. `post(url, headers, json_body)` works under the same rules (TikTok `video.list`). Every other host, and every social page, is refused as before.

Token variables for the three sources: `PLANSY_IG_DISCOVERY_TOKEN`, `PLANSY_IG_DISCOVERY_USER_ID`, `PLANSY_IG_TOKEN_<VENUE>`, `PLANSY_FB_TOKEN_<VENUE>`, `PLANSY_TIKTOK_TOKEN_<VENUE>`.

Tests: `uv run pytest tests/test_social_ig.py tests/test_social_fbtt.py tests/test_social_fix1.py`.

### Instagram hashtag counts (`ig:hashtag`)

**What it does.** Once a day it asks Meta's official Hashtag Search how many posts in the last 24 hours carry a venue's or an event's **own** hashtag, and writes one buzz observation per place or event and local day (`family` instagram, `channel` hashtag, `voice_key` `*`). It keeps counts only: it asks Meta for `id,timestamp` and nothing else, and reads nothing else from an answer. No caption, username, owner, post link or picture is stored anywhere. Post ids stay in the state file (`var/social/ig-hashtag-state.json`) for three days, only so a post read twice is counted once. It gives leads for the buzz label, not a feed, and it adds no events or places.

**It is off twice.** `enabled = false` and `app_verified = false` in `config/cities/nairobi.toml`. Both must be `true`. With either off, with `PLANSY_IG_DISCOVERY_TOKEN` or `PLANSY_IG_DISCOVERY_USER_ID` unset, or with the source paused, opted out or purged, nothing is called and the command prints one "skipped" line and exits 0.

**The hashtag list.** `config/seeds/nairobi-ig-hashtags.txt`, one line per hashtag: `hashtag | place or event | item id | public name`. It ships empty: no tag is yet proven to be a venue's or event's own. Area and theme tags are out of scope. A line whose item is unknown, not live, taken down, on the opt-out list (by name) or on `ranking.buzz_optouts` is never searched and writes nothing.

**The one daily command** (for the scheduler in `infra/jobs/`; the tick never runs this source):

    uv run discovery ig-hashtags --city nairobi        # add --dry-run to list what would be searched, calling nothing

Exit 0 when it ran, skipped or stopped for a rate limit; exit 1 when a person must act (token refused or expired, the API failing three times in a row, or an unreadable state file).

**Limits we obey.**
- 30 different hashtags per account in a rolling 7 days (Meta). Fetching media counts as a query, even with a cached hashtag id. The time each hashtag's slot began is written to the state file **before** the call, so a 31st different hashtag is never called inside 7 days, also after a restart. An unreadable state file means no call at all. The setting `unique_hashtags_per_7_days` can lower the limit, never raise it above 30.
- Hashtag ids are cached for good (Meta: ids are static and global).
- Paging follows Meta's `after` cursor, up to `max_pages_per_tag` (5 pages of 50). Meta's `next` URL is never used, so a token can never reach a URL.
- The same stops as the other Instagram sources: usage headers at 90%, HTTP 429, Meta rate-limit codes, an expired token (code 190), three failed calls in a row, and `max_calls_per_run` (120). A tag Meta refuses (for example a "sensitive" tag) is skipped and the run goes on.

**What Meta's pages say** (read 8 Dec 2026; not re-checked since):
- Hashtag Search guide (developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search) and the `ig_hashtag_search` and `recent_media` reference pages: App Review is required for the feature "Instagram Public Content Access" and the permission `instagram_basic` (plus `pages_read_engagement`, `business_management` or `ads_management` if the Page role came through Business Manager). "You can query a maximum of 30 unique hashtags on behalf of an Instagram Business or Creator Account within a rolling, 7 day period." Repeat queries "will not reset its initial query 7 day timer". "Fetching media for a hashtag counts as querying it." `recent_media` "only returns media objects published within 24 hours", public posts only, no ads, at most 50 per page, and "You cannot request the `username` field". No emoji hashtags; "sensitive or offensive" hashtags get a generic error. The guide shows no "last updated" date.
- Meta Platform Terms (developers.facebook.com/terms, "Last updated February 3, 2026"). Section 3.a.iii bars "Processing Platform Data to perform, facilitate, or provide tools for surveillance. Surveillance includes the Processing of Platform Data about people, places, groups, or events for law enforcement or national security purposes." Plansy's use (counting posts on a venue's or event's own tag, for a buzz label) is not for law enforcement or national security, so the clause as written does not forbid it. Section 3.d.i.1: "Update or delete Platform Data promptly after receiving a request from us or the User to do so". Section 3.d.i.2 also asks us to delete Platform Data when it is no longer needed for a legitimate business purpose. Aggregated data is exempt only from the user-deletion duty (3.d.i.2.d), so a Meta request still means delete everything. Not checked word for word: the definitions in sections 10 to 12 (whether "Platform Data" includes aggregated counts). **Legal should read 3.a.iii and 3.d before switch-on**, as plan/18 says.

**Before Nilay switches it on** (all free; Nilay's own Meta app and account; agents never create them):
1. Finish Meta business verification for the app.
2. Link the Plansy Instagram professional account to its Facebook Page.
3. Pass App Review for "Instagram Public Content Access" and `instagram_basic`, with the privacy policy and data-deletion URL in the app.
4. Put `PLANSY_IG_DISCOVERY_TOKEN` and `PLANSY_IG_DISCOVERY_USER_ID` in the server's environment (never in git).
5. Add each tag to the hashtag list with the place or event it belongs to, only when the tag is the venue's or event's own (shown on its page, posters or account). At most 30.
6. Have legal read the Platform Terms clauses above.
7. Set `enabled = true` and `app_verified = true`, run `discovery ig-hashtags --city nairobi --dry-run`, then add the daily command to the scheduler.

**Off switch.** Set `enabled = false` (or `app_verified = false`), or pause the source in the console. The next run calls nothing and needs no token. The daily command still has to run: even when it is skipped, it deletes the rows of opted-out or taken-down items and the rows older than the buzz reads, and drops their state entries (a dry run deletes nothing).

**Takedown and Meta deletion requests.** Within 24 hours:
1. `discovery purge-source --source ig:hashtag --reason "<who asked>"` deletes every hashtag row of the source: in the local store directly, and in the database through a trigger on `discovery_sources.opted_out` (migration `20261209113000_pdmeta_hashtag_buzz.sql`). A staff purge in the console (`private.purge_source`) deletes them too (b46_01). After a discovery purge the source stays stopped: the next `ig-hashtags` run reads `discovery_sources.opted_out` as well as the console's switches, calls nothing, and empties the day totals and post ids in the state file. The database also refuses the write (`ranking.record_hashtag_buzz` accepts no opted-out source).
2. Delete `var/social/ig-hashtag-state.json` on the server only if you want the whole file gone; step 1 already clears its day totals and post ids. It keeps the hashtag ids and slot times, because Meta's 30-hashtags-in-7-days limit still counts slots already used.
3. For one venue or event only: remove its line from the hashtag list, or add it to `ranking.buzz_optouts` or the opt-out list by name, or take the item down (`discovery takedown`). Its hashtag rows are deleted, not left to fade: the `discovery takedown` command deletes them from the local store at once; on the database, and for the other routes, the next daily `ig-hashtags` run deletes them, also while the source is switched off, paused or has no token, as long as the command runs (`ranking.delete_hashtag_buzz`, which touches only the hashtag rows of the ig_hashtag source) and drops the item's day totals and post ids from the state file. To delete at once on the database, run the daily command by hand. The slot history stays, so a delete frees no hashtag slot.
4. Old rows: each daily run also deletes hashtag rows older than the buzz job reads (36 days: 4 baseline weeks + the 7-day window + 1 day; `ranking.prune_hashtag_buzz` reads the numbers from the `ranking.buzz` config), so they do not pile up or reach the warehouse for good.
5. Answer Meta, or the person who asked, with the time it was done.

The discovery database role has no execute on `ranking.record_buzz`. It can call only `ranking.record_hashtag_buzz`, which stores family instagram, channel hashtag, no link, no voices and no flags whatever the batch says.

Tests: `uv run pytest tests/test_ig_hashtag.py`. Database test (server, Docker): `packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql`.

## Confidence score

From `docs/product/16`:

```
confidence = 0.30 x source_reliability
           + 0.20 x field_completeness
           + 0.20 x cross_source_agreement
           + 0.15 x ticket_or_venue_link_check
           + 0.15 x venue_known_and_verified
           - penalties
```

| Part | How it is worked out |
| --- | --- |
| Source reliability | Claimed venue or partner 1.0; ticketing page and structured markup 0.9; organiser calendar 0.8; vendor 0.8; venue site and curated social 0.75; venue form 0.75; promoter form 0.7; news 0.7; web search 0.5; user or forwarded poster 0.4. Lowered by the share of that source's items people had to correct (up to half). |
| Field completeness | Events: title, date, time, venue, category. Places: name, category, location, address, a contact or hours. |
| Agreement | 1 when two or more independent sources agree on date, time (within an hour) and venue; 0.5 for one source; 0 when they conflict. |
| Link check | The ticket or venue page loads and mentions the item (1), fails with 404 (0), or could not be checked (0.5). A place with a Google place ID and no website counts as 1. |
| Venue known | 1 for a verified venue we know, 0.5 known but not verified, 0 new. |
| Penalties | Ambiguous date 0.2; poster readers disagree 0.2; more than 6 months out 0.1; price looks wrong 0.1; source not read for 48 hours (events) or 90 days (places) 0.1. |

### Decisions

| Score | What happens |
| --- | --- |
| 0.90 and above | Publish, with its source. 5% are picked for a daily spot check. |
| 0.60 to 0.90 | A person checks it. Events in the next 48 hours are due within 2 hours. |
| Below 0.60 | Held for 7 days, then dropped unless a second source raises it. |

Rejected whatever the score: no title, no date, already over, online only, outside the city, already cancelled.

Always sent to a person whatever the score: the first 20 items from a new source; opening soon, pop-ups, chef moves, moves and closures (a closure also needs two independent signals); a new venue; private-looking parties; anything aimed at children; free events at unknown venues; payment to a personal M-Pesa number; business events with paid registration above KES 10,000 or no named organiser; claims of government or big-brand partnership; poster reader output that had unexpected fields; possible duplicates.

## Freshness

`discovery recheck` re-fetches the ticket or venue page of every item that is due.

- Events: hourly in the 6 hours before start, every 3 hours on the day, daily in the next 7 days, weekly further out. Business events also 14 and 3 days before. Every weekend event once more on Thursday and Friday afternoon.
- Places: weekly for busy venues, monthly for the rest. Dated claims ("opens 15 Dec") 48 hours before.
- What it looks for: schema.org `eventStatus` and offer availability first, then "sold out", "cancelled", "postponed", "moved to", "new date", and a 404 or 410.
- Cancelled: the event leaves the feeds and its page stays 7 days. Sold out: stays, labelled. Moved, postponed, removed, or a venue that says it closed: goes to a person. A venue is never marked closed automatically.
- A cancelled or moved event whose page later looks normal again goes to a person before it returns to the feeds.
- What a re-check found is kept (`checked_status`), so the next run does not undo it while the sources catch up. An item with an open human check never goes live without a person.
- A sweep closes cancelled pages after 7 days and drops held items after their 7 days.
- Every item has `last_checked`. An event in the next 3 days not re-checked for 48 hours is marked stale ("Not re-checked yet").

## Takedown and opt-out

- `config/optout.json` lists opted-out domains, URLs, venues, organisers and Google place IDs. The fetcher and every adapter honour it.
- `discovery takedown` hides the item and all its source links at once, closes any queue entry, logs the request and completion times, and adds the target to the opt-out list so it never comes back. It runs in well under a minute; the promise is 24 hours.
- `discovery purge-source` removes one source everywhere. Records with other sources are rebuilt from those sources' own facts; records with only that source are hidden. This is the vendor kill switch from `docs/product/08`.

## Storage

- Local: SQLite at `var/discovery.db` (not in git).
- Production: Postgres, the tables from `supabase/migrations` (`b08_12` folded B02's SQL in; `b26_01` adds the listing and candidate links, run numbers, alerts, night reports, page state and the model queue). Set `DISCOVERY_DATABASE_URL` or pass `--database-url`; every command then works on the real store and the live writer runs after it. The same `Store` class speaks both databases (`db.py`).
- History is kept: every change writes a row to `discovery_history`; merges, takedowns and re-checks are append-only.

## Add a source

1. **Same kind as an existing adapter** (another iCal feed, another seed page): add the URL to `config/cities/<city>.toml` or `config/seeds/<city>-jsonld.txt`. Check its robots.txt first. Done.
2. **New kind of source:**
   - Add `src/discovery/adapters/<name>.py` with a class that subclasses `BaseAdapter`, sets `name`, and implements `fetch() -> list[RawItem]`. Fetch only through `self.ctx.fetcher`. Put facts in `fields` using the field names in `normalise.py`, say where each came from in `evidence`, and put signals in `flags` (for example `personal_mpesa`). Free text you need for detection goes in `fields["_text"]` (scrubbed, never stored).
   - Register it in `adapters/__init__.py` (`REGISTRY`).
   - Add a `[[sources]]` block to the city config with `id`, `adapter`, `source_type` (sets reliability), `licence`, `risk_tier` and `onboarded = false`.
   - Add a fixture under `tests/fixtures/` (no personal data, fictional venues) and a test.
3. **New vendor format:** add a mapper to `FORMATS` in `adapters/vendor.py` and set `format = "<name>"` in the config.
4. Set `onboarded = true` only after a person has checked the source's first 20 items.

## What is stubbed

- **Model:** no key. `extract.Extractor` queues what rules cannot read and sends nothing (`waiting_for_key` in each tick's output); `StubProvider` answers from recorded readings in tests. A real provider implements `ModelProvider` (`submit_batch`, `poll_batch`); there is no tools parameter anywhere. `provider_from_env` gives none without `DISCOVERY_MODEL_API_KEY`, none while zero spend is on, and none at all today (no paid provider is built). With zero spend on, the schedule drops any provider it was given, except the reader on our own server (next point).
- **Reader on our own server (off):** pages with no markup can be read at no cost by a small open model served on our own server. The setting is a `[reader.local]` table in the city file: `endpoint` (the chat-completions address, on this machine or on a host named in `own_hosts`), `model`, `nightly_page_cap` (default 20), `page_timeout_seconds` (default 60) and `own_hosts`. It is off: `config/cities/nairobi.toml` has no such table, and without an endpoint nothing in the service behaves differently. No model is installed; choosing and installing one is a later, held step, and every test uses a fake endpoint. When it is on, `LocalModelProvider` sends one page at a time with no tools and no key, `validate()` decides what is kept, every item still goes to a person, and the cost is always 0. It sends only inside the night window, at most the nightly cap (counted across ticks from `discovery_extractions`), and at most 10 minutes of work in one tick. An endpoint on a known paid model host is refused even if it is listed in `own_hosts`; that list is a guard, not a proof. When the server gives no answer (time-out, broken connection, HTTP 5xx) the page goes back to waiting and still counts for tonight, three of these in a row stop the reader for that tick, pages never tried go first next time, and one `local_reader_silent` alert stays open until the server answers (a waiting page still expires after 14 days).
- **Poster reader:** `StubPosterReader` reads a saved reading next to each poster. Plug a real vision model in by implementing `PosterReader.read()`.
- **Vendor import:** reads an Apify export file. There is no vendor key or account.
- **Known venues:** comes from published places in the store, plus a state file (`--state`). B01's verified places will feed this.

## Layout

```
config/cities/nairobi.toml   sources and rules for Nairobi
config/seeds/                seed pages for the JSON-LD adapter
config/optout.json           opt-out list
sql/                         Postgres tables and grants (to merge into supabase/migrations; 002: top-300 views)
src/discovery/
  adapters/                  one file per kind of source
  fetch.py                   polite, logged-out fetching
  normalise.py               Event and Place shapes
  dedupe.py                  merging and the venue registry
  scoring.py                 confidence score and rules
  freshness.py               re-check schedule and status detection
  store.py                   SQLite store, takedown, purge
  pipeline.py                one run, start to finish
  cli.py                     the discovery command
tests/fixtures/              saved feeds and pages (synthetic, no personal data)
```
