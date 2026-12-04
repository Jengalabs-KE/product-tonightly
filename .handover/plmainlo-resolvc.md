Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Compared plmainlo's fix (cb8181df) with main's rewritten linkouts test (801de84d). Main covers all of it: superseded by pllomount (c71c46ce). I changed no test or code file; the 4 conflict markers stay in linkouts.test.ts.
Files changed: .handover/plmainlo-resolvc.md only
Wiring files touched: none
Tests run and result: none: superseded
Database tests: none needed

Evidence (main = `git show 801de84d:apps/api/test/contract/linkouts.test.ts`):
1. plmainlo's `vFor(userId, at = clock)` calls `mintVisitorToken(deps, userId, at.getTime())`.
   Main has the same idea, as a wrapper (lines 48-50): `let clock: Date;` and
   `const mintVisitorToken = (d, userId, nowMs = clock.getTime()) => mintAt(d, userId, nowMs);`
   with the comment "Mints at the test clock, so a token is never 'too far ahead' of it whatever today's date is."
   Every `mintVisitorToken(deps, randomUUID())` call in main (lines 194, 234-235, 266, 273, 281) therefore mints at the frozen clock. No `v` token in main depends on the real date.
   The one explicit time (line 247, `Date.parse("2026-12-01T00:00:00Z")`) is a fixed date, not the real one.
2. The 3 failures ("7 to be 6", "21 to be 30", "21 to be 25") came from tokens minted at real time and refused as more than 48h ahead (`validExp` in visitor.ts: `exp*1000 > nowMs + 2*TOKEN_SECONDS*1000`). Main mints at the clock, so that cannot happen. The counts in main (lines 238-ish `toBe(3)`, 266 `toBe(30)`, 283-285 `toBe(25)`) rely on the tokens being accepted, since an unaccepted `v` would collapse to one signed-out visitor.
3. plmainlo's `cookieOf` / `acceptedAs` checks read a `lo_v` cookie. Main's rewrite removed the cookie. `identify()` in visitor.ts says "Sets nothing on the response". Main's tests assert `set-cookie` is null (line 194 test "never set a cookie"; line 222 test "a sent `lo_v` cookie changes no count and nothing is set back"). So those assertions cannot apply to main's code.
4. "Expired token refused": main line 247-248 mints at 2026-12-01T00:00Z (expires 2026-12-02T00:00Z, before the clock 2026-12-02T18:00Z), expects 302, and line 250 expects the count to stay 1 (counted as the signed-out person, not as a new `v` visitor).
5. "Accepted (own id)": main's "Bearer and `v` visitors count once each" test (vA, vB, vA again, plus two plain taps gives 3) and the shared-link test (one `v` from 4 networks counts 1, plus 1 plain tap gives 2) prove a valid `v` is accepted as its own person.
6. "A `v` token is not a valid cookie": in main a cookie is never read at all. The "sent `lo_v` cookie changes no count" test sends three cookie values, among them a bare id, and expects no count change and no `set-cookie`.
Done-when check for the superseded case: `git diff 2b2d7960 --stat` shows only `.handover/plmainlo-resolvc.md`.
Self-check against the brief: "superseded by pllomount" is stated with evidence; no test or code file changed.
Known limits: I did not run main's file (cloud has no database and the file was not needed to decide). The decision rests on reading the code and quoting lines.
What is left or risky: `oracle/plmainlo` still has its 4 conflict markers. Take main's side of the file when merging (or just merge main's file unchanged); plmainlo's `vFor`/cookie additions are not needed and the cookie ones would fail against main's code.

## Founder said
nothing
