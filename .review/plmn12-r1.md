Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/agents/eval/bakeoff/bakeoff.test.ts:97 Fix finding 1 is still open, though the hand-over says "the gap now shows in the full run". The new lines check the careless test model's own JSON counts. They do not change what a bake-off run decides. The pass rule in `services/agents/eval/bakeoff/harness.ts:346-353` still takes one share across all JSON calls. A throw-away probe ran all four suites (finder, replies, booking, takes) with a model that answers every Take in prose (and again with schema-broken JSON). The run passed: `pass: true`, `json_validity` 824 of 834 (98.8%), `review.draft` 0 of 10 valid, names flagged 0 of 2. So a real bake-off (`live.bakeoff.ts`) still passes a model that breaks every Take. The Known limits section does say the mark sits in the test, not the pass rule, so the gap is named. Suggested fix: in the next fix brief, allow `harness.ts` and apply the 98% mark per task (or per suite) in the pass rule. Add a test: a full run with only the Takes broken fails `json_validity`. Until then, record finding 1 as "named, not fixed".
2. [low] .handover/plmn12-fix1.md:22 The line numbers cited for finding 2 are off. The Google and Meta rows of the refused-host list are at `docs/product/20-explore-and-things-to-do.md:397-398`, and the open point is at line 786, not 388-389 and 777. This is the same on `oracle/plmn12` and `main`. The brief gave the old numbers. Suggested fix: cite 397-398 and 786 when finding 2 goes to Nilay.
3. [low] .handover/plmn12-fix1.md:17 The hand-over has no lint line, and the builder never saw the new assertions fail. No harm resulted: this review ran eslint on the file (clean). Both new lines failed when broken in a throw-away copy. With the Takes left unbroken, line 100 failed with "expected 1 to be less than 0.98". With no Takes suite (empty set), it threw "Cannot read properties of undefined", so an empty set cannot pass. Suggested fix: none for this diff; future hand-overs should include the lint run.
Tests: pass
Verdict: minors only

## Answers to the two fix findings
- Finding 1 (json_validity share): not really fixed. The test now pins the per-task share for the careless model, and the new lines do catch a break: they fail when the Takes are fine, and they fail on an empty set. Shares are taken over the right records: calls whose JSON was checked, `schemaOk / calls` for each task. But the harness pass rule is unchanged, and a real run still passes a model that breaks every Take (see 1). The fix needs `harness.ts`, which was off the list.
- Finding 2 (Google-owned hosts): the builder's call is right. It is still true on `main`. `page-reader.ts:53` lists `blogspot.com` as a "blog" host, and `NEVER_FETCH` (line 60) has only `google.com` and `maps.google.com` from Google. The doc's Google row (line 397) leaves out `blogspot.com`, `blogger.com`, `googleapis.com` and `gstatic.com`, but the open point (line 786) says "every Google-owned and Meta-owned host". The wording fix is in the doc, which was off the list. A code-only fix would refuse `blogspot.com` while the spec's allow-list keeps it, and line 402 gives the reader's refused list to `pex47`. So the choice is the founder's: widen the list, or reword the open point.

## Scope and rules
- The diff changes only `services/agents/eval/bakeoff/bakeoff.test.ts` (+6/-1) and `.handover/plmn12-fix1.md`. Nothing extra, no file off the list, no workflow change.
- No secrets, personal data, hard-coded paths or vendor names in the diff.

## Tests run (services/agents, after a filtered `pnpm install`)
- `timeout 900 pnpm exec vitest run eval/bakeoff/bakeoff.test.ts`: Test Files 1 passed (1), Tests 10 passed (10).
- `timeout 900 pnpm exec tsc --noEmit`: exit 0, no errors.
- `timeout 900 pnpm exec eslint eval/bakeoff/bakeoff.test.ts`: exit 0, no problems (the debug log shows the file was linted, not ignored).
- Database tests: none needed for this diff (not run).
