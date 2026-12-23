# pxguestself-c3: round 3 check of the second fix

Status: finished
Model and effort: opus, high effort as briefed. The session does not show the effort setting, so it is not confirmed.
Branch: `claude/pxguestself-c3-review-5m8nl3`. Report: `.review/pxguestself-c3.md`.

## Result

- Blockers 1, majors 0, minors 8. **Not ready to land as it is.**
- The round 2 major is closed: a name the organiser added never moves, and the organiser can always undo it.
- The blocker comes from the merge. `main` changed `deviceId()` (pxdevtext) after the fix branch was made, and `apps/web/src/consumer/plan/joinPlan.ts:13` still uses the old form. The web app does not build. The fix is about two lines.
- With that line fixed in a throwaway copy, the web type check, the web tests and the first-screen check pass.

## What changed

Two files only: the report and this hand-over. No code was changed and the merge was not pushed.

## Tests run

On a local merge of `2c7511d39` with `origin/main` at `ce05c6e89`:

- Web type check and first-screen check as merged: **fail** (the blocker). `main` alone passes the type check.
- API, 95 files in three parts: `Tests  449 passed | 2 expected fail (451)`, `Tests  442 passed | 2 expected fail (444)`, `Tests  396 passed | 6 expected fail (402)`.
- Contracts: `Tests  346 passed (346)`. Notify: `Tests  270 passed (270)`, with the database `Tests  95 passed (95)`.
- Mobile plan screens: `Tests  157 passed | 2 skipped (159)`.
- Type checks of API, contracts, notify and mobile: pass.
- With the blocker fixed in the throwaway copy: web type check pass, web `Tests  892 passed (892)`, lint pass, first-screen check pass (`63 measured, 0 over 300.0 KB`).

## Done when

- Fix merged locally with `origin/main`, not pushed: yes.
- Is the major closed: answered, yes.
- Can one person's place become another's without the organiser's protections: answered, no case found.
- Did the fix break anything: answered. The web build once merged with `main`, and two small things.
- Diff tests with the database, type checks, first-screen check: run.
- Report with counts and the tests line at the top: yes.
- No steps to abuse anything in the report: yes.

## Known limits

- `main` moved to `ff1ab6e55` at the end (a weekly summary on the console, and the lock line). The fix still merges with no text conflicts and finding 1 still applies. The tests were not run again on it.
- No walk in a real browser and no real phone.
- The five minors left from round 2 were read again, not tried again.
- The branch name was given to this session. It does not follow the naming rule in `CLAUDE.md` (decision 146).

## What is left

- Fix the blocker on the fix branch with current `main` merged in. Best to take findings 2 to 4 with it; they are small.
- Then the web type check and the first-screen check again. Findings 2 to 4 need a short check if they are done.
- Nilay's yes or no on the phone step (round 1 major 2).

## Founder said

(nothing in this session)
