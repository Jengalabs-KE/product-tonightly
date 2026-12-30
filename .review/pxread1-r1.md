# Review PXREAD1, round 1: how often a partner page is read

Reviewed commit: dcf734c35 (branch `claude/pxread1-build-u7ck2c`), against `origin/main` 08a821019
Blockers: 0
Majors: 5 (1 new with this work, 1 partly new, 3 on main too)
Minors: 6, and 4 low

Report only, nothing fixed on the branch. Made-up pages only. No source job switched on, nothing sent, no outside page read. "Tried" means that I made the fix in a scratch copy and ran the tests there.

**In short.** The hourly limit itself is sound where it is connected. Nightly read, re-check, retry, forward, a page with many events, two workers, a new process, and a person who asks again: I found no second read in the hour in any of them. One new fault must be mended before this lands: when another job read the page last, the nightly run gives its own older facts the date of that read. Old facts are then shown as new.

## Majors

### 1. Old facts get the date of another job's read (new, not on main)

- Where: `services/discovery/src/discovery/pages.py:387-388`
- Trigger: the nightly run keeps the facts of a page. Before the next nightly read, within the hour, another job reads the page and gets a good answer (Tilly, a re-check, a link check). The nightly run is told "read N min ago, answered" and gives back its own facts of the night before, dated N minutes ago. The other job never handed its text over.
- Seen, with a price that changed from 1000 to 2500 in between:

| | Price shown | "Last checked" |
| --- | --- | --- |
| Main | 2500 | tonight 01:05, true |
| This branch | 1000 | tonight 00:45, **not true: these facts are from 01:05 the night before** |

- So the person sees yesterday's price or time with "checked 20 min ago". It also breaks the README's own sentence: "gets what we kept, with the time it was read".
- Smallest fix: date the kept facts with the older of the two times. `PageState` gets `checked_at` (the column is there already), and line 387 becomes `min(now - e.last.age, st.checked_at)`.
- Tried: yes. The item then says 01:05 the night before. All of discovery on SQLite passes: 1401 + 1102.
- Take care: `note_failure` moves `checked_at` too, without a good read. A page that failed for us and was then read by another job would still get too new a date. Do not answer from memory after our own failed read.
- The new test (`test_the_kept_answer_is_given_with_the_time_it_was_really_read`) has the nightly run as the only reader, so it cannot see this. Add one with another reader in between.

### 2. Two readers of partner pages do not keep the shared limit (letters 05 and 06; the README sentence is new)

- Where: `services/scrapers/nairobi_listings/src/scrape_listings/job.py:107`, `services/venue-crawl/src/venue_crawl/fetching.py:43`
- Trigger: either job is started a second time within the hour, or runs near the nightly run or Tilly. Each start has its own memory of what was read, and leaves no mark for the others. Seen: two starts, two reads of the same page, no row in the shared table. Both do this with the rows of main as well.
- Why it is major: these are the readers for a listing guide (letter 05) and a shopping centre (letter 06). Both letters say "again up to once an hour". The README now says "One limit for every read ... whoever asks". The builder names the gap in the hand-over and in discovery's README, but not in the letters README, and there is no open row.
- Today nothing is read: every listing site is off, and the crawl has no schedule.
- Smallest fix, listings: add `reads=store.page_reads()` on line 107. Tried: the second start then reads nothing. 67 of its 69 tests pass. The other two run the job twice in the same second and need a later clock, as in the builder's other tests.
- Smallest fix, venue crawl: it has no database connection. Give it one, or keep the marks in its memory file. Not tried. Until then, name both jobs in the letters README as "not switched on before they share the limit".

### 3. A feed's descriptions are stored (all seven letters; on main too)

- Where: `services/discovery/src/discovery/pages.py:409` with `clean_feed_body`, `services/discovery/src/discovery/adapters/partner.py:248`
- The letters say: "We store facts and links only, never descriptions or posters."
- Trigger: a partner sends an iCal feed, which is the first thing the letters ask for. The whole feed text is kept in `discovery_page_state.body` so it can be read again. Phone numbers and emails are taken out, but the description stays. Seen on main and on the branch with a made-up feed.
- `test_partner_facts.py` says it holds "what the reader keeps", but it tests page markup only, not a feed.
- Smallest fix: `remembers_pages = False` on `PartnerAdapter`, as the Luma reader has. Tried: the description is gone and all of discovery on SQLite passes. The cost is a full read of the feed each night. The public iCal and RSS readers use the same memory and need the same answer if a partner's calendar is ever read through them.

### 4. "Every event shows via [partner] with a link" is not built (letters 01 to 07; on main too)

- Where: `packages/contracts/src/places.ts` (`EventCard`, `Event`), `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:125`, `apps/mobile/src/features/event/EventScreen.tsx:231`
- The reader stores the credit, but the event the apps get has no field for it. The web page says "Found on a public page". The phone says "Source:" and the organiser's name, or "a public page". Neither names the partner or links to it as the source. Only the ticket button links out.
- Smallest fix: add the source's name and link to the event the apps get, and show one line. Not tried: it touches the contract and both apps. It does not belong in this work, but it must be there before a letter is sent.

### 5. A page that answers with a server error counts as checked (on main too)

- Where: `services/discovery/src/discovery/freshness.py:246-255`
- Trigger: a re-check gets HTTP 500, 502 or 503. The empty answer is read as "goes ahead as planned", and the event is marked as checked now.
- Seen: a sold-out event became "back on sale" and "checked just now". A cancelled event was sent to a person as "back to normal". Nothing on the page had said so.
- Smallest fix: only 404 and 410 are answers. Every other error goes the way of "it was asked and did not answer". Tried: change `if not m:` to `if not m or int(m.group(1)) not in (404, 410):`. Both events keep their status and their old date. All of discovery on SQLite passes.

## Minors

1. **An address with an unknown addition is another page.** `services/discovery/src/discovery/optout_link.py:43`, `services/agents/src/live/opt-out.ts:31`. Known tracking parameters are taken off. Any other one makes a new page for the limit, although `page_reads.py` says "When in doubt they are one page". So two links to one page, with different unknown parameters, are two reads. Minor today, because addresses come only from a web search or a listing. The reader for links that people paste is built but not connected. **It becomes major the day that reader is connected**, because then a person chooses the address. Fix: for a pasted link, count the path and only the parameters known to name a page. Not tried. Main too (main has no limit at all).
2. **Tilly's new line can be untrue, and it gives no age.** `services/agents/src/guardrails/topic.ts:36`, `services/agents/src/live/page-reads.ts:64`. The mark is also set when the page failed. The person is then told "Some pages were read less than an hour ago", though nobody read them. "Showing what we have" can also mean facts from last night. Each option does carry its own age, so this is not worse than minor (but see major 1, which makes that age wrong). Fix, words only: "Some pages were asked for less than an hour ago, so we did not look again. Each option shows when it was last checked." Not tried. New.
3. **A site's refusal is not shared.** `services/agents/src/live/page-reader.ts:356`. After a 401, 403 or 429, discovery rests the site for 24 hours in the shared table. Tilly does not look there, and her own list of such sites is gone after a restart. Seen: she asks the same page again after a restart, once the hour is over. The opt-out list is shared and holds. Fix: read and write the site's row in the same table. Not tried. Main too.
4. **A long run dates a page too late.** `services/discovery/src/discovery/fetch.py:343-351` with `freshness.py:281`. A page read at the start of a run is kept for the whole run. A re-check three hours later in the same run uses that copy and writes "checked now". Seen on both. Fix: keep the time of reading with the copy, and use it as `last_checked`. Not tried. Main too.
5. **The site finder run by hand does not know the opt-outs in the database.** `services/discovery/src/discovery/cli.py:525-528`. It now takes the hourly limit from the database, but the opt-outs only from a file. A partner's no that is stored in the database is not seen. Fix: load them from the same store, as `cmd_recheck` does now. By reading, not tried. Main too.
6. **A no that arrives during a run counts from the next run.** `services/discovery/src/discovery/schedule.py:255`. Opt-outs are loaded once at the start, and a night can last hours. Tilly asks for every page and is right at once. Fix: load them again before each source. By reading, not tried. Main too.

Low:
- `discovery/render.py`: when a site is on the browser list, the page is asked for a second time in the same read. The list is empty today. By reading.
- Old marks go only when a discovery job starts. With no job on, Tilly's marks stay. They hold a hash and a time only.
- The sentence in `docs/OPEN-ITEMS.md` "The major in pex06 check 2 ..." points at a row that is gone. Replace it with the rows below.
- The builder's known limits stand only in a hand-over. The rows below hold them.

## The three questions

**1. Is there a way left to read a page twice in the hour, or after a no?** Not in the connected jobs. What is left: the two jobs of major 2, an address with an unknown addition (minor 1), a site's refusal after a restart (minor 3), and two opt-out gaps (minors 5 and 6).

**2. What does the person get?** The re-check, the check of the most-viewed places and the link check are honest: they say "not looked up again" and leave the date alone. Tilly's own kept facts carry the real time. The nightly run does not (major 1), and Tilly's line can be untrue (minor 2).

**3. The letters, sentence by sentence.**

| Sentence | Kept by the code? |
| --- | --- |
| Beta for 300 people on 1 March | A plan, not code. Agrees with the business plan |
| Send a feed (JSON, CSV or iCal) | Yes, the reader takes all three |
| Read nightly, each event up to hourly (01 to 03) | Yes. Tilly never reads these sites |
| Read nightly, again up to once an hour (05 to 07) | Yes for discovery and Tilly. No for the two jobs of major 2 |
| "We do not read your site" (04) | Yes |
| The facts asked for | More is kept. The README names all of it, held by a test, for the owner to decide |
| "via" the partner, with a link | **No** (major 4) |
| Click totals | Not built per partner. Has its row |
| Never descriptions or posters | Yes for pages. **No for an iCal or RSS feed** (major 3) |
| Hide any event within 24 hours | The takedown path is there. Not tested here |
| "We will not write again" | A rule for the sender. The README has it |

## New and older tests

- New tests are red without their change. I took out one rule at a time in `test_page_reads.py`: the limit (28 fail), the date of the kept answer (2), the rule for a link after a failed read (2), the time to come back (2). In each of these counts, 1 is only my set-up. The old letters and README fail 7 of 7. I did not repeat the builder's same check for Tilly's side.
- Older tests are not weaker. Four files got a later clock, and no assertion changed.
- No switch, no database step, no new package, no workflow. No AI credit in commits or files.

## Tests: pass

On this machine, made-up pages, databases thrown away afterwards.

| What | Count |
| --- | --- |
| discovery whole, SQLite only | 1401 passed, 85 skipped + 1102 passed, 80 skipped |
| discovery whole with Postgres, one missing right added in the throwaway databases | 1486 passed + 1181 passed, 1 skipped = 2667 passed |
| the same on the database as main builds it | 1 failed, 1445 passed, 40 errors + 2 failed, 1148 passed, 1 skipped, 31 errors |
| main itself on that database | 1 failed, 1377 passed, 40 errors + 2 failed, 1099 passed, 1 skipped, 31 errors |
| `services/agents` whole | 62 files, 2960 passed |
| API Ask module whole, two databases | 139 passed + 56 passed = 195 |
| listings, venue events, meetup, venue crawl | 69 passed; 50 passed; 77 passed, 1 skipped; 172 passed, 13 skipped |
| types (agents) and lint (agents, Ask module) | clean |

The 3 failures and 71 errors are the same in number on main. On both, all 74 have one cause: the discovery role may not run `private.is_kept_out`. The builder said so. It needs a database step on main before the discovery job runs there. With the right added, all pass. The builder's counts agree with mine, except for the one extra failure that the builder explains.

## Not checked

- Any real page, and any job against a real site.
- The database tests of the venue crawl (13 skipped), and `services/scrapers/allevents`.
- The takedown path from a reply to a hidden event.
- The API outside the Ask module, and the types of the whole API.
- The fixes on Postgres: I ran them on SQLite only.

## Verdict

May it land: **no**, because of major 1. The fix is small and tried. Mend major 1, and say in the letters README which two jobs do not share the limit yet (major 2). Then it may land. Majors 3, 4 and 5 are on main already and need not hold it up, but **no letter may be sent before 2, 3 and 4 are closed**.

## Ready rows for docs/OPEN-ITEMS.md

Take row 1 only if it is not mended before landing.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 1, #1 | services/discovery/src/discovery/pages.py:387 | Kept facts get the date of another job's read, so old facts are shown as new. Fix tried: the older of the two times. | major |
| pxread1 round 1, #2 | services/scrapers/nairobi_listings/src/scrape_listings/job.py:107; services/venue-crawl/src/venue_crawl/fetching.py:43 | Two readers do not share the hourly limit that letters 05 and 06 promise. Settle it before either is switched on or a letter is sent. | major |
| pxread1 round 1, #3 | services/discovery/src/discovery/pages.py:409; adapters/partner.py:248 | The text of a partner's iCal or RSS feed is kept with its descriptions. The letters say never. Settle it before a letter is sent. | major |
| pxread1 round 1, #4 | packages/contracts/src/places.ts (`Event`); the event screens on web and phone | The letters promise "via" the partner with a link on every event. No screen shows it. Settle it before a letter is sent. | major |
| pxread1 round 1, #5 | services/discovery/src/discovery/freshness.py:248 | A server error at a re-check counts as checked, and a sold-out event goes back on sale. Fix tried: only 404 and 410 are answers. | major |
| pxread1 round 1, minor 1 | services/discovery/src/discovery/optout_link.py:43; services/agents/src/live/opt-out.ts:31 | An address with an unknown parameter counts as another page. Settle it before the reader for pasted links is connected. | minor |
| pxread1 round 1, minor 2 | services/agents/src/guardrails/topic.ts:36 | Tilly says "read less than an hour ago" also when the page failed. Ready words are in the review. | minor |
| pxread1 round 1, minor 3 | services/agents/src/live/page-reader.ts:356 | Tilly does not see that a site refused discovery, and forgets her own refusals after a restart. | minor |
| pxread1 round 1, minor 4 | services/discovery/src/discovery/fetch.py:343 | In a long run, a page read hours earlier is written down as checked now. | minor |
| pxread1 round 1, minor 5 | services/discovery/src/discovery/cli.py:525 | The site finder run by hand does not load the opt-outs from the database. | minor |
| pxread1 round 1, minor 6 | services/discovery/src/discovery/schedule.py:255 | An opt-out that arrives during a night run counts from the next run. | minor |
| pxread1 hand-over | supabase/migrations (function `private.is_kept_out`) | The discovery role has no right to run it, so 74 database tests are red on main. Give the right before the discovery job runs. | major |
