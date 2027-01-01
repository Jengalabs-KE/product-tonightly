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
| Browser pages | `render.py` | A headless browser (plain Playwright, optional group) only for cleared hosts in `[render] browser_allow` (empty: none). Not installed by default |
| Venue clearance | `clearance.py` | Venue pages only for sites cleared one by one (`config/seeds/<city>-clearance.toml`) |
| Monitoring | `monitor.py` | Alerts in `discovery_alerts` (blocked or empty source, budget, breakers, unfinished night, schedule stopped, opt-out violation, queue overdue, writer errors), to a log and an optional webhook |
| robots.txt | `robots.py` | Read by the standard (RFC 9309, longest match), not Python's first-match parser |
| Personal-data scan | `pii.py` | `discovery pii-scan` proves nothing personal is stored |

### Switch the schedule on (staging)

1. `uv sync` in `services/discovery`.
2. Put the database URL in `~/.config/plansy/discovery-nairobi.env` (never in git): `DISCOVERY_DATABASE_URL=postgresql://...`. Optional: `DISCOVERY_ALERT_WEBHOOK=https://...` (any JSON endpoint ops chooses).
3. `bash deploy/install-cron.sh nairobi` (every 15 minutes; `--remove` takes it out; `--print` shows it).
4. After a week: `discovery report --nights 7`. Anytime: `discovery health` (exit 1 when the schedule stopped or a critical alert is open), `discovery alerts`, `discovery pii-scan`.

Staff can pause the model reader in the console (Agents: extraction, the city, or everything). It then sends nothing and uses no reading; waiting pages stay in the queue until the pause is lifted. Fetching and the rules go on. It needs migration `20261224070300`.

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
uv run discovery run --source luma --city nairobi --dry-run        # live public Luma feed; needs DISCOVERY_DATABASE_URL
uv run discovery run --source all --city nairobi --dry-run \
    --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00      # offline, every adapter
```

Add `-v` to see each score part and every page fetched, or `--json` for machine-readable output.

**A command that asks real pages needs the database.** The limit of one read an hour per page, the sites that rest after a refusal and the opt-outs live there. Without `DISCOVERY_DATABASE_URL` such a command does not start, and says why. A dry run needs it too: it asks the same sites. It writes no findings, but it does leave its marks of what was read and which site refused. On a machine without the shared database you can name a file of your own with `--db FILE`: the limit then holds for the runs on that file only, so never do it where the schedule runs. Runs with `--fixtures` ask nothing and need no database.

Other commands:

| Command | What it does |
| --- | --- |
| `discovery run --source all` | Collect, clean, score and save |
| `discovery recheck` | Re-check due items for cancelled, sold out, moved, closed |
| `discovery queue` | List items waiting for a person |
| `discovery resolve --item ID --resolution approved --reviewer ops-1` | Record a person's decision; trains source reliability. `--resolution merged --same-as OTHER_ID` merges a duplicate into the other item |
| `discovery undo-merge --item ID --reviewer ops-1` | Split a wrong merge back into its records; they are never merged again automatically |
| `discovery takedown --domain X` (or `--item`, `--url`, `--venue`, `--organiser`) `--reason ...` | Hide it and its sources now; add to the opt-out list. An Instagram `--url` in any form (any `*.instagram.com` host, any case, location URL with slug) also deletes the trends rows for that tag, location or account and writes the canonical entry; a post or reel URL says it matched no trends target. `--organiser` cannot match a stored Luma event (no organiser is stored) and says so: use `--url` with its Luma link, or `--item`, to take it down now. The next Luma run also takes down that organiser's stored events that are still in the feed |
| `discovery purge-source --source vendor:apify --reason ...` | Kill switch: remove one source everywhere |
| `discovery sources` | List the sources set up for a city |
| `discovery charts` | Music charts: dated genre counts per chart, daily (see "Music charts") |
| `discovery seed-probe --sites-file ../../ops/sources/event-feeds.csv --out var/seed-proposals.json` | Seed finder: reads robots.txt and one page of each listed site once; proposes feeds, schema.org events, event sitemaps and social handles (text only). Writes a proposal file only: every row is `switch: off`, nothing is enabled. No key. It needs `DISCOVERY_DATABASE_URL`: the hourly limit, the resting sites and the opt-outs are read there. Social and Google hosts are never asked |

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
| `luma` | Luma city and calendar iCal feeds | Public. Nairobi: `What's Happening in Nairobi`. The event link comes from the description; the description itself is never stored (it often names private people). No host name is stored: it is checked against the organiser opt-outs first, then forgotten, and a "Hosted by ..." part is cut from the title, after the safety checks have read the whole title. A title that starts with "Hosted by ..." keeps only the words after a colon, or after the closing bracket of "(Hosted by ...)"; otherwise the event is rejected with "no title". The page memory keeps a hash and dates only, so every run reads the real feed. |
| `ical` / `rss` | Any venue or organiser `.ics`, RSS or Atom feed | Format is detected per feed. Handles time zones, all-day events, simple repeat rules (daily, weekly with days, monthly), exceptions and cancelled events. RSS dates come from the RSS event module (`ev:startdate`). |
| `jsonld` | Our public-page reader: schema.org `Event`, `LocalBusiness`, `Restaurant` and similar, plus menu and booking links, on venue pages in a seed list | **Only sites cleared one by one** (below). robots.txt obeyed, rate-limited, logged out. A `Person` organiser is never kept. |
| `vendor` | Google Maps places and reviews from a data vendor (Apify format), read from a JSON export | No vendor key yet. Reviewer names, photos and IDs are dropped. Review text only when the city's `vendor_review_text` switch is on: at most 5 excerpts of 300 characters, shown as "A Google Maps reviewer". |
| `poster` | Posters forwarded with consent, read by a vision model | Interface plus a stub reader (no AI key yet). The model's output is checked against an allowed list of fields. A second pass runs when the first is unsure. Images are never stored, only a hash. |
| `submissions` | The Submit form: users, venues, promoters | The submitter's own contact details are never read. Phone numbers are kept only on a place sent by the venue itself. In production B31 writes form submissions to the queue itself; this adapter is not crawled by the schedule. |
| `ticketing` | Ticketsasa, Mookh, Quicket public pages | Per-site rules (B26). Event links from a public listing page or the sitemap; every event page through change detection. Ticketsasa's markup price is a placeholder, so its price comes from the event page's visible text. **Each site is off (`enabled = false`), and switching one on also needs a recorded permission (see "Event sources" below).** Mookh: public pages only, never `/api/`. |
| `whatsapp_posters` | Posters forwarded to the WhatsApp number (B22) | The live writer queues each for the curator; with a model key the reader fills the fields first. |
| `ig_business_discovery` | Newest posts of a list of public Instagram business and creator accounts, through Meta's official Business Discovery API | **Off.** See "Social sources" below. Needs the Meta app and App Review. |
| `ig_connected` | A claimed venue's own Instagram posts, with that venue's own token | **Off.** See "Social sources" below. |
| `eventbrite` | Events of listed Eventbrite organisations, venues or single events, through the official Eventbrite API | **Off.** See "Eventbrite" below. Never an eventbrite web page. |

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

## Our public-page reader: venue pages, cleared one by one

The `jsonld` adapter reads a venue's own menu, hours and events pages (plan/19 item 2.5). It is not a new crawler: every rule above still applies, and one more comes first: **a page is read only when its site is cleared.**

**The clearance list** is `config/seeds/<city>-clearance.toml` (`clearance.py` loads it). One `[[site]]` per site: its exact host, the page paths we may read (`allowed_paths`), paths we never read (`blocked_paths`), what robots.txt and the terms say, the date checked, where that was read, and `cleared = "yes"` or `"no"` with the reason.

- A page whose host is not listed, is listed with `cleared = "no"`, or whose path is not under an allowed path is never fetched, rendered or replayed from memory. It is counted and named in the run report ("VENUE PAGES NOT CLEARED, NOT READ"), and it is not an error.
- Clearance is per exact host. `www.` is a different host; so is any subdomain or look-alike. A redirect is checked again at every hop: a cleared page that moves to an uncleared host or path is not read.
- A missing or broken list clears nothing: no venue page is read.
- Clearance never overrides robots.txt, opt-outs, the 5-second gap or a block. A cleared site that answers 401, 403 or 429, shows a bot check or sends us to a login page stops exactly like any other.
- The run's link check does not open an uncleared page for an item that only venue pages vouch for.

Nairobi today (from `knowledge/research/2026-12-explore-source-facts.md`, table B, 3 Dec 2026): **cleared**: none. Westgate (`westgate.co.ke`, open pages under `/movies/` only, never its booking paths) is held until Nilay says yes to reading cinema film times; its seed line is commented out. **Not cleared**: the other 24 sites, mostly because their terms could not be read ("ask the founder"). KICC's events page stays in the seed list and is not read until KICC is cleared. The re-check jobs (nightly and top 300) follow the same list: a stored item only venue pages vouch for is not re-read when its site is not cleared.

**To clear a site:**

1. Read its robots.txt and its terms, logged out, in a browser or with one plain request each. Never get round a bot check, a certificate error or a login to read them.
2. Add a `[[site]]` entry with what you read, the date and where. Set `cleared = "yes"` only when robots.txt allows the pages and the terms do not bar reading facts. Anything else is `"no"` with the reason. Nilay decides every "ask the founder" case.
3. List only the paths you checked in `allowed_paths`, and robots.txt's barred paths in `blocked_paths`.
4. Add the site's pages to `config/seeds/<city>-jsonld.txt`. The old form, one URL per line, still works. The new form names the kind and the venue: `https://example.co.ke/menu | menu | Example Venue` (kinds: `menu`, `hours`, `events`). A home page is rarely the right page.

**What it reads, by rules (no model):** schema.org opening hours, the business phone in `LocalBusiness` markup (never a number from page text), and the menu link and booking link or method (`hasMenu`, `acceptsReservations`, a `ReserveAction`, or a link whose own words say "menu" or "book a table", or a known booking host). No descriptions, menu text or photos are copied. Phone and e-mail links (`tel:`, `mailto:`, WhatsApp) are never kept.

**Facts with no field yet:** the menu link, the booking link and the booking method stay on the raw record (`menu_url`, `booking_url`, `booking_method`); the place store has no column for them, so they are not saved. Saving them needs a field on `Place` (`models.py`), `normalise.py`, the writer and a migration.

**The browser.** Only for a host on `[render] browser_allow` (empty: none) that is also cleared, and only when the plain page has no markup and next to no text. Playwright is an optional group, imported only when that list is not empty: `uv sync --group browser`, then `uv run playwright install chromium` on the server. If it is not installed, those pages are read as plain HTML and the run says so. The launch is plain: our user agent, the Chromium sandbox on, no extra arguments, a fresh context with no cookies, no service workers, no downloads. Every request the browser makes goes through the polite fetcher and the clearance list; other hosts, images, fonts, style sheets and anything but GET are refused, at most 20 requests a page.

**What the reader never does:** log in, keep cookies, solve or get round a captcha or bot check, use a proxy, rotate addresses or user agents, fake a browser fingerprint, retry round a block, read a social platform's pages, or read a site that is not cleared. No stealth, fingerprint or impersonation package is ever a dependency (`patchright`, `playwright-stealth`, `browserforge`, `impit`, `curl-cffi`, `camoufox`; `tests/test_clearance.py` checks `uv.lock`). No Crawlee or Crawl4AI.

<!-- pdvev: venues' own event pages -->
## Venues' own event pages (`venue_events:nairobi`)

Reads events from a venue's own public event page and the event pages it links to on the same site. **Off** (`enabled = false`). Plan/19 P2 items 2.5 and 2.6; DECISIONS 46.

- **Seed list:** `config/seeds/nairobi-venue-events.txt`, one venue per line: `page URL | venue name | checked YYYY-MM-DD | verdict`. Only the verdict `allowed` is ever fetched. `refused`, `ask-founder`, a missing date, a future date or a check older than `verdict_max_age_days` (365) means the line is skipped. The host of every line that is not cleared is also **held**: no fetcher asks it anything, by any path (a link check of a ticket link that an allowed venue points at, a re-check of a stored event, a redirect), in the nightly run, `discovery recheck` and the scheduled tick (`CityConfig.held_hosts()` reads the seed list). A host with both an `allowed` line and one that is not cleared is not fetched: the stricter line wins.
- **Redirects:** this source's requests stay on the seed's host (`www.` and the bare host are one host). A seed or event page, or its robots.txt, that redirects to another host is not followed, and the other host is not asked anything; a robots.txt that cannot be read that way means nothing is fetched from the venue. Other sources follow redirects as before.
- **How it reads:** Crawlee for Python (Apache-2.0, no extras) runs the queue, one page at a time, no retries, no sessions, no proxy, in memory. Crawlee is not in this service's lock file (it pulls in `impit`): the source runs from `services/scrapers/venue-events`, which has its own. Run it from this folder's environment and it fetches nothing and says so. Crawlee fetches nothing itself: every request goes through our polite fetcher (robots.txt by RFC 9309, at least 5 s per host, Crawl-delay, opt-outs, held and private hosts, stop on 401, 403, 429, a bot check or a login page). Crawlee's own robots.txt reader is off; its HTTP client is replaced by one that refuses every call.
- **What it keeps:** rules only (schema.org JSON-LD, iCal, RSS); no model. Title, start, end, venue, address, price, the event page and the organiser's ticket page. Never a person organiser, performers, phone numbers, emails or images. A ticket link that is a phone number, M-Pesa or chat link is dropped (the event page is kept instead) and flagged.
- **Limits:** `max_pages` (60 a run) and `max_pages_per_venue` (10, seed page included). Only same-host links that look like event pages or calendar feeds are followed; a seed line may add `| links=<regex>` to say which.

**Clear a venue.** Read its `robots.txt` and its terms with our user agent. Add the line with today's date. Write `allowed` only when both clearly allow an honest, logged-out reader; write `refused` when either forbids it; otherwise `ask-founder`. Never guess.

**Switch on.** Nilay's word first. Set `enabled = true` for `venue_events:nairobi` in `config/cities/nairobi.toml`, then try it from `services/scrapers/venue-events`: `uv run discovery run --source venue_events:nairobi --dry-run -v`. The nightly schedule runs in this service's own environment, which has no Crawlee, so scheduling the job from the other folder is part of switching it on. Set `onboarded = true` only after a person has checked its first 20 items.

**Switch off.** Set `enabled = false` (or pause the source in the database: `sources.paused`). Nothing is fetched from the next tick.

**Purge (kill switch).** `uv run discovery purge-source --source venue_events:nairobi --reason "..."` hides everything that came only from this source and stops it being read again. The source must be known to the store (it has run once); before that, switch it off instead.

**Take down.** One event: `discovery takedown --url <event page> --reason "..."`. A whole venue: `discovery takedown --domain <venue site> --reason "..."` or `--venue "<name>"`. Then set that venue's seed line to `refused`. The page or site goes on the opt-out list and is never fetched again. The promise is 24 hours; the command takes seconds.

Tests: `uv run pytest` in `services/scrapers/venue-events`.
<!-- end pdvev -->

## Event sources: what may be read today (plan/18 section 2c)

No ticket or listing site we read clearly allows reusing its listings. So events come from venues,
promoters and cleared venue pages first; the big ticket sites wait for a feed or written permission.

| Source | Today | Switched on when |
| --- | --- | --- |
| Venue and promoter submissions, forwarded posters | **On** (the T51 fallback) | already on |
| Venues' own event feeds (`ical:venues`, `rss:organisers`) | Off; none cleared | site by site, once each feed is cleared |
| Luma city feed (`luma:nairobi`) | **On** (DECISIONS #53, 22 Dec 2026) | already on; feed only, never page reads |
| Ticketsasa, Quicket Kenya | Off | D5: written permission or a feed |
| Mookh | Off | Mookh's written consent (its terms bar copying) |
| KenyaBuzz, Madfun, Myjiji, Hustlesasa, EatOut, Nairobi Restaurant Week | Never read (no parser) | written permission; we may link out meanwhile |
| allevents.in | Never read | its API only, if Nilay buys a licence |
| Eat App | Never read | later, for bookings, after its partner programme |
| Eventbrite | Official API only, off; its web pages are never read | Nilay reads the API terms (see "Eventbrite") |
| Ticketmaster | Not used | not used |

The never-read sites are in `sites.py`: a config, a seed or a fetch that points at them is refused.

**Ticket links.** An event shows only an official ticket page: the ticket site's own event page, or the
venue's or organiser's site (`privacy.ticket_link`). Phone, SMS, email, WhatsApp and Telegram links, link
shorteners and link-in-bio pages, social profiles, and any link carrying a phone number or a till are
dropped. An event whose only way to pay is a personal number or till ("M-Pesa 07..", "send money to",
"tuma kwa", "lipa kwa simu", "Till: 07..") goes to a person and is shown with no payment route; the number
is removed from every field. A Paybill or a business Till next to an official page is fine. The API's
form (`apps/api/src/modules/submissions/queue.ts`) applies the same rule, because it queues directly.

**Switch a ticket site or Luma on** (only after Nilay's yes):

1. Keep the written yes somewhere safe (not in git if it names people).
2. In `config/cities/nairobi.toml`, in that source's block, set `enabled = true` and add
   `permission = { by = "who agreed", date = "YYYY-MM-DD", kept_at = "where the yes is kept", kind = "founder_decision" or "site_consent" }`.
   A ticket site needs `site_consent`, the site's own yes.
   Without all four, the source is refused before any fetch.
3. Run `uv run discovery run --source <source id> --city nairobi --dry-run` and check the events.
4. Commit the config change; the next night reads it.

**Switch one venue feed on:** set `enabled = true` on `ical:venues` (or `rss:organisers`) and add the feed
to its `cleared` list, `cleared = [{ url = "...", note = "who cleared it, when, why" }]`. Only cleared URLs
are read; the rest of the list waits. Then dry-run as above.

**How many events do we have?** `uv run discovery events-coverage --city nairobi` counts live events that
start between now and midnight at the end of day 14 (Nairobi time), by area (every area listed, zeros
too, plus "no area") and by source. Cancelled, postponed and past events are left out. Counts only.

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

**How the fetcher carries these calls** (`fetch.py`). The official API hosts `graph.facebook.com`, `graph.instagram.com` and `open.tiktokapis.com` are allowed only for a call that carries an `Authorization` header (the social adapters send one; nothing else does). Such a call skips robots.txt (that file governs crawlers of public pages, not token-authenticated API calls), is never cached and never redirected, and keeps every other rule: private addresses, opt-outs, held hosts, spacing between calls and the rest after a 429. The three Meta usage headers (`X-App-Usage`, `X-Page-Usage`, `X-Business-Use-Case-Usage`) reach the adapter, and a 4xx answer from these hosts comes back with its body, so the adapter can tell an expired token (code 190) from other errors. `post(url, headers, json_body)` works under the same rules (TikTok `video.list`). Every other host, and every social page, is refused as before. `www.eventbriteapi.com` is on the same list (see "Eventbrite"). An API host asked without a token is refused, not crawled as a web page.

Token variables for the three sources: `PLANSY_IG_DISCOVERY_TOKEN`, `PLANSY_IG_DISCOVERY_USER_ID`, `PLANSY_IG_TOKEN_<VENUE>`, `PLANSY_FB_TOKEN_<VENUE>`, `PLANSY_TIKTOK_TOKEN_<VENUE>`.

Tests: `uv run pytest tests/test_social_ig.py tests/test_social_fbtt.py tests/test_social_fix1.py`.

## Instagram trends job (P2, decision 46)

A slow, separate job that counts how much Nairobi posts about going out. It is **the one logged-in exception**: under decision 46 (Nilay, 8 Dec 2026, "I take the terms-of-service risk") it reads Instagram with the Plansy business account's own saved session. Nothing else changes: `fetch.py` still refuses every social host and `sites.py` still marks Instagram "never read"; no other adapter can reach Instagram.

**What it reads:** the hashtags in `config/trends/nairobi.toml`, each venue's location page, and each venue's own account (only if its profile says business or creator; otherwise it is skipped and only "skipped" is recorded).

**What it keeps:** posts per hashtag per day, posts and different posters per venue per day, posts per area per day (Nairobi days), and the dates of the venues' own posts. Each row has its source tag and provenance (source `ig:trends`, what was read, when, run id, licence class, tool and version). It never keeps a poster's name, handle, id, photo, caption, comment, tag, place point, post id, shortcode or link, and Instaloader downloads nothing to disk. Poster ids are counted in memory and dropped. A venue with a Plansy place id also gets a row in `ranking.buzz_observations` (family `instagram`, voice `*`, no link). Trending reads only mentions and posters, so these rows cannot make a place trend.

**How slow:** at most 300 requests a day (every request the library makes counts; the code never allows more than 500), a random wait of 30 to 180 seconds between requests (never under 30), 40 requests or 50 minutes per run, one run at a time. The next run starts with the target read longest ago.

**At the first sign of trouble it stops for good:** a challenge, checkpoint, "please wait", feedback-required, 400, 401, 403, 429, a login redirect or any answer it cannot read. No retry, no back-off (Instaloader's own retries and waits are switched off). It writes `var/trends/nairobi/halt.json`, an alert file next to it, a critical alert (log, `DISCOVERY_ALERT_WEBHOOK`, the alerts table), and runs `PLANSY_TRENDS_ALERT_CMD` if set. Only a person clears it.

### Nilay's login step (once, on the server)

1. As the user that runs the job: `instaloader --login <the Plansy account>`. Type the password and the code yourself. This saves `~/.config/instaloader/session-<account>`. Agents never see or type the password; the job never logs in.
2. Put `PLANSY_TRENDS_IG_USER=<the account>` in `~/.config/plansy/trends-nairobi.env` (never in git). Optional there: `DISCOVERY_DATABASE_URL`, `DISCOVERY_ALERT_WEBHOOK`, `PLANSY_TRENDS_ALERT_CMD` (a command that reaches the Mac orchestrator; it gets the alert text as its last argument, no shell).

If the session file is missing, empty or logged out, the job says so in one line, names the file and exits 2. It makes no request.

### Switch it on, kill it, clear a halt, take something down

| What | How |
| --- | --- |
| Install | `uv sync --extra trends` (Instaloader is an optional group; the nightly pipeline runs without it) |
| Look first | `discovery trends run --dry-run` (reads the config, says what it would read; no request) |
| Switch on | set `enabled = true` in `config/trends/nairobi.toml`, then name `igtrends` in `JOBS_SOURCES_ON` (infra/jobs/jobs.env) and run `bash infra/jobs/install-cron.sh`, or by hand `bash deploy/trends-cron.sh nairobi --install` (hourly, through the job runner so a failure alerts; not installed by any build) |
| Kill now | `discovery trends kill` (a kill file; checked before every request). `--off` removes it. Or `enabled = false`, or pause the source `ig:trends` in the console |
| See state | `discovery trends status` |
| Clear a halt | log in to the account in a browser and clear what Instagram asks, then `discovery trends resume --reviewer <your id>` |
| Take down | `discovery trends takedown --hashtag X` or `--handle X` or `--venue X --reason "..."`: deletes the stored counts, dates and buzz rows now, adds it to `config/optout.json`, logs it in `discovery_takedowns`. `discovery takedown --venue X`, `--url U` and `--domain instagram.com` also delete this job's rows (an Instagram hashtag, location or profile URL covers that one target; the domain covers all) and stop later reads. A takedown made while a run is going counts at once: the run reloads the opt-out file and `discovery_optouts` before each target and again before saving, so a target taken down mid-run is not requested, and the answer to one being read is dropped, not saved |
| Remove everything | `discovery purge-source --source ig:trends --reason "..."` (the source's rows go in SQLite and in Postgres, trigger `pdig_01`) |

**Licence:** Instaloader 4.16.1, MIT (read in the installed package, `instaloader-4.16.1.dist-info/licenses/LICENSE`). Not AGPL; it still runs as its own job.

Tests: `uv run pytest tests/test_trends.py tests/test_trends_library.py` (a fake Instagram with made-up people; no network).

## Music charts (Apple Music and Spotify, Kenya)

Later suggestions for music nights need to know what kind of music is charting. `charts.py` reads a country's chart where an allowed free route exists and stores dated trend counts. **Both sources are off today**, for the reasons below.

**What is stored**, per chart and chart date: the source tag, the chart link, a licence or terms note, a credit line, the fetch time, the country, and the track counts by genre (`afro`, `hip_hop`, `rnb_soul`, `pop`, `gospel`, `reggae_dancehall`, `electronic_dance`, `rock`, `latin`, `jazz_blues`, `country`, and `other` for anything unknown). Per entry: rank, the store's public track id, a link built from that id, and the mapped genre. Never artist names, track titles, artwork or anything about listeners. Tables: `discovery_music_charts`, `discovery_music_chart_entries`, `discovery_music_feed_state` (migration `20261209112000_pdmus_music_charts.sql`; SQLite makes the same tables locally).

### Terms verdicts (checked 8 Dec 2026)

| Source | Route | What we read | Verdict |
| --- | --- | --- | --- |
| `music:apple:ke` | Apple's keyless feed generator: `https://rss.marketingtools.apple.com/api/v2/ke/music/most-played/100/songs.json` (JSON, no key, no login) | [robots.txt](https://rss.marketingtools.apple.com/robots.txt) holds only a comment: nothing is disallowed. The [feed generator page](https://rss.marketingtools.apple.com/) shows no terms and no terms link. The [Marketing Tools site](https://toolbox.marketingtools.apple.com/) links only to Apple's general [site terms](https://www.apple.com/legal/internet-services/terms/site.html). No terms that name the RSS feeds were found. The [Apple Media Services Terms](https://www.apple.com/legal/internet-services/itunes/), section F, say: "You may use the Services and Content only for personal, noncommercial purposes" and "You may not use any software, device, automated process ... to scrape, copy, or perform measurement, analysis, or monitoring of, any portion of the Content or Services". Whether they cover these feeds is not stated. Not read: section Q (Apple Music) in full, and the [linking policies](https://performance-partners.apple.com/linking-policies). The Apple Music API needs a paid developer token: not used. | **unclear: off.** The reader is built and tested on a made-up fixture only. |
| `music:spotify:ke` | [charts.spotify.com](https://charts.spotify.com/charts/view/regional-ke-daily/latest) (the old `spotifycharts.com` redirects there), or the Spotify Web API | `charts.spotify.com/robots.txt` answered 404. The chart page is built by script; the logged-out page shows no chart and no download. The [Developer Terms](https://developer.spotify.com/terms) (section IV 2.1) forbid "crawling" or "scraping ... by automated means (including bots, scrapers, and spiders)", and (IV 3.1.1) "you may not create persistent copies of, store, aggregate or create compilations or databases of Spotify Content", where Spotify Content includes metadata. Every Web API call needs a token from a [registered app](https://developer.spotify.com/documentation/web-api/concepts/authorization) (an account). | **forbidden: off.** No reader is built. |

**What Nilay would have to do to switch one on.** Apple: get written confirmation from Apple (or a licence such as the Apple Music Feed through the partner programme) that storing daily genre counts of the public chart is allowed, then set `verdict = "allowed"` with the date and link, and `enabled = true`. Spotify: there is no free route; it would need Spotify's written permission to store chart data, plus a registered developer app (an account, which agents may not create). Until then it stays a written verdict.

### Run it (the scheduler calls this once a day)

```bash
uv run discovery charts --city nairobi                     # daily; with DISCOVERY_DATABASE_URL set it writes Postgres
uv run discovery charts --city nairobi --dry-run \
    --fixtures tests/fixtures/charts --now 2026-12-07T09:00:00+03:00   # offline, made-up feed, saves nothing
```

Exit code 1 when a source was blocked, failed or rejected (the alert is raised too); 0 otherwise, including "off" and "unchanged".

- **Polite fetching:** through `PoliteFetcher`: robots.txt by RFC 9309, user agent `PlansyDiscoveryBot`, at least 5 s per host, and a robots.txt refusal, 401, 403, 429 or bot check stops the source (the host rests at least 24 hours). Charts change daily, so the job checks at most daily.
- **Unchanged feed:** the ETag is sent back (`If-None-Match`); a 304 or the same bytes as last time is not parsed again. A chart date already stored is never written again.
- **Bad feed:** malformed, empty, fewer than `min_entries` entries, or fewer than `min_share` of the last stored chart: nothing is written and an alert (`music_chart:<source>:rejected`) is raised: in `discovery_alerts` on Postgres, plus the log and webhook as the other alerts; locally a line in `var/alerts.log`. A dry run only prints it.

### Switch a source on or off

1. `enabled` in `[[music_charts]]` of `config/cities/nairobi.toml` (default off). The loader refuses `enabled = true` unless `verdict = "allowed"` and the source has a reader. Each source carries `verdict_date` and `verdict_links`.
2. In the database, staff's switches on the source's `sources` row (key = the source tag): `paused` stops it; `opted_out` stops it for good. `discovery_sources.opted_out` stops it too. All are read before any request, and the database refuses chart rows from a stopped source (error 55000).

### Takedown

`discovery purge-source --source music:apple:ke --reason "..."` removes every chart, entry and feed state row of the source and leaves it stopped (`discovery_sources.opted_out`), so a later run makes no request and cannot bring rows back. The database purge (`private.purge_source` on the `sources` row) does the same through a trigger on `purge_runs`. Both finish in seconds; the promise is 24 hours. Re-enabling needs a person to clear the opt-out on purpose.

Tests: `uv run pytest tests/test_charts.py` (offline); database: `supabase/tests/pdmus_music_charts_test.sql`.

## Eventbrite (official API, off)

Source `eventbrite:nairobi`, adapter `eventbrite` (`src/discovery/adapters/eventbrite.py`). Every record carries the source tag `eventbrite`, the event ID, the event link, the licence class (`eventbrite-api-facts`), the credit "Eventbrite" and the fetch time. **It is off**, and it stays off until Nilay has read the API terms.

### What we could read (8 Dec 2026, logged out)

| Page | What it said |
| --- | --- |
| API Terms of Use: [help article 833731](https://www.eventbrite.com/help/en-us/articles/833731/eventbrite-api-terms-of-use/), which redirects to a sign-in, then [support.eventbrite.com/hc/en-us/articles/34860283116434-API-Terms-of-Use](https://support.eventbrite.com/hc/en-us/articles/34860283116434-API-Terms-of-Use) | **Not checked.** The first link redirects to a sign-in page and the support page answered 403. We read nothing on storing, showing, credit, commercial use or deletion. A second-hand snippet (plan/18) names a section "Scraping or Commercial Use of Site Content is Prohibited". Nobody has read it first-hand. |
| [`https://www.eventbriteapi.com/robots.txt`](https://www.eventbriteapi.com/robots.txt) | HTTP 404: there is no robots.txt on the API host. Calls made with a token skip robots.txt anyway, as for the Meta hosts. |
| [API reference](https://www.eventbrite.com/platform/api) and its [API Blueprint](https://www.eventbrite.com/platform/new/docs/eventbrite-api-v3-public.apib) | Base: "All URLs referenced in the API documentation have the following base: https://www.eventbriteapi.com/v3." Token: "Include the following in your Authorization header … Authorization: Bearer MYTOKEN". Search: "Access to this API was shut down at 11:59 pm PT on Thursday, December 12, 2019." Rate limit: "Hourly rate limit has been reached for this token. Default rate limits are 2,000 calls per hour." Event status "Can be `draft`, `live`, `started`, `ended`, `completed` and `canceled`." Pagination: "Verify that the 'has_more_items' attribute is 'true' before continuing" (next page by `continuation`). |
| `/platform/docs/rate-limits`, `/authentication`, `/events` | **Not checked.** The pages are empty without JavaScript. We found no rate-limit response headers, so the adapter reads `Retry-After` and, if they are present, `X-RateLimit-Remaining` or `X-Rate-Limit-Remaining`. It stops when one of them is 0. |

**Verdict.** The documentation allows reading events with a token for a known organisation (`/organizations/{id}/events/`), venue (`/venues/{id}/events/`, `only_public=true`) or event (`/events/{id}/`). There is no city search. We have not confirmed whether a personal token can read another organisation's public events. The reference says only that "publicly listed" events can be read by any Eventbrite user, and we read that in a summary, not the text itself. Test it with one ID before relying on it. The terms are unread, so the code is built but **ships off**.

### What it does

- It reads only the IDs listed in `connections` in `config/cities/nairobi.toml`. Each entry is `{ kind = "organization" | "venue" | "event", id = "<number>", approved_by = "<who>", approved_on = "YYYY-MM-DD" }`. An entry without who approved it and when is skipped.
- It makes no request when the source is off, when no token is set, when the list is empty, or when the source is paused, opted out or purged. Each skip is logged in plain words, and the exit code does not change.
- It calls official endpoints on `www.eventbriteapi.com` only. The token goes in the `Authorization` header only. It waits at least 5 s between calls, makes at most `max_calls_per_run` calls (60) and reads at most `max_pages_per_list` pages per list (5).
- A 401, 403 or 429 stops the run. So does a `Retry-After` header, or a rate header at 0. A 429 also rests the host for at least 24 hours, longer if `Retry-After` asks.
- When a list is read only in part (an error, a cap or a stop), events it did not see are **not** marked gone.
- It asks only for the `venue`, `category`, `ticket_availability` and `organizer` expansions.
- It keeps the ID, title, start, end, venue name, address, coordinates, city, price or free, currency, category, status (cancelled, sold out) and the event link. It also keeps the organiser's name, but only if it looks like a business. Names that may be a person are withheld by `normalise.py`.
- It never keeps descriptions, images, attendees, orders, or anyone's name, email or phone.
- It keeps Nairobi only: coordinates inside the city box, or a venue whose city is Nairobi. It drops online-only events.
- `fetch.py` allows `www.eventbriteapi.com` only for an https call with an `Authorization` header. Such a call is never cached and never redirected. Without a token the host is refused. Every eventbrite web page stays refused (`sites.py`), with or without a token.
- **Re-checks** (`discovery recheck`) ask `/events/{id}/` on the API and never fetch the event page.
  - `canceled` means cancelled: the event leaves the feeds and its page stays 7 days.
  - A start time that moved by an hour or more, a new venue, or a switch to online means moved, and a person checks it.
  - Sold out is shown as a label. A 404 means removed, and a person checks it.
  - With `enabled = false`, no token, or the source paused, opted out or purged, a re-check makes no API call. While no Eventbrite source is enabled, the city config holds `eventbriteapi.com` (`CityConfig.held_hosts()`), so both `discovery recheck` and the scheduled tick ask nothing.
  - In one run, a 401, 403 or 429, or a good reply with a `Retry-After` or a rate header at 0, stops every later Eventbrite re-check (that reply is still read). The run also makes at most 60 Eventbrite re-check calls (`RECHECK_MAX_CALLS`); the rest wait for the next run.
  - An event that came only from Eventbrite and was not asked is skipped and tried again tomorrow. An event merged with another source (a venue page or another ticket site) is then re-checked on that source's page instead, so a cancellation shown there is still noticed. That page is never an eventbrite site, and calendar or RSS feed files are not used for this.

### Switch it on (Nilay, all free)

1. Read the API Terms of Use while signed in. Check that storing and showing these event facts in Plansy, with the credit "Eventbrite", is allowed. If they forbid it, leave the source off.
2. Make your own private token at `https://www.eventbrite.com/platform/api-keys`. Put it in the server's environment as `PLANSY_EVENTBRITE_TOKEN`, never in git or config.
3. Add the organisation, venue or event IDs that organisers connected or approved to `connections`. Each needs who approved it and the date.
4. Set `enabled = true`. Then unpause the `public.sources` row with key `eventbrite:nairobi`. It starts paused (migration `20261212260000_pdebr_eventbrite_source`). Both switches must be on.
5. Try it without saving: `uv run discovery run --source eventbrite:nairobi --city nairobi --dry-run`. Then let the nightly schedule run it.

**Off again:** set `enabled = false`, or pause the row (staff, B21), or unset the token. Any one of them stops all reads.

**Takedown:** use `discovery takedown --url <event link>`, `--organiser "<name>"` or `--venue "<name>"`. It hides the event at once and adds it to the opt-out list, so a later run drops it before it is stored. `discovery purge-source --source eventbrite:nairobi --reason ...` removes every Eventbrite record and stops the source for good.

Tests: `uv run pytest tests/test_eventbrite.py tests/test_eventbrite_rechecks.py` (made-up recorded replies in `tests/fixtures/eventbrite/`, no network, no key).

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
1. `discovery purge-source --source ig:hashtag --reason "<who asked>"` deletes every hashtag row of the source: in the local store directly, and in the database through a trigger on `discovery_sources.opted_out` (migration `20261212290000_pdmeta_hashtag_buzz.sql`). A staff purge in the console (`private.purge_source`) deletes them too (b46_01). After a discovery purge the source stays stopped: the next `ig-hashtags` run reads `discovery_sources.opted_out` as well as the console's switches, calls nothing, and empties the day totals and post ids in the state file. The database also refuses the write (`ranking.record_hashtag_buzz` accepts no opted-out source).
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

Always sent to a person whatever the score: the first 20 items from a new source; opening soon, pop-ups, chef moves, moves and closures (a closure also needs two independent signals); a new venue; private-looking parties; anything aimed at children; free events at unknown venues; payment to a personal M-Pesa number or till (English, Swahili or Sheng); business events with paid registration above KES 10,000 or no named organiser; claims of government or big-brand partnership; poster reader output that had unexpected fields; possible duplicates.

## Freshness

`discovery recheck` re-fetches the ticket or venue page of every item that is due.

- Events: hourly in the 6 hours before start, every 3 hours on the day, daily in the next 7 days, weekly further out. Business events also 14 and 3 days before. Every weekend event once more on Thursday and Friday afternoon.
- Places: weekly for busy venues, monthly for the rest. Dated claims ("opens 15 Dec") 48 hours before.
- **The same page at most once an hour, whoever asks** (`src/discovery/page_reads.py`): the nightly run, the re-check, the most-viewed places, the link check, a retry, a forward, two workers at once, and Tilly's reader (`services/agents/src/live/page-reads.ts`). The marks are rows in `discovery_host_blocks` whose key starts with `page:`. A read counts when the page is asked for, so a page that fails waits an hour too. Who comes sooner gets what that job kept, with the time those facts were read (never the time of another job's read), or "not looked up again". `Store.join` gives a fetcher all of it, and every job uses it: also `services/venue-crawl`, `nairobi_listings`, `meetup`, the charts, search trends, and the seed finder by hand. A job with no database to share does not start.
- **A pasted link** (Ask's reader, built, not connected) is counted by its path and the parameters known to name a page (`id`, `fbid`, `story_fbid`, `gid`, `eid`, `pid`), so `?x=1` and `?x=2` are one page. Every read leaves a second mark for its path, and only a pasted link looks at it. Both sides are tested on `tests/fixtures/page_reads.json`.
- **A site that refuses rests for everyone.** After a 401, 403, 429, a bot check or a login page the host's row in the same table stops every job and Tilly for 24 hours, robots.txt included. The rows and the opt-outs are asked again before each request, so what arrives during a run counts at once.
- **"Last checked" is the time when the page gave these facts.** A 304 counts, because the page said that nothing changed. Kept facts keep their own time. In a merged event it is the oldest read among the records that gave its title, date, venue, address, price, ticket link, organiser, performers or age limit. **A re-check reads the status only**, so it moves the time on only when the page is still, word for word, the page the facts came from (`PageStates.read_again`): its words and its data blocks. What a data block is stands in one place, `datablocks.py`, for the reader and for this mark. With nothing kept to compare with, the time stays. A listing that a person approved or edited, that has a paused source, or that we join to our find keeps its own facts: its time moves on only when its price, start and whatever else it shows, the organiser too, are what was read (`LiveWriter._shows_what_was_read`). The short text counts too, because it names the price and the venue. While it is one that the program wrote (kept as `own_text` in the history), the next run writes it again from the facts now shown; a text that a person typed is not touched, and holds the time. A find that a person publishes in the console gets the time when it was read, and an event that a find is joined to keeps its own (migration `pxread1_01`). A correction that staff save on an event's page leaves the time as it is (`pxread1_02`). An address that forwards is read in full, never asked "changed since?". `last_seen` of a listing is the time of the read too, not of the run. An error leaves the status and the date alone: only a 404 or 410 is an answer. An unmoved date in a sitemap saves a read for 36 hours at most and never moves the time.
- **No text of a feed is kept** (partner, iCal, RSS): only facts and links. So a feed is read in full each night. Text that an earlier version stored goes at the next run.
- What it looks for: schema.org `eventStatus` and offer availability first, then "sold out", "cancelled", "postponed", "moved to", "new date", and a 404 or 410.
- Cancelled: the event leaves the feeds and its page stays 7 days. Sold out: stays, labelled. Moved, postponed, removed, or a venue that says it closed: goes to a person. A venue is never marked closed automatically.
- A cancelled or moved event whose page later looks normal again goes to a person before it returns to the feeds.
- What a re-check found is kept (`checked_status`), so the next run does not undo it while the sources catch up. An item with an open human check never goes live without a person.
- A sweep closes cancelled pages after 7 days and drops held items after their 7 days.
- Every item has `last_checked` (when its facts were read) and, after a re-check, `checked_at` (when its page was last looked at). The extra weekend check and the stale mark go by the later of the two, so an event whose page changed is not asked again each hour. An event in the next 3 days that nobody looked at for 48 hours is marked stale ("Not re-checked yet").

## Takedown and opt-out

- `config/optout.json` lists opted-out domains, URLs, venues, organisers and Google place IDs. The fetcher and every adapter honour it.
- **One rule compares links** (`src/discovery/optout_link.py`, used by every Python job; the SQL twin is `private.optout_url_key` and its neighbours, the Ask's is `services/agents/src/live/opt-out.ts`). An opt-out works however the link is typed: `http` or `https`, `www.` or `m.`, a port, capitals, `\` for `/`, a doubled or last slash, a closing `*`, `..`, a `#` part, accents and spaces or their `%` codes, a host in letters or its `xn--` code, tracking parameters (`utm_*`, `gad_*`, `igsh`, `igshid`, `fbclid`, `mibextid`, `_rdc`, `_rdr`, `gclid`, `gbraid`, `wbraid`, `srsltid`, `msclkid`, `ttclid`, `mc_cid`, `mc_eid`, `si`, `aff`, `ref`, `_gl`, `_ga*`, `_hsenc`, `_hsmi`, `gclsrc`, `dclid`, `twclid`, `yclid`), the language (`lang`, `language`, `locale`, `hl`). `lu.ma` and `luma.com` are one site. On a social site only `id`, `fbid`, `story_fbid`, `gid`, `set`, `v`, `q` and `u` (and `eid` on the old `event.php`) stay in the spelling when one of them is there. A leading `*.` covers the subdomains. `instagram.com/abc` does not stop `instagram.com/abcdef`. All three are tested on `tests/fixtures/optout_links.json`: change one and you must change the others.
- **Only a parameter that names one thing makes an opt-out narrower:** `id`, `fbid`, `story_fbid`, `gid`, `eid` and `pid`. An opt-out of `/page?id=1` stops `/page`, the pages below it, and `/page` with any other parameter, but not `/page?id=2`. Any other parameter changes nothing: `/page?x=1` stops the same as `/page`, and `https://host/?p=1` stops the whole host. So check the link before you add it: `facebook.com/?x=1` stops all of Facebook, as `facebook.com` does. On an account link of a social site no parameter counts (`instagram.com/abc?hl=en` is the account). An entry saved before this has no parameter and still stops the page with any.
- **A handle typed as a link that names no account** (`facebook.com/profile.php?id=1`, `/p/`, `/people/`, `/pages/`, `instagram.com/p/`) is kept as a URL opt-out: it stops that link only.
- `discovery takedown` hides the item and all its source links at once, closes any queue entry, logs the request and completion times, and adds the target to the opt-out list so it never comes back. It runs in well under a minute; the promise is 24 hours.
- `discovery purge-source` removes one source everywhere. Records with other sources are rebuilt from those sources' own facts; records with only that source are hidden. This is the vendor kill switch from `docs/product/08`.

## Storage

- Local: SQLite at `var/discovery.db` (not in git).
- Production: Postgres, the tables from `supabase/migrations` (`b08_12` folded B02's SQL in; `b26_01` adds the listing and candidate links, run numbers, alerts, night reports, page state and the model queue). Set `DISCOVERY_DATABASE_URL` or pass `--database-url`; every command then works on the real store and the live writer runs after it. The same `Store` class speaks both databases (`db.py`).
- History is kept: every change writes a row to `discovery_history`; merges, takedowns and re-checks are append-only.

## Add a source

1. **Same kind as an existing adapter** (another iCal feed, another seed page): add the URL to `config/cities/<city>.toml` or `config/seeds/<city>-jsonld.txt`. Check its robots.txt first. A feed URL is read only once it is also in that source's `cleared` list with a note. A venue page is read only once its site is cleared in `config/seeds/<city>-clearance.toml` (see "Our public-page reader"). Done.
2. **New kind of source:**
   - Add `src/discovery/adapters/<name>.py` with a class that subclasses `BaseAdapter`, sets `name`, and implements `fetch() -> list[RawItem]`. Fetch only through `self.ctx.fetcher`. Put facts in `fields` using the field names in `normalise.py`, say where each came from in `evidence`, and put signals in `flags` (for example `personal_mpesa`). Free text you need for detection goes in `fields["_text"]` (scrubbed, never stored).
   - Register it in `adapters/__init__.py` (`REGISTRY`).
   - Add a `[[sources]]` block to the city config with `id`, `adapter`, `source_type` (sets reliability), `licence`, `risk_tier` and `onboarded = false`.
   - Add a fixture under `tests/fixtures/` (no personal data, fictional venues) and a test.
3. **New vendor format:** add a mapper to `FORMATS` in `adapters/vendor.py` and set `format = "<name>"` in the config.
4. Set `onboarded = true` only after a person has checked the source's first 20 items.

## Adding a partner feed

A partner is a business that sends us its own events or listing: as an iCal or RSS feed, or as a JSON,
CSV or iCal file read through a settings file (the importer, below). None is signed yet (plan/18). A partner's feed is read only after a **written agreement**: Nilay agrees it and sends the
emails; agents never contact a partner.

1. **Get the written yes.** Keep the signed agreement outside git. Give it a short reference, like
   `PF-2027-001`, and note the date it was signed.
2. **Check the feed.** Public iCal or RSS, https, and its robots.txt allows us. Ask the partner to leave
   people's names, phone numbers and emails out of it: we drop descriptions and never store a person's
   details from a feed, but less in is better.
3. **Add a `[[sources]]` block** to `config/cities/<city>.toml` (there is a commented example at the end
   of `nairobi.toml`):
   - `id = "partner:<short-name>"`, a new id never used before;
   - `adapter = "ical"` or `"rss"`, `source_type = "partner_feed"`, `onboarded = false`;
   - `name`: the partner business, as it should be credited (2 to 80 characters, no email or phone);
   - `agreement = { ref = "PF-2027-001", signed = 2027-01-15 }`: the reference and date only. Never a
     person's name, address or phone; the reference may hold letters, digits and `. _ / -` only;
   - `url` or `urls`: the feed. For the importer use `adapter = "partner"` and
     `settings = "<path to the settings file>"` instead (see below).
4. **Load the config** (`discovery run --dry-run --source partner:<short-name>`). Loading refuses an
   enabled partner feed without `name` and `agreement`, and a reference or name that looks like a
   person's details. A partner feed may stay `enabled = false` without them until the agreement is in.
5. **What the writer does:** the source is stored as type `partner`, licence class `partner`, with
   `name` as the credit. Its values rank below a claimed venue's own answers, our own checks and open
   data (`private.licence_rank`). If a `sources` row with the same id was filed before as another kind,
   the writer does not relabel it (only staff may) and does not read the feed until staff fix it.
6. **Stopping it** works as for any source: staff pause or opt out the `sources` row (it is not read
   from the next run), an opt-out of its domain stops every fetch, `discovery purge-source` removes its
   values, and a takedown is honoured within 24 hours. When an agreement ends, set `enabled = false`
   the same day and purge the source if the agreement says so.

### The importer: a partner's JSON, CSV or iCal file

The settings file format is at the top of `src/discovery/adapters/partner.py`; made-up examples are in
`tests/fixtures/partner/`. The same written agreement is needed as for a feed. The settings file's
`partner` must be the same as the city config's `name`, or nothing is read.

**Give every event an id.** With no id (no id column, or no UID in an iCal file) we make one from the
partner, title, start time, venue and address. So one title at one time at two venues stays two events.

**A changed start time.** With the partner's own id, the listing keeps its identity when the time moves. (A repeating iCal event is the
exception: each date is listed by its own start time, so moving the series adds new listings.)
With a made id, a new start time (or title, venue or address) is read as a new event. It is never
merged into the old one without a person. If both carry the same ticket link, the new one is held for
a person ("possible duplicate"); otherwise it is scored like any new event. In both cases the old
listing keeps its old time and stays until a person removes it. So ask the partner for ids, and after
a change in a feed with no ids, check the queue and remove the old listing by hand.

A shared ticket link alone does not prove one event. Two records on one link go to a person when one
source gives them two ids or their addresses differ.
As with any possible duplicate, a listing whose record is read again in that run is hidden until the
person decides.

A title, venue or other one-line field that holds a line break is skipped and reported: it is almost
always a stray quote that has swallowed the next rows.

## What is stubbed

- **Model:** no key. `extract.Extractor` queues what rules cannot read and sends nothing (`waiting_for_key` in each tick's output); `StubProvider` answers from recorded readings in tests. A real provider implements `ModelProvider` (`submit_batch`, `poll_batch`); there is no tools parameter anywhere. `provider_from_env` gives none without `DISCOVERY_MODEL_API_KEY`, none while zero spend is on, and none at all today (no paid provider is built). With zero spend on, the schedule drops any provider it was given, except the reader on our own server (next point).
- **Reader on our own server (off):** pages with no markup can be read at no cost by a small open model served on our own server. The setting is a `[reader.local]` table in the city file: `endpoint` (the chat-completions address, on this machine or on a host named in `own_hosts`), `model`, `nightly_page_cap` (default 20), `page_timeout_seconds` (default 60) and `own_hosts`. It is off: `config/cities/nairobi.toml` has no such table, and without an endpoint nothing in the service behaves differently. No model is installed; choosing and installing one is a later, held step, and every test uses a fake endpoint. When it is on, `LocalModelProvider` sends one page at a time with no tools and no key, `validate()` decides what is kept, every item still goes to a person, and the cost is always 0. It sends only inside the night window, at most the nightly cap (counted across ticks from `discovery_extractions`), and at most 10 minutes of work in one tick. An endpoint on a known paid model host is refused even if it is listed in `own_hosts`; that list is a guard, not a proof. When the server gives no answer (time-out, broken connection, HTTP 5xx) the page goes back to waiting and still counts for tonight, three of these in a row stop the reader for that tick, pages never tried go first next time, and one `local_reader_silent` alert stays open until the server answers (a waiting page still expires after 14 days).
- **The night jobs on our own model (held):** see "Small open model on our server" below.
- **Poster reader:** `StubPosterReader` reads a saved reading next to each poster. Plug a real vision model in by implementing `PosterReader.read()`.
- **Vendor import:** reads an Apify export file. There is no vendor key or account.
- **Known venues:** comes from published places in the store, plus a state file (`--state`). B01's verified places will feed this.

## Search-trend counts (pdgtr, on)

An hourly job of its own records how much Kenya searches for known places, venues, live events and going-out words. It gives counts, not events: the nightly run never reads it (`NOT_CRAWLED`, and `select` skips it). It is switched on (`gtrends:nairobi`, `enabled = true`, DECISIONS #53, 22 Dec 2026). Code: `src/discovery/search_trends.py`; table: `discovery_search_trends` (SQLite here, migration `pdgtr_01` on Postgres).

**The route and its verdict (read 8 Dec 2026).** The public "Trending now" feed, `https://trends.google.com/trending/rss?geo=KE`.
- robots.txt on `trends.google.com` disallows only `/explore?` and `/trends/explore?`, so `/trending/rss` is allowed.
- Google's Terms of Service (effective 30 Jul 2026, Kenya version, policies.google.com/terms) forbid automated access only where it goes against machine-readable instructions such as robots.txt. The feed is allowed by robots.txt, so reading it politely is permitted. No Trends-specific additional terms were found in the terms' service list.
- **Nairobi: no permitted route.** The feed takes a country code only; `geo=KE-30` and `geo=KE-110` answer 400. Rows carry area `KE`.
- Never used: pytrends, Google's internal widget endpoints, cookies, a browser, a login. The official Google Trends API is alpha and needs an application: Nilay's decision; nothing was applied for.

**What is kept.** Per term and hour: the term, area, hour, approximate traffic, source id, feed URL, licence class and `fetched_at`. No news headlines, links or pictures. A trending search can be a person's name, so a term is kept only when every word is part of a whole known name (a live place or venue, a live event in the next 30 days, an area of the city) or a going-out word from `keep_words` in the city file, or a filler word ("in", "tonight", a year), with at least one known name or going-out word. Every other term is dropped before it is stored or logged; only the number dropped is kept. One row per source, area, term and hour: re-reading an hour changes nothing.

**Rules.** Every request goes through `PoliteFetcher`, and the job's transport refuses every address except the one feed and its robots.txt (no redirect is followed elsewhere). A robots.txt refusal, a 401, 403 or 429, a bot check, a login redirect or a web page instead of the feed stops the run with no retry; the host then rests 24 hours. A failed run is retried by the next hourly run; three failed runs in a row raise the `search_trends_failing:<source>` alert. A file lock (`var/search-trends-<city>.lock`) keeps it to one run at a time; run state is in `var/search-trends-<city>.json` (no terms in it).

```bash
discovery search-trends --city nairobi --dry-run        # reads and filters, stores nothing (asks nothing while off)
discovery search-trends --city nairobi --print-status   # last good hour, failures in a row, rows kept
bash deploy/search-trends.sh --print                    # the hourly cron line, for a person to add; installs nothing
```

- **Schedule:** on the server, `searchtrends` in `JOBS_SOURCES_ON` (`infra/jobs/jobs.env`, see `docs/runbooks/scheduled-jobs.md`). Use that or the printed cron line, never both.
- **Switch off:** set `enabled = false` (no request from the next run), or `refused = "<date>: why"` to refuse the route outright. Staff can pause or opt out the source in the console; a paused or opted-out source asks nothing.
- **Purge (kill switch):** `discovery purge-source --source gtrends:nairobi --reason "..."` deletes every row and keeps the source opted out, so it asks nothing again. On Postgres, `private.purge_source` does the same through a trigger.
- **Take down:** `discovery search-trends-takedown --term "..." --reason "..."` deletes every row whose term contains it and adds it to the opt-out list (`terms`). `discovery takedown --venue "..."` also deletes that venue's trend rows. A staff opt-out made elsewhere is applied at the start of the next hourly run.

## Small open model on our server (held)

Two overnight jobs can use a small open model on our own server, at no cost: reading venue pages
(`discovery.night_batch`) and the T21 category check (`discovery.category_batch`). The code and scripts are
here. **Nothing is installed, downloaded, scheduled or switched on.** Each step below is for a person to do,
when Nilay decides.

**Which model, and what it needs.** Default: a 4-bit GGUF of a 3B to 4B model, such as Qwen3.5 4B (Apache 2.0)
or Gemma 4 E4B, as the research suggests for this server (`knowledge/research/2026-11-30-open-model-bake-off.md`).
Estimates from that research, **not checked on our server**: about 2.5 to 3 GB of disk for the model file,
and about 3 to 5 GB of memory while it runs with a 4,096-token context. The server has 4 cores and 24 GB and
also runs staging, so the script uses 2 threads, one request at a time, and the lowest CPU priority. Expect
about 1 to 2 minutes a venue page and a few seconds a category check (also estimates).

**Why llama.cpp by default.** One program, no daemon of its own, threads, context and one request slot set on
its command line, and it never fetches a model unless told to with a flag this script never passes. Ollama can
be chosen with `MODEL_SERVER_KIND=ollama`.

**1. Install (a person, once).** Build or install llama.cpp's `llama-server` (github.com/ggml-org/llama.cpp).
Download the model file by hand to a folder outside the repo, for example `~/models/`, and check its licence.
Then write `~/.config/plansy/model-server.env`:

```
MODEL_FILE=/home/ubuntu/models/the-model-Q4_K_M.gguf
MODEL_NAME=small-open-model
MODEL_PORT=8080
MODEL_THREADS=2
MODEL_CTX=4096
MODEL_MEMORY_MAX_MB=8192
```

**2. The model server.** Always on 127.0.0.1 only; there is no setting for the address.

```bash
deploy/model-server.sh --dry-run   # prints the command; starts nothing
deploy/model-server.sh start       # background; pid in var/model-server.pid, log in var/log/model-server.log
deploy/model-server.sh status
deploy/model-server.sh stop        # stops only the process it started
```

If the program or the model file is missing, it exits with 1 and says what a person has to do. It never
installs, downloads or pulls anything.

**3. The night jobs.** Copy `deploy/night-batch.env.example` to `~/.config/plansy/night-batch-nairobi.env`
(outside the repo, `chmod 600`) and set `DISCOVERY_LOCAL_ENDPOINT=http://127.0.0.1:8080/v1/chat/completions`
and `DISCOVERY_LOCAL_MODEL`. This names the server without editing the city file. Then:

```bash
deploy/night-batch.sh nairobi pages        # venue pages waiting in the queue
deploy/night-batch.sh nairobi categories   # CATEGORY_INPUT -> CATEGORY_OUTPUT (JSON lines)
```

Both jobs keep every guard: they send only from 22:00 to 06:00, only while the 1-minute load per CPU is
under 0.7, one item at a time under the tick's lock (and never across a tick's time slot), and only to this
machine (an address anywhere else is refused, even if it is in `own_hosts`). With no endpoint set they send
nothing. Logs go to `var/log/night-batch-<city>-<job>-<date>.log` and are kept 14 days.

The category job reads places as JSON lines (`id`, `name`, `source_categories`, `description`; any other field
is dropped, phones and emails are cut out) and writes `id`, `category`, `confidence`, `host`, `model`,
`reason`. An unknown category, an answer that is not JSON, a confidence under 0.7, or no answer gives
`needs_review`; a place whose text reads like an instruction to the model is not sent and goes to
`needs_review` too. A rerun skips places already answered. It writes no database: the mapping and the review
queue are plan row 2.3. A host that says no (400, 401, 402, 403, 404) or sends something that is not a chat
completion is a host problem, not an answer about the place. The next host is tried; if none answers, the
place gets the reason `host_error` (with the HTTP status in `detail`), like `no_answer` it is sent again on
the next run, and three of either in a row stop the run for the night. So that a few places a host always
refuses (a 400 for one long text, a 403 from a moderation filter) cannot hold up the places after them, each run
reads the whole input first and sends places with no earlier `host_error` first, in input order, then the others,
fewest `host_error`s first. A refused place sinks to the back; none becomes a final answer, so a broken host
still stops each run after three places.

**Spare hosts (category job only, off).** Cloudflare Workers AI (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`)
and OpenRouter free models (`OPENROUTER_API_KEY`; a model id must end in `:free`). They are used only when
`CATEGORY_SPARE=1` (the `--spare` flag) AND a key is set, only when our server gives no answer, and at most
`CATEGORY_SPARE_DAILY_CAP` requests a day each (default 100). Keys are never printed or written. No account
exists; making one is Nilay's decision. Workers AI is free within its daily allowance; check the plan before
adding a key. Venue pages never go to a spare.

**4. Schedule (example only, not installed).** A cron line a person might add later, after the tick is on:

```
5 22 * * * /home/ubuntu/plansy/services/discovery/deploy/night-batch.sh nairobi pages
```

The model server would need its own start at boot (a user service or `@reboot` line), also a later decision.

## Layout

```
config/cities/nairobi.toml   sources and rules for Nairobi
config/seeds/                seed pages for the JSON-LD adapter
config/optout.json           opt-out list
sql/                         Postgres tables and grants (to merge into supabase/migrations; 002, top-300 views: the migration 20261224090500_pxgrant1_01_role_rights.sql does it now)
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
  night_batch.py             venue pages on our own model, 22:00-06:00
  category_batch.py          T21 category check on our own model
deploy/                      tick.sh, install-cron.sh, model-server.sh, night-batch.sh (none installed)
tests/fixtures/              saved feeds and pages (synthetic, no personal data)
```

## Reddit mention counts (pdrdt, off)

How often known places and live events are named in r/Nairobi and r/Kenya, per day. It is its own hourly job, not part of the nightly event loop, and it ships **switched off** behind a **closed terms gate**.

**Terms verdict: not checked.** On 8 Dec 2026 Reddit's Data API Terms (`redditinc.com/policies/data-api-terms`), Developer Terms (`redditinc.com/policies/developer-terms`) and Data API Wiki (`support.reddithelp.com`) could not be read from here (the first two refused automated reading; the wiki answered 403). Only Reddit's archived 2015-16 API wiki on GitHub could be read: OAuth clients "may make up to 60 requests per minute", the rate-limit headers are `X-Ratelimit-Used`, `X-Ratelimit-Remaining`, `X-Ratelimit-Reset`, the user agent should read `<platform>:<app ID>:<version string> (by /u/<reddit username>)`, and application-only tokens come from `https://www.reddit.com/api/v1/access_token` with the `client_credentials` grant for "confidential clients (web apps / scripts)". As far as is known, and unverified here, commercial use of the Data API needs Reddit's written approval. So `terms_approved = false`, and the job blocks every call even when keys are set.

**What it does.** Gets an application-only token (one form POST, the keys in a Basic header), reads the newest posts (and comments, if `count_comments = true`) of each subreddit from `oauth.reddit.com` through `PoliteFetcher`, matches titles and bodies against the names of live places and live events in memory, drops the text, and stores counts only: item kind and id, subreddit, day, mentions, source, endpoint, licence class (`public_page`) and `fetched_at`. No username, author id, post or comment id, link, title or text is stored, logged or put in an error. A mention never creates an item. These names are skipped: a name made only of common, venue or event words ("Comedy Night", "Sunday Brunch", "Coffee Shop"); any event title with fewer than three telling words ("Salsa Night", "Gospel Concert", "Christmas Market", "Friday Jazz Night"; numbers, days, linking words and the phrases "open mic" and "stand up" do not count), so a real two-word event is not counted either; a name that looks like a person's name in any letter case and with any punctuation ("JOHN KAMAU", "John-Kamau", "Kamau, John", "John Kamau."); any one-word name, counted after punctuation is turned into spaces and articles and one-letter words are dropped ("Wanjiru's", "J. Kamau"); and a name shared by more than one known item. A real one-word venue counts only when it is listed in the source's `one_word_names` option (empty by default), and then only on an exact, case-sensitive match. Skipping too much is the safe direction. Reddit pages and `.json` page addresses are never read (`sites.py`), and no user's login is ever used.

**Re-runs never double a count.** Each run recounts the whole window (`window_days`, today and yesterday) and replaces the stored counts of each day it read completely; a day read only in part (a rate-limit stop) is left for the next run. No post id is kept, not even hashed.

**Limits we obey.** At most `max_calls_per_run` calls (30), at least a second between calls (`--min-interval`, default 2). Reddit's rate-limit headers are read after every call: at `ratelimit_reserve` (5) or fewer requests left, or on a 429, the run stops and does not retry; the next hourly run goes on. A lock stops two runs at once. When `alert_after_failures` (3) failed runs in a row is first reached, one alert is raised (`reddit_counts_failing:<source>`, to the alert log, the webhook and, on the database, `discovery_alerts`). Further failed runs send nothing more. The next good run resolves the alert, so a second outage alerts again.

**Keys, by name only** (server env file `~/.config/plansy/discovery-nairobi.env`, never git): `PLANSY_REDDIT_CLIENT_ID`, `PLANSY_REDDIT_CLIENT_SECRET`, and optionally `PLANSY_REDDIT_USERNAME` (the app owner's Reddit name, for the user agent).

**Switch on** (Nilay's steps, in order):

1. Ask Reddit for written approval of this use: a commercial consumer app reading r/Nairobi and r/Kenya through the Data API with an application-only token, about 30 requests an hour, storing only daily counts of mentions of known venues and events (no usernames, post ids, text or links), not used for model training, with deletion on request. Record the answer and the date in DECISIONS.
2. Create the Reddit app (type "script" or "web app", so it has a secret) and put the two keys in the env file.
3. In `config/cities/nairobi.toml`, under `reddit:nairobi`, set `terms_approved = true` and `enabled = true`.
4. Try it: `uv run discovery reddit-counts --city nairobi --dry-run` (calls, saves nothing), then once without `--dry-run`.
5. Add the hourly line by hand: `bash deploy/reddit-counts.sh nairobi --print` prints it. The script installs nothing.

**Switch off:** `enabled = false` (or `terms_approved = false`) in the city file; the next run makes no call and says why. Staff pausing or opting out the source does the same.

**Purge (kill switch):** `uv run discovery purge-source --source reddit:nairobi --reason "..."` removes every count and stops all further calls. On the database the same happens through `private.purge_source` (a `purge_runs` trigger) and the discovery source's opt-out.

**Take down a venue or event:** `uv run discovery takedown --venue "<name>" --reason "..."` (or `--item`) removes its counts at once and adds it to the opt-out list, so it is never counted again.

Files: `src/discovery/reddit_counts.py`, `deploy/reddit-counts.sh`, migration `supabase/migrations/20261212470000_pdrdt_01_reddit_counts.sql` (`public.reddit_mention_counts`, service-only). This is outside buzz: it does not touch `ranking.buzz_observations` or the trending score, and it never changes a rating. Tests: `uv run pytest tests/test_reddit_counts.py`.
