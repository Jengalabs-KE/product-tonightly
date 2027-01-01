# pxread1-fix1: how often a partner page is read, repair of round 1

Status: finished
Model and effort: the model the brief names, effort medium.
Base: the build of round 1 (dcf734c35). The review is copied in as `.review/pxread1-r1.md`. No database step, no new package, no switch, no source job switched on, nothing sent, no outside page read.

## What a partner and a person get now

- A page is asked for at most once an hour by any of our readers. The listing guide's reader, the Meetup reader and the venue crawl now share the limit too. A run with no database to share does not start, and says why.
- "Last checked" is the time when the page gave the facts that are shown. Another job's read, a failed read or an error page never makes them newer.
- No text of a feed is stored, only facts and links. What an earlier version stored goes at the next run.
- A site that refuses one of our readers rests for all of them. An opt-out counts from the next request, also in the middle of a night.

## List 1: every place that asks a page of the outside world

"Yes" for all four means: the hourly limit, the opt-outs in the database, the resting sites, the page's own rules (robots.txt). `Store.join` (`services/discovery/src/discovery/store.py:183`) gives a reader the first three in one step. The fetcher (`fetch.py`) checks all four before each request. Paths below without a folder are in `services/discovery/src/discovery/`.

### Partner, venue and event pages

| Who asks | Where | Limit | Opt-outs | Resting | Page's rules | Before this work |
| --- | --- | --- | --- | --- | --- | --- |
| The schedule: joined for all its jobs | `schedule.py:258` | yes | yes, before each request | yes, before each request | yes | opt-outs once at the start |
| Nightly read of pages and feeds | `pages.py:430`, `adapters/base.py:90` | yes | yes | yes | yes | as above |
| Sitemaps of ticket sites | `adapters/ticketing.py:230` | yes | yes | yes | yes | as above |
| Venue event pages (also run from `services/scrapers/venue-events`) | `adapters/venue_events.py:356` | yes | yes | yes | yes | as above |
| Venue pages with markup; browser step (list is empty) | `adapters/jsonld.py:302`, `render.py:125` | yes | yes | yes | yes | the browser asked a second time in one read |
| Re-check of an item | `freshness.py:233` | yes | yes | yes | yes | as above |
| Most-viewed places | `toprecheck.py:111`, `pages.py:332` | yes | yes | yes | yes | as above |
| Check of a ticket link | `pipeline.py:111` | yes | yes | yes | yes | as above |
| Run or re-check by hand | `cli.py:113-117` | yes, or it does not start | yes | yes | yes | with no database: a file or memory of its own |
| Music charts | `cli.py:311-318`, `charts.py:412` | yes, or it does not start | yes | yes | yes | its own memory only |
| Search trends feed | `search_trends.py:521-533` | yes, or it does not start | yes | yes | yes | its own memory only |
| Site finder by hand | `cli.py:553-555`, `seedprobe.py:450` | yes, or it does not start | yes, now from the database | yes | yes | limit only |
| Listing sites (all off) | `services/scrapers/nairobi_listings/src/scrape_listings/job.py:108-109`, `fetching.py:109` | yes, or it does not start | yes | yes | yes | no limit; opt-outs and rests at the start only |
| Meetup (off) | `services/scrapers/meetup/src/scrape_meetup/job.py:133-135`, `crawl.py:152` | yes, or it does not start | yes | yes | yes | no limit; opt-outs and rests at the start only |
| Venue crawl (no schedule) | `services/venue-crawl/src/venue_crawl/cli.py:73-76`, `fetching.py:92` | yes, or it does not start | yes, before each request | yes | yes | no limit, no rests |
| Tilly's page reader | `services/agents/src/live/page-reader.ts:384`, called by `finder/router.ts:937` | yes | yes, for every page | yes, now shared | yes | her refusals were lost at a restart |
| Reader for a pasted link (built, not connected) | `apps/api/src/modules/ask/reader.ts:38` | yes, by its path | yes | yes | yes | any addition was another page |
| allevents | `services/scrapers/allevents` | asks nothing: its gate is closed and it has no reader | | | | same |

`robots.txt` itself is not counted, as before. A dry run joins too. It writes no facts, but it leaves its marks and a refusal, because it asks the same sites.

`--db FILE` is allowed on purpose, for a machine without the shared database. The limit then holds for the runs on that file only, and the command says so. When `DISCOVERY_DATABASE_URL` is set, it wins.

### Not a partner's page, left as it is

| Who | Where | Why not |
| --- | --- | --- |
| Official interfaces with a key: Eventbrite, Instagram, Facebook, TikTok, Reddit | `adapters/eventbrite.py:191,474`, `adapters/social_ig.py:272`, `adapters/ig_hashtag.py:424`, `adapters/social_fbtt.py:192`, `reddit_counts.py:476` | A call with a key, not a page. Each keeps its platform's own limits. Opt-outs are applied |
| Open data and official interfaces | `services/ingest/tonightly_ingest/`: `osm.py:178`, `overture.py:44`, `commons_fetch.py:97`, `wikidata.py:146`, `wikiviews_client.py:57`, `youtube.py:153`, `google_ids.py:126`, `tiktok_trends_client.py:79`, `polite.py` | Public data sets and one trend page, no partner's page. They have their own waiting times |
| Google Maps public pages | `services/gmaps/tonightly_gmaps/reader.py` | One host with its own written clearance, robots check and gap (decision 46). Not a partner |
| Our own model and alert addresses | `extract.py`, `category_batch.py`, `services/ingest/tonightly_ingest/categorise.py:178`, `monitor.py:84` | Our own servers |

## List 2: every place that gives facts a date of reading

| Where | What the date rests on now | Before |
| --- | --- | --- |
| `fetch.py:458`, `fetch.py:556` (`Response.read_at`) | The moment the site answered. A copy kept for the run keeps it | no such time (minor 4) |
| `pages.py:83` (`read_time`), `pages.py:90` (`dated`), used at `pages.py:445-447`, `adapters/base.py:91`, `adapters/venue_events.py:366` | That moment, for every fact read from a page or feed. The adapters' own `fetched_at=self.ctx.now` lines are replaced by it | the start of the run |
| `pages.py:231`, `pages.py:249` (`replay`), used at `pages.py:415`, `:441`, `:470`, `adapters/social_fbtt.py:262` | The facts' own time, kept with them. Older rows without one get the time their text was last seen to change. Never later than now | another job's read (major 1), or now |
| `pages.py:254` (`confirm`) | A 304: the page itself said that nothing changed, so its time moves on | now |
| `pages.py:259` (`oldest`, for an unmoved sitemap date) | Moves nothing. It saves a read for 36 hours at most | now |
| `freshness.py:236`, `:286` | When the page answered. Only 404 and 410 count besides a real page (`freshness.py:253`). Never goes back | now, also for an error (major 5) |
| `toprecheck.py:126-127` | When the page answered. An error leaves it | now |
| `dedupe.py:242` (a merged record) | The oldest read among the records that gave the date, venue, price, ticket link, hours or phone | the newest read of any member |
| `normalise.py:139`, `:282`, `:367` | The fact's own `fetched_at` | same |
| `store.py:390`, `:642`, `writer.py:794`, `:812`, `:834`, `:874`, `:890` | They write down `last_checked` of the item. `now` only when an item has none, which no reader makes | same |
| `adapters/eventbrite.py:372-375`, `social_ig.py:425`, `social_fbtt.py:311,465` | The run that made the call | same |
| `adapters/poster.py:203`, `submissions.py:135`, `vendor.py:148` | When the poster, tip or file came in | same |
| `charts.py:236`, `search_trends.py` (`fetched_at`) | The run that read it. No new row when the page was not read | same |
| `services/venue-crawl/src/venue_crawl/load.py:216` | The load right after the read. An unchanged or failed page writes no date | same |
| Listings and Meetup | Discovery's own lines above | same |
| `services/agents/src/live/page-reader.ts:622`, `finder/router.ts` (`readAt`) | When Tilly read the page. Facts from her 12-hour memory keep it | same |

A merged event was not in the review. It is the same fault as major 1: the better source did not answer tonight, its old price was shown, and another source's read tonight made it "checked tonight".

## What was closed

| Finding | How | Test (red without it) |
| --- | --- | --- |
| Major 1 | Facts keep their own time, list 2 | `services/discovery/tests/test_page_reads_round1.py`: another reader in between, after our own failed read, up to "last checked", old rows, sitemap date, merged event |
| Major 2 | List 1; `Store.join`; refusal to start | `tests/test_shared_limit.py` in listings, meetup and venue-crawl; `test_a_run_by_hand_with_no_database_to_share_does_not_start` |
| Major 3 | Feeds store no text. Old rows are cleaned when the next run opens the memory. No description, poster or contact field is kept with the facts | `test_everything_kept_after_a_feed_is_facts_and_links` looks at every table after a partner, iCal, RSS and gallery feed; `test_text_of_a_feed_stored_by_an_earlier_version_goes_at_the_next_read` |
| Major 5 | Only 404 and 410 are an answer, taken from the code and not from the words of the error. Also in the link check. A page with nothing on it (code 200) is no answer either, in the re-check and for places | `test_an_error_leaves_status_and_date_alone` (10 answers), `test_the_link_check_calls_only_a_page_that_is_gone_broken`, `test_a_place_page_with_nothing_on_it_is_no_check_either` |
| Major 5 in the other readers | Looked at each. Eventbrite removes only on 404 and 410. Ticket, venue, listing, Meetup and venue-crawl readers report an error and change nothing. No fault found | |
| Minor 1 | A pasted link counts by its path and `id`, `fbid`, `story_fbid`, `gid`, `eid`, `pid`. One table of 17 addresses for both sides (`tests/fixtures/page_reads.json`) | both sides' tests on that table; ten people with ten additions in the API's database test |
| Minor 2 | The words of the review | `services/agents/test/page-reads.test.ts` |
| Minor 3 | Tilly reads and writes the shared rests | same file, and the API's database test |
| Minor 4 | `read_at` | `test_an_answer_kept_for_the_run_is_dated_when_the_site_gave_it` |
| Minor 5 | The site finder joins the database | `test_the_site_finder_keeps_the_databases_limit_rests_and_opt_outs` |
| Minor 6 | Asked again before each request, before each source and before saving | `test_an_opt_out_given_during_a_run_counts_from_the_next_request`, `test_what_was_read_before_the_opt_out_came_is_not_saved` |
| Low: browser asks twice | It gets the answer we have | `test_the_browser_is_given_the_answer_we_have_and_asks_nothing_twice` |
| Low: old marks stay | Tilly's side removes marks that ran out, never a host's row | API: `every read leaves the mark for its path; marks that ran out go` |
| Low: stale sentence, and known limits only in a hand-over | `docs/OPEN-ITEMS.md`: the sentence points at the new list; two majors have rows | |
| Major 4 | Not done here: pxvia1. No app was touched | |

## Proof that new tests are red without the change

The new Python tests ran on the code of dcf734c35, with small stand-ins for names that did not exist there: discovery 62 failed, listings 5 of 5, Meetup 4 of 4, venue crawl 10 failed. Where the old code failed only because a parameter was missing, and for Tilly and the API, I took out one change at a time instead: 11 in Python, 8 in `services/agents`, 7 in the API, 3 for the late fixes. Each turned its tests red. Tests that stay green on the old code are controls: a 304 moves the time on, 404 and 410 are an answer, and ordinary spellings of a host.

## Older tests that changed

None is weaker.
- `test_review_round1.py`: feeds are now read in full each night, so two tests expect no kept text where they expected cleaned text.
- `test_search_trends.py`: a forced run within the hour now says "already". Before, it asked again.
- `test_page_reads.py`: a page has two marks now, and the test removes both.
- `test_clearance.py`: its stand-in browser takes the answer we already have.
- Listings `test_gate.py`, `test_guards.py`: the second run is two hours later. `test_gate.py` sets a real rest and no longer replaces the clock.
- Venue crawl `test_cli.py`: gets a throw-away store.

## Changed words, for the owner

The seven letters are unchanged.
1. Tilly. Old: "Some pages were read less than an hour ago and not looked up again; showing what we have." New: "Some pages were asked for less than an hour ago, so we did not look again. Each option shows when it was last checked."
2. `ops/messages/partner-feeds/README.md`: new part "Before any letter is sent", with five promises that the code does not keep yet and what was closed. In "One limit for every read": the venue crawl and the listing guide's reader are named, and "with the time it was read" is now "with the time those facts were read". The re-check line adds "Any other error changes nothing."
3. READMEs of discovery, listings, Meetup and venue crawl: which commands need the database and why; pasted links; shared rests; what "last checked" means; no text of a feed is kept.
4. Help text of `--db` and `--database-url`.

## Tests run at the end, with their count lines

Made-up pages, throw-away databases on this machine. No test runs any more, and the database server is stopped.

| What | Count lines |
| --- | --- |
| discovery whole, SQLite, four parts side by side | `542 passed, 78 skipped` + `1080 passed, 58 skipped` + `429 passed, 24 skipped` + `526 passed, 6 skipped` = 2577 passed |
| discovery whole, Postgres, with the known missing right given there | `620 passed` + `1138 passed` + `452 passed, 1 skipped` + `532 passed` = 2742 passed |
| listings | `74 passed in 17.44s` |
| Meetup | `81 passed, 1 skipped in 5.91s` |
| venue events | `50 passed in 84.51s` |
| allevents | `37 passed in 1.33s` |
| venue crawl, with its database tests | `197 passed in 2.19s` |
| `services/agents` whole | `Test Files 62 passed (62)`, `Tests 2971 passed (2971)` |
| API, Ask module, with a database | `Test Files 21 passed (21)`, `Tests 200 passed (200)` |
| types: `services/agents`, whole `apps/api` | no error |
| lint: `services/agents`, API Ask module; ruff on the venue crawl | clean |

The Python services other than the venue crawl have no lint set up for these folders.

## Done when

- Majors 1, 2, 3, 5 closed with tests: yes.
- Minors 1 to 6 and the four lows closed: yes.
- Both lists and the counts are here: yes.
- Changed words are listed: yes.
- Letters README has the list "before any letter is sent": yes.
- Pushed, no test runs any more: yes.

## Known limits

- **The missing right (pxgrant1).** The discovery role may not run `private.is_kept_out`. I saw it again and changed nothing. My throw-away databases had it added. Without it the discovery job fails there, and the Postgres tests are red as on main.
- **"via" the partner with a link (pxvia1)** is not on any screen. No letter goes before it is.
- The venue crawl's login must be allowed to take the role `tonightly_discovery`. If not, the crawl does not start and says so. Not tried on a real server.
- A feed is read in full each night. That is the price of keeping no text.
- An ordinary read is not stopped by a pasted link's path mark, only by the page's own mark. A listing with `?page=2` and `?page=3` must stay two pages.
- The hourly search-trends job may wait up to two minutes once, when it starts a little before its hour is over.
- A merged event can look older than before, because it now takes the oldest read. It may then carry the label "Not re-checked yet" in its last three days.
- No real page was read. Only made-up pages prove all of this.

## What is left

1. The second and last check of this work.
2. pxvia1 and pxgrant1, and the other lines of the letters README's list. Row 3 there (more facts are kept than the letters list) and row 4 (who types in a mall's monthly email) are the founder's choice.
