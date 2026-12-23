# pxlooks-last

Status: finished
Run as: sonnet, effort medium.

## What changed
- Started from the pxlooks fix branch (commit ebb14ab13) and merged current main (01bb0f4c5). No conflicts.
- Copied the second check to `.review/pxlooks-c2.md`.
- Major (finding 1): updated the one stored picture, `plan-error` in `apps/web/src/consumer/plan/_tests/__snapshots__/views.test.tsx.snap`. One line. Only the sentence "Your vote didn't save." is gone. No product code changed.
- The match percentage is shown as before.

## Tests run
The existing snapshot test was the failing test. It failed before the change:

```
 Test Files  1 failed | 147 passed (148)
      Tests  1 failed | 2254 passed (2255)
```

After the change, the whole web test command (`pnpm test` in apps/web, which includes the first-screen check), exit 0:

```
 Test Files  148 passed (148)
      Tests  2255 passed (2255)
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 297.9 KB.
```

The shared packages the web app imports were built first with `pnpm --filter '@tonightly/web^...' run build` (the `turbo` binary did not start in this container). Mobile and other packages were not run: nothing of theirs changed here. Type check and lint were not run: the only change is a stored test picture.

## Done when
- Start from the fix branch and merge current main: done.
- Read the last check and copy it in: done.
- Fix only the majors, each with a test that failed first: done (one major).
- Run the whole web test suite: done, all pass.
- Do not change whether the match percentage shows: unchanged.

## Minors left (from the check, not touched)
- 2: match percentage still shown here and removed on the pf20m branch; Nilay's choice before landing.
- 3: guest plan page says "You're offline" for almost any failed first load.
- 4: phone event cards on Today show no day; the pf20m branch fixes it.

## Known limits
- The check noted one unsteady test (`pf27fix.test.tsx`). It passed in both full runs here.

## What is left
The last check and landing, by the orchestrator. The assigned branch name breaks the repository's branch-naming rule; rename it when it is merged.
