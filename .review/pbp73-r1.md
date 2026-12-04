# Review pbp73, round 1 (draft, tests not run yet)

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/ask/stream.ts:141 (with services/agents/src/finder/answer.ts:89) The outcome words are built twice: inline in `recordRun` and in `runOutcome`. They match today for every outcome, but the only test that pins `recordRun`'s string against `rungOfOutcome` is the database test (`apps/api/test/ask-rungs.test.ts`), which has not run. The unit test round-trips `runOutcome`, which `recordRun` does not call. A change to `recordRun` would silently move runs into `unknown`. Fix: in the part that owns `stream.ts`, make `recordRun` call `runOutcome(answer)`; or add a unit test that calls `recordRun` with a fake `deps.db` and checks `rungOfOutcome` of the captured outcome.
2. [minor] services/agents/src/finder/answer.ts:97 `rungOfOutcome` checks the last part and the `cached` marker but not the kind, so any `<anything>:rules` (or `:none`) string on a `finder` row counts as a rung, for example a future `failed:none`. Fix: check the first part against the list of answer kinds and return null otherwise; add a case to the "not a finder outcome" test.
3. [minor] apps/api/test/ask-rungs.test.ts:61 and services/agents/test/rung.test.ts:63 "No request text is stored" proves less than its name. The database test uses a signed-out visitor only (a signed-in Ask still writes the redacted sentence to `ask_texts`, by the existing design), leaves out `parsed_intent` (which holds request words such as the tag and the area after a model parse), and both tests check only words longer than 4 letters ("pho", "hi", "ok" are never checked). The new rung code itself stores no words, so the change is safe; the test's claim is wider than its proof. Fix: name the test for what it proves (the rung fields hold no request words), check every word, and add a signed-in case that shows the rung adds nothing beyond the existing `ask_texts` row.
4. [low] apps/api/test/ask-rungs.test.ts:48 The window test does not touch the edges: no row sits exactly at `from` (should count) or exactly at `to` (should not). Fix: insert two rows with `started_at` set to `from` and to `to`.
5. [low] services/agents/src/finder/answer.ts:58 The comment says `none` is "over the cap, unsafe, too vague", but an unsafe or vague Ask read by the model counts `model`, one the rules mark off-topic or unsafe counts `rules`, and an Ask whose model call failed (billed by `billFailed`) counts `rules` or `none`. The counts are right for "which rung answered"; note for pbp74 (share of Asks with no model call) that failed model calls are not in the `model` bucket. Fix: say this in the comment.

Tests: not run yet
Verdict: minors only (pending tests)
