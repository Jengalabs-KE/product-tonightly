Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: The first "I'm home safe" tap now writes one system line in the plan chat ("<first name> is home safe.", kind `home_safe`) and queues one `night_home_safe` notification for every other member still in the plan (not the sender, not people who said "out").
The tap is made first-time-only with `update ... where home_safe_at is null returning`, which takes the row lock, so a second or simultaneous tap tells nobody. Same transaction as the tap.
Added 7 contract tests (new file). No other file touched.
Files changed:
- apps/api/src/modules/night/routes.ts
- apps/api/test/contract/night-homesafe.test.ts (new)
- .handover/plnight2-chat.md
Tests run and result (no Docker in this cloud box, so I built the test database myself on the box's local Postgres 16 with stubs of the Supabase-managed schemas: auth, realtime, storage, vault; all 43 migrations applied; run with TEST_DB_REUSE=1; pgvector 0.8 and postgis installed locally; no spend):
- `pnpm exec vitest run test/contract/night-homesafe.test.ts`: pass, Tests 7 passed (7). Without my route change, 6 of the 7 fail (the 7th is the "refused tap says nothing" case, which is true either way).
- `pnpm exec vitest run` (whole API suite): Test Files 1 failed | 19 passed (20); Tests 1 failed | 204 passed (205). The one failure is test/parties/privacy.test.ts "the address and the guest list never leak" (row-level security read as the `authenticated` role). It fails the same way with my route change removed, so it is base or my stand-in database, not this change. Not counted.
- `pnpm typecheck` (apps/api): pass (tsc --noEmit, no output after the command line).
- `pnpm lint` (apps/api): pass (eslint ., no output after the command line).
- Night tests in test/contract/wiring2.test.ts still pass.
Self-check against the brief:
- "I'm home safe writes one system line in the plan chat (test)": test "writes one system line in the plan chat that every member can read" reads the row and calls `listMessages` as two members: authorKind `system`, kind `home_safe`, body "Baraka is home safe.".
- "The crew members get one notification each, the sender none (test)": test "queues one notification for each other member who is still in, and none for the sender": 4 people, one is "out"; exactly the other two get one row each; sender and the "out" person get none; payload is `{planId, memberId}`.
- "A second call adds no second line or notification (test)": tests "a second tap adds no second line…" (also first time kept) and "two taps at the same moment…" (3 parallel calls: still 1 line, 1 notification). Also: "We're here" adds nothing; each person gets their own single line; refused taps (plan not decided 409, stranger 404) add nothing.
- "Your tests cover each line above (names in the hand-over)": the names are the 7 tests in apps/api/test/contract/night-homesafe.test.ts, under "I'm home safe tells the crew".
- "Hand-over says Status: finished and is pushed": this file, pushed.
Known limits:
- The line says "<first name> is home safe." using the person's first name at tap time (falls back to "Someone"). It sets author_id to the person so apps can link it; all other system lines have no author.
- Crew with notifications off, or in quiet hours, are handled by the notify policy as for any notification, not here.
- Tested on a stand-in local database, not the Supabase container; the one parties RLS test above could not be confirmed there.
What is left or risky:
- MAJOR, needs a file outside my list (services/notify): the notify drain only delivers types that are in `services/notify/src/catalogue.ts` and have a template in `services/notify/src/templates.ts`. `night_home_safe` is in neither, so the drain marks these rows `failed: unknown type` and nothing reaches phones yet. The queue row is correct and ready. Next part must add: a catalogue row (planBound, liveStates DECIDED plus "happened", base "plan", group "safety", whatsapp "day_of", short staleAfterMin, switchable true) and a template such as `fit("Home safe", "<first name> got home safe.", planUrl(c.plan, "/night"))` that reads `payload.memberId` for the name (it will need a lookup of that person's first name in facts/ctx, or a `firstName` put in the payload). I did not reuse the existing `home_safe` type because its template says "Tap to let your crew know you got home", which is the wrong message for the crew.
- A one-line note in apps/api docs/README about the new type was not added (not on my file list).
Blocked on (only if blocked): n/a

## Founder said
nothing
