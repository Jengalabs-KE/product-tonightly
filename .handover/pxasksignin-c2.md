# pxasksignin-c2

Status: finished

Kind: review, round 2 check of the first fix. Report: `.review/pxasksignin-c2.md`.
Ran as: opus, effort high (as set in the brief; the effort cannot be read from inside the session).
Reviewed: `origin/claude/pxasksignin-fix1-7k3qla` at `07e66d6bf`, with `origin/main` at `0730253ec`.

## Result

Blockers 0, majors 0, minors 3. Tests: pass. Both round 1 majors are closed. It can land.

## What changed

Only two files: the report and this hand-over. No product code was changed. The local merge was not pushed.

## Tests run

Diff tests with the files beside them:

     Test Files  6 passed (6)
          Tests  278 passed (278)

Wider web run:

     Test Files  124 passed (124)
          Tests  2073 passed (2073)

`services/agents` (limits-pt38, finder, advisory-finder):

     Test Files  3 passed (3)
          Tests  52 passed (52)

- Type check of `apps/web` and `services/agents`: pass. Lint of the changed files: pass.
- First-screen check: pass. `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`

## Done when

The brief has no "Done when" lines. Against its task:
- Say whether both majors are closed: done, both are.
- No one told their allergies were used when they were not, or treated as another person: done, held in every case tried.
- Whether the visitor limit can be escaped: done. The fix opens no new way, and the count per address is the firm stop.
- Diff tests, type check, first-screen check: done, all pass.
- Report only, with counts and the tests line at the top: done.

## Known limits

- Not run: the full suite, the API's own database tests (no Docker here), the Playwright suite, a look in a real browser.
- The visitor count was tried on the real count code and database function, not through a running API.

## What is left

- Three minors, all small. None needs to hold up the landing.
- Two older faults that need their own tasks:
  1. The visitor limit per address works out at 20 a day, not the 200 the code says. Nilay should choose the number.
  2. Browsers that block storage share one device text when they ask for a sign-in code.
- The plan page has almost no room left under its 300 KB limit. Save weight there before the next shared web change.
