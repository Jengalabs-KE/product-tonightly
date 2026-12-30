# pxwalk15, check round 1

Reviewed commit: `63f87822c6b90ea0c840482693902f674c8f4564`, against main `467162255`
Blockers: 0
Majors: 3
Minors: 10

The piece does what it says on most rows. No role, action or log entry changed. Three new sentences can be untrue, and each has a small fix that I tried.

## Majors

### 1. "Not saved yet" stays after a save that worked
- **Where:** `apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx:21` (the words are at :62)
- **Trigger:** on a takedown, tick a place that has another record merged into it, then save.
- **Told:** "Listings saved." and, above it, "Not saved yet. Press “Save the listings this covers” before you act". A second save does not clear it. Only a reload does, or a tick on the other record.
- **Why:** the save stores both records. The page compares the ticks one by one with what is stored, so one tick is never equal to two records.
- **Smallest fix:** compare listings, not records, with the `same()` helper already in the file: unsaved only if a tick has no stored record of the same listing, or the other way round.
- **Tried:** yes. Shown with the component in a test page (says "not saved" after saves 1 and 2), and on the database (one sent, two stored). With the fix: gone, and real unsaved ticks still show.
- **On main:** no. The sentence is new.

### 2. An appeal can show the reason of another decision
- **Where:** `apps/admin/src/server/data.ts:346` to `:354`
- **Trigger:** two people report the same Take. A moderator hides it on the first report with one reason, then answers the second report with "hide" and another reason. The author appeals the first.
- **Told:** "Reason given: “...”" with the words of the second decision. The person judging the appeal reads the wrong reason.
- **Why:** the page takes the newest note with the same action on the same item. The report already holds a link to its own note (`moderation_action_id`), and it is not used.
- **Smallest fix:** read `moderation_action_id` and `id`, use the linked note, and fall back to today's rule only where there is no link.
- **Tried:** yes. On the database the link gives the first reason and the page's rule gives the second. A test is red without the fix and green with it. A moderator may read the link.
- **On main:** no. Main shows no reason.

### 3. "Nothing found" for a listing that is there
- **Where:** the sentences: `takedowns/[id]/page.tsx:83` and `agents/page.tsx:173`. The cause: `apps/admin/src/server/data.ts:204` and `:413`.
- **Trigger:** search the whole name of a listing that has a bracket or a comma in it, such as "Made-up Grill (Test Road)".
- **Told:** "Nothing found for “Made-up Grill (Test Road)”." or "No venue found for ...". The listing exists. On a takedown this can lead to a wrong answer to the person who asked.
- **Why:** the search turns brackets and commas into spaces, so the whole name can not match.
- **Smallest fix:** turn them into `_` (any one character) in place of a space. One character, in the three searches of that file.
- **Tried:** yes, on the database: 0 rows with the space, 1 row with `_`.
- **On main:** the search misses there too, but says nothing. The untrue sentence is new.

## Minors

| No. | Where | Trigger and what is wrong | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|
| 1 | `takedowns/[id]/page.tsx:83` | N4 is closed only in part. If the venue has upcoming events, a search with no match still says nothing, as those events count as found. | Count the search's own results only. | yes, works | yes |
| 2 | `agents/page.tsx:68` | N8 is closed only in part. The new table says which run, but "What was recorded" is a code such as "refused:rules", so why is still not told. Nothing in the API writes a row for a run that broke. | Put the outcomes in words, and say that a run that broke leaves no row. | no, read | yes |
| 3 | `activity/page.tsx:13` | N24 is closed only in part. A booking row names no area or venue, and shows codes ("from: human_review · to: declined") that the Bookings page now has words for. | Use the words of `words.ts`; add the venue's name. | no, read | yes |
| 4 | `cost/page.tsx:99` | The runs table lower on Cost still shows codes ("agent:finder", "discovery:..."). | Words for them too. | no, read | yes |
| 5 | `src/lib/words.ts:98` | "stopped at the cap" is also shown when a service was stopped by hand below its cap. No screen does that today. | "stopped". | no, read | no |
| 6 | `takedowns/[id]/TakedownActForm.tsx:15` | "Send to the founder" can be read as a message. None goes out; the request is only marked for the founder. | "Mark for the founder", and "tell them today". | no, read | the choice says "Escalate to the founder" |
| 7 | `agents/page.tsx:137` | "Every agent stops for everybody". The same page says that pausing moderation changes nothing yet. | "Tilly stops for everybody". | no, read | no |
| 8 | `activity/page.tsx:52` | "Give a first name as it shows below", but the list below is empty then. | "as it shows in the full list". | no, read | no |
| 9 | `moderation/page.tsx:197` | An appeal against an automatic hold says "No reason is on record for it." The report does hold why (a phone number, or listed words). | Show the report's own reason there. | no, read | main says nothing |
| 10 | `src/server/data.ts:204` | The venue search on Agents stops at 50 names and does not say so. A short word can leave the venue out. | Say "the first 50; type more of the name". | no, read | the 50 is, the picker is new |

## 1. The table, row by row

All 36 rows are there. None is lost.

- **Closed already, true:** N13 (the web test that holds it: 14 passed), N27 (no ID box; held by `staff-names.test.tsx`), and the remove half of N6.
- **Closed, true:** N1, N2, N5, N6, N7, N9, N10, N11, N12, N14, N15, N16, N17, N18 (the two codes it names), N19, N20, N21, N22, N23, N25, N26, N29, N30, N31, N33, N34, N35.
- **Closed, with a fault in the new words:** N3 (major 1), N28 (major 2), N4 and N12 (major 3).
- **Called closed, only in part:** N4 (minor 1), N8 (minor 2), N24 (minor 3).
- **Part left, with a row:** N32 and N36. Both rows are true.
- N9 and N15 still let the second one in and say so. The finding asked for a word, so this is enough.

The walk's 3 blockers and 5 majors are not part of this piece, and the hand-over says so. In today's code I saw the repairs of B1, B3, M1, M2 and M4. For B2, M3 and M5 I went by `STATUS.md` only.

## 2. Who may do what

- No role list changed, in the console or the API. No database file changed, so each log entry is as before.
- Stricter: "correct" needs a reason, in the console and the API. The database function itself still takes one without.
- Stricter on the screen only: the founder's rows on Data quality, and Lift on Everything. The database refused that Lift before too.
- A venue is now paused by name, not by a typed ID. Same action, same reason, same entry.
- No other caller sends "correct" without a reason. The takedown drill files use hide and remove.

## 3. The words

Every changed sentence was read against the code. Those not named above are plain and so. Checked with care: Explore's plain list and name search do keep a hidden area's places (with a filter on they do not, and the sentence says "plain"); only demo bookings can be taken over; only the founder lifts Everything; $1,000 is the limit; an empty week has nothing behind "held back".

## 4. Tests

- **New tests, red without the change:** yes, all, and by what they check, not by a load error.
- **Older tests, none weaker:** one database test now sends a reason with "correct" and expects the same result. One browser spec has the new button names. Nothing else changed.
- The new test for N28 holds the rule of major 2 ("the newest first"). It passes with the fix, as its rows have no link. Add a case with a link.

Tests: pass

- Console, unit: `Test Files  26 passed (26)` / `Tests  262 passed (262)`
- Console, database: `Test Files  12 passed (12)` / `Tests  270 passed (270)` (together 38 files, 532 tests, as the hand-over says)
- Console production build: finished, exit 0
- API staff tests (`test/admin`, `test/weekly`), fresh database, `Built tonightly_api_test from 170 migrations.`: `Test Files  8 passed (8)` / `Tests  170 passed (170)`
- N13's web test: `Test Files  1 passed (1)` / `Tests  14 passed (14)`
- New tests on main's sources: console `Test Files  2 failed (2)` / `Tests  34 failed (34)`; API `Test Files  1 failed (1)` / `Tests  3 failed (3)`
- With the fixes of majors 1 to 3 and minor 1, in a scratch copy: my tries and the four nearest test files `Test Files  7 passed (7)` / `Tests  52 passed (52)`; types exit 0. The whole suite was not run again with them.

The API tests were started three times. The first two runs could not load 6 of the 8 files (`6 failed | 2 passed (8)`, `Tests  32 passed (32)`), because shared packages were not built on this machine. That is the machine, not the code. The N13 test needed the same.

Not checked:
- The browser specs, and the pages in a real browser. Major 1 was seen with the component in a test page.
- The new reads through the real data service. The rights were checked on the database.
- Lint. The look at 390 px and in the dark theme (the dark colours are unchanged).

Verdict: may it land: **no**. Fix majors 1 to 3 first. All three are small and tried. The minors can wait as rows.

## Ready rows for docs/OPEN-ITEMS.md

For the minors, if they are not fixed with the majors:

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxwalk15 round 1, #1 | apps/admin/app/(console)/takedowns/[id]/page.tsx:83 | A search with no match says nothing when the venue has upcoming events. Fix: count the search's own results only (tried). | minor |
| pxwalk15 round 1, #2 | apps/admin/app/(console)/agents/page.tsx:68 | The table of failed runs shows a code, not why, and a run that broke leaves no row. | minor |
| pxwalk15 round 1, #3 | apps/admin/app/(console)/activity/page.tsx:13 | Booking rows in the activity log name no venue or area and show state codes. | minor |
| pxwalk15 round 1, #4 | apps/admin/app/(console)/cost/page.tsx:99 | The runs table on Cost still shows codes for its services. | minor |
| pxwalk15 round 1, #5 | apps/admin/src/lib/words.ts:98 | "stopped at the cap" would also show for a service stopped by hand below its cap. No screen does that today. | minor |
| pxwalk15 round 1, #6 | apps/admin/app/(console)/takedowns/[id]/TakedownActForm.tsx:15 | "Send to the founder" sends no message; it only marks the request. | minor |
| pxwalk15 round 1, #7 | apps/admin/app/(console)/agents/page.tsx:137 | The question says every agent stops, but pausing moderation changes nothing yet. | minor |
| pxwalk15 round 1, #8 | apps/admin/app/(console)/activity/page.tsx:52 | The hint points to names below, where the list is empty. | minor |
| pxwalk15 round 1, #9 | apps/admin/app/(console)/moderation/page.tsx:197 | An appeal against an automatic hold says no reason is on record, though the report holds it. | minor |
| pxwalk15 round 1, #10 | apps/admin/src/server/data.ts:204 | The venue search on Agents stops at 50 names without saying so. | minor |
