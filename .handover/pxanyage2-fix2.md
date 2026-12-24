# pxanyage2-fix2: the two majors and five failing tests of the second age-rating check

Status: finished
Ran as: the model the brief set for this build-plus session, effort medium. No helpers.
Branch: `claude/pxanyage2-fix2-p63m3t`, from `origin/claude/pxanyage2-chk2-9z5wfk`. `origin/main` was already fully inside it, so there was nothing to merge.

## What changed

1. **"No bars" leaves bars out** (`services/agents/src/finder/rules.ts`).
   - Tilly reads what the person refuses, takes it out of the question, and shows nothing of that kind.
   - It knows no, not, without, anything but, except, instead of, away from, don't want, avoid, bila, si, sitaki and more. It follows lists: "no bars, pubs or clubs".
   - It works for every kind she knows, not only bars and clubs: "no sushi", "not a museum", "anything but a cafe", "no events".
   - "Not just bars", "why not a bar" and "nothing but bars" still ask for bars. So does "a bar, not a loud bar".
   - "Bars, no clubs" gives bars only. "Live music, no bars" keeps the music and drops bars and clubs.
2. **It holds on every path**: our list, with a time or without, things to do, web finds, a plan for a night out, and guests on a plan link. When the model reads the question, the rules still check its answer.
3. **Clubs that are not nightclubs come through from the web** (`finder/router.ts`). "Club" counts only as nightclub, night club or clubbing, or when the find's tags say so. Tapas bars, "Bar & Grill" and tea lounges come through too.
4. **The database rights list** (`packages/ranking/sql-tests/b25_001_rights_test.sql`) now names `is_kept_out`.

No new database step. The API is the only part to put live for this fix.

## Each test failed first

New tests, run on the code before the fix and after it:

| What | Before | After |
| --- | --- | --- |
| Words and web finds | `93 failed, 12 passed (105)` | all pass, in the 2885 below |
| Asking Tilly on a database, members and guests | `17 failed, 16 passed (33)` | `33 passed (33)` |
| The four agents tests from the check | `4 failed, 89 passed (93)` | all pass, in the 2885 below |
| The rights list | 1 failed, in the check; not run again here | `total 299 checks, 0 failed` |

Of the 93, some failed only because the new "is this refused?" function did not exist yet. The tests for words that must still ask for a bar are of that kind. One phrase, "dinner or anything but clubs", was added after the "before" run. "Live music, no bars" on the database passed before the fix too; its word test failed first.

## Tests run

The changed files and those beside them, plus the whole agents package, because the last fix missed tests there. Not the full suite.

| What | Result |
| --- | --- |
| agents, whole | `2885 passed (2885)` |
| API ask, database, in two parts | `110 passed (110)`, `69 passed (69)` |
| API guests on a plan link, picks and pitches, database | `34 passed (34)` |
| API advisory, Tilly file, database | `2 failed, 20 passed (22)`; the same 2 fail before this fix, and the check saw them fail on main |
| ranking, SQL checks | `total 299 checks, 0 failed, 0 files with problems` |
| type checks | clean: agents, API, ranking |
| lint on the changed folders | clean |

## Done when

- Start from the checked branch, merge main: **done**, main was already in.
- Major 1, "no bars" gives bars: **done**, with every row of the check's table tested, and guests.
- Major 2, supper clubs dropped: **done**, with every name the check gives tested.
- The five failing tests: **done**.
- no, not, without, anything but before a kind of place excludes it, with a test that failed first for each: **done**.
- Tests of changed packages, type checks: **done**, as above.
- This hand-over: **done**.

## Known limits

- Tilly was tested on her written rules and recorded model replies, not on a live model.
- Refusing a food also drops places that serve it among other things: "no sushi" drops a restaurant tagged sushi.
- It reads kinds of place, not areas: "not in Westlands" is not read as leaving Westlands out. That was so before.
- "No bars, clubs please" can mean two things. At the start of a question it is read as asking for clubs; after other words ("dinner, no bars, clubs") both are left out.
- A web find called only "Club Something", with no tag to say it is a nightclub, comes through. That follows the check's own rule.
- The two advisory tests that fail on main are not fixed here.

## What is left

1. The check's other minors are open; minor 2 is fixed here. Minor 1, "bars with nyama choma" finds no bar, is the most common in Nairobi.
2. Nilay still chooses Frequent or Infrequent for alcohol in the store forms.
3. The orchestrator lands this with its earlier database step, `20261224080000`.
