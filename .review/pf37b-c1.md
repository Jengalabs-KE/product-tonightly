Round: 2
Findings: 2
Blockers: 0
Majors: 0

Reviewed: `origin/claude/signin-rate-limit-fix-srltr0` (ac13ca4f3) merged locally onto `origin/main` (426e6c277). The merge was clean and was not pushed. Only the fix and what it touches were read. The repository is public, so this file says what is wrong and how to fix it, and leaves out how to cause it.

1. [minor] apps/api/src/modules/auth/otp.ts:133 (limits at apps/api/src/lib/limits.ts:69) The reserved test-number range keeps its two sizes, 15 an hour and 40 a day, but not the way they were counted. On main, a try refused by the hour limit did not count towards the day. Now both are counted in one call, so refused tries use up the day too, and the store reviewer can be refused with the right code for the rest of the day instead of the rest of the hour. Confirmed by a local test: main lets the reviewer in, the merged copy does not. It is minor because it affects that one number only, the number is not public, and codes are no easier to guess. Smallest fix: count the hour limit first and the day limit only if the hour allows it, with one `hit` call for each: `for (const l of OTP.reservedPerPhone) await deps.limiter.hit([l], ...)`. Tried in a throwaway copy: the reviewer then signs in, and the store-review tests pass (11 of 11). Add a test for it.
2. [minor] apps/web/src/consumer/session/SignIn.tsx:200 The main web app shows the API's new words between two lines of its own, so a person with a wrong code is told twice to check the SMS and twice to ask for a new code. The hand-over says this page needed no change. Smallest fix: drop `{error}` there when the error code is `code_wrong`, as the page's own words already cover it.

Round 1 findings:
- 1 [major] per-number limit: closed. It is 30 an hour, which is the most the other limits can allow: 5 codes sent, one still open from the hour before, 5 tries each. Tested at the very top of that range: the owner's right code was try 30 and signed in. A test now fails if someone changes one limit and not the other.
- 2 [major] counting: closed. The live code is locked, then counted, then compared, in one transaction. 40 tries together counted 5. The 429 is returned, not thrown, and its count is saved.
- 3 [minor] one answer: closed. Wrong, used-up, expired and missing codes give the same status, error code and words. Median time to answer: 11.7 ms with a live code, 9.8 ms without. Main: 12.3 and 11.1 ms.
- 4 [minor] missing tests: closed. The new tests fail against the round 1 code and pass on the fix.
- 5 [minor] "Known limits" wording: closed.

Checked, no fault found:
- Guessing: with 24 callers trying at once, each try from a new address, while 25 new codes were made, no code took more than 5 tries and every try checked was counted. The cost already stated (up to 30 guesses an hour, not 15) is right. The day's total still comes from the cap of 10 codes a day.
- Five ways of writing the same number share one count and one code.
- Locks: each request takes its locks in the same order and opens no second connection while holding them. 120 requests together, sharing one device and the company-wide count, gave no errors and no deadlock. The hourly clean-up touches only old rows.
- Lost counts: if the transaction fails, the try and its count are undone together and the caller learns nothing about the code.
- Owner's right code sent among 15 wrong ones: signed in 8 times out of 8. The right code sent 10 times together signs in once.
- Limits on asking for a code (the related change): it holds. A refused request uses up none of the number's, the device's or the company's allowance. Sizes are unchanged, and the per-address limits still count every request. With the company-wide cap full, a member still gets a code and a new number does not, as on main.

Not checked: the web pages in a browser. Only their words changed.

Tests: pass
- `vitest run test/auth`: `Test Files  4 passed (4)`, `Tests  74 passed (74)`
- `vitest run test/guests`: `Test Files  6 passed (6)`, `Tests  74 passed (74)`
- `vitest run test/limits-pt38.test.ts test/guest-site-ip.test.ts test/pitches-group-limits.test.ts`: `Test Files  3 passed (3)`, `Tests  16 passed (16)`
- Web, guest, venue and sign-in tests: `Test Files  35 passed (35)`, `Tests  405 passed (405)`
- Phone app, onboarding and shell tests: `Test Files  23 passed (23)`, `Tests  311 passed (311)`
- Typecheck of the API, web and phone apps: `Tasks:    9 successful, 9 total`
- `eslint` on the changed API folders and the two web files: no errors (run on the same fix merged with the earlier main, d77526244).

Verdict: ready to land. No blockers or majors. Finding 1 is a one-line fix, best made before store review starts.
