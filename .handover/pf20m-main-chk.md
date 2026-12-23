# pf20m-main-chk: check of the pf20m merge

Status: finished
Model and effort: as named in the brief, high.
Branch: `claude/pf20m-main-chk-83mhj6`. Only this file and `.review/pf20m-main-chk.md` changed. No product code changed.

## Result

Checked `origin/claude/pf20m-main-pt6n0l` at `73df8c002`, merged locally with `origin/main` at `f58ce8595`. The merge was not pushed.
Blockers 0, majors 0, minors 7. **Ready to land**, with one new conflict to settle with care: `apps/api/src/modules/places/trending.ts`, keep both sides. The exact lines are in the review, finding 1. No test catches a wrong choice there.

## Tests run

Every count line is in `.review/pf20m-main-chk.md`. In short, on the merge:

- API, 4 parts: `Tests  482 passed | 1 expected fail (483)`, `396 passed | 5 expected fail (401)`, `1 failed | 515 passed | 4 expected fail (520)`, `508 passed (508)`
- API modules: whatsapp `82 passed (82)`, whatsapp offline `29 passed (29)`, takes `144 passed (144)`, ask `125 passed (125)`, seen `20 passed (20)`, consents `31 passed (31)`, advisory `39 passed (39)`, freshness `20 passed (20)`, editorial `6 passed (6)`
- web `Tests  2509 passed (2509)`; phone `Tests  1 failed | 2116 passed | 2 skipped (2119)`
- contracts `359 passed (359)`, huddle-engine `273 passed (273)`, agents `2384 passed (2384)`, notify `278 passed (278)` and database `118 passed (118)`, whatsapp service `870 passed (870)`, admin `161 passed (161)` and database `240 passed (240)`, site `# pass 30`
- Type checks and lint: clean in all ten changed packages
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.`

The two failing tests fail the same on `main` alone at `f58ce8595`.

## Done when

- Merge with `origin/main`, not pushed: done. Done twice, because main moved during the check.
- Tests of each changed package: done.
- All API module tests with their own settings: done, all nine.
- Type checks and web first-screen check: done.
- The sha of main: `f58ce8595`.
- Was anything lost from either side: no.
- Report with counts at the top: done, `.review/pf20m-main-chk.md`.

## Known limits

- Not run: a real phone, a browser walk, the journey and Playwright specs, the database SQL tests, the phone's `test:api`.
- Finding 4 (the loading shape of small Tilly cards) comes from reading the code. It was not seen on a phone.
- If main moves again before landing, look at the merge again.

## What is left

- Land the branch, keeping both sides in the two conflicts.
- Write down Nilay's choice on the match percentage (finding 3).
