# pxread1: how often a partner page is read

Status: finished
Model and effort: the model the brief names, effort medium.
Base: origin/main 08a821019. No database step, no new package, no switch, no source job switched on, nothing sent, no outside page read.

## What a partner gets now

The same page is asked for at most once an hour, whoever asks. Before this, only some jobs waited, and Tilly's reader did not wait at all. Whoever comes sooner gets the kept answer with the time it was really read, or an honest "not looked up again".

## What changed

- **One limit:** `services/discovery/src/discovery/page_reads.py`, asked by the fetcher right before each request. Tilly's side is `services/agents/src/live/page-reads.ts`. Both use the same rows in the table that already holds "not asked before this time" (`discovery_host_blocks`, keys that start with `page:`). A row holds a hash and a time, no address and no page content.
- A read counts when the page is asked for, so a page that fails waits an hour too. Two workers at once: one statement in the database lets one through. Two spellings of an address are one page.
- **Discovery:** the re-check says "not looked up again: read N min ago" and comes back when the hour is over. The nightly run and the ticket and venue readers go on with what they kept. The link check keeps what it said last, a broken link too. A run by hand now shares the limit, the resting hosts and the opt-outs.
- **Tilly:** her reader keeps no copy of a page. The finder keeps the facts it took for 12 hours with the time of reading, as before. If another job read the page within the hour, the answer says so with a new line: "Some pages were read less than an hour ago and not looked up again; showing what we have." It does not call the site slow. If the database cannot say when a page was last read, it is not read.
- **Letters README:** the limit, the full re-check schedule, when Tilly reads, and every fact kept beyond the drafts, held by a test.

Files outside the listed own files, each needed for the above:
- `apps/api/src/modules/ask/page-reads.ts` (new), its test, and one line and one import in `runtime.ts`: the API's connection to the shared rows.
- `services/agents/src/finder/router.ts`, `guardrails/topic.ts`, `index.ts`, `live/config.ts`, `live/web-search.ts`: a few lines each, to pass the limit in and to say the new line.
- `services/venue-crawl/tests/test_gate.py`: that test read one page for three nights within one second. It has a later clock now; its assertions are unchanged.
- `services/scrapers/venue-events/tests/test_venue_events.py`: one new test.

## The table (point 1)

Every way is tried every five minutes for some hours, each time as a new process. The shortest time between two reads of one page is 60 minutes in each.

| Way | Shortest time | Test |
| --- | --- | --- |
| Nightly read, run again and again | 60 min | `services/discovery/tests/test_page_reads.py` |
| Re-check of an event | 60 min | same |
| Extra weekend check | once an afternoon; 60 min after any other read | same |
| A page that lists several events | 60 min for the page, not per event | same |
| A page that fails or answers with an error, tried again | 60 min | same |
| Check of the most-viewed places | 60 min | same |
| Check of a ticket link | 60 min | same |
| A forward from another address | 60 min for the page it ends on | same |
| Two workers at once | one reads | same, also on Postgres |
| All of them together | 60 min | same |
| A person asks Tilly: again, in another process, two at once, after a failure, by a forward, in another spelling | 60 min | `services/agents/test/page-reads.test.ts` |
| Tilly after discovery, and discovery after Tilly | 60 min | `apps/api/src/modules/ask/test/page-reads.test.ts` |

A second table has another job read the page 20 minutes earlier: no way reads it before the hour is over.

## Changed words, for the owner

Drafts 01 to 04 are unchanged.

1. `05-listing-guide.md`, `06-malls.md`, `07-culture-centres.md`, one sentence each. Old: "nightly, and each event up to hourly, for". New: "nightly, and again up to once an hour, for". Why: Tilly may read any public page there when a person asks, not only an event's page. All stay under 150 words.
2. `README.md`:
   - Opening line: "and each event's page again up to once an hour" is now "and again up to once an hour".
   - Table, drafts 5 to 7: a note on the reading words.
   - "A yes to reading pages covers": "a re-check of each event's page" is now "reading a page again".
   - New line: one limit for every read.
   - Schedule line: adds the business checks 14 and 3 days before, "and on the day", and what a gone page (404 or 410) does.
   - New line: when Tilly reads, and that she never reads the platforms of drafts 1 to 4.
   - The line on facts kept beyond the drafts is now two full lists, events and places.
3. New line in Tilly's answers: "Some pages were read less than an hour ago and not looked up again; showing what we have."

## Rows of docs/OPEN-ITEMS.md

| Row | Result |
| --- | --- |
| check 2 #1 (Tilly reads whenever a person asks) | Closed. The limit holds for her. For drafts 1 to 4 it was already closed: those sites are on her never-read list (`page-reader-held-sites.test.ts`). For 5 to 7 the sentence is mended. |
| check 2 #2 ("up to hourly" on two edge paths) | Closed. Failed page and weekend check are in the table. |
| check 2 #3 (a page with several events) | Closed. One read per page and hour. |
| check 2 #4 (more facts than the drafts list) | Closed as "named for the owner": `tests/test_partner_facts.py` compares what is really kept with the letters and the README, word for word. |
| check 2 #5 (schedule line) | Closed. |
| check 2 #6 ("public", "with ticket links") | Left. It says nothing untrue, so the rule "mend only what the code does not do" keeps me out. Ready words are in the row. |
| round 2 #3 (a no, or no reply) | Was closed already: `README.md` lines 44 and 45 on the base. Row taken out. |
| round 2 #4 (click totals) | Half closed already: the README names the owner. The sum per partner is not built. The row now says only that. |

The sentence above that table ("Settle it before any partner email is sent") still speaks of the major that is now closed. It is not a row of this task, so it is unchanged.

## Decisions for the owner

- Before sending: add the extra facts to the drafts, or limit what the reader keeps. The lists are in the letters README.
- Row check 2 #6: take the ready words or drop the row.

## Tests run (all on this machine, made-up pages)

| What | Count |
| --- | --- |
| discovery whole, with Postgres and one missing right added in throwaway databases | 1327 + 848 + 492 = 2667 passed, 1 skipped, 0 failed |
| the same on the untouched base | 2550 passed, 1 skipped |
| discovery whole on the database as main builds it | 2592 passed, 1 skipped, 4 failed, 71 errors |
| the same on the untouched base | 2476 passed, 1 skipped, 3 failed, 71 errors |
| services/agents whole | 62 files, 2960 passed |
| API Ask module whole, own databases | 62 + 69 + 64 = 195 passed |
| venue-crawl | 172 passed, 13 skipped (its database tests) |
| meetup, nairobi_listings, venue-events | 77 passed and 1 skipped; 8 + 61 passed; 50 passed |
| types and lint, agents and API Ask | clean (types: agents and the whole API; lint: agents and the Ask module) |

discovery has no lint or type check of its own. `services/scrapers/allevents` was not run: it has no environment here.

Red runs and their cause:
- 74 on the database as built, the same 74 with and without this work: the discovery job's role may not run one database function that main now uses. It needs a database step on main, so it is not mended here. **This should be looked at before the discovery job runs on that database.** With the right added, all pass.
- The one failure more (75) was my own set-up: three test runs shared one database and blocked each other while seeding. Alone, on the same database, that test passes.
- On the way, one older test (`test_writer.py`, every open queue row) went red from my change: a broken ticket link became "unknown" on a second run within the hour. That was a real fault. The code is mended, the test is unchanged, and a new test holds it.

Red without the change:
- limit off in discovery: 30 of 110 fail, every row of the second table among them. The tests that a no holds are green either way: those rules were there before, and the tests hold them for every way.
- limit off in Tilly's reader: 11 of 47 fail. Not connected in the API: 3 of 4 fail.
- old letters and README: 7 of 7 fail. Old venue reader: the retry test fails.

Older tests changed: `test_cheap.py`, `test_extract_local.py`, `test_review_round1.py` (two) and venue-crawl's `test_gate.py` stand for later nights and now have a later clock. No assertion changed.

## Done when

- Every row closed with a test or left with its reason: yes, table above.
- Counts in this file: yes.
- Changed words listed for the owner: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- `services/venue-crawl`, `nairobi_listings` and `meetup` build their own fetcher without the shared rows, so each keeps the hour only within its own run. They are outside this task's files; one line each would join them. So do a seed probe by hand without a database, and the charts and search-trend jobs, which read no partner page.
- `robots.txt` is not counted as a page. Discovery reads it at each run, Tilly once a day per process.
- Two addresses that differ only in capital letters count as one page. This may read a little less, never more.
- If a page was read by another job within the hour, Tilly shows what our own list has, not that page's text. A link pasted into "Submit an event" within that hour is not read either: the person fills the form in.
- Discovery and Tilly read `robots.txt` each for their own name, so a site that says no to one name only is still read by the other. The opt-out list holds for both.

## Left

The two rows above, the owner's two decisions, and the missing right on main.
