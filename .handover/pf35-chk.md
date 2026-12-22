# pf35-chk: check of the fix, round 2

Status: finished

Model: opus. Effort: high.

## Result

No blockers, no majors, three minors. Ready to land. The review is `.review/pf35-c1.md`.

## For the orchestrator

- **`main` moved twice during the check:** `d77526244`, then `7bc13892b`, then `426e6c277`. I merged and ran the suites on all three. All are green.
- **Conflict:** `STATUS.md` only. Keep both sides whole.
- **Landing:** cherry-pick, not fast-forward. The ten commits and their order are in the review. Only the last one conflicts.

## What changed

Two files: `.review/pf35-c1.md` and this one. No code changed. The local merges were not pushed and are removed.

## Tests run

On the merge with `426e6c277`:

```
Running 16 tests using 4 workers
  16 passed (1.9m)

 Test Files  26 passed (26)
      Tests  394 passed | 4 expected fail | 48 todo (446)

First screens: 60 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 295.5 KB.
```

Type check and lint of the `tests` package: clean.

With the product broken on purpose, one break in each of the six group journeys: `6 failed`, each at the check that guards it.

## Done when

- **Are the three majors closed:** yes.
- **Do the tests fail when the thing they guard is broken:** yes, seen for each one.
- **Is the visible-name test green on the merge:** yes, on all three versions of `main`.
- **Did the fix break anything:** no product code changed. Stopping the runner by its process id is slower (minor 1).
- **How to settle the merge conflict:** in the review.
- **`.review/pf35-c1.md` written:** yes.

## Known limits

- The round 1 review is not in the repository. I worked from the fix hand-over's account of it.
- The deliberate breaks and the stop tests were run on the first merge (`d77526244`), not repeated on the later two.
- As in the two hand-overs before this one, `scripts/db-start.sh` failed in this container, and I made its Docker network by hand.

## What is left

Nothing for this check. The three minors are open.
