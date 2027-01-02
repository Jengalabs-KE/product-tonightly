# Review pxread1, round 4: short check of the last repair

Reviewed commit: b45612fef (the branch of pxread1-fix3), against 958b27b62 and `origin/main` c4c1100f9
Blockers: 0
Majors: 1 (on main too; the repair did not make it and does not touch it)
Minors: 3, and 1 low

Report only, nothing fixed on the branch. Made-up pages and people only, throw-away databases. "Tried" means that I made the fix in a scratch copy and ran tests there.

**In short.** Every finding of round 3 is closed by its own trigger, on Postgres, with the console's own functions. The repair broke nothing that I could find. In 480 random orders of my own, no old fact stood under a newer date. One way to get there is left, on main too: saving a correction on an event's page. The builder named it and rated it minor. By the measure of this brief it is a major.

## Question 1: is each finding of round 3 closed by its own trigger?

| Round 3 | Now | How I know |
| --- | --- | --- |
| Major 1, a data block in another spelling | **Closed** | 20,000 made-up pages with random spellings. The reader took a changed price from 13,421. The new marks saw every change. The two old marks missed 7,915 and 8,283 |
| Major 2, joining a find in the console | **Closed** | The console's own button. The listing keeps its facts and their time, that night and three nights later |
| Minor 1, the organiser | **Closed**, but for names with no Latin letter (minor 2 below) | Published in the console, then the page named another organiser: the date stayed |
| Minor 2, publishing a find | **Closed** | Publish, and edit and publish: the event gets the time of the read. A find of two pages gets the older read |
| Low, a page read in a browser | Open, as agreed. Its row is right | By reading |

## Question 2: did it break or open anything?

**The random orders.** These are my own walk, not the one in the tests. A page changes one fact at a time or several: price, start, end, organiser, line-up, age. Its block has one of the 18 spellings. A person publishes, edits and publishes, joins, refuses, holds, and shows a hidden listing again. After each step, each fact on each live listing is compared with the time when a page last said it.

| Code | Database step | Orders | With a wrong date |
| --- | --- | --- | --- |
| New | New | 480 (26,290 facts compared) | **0** |
| New | Old | 120 | 84 |
| Old | New | 120 | 14 |
| Old | Old | 120 | 85 |
| New | New, and a person saves corrections on the event's page | 240 | **138** (the major below) |

So the walk does see the fault, and both halves of the repair are needed. The three runs of 120 share one set of starts, and all of those are among the 480.

| Asked | Answer |
| --- | --- |
| The database step on data, run twice | Good. 301 events, 100 finds, 302 sightings. Only the two named lines change, in the two named functions. No row changes, also the second time |
| Rights | The same before and after, for every function, table, policy and trigger. The public, signed-in, service and job roles are all refused at both functions |
| A page asked for too often | No. 480 orders, 7,571 requests, none twice within the hour. With the limit taken out, the same count finds 22 in 12 orders. The repair adds no request |
| A real change that is no longer seen | None. See the 20,000 pages above |
| A date that never moves again | Not from the repair. After a publish, and after joining to our own listing, the date moves again with the next read of the same facts. For a listing that is not ours it stops for good, as before: minor 1 below |

## Findings

### Major 1. Saving a correction on an event's page dates all its facts to now (main too)

- Where: `supabase/migrations/20261224060300_pwfix_history_01_event_end_and_place_trail.sql:62`, then `services/discovery/src/discovery/writer.py:900`
- Trigger: a person puts only the title right. The price was read the day before. The event now says "last checked" today. If the next read finds another price, the old price stays, with the date of the click, until a page says the old facts again.
- Seen on Postgres with the console's own function: a price read on 3 December, dated 4 December, still so three nights later. In 138 of 240 orders.
- This is what round 3 called major 2, by another button. The console's page now says what the button does. A person in the app does not see that line.
- Smallest fix: leave out `last_checked = now()` there. One line, a database step. If the owner wants a person's check to count, give it a date of its own.
- Tried: yes. The same 240 orders then give 0 wrong dates.
- Main too: yes, the same line. The code before this repair gives the same wrong date.

### Minor 1. The date of a listing that we joined never moves again (main too)

- Where: `services/discovery/src/discovery/writer.py:924`
- Trigger: a find is joined to a listing that our job did not make, by the job or by a person. From the next night on, only "last seen" moves, also when the page says exactly what the listing shows.
- The safe side: it looks older than it is, never newer. After 48 hours it reads as not re-checked, though we read it each night.
- The repair changes one thing: after a join by hand the date stays at its old time. Before, it stayed at the time of the click.
- Smallest fix: move the date there too when the listing shows what was read, as line 796 does on the first night. Three lines.
- Tried: yes. The date moves with the same facts and stays with others. The 240 orders above ran with this fix too: 0 wrong.
- Main too: yes, by reading.

### Minor 2. Two names with no Latin letter count as the same name

- Where: `services/discovery/src/discovery/writer.py:844` (`_shows_what_was_read`); `optout.py:26` (`norm_name`)
- Trigger: the comparison keeps Latin letters and digits only. A name in another script becomes empty, and so equals any other such name. An approved listing then shows the old organiser under the new date. The same holds for the line-up and the venue's name, by reading.
- Seen on Postgres with an organiser. Price and start are not touched by it. Rare in Nairobi, but the app is built to work worldwide.
- Smallest fix: when the short form is empty, compare the name as written. Tried: yes, the date stays, and no test goes red.
- Main too: yes, and wider. Main compares nothing there.

### Minor 3. Dates from earlier clicks stay

- Where: `supabase/migrations/20261224090800_pxread1_01_checked_when_read.sql`
- Trigger: the step changes no row, so an event that got the time of a click before it keeps that time until a page says the same facts again. The hand-over says so, but there is no row for it in the list.
- Seen: two events that were clicked before the step still had the time of the click after it.
- Smallest fix: once, before a source job is switched on, set such dates back to the last read of the event's sightings. Not tried. First look whether there are any.
- Main too: yes.

### Low

- **A test that can go red by chance.** `test_writer.py` (`test_pii_scan_is_clean_after_a_live_run...`) fails when a random id happens to look like a phone number. About 1 random id in 1,000 does. It was red once here, then green in 6 of 6 runs and in the full run. It has nothing to do with this change. Main too.

## Tests: pass

On this machine: Postgres 17 with small stand-ins for sign-in, storage and live messages, built from zero, all 172 database steps.

| What | Count lines |
| --- | --- |
| discovery whole, Postgres, four parts | `662 passed`; `1070 passed`; `634 passed, 1 skipped`; `471 passed` = 2837 passed |
| `supabase/tests`, all 82 files | 6056 ok, 0 not ok (5 are the new file) |
| console, database tests | `Tests 5 failed / 276 passed (281)`, then the file with the 5 again: `Tests 9 passed (9)` |
| console, page tests | `Test Files 27 passed (27)`, `Tests 306 passed (306)` |
| `test_page_reads_round3.py` against the code and database before the repair | `27 failed, 13 passed` |
| with the fixes of major 1 and minor 1 tried | `417 passed` |
| with minor 2 tried as well | `254 passed`; `40 passed`; `55 passed` |

Red first, then clean:
- The 5 console tests are all in `pwfix-staffadd.test.ts`. My stand-in for the sign-in table lacked columns. It has nothing to do with this change.
- The phone-number test, once: see the low above.

The counts for discovery, `supabase/tests` and the console are the same as in the hand-over. No test runs any more, and the database is removed.

## Not checked

- Discovery without a database (SQLite only), and types and lint. The hand-over has them.
- The scrapers, venue crawl, `services/agents` and the API. The repair does not touch them. Three of the scrapers use the reader that moved to its own file. Its name and body are the same.
- The console in a browser, a real page, the real hosted stack.
- Main by running it: "main too" is by reading. "Before the repair" was run.
- Whether the owner agreed to this repair (list 133). The hand-over asks to check that before landing, and I could not find it either.
- Everything in the piece that rounds 1 to 3 covered and this repair does not touch.

Main is inside the branch (c4c1100f9), so there is nothing to join.

## Verdict

May it land: **yes**. It closes what round 3 found, breaks nothing, and holds in every order without a correction by hand. The major is on main today and is no worse with this branch. Holding the branch back would leave the wider faults on main.

At the landing: put the rows below in, and take out the row "pxread1 repair 3" (minor). The first row here replaces it. **Mend the major before a source job is switched on.**

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 4, major 1 (main too) | supabase/migrations/20261224060300_pwfix_history_01_event_end_and_place_trail.sql:62; services/discovery/src/discovery/writer.py:900 | Saving a correction on an event's page in the console sets "last checked" to now, for the facts the person did not touch too. If the next read finds other facts, that time stays on the old ones. Fix tried: leave the line out. Or give a person's own check its own date (the owner's choice). Needs a database step. Before a source job is switched on. | major |
| pxread1 round 4, minor 1 (main too) | services/discovery/src/discovery/writer.py:924 | A listing that our job joined but did not make never gets a newer "last checked" after the first night, though its page is read and says the same. It looks older than it is. Fix tried: move the date there too when the listing shows what was read. | minor |
| pxread1 round 4, minor 2 (main too, wider) | services/discovery/src/discovery/writer.py:844 | Two names with no Latin letter count as the same, so an approved listing can show an old organiser under a new date. Fix tried: compare the name as written when its short form is empty. Before a city whose names use another script. | minor |
| pxread1 round 4, minor 3 (main too) | supabase/migrations/20261224090800_pxread1_01_checked_when_read.sql | Events that got the time of a click before this step keep it until a page says the same facts again. Look once whether there are any, and set them back to the last read of their sightings. Before a source job is switched on. | minor |
| pxread1 round 4, low (main too) | services/discovery/tests/test_writer.py (`test_pii_scan_is_clean_after_a_live_run_and_catches_a_leak`) | Goes red by chance when a random id looks like a phone number, about 1 id in 1,000. Fix: leave ids out of the scan, or use fixed ids in the test. | low |
