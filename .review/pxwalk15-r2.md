# pxwalk15, check round 2 (the last)

Reviewed commit: `13d3342ec81830075fcf6d5a3bab1fc5e3027af5`, against `63f87822c` and main `e3e7d0d6f`
Blockers: 0
Majors: 0
Minors: 7 (3 of them main has in full too)

The three majors of round 1 are closed. I tried each by its own trigger on the real pages, with a local database and made-up data. The repair took no right away from anyone and gave none. What is left is small.

## 1. Round 1, point by point

| Point | Closed? | How I know |
|---|---|---|
| Major 1, "not saved yet" after a save that worked | yes | Tried in a browser. One tick on a place with a merged record, saved: the sentence goes. It comes back with a real change. After a save the database refused, it stays, as it should. |
| Major 2, the reason of another decision | yes | Tried in a browser, as a moderator. Two decisions on one Take: the appeal shows the first, the one its report links to. No link and two that fit: "The reason is not certain". No link and one that fits: held by a test. |
| Major 3, "nothing found" for a listing that is there | yes | Tried in a browser. Names with brackets, a comma, %, _, *, a backslash, straight quotes, &, +, #, square and curly brackets, accents and an emoji were each found by the whole name, and only that name. Brackets and comma were tried on Agents and Places too. |
| Minor 1, events at the venue counted as found | yes | test, read |
| Minor 2, codes in the table of runs | yes | test, read. The new sentence is true: nothing in the API writes a row for a run that broke. That part has its row. |
| Minor 3, booking rows in the log | yes | Tried in a browser: venue, area, states and cause in words. |
| Minor 4, codes on Cost | yes | test, and no code left on the page |
| Minor 5, "stopped at the cap" | yes | test, read |
| Minor 6, "Send to the founder" | yes | test, read |
| Minor 7, "every agent stops" | yes | test, read |
| Minor 8, "as it shows below" | yes | test, read |
| Minor 9, an automatic hold with no reason | yes | Tried in a browser: "Hidden automatically: it seems to include a phone number." |
| Minor 10, the list cut at 50 | yes | test, read |

## 2. Findings

None of these stops the landing.

| No. | Severity | Where | Trigger and what is wrong | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|---|
| 1 | minor | `apps/admin/src/server/data.ts:113` | A name with an apostrophe or quote mark is missed when one side has the curly sign and the other the straight one, as in a name copied from an email. Two spaces for one miss too. The page then says "Nothing found". | Let ' ‘ ’ " “ ” stand for any one sign, as a bracket does, and make many spaces one. | yes, fault and fix | the miss is, the sentence is new |
| 2 | minor | `apps/admin/src/server/data.ts:113` | Brackets with only a space between them match almost every listing (27 rows). The comment above says such a search can not. | Count a space as such a sign: add `\s` to the test in that line. | yes, fault and fix | no |
| 3 | minor | `apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:26` | "Listings saved.", or the words of a refused save, stays on the page after the next tick. So "Not saved yet" and "Listings saved." can show together. | `setMsg(null)` when a tick changes. | yes, fault and fix | the old message stays there too; the pair is new |
| 4 | minor | `apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:19` | After that same save, the second record of the listing shows with an empty box, though the request covers it. A reload ticks it. Ticking it does no harm. | Let a box count as ticked when a record of the same listing is ticked: use `same()` there. | yes, fault and fix | yes |
| 5 | minor | `apps/admin/src/lib/words.ts:214` | A Take that staff hid reads "hidden while checked", also when that decision closed its report and nobody is checking it. | "hidden". | fault seen, fix not tried | no, main shows the code |
| 6 | minor | `events/[id]/page.tsx:81`, `src/components/QueueBench.tsx:344`, `sources/page.tsx` | Code words left: the names of an event's facts (such as ticket_url), the score parts of a queue item, and the sources' own names. The repair's row names only the log's actions and the pause list. | Words for them, or a row. | seen on the pages | yes |
| 7 | minor | `apps/admin/app/(console)/error.tsx:7` | If the answer to a save is lost on the way, the page says "Nothing was changed". The change may have been made. | "The page could not load. Reload it to see what was saved." | the sentence was seen with a request that never left, where it is true; the other case was read | yes |

**Why number 1 is not a major.** In round 1 the exact name was typed and still missed. Here the typed text differs from the stored name by one sign. A shorter word finds it, and main misses it the same way. It is the first one to mend, and it is one line.

## 3. New and changed words

All were read against the code. Apart from numbers 5 and 7 they are plain and true. Checked with care:

- "A run that broke part-way leaves no row here": true for every writer of that table.
- "No message goes out. Mark it, and tell them today.": true.
- "The reason is not certain": shown only when two or more notes fit and there is no link.
- The two "Hidden automatically" sentences match the two automatic checks.
- The new lists on a place hold just the values the database takes. Two were chosen and saved, with the log entry.

I opened 25 pages as the founder and looked for words joined by an underscore or a colon. Only the three places of number 6 had any.

## 4. Who may do what

Unchanged. The repair touches no role list, no action, no contract, no API file and no database file. The two columns it reads in addition were already open to moderators, and to nobody new. The log reads venues of bookings only for the two roles that could read bookings before. 200 booking rows at once load well.

## 5. The tests

- **New tests without the change:** red, by what they check. The search test on the database is red because the search rule does not exist there. What it holds was also tried on the pages.
- **The 39 that stay green there** are older cases and word lists that already had words, as the hand-over says.
- **Older tests, none weaker:** one case was replaced by three (major 2, as asked). One got a line more. One browser spec now expects the words in place of the codes, and matches the whole text.
- Not held by the words test: "How to book", the kinds in the queue, and the names in the log. I compared "How to book" with the database by hand: it is complete.

Tests: pass

- Console, unit: `Test Files  27 passed (27)` / `Tests  304 passed (304)`
- Console, database: `Test Files  13 passed (13)` / `Tests  280 passed (280)` (together 40 files and 584 tests, as the hand-over says)
- Venue claims: `Test Files  2 passed (2)` / `Tests  58 passed (58)`
- Console types: exit 0. Lint: exit 0. Production build: exit 0.
- New and changed test files on the old code: unit `Test Files  3 failed (3)` / `Tests  37 failed | 39 passed (76)`; database `Test Files  1 failed (1)` / `Tests  10 failed (10)` (together 47 failed and 39 passed, as the hand-over says)
- With the fixes of numbers 1 to 4, in a scratch copy, the nearest files: unit `Test Files  3 passed (3)` / `Tests  54 passed (54)`; database `Test Files  1 passed (1)` / `Tests  10 passed (10)`; types clean.

Not checked:

- The API staff tests were not run. The repair changes no API file.
- The browser specs of the repository were not run. They need a local mail inbox, which was left out. I used my own steps in a browser.
- Whether two hides of one report through the API could change which reason an appeal shows. No screen uses that way today.
- The look at 390 px and in the dark theme.
- The website part, which came in with main and was checked there.

Verdict: may it land: **yes**

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxwalk15 round 2, #1 | apps/admin/src/server/data.ts:113 | A search misses a name whose apostrophe or quote mark is curly on one side and straight on the other, or that was typed with two spaces, and says "Nothing found". Fix: let those signs stand for any one sign and make many spaces one (tried). Mend this one first. | minor |
| pxwalk15 round 2, #2 | apps/admin/src/server/data.ts:113 | A search of only brackets and a space matches almost every listing. Fix: count a space as such a sign (tried). | minor |
| pxwalk15 round 2, #3 | apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:26 | The message of the last save stays after the next tick, beside "Not saved yet". Fix: clear it on a tick (tried). | minor |
| pxwalk15 round 2, #4 (main too) | apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:19 | After a save, the merged record of a ticked listing shows an empty box until a reload, though it is covered. Fix: use `same()` for the box (tried). | minor |
| pxwalk15 round 2, #5 | apps/admin/src/lib/words.ts:214 | A Take that staff hid reads "hidden while checked", also when nobody is checking it any more. Fix: "hidden". | minor |
| pxwalk15 round 2, #6 (main too) | apps/admin/app/(console)/events/[id]/page.tsx:81; src/components/QueueBench.tsx:344; app/(console)/sources/page.tsx | Code words left: the names of an event's facts, the score parts of a queue item, the sources' own names. | minor |
| pxwalk15 round 2, #7 (main too) | apps/admin/app/(console)/error.tsx:7 | When the answer to a save is lost, the page says nothing was changed, which may not be so. | minor |
