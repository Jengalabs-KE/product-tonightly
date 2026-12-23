# Which sources are on, and why (rows PF15, PF16, PF41)

Read on 22 December 2026. Only robots files and terms pages were fetched. No source job was run against any site. Nothing was installed, deployed, bought or signed up for.

**On means:** a decision covers it, and every rule the repository sets for it is met. **Today two sources that need a decision are on: the Luma city feed and Google Trends.**

In the tables, "robots" is today's result for the exact address. "Terms" says if they were read today, or when.

## Discovery sources (`services/discovery/config/cities/nairobi.toml`)

| Source | State | Decision | Robots, 22 Dec | Terms | Why, or what still blocks it |
| --- | --- | --- | --- | --- | --- |
| `luma:nairobi` | **On** (was off) | #53; plan/18 D6 | Allows (`api.lu.ma` bars only `/insights/`) | Read today: use only through "publicly supported interfaces". The help page documents the city calendar feed | Met. Feed only; Luma pages are never read. The first 20 events go to a person |
| `gtrends:nairobi` | **On** (was off) | #53 | Allows (bars only `/explore?` pages) | Read today: no automated access against robots.txt | Met. Counts only, Kenya as a whole; there is no Nairobi feed |
| `jsonld:seeds` | On by default (unchanged) | #46 | KICC and Westgate allow | KICC not readable (3 Dec) | Reads nothing: no seed page is cleared |
| `poster:whatsapp` | On by default (unchanged) | own data | No site | No site | A queue of posters people send. Fetches nothing |
| `ical:venues` | Off | #46, #52 | Both feeds allow | Not read today | No feed is on the `cleared` list. Each needs terms that clearly allow it, or Nilay's word |
| `rss:organisers` | Off | #46, #52 | See "Feed robots results" | Not read today | As above. None cleared |
| `venue_events:nairobi` | Off | #46, #52 | Westgate allows | Read 8 Dec: no clause either way | The only seed is marked "ask founder", so a run reads nothing |
| `ticketing:ticketsasa` | Off | none (plan/18 D5) | Allows | Page not found today (404) | Needs the site's written yes or a feed. None exists |
| `ticketing:mookh` | Off | none (D5) | Allows | Read today: no copying without written consent; personal, non-commercial use only | Needs Mookh's written consent |
| `ticketing:quicket` | Off | none (D5) | Allows | Page not found today (404) | Needs the site's written yes or a feed |
| `eventbrite:nairobi` | Off | #52 | No robots file | Not readable logged out (8 Dec) | Nilay reads the API terms; a token; approved organiser or venue IDs (none) |
| `ig:business_discovery` | Off | #52 (waits) | Not a page read | Not read today | Meta business verification and App Review; a token |
| `ig:hashtag` | Off | #52 (waits) | Not a page read | Read 8 Dec (README) | As above, and `app_verified` |
| `ig:connected`, `fb_page_connected:nairobi`, `tiktok_connected:nairobi` | Off | plan/10 | Not a page read | Not read today | App review, and no venue has connected |
| `reddit:nairobi` | Off | #53 (waits for account) | **Disallows** `oauth.reddit.com` | Read today: commercial use needs a written agreement | Account, Reddit's written approval, and the robots question (Q10) |
| `vendor:apify` | Off | #46 replaced it | Not a page read | Paid vendor | Nothing paid |
| `poster:inbox`, `submissions:form` | Off | own data | No site | No site | Offline or written by the app; not crawled |
| `music:apple:ke` | Off | none | Not checked today | Verdict "unclear" (8 Dec) | The loader refuses anything but "allowed" |
| `music:spotify:ke` | Off | none | Not checked today | Verdict "forbidden" (8 Dec) | Terms bar it |

**Known limits of the Luma feed (22 Dec, pfsrc-fix2).**

- No host name is kept, so every Luma business event waits for a person ("business event with no named organiser"), for good, not only the first 20. This is safe but steady work. It ends only if we later keep an organiser that matches a known venue.
- A person's name inside an event's own title ("Supper with ...") or place name is still kept, because it is part of the title or place. A "Hosted by ..." or "Organised by ..." part is cut, with everything after it on the line. The checks for cancelled, postponed, age limit, children, private parties and free entry read the whole title first. When the title starts with "Hosted by", only the words after a colon, or after the closing bracket of "(Hosted by ...)", are kept, without any name from the organiser line. After any other mark nothing is kept, and the event is rejected with "no title".
- An organiser opt-out matches the whole name (case, accents and punctuation do not matter), in the organiser line or a "Hosted by" line.

## Scheduled server jobs (`infra/jobs/sources.conf`, the 13 of DECISIONS #52)

| Job | State | Why, or what still blocks it |
| --- | --- | --- |
| `searchtrends` | **On** | Named in `jobs.env.example` |
| `igtrends` | Off | Nilay's own Instagram login (#51), then `enabled = true` in `config/trends/nairobi.toml`. No venues listed yet |
| `tiktok` | Off | Terms bar scraping (read today), the job's own verdict is "forbidden", and the data is not on a public page |
| `youtube` | Off | Developer policies bar new measures made from their data (read today). Also needs a key |
| `wikiviews` | Off | `wikimedia.org` allows the counts, but linking places to articles is barred by Wikipedia's robots file, so there is nothing to count. Also needs a contact detail (D11) |
| `commons` | Off | Commons robots file **disallows** the API path today (Q10: stays paused) |
| `venuecrawl` | Off | One site is cleared (Westgate, open pages) and no page is listed, so a run would read nothing |
| `venueevents` | Off | No page has the verdict "allowed"; no scheduled command |
| `listings` | Off | See the next table |
| `reddit` | Off | See `reddit:nairobi` |
| `meetup` | Off | Paid account; terms page refused us (403); no scheduled command |
| `allevents` | Off | Terms bar crawling (read today); no reader; #53 says Nilay confirms again first |
| `ownimport` | Off | No scheduled command; run by hand when there is a delivery |

The built-in `places`, `events` and `trends` jobs are not switches. #52 says they run on schedules once installed.

## Listing sites, Google Maps and place data

| Source | State | Robots, 22 Dec | Why, or what still blocks it |
| --- | --- | --- | --- |
| Nairobi Now feed (`scrape:nairobinow`) | Off | Allows; asks regular crawlers of WordPress.com to use its push service | Every other condition is met (host terms read today: no clause on automated reading). Its own README asks for Nilay's yes **for this site**, and both clearance lists say "ask the founder". #52 does not name it |
| KenyaBuzz (`scrape:kenyabuzz`) | Off | Allows | On the never-read list. Needs written permission; none |
| Myjiji (`scrape:myjiji`) | Off | Allows | On the never-read list. Needs written permission; none |
| Google Maps public pages (`google_maps_web`) | Off | Allows `/maps/place/` | #46 and #53 cover it, but the job's record says the terms forbid it (read again today: still so), and no live reader is built. See `docs/quality/HOURS-AND-RATINGS-2026-12-22.md` |
| Foursquare open places | Off | Not a page read | D4: Nilay signs the download form |
| Google Places API | Off | Not a page read | Needs a key on a billing account; nothing paid |

## Feed robots results (22 Dec, from the build container)

- **Disallows:** `khusoko.com/feed/`.
- **Could not be read:** `friendsofkarura.org` and `techtrendske.co.ke` (connection reset), `kenyanews.go.ke` (timed out), `peopledaily.digital` (403), `citizen.digital` (502). Nothing would be fetched from these.
- **Allows:** every other feed in `ical:venues` and `rss:organisers`.

The fetcher reads robots.txt again on every run, so these need no config change. A result from the server may differ.

## Kill switches, tried offline

| Source | Switch off | Purge (deletes its data) | Tried |
| --- | --- | --- | --- |
| Luma | `enabled = false` | `discovery purge-source --source luma:nairobi --reason "..."` | Both, `tests/test_sources_on.py`: no request after |
| Google Trends | `enabled = false` | `discovery purge-source --source gtrends:nairobi --reason "..."` | Both, same file; pause and opt-out in `tests/test_search_trends.py` |

Not yet tried on the server's Postgres database. That is the other half of PF41.

## What only Nilay can clear

1. **Say when the server install may run** (`docs/runbooks/scheduled-jobs.md`, "What the server needs"). Nothing runs until then (PF15, PF16).
2. **Nairobi Now:** "Yes, read its feed." One line and it goes on.
3. **Venue and organiser feeds and pages:** terms are mostly missing or unclear. Say yes site by site, or say that robots "allows" plus no clause against it is enough. That second answer changes a rule, so it needs a row in `DECISIONS.md`.
4. **Instagram:** log in on the server.
5. **Ticket sites:** ask Mookh, Ticketsasa and Quicket for written permission or a feed.
6. **Reddit, Meetup, allevents.in:** the three choices in `docs/research/EVENT-SOURCES-ACCESS-2026-12-22.md`.
7. **Small ones:** a contact address for Wikimedia (D11), the Foursquare form (D4), Meta verification.

Google Maps pages are not on this list. The note on the commit that added `HOURS-AND-RATINGS-2026-12-22.md` says Nilay
has answered that question; the answer is not written in the repository yet. It stays off here.
