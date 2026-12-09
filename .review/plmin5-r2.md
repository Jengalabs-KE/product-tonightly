# plmin5 review, round 2

Reviewer: fresh session, kind fix review, sonnet, medium.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] packages/ranking/src/explore.ts:857 The `mixInto` doc comment still says the mix rule keeps "no more than half of a screen from one area" and ends "Among those the area rule is applied as before", with no note that the area rule is only partly kept (greedy pick, no look-ahead). The in-loop comment (line 873) and fix1 finding 9 now say so; the head comment does not. Add "as far as the greedy pick allows" to the head comment.
Tests: pass
Verdict: minors only

## Round 1 major
Fixed. The major was: lint not run and typecheck output not pasted.
- `.handover/plmin5-fix1.md` now holds both commands and their output.
- I ran them: `pnpm --filter @tonightly/ranking typecheck` printed only `$ tsc --noEmit` (no errors); `pnpm --filter @tonightly/ranking exec eslint src/explore.ts test/explore.test.ts` exited 0 with no output. This matches the hand-over text.
- The "errors elsewhere" line is explained: geo and fixtures were not built. After building them, the package typechecks clean.

## Claims
- No behaviour change in `explore.ts`: holds. `git diff 48b32563..af5a8c06 -- packages` is one hunk, 2 comment lines added and 1 removed, all `//`. No test file changed.
- Finding 2 wording: true to the code. The greedy pick (around lines 880 to 910) scores each open card with a penalty for the area count and has no look-ahead, so it can break the area rule where a clean order exists. The fix1 hand-over finding 9 says PARTLY with the same reason, and its "13th card break" example matches what the tests expect. `exploreMixBreaks` (line 920) has a doc comment that says only "where a list breaks the mix rule"; it does not promise the full rule. Only the `mixInto` head comment is left (finding 1 above).

## Round 1 attacks (stand as recorded)
The diff touched no code, so they cannot have changed: `limitsHit: "{}"` (finding 3), equal scores in two input orders (finding 4), `kinds: "bogus"` as text (finding 6). I did not re-run them; I confirmed by the comment-only diff. Left on purpose, not counted again.

## Tests
- `pnpm --filter @tonightly/ranking exec vitest run test/explore.test.ts`: 1 file, 91 passed.
- typecheck: pass. eslint: pass.
- Database tests (`packages/ranking/test/db/**`): not run (no database); not counted as passed.
