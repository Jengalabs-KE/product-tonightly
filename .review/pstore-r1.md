# Review pstore r1: store readiness (mac/tonightly-store-readiness)

Reviewed `origin/mac/tonightly-store-readiness` at 6a9d6352 against `docs/store/STORE-READINESS.md` on that branch.
Reviewer: a fresh session that did not write this code (opus, effort high).

Round: 1
Findings: 5
Blockers: 0
Majors: 2
1. [major] packages/analytics/src/plan.ts:30 Adds `ai_assistant` to the consent types in the tracking plan, but no migration carries the new plan. `packages/analytics/test/plan.test.ts` fails ("the newest migration that sets the plan holds exactly this plan"; `MIGRATION_PENDING` is false). In every database `private.track_events` checks events against `private.tracking_plan()`, so it refuses each `consent_given` and `consent_declined` event with `type: ai_assistant`. `answerAi` sends one on every C-AI answer, so those answers never reach the warehouse. Suggested fix: add a tracking-plan migration made with `pnpm --filter @tonightly/analytics plan:sql`, versioned after the newest plan migration on main. `oracle/pbp96m` also brings a whole-plan migration (`20261209130000_pbp96_01_tracking_plan.sql`), so whichever of the two lands second must regenerate its plan to hold both changes.
2. [major] apps/api/src/modules/follows/routes.ts:27 A block made through these routes does not hide what the app and STORE-READINESS rule 2 say it hides. On main and on this branch, the comment read rule (`take_comments_read`, b08_07) and the plan chat rule (`plan_messages_member_read`, b08_05) do not check `private.is_blocked_between`. After a block, the blocker still sees the blocked person's comments under other people's Takes and their messages in shared plan chats. The blocked person also stays in the blocker's plans and Crews. The app's block sheet and success note (`apps/mobile/src/features/me/People.tsx:66` and `:119`) say "You won't see each other's Takes, plans or profile", and STORE-READINESS says "The database already hides blocked pairs everywhere". This branch is what switches the block on, so the claim goes live with it. Apple 1.2 asks for a block that works. Suggested fix: land `oracle/plsblock` first (it adds both read rules and the plan and Crew clean-up) and drop this branch's block code, as set out under "Landing order with plsblock".
3. [minor] apps/site/src/pages/privacy/app.astro:218 The public privacy notice now says "Download my data" (line 218) and "Delete my account" (line 242) work in the app. It drops the earlier "not connected yet" and "opens soon" caveats. The terms (`apps/site/src/pages/terms/index.astro:107`) and the in-app steps on `/delete-account` (`delete-account/index.astro:20-25`) say the same. Today both buttons answer "opens soon": the app calls `POST /me/delete` and `POST /me/data-requests/export` (`apps/mobile/src/features/me/data/routes.ts`, `backend: "pending"`), which no server route answers (rule 8, row T10). STORE-READINESS records this gap only for `/delete-account` ("submit after that"), and that note does not stop the site from going live with these claims once this branch merges. Suggested fix: keep the email-first wording and the "not connected yet" caveat on the privacy notice and terms until T10 lands, or hold the site deploy until then. Record it in rule 13 either way.
4. [minor] apps/api/src/config.ts:88 `STORE_REVIEW_UNTIL` accepts dates the guard should refuse. An impossible day rolls over (`2026-02-30` becomes 2 March). A date already past is accepted, and so is any far date such as `2099-12-31`. The end date is the safeguard against "a forgotten setting does not stay open", but with no upper bound that safeguard depends entirely on the value Nilay types. Suggested fix: at start-up, refuse a date that does not round-trip (`toISOString().slice(0, 10) !== untilRaw`), a date in the past, and a date more than about 90 days ahead.
5. [low] apps/mobile/src/features/settings/consents.ts:49 The Settings line for Tilly names Groq, Cerebras and Google Gemini but not Brave Search, which the C-AI words and the privacy notice name. Suggested fix: "Asks Groq, Cerebras or Google Gemini to answer your questions, and Brave Search for web results."
Tests: fail
Verdict: fix needed

`Tests: fail` comes from the analytics plan test (finding 1), a package this branch changed. Every other test that ran passed. Three API test files that need a database were left out (see the last section).

## What was checked, and what holds

- **Commits.** `git log origin/main..origin/mac/tonightly-store-readiness` lists 16 commits (4cc837c to 6a9d635), and none is a merge commit. The "18" in the task line is not on the pushed branch. Two commits may have been squashed or left unpushed on the Mac. The branch as pushed is what this report covers.
- **Merge with current main.** Main is at 9c124f40. `git merge-tree --write-tree origin/main origin/mac/tonightly-store-readiness` merges cleanly with no conflict.
- **Scope.** The 52 files match the STORE-READINESS list. Beyond that list the branch changes only `STATUS.md` and the analytics plan line, which is finding 1. Nothing else.
- **Reviewer sign-in** (`otp.ts`, `config.ts`, `limits.ts`) holds against these attacks:
  - It is off unless all three settings are set, and one or two alone stop the API from starting.
  - Weak codes are refused: repeats, and runs up or down.
  - The number must match `+254000` plus six digits.
  - In production every number in the reserved range gets the same start and verify answers. No SMS is sent and no code row is written for any of them.
  - The reserved range has caps of 10 tries an hour per IP and 40 a day per number, and they are hit before the code is compared, so correct tries count too.
  - The code is compared with `timingSafeEqual`, and a wrong length is refused.
  - Normalising goes through the same `toE164` for the check and for the account lookup, so no other spelling reaches a different account.
  - After the end date, the number falls back to "code wrong" in production and to the normal SMS path elsewhere.
  - Staging seeded sign-in takes priority and does not mark the account.
  - The two caveats in rule 16 are correctly recorded: anyone who knows the number can use up its daily tries, and sessions outlive the end date.
- **C-AI gate** (`aiConsent.ts`, `useAiGate.tsx`, `AskScreen.tsx`, `TillyAnywhere.tsx`). In the mobile app, `tilly.ask` is called only from `runAsk` in these two screens, and each `runAsk` is reached only through `aiRun`. Other routes that reach a model, `takeDraft` (`/ask/take-drafts`) and `tillyPicks`, have no caller in the app. The Take drafts screen uses the pending `/takes/drafts`.
  - A question asked while the answer is still loading is held, and is sent only on a "yes".
  - On an account switch, the held question is dropped (`onDrop`, which also discards a held voice note), and the card shows only for the person who asked.
  - Signed in, a failed read means "no answer", so the app asks again. A "yes" that fails to save is not kept.
  - A "yes" to older words does not count.
  - The question carries no location fields.
- **Block routes.** Each route touches only the caller's own rows (`blocker_id = user.userId`; the list joins on `b.blocker_id`). Blocking yourself is refused. The routes are mounted once on this branch, and the route-table test passes.
- **Consent migration** `20261208230000_store_01_ai_assistant_consent.sql`. On main the check is an unnamed inline check (b08_02), so Postgres names it `consents_type_check` and the drop works. The version sorts after main's newest migration (`20261208123000`). No open `oracle/`, `mac/` or `cloud/` branch has the same version or touches the consent type check. It runs in a new database's normal migration order. No pgTAP test covers it.
- **Public pages and legal texts.** They hold no personal data, secrets or local paths. The two `.env.example` files and `infra/staging/staging.env.example` have empty values. The test file uses made-up reserved-range numbers. The contact address is the company inbox. The child-safety page's report reasons ("Sexual content", "Something illegal") exist in `takes/Report.tsx`. The account deletion facts (7-day wait, 14 days, Tilly questions deleted) match `private.delete_account` and the purge job. No GitHub workflow is touched.
- **Recorded known gaps** are not counted as findings: the Ask screen left open under Settings, the privacy line that changes once the model keys are set, the event reader not yet gated, rows T10, P4.2, P4.6 and N13, and Nilay's items.

## Landing order with plsblock

**Land `oracle/plsblock` first.** Then this branch drops its own block code.

What happens if both land as they are now:
- `git merge-tree` of the two branches conflicts only in two mobile files (`apps/mobile/src/features/me/People.tsx` and `apps/mobile/src/features/me/data/routes.ts`). The API side merges with no text conflict.
- The API side then registers the routes twice. In a scratch merge (plsblock merged into this branch, conflicts taken from plsblock, never pushed), `apps/api/test/route-table.test.ts` fails:
  - "mounted 2 times: PUT /users/:userId/block", "DELETE /users/:userId/block", "GET /me/blocks";
  - route names not unique (191 names, 188 distinct).
- At run time, `mountRoutes` (this branch's `followHandlers`, from `packages/contracts`) is mounted before `mountTakes` (plsblock's `blockHandlers`). The thinner block from this branch would answer, and plsblock's plan and Crew clean-up would never run.

Why plsblock goes first:
- plsblock does what the app promises. It hides comments and plan chat across a block (migrations `20261211150000`, `20261211150100`), takes the blocked person off the blocker's plans and Crews, cancels waiting invites, and its sheet words match that. This branch's block does none of that (finding 2).
- plsblock answers 404 for an unknown ID. That gives nothing away: account IDs are random UUIDs, and `GET /users/:id` already answers "no such person" alike for hidden and missing people.
- Moving plsblock's logic into this branch's `follows` module instead would mean rewriting a reviewed part. Dropping this branch's few lines is smaller and safer.
- Hold: plsblock's database tests are still owed (its last check). Run them on the server before it lands.

What this branch must drop or change once plsblock is on main:
1. `apps/api/src/modules/follows/routes.ts`: remove the `blockUser`, `unblockUser` and `listBlocks` handlers, and the `bad` import if nothing else uses it.
2. `packages/contracts/src/routes.ts`: remove the `blockUser`, `unblockUser` and `listBlocks` routes. Then remove `BlockedPerson`, `BlockList` and `BlockResponse` from `packages/contracts/src/people.ts`, because plsblock defines its own in `apps/api/src/modules/takes/contract.ts`.
3. `apps/api/test/contract/people.test.ts`: remove the added `describe("blocks")`. It checks "a stranger answers the same", which is the opposite of plsblock's 404. plsblock's `test/contract/plsblock.test.ts` covers blocks.
4. `apps/mobile/src/features/me/People.tsx` and `apps/mobile/src/features/settings/Privacy.tsx` (`BlockedPage`): keep the `b17.call(...)` calls and plsblock's words. Drop this branch's switch to `api.call(...)`, because the typed `api` client no longer has these route names once item 2 is done.
5. `apps/mobile/src/features/me/data/routes.ts`: keep plsblock's three b17 entries with `backend: "built"`. Do not delete them.
6. `docs/store/STORE-READINESS.md` rule 2:
   - point "Where it lives" to `apps/api/src/modules/blocks/routes.ts` and `apps/api/src/modules/takes/contract.ts`;
   - replace "The database already hides blocked pairs everywhere" with what plsblock adds (comments, plan chat, plans and Crews);
   - replace "Blocking an unknown ID answers the same" with plsblock's 404, and say why that is safe.
7. After the rebase, re-run `apps/api/test/route-table.test.ts`, `coverage.test.ts`, the `me` tests (the `reskin` snapshot) and the mobile typecheck.

If plsblock cannot land soon, the other order works only if this branch is fixed first: its block sheet and STORE-READINESS must stop promising that comments and plans are hidden, and plsblock must then drop its three routes from `takes/contract.ts` and move its handler body into `follows/routes.ts`. That is more work, which is why plsblock goes first.

## Database tests owed (server gate)

This session had no database: there is no Docker daemon, and `apps/api/scripts/test-db.sh` needs the local Supabase container. None of the following ran, and none is counted as passed. Run them on jenga-cloud. The global setup builds `tonightly_api_test` from every file in `supabase/migrations`, which includes `20261208230000_store_01_ai_assistant_consent.sql`. Its run therefore also proves that the migration applies after main's migrations.

```
cd apps/api
timeout 900 pnpm exec vitest run test/auth/store-review-signin.test.ts test/auth/staging-seed-signin.test.ts test/contract/people.test.ts
```

- `test/auth/store-review-signin.test.ts`: the 7 API tests (signs in with no SMS and marks the account once; refuses other codes; other numbers stay on the normal path; off when not set; stops after the end date; the production reserved range looks the same; the per-caller cap). Its 3 config tests ran here and passed.
- `test/auth/staging-seed-signin.test.ts`: the whole file.
- `test/contract/people.test.ts`: the whole file, including the new `blocks` test. That test is to be dropped if plsblock lands first.
- `supabase/migrations/20261208230000_store_01_ai_assistant_consent.sql`: applied by the run above. There is no pgTAP test for it. A one-line check that `insert ... type 'ai_assistant'` succeeds and `type 'bogus'` fails would close that.

## Test runs in this session

Worktree `/tmp/pstore-src` at 6a9d6352, after `pnpm install --frozen-lockfile` (it ended with ERR_PNPM_IGNORED_BUILDS, as expected) and builds of huddle-engine, geo, analytics, fixtures and ranking.

- packages/analytics `test/plan.test.ts`: 13 passed, **1 failed** (finding 1).
- apps/api `test/coverage.test.ts`, `test/route-table.test.ts` (`TEST_DB_REUSE=1`, no database needed): 13 passed.
- apps/api `test/auth/store-review-signin.test.ts`, config tests: 3 passed. Its 7 API tests need the database (owed).
- apps/mobile `ask/__tests__/liveAsk.test.tsx`, `ask/__tests__/ports.test.ts`, `ask/anywhere/__tests__/ai-gate.test.tsx`, and `me/__tests__/` `reskin.test.tsx`, `rules.test.ts`, `screens.test.tsx`: 6 files, 149 passed.
- apps/site `tests/app-privacy.test.ts`: 8 passed.
- packages/contracts tests: 26 passed.
- Typecheck of api, contracts and mobile: passed.
- Scratch merge with `oracle/plsblock` (local only, reset afterwards): `route-table.test.ts` 8 passed, 2 failed (routes mounted twice), as described above.
