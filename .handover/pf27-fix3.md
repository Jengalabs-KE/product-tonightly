# pf27-fix3

Status: finished

Ran as: the model and effort the brief set (effort medium). The model is not named here: the rules keep AI tool names
out of pushed files.

Base: `claude/pf27-fix2-plan-moves-0ifsvi` at `5ef4ce797`. It already held all of current main (`c50e0578c`), so there
was nothing to merge. The round 3 check is copied to `.review/pf27-c2.md`.

## What changed
1. [major] A web account left at the name step.
   - The name step has a plain "Use another number" button (`SignIn.tsx`). It signs out, clears `resumed`, `isNew` and
     everything typed (number, code, name, terms box), and goes back to the phone step. It works with the API out of
     reach too.
   - Only pages that need an account go to the name step. `NameGate` moved from the consumer layout into
     `RequireSignIn`, so the pages that ask for an account are exactly the pages that send. Public pages stay open.
     `/me/privacy` still opens without a name.
2. [minor, findings 2 and 3] Web and phone: only our API's refusal ends the session: a 401, or code `bad_request`.
   Checked against the API: it answers 401 `session_ended`, or 400 `bad_request`. One addition to the suggested rule: a
   401 page that is not JSON (code `unavailable`, a proxy's page) keeps the session. The web already kept it; the bare
   rule would have lost that.

## Tests run (changed files and those beside them; not the full suite)
- web, `pf27fix`, `pf27`, `page-loading` and `sign-in` tests: `Test Files  4 passed (4)`, `Tests  60 passed (60)`
- web, `nav`, `account`, `lib`, `(guest)/_tests`, `(guest)/party`: `Test Files  30 passed (30)`, `Tests  386 passed (386)`
- mobile, `src/shell` (with `session.test.ts`, 24 tests): `Test Files  19 passed (19)`, `Tests  242 passed (242)`
- web `node scripts/first-screen-check.mjs`: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.2 KB.`
- Typecheck web and mobile: clean. Lint on the changed files: clean.
- With the old code put back, the new tests fail: web `5 failed | 26 passed (31)`, mobile `4 failed | 20 passed (24)`.
- Not run: a real browser, browser (e2e) tests, database tests, a real phone, GitHub Actions.

## Done when
The brief has no separate list. Its points:
- "Use another number" on the name step, with tests: done.
- Only pages that need an account go to the name step, with tests: done.
- Finding 2, and the phone (finding 3), in a few lines: done.
- `/plans/[id]` under 300 KB: done, 299.2 KB.
- Web and phone tests of what changed, and typecheck: done.

## Known limits
- "Use another number" is a full sign-out, so plans and saves still held in this browser are cleared, with no warning.
  Someone who mistyped their number after planning without an account loses them. The brief asked for `signOut()`.
- `/party/new` now sends a nameless account to the name step too, because it uses `RequireSignIn`. Before, it did not.
- Another service's 401 with a JSON body still ends the session.
- `/plans/[id]` has 0.8 KB left of its 300 KB (it was 298.6 KB, now 299.2 KB).
- Finding 4 of the check (a failed re-read replaces the plan list on the web) is not fixed: the brief said nothing else.

## Left
The last check round. `STATUS.md` was not edited, to leave it to the merge session.
