Status: finished
Model and effort I ran as: sonnet, high (attempt 2)
What I did: Took over attempt 1 (`claude/plwa-people-a1-bwyikh`): copied its 40 files onto this branch (files only, none of its commits), changed nothing, and re-ran every check on top of the venue and fix1 work now on the base.
Free Tilly in a 1:1 WhatsApp chat is a pure state machine (`transition`) in `services/whatsapp/src/people/`, with a service on the gateway's sender, API routes and a worker command, and 68 scripted chats (English, Swahili, Sheng). Simulator only: no message sent, no key, no model.
Files changed: all copied from attempt 1, nothing else edited.
- services/whatsapp/src/people/ (types machine budget huddle deadlines time reader messages payload service booking suggest store gateway sim cli index, README.md)
- services/whatsapp/evals/people-cases.ts, people-run.ts
- services/whatsapp/test/people/ (done-when, machine, reader, service, eval, support). This folder is outside the brief's list; the package's vitest only runs test/**, and the take-over note said to copy attempt 1's files.
- apps/api/src/modules/whatsapp/: new people.ts, people.migration.sql, test-offline/ (4 files); edited runtime.ts, jobs.ts, contract.ts, routes.ts, config.ts, .env.example, README.md
- .handover/plwa-people.md

Tests run and result:
- `pnpm install --frozen-lockfile`: ran; it only warned that esbuild and sharp build scripts were ignored; node_modules in place.
- services/whatsapp `pnpm typecheck`: pass (no output). `pnpm lint`: pass (`eslint .`, no output).
- services/whatsapp `pnpm test`: pass. `Test Files  26 passed (26)` / `Tests  774 passed (774)`. The people part is 231 of them (done-when 36, machine 35, reader 137, service 19, eval 4); the rest is the base (venue and fix1 work included).
- services/whatsapp `pnpm sim`: "All checks passed".
- Evals (`pnpm exec tsx src/people/cli.ts`, also run by test/people/eval.test.ts): `68 of 68 reach the expected step {"en":35/35,"sw":19/19,"sheng":14/14}`. Need 36 of 40 or more.
- apps/api (after building packages huddle-engine, geo, contracts once; output is gitignored): `pnpm typecheck` pass (no output); `pnpm lint` pass (no output).
- apps/api offline tests (`pnpm exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts`): without a database `Test Files  2 passed | 1 skipped (3)` / `Tests  16 passed | 9 skipped (25)`. With a throwaway local Postgres 16 on port 5185 (started by me, stopped and deleted): `Test Files  3 passed (3)` / `Tests  25 passed (25)`.
- NOT run: the module's older database tests (`test/*.test.ts`, 47 tests; they need Docker and the local Supabase stack, which this cloud session does not have). Run them on the server through the heavy-test gate before merge. Full CI not run (rule 11).
- No base failures seen.

Self-check against the brief (tests named are in services/whatsapp/test/people unless noted; I re-ran them and they pass; attempt 1 also broke the code on purpose 8 ways and the tests caught each):
- One message such as 'dinner Friday at 8, take everyone's suggestions' starts a plan with that time: `done-when.test.ts` "'dinner Friday at 8, take everyone's suggestions' starts a plan for Friday 8pm in Nairobi" (17:00Z, dinner, suggestions on); a past time is refused; a non-plan message starts nothing; `reader.test.ts` has 23 day/time examples and 11 start phrases in the three languages.
- A friend gets nothing before JOIN, and STOP ends all messages at once: `done-when.test.ts` "a friend gets nothing before JOIN ..." and "STOP in the middle of a plan", "STOP ends the messages of every plan", "after STOP a JOIN gets no answer", plus Swahili and Sheng STOP phrases.
- No friend gets more than 4 messages for one plan: `done-when.test.ts` "no friend gets more than 4" (heavy tapping and typing, 5 friends, two plans, retried webhook); `machine.test.ts` "400 random runs ... never more than 4". Only the gateway's STOP confirmation sits outside the cap.
- The cutoff picks by the huddle rules and 'It's on' goes to everyone in: `machine.test.ts` "the cutoff by the huddle rules" and the K1/K2/K3 table; `done-when.test.ts` "most picks wins; 'It's on' goes once to each person who is in and to nobody else"; apps/api `test-offline/huddle-parity.test.ts` checks the huddle engine against this copy on 2,000 random plans each.
- Book hands the plan to the booking flow and sends nothing to a venue: `done-when.test.ts` "Book hands the plan to the booking flow ..." (one hand-off with place, time, head count; nothing on the venue line; second Book changes nothing; friends cannot Book; a source scan finds no venue send in src/people); apps/api `people.test.ts` shows one `whatsapp_agent_events` row and no message to anyone but the organiser.
- At least 36 of 40 or more eval chats reach the expected step: 68 of 68 (above); `eval.test.ts` asserts at least 40 chats, at least 36 passing, and that the scorer fails a wrong step, time or head count.
- Tests cover each line above: names above.
- Hand-over says `Status: finished` and is pushed: yes.
- Other rules: consent first; numbers only as hashes (none in rows or logs, tested; the two fake numbers in test/people are made up and are inputs to the stripping tests); no friend's name kept; zero spend; no workflow change; no AI vendor named in code or copy (scanned).

Known limits (full list in services/whatsapp/src/people/README.md):
1. The organiser's "X won. Book?" prompt needs a utility template `plan_decision` once the 24-hour window has closed (wording proposed in the README). I may not edit `templates/` or `meta/`. Until then the leader is locked 15 minutes after the cutoff and "It's on" goes by template; the organiser can type "book" or "walk in".
2. `people.migration.sql` must be moved into `supabase/migrations` (one line in the check on `whatsapp_state.kind`). Until then open plans are lost on a restart on a real database; simulator and tests are fine.
3. No app Plan is created from a WhatsApp plan yet (a `PlanPort` next to `BookingPort`); "No, use the link" needs that.
4. The booking agent (B29) does not read `book_requested` yet and must ask the organiser to approve before writing to a venue.
5. Suggestions are the fixture ones (`SuggestionProvider` is the switch). Tilly's replies are English only; Swahili and Sheng are read by word lists. Free typed text is read by rules, so odd phrasings can be misread (at worst a wrong vote or an ignored message, never an extra message).
6. Consent type `whatsapp_chat` is not in B08's enum (the yes is stored as `wa_plan_updates`, notice `c-wac-v1`). The C-WAC words are a draft for the advocate. `WA_PEOPLE_FLOW` is off by default in staging and production.
7. "It's on" goes at the lock, not at the cutoff itself (README assumption 2).
8. `services/whatsapp/src/index.ts` does not export the people code (not in my list); the API imports it by path.

What is left or risky: run the module's older database tests and `pnpm turbo run lint typecheck test --filter='...[origin/main]'` on the server; move the migration; add the `plan_decision` template (catalogue, pack, meta). STATUS.md not updated (not in my list).

Blocked on (only if blocked): nothing.

## Founder said
nothing
