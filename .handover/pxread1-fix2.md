# pxread1-fix2: how often a partner page is read, repair of round 2

Status: finished
Model and effort: the model the brief names, effort medium.
Base: the repair of round 1 (f107f5651) with main merged in. main had nothing newer at the end. The review is copied in as `.review/pxread1-r2.md`. No database step was needed. No new package, no switch, no source job switched on, nothing sent, no outside page read.

## What a person gets now

"Last checked" is the time when the facts on the screen were read. A second look, a click by staff, a join, a forward or a second page never makes old facts look newer. When we can't tell, the older time stays.

## What was closed

Paths without a folder are in `services/discovery/src/discovery/`.

| Finding | What it does now | Where |
| --- | --- | --- |
| Major 1, events | A re-check moves the date only when the page is still, word for word, the page the facts came from | `freshness.py:153`, `pages.py:366` |
| Major 1, first care | No kept mark of the page: the date does not move | `pages.py:366` |
| Major 1, second care | What is due goes by the last look (`checked_at`), not by the date of the facts. An event whose page changed is not asked again each hour | `freshness.py:68`, `store.py:890` |
| Major 1, places | The most-viewed places follow the same rule | `toprecheck.py:128` |
| Major 2 | A listing that a person approved or edited, or with a paused source, gets the new date only when it shows what was read: price, start, venue, title and the other facts it shows. Otherwise the date never passes the time of the read | `writer.py:841`, `:900` |
| Major 3 | Joining a listing that exists: the same condition | `writer.py:795` |
| Major 4 | An address that forwards is read in full. The page behind it is never asked "changed since?" with the old page's marks | `fetch.py`, `pages.py:95` |
| Major 5 | An option that Tilly makes of two pages takes the older of their times | `services/agents/src/finder/router.ts` (`liveCandidate`) |
| Minor 1 | The true words after this repair, see "Changed words" | two READMEs |
| Minor 2 | Two lines out: row 5 of the letters list and the row in `docs/OPEN-ITEMS.md`, both about the database right that main has now | |
| Minor 3 | "Last seen" is the time of the read, not of the run, and never goes back | `writer.py` |
| Minor 5 | A merged event is as old as the oldest read of its title, name, address, "free", performers and age limit too | `dedupe.py:184` |
| Minor 4 and the lows | Rows in `docs/OPEN-ITEMS.md`, or named in the lists below | |

Two things go a little further than the fixes the check tried:
- A gone page (404 or 410) and an answer from an official interface are looks only. They set the status, but they give no price or time, so the date stays.
- Majors 2 and 3 compare more than price and start, because the date stands beside the venue, line-up and age limit too.

## The two lists of round 1, what changes

**List 1, who asks a page.** One line more:

| Who asks | Where | Limit | Opt-outs | Resting | Page's rules |
| --- | --- | --- | --- | --- | --- |
| Count of public Instagram trends | `trends/client.py` | no | at its start | not checked by me | not checked by me |

It reads no partner page. This line is from the review. I changed nothing there.

**List 2, who gives facts a date.** These lines replace or add to the old ones:

| Where | What the date rests on now |
| --- | --- |
| `freshness.py:310`, `toprecheck.py:128` | The read of the facts. It moves to the re-check only when the page is the same |
| `freshness.py:314`, `toprecheck.py:133` (`checked_at`) | The last look. Decides what is due and what is stale. No person sees it as a date of the facts |
| `writer.py:795`, `:900` | The read, and only when the listing shows what was read |
| `writer.py:795`, `:900`, `:911`, `:923`, `:1012` (`last_seen`) | The read. `now` only when an item has no time, which no reader makes |
| `dedupe.py:200` | The oldest read among the records that gave a fact shown |
| `services/agents/src/finder/router.ts` (`liveCandidate`) | The oldest of the pages the option is made of |
| Console, joining two events or publishing a find: `supabase/migrations/20261202170000_b21_01_admin_actions.sql:494` | Still now. Needs a database step. Row in `docs/OPEN-ITEMS.md` |

## The test of the whole way

`services/discovery/tests/test_page_reads_round2.py`, class `Way`. It takes an event from the page to what a person sees. Each walk takes its steps in a random order from a fixed start: nightly read, re-check, approved, edited, joined, merged, another reader in between, a page that changes, one that forwards, one that is down. After each step it asks of every fact shown: is its date newer than its own read? 80 walks, on SQLite and on Postgres. It also checks that the walks really pass through each kind of step.

Tilly's leg is a second test, because she is in another language: `services/agents/test/page-reads.test.ts`, "an option made of two pages is as old as the oldest of its facts", 60 walks. So it is one rule in two tests, not one test.

## Proof that new tests are red without the change

I took out one change at a time, on scratch copies.

| Taken out | Tests red |
| --- | --- |
| Major 1, events | 13, with all four parts of the walk |
| Major 1, gone page and official interface | 2 |
| Major 1, places | 3 |
| Major 1, last look decides what is due | 3 |
| Major 1, no kept mark | 1 |
| Major 1, the whole page is compared | 1 |
| Major 1, a "not changed" answer must be about the same copy | 2 |
| Major 1, another reader's read | 1 |
| Major 1, merged event | 5, with the walk |
| Major 2 | 16, with the walk |
| Major 2, the time of the staff click | 0 at first. I added a test, now 1 |
| Major 3 | 5, with the walk |
| Major 4, the fetcher | 5, with the walk |
| Major 4, marks of a forwarded page | 1 |
| Major 5 | 1 |
| Minor 3 | 8, with the walk |
| Minor 5 | 8, with the walk |

## Older tests that changed

None is weaker.
- `test_page_reads.py`: its made-up world can now say which page the facts came from.
- `test_page_reads_round1.py`: the test on a kept answer first keeps the page. The test on a gone page now expects the look to move and the date of the facts to stay. The merged test's empty record really has no performers.
- `test_writer_live_match.py`: its stand-in has the new question of `writer.py`.

## Changed words, for the owner

The letters are unchanged. No word in the app changed.
1. `ops/messages/partner-feeds/README.md`. Old: '"Last checked" is true. Kept facts carry their own time of reading, and a page that answers with an error does not count as checked.' New: '"Last checked" is the time when the facts shown were read. Kept facts carry their own time of reading, and a page that answers with an error does not count as checked. A re-check moves the time on only when the page is still the page the facts came from. A listing that a person approved, edited or joined moves on only when it shows what was read. An event made of two sources is as old as the older read. One way is still open: joining two events by hand in the console sets it to that moment.'
2. The same file: row 5 of "Before any letter is sent" is out.
3. `services/discovery/README.md`: the points "Last checked" and "Every item has `last_checked`" say the same rules, and name `checked_at` as the last look.
4. `docs/OPEN-ITEMS.md`: one row out, seven rows in.

## Tests run at the end, with their count lines

Made-up pages, throw-away databases on this machine. No test runs any more, and the database server is stopped.

| What | Count lines |
| --- | --- |
| discovery whole, SQLite, four parts side by side | `1011 passed, 32 skipped` + `504 passed, 67 skipped` + `464 passed, 54 skipped` + `624 passed, 40 skipped` = 2603 passed |
| discovery whole, Postgres, nothing added by hand | `1043 passed` + `571 passed` + `518 passed` + `663 passed, 1 skipped` = 2795 passed |
| listings | `74 passed in 18.50s` |
| Meetup | `81 passed, 1 skipped in 8.76s` |
| venue events | `50 passed in 86.63s` |
| allevents | `37 passed in 2.26s` |
| venue crawl, with its database tests | `197 passed in 7.00s` |
| `services/agents` whole | `Test Files 62 passed (62)`, `Tests 2972 passed (2972)` |
| API, Ask module, with a database | `Test Files 21 passed (21)`, `Tests 200 passed (200)` |
| types: `services/agents`, whole `apps/api` | no error |
| lint: `services/agents`, API Ask module; ruff on the venue crawl | clean |

Discovery has no lint set up. A look with ruff for unused names finds none in the new test file and four small ones in `src` (`cli.py`, `fetch.py`, `search_trends.py`, `trends/cli.py`). I left them.

## Done when

- Majors 1 to 5 closed with tests: yes.
- Major 1's two cares and the places' re-check: yes.
- Minors 1, 2, 3 and 5 closed: yes. 3 and 5 with tests. 1 and 2 are words, so they have none.
- Minor 4 and the lows are rows or named in the lists: yes.
- One test of the whole way in random orders from a fixed start: yes, with Tilly's leg as a second test.
- Each new rule red without its change, older tests none weaker: yes.
- Counts are here, changed words are listed: yes.
- Pushed, no test runs any more: yes.

## Known limits

- **Dates look older than before.** A page with text that changes at each visit (a counter, "3 people are looking") is never "the same page". Its date moves at the nightly read only.
- **A fact that staff changed on purpose holds the old date for good,** because no page says the same. After 48 hours it may read as not re-checked. A person's own check has no date of its own yet. Row in `docs/OPEN-ITEMS.md`.
- Joining by hand in the console still sets the date to now. Row there.
- A listing that nobody touched keeps an old ticket link when the page drops it. Row there, by reading only.
- A page that does not answer is still tried again each hour, as before.
- For majors 2 and 3 the title must be alike, not letter for letter the same. The other facts must be equal.
- No real page was read. Only made-up pages prove all of this.

## What is left

1. Landing, by the orchestrator. This was the one extra repair.
2. The seven rows in `docs/OPEN-ITEMS.md`. The console row needs a database step.
3. pxvia1 and the other rows of the letters README before any letter is sent.
