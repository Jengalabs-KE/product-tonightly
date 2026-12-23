# pxguestself-c2: round 2 check of the first fix

Status: finished
Model and effort: opus, high effort as briefed. The session does not show the effort setting, so it is not confirmed.
Branch: `claude/pxguestself-c2-review-1ds5w6`. Report: `.review/pxguestself-c2.md`.

## Result

- Blockers 0, majors 1, minors 8. **Not ready to land.**
- Round 1's majors 1, 3, 4 and 5 are closed. Major 2 (the phone) is closed only if Nilay accepts that the person puts it right themselves.
- The one major: a name the organiser added can move into an account for good, with the organiser not asked and unable to undo it. No screen reaches it today. Round 1 missed it.
- New with the fix: on a booked plan, a No over the person's own guest place no longer offers the organiser a smaller table (minor).

## What changed

Two files only: the report and this hand-over. No code was changed and the merge was not pushed.

## Tests run

On a local merge with `origin/main` at `8ff0ca1cf`:

- API, in three parts: `Tests  408 passed (408)`, `Tests  407 passed | 2 expected fail (409)`, `Tests  1 failed | 464 passed (465)`. The one failure is in `approvals-standing.test.ts` and `main` has it too.
- Web: `Test Files  54 passed (54)`, `Tests  991 passed (991)`.
- Contracts: `Tests  346 passed (346)`. Mobile plan screens: `Tests  157 passed | 2 skipped (159)`.
- Type checks of API, web, contracts and mobile: pass. Lint of the changed folders: pass, on the merge with the `main` before.
- First-screen check: pass, plan page 295,327 of 300,000 bytes.

## Done when

- Fix merged locally with `origin/main`, not pushed: yes.
- All five majors checked: yes. Four closed, one waits for Nilay's yes.
- Can one person's place become another's without being asked: answered. No for people who joined from the link; yes for a name the organiser added.
- Did the fix break anything: answered. One thing, and one small gap opened.
- Product choices listed: yes, seven.
- Diff tests with the database, type checks, first-screen check: run.
- No steps to abuse anything in the report: yes.

## Known limits

- `main` moved to `55b1cafbd` at the end (booking work). The fix merges cleanly with it, but the tests were not run again.
- No walk in a real browser and no real phone. Finding 9 was read, not tried.

## What is left

- A small second fix: the major, and best findings 2 to 4 with it. Then a short check of those.
- Nilay's yes or no on the phone step.
- Land on `8ff0ca1cf` or later, or the first-screen check fails.

## Founder said

(nothing in this session)
