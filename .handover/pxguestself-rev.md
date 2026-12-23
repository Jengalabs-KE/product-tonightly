# pxguestself-rev: first review of PXGUESTSELF

Status: finished
Branch: `claude/pxguestself-rev-kgvr65`
Model and effort: opus, high effort as briefed. The session does not show its effort setting, so that part is not confirmed.
Reviewed: `origin/claude/pxguestself-join-bug-e79ume` at `03886410d`, merged locally with `origin/main` at `d826d8c9c`. The merge was not pushed.

## Result

0 blockers, 5 majors, 6 minors. Tests: pass. **Not ready to land.** The report is `.review/pxguestself-r1.md`.

The majors:
1. On a shared browser, one person's guest place becomes the next signed-in person's, with no question asked.
2. The phone app still counts someone twice.
3. A guest who then signs in stays a guest on the link page, while the page says their answer counts as them.
4. A signed-in person who suggests a time or place on an "I decide" plan is still added as a nameless guest.
5. "I can't make it" on a plan with approval is sent as a request to join, and counts as coming once approved.

One question, "Is that you?", before a guest place moves would settle 1 and most of 3.

## What changed

Only this file and the report. No product code.

## Tests run

- API, three groups: `Tests  88 passed (88)`, `Tests  416 passed (416)`, `Tests  237 passed (237)`.
- Web: `Test Files  48 passed (48)`, `Tests  882 passed (882)`.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- The new test on `main`'s join code: `Tests  11 failed | 3 passed (14)`, so it does catch the fault.
- Type checks of API, web, contracts and mobile, and lint of the changed folders: pass.
- First screens: `62 measured, 0 over 300.0 KB`.

## Done when

- Handover and the task read: the handover, yes. No separate PXGUESTSELF brief was found in the repo, so the musts are the ones in this session's brief.
- Reviewed merged with `main`, merge not pushed: yes.
- Musts checked: yes. "Only what belongs to them" is met. The other two are not.
- Diff tests with the database, type checks and first-screen check: yes, all pass.
- Report only, with counts and the tests line at the top: yes.

## Known limits

- No walk in a real browser and no real phone. The page findings come from the mounted page with stand-in replies.
- The full suites and the mobile tests were not run.
- `scripts/db-start.sh` stopped on a fresh machine with this Docker version, because it took a missing network for one to remove. Making the network by hand first got past it. Not part of this task and not changed.

## What is left

- A fix round for the five majors, then a second review.
- **For Nilay:** how the phone app should close the double count (finding 2), or whether that limit is accepted for now.
