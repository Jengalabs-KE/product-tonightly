Round: 1
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: pass

Checked: `idecide-phone-redaction-hw1s13` at `f8d886409`, merged locally (not pushed) with `origin/main` at `90af6932a`. It is built on the guest suggestions work (`5eb69eaac`), which is not on `main` yet, so only its own two commits were reviewed. The one conflict is text in `STATUS.md`.
Reviewer: a session that wrote none of this code. Made-up data only. "Seen" means it was run on a real, throwaway local database; "read" means it was found by reading.

Database step number: **`20261224000300`**. No other pushed branch uses it.

Verdict: finding 6 is closed in the database and the console code. It can land after the guest suggestions work. **Two things are not in this branch's hands and must be settled: another finished branch undoes it if both land as they are, and on a server staff cannot use it yet** (see "Before it lands or is switched on").

## Is finding 6 closed?

| Asked | Result |
| --- | --- |
| A private detail is blanked when a report is closed for that reason | **Yes (seen).** Also when staff choose "nothing wrong with it". The reason, decision, times and ids stay. Not on a server yet, as in the next line |
| Staff can remove it from a closed report | **Yes in the database and the console code (seen).** Not on a server yet: the API does not serve either action (read) |
| No other copy keeps it | **Yes (seen), with minor 1.** See the next table |
| Only staff can do it | **Yes (seen).** Moderator and founder only |

**Other copies.** The real flow was run: a guest types a name and number, the organiser reports it, staff act. The whole database was dumped and searched after each step.

| After | Tables that hold the words |
| --- | --- |
| The guest types | the plan's live words only |
| The organiser reports | the desk's copy only |
| Staff close it as "phone number or private details" | none |
| Staff close a report made for another reason | the desk's copy only |
| Staff take the words out of that closed report | none |

The API's log lines did not hold them either. Backups are outside this: the nightly job keeps the newest 7, so old words go as those are replaced. The build's hand-over says so.

**Who.** Closing and taking out were each tried as six people. Moderator and founder: done. Curator, ops, plain member, venue staff: refused. Taking out as a suspended moderator, or with no person named: refused. Signed-in and signed-out users cannot call either function. The organiser who reported and a curator read none of the copies.

**The closed list.** The console's own query was run on a real data API (v16.6, the version the project's tool uses): 30 closed reports gave 25 and 5 rows, none twice. Open and emptied reports were left out. A page past the end is empty. A curator gets nothing.

## Minors

1. [minor, seen] `supabase/migrations/20261224000300_idecide_phone_01_words_out.sql:28-34`. **The check on the staff member's reason misses a number when another digit follows it.** It joins the digits and compares only the last 7. So these reasons were accepted, and the number went into the staff log:

   | The guest's words | The reason staff typed | Result |
   | --- | --- | --- |
   | Call Asha 0700 000 001 | Held 0700000001 | refused |
   | Call Asha 0700 000 001, 8pm | Held 0700000001 | **accepted** |
   | Asha 0700 000 001 / 0711 111 112 | Held 0700000001 | **accepted** |

   The log is kept for up to 7 years and refuses changes and deletions, so the number could not be taken out again. The page does tell staff not to write it. Smallest fix: refuse when any 7 digits in a row of the reason are also in the digits of the words. Tried on four cases, a date included: right each time. An email address or a short ID number is not caught either; the page's warning covers those.

2. [minor, read] `apps/admin/app/(console)/moderation/page.tsx`, the open reports form. **Closing deletes the words for good without asking first.** "Take the words out" on a closed report asks "This cannot be undone"; closing an open one only has a line of small text. Smallest fix: the same question when the reason is "phone number or private details" or the choice is "take the words out".

3. [minor, read] `.handover/idecide-phone.md`, "Known limits", last line. **It says this step has the last word on `admin_report_decide`. That is not true for `20261224010000`** (next section).

## Before it lands or is switched on

Not counted as findings, because the cause is outside this branch.

- **The source-quality branch undoes this change (seen).** `product-tonightly-review-fixes-4yfwxr` (hand-over finished 23 Dec) has step `20261224010000_pu2_01_source_quality.sql`. It runs later and replaces `private.admin_report_decide` with a copy that lacks these lines. With both applied, closing a report **keeps** the phone number, "take the words out" is refused on an open report, and the reason is not checked. `idecide_phone_redaction_test.sql` then fails 12 of its 39 checks. Whichever lands second must hold both sets of lines, in the step with the higher number. Run that test after the merge.
- **On a server, staff cannot close these reports or take words out (read).** `apps/api/src/modules/admin/index.ts:140` answers "Unknown action." for `report.decide` and `report.removeWords`. This is older than the branch and is true of every report decision. The build's hand-over names it. **Close it before `I_DECIDE_WORDS` is switched on.**
- The guest suggestions work must land first. This step changes a table that work makes.

## The database step

- All steps build from zero in order.
- It can be run again: applied twice more, no error.
- It takes nothing out of reports closed before it. Staff use the new list.

## Tests

On the merged code. Each database suite had its own copy of the local database.

| What | Result |
| --- | --- |
| Type checks: admin, api | clean |
| Lint: admin whole, api changed file | clean |
| Admin, unit, whole package | `Test Files  16 passed (16)`, `Tests  129 passed (129)` |
| Admin, database, whole package | `Test Files  8 passed (8)`, `Tests  156 passed (156)` |
| Database, all 70 files | 5662 ok, none failed; `idecide_phone_redaction` 39 ok |
| API, whole package, part 1 of 3 | `Test Files  47 passed (47)`, `Tests  569 passed \| 1 expected fail (570)` |
| API, part 2 of 3 | `Test Files  47 passed (47)`, `Tests  555 passed \| 9 expected fail (564)` |
| API, part 3 of 3 | `Test Files  47 passed (47)`, `Tests  665 passed (665)` |
| Own checks (not kept): the whole flow with a search of the database; the closed list on a real data API | `Tests  1 passed (1)` each |

Not run: web, contracts and phone app tests (this branch changes none of them), and a browser walk of the Moderation page.
