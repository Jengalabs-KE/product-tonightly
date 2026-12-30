# pxread1-chk5: short check of "a correction keeps the date"

Status: finished
Model and effort: the model that the brief names, effort high.
Reviewed: bee7708e9 against b45612fef and main 16cf127c3. The report is `.review/pxread1-r5.md`.

## Result

Blockers 0, majors 2, minors 3. **May it land: yes.**

- Major 1 (main too): our own short text about an event can name an old price under a new "last checked". Mend it before a source job is switched on.
- Major 2: the console's line "Sold out: shown with the time we checked" is no longer so. One line of words, at the landing.

## What changed

Two files only: the report and this hand-over. No code, no database step, no other document.

## Tests run

| What | Count lines |
| --- | --- |
| My own random orders, on the branch | 280 orders, 24,241 facts compared, 0 wrong dates |
| The same, without the database step | 80 orders, 65 with a wrong date |
| `test_page_reads_round4.py` | `27 passed` |
| `test_page_reads.py`, `test_page_reads_round1.py` | `185 passed` |
| `test_page_reads_round2.py`, `test_page_reads_round3.py` | `55 passed`, `40 passed` |
| `supabase/tests`, the two pxread1 files | 7 ok, 5 ok, 0 not ok |
| console, database tests, two files | `Tests 23 passed (23)` |
| console, page tests, two files | `Tests 12 passed (12)` |

## Done when

- At least 240 random orders with corrections, publishing, joining, hiding and reads, no old fact under a newer date: **280 run. Yes** for price, start, end, organiser, line-up, age limit and venue. **No** for our own text and for a status that staff set (majors 1 and 2).
- The database step twice, on data and empty, no row changed, rights and owner as before, one line differs: **yes**.
- What a correction still dates, and whether the sentence is so: **answered**, in part 3 of the report.
- New tests red without their change, older ones none weaker: **yes**.
- The report is pushed and no test runs any more: **yes**.

## Known limits

- "Main too" is by reading for the discovery part. Main was not run.
- The rest of discovery, `supabase/tests` and the console were not run again. The builder's hand-over has those counts.
- No browser, no real page, no real hosted stack.
- I could not find the owner's yes to list 152 in the repository.

## What is left

The landing, with the one line of words of major 2 and the ready rows at the end of the report. The orchestrator does it.
