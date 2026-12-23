# pxrep-fix1: a second report about a Take is never dropped

Status: finished
Model and effort: opus, medium
Branch: the session branch (its assigned name names a vendor; land it under a neutral name, decision 146). Starts from the pxrep build at `4f4fe692e`, with `origin/main` at `2b0cc6331` merged in (no conflicts). The first review is copied to `.review/pxrep-r1.md`.

## What changed

**The major (finding 1), Takes, comments, replies and people** (`apps/api/src/modules/takes/moderation.ts`):

- A second report by the same person moves the open one up by how serious its kind is, not by the clock. A day-old spam report no longer swallows a safety concern. Order: dispute, fraud, spam or other, safety, harm, legal.
- Every new word and every other reason is kept in the note ("Also: spam: ..."). The same words again are not added twice.
- Due times only get earlier. New words about harm get their one-hour first look, also on a report of another kind.
- The open report is locked while words are added. If staff decide it first, the new concern is filed as a new report.
- A legal notice stays the founder's, whatever is added to it.

**Minors in the same lines:**

- **3 and 7:** `joinNotes` is now in `apps/api/src/lib/report-note.ts`, used by places, events, parties and Takes. It never cuts. A note takes ordinary additions up to 3,800 characters; then the person is told the last message was not added (409). An addition that makes the report more serious always fits. Each message is still at most 500 characters.
- **4:** harassment added to an open party safety report gets a one-hour first look.
- **5:** moving up never makes a place, event or party report due later.
- **6:** a test now holds the party row lock.

**Not fixed: finding 2** (minor). It changes what the staff queue sends and takes back, so it is not small.

Migration: `20261223150000_pxrep_02_report_note.sql` (the note may hold 8,000 characters). Safe to run again; run twice here. No other branch uses that number.

## For whoever lands it

- **Order:** both pxrep migrations first, then API and console, then discovery. The new API needs the longer note: without the migration, a long addition fails with an error.
- After the new API is up, run `20261223130000_pxrep_01_reports.sql` once more (see the review).
- **Rolling back only the API:** leave the longer note limit in place. The old code would cut a long note to 500 characters if the same person reported again.

## Tests

Only the changed files and those beside them, on a local database built from all 134 migrations, with made-up data.

```
apps/api takes: moderation            Test Files  1 passed (1)    Tests  50 passed (50)
apps/api takes: text-hold, trust,
  social                              Test Files  3 passed (3)    Tests  25 passed (25)
apps/api listings                     Test Files  1 passed (1)    Tests  30 passed (30)
apps/api parties                      Test Files  1 passed (1)    Tests  28 passed (28)
apps/api parties f8-flow and privacy,
  route-table, privacy                Test Files  4 passed (4)    Tests  29 passed (29)
supabase/tests                        001: 1861 ok, b30: 52 ok, 006: 70 ok, 012: 49 ok; 0 "not ok", 0 errors
```

Type check of the API exits 0. Lint of the changed files exits 0.

The same new tests on the code before this fix:

```
takes moderation    Tests  7 failed | 43 passed (50)
  day-old case only Tests  1 failed | 49 skipped (50)
listings            Tests  4 failed | 26 passed (30)
parties             Tests  2 failed | 26 passed (28)
```

Not run: the full suites, the console tests (no console file changed here), the web and phone suites, a browser, a phone, any deploy.

## Done when

- **Every major fixed, with a test that failed first: yes.** Day-old spam then safety, threat then safety, and safety twice all failed before and pass now.
- **Minors only where small and in the same lines: yes** (3, 4, 5, 6, 7). 3, 4 and 5 have tests that failed first. 7 only moves code.
- **The two "decided while it is being saved" tests** (Takes and parties) passed on the earlier code, which was already right there. With the lock taken out of the new code, both fail.
- **Two existing listings tests and one Takes test were changed:** they expected the cut note, or no first reason in the note.
- **Review copied into the branch: yes.**

## Known limits

- Finding 2: another person's report saved in the same few milliseconds as the queue is read can still be closed with it.
- When someone adds a legal notice to their own open threat or safety report, the whole report becomes the founder's to decide. Moderators still see it, with its first-look time, but cannot act on it. This keeps the rule that only the founder decides legal notices. **Nilay may want to choose otherwise.**
- When a report is full, a further message of the same or a less serious kind is refused, and the person is told so.

## What is left

A second review by a fresh session, then landing.
