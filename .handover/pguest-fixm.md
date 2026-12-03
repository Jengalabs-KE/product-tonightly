Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved all conflict markers by taking main's (0d35a48) version of the guest rules, then removed the task tests that assert dropped behaviour.
 app.ts, contracts routes.ts, contracts guests.ts and guests/routes.ts are main's files; the branch had no changes in app.ts and routes.ts that main lacks.
 In guest-routes.test.ts I kept main's side (incl. `preset: "simple"`) and kept the task tests that fit main's rules.
Files changed: apps/api/src/app.ts, apps/api/src/modules/guests/routes.ts, packages/contracts/src/guests.ts, packages/contracts/src/routes.ts, apps/api/test/guests/guest-routes.test.ts, .handover/pguest-fixm.md
Wiring files touched: apps/api/src/app.ts, packages/contracts/src/routes.ts (both now identical to main)
Tests run and result:
 - `git grep -nE "^(<<<<<<<|=======$|>>>>>>>)"`: prints nothing.
 - `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass ("Done in 14.3s").
 - `pnpm --filter "@tonightly/api^..." build` and `pnpm --filter "@tonightly/web^..." build`: pass.
 - `pnpm turbo run lint typecheck ...`: could NOT run, the turbo binary fails here ("Exec format error"). I ran the same scripts per package instead:
   `pnpm --filter @tonightly/{contracts,api,web} lint` (eslint .) and `typecheck` (tsc --noEmit): all six pass, no output errors.
 - `pnpm --filter @tonightly/contracts test`: pass. "Test Files 2 passed (2), Tests 12 passed (12)".
 - `pnpm --filter @tonightly/api exec vitest run test/guests`: NOT RUN (no Postgres server, PostGIS or pgvector, no Docker daemon in this box; only psql client). `_e2e` browser spec: not run.
Self-check against the brief:
 - No conflict marker: the git grep prints nothing.
 - Main's guest rules hold: guests/routes.ts, contracts guests.ts are byte-for-byte main's 0d35a48; guest-rules.test.ts and contracts.test.ts untouched (contracts test passes; guest-rules not run, no DB).
 - Withdrawn option / party code: main's routes.ts has `pi.status = 'active'` (listing), `status = 'active'` (vote check) and `p.kind = 'plan'` (loadPlan). Task tests for both kept in guest-routes.test.ts. Not run, no DB.
 - RSVP plan join and answer: `takesAnswers` allows decided RSVP plans; the RSVP test in guest-routes.test.ts is kept (createPlan with shape rsvp makes a group-loop plan). Not run, no DB.
 - Dropped behaviours listed below.
 - Typecheck and lint pass (per-package, see above).
Known limits: Guest DB tests were not run. e2e-seed.ts and the _e2e spec are unchanged; they create plans via createPlan with mode/options, which makes group-loop plans, and typecheck passes. Not run against the stack.
What is left or risky:
DB TESTS NOT RUN. The merge seat must run `pnpm --filter @tonightly/api exec vitest run test/guests` (guest-rules.test.ts and guest-routes.test.ts).
Dropped task behaviours (main's rule wins):
 - Test removed: "a locked plan still takes in or out, a name and a new guest; the votes stay as its record (fixz)". Every decided plan took join, answer and name; now only an RSVP plan does (main). RSVP links still work.
 - Test removed: "simple mode: Maybe or Pass on another option keeps the pick (r-c2 #4)". Main clears the pick on anything other than In.
 - Test changed in "rename, a bad option and a locked plan": now main's version (answerGuestPlan on a locked plan gives 409 plan_closed) instead of the task's vote-on-locked check.
 - Also dropped with main's routes.ts (no old test name; behaviour only): a guest with a token could read a plan whose link was switched off (main: 404 for everyone); on a decided plan "out" kept the guest's votes as the record (main deletes the pick on "out"; only matters on RSVP plans, which have no votes); joins on approval-needed plans were held (main refuses 409 join_needs_approval).
 - Kept from this task: tests "a withdrawn option is not shown and a vote on it is refused (r-c2 #2)", "a party link code does not open the plan guest routes (r-c2 #3)", "an RSVP plan is locked from the start and a guest can join and answer it (fixz)".
 - Open major from .review/pguest-c3.md (shared rate-limit bucket for guests) is Nilay's decision, not touched.

## Founder said
nothing
