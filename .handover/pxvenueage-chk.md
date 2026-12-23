# pxvenueage-chk: hand-over

Status: finished

Ran as: opus, effort high. 23 Dec 2026.
Task: first review (age rule, high-risk) of `origin/claude/venue-age-limit-enforcement-2wu6qb` at `ff0b403e2`. Report only: `.review/pxvenueage-chk.md`.

## Founder said

Nothing typed in this session.

## Result

0 blockers, 1 major, 4 minors. Tests: fail, for one old evening test that fails the same on plain main.

- **The rule is right, but it must land after pxanyage.** On its own on today's main, people who said nothing about their age can no longer pick an event at an 18+ venue.
- pxanyage is **not on main**. It is finished on `origin/claude/age-verification-storage-cw5p35` at `01355a87e`. Put together, the code of the two agrees. One test of this branch still expects the old words.

## What changed

Two files: `.review/pxvenueage-chk.md` and this one. No product code. No merge was pushed.

## Tests run

On a local merge with `origin/main` at `ce15cfbc15dbe0c4f4889925a77819d54b07d83b`:

- API, full suite in three parts: `Tests  616 passed | 1 expected fail (617)`, `Tests  1 failed | 635 passed | 9 expected fail (645)`, `Tests  674 passed (674)`
- API modules, own settings: advisory `Tests  39 passed (39)`; ask `Tests  124 passed (124)`; consents `Tests  31 passed (31)`; editorial `Tests  6 passed (6)`; freshness `Tests  20 passed (20)`; seen `Tests  20 passed (20)`; takes `Tests  143 passed (143)`; whatsapp `Tests  82 passed (82)`; whatsapp offline `Tests  29 passed (29)`
- Huddle engine: `Tests  273 passed (273)`
- Type checks of the API and the huddle engine, and lint of the three changed code files: clean
- With pxanyage added: `Tests  2 failed | 40 passed (42)` on four test files. Both are explained in the report.

## Done when

- Branch read with its hand-over: yes.
- pxanyage on main, and do the two agree: no, it is not on main; the code agrees, the order of landing and one test do not (the major).
- Merged locally with main, not pushed: yes, sha above.
- Tests of each changed package, all API module tests with their own settings, type checks: yes.
- Report with counts and "Tests: pass/fail" at the top: yes.
- No steps to abuse anything: yes.

## Known limits

- The full suite was not run on main, pxanyage and this branch together. Four test files, the API type check and my own checks were.
- To put pxanyage on today's main I settled three code conflicts by hand in a throwaway copy. The real landing must settle them again.
- Web and phone tests were not run. This branch changes no code there.
- The assigned branch name carries a vendor word, which `CLAUDE.md` forbids. The brief said to push only there. Rename it when landing.

## What is left

1. Bring pxanyage onto today's main (three conflicts and one test, named in the report) and land it.
2. On this branch: change the one test, add the "nobody said anything" case, correct the `STATUS.md` line. Then a short check, and land it squashed.
3. Nilay: should a thing to do at an 18+ venue follow the venue's limit too?
