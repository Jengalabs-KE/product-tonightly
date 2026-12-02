Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Took over attempt 1's work (files copied from `claude/plwa-people-a1-bwyikh`, not its commits) and committed it fresh on this branch: free Tilly in a 1:1 WhatsApp chat as a pure state machine (`src/people/machine.ts`, `transition`), a service on the gateway's sender, API routes/worker command/plan rows, and 68 scripted chats in English, Swahili and Sheng with a rule scorer.
I did not change the code. I re-ran every check on top of this branch's base (which has the later venue fix1 work) and pasted the counts below. Simulator only: nothing sent to Meta, no key, no model.
`services/whatsapp/src/people/README.md` has the flow, the 4-message cap, the assumptions and the limits.

Files changed (all copied from attempt 1; only paths inside the brief's list):
- `services/whatsapp/src/people/`: `types.ts machine.ts budget.ts huddle.ts deadlines.ts time.ts reader.ts messages.ts payload.ts service.ts booking.ts suggest.ts store.ts gateway.ts sim.ts cli.ts index.ts README.md`
- `services/whatsapp/evals/people-cases.ts`, `people-run.ts`
- `services/whatsapp/test/people/` (`done-when`, `machine`, `reader`, `service`, `eval` tests and `support.ts`). This folder is not in the brief's file list as written, but the package's vitest runs only `test/**`; the brief's first line lists `services/whatsapp/test/people/**`, so it is in scope.
- `apps/api/src/modules/whatsapp/`: new `people.ts`, `people.migration.sql`, `test-offline/` (4 test files, `support.ts`, `vitest.config.ts`). Edited: `runtime.ts`, `jobs.ts`, `contract.ts`, `routes.ts`, `config.ts`, `.env.example`, `README.md`.
- `.handover/plwa-people.md`

Tests run and result (all on this branch, in this cloud session):
- `pnpm install --frozen-lockfile`: packages installed; pnpm then stopped on "Ignored build scripts" (esbuild, sharp). Not needed for these tests; I did not approve any build scripts.
- Built `packages/huddle-engine`, `geo`, `contracts` once (`pnpm --filter @tonightly/... build`, output is gitignored): the API imports their built files.
- `services/whatsapp` `pnpm typecheck` (`tsc --noEmit`): pass, no output. `pnpm lint` (`eslint .`): pass, no output.
- `services/whatsapp` `pnpm test`: pass. Last lines: `Test Files  26 passed (26)` / `Tests  774 passed (774)`. (Attempt 1 saw 758; the extra 16 are from the venue fix1 work on this base.) `pnpm sim`: `All checks passed.`
- Evals (inside that run; `test/people/eval.test.ts` asserts >= 40 chats and >= 36 passing): attempt 1 recorded 68 of 68 (`en 35/35, sw 19/19, sheng 14/14`); the eval test passes again here.
- `apps/api` `pnpm typecheck` (`tsc --noEmit`): pass, no output. `pnpm lint` (`eslint .`): pass, no output.
- `apps/api` offline tests (`pnpm exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts`): `Test Files  2 passed | 1 skipped (3)` / `Tests  16 passed | 9 skipped (25)`.
- Same with `PEOPLE_TEST_PG_URL` pointing at a throwaway local Postgres 16 (started in the scratchpad, stopped and deleted afterwards): `Test Files  3 passed (3)` / `Tests  25 passed (25)`. This runs the real SQL (migration twice, load, write, update, delete, the hand-off row, the three routes).
- NOT run: the module's existing database tests (`apps/api/src/modules/whatsapp/test/*.test.ts`; they need Docker and the local Supabase stack, which a cloud session does not have). Run them on the server through the heavy-test gate before merge.
- NOT run: `pnpm turbo ... --filter='...[origin/main]'` and any CI (rule 11).

Self-check against the brief (how I know each line is true; test names are in the files named):
- **One message such as 'dinner Friday at 8, take everyone's suggestions' starts a plan with that time (test):** `test/people/done-when.test.ts`, "'dinner Friday at 8, take everyone's suggestions' starts a plan for Friday 8pm in Nairobi" (17:00Z, occasion dinner, suggestions on). Past times are refused; a non-plan message starts nothing. 23 day/time examples and 11 start phrases in English, Swahili and Sheng in `reader.test.ts`. Passes in the run above.
- **A friend gets nothing before JOIN, and STOP ends all messages at once (test each):** `done-when`: "a friend gets nothing before JOIN ..." and "STOP in the middle of a plan", "STOP ends the messages of every plan", Swahili/Sheng STOP phrases, "after STOP a JOIN gets no answer". Passes.
- **No friend gets more than 4 messages for one plan (test):** `done-when` "no friend gets more than 4" (a friend who taps and types everything; 5 such friends; the same friend in two plans; a retried webhook handled once) and `machine.test.ts` "400 random runs ... never more than 4". Passes.
- **The cutoff picks by the huddle rules and 'It's on' goes to everyone in (test):** `machine.test.ts` "the cutoff by the huddle rules" and the K1/K2/K3 worked table; `done-when` "most picks wins; 'It's on' goes once to each person who is in and to nobody else"; `apps/api/.../test-offline/huddle-parity.test.ts` checks the engine's own functions against the copy on 2,000 random plans each. Passes.
- **Book hands the plan to the booking flow and sends nothing to a venue (test):** `done-when` "Book hands the plan to the booking flow ..." (one hand-off, nothing on the venue number, no booking thread, a second Book changes nothing, a friend cannot Book, "walk in" makes no hand-off, a source scan that `src/people` never touches the venue line); API test "a Book on WhatsApp ... sends nothing to anyone but the organiser" and the hand-off is one `whatsapp_agent_events` row (checked on the real Postgres run). Passes.
- **Of the 40 or more eval chats, at least 36 reach the expected step (counts pasted):** 68 of 68 (counts above). `eval.test.ts` also checks that the scorer fails a wrong step, time or head count.
- **Your tests cover each line above (names in the hand-over):** names above.
- **The hand-over says `Status: finished` and is pushed:** yes (first line; pushed to `claude/plwa-people-a3-r9oxxl`).
- Other rules: consent first; phone numbers only as hashes; no friend's name kept; zero spend; no CI or workflow change; no mention of the AI vendor in code or copy (grepped); made-up data only.

Known limits (full list in `services/whatsapp/src/people/README.md`):
1. The organiser's decision prompt after the 24-hour window needs a new template `plan_decision` (proposed in the README); I may not edit `templates/` or `meta/`. Until it exists the leader is locked 15 minutes after the cutoff and "It's on" goes (template).
2. `people.migration.sql` has to be moved into `supabase/migrations` (one line in the check on `whatsapp_state.kind`). Until then a restart loses open plans on a real database. Verified on a scratch Postgres only.
3. No app Plan (B09) is created from a WhatsApp start yet; the app lists WhatsApp plans via `GET /me/whatsapp/plans`.
4. The booking agent (B29) does not read `book_requested` yet and must ask the organiser to approve before writing to a venue.
5. Tilly's suggestions are the fixture ones (the `SuggestionProvider` is the switch to the agents service). Replies are English only; Swahili and Sheng are read by word lists.
6. The consent type `whatsapp_chat` in B08's enum is not added (the yes is stored as `wa_plan_updates`, notice `c-wac-v1`). The C-WAC words are a draft for the advocate. Switch `WA_PEOPLE_FLOW` is off by default in staging and production.
7. "It's on" goes at the lock, not at the cutoff itself (reading of plan/12 K2 and the cap).
8. Posters, photos and voice notes from a person in a plan go to the gateway's poster flow; its replies are not counted as plan messages.
9. In this session I did not re-break the code on purpose (attempt 1 did: 8 mutations, all caught after one extra test was added).

What is left or risky:
- On the server: run the module's database tests through the heavy gate and `pnpm turbo run lint typecheck test --filter='...[origin/main]'`.
- Move `people.migration.sql` into `supabase/migrations`; add the `plan_decision` template.
- `services/whatsapp/src/index.ts` does not export the people code (not in my list); the API imports it by path, as `lib.ts` does for the gateway.
- `STATUS.md` not updated (not in my list).
- Risk: free typed text from a person in a plan is read by rules; a wrong reading can at worst be a wrong vote or an ignored message, never an extra message. A reviewer should try odd phrasings.

Blocked on (only if blocked): nothing.

## Founder said
nothing
