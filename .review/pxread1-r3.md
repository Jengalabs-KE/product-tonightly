# Review pxread1, round 3: short check of the one extra repair

Reviewed commit: 958b27b62 (the branch of pxread1-fix2), against f107f5651 and `origin/main` d9959bbac
Blockers: 0
Majors: 2 (both on main too; the second is in code that this change does not touch)
Minors: 2, and 2 low

Report only, nothing fixed on the branch. Made-up pages only, throw-away databases. "Tried" means that I made the fix in a scratch copy and ran tests there. Not the whole piece: only the two questions of the brief.

**In short.** The five majors of round 2 and its minors 1, 2, 3 and 5 are closed by their own triggers, with one gap in major 1. The change broke nothing that I could find. On the same facts it never gave a newer date than the code before it. Two ways are left to show an old fact with a newer date. Both are on main today, where they are wider.

## Question 1: is each finding closed by its own trigger?

| Round 2 | Now |
| --- | --- |
| Major 1, events | Closed for a page whose facts stand in its text or in a data block written the usual way. **Open for other spellings of that block: major 1 below** |
| Major 1, no kept mark | Closed. The date stays |
| Major 1, what is due | Closed. One look on Thursday and one on Friday, also when the page changed |
| Major 1, most-viewed places | Closed, with the same gap |
| Major 2, approved, edited or paused | Closed for price, start and the other facts it compares. The organiser is not compared (minor 1). A click in the console can still leave a wrong date (major 2, minor 2) |
| Major 3, joining a listing | Closed, when the job joins them. By hand in the console: major 2 |
| Major 4, a forward | Closed. The page behind it is read in full |
| Major 5, Tilly's two pages | Closed |
| Minor 1, the sentence | Closed. The new sentence is right but for the findings below |
| Minor 2, two old lines | Closed. Both are out, and main has the right they spoke of |
| Minor 3, "last seen" | Closed |
| Minor 5, merged event | Closed for the facts it names. The organiser is not among them |

## Question 2: did it break or open anything?

No.
- I walked the same 80 random orders with this code and with f107f5651, and compared each step. Where both show the same facts, the new date was the same 287 times, older 652 times and **newer 0 times**.
- 4 of the 80 orders part on the facts. In each of the 4, the old code called a forwarded page "not changed" and the new code reads it. That is major 4 at work. The find can then go to a person, and the listing waits until they decide. That is right.
- No page was asked for twice in the hour, in 160 orders.
- No description or poster address was stored, in 80 orders.
- Wrong dates in the 80 orders: 78 orders with the old code, 1 with the new. That one is major 2 below.

## Findings

### Major 1. A re-check does not see a change in a data block that is written in a less usual way

- Where: `services/discovery/src/discovery/pages.py:65`, used at `:91` (`page_mark`)
- Trigger: a page keeps its price or time in its structured data block. The block's type is written without quotes, with a character set behind it, or with spaces around the "=". Tools that shrink pages often leave the quotes out. Our reader accepts all three and takes the price. The mark that says "still the same page" finds only the usual spelling, so it leaves the block out. If only the block changes, the page counts as the same.
- Seen on SQLite and on Postgres, up to the listing: the old price stays, and its date moves to the re-check.
- Most pages also show the price in their text. Then the change is seen, and the date stays.
- Smallest fix: let the pattern take every spelling that the reader takes. One line. `content_hash` uses the same pattern and gains too.
- Tried: yes. All six spellings pass, and so does all of discovery on Postgres.
- Main too: yes, and wider. There, every re-check moves the date.

### Major 2. After a person joins a find to our own waiting listing, its old facts carry the date of the last night (main too)

- Where: `supabase/migrations/20261202170000_b21_01_admin_actions.sql:494`, then `services/discovery/src/discovery/writer.py:899`
- Trigger: a find changes so much that it goes to a person. Our listing waits, hidden, with its older facts. The person joins the two in the console. The console sets the date to now and does not copy the new facts. The next run sees that the facts differ, and takes the older of "now" and "last read". That is the last read, not the read of the facts shown.
- Seen on Postgres with the console's own function: facts of 3 December, dated 4 December. It stays so until a page says the same again. My random orders met it in 3 of 240.
- `docs/OPEN-ITEMS.md` has a row for the first half, as "low". It is more than that.
- Smallest fix: leave out `last_checked = now()` when the console joins an event. One line, but a database step.
- Tried: yes. The date is right on this branch. On f107f5651 it stays wrong even with that line, so this repair did its half. With no date set by the click, 120 orders (the 3 among them) give no wrong date.
- Main too: yes. This change does not touch the console.

### Minor 1. The organiser is not compared

- Where: `services/discovery/src/discovery/writer.py:841` (`_shows_what_was_read`); the same in `dedupe.py:184` (`CHECKED_FIELDS`), by reading
- Trigger: a listing that a person approved keeps its organiser. The page names another one. Price, start and the rest are the same, so the date moves on. `services/discovery/README.md` says that "whatever else it shows" is compared.
- Smallest fix: add the organiser to the comparison in `writer.py`. Two lines. Tried: yes, no other test goes red. In `dedupe.py`: not tried.
- Main too: yes.

### Minor 2. The date of a click can stay after a publish in the console

- Where: the publish step in `supabase/migrations/20261212380000_pdven_hours_publish.sql:84` (sets `last_checked` to now), then `writer.py:899`
- Trigger: a person publishes a find shortly before the nightly read, and that read finds other facts. No run comes in between, so the listing keeps the time of the click, up to a day newer than its facts. The row in `docs/OPEN-ITEMS.md` says that the next run puts it right. That is true only when the page did not change.
- Smallest fix: publish with the time when the find was read. A database step. Not tried.
- Main too: yes, and there it takes the time of the nightly read.

### Low

- **A page that is read in a browser.** The facts come from the page after its scripts ran, but the mark is made from the page before that. Such a page always looks the same (`adapters/jsonld.py`, `parse_page`; `pages.py`, `_read`). The list of such sites is empty today. By reading. Settle it before a site goes on that list.
- **Tilly's option can look older than its facts.** It takes the oldest of its pages, also when that page gave no fact. The safe side, so only a note.

## Tests: pass

On this machine: Postgres 16 with small stand-ins for the hosted parts, all 170 database steps applied.

| What | Count lines |
| --- | --- |
| discovery whole, SQLite, four parts | `430 passed, 21 skipped`; `1212 passed, 36 skipped`; `435 passed, 107 skipped`; `526 passed, 29 skipped` = 2603 passed |
| discovery whole, Postgres, five parts | `451 passed`; `1247 passed, 1 skipped`; `489 passed`; `53 passed`; `555 passed` = 2795 passed |
| listings | `74 passed` |
| Meetup | `81 passed, 1 skipped` |
| allevents | `37 passed` |
| venue events | 50 tests, all passed (its short output prints no count line) |
| venue crawl, with its database tests | `197 passed` |
| `services/agents` whole | `Test Files 62 passed (62)`, `Tests 2972 passed (2972)` |
| API, Ask module, with a database | `Test Files 21 passed (21)`, `Tests 200 passed (200)` |
| types: `services/agents`, `apps/api` | no error |
| lint: `services/agents`, Ask module, venue crawl | clean |

All counts are the same as in the hand-over. Two runs were red first because of my own set-up, and clean after I put that right. The database lacked a public right on the extension functions (19 failed, as in round 2). For the Ask module, two shared packages were not built yet.

**New tests red without their change.** I took out one change at a time. I ran `test_page_reads_round2.py` with one of its four walks, so the counts are lower than in the hand-over where the walks count.

| Taken out | Red |
| --- | --- |
| Major 1, events | 10, with the walk |
| Major 1, places | 3 |
| Major 1, the last look | 3 |
| Major 1, a gone page and the official interface | 2 |
| Major 2 | 13, with the walk |
| Major 2, the time of a click | 1 |
| Major 3 | 2, with the walk |
| Major 4, the fetcher | 2, with the walk |
| Major 4, the marks of a forward | 1 |
| Major 5 | 1 |
| Minor 3 | 4, with the walk |
| Minor 5 | 5, with the walk |

**Older tests: none is weaker.** I read the four that changed. The one on a gone page expects the date to stay, which follows from major 1. The stand-in in `test_writer_live_match.py` always says yes, but the real question has its own tests on Postgres.

**With the fixes tried** (major 1 and minor 1 together): all of discovery on Postgres passes. Some tests read files outside the scratch copy. Those I ran again in a full copy: `196 passed`, my probes for the two among them.

## Not checked

- Any real page, and any job against a real site.
- Main by running it: "main too" is by reading, and from the runs of round 2.
- A no that comes in during a run: this change does not touch it, and its tests are green.
- Three rows of the hand-over's list of red tests: no kept mark, the same copy, another reader's read.
- The screens themselves, and Postgres 17.
- Everything in the piece that this change does not touch.

Main moved to 62f5eddc1 during this check. It is web app work and shares only `docs/OPEN-ITEMS.md` with this branch. The two merge with no conflict. I did not run the tests again on that.

## Verdict

May it land: **yes**. It closes what round 2 found, but for one narrow gap. It breaks nothing, and in every order I tried it is as good as the code before it or better. Holding it back would leave the wider faults on main.

At the landing: add the rows below, and take out the row "pxread1 round 2, low" on joining two events in the console. The first row here replaces it. **Mend both majors before a source job is switched on.** Each is one line, and the second needs a database step.

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 3, #2 (main too) | supabase/migrations/20261202170000_b21_01_admin_actions.sql:494; services/discovery/src/discovery/writer.py:899 | Joining a find to a listing in the console sets "last checked" to now and copies no facts. The next run then dates the old facts with the last read. Fix tried: leave out `last_checked = now()` there. Needs a database step. Before a source job is switched on. | major |
| pxread1 round 3, #1 (main too, wider) | services/discovery/src/discovery/pages.py:65 | The mark of a page finds its data block only in the usual spelling, while the reader takes others too. If only that block changes, a re-check gives the old price a new date. Fix tried: one pattern that takes all of them. Before a source job is switched on. | major |
| pxread1 round 3, minor 1 (main too) | services/discovery/src/discovery/writer.py:841; dedupe.py:184 | The organiser is not compared, so an approved listing can show an old one under a new date. Fix tried in `writer.py`: add it to the comparison. | minor |
| pxread1 round 3, minor 2 (main too) | supabase/migrations/20261212380000_pdven_hours_publish.sql:84 | Publishing a find in the console sets "last checked" to now. If the next read finds other facts, that time stays. Fix: use the time when the find was read. Needs a database step. | minor |
| pxread1 round 3, low | services/discovery/src/discovery/pages.py (`_read`); adapters/jsonld.py (`parse_page`) | For a page read in a browser, the mark is made from the page before its scripts ran, so a change is not seen. The list of such sites is empty. Settle it before one goes on. By reading. | low |
