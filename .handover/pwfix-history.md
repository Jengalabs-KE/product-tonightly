# pwfix-history

Status: finished
Ran as: model sonnet, effort medium (as briefed).
Started from origin/main `dfcf13d55`. Walk report: `.review/pwalk14-r1.md` on the walk branch.

## What changed

- **M3, a place's history.** The History table on a place now lists every time it was hidden, removed or shown
  again: when, who, the reason typed, and through which door (listing switch, report, appeal, takedown request,
  merge, split). Newest first, together with the other saved changes. The first column is now "When".
  The facts come from the activity log through a new view, `public.admin_place_trail`, readable only by curator,
  ops and founder (active account and second step). It still shows after a removal.
- **M4, moving an event.** Changing only the start moves the end by the same amount. An end before the start is
  refused ("the end is before the start; give the right end too").
- New database step: `supabase/migrations/20261224050000_pwfix_history_01_event_end_and_place_trail.sql`.
  It copies `private.admin_event_edit` from b21_01 and adds the end lines. If b21_01 is run again, run it after.
- `apps/admin/scripts/db-apply.sh`, `db-unapply.sh` and the database test harness know the new step.

## Tests run (only the changed files and their neighbours)

New tests, before the fix:

    Test Files  2 failed (2)
         Tests  9 failed | 2 passed (11)

The 2 that passed cover what already worked (an end the curator gives; "No changes yet.").

After the fix: `test/db/` pwfix-history, actions, review-fixes, queue, rights; `test/unit/` place-history,
venue-tag, contract, lib:

    Test Files  9 passed (9)
         Tests  164 passed (164)

`supabase test db supabase/tests/001_coverage_test.sql` (grants on every table and view):

    Files=1, Tests=1913
    Result: PASS

`pnpm typecheck` in `apps/admin`: clean. ESLint on the changed TypeScript files: clean.
The full suite, the browser tests and the builds were not run.

## Done when

- M3 fixed, with a test that failed first: done.
- M4 fixed, with a test that failed first: done.
- New database step numbered from 20261224050000: done.
- Tests of changed files and neighbours, and type checks: done (above).
- Other faults left alone: done.
- Hand-over written: this file.

## Known limits

- Not seen in a running console or on the public page; the page is tested by rendering it with made-up rows.
- Events already saved with an end before their start stay wrong until a curator gives a new end. Other fields
  on them can still be corrected; moving only their start is refused.
- M4 covers the event page's edit only. Other writers of event times (the queue's approve, loaders) do not use
  this function and were not checked.
- Hides made by automatic jobs or source switches are not staff decisions and add no line with a reason.
- The event page's history is unchanged (M3 is about places).
- A curator can now read, on a place, the reason a moderator typed when hiding it from a report.
- The usual line for an edit (for example "update") still sits beside the new line for the same hide (see N16).
- STATUS.md is not edited here, to avoid clashes with other fix tasks. The assigned branch name does not follow
  the branch-name rule in the repository's instructions; it was used as assigned.

## What is left

Merge, and apply the new database step wherever the console runs.
