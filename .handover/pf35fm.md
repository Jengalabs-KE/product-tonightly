# pf35fm: two untrue lock lines (pf35f check, majors 1 and 2)

Status: finished

Model: sonnet. Effort: medium.

Start point: `origin/claude/pf35f-fix1-organizer-confirm-6id5p7` (d4a5de3b7) merged with `origin/main` (ce05c6e89), clean.
Review read from `origin/claude/product-tonightly-review-r2-jwgihl`, `.review/pf35f-c2.md`.

## What changed

- `apps/web/app/(guest)/_components/guest/GuestApp.tsx`: the link page on a locked plan says "Wanjiru's plan is decided." (with no name: "The organiser's plan is decided."). Before: "Wanjiru locked the plan.", also when the timer or a co-organiser locked it.
- `apps/api/src/modules/plans/loop.ts` (`lockedWhy`): when someone who is in did vote, but only on places since ruled out, the lock line says:
  - "No votes for a place that still fits everyone, so this is Plansy's best fit for the group." (then "Wanjiru confirmed it." if locked by hand)
  - "No picks for a place that still fits everyone, so B stands." (same)
  It names nobody and no kind of limit. The place chosen and the decision rules do not change. When nobody voted, the old lines stay.
- Tests: four cases in `apps/api/test/contract/plans-lock-line.test.ts` (votes and picks, by hand and by timer), one in `apps/web/app/(guest)/_tests/why-once.test.tsx` (link page).

## Tests run

Local database (Supabase in Docker). Only the changed test files and those beside them. The full suite was not run.

Before the fix, the new tests failed:

```
API plans-lock-line
      Tests  4 failed | 15 passed (19)
Web why-once
      Tests  1 failed | 1 passed (2)
```

After the fix:

```
API: plans-lock-line, plans-lifecycle, scenarios/sc-05
 Test Files  3 passed (3)
      Tests  44 passed | 2 expected fail (46)
Web: app/(guest)/_tests (whole folder)
 Test Files  28 passed (28)
      Tests  300 passed (300)
```

Type check: api and web clean. Lint on the four changed files: clean.

## Done when

The brief has no "Done when" list. Line by line from the task:

- Start from the fix branch merged with current main: done.
- Link page no longer says the organiser locked a plan the timer locked: done, test failed first.
- No "Nobody voted" (or "Nobody picked") on a lock line when people did and their choice was ruled out: done, tests failed first.
- Nothing reveals whose limit ruled a place out: done, the new lines name nobody and no limit.

## Known limits

- Plans already locked keep the line stored at the time. The link page text is fixed for old plans too.
- If the only voter dropped out, the line still says "Nobody voted" (as the earlier fix left it). The same if the organiser removed the voted place from the list.
- Only lines stored at the lock changed. What the app says before the lock was not checked or changed.
- Not tried in a real browser or on a phone. Journey tests not run.
- The review's minors (3 to 8) are not in this task.

## Left for the orchestrator

- Branch name: the assigned branch `claude/guest-link-lock-messages-gbnt6m` names an AI vendor, against decision 146. So does the earlier fix's merge commit `a2b98b664`, which is in this history. Cherry-pick or rename when landing.
- No STATUS.md edit made. Suggested line: "pf35fm: the link page and the lock line no longer claim things that did not happen."
