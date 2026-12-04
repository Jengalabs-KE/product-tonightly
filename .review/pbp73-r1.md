# Review pbp73, round 1

Reviewed: `git diff fb84ca2a 7cb4e2c5` (6 files) and `.handover/pbp73-build.md`.
Reviewer: fresh session (opus, high), did not write this code. Report only; nothing fixed.

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/ask/stream.ts:141 (with services/agents/src/finder/answer.ts:89) The outcome words are built twice: inline in `recordRun` and in `runOutcome`. They match today for every outcome (same expression: kind, `:cached` when cached, `:` + `parsedBy ?? none`). But the only test that pins `recordRun`'s string against `rungOfOutcome` is the database test (`apps/api/test/ask-rungs.test.ts`), which has not run; the unit test round-trips `runOutcome`, which `recordRun` does not call. A later change to `recordRun` would quietly move runs into `unknown`. Fix: in the part that owns `stream.ts`, make `recordRun` call `runOutcome(answer)`; or add a unit test that calls `recordRun` with a fake `deps.db` and checks `rungOfOutcome` of the captured outcome.
2. [minor] services/agents/src/finder/answer.ts:97 `rungOfOutcome` checks the last part and the `cached` marker but not the kind, so any `<anything>:rules` or `<anything>:none` string on a `finder` row counts as a rung (for example a future `failed:none`). Today only `recordRun` writes `finder` rows, so no wrong count yet. Fix: check the first part against the list of answer kinds and return null otherwise; add a case to the "not a finder outcome" test.
3. [minor] apps/api/test/ask-rungs.test.ts:61 and services/agents/test/rung.test.ts:63 "No request text is stored" proves less than its name. The database test uses a signed-out visitor only (a signed-in Ask still writes the redacted sentence to `ask_texts`, by the existing design), leaves out `parsed_intent` (which holds request words such as the tag and the area after a model parse; existing behaviour), and both tests check only words longer than 4 letters ("pho", "hi", "ok" are never checked). The new rung code itself stores and logs no words, so the change is safe; the test's claim is wider than its proof. Fix: name the test for what it proves (the rung fields hold no request words), check every word, and add a signed-in case that shows the rung adds nothing beyond the existing `ask_texts` row.
4. [low] apps/api/test/ask-rungs.test.ts:48 The window test does not touch the edges: no row sits exactly at `from` (should count) or exactly at `to` (should not). The SQL is right (`>= from`, `< to`, `to` optional, `agent = 'finder'` only). Fix: insert two rows with `started_at` set to `from` and to `to`.
5. [low] services/agents/src/finder/answer.ts:58 The comment says `none` is "over the cap, unsafe, too vague", but an unsafe or vague Ask read by the model counts `model`, one the rules mark off-topic or unsafe counts `rules`, and an Ask whose model call failed (billed by `billFailed`) counts `rules` or `none`. The counts are right for "which rung answered"; note for pbp74 (share of Asks with no model call) that failed model calls are not in the `model` bucket. Fix: say this in the comment.

Tests: pass
Verdict: minors only

## Round 1 earned (decision 144 (6))
- "Done when" with a test per edge case: yes. `rungOf` has a table of 10 cases (each rung, saved answer after a model parse, saved answer built at level 2, level 3, stopped); `rungOfOutcome` has a reader test and a "not a finder outcome" test; the 100-Ask fixture runs through the real finder.
- Tests the diff touches, typecheck and lint run and output pasted: yes (agents vitest 204 passed, `tsc` clean, eslint clean on the changed files). Database test marked not run.
- Self-check with known limits: yes (format duplicated in `recordRun`, one rung per Ask, model down counts `rules`).

## Plan row "Done when"
- "100 fixture Asks give a count per rung in `agent_runs`": met in the unit test, not checked in the database. `services/agents/test/rung.test.ts` runs 100 Asks through the real finder and gets {rules 30, parse cache 15, answer cache 15, model 15, live web 15, none 10}, both from the answer and read back from the outcome words (run here, passed). The count from real `agent_runs` rows written by `recordRun` and read by `countRungs` is `apps/api/test/ask-rungs.test.ts`: not run, needs the database. Read for correctness: it looks right (files run one after another, `fileParallelism: false`; `level_used` comes back as `levelUsed` through the camel transform in `apps/api/src/lib/db.ts:68`).
- "a test proves no request text is stored": met for the rung fields, narrower than its name (finding 3). Unit test run and passed; database test not run, needs the database.

## Answers to the brief's questions
1. Rung per path: rules (rules parse, follow-up chip, model breaker tripped) = `rules`; saved parse = `parse_cache`; saved answer = `answer_cache` unless the model read the Ask this time (then `model`); saved answer built at level 2 = `answer_cache` (cached wins over level, right); level 2 or 3 searched this time = `live_web` (level is set only once the live step is paid and counted, router.ts:316); rate limited, unsafe backstop or vague with no parse = `none`. A stopped Ask (signal aborted) skips the web and is counted by the rung that did work, which is right. All five rungs are reachable with a model host on; with no host (`askLevel1` rules route) only `rules`, `answer_cache` (negative cache, follow-ups) and `none` occur, which is by design.
2. `countRungs`: SQL right; other agents' runs are excluded by `agent = 'finder'`; old or unknown outcome strings fall into `unknown` (seed rows `ok`/`failed` would), except finding 2. Uses the `(agent, started_at)` index.
3. Format: matches for every outcome today; pinned only by the database test (finding 1).
4. Nothing new stores or logs typed words: the new functions are pure and read only `kind`, `cached`, `parsedBy` and the level.
5. "dim sum in Westlands" falling back to the rules is not caused by this diff (no router or parse code changed). Cause: the fixture's recorded reply has the tag `"dim sum"` with a space; `StructuredQuerySchema` only takes tags matching `^[a-z0-9_]+$` (`services/agents/src/finder/query.ts:59`), so the parse throws `bad_json`, the failed call is billed and the rules answer. Live web has nothing to do with it. Follow-up for the finder owner: one bad tag throws away the whole model parse; normalising tags (space to underscore) or dropping only the bad tag would keep the rest.
6. Tests: see below.
7. Rules: no secrets, no personal data (made-up users `u_rung_N`, place areas only), no vendor name in the diff apart from the builder's model line in its hand-over, no `main` change, no workflow change.

## Checks run
- `cd services/agents && timeout 900 npx vitest run test/rung.test.ts test/finder test/go-live.test.ts test/rules-share.test.ts`: pass, "Test Files 6 passed (6), Tests 204 passed (204)".
- `cd services/agents && timeout 900 npx tsc --noEmit`: pass, no output.
- `apps/api/test/ask-rungs.test.ts`: not run, needs the database (batched server database gate follows).
- Lint and the `apps/api` typecheck: not run by this review (not in the brief's command).
