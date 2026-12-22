Round: 1
Findings: 5
Blockers: 0
Majors: 2

Reviewed: `origin/claude/signin-code-limits-zm1g44` (630e1b880) merged locally onto `origin/main` (76cfb9e5c). The merge was clean and was not pushed. This repository is public and the fault is still open on main, so this file says what is wrong and how to fix it, and leaves out how to cause it. The rest is in the session's closing message.

Main moved during the review to d77526244 (listings and report links). It changes nothing in the sign-in or limit files and still merges cleanly, but the tests here ran on the earlier main.

1. [major] apps/api/src/lib/limits.ts:60 (used at apps/api/src/modules/auth/otp.ts:148) The per-number limit can still be used up by someone who does not own the number, and the owner is then refused with the right code until the hour ends. The change closes the route it was written for, but not the whole fault. Confirmed by a local test. Smallest fix: raise `otp_verify.phone.hour` from 15 to 30, so the 5-try rule on each code and the cap on codes sent always stop guessing first. Cost to accept: up to 30 guesses an hour at one number, not 15. The day's total stays at about 50, because the cap of 10 codes a day already sets it. Needs finding 2 fixed as well.
2. [major] apps/api/src/modules/auth/otp.ts:147 The code is looked up in one step, counted in a second and checked in a third. Tries that arrive together are all counted, even when the code has died before they are checked. So the limit does not count tries at a live code only, as limits.ts:59 and otp.ts:145 promise, and one code is enough to spend the number's whole allowance. Confirmed by a local test: 5 tries were checked against the code and 40 were counted. Smallest fix: count inside step 1, in the same transaction, after the row is locked and found usable and before the code is compared; return the 429 as an outcome so the count is saved. Do not call `deps.limiter.hit` there, as it opens a second connection. Add a test with tries sent together, then the owner signing in.
3. [minor] apps/api/src/modules/auth/otp.ts:157 The answer tells an outsider whether a number has a live code. Main does this too, but there the per-number limit also capped how often one could ask; now only the per-address limit does. Once the limit is spent, the two cases also differ in status (429 with a live code, 400 without), where main gives 429 for both. It does not show whether the number has an account. Smallest fix: give "no live code" and "wrong code" the same status, error code and words, or accept it and write that down.
4. [minor] apps/api/test/auth/security-t9.test.ts:114 The new tests send tries one at a time and always as the only person using the number, so they pass with findings 1 and 2 present. Smallest fix: add the two missing cases with the fixes.
5. [minor] .handover/pf37b.md:38 The "Known limits" lines say more than a public file should while main is unfixed. Smallest fix: shorten them when the work lands.

Checked, no fault found:
- The reported route is closed: with no live code, tries no longer count against the number, and the owner signs in.
- Codes cannot be guessed more often than before. 40 tries sent together, from 40 addresses, gave 5 checks on the code. Tries racing new codes were never checked without being counted. A try is checked only against the code it was counted for, so a code made in between is safe.
- Used and expired codes are refused, even when the digits are right.
- Five ways of writing the same number share one count and one code.
- Per-code limit (5) and per-address limit (60 an hour) are unchanged and hold.
- Numbers with and without an account get the same status and error code. Median times: 18.0 and 17.3 ms with no live code, 22.5 and 24.4 ms with one.
- Reserved test-number range: still counted on every try, in the same order. Google and Apple sign-in, guest links and the other limits do not use this limit.
- Staging seeded sign-in is no longer counted per number. It accepts any code by design and cannot run in production, so nothing is lost.

Outside this change: a related sign-in limit on main has a similar weakness. This change does not touch it or make it worse, so it is not counted above. It needs its own task; details are in the session's closing message.

Suggested fixes tried: findings 1 and 2 were fixed together in a throwaway copy. Both failing cases then passed, each code still took 5 tries at most, and every try checked was counted. The full test files were not run on that copy.

Tests: pass
- `vitest run test/auth`: `Test Files  4 passed (4)`, `Tests  69 passed (69)`
- `vitest run test/guests test/limits-pt38.test.ts test/guest-site-ip.test.ts test/pitches-group-limits.test.ts`: `Test Files  9 passed (9)`, `Tests  90 passed (90)`
- `tsc --noEmit` in `apps/api`: exit 0. `eslint` on the auth module, `src/lib` and `test/auth`: exit 0.

Verdict: fix needed
