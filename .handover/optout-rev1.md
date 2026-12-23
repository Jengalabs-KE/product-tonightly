# Hand-over: optout-rev1 (review round 1)

Status: finished
Model: opus (Opus 5.6)
Effort: high
Branch: oracle/optout-rev1-a1

## Founder said

Nothing yet.

## Result

Verdict: fix needed. 8 findings: no blocker, 3 majors, 4 minor, 1 low. The report is `.review/optout-r1.md`.

1. **Two rules now exist.** `main` got its own opt-out rule (pvai) in the same two functions. The branch does not merge, and keeping either side makes opt-outs weaker.
2. **A handle opt-out typed as a Facebook link stops other venues.** One `facebook.com/profile.php?id=...` stops every venue with a `profile.php` link.
3. **The discovery list drops the query.** An opt-out of one `?id=` page stops all of them, or the whole host. This is older than the branch, but the spec promises otherwise.

## Needs a decision

Finding 3: `main`'s new rule drops the query on purpose, to block more and never less. The spec says a page opt-out must not stop the whole host. Someone has to say which one holds before the fix.

## Tests

- The new tests pass. Two tests fail, and both fail the same way on the old code: one in Ask, one in Nairobi listings.
- Not run: discovery `test_trends.py`, typecheck, lint and the admin tests. The report has the full list.

## Clean-up

My test database `tonightly_b27_optrev1` is dropped. Nothing was pushed and no code was changed.
