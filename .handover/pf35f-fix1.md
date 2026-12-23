# pf35f-fix1: the line no longer says the organiser confirmed when nobody did

Status: finished

Model: sonnet. Effort: medium. Started from the pf35f build branch at `895c87105`, with `origin/main` at `3892a1512` merged in (clean). The first review is copied to `.review/pf35f-r1.md`.

## What changed

- `apps/api/src/modules/plans/loop.ts`, `evaluateLoop`: the timer's lock now stores the vote's own line. Before, it stored the line with "Wanjiru confirmed it." added. The place chosen and the lock reason do not change. A lock by hand still says who confirmed.
- `apps/api/test/contract/plans-lock-line.test.ts`: four new cases, all with nobody voting on a place: locked by hand; by the timer; the only voter dropped out, by the timer; only "when?" answered, by the timer.

The last two failed before the fix with "... Wanjiru confirmed it." and pass after. The first two passed before and after: they pin what was already right. With no activity at all, the timer's lock reason is `default_pick`, which never added the sentence.

## Tests run

The new file before the fix:

```
 Test Files  1 failed (1)
      Tests  2 failed | 13 passed (15)
```

After the fix, `plans-lock-line`, `plans-lifecycle`, `plans-timers`, `plans-seats-hidden-votes`, `plans-slots`:

```
 Test Files  5 passed (5)
      Tests  88 passed (88)
```

`test/scenarios/sc-05` (it expects "confirmed it" on a lock by hand):

```
 Test Files  1 passed (1)
      Tests  3 passed | 2 expected fail (5)
```

API type check clean. Lint on the two changed files clean. The full suite, web, phone and journey tests were not run: no file of theirs changed here.

## Done when

- **The line does not say the organiser confirmed when nobody did:** yes, in both cases the review showed.
- **A test that failed first:** yes, two.
- **Review copied into the branch:** yes.

## Known limits

- Plans already locked by the timer keep the old sentence. Only new locks are right.
- Review findings 2 to 5 (minors) are not changed. Finding 5: a lock by hand in the short gap before the timer runs is still told as the timer's.
- The merge commit on this branch (`a2b98b664`) has git's default message, which includes this branch's name, and so the AI vendor's (decision 146). It was already pushed, and force-push is not allowed. Cherry-pick the other commits or reword when landing.

## What is left

Land the branch with the pf35f build. It needs a second review round: finding 1 was a major.

No shared file needs an edit beyond the `STATUS.md` line already given in `.handover/pf35f.md`.
