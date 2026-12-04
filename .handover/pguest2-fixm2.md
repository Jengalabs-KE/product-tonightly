Status: finished
Model and effort I ran as: Sonnet, medium
What I did: merged origin/main into the pguest2 tip (982d750f), resolved three conflicts,
corrected one wrong test expectation, and ran the listed tests on my own database (since dropped).
Main merged: 3e2236e0
Files changed (by hand, on top of what main brings): apps/api/src/modules/guests/routes.ts,
packages/contracts/src/guests.ts, apps/api/test/guests/guest-rules.test.ts, .handover/pguest2-fixm2.md
Commits: 3b0f31b2 (merge), 162032d6 (test expectation)
Wiring files touched: apps/api/src/modules/guests/routes.ts, packages/contracts/src/guests.ts

Conflicts and how each was resolved:
- routes.ts, `asGuest` comment: pguest2's wording (a decided plan takes answer and name), plus a note on `takesIn`.
- routes.ts, `asGuest` checks: pguest2's happened/votes-closed order for votes (rule b still comes first);
  main's `what === "in" ? takesIn : takesAnswers` path for the rest, refusing with `over()`.
- routes.ts, `joinGuestPlan`: main's `takesIn`, refusing with `over()`; main's approval comment.
- routes.ts, `answerGuestPlan`: main's `"in"` path and named-guest "out" refusal; pguest2's "also after the lock" comment.
- routes.ts, outside the conflicts: `claimGuestName` called `closed()`, which no longer exists; now `over()`.
  Updated the `LATE_JOIN` comment, which had become untrue.
- contracts/guests.ts: pguest2's out and decided-plan rules (now naming the name chip claim too);
  main's name chip and organiser/link-reset rules kept. Main's "decided plan closes the name and refuses out"
  lines are dropped, as rule a says the opposite.
- guest-rules.test.ts: pguest2's test title and comment (rule a).

Test expectations changed:
- guest-rules.test.ts, "a locked dinner plan ...": against main, the title and expectations follow rule a
  (join, answer out and name are taken; main expected answer out and name refused).
- Same test: the late join's status 200 -> 201. The route's declared status is 201 and the other join tests expect 201.
  This was pguest2's own expectation, red on its first real-database run; not caused by the merge.

Results for the merge seat:
| command | database | result | counts |
|---|---|---|---|
| vitest run test/guests test/guest-site-ip.test.ts | pguest2_fixm2 | pass (first run 38/39, the 200/201 line) | 4 files, 39 tests |
| vitest run test/contract/plans-guests.test.ts | pguest2_fixm2 | pass | 1 file, 13 tests |
| @tonightly/contracts vitest run | none | pass | 3 files, 23 tests |
| @tonightly/web vitest run "app/(guest)/_tests" | none | pass (first run: 2 files did not load, web packages not built) | 11 files, 126 tests |
| turbo run typecheck lint (api, contracts) | none | pass | 6 of 6 tasks |

The guest-rules test file was edited before the first run only to resolve the conflict. No test was deleted or skipped.

Self-check against the brief:
- origin/main is an ancestor: `git merge-base --is-ancestor origin/main HEAD` succeeded.
- No conflict marker: the `git grep` printed nothing.
- Rules a to d: `test/guests` passes.
- Main's plg3g2 behaviour: guest-rules.test.ts and plans-guests.test.ts pass.
- Guest site address rule: guest-site-ip.test.ts passes.
- Contracts, guest web unit tests, typecheck, lint: pass (table).
- Hand-over: this file, committed. My database pguest2_fixm2 was dropped. Nothing pushed.

Known limits:
- `LATE_JOIN = false` no longer closes late joins on its own, because rule a makes `takesAnswers` take decided
  plans. If founder decision D5 goes "members only", `takesAnswers` needs changing too.
- contracts/guests.ts still says "no route lets the organiser approve a guest yet" (joining rule). Main now has
  an approve route, so the line looks out of date. It was not part of a conflict, so I left it.
- Not run: browser tests, the full suite, CI. I did not check the guest web page against main's new name chips
  or the named-guest "out" refusal.
What is left or risky: nothing beyond the limits above.

## Founder said
nothing
