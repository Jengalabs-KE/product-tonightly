Check: 3
Fixed: 2
Still open: 0
1. [fixed] 1 apps/api/src/modules/ask/test/helpers.ts:40 The paid-path tests now run with a model host switched on, and the no-key cases stay on the rules route. Evidence:
   - Code: `askEnv`/`rebuild` pass `MADE_UP_HOST` (`TILLY_MODEL_PROVIDER: "http"`, base URL `http://model.invalid/v1`) unless `noModelKey` is set (helpers.ts:60). So `level1Route` picks "model" (level1.ts:42) and `askLevel1` (stream.ts:189) takes the paid path. The fixture model is passed as `o.model` and wins over the made-up HTTP provider (runtime.ts `model: o.model ?? live.model`).
   - Ask suite, my own run on this branch (3cf91467): Test Files 3 passed (3), Tests 48 passed (48). This includes `level1-route.test.ts` (3 tests) and `ask.test.ts` (33).
   - Mutation, not committed: with the helper default set back to `env: {}`, exactly 11 tests in ask.test.ts fail (`outcome "options:rules"` instead of `"options:model"`, no `searching:web`, no "today's live web searches" or "this month" note, 0 web calls and 0 model calls, no 70% alert, and others). These are the failures c2 predicted. With the fix they pass, so the tests do run the model route.
   - No assertion removed, weakened or skipped. The ask.test.ts diff only changes `reset`'s second argument (`liveWeb`, which no caller passed, becomes `{ noModelKey }`) and one call, :198 `reset({}, { noModelKey: true })`. Every later describe resets with the host on. No `.skip` or `.only`.
   - The no-key cases really run with `env: {}`. level1-route.test.ts:16 `askEnv({ liveWeb: false, noModelKey: true })`. It checks hub cards (uuid refId, `/places/` or `/events/` link, a parseable checkedAt), `env.model.calls` 0, no `budget_days` row, and that a visitor's 11th Ask says 10 and not 20. ask.test.ts:198 still checks "our listings only".
   - The made-up host can never call a real service. The `.invalid` top-level domain is reserved and never resolves. The HTTP provider is built but never used, because the fixture replaces it. Search, the page reader and speech-to-text stay in fixture mode, and the embedder reads `EMBEDDINGS_URL`, which is unset.
2. [fixed] 2 .handover/plask-fix2b.md:20 Every check this finding asked for now passes in my own runs, on 3cf91467 (after the fix3m merge):
   - Ask database suite: 48/48 (above).
   - Full API database suite, `pnpm --filter @tonightly/api test`: Test Files 19 passed (19), Tests 198 passed (198). This also covers the post-merge run that fix3m skipped.
   - `pnpm --filter @tonightly/api typecheck`: exit 0 (`$ tsc --noEmit`, no errors).
   - `pnpm --filter @tonightly/api lint`: exit 0.
Tests: pass

Notes (nothing new broken by the fix):
- minor (test setup, not caused by this fix): in a fresh container, `apps/api/scripts/test-db.sh` fails on its default path. Copying the managed schemas from `postgres` stops with `schema "private" does not exist` in `.test-db.log`. I used the script's own CI path, `TEST_DB_FROM_TEMPLATE=1`, which copies the freshly migrated `postgres` database. It is correct here because nothing else uses this stack. The server's shared stack uses the default path, and the builders' runs passed there.
- How I ran the tests: this container presets an unrelated `TEST_DATABASE_URL` (port 5432), so I passed `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<db>` explicitly. `pnpm turbo run build --filter=@tonightly/api^...` fails here with "Exec format error" from turbo's process spawn. I built the two packages directly (`pnpm run build` in packages/geo and packages/huddle-engine), and both built cleanly.
- low: level1-route.test.ts:61 repeats the made-up host settings inline instead of using the helper's constant. No effect on behaviour.
- From the mutation run, for the record: with no model key, which is production today, a signed-out visitor sees the "our listings only" note, not the "Sign in" note. That is the rules route as designed (c2 accepted it), not a regression from this fix.
