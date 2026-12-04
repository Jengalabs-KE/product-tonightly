Round: 1
Findings: 7
Blockers: 0
Majors: 1

Reviewed: `origin/oracle/plmin5` at `eefed85` (merge of part fix1, commit `822b64b`), against `origin/main` (merge base `801de84`; `explore.ts` and its test are the same on `main` today at `f67bb40`).
Files in the diff: `packages/ranking/src/explore.ts`, `packages/ranking/test/explore.test.ts`, `.handover/plmin5-fix1.md`. No other file.

1. [major] .handover/plmin5-fix1.md:6 The round was not fully earned. Lint was not run and is not in the hand-over. Typecheck output is not pasted; the hand-over says the package "still reports errors elsewhere". The brief counts a missing check as a major. I ran both: `eslint src/explore.ts test/explore.test.ts` prints nothing (clean), and `pnpm --filter @tonightly/ranking typecheck` is clean once `@tonightly/geo` and `@tonightly/fixtures` are built. So no code is wrong. Fix: add the lint and typecheck commands and their output to the hand-over.
2. [minor] packages/ranking/src/explore.ts:873 Finding 9 is marked FIXED, but the mix does not keep the new sliding-screen rule when a clean order exists. The comment at lines 873 to 874 promises "at most `half` of any `screen` cards in a row", and that is not true. Checked: 8 Westlands and 6 Kilimani (the existing test at test/explore.test.ts:822) give `w0..w4, k0..k4, w5, w6, w7, k5` with a break at card 13. The order `w0 w1 w2 k0 k1 k2 k3 k4 w3 w4 w5 w6 w7 k5` has no break (checked with `exploreMixBreaks`). The changed test at test/explore.test.ts:832 now expects the break. It is named in the hand-over, but the line there should say PARTLY, not FIXED. `exploreMixBreaks` is described as "the API's own guard", so that guard would now fire on normal output. Fix: give the area rule the same look-ahead count check the category rule has (`restCanKeepRule`), or write into the spec that a screen is a fixed page. Until then, correct the comment and the hand-over line.
3. [minor] packages/ranking/src/explore.ts:638 `hitsOf` reads the text of an empty Postgres array, `"{}"`, as a hit. Node-postgres sends arrays of enum or custom types as that text. Checked: a row with `limitsHit: "{}"` is dropped and counted as `{ other: 1 }`, so every row with no limits would leave Explore empty. Also, `"{allergy}"` is counted under `other`, not `allergy`, so the left-out line gives the wrong reason. This fails closed, but the result is wrong if the SQL half sends an enum array. Fix: read Postgres array text (`"{}"` means none; `"{a,b}"` gives the keys `a` and `b`). Or add a line to the SQL half's list: it must send `text[]` (so the driver gives an array) and test that.
4. [minor] packages/ranking/src/explore.ts:13 Finding 13 is left as "needs a decision". But one part of it needs no decision, and it breaks this module's own promise at line 13: "the same input in any order gives the same output". With equal scores, `byScore` (line 659) ties only on id, kind, category and area. So the input order still decides which copy's `openSpans`, `startsAt` and `endsAt` are judged. Fix: add a tie-break on the time fields, plus a test that sends both orders. Leave only the choice between "fits when every copy fits" and "the SQL half sends one id per occurrence" to Nilay.
5. [minor] packages/ranking/src/explore.ts:947 `cleanDisplay` can be got round. It keeps a non-plain object whole (line 952), and anything deeper than 8 levels whole (line 948). So a `score` key in either place leaves in the reply. Checked: a class instance with its own `score` field, and `score` at depth 11, both appear in the card's JSON. Near names like `rankScore` and `score_v2` also leave; that is outside the letter of finding 6. Rows from `pg` are plain objects, so mostly this needs forged input. Fix: drop non-plain objects and anything past the depth cap, rather than keep them whole. The SQL half still owns testing what it puts in `display` (the hand-over says so).
6. [low] packages/ranking/src/explore.ts:85 Unknown kinds and day parts are refused only when sent as an array (lines 85 and 606). Checked: `kinds: "bogus"` (a text, not a list) still returns every kind, and `dayParts: "bogus"` every day part. `.includes` also matches part of a text: `"placeevent"` counts as `place` and `event`. This needs forged input that the API's validator should already refuse. Fix: throw a RangeError when `kinds` or `dayParts` is present and is not an array.
7. [low] packages/ranking/src/explore.ts:962 `leftOut` can now carry a new key, `other`. The spec (docs/product/20-explore-and-things-to-do.md:259 and 348) has neutral wording only for the named limits, such as "2 left out for your diet settings". The web reply type (apps/web/app/(consumer)/explore/types.ts:93) has no wording for `other` either. The doc comment on `ExploreResult.leftOut` (line 245) does not mention it. Fix: add `other` and its wording to the SQL half's and UI's lists, and to the comment.

## Was round 1 earned
- Build brief "Done when" asks for a test per code fix: met. The fix1 brief requires "a test that failed before it".
- Builder ran the touched tests, typecheck and lint, and pasted the output: not met (finding 1). The test count lines are pasted. Typecheck is summarised, not pasted. Lint is missing.
- Self-check and known limits are in the hand-over: met.

## The build's "Done when", line by line
- Every numbered finding has one line in the hand-over: met. All 14 have a line: 9 fixed, 2 partly fixed (2 and 3), 3 left (8, 10, 13). Finding 9's FIXED is too strong (finding 2). Finding 13's LEFT covers a part that needs no decision (finding 4).
- Each code fix has a test that failed before it and passes now: met. I ran the new test file against the old `explore.ts` (a scratch checkout of `main`, outside the repo): `Tests  13 failed | 78 passed (91)`. That is the 11 new tests and the 2 changed ones, the same as the builder's claim. On the reviewed commit: `Tests  91 passed (91)`.
- No existing test weakened; changed expectations named: met in letter. Two changes are named: the mix test at test/explore.test.ts:830 and the `checkSlots` helper. The first now asserts a break that a clean order would avoid (finding 2). The `checkSlots` property test copies the greedy pick, so it checks the code against itself, not against the rule (true before this change too).
- Only listed files changed, commands pass, `Status: finished`, pushed: files met; status and push met (merged into `oracle/plmin5`). "Commands pass" is not shown in the hand-over (finding 1), though both pass when I run them.

## Each finding's claimed state, checked
1. Wrong types: fixed, confirmed. `"5000.00"`, `"21"` and junk values are hits; text price joined across copies (`"5000.00"` with `1000`) gives `budget`. See finding 3 for `"{}"`.
2. Known price over the `free` flag: fixed, confirmed. Unknown price with a cap (also a cap of 0) is still shown, and there is no `price_unknown` flag: left for Nilay, as stated.
3. No day part left: fixed, confirmed (`today` with `late` gives `{ hours: 1 }`). `now` with unknown hours: left, as stated.
4. No time zone: fixed, confirmed in all three functions.
5. Time text: fixed, confirmed. `Date.parse` reads every form the new pattern accepts, including Postgres text `2026-12-05 21:00:00+03`, `+0300` and lower-case `t`/`z` (all checked).
6. Keys: `leftOut` fixed (fixed list, else `other`). `display` fixed for the four names at plain-object depth up to 8 (finding 5). Other keys are left to the SQL half, as stated.
7. Short row across 17:00 or 05:00: fixed, confirmed. 16:40 to 17:20 goes to Today, 16:45 to 17:20 to Tonight, 04:40 to 05:20 Sunday to Saturday's Tonight and not to Sunday's Today. Asked after 17:00, a non-edge start is not treated as an edge.
8. Tonight over the limit: left for Nilay, as stated.
9. Sliding area screen: partly fixed (finding 2).
10. Counted once: left for Nilay, as stated.
11. `closed_permanently`: fixed, confirmed. It is dropped and not counted. Postponed and moved events are noted in a code comment for the SQL half.
12. Unknown kind or day part: fixed for arrays (finding 6 for text).
13. Copies on time: left (finding 4).
14. Paging: done as a comment above `applyExploreRules`. The SQL half's list still needs the line (the doc is outside fix1's files, as stated).

## Rules
- `CLAUDE.md`: no AI credit in commits (author "Jenga Labs", messages clean); no personal data (the fixture "Sample Grill" is made up); no secrets or hard-coded paths; no workflow run or change; `main` not touched.
- The builder says it used a shell heredoc once, against its brief's rule. The content is test code and the tests check it. No action needed.

## Tests run (this review)
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/geo --filter @tonightly/fixtures build`: done (the typecheck needs them).
- `pnpm --filter @tonightly/ranking exec vitest run test/explore.test.ts`: `Test Files  1 passed (1)`, `Tests  91 passed (91)`.
- `pnpm --filter @tonightly/ranking typecheck`: `tsc --noEmit`, no errors.
- `pnpm --filter @tonightly/ranking exec eslint src/explore.ts test/explore.test.ts`: no output (clean).
- Extra, not on the list, because it calls `applyExploreRules`: `vitest run test/affinity.test.ts`: `Tests  34 passed (34)`.
- Same test file against the old `explore.ts` (scratch checkout of `main`): `Tests  13 failed | 78 passed (91)`, as expected.
- Not run: `test/db/affinity.test.ts`, which also calls `applyExploreRules`, needs a database this session does not have.

Tests: pass
Verdict: fix needed
