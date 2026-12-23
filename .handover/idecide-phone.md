# idecide-phone: hand-over

Status: finished

Task: finding 6 in `.review/idecide-suggest-c2.md`. A phone number or private detail in a reported guest suggestion stayed in the desk's copy for 3 years, and staff could not take it out. 23 Dec 2026.
Ran as: the model the brief set, effort medium.
Base: `origin/oracle/idecide-suggest` (`5eb69eaac`), because that work was not on `main` yet. Land it first.
Next: a check by a session that did not write this.

## Founder said

Nothing typed in this session.

## What changed

- **Closing a report made for "Shares a phone number or private details"** takes the words out of the desk's copy, whatever the decision ("nothing wrong with it" too). The report, reason, decision, times and ids stay.
- **Any other report on a guest's words** has a third choice: "Close and take the words out: phone number or private details".
- **A report already closed:** the Moderation page has a new list, "Closed reports that still hold a guest's words", newest first, 25 a page. Each has "Take the words out", with a reason. It asks first, because it cannot be undone.
- **The reason staff type** is kept for up to 7 years in the log. The database refuses a reason that repeats the number (spaces and country code make no difference) or the words. The page says so.
- Moderators and the founder only. Each removal is logged with who did it, without the words.
- **Database step: `supabase/migrations/20261224000300_idecide_phone_01_words_out.sql`.** The number was free on every pushed branch. It replaces `private.admin_report_decide` (from pxrep) with the lines for guests' words added, and adds `private.admin_report_words_remove`. It is safe to run twice.
- **The advocate's question:** question 8 in `docs/legal/19-tester-privacy-check.md`, section 5, now asks about the friend who wrote the words and **the person written about**: must we delete when either asks, may the rest stay, and must we tell the person written about.
- Same facts corrected in `docs/legal/01`, `08`, `19`, `docs/product/12`, `plan/25`, `supabase/README.md`, `STATUS.md`.

## Tests that failed first

- Database: `not ok 2 - ...and the words leave the copy`, then a stop at the column that did not exist.
- Admin, database: `Tests  1 failed | 71 passed (72)`; the words were still there after closing.
- Admin, page: `Tests  3 failed | 4 passed (7)`.

## Tests run

- Admin, unit, whole package: `Test Files  16 passed (16)`, `Tests  129 passed (129)`.
- Admin, database, whole package: `Test Files  8 passed (8)`, `Tests  156 passed (156)`.
- API, the changed test file and the one beside it (`plans-i-decide-words`, `my-data`): `Test Files  2 passed (2)`, `Tests  58 passed (58)`. `test/admin/parity`: `Tests  3 passed (3)`. No API code changed; one test lists the copy's columns and has the new one.
- Database: `idecide_phone_redaction` 39 ok, `idecide_suggest_words` 56 ok, `pfgdel_guest_deletion` 29 ok, `001_coverage` 1901 ok, `b30_takes` 52 ok; none failed.
- All 141 database steps build from zero. Types and lint of admin: clean.
- The new list's query, by hand against a real data API: open and emptied reports are left out, paging holds.
- Not run: the rest of the API tests, web, contracts and phone tests (not changed), and a browser walk of the Moderation page.
- One mixed run of two database suites at once ended in a deadlock on the shared test database. Each passed when run alone; the lines above are those runs.

## Done when

The brief has no "done when" list. Its lines:

| Line | Result |
| --- | --- |
| Closing a report for that reason blanks the text and keeps the rest | Done |
| Staff can remove it from a report already closed | Done in the console and the database. See the first known limit |
| The person written about is in the advocate's question | Done |
| Tests that fail first | Done |
| Database step 20261224000300 or the next free | 20261224000300 |
| The feature stays off in production | No switch was touched |
| Tests of each changed package | Admin whole; API only the files touched, by the rule of 22 Dec |

## Known limits

- **The API does not serve the console's report actions yet.** `apps/api/src/modules/admin/contract.ts` has only collections and tester codes, so on a server `report.decide` and the new `report.removeWords` answer "Unknown action." They work on a developer machine. This is older than this task and holds for every report decision. **It must be closed before `I_DECIDE_WORDS` is switched on**, or staff cannot take a number out there.
- Database backups keep the old words until they expire.
- The check on the reason catches the number and the full words, not a name or part of the text.
- Reports closed before this step are not emptied by it. Staff use the new list.
- The guest's page still says "our safety desk keeps a copy for 3 years". That is now the longest time, not always the real one.
- At landing: an old pushed branch, `place-visibility-plan-selection`, also replaces `admin_report_decide`, in an earlier step. If it ever lands, this step still has the last word.

## Left

- The independent check.
- Serve `report.decide`, `report.appeal` and `report.removeWords` in the API.
