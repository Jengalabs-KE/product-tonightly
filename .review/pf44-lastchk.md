# pf44, last check after the last fix

Blockers: 0
Majors: 1 (left open by the fix, outside the repository; it does not stop landing)
Minors: 4 (1 new, 3 from the check before), plus 7 lows
Tests: pass (9 passed, 0 failed, 0 skipped)

Verdict: **land it.** The page in the repository is right now, and main still carries the wrong one. Deal with the
readable copy at the same time (finding 1).

Checked: `origin/claude/pf44-last-review-fixes-htu6gz` at 7836a6aab, merged locally with `origin/main` at
**90af6932a381c10a05430816ee662af75d59a76f**. The merge was not pushed.

## The major it was sent to fix

**The page asked a settled question and described an old Google job: closed in the repository, open in the readable
copy.** Each part of the finding, checked against main:

| Part | Now | Checked against |
| --- | --- | --- |
| The question, the "recommended" choice and "until you decide" | Gone. A short "Decided on 22 December" note replaces them | `services/gmaps/clearance.json`, DECISIONS #46 and #53 |
| "A frame that makes no request" (line 13) | Gone: "the reader is built, but the source is paused" | 098a9d0b7 added the reader; its 257 tests pass |
| Paused, not scheduled | True | The migration seeds the source paused; no migration unpauses it; `infra/jobs` has no job for it |
| The trial stopped at the "limited view" and read no page | True | `services/gmaps/README.md`, "The trial" |
| Google place ID "still needed", 230 nights | Gone | The page no longer says either |
| `.review/pf44-r2.md` on the branch, the old STATUS line not to be used | Done | Same file as on `oracle/pf44`; `.handover/pf44-last.md` gives a new line |
| **The readable copy** | **Not done** | `.handover/pf44-last.md` says so. I could not open it either |

The page agrees with DECISIONS.md. #46 (8 December) accepts the risk with its guardrails. #53 (22 December) says
"hours and ratings as in #46".

## Findings

1. [major, left open] `docs/quality/HOURS-AND-RATINGS-2026-12-22.md:4` The page still sends the reader to a "readable
   copy" which, by the fixer's own hand-over, still asks Nilay the question he answered and recommends the choice he
   turned down. The fixing session had no tool to edit it. Main has the same link today, so landing makes nothing
   worse. Fix, either one: update the copy's question section and its line in "The short answer"; or, until then,
   change line 4 to say the copy is out of date.
2. [minor, new] Same file, line 112. "So nothing it reads shows in the app **yet**" reads as if switching the source on
   would show it. It would not: the job keeps what it reads in a staff-only place, and the project's rule is that
   Google content does not go on our map. The old page said this and the fix dropped it. Together with this, the
   earlier minor is still open: once the source is on, its ratings would move search order. Fix: "Even when it is
   switched on, no screen shows what it reads until more work is done, and its ratings must first be left out of the
   search score."
3. [minor, still open, already on main] Same file, line 45: both gap tables put OpenStreetMap hours for places not
   listed yet beside places listed today (29 of the 113 are listed).
4. [minor, still open, already on main] `scripts/coverage-hours-ratings.mjs:78`: prints "Counted before the first
   fill" when hours are loaded but no events are.
5. [minor, still open, already on main] Same page, line 94: the "No rating" cell for search results is empty. The
   check before called this low; I count it with the minors because the fix rewrote the two rows above it and left it.
6. [low, new] `scripts/test/hours-and-ratings-page.test.mjs:33` fixes today's state ("paused", "not scheduled"). It
   will fail when the source is rightly switched on. No `pnpm test` run includes `scripts/test`, so nobody would see
   it. Fix: change the test with the page on that day.
7. [low, new] Same page, lines 98-101: the "missing day shows as Closed" warning names only venue websites. The Google
   job's README says the same must be fixed before its hours are shown.
8. [low, still open, already on main] `scripts/coverage-hours-ratings.mjs:112`: `--db` with no value reads staging; an
   unknown city ends in a TypeError. Read only either way.
9. [low, still open, already on main] `scripts/coverage-hours-ratings.sql:35`: the source pick leaves out the
   `private.own_market_on` filter.
10. [low, still open, already on main] Same page, line 80: "At most 2,664 places" is true for today's places only.
11. [low, still open, already on main] A place with special days only shows nothing about hours. A note for the app.
12. [low, already on main] `.handover/pf44-p1.md:43-50` still holds the old STATUS line and a plan correction that is
    now wrong. `.handover/pf44-last.md` warns about both.

## Did the fix break anything

No. Against main it changes nine files: the page, one new test, and hand-overs and reviews. No app code. The counting
script, its SQL and its test are the same as on main. The Explore, card and place page files the page describes still
say what its table says. The added files hold no personal data, no secrets and no steps to abuse anything. What they
say about Google's terms is already on main in DECISIONS.md and `clearance.json`.

## Tests, on the merge

`node --test scripts/test/*.test.mjs`, with a local database container, so the database part ran:

```
# tests 9
# suites 3
# pass 9
# fail 0
# cancelled 0
# skipped 0
```

- That is 6 for the counting script (on a throwaway database built from all of main's migrations) and 3 for the page.
- The 3 page tests run against main's present page: 0 pass, 3 fail. So they do catch the old fault.
- **Packages and type checks:** the branch changes no package. `pnpm turbo run lint typecheck test
  --filter='...[origin/main]'` picks only the root and has 0 tasks, so no type check is due. ESLint on the counting
  script and both tests: clean.
- `services/gmaps` (not changed, run because the page now describes it): 257 passed.

## For landing

- The merge with main at 90af6932a is clean. The two conflicts the check before found are gone.
- The branch is 2 commits behind main, so main cannot simply move to it: merge main in, or squash. The result is the
  same files (tree 1036f40b24897ebe118ebbc50058fad7bad7f202).
- No migration, setting or deploy.
- STATUS.md: use the line in `.handover/pf44-last.md`, not the one in `.handover/pf44-p1.md`.
- The plan/24 row for PF44 says "built", which is right now. Do not apply p1's correction.
- Update the readable copy, or mark it out of date (finding 1).
- `CLAUDE.md` says this repository is private. GitHub says it is public. Already on main, not this work's fault, but
  worth correcting.

## Not checked

- The readable copy was not opened: no tool here can. That it is out of date is the fixer's word.
- No staging or OpenStreetMap figure was re-counted. No Google page or venue site was opened.
- Whether the source is paused on staging today: read from the migrations, not from staging.
- Screens were read from code, not walked.
