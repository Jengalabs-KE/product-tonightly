# pxpriv2-chk2: check of the repair, round 2

Status: finished
Ran as: the model named in the brief, effort as set for the session (the brief asked for high). No helpers, no sub-sessions.
Reviewed: `e168b5554` against `ec1d5e675` and `origin/main` `d9959bbac`. Made-up data only, on local throwaway databases.

## Result

Report: `.review/pxpriv2-r2.md`. Blockers 0, majors 0, minors 4 (2 minor, 2 low). May it land: **yes**.

## What changed

Two files: the report and this hand-over. No code, no test and no migration was changed. The ready rows for docs/OPEN-ITEMS.md are in the report; that file itself was not edited.

## Tests run

| What | Count |
| --- | --- |
| all SQL tests | `files 81 ok 6051 notok 0` |
| the new SQL test in it | 90 of 90 |
| `supabase/scripts/concurrency-check.sh` | 14 of 14 ok, `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| apps/api, three groups | `Tests 158 passed (158)`, `Tests 25 passed (25)`, `Tests 70 passed (70)` |
| apps/admin, with the database | `Tests 80 passed (80)` |
| my own comparison, 13 rounds | 14,100 event entries, 5,200 claims, 5,720 requests, 0 differences |
| rules broken one at a time | the new test turns red for 28 of 34; the other six are finding 2 |

## Done when

- Each finding of round 1 by its own trigger: yes. All closed; #8 rests on the hand-over's figures for its own case.
- Every kind and state, one second either side, against my own rule: yes.
- Every way to close a request, and opened again: yes.
- Rights, two runs at once, a visitor's wait, from zero and over a filled database: yes.
- New tests red without their change, older ones none weaker: yes, but for the six rules in finding 2.
- The report is pushed and no test runs any more: yes. The databases and the container service I started are stopped.

## Known limits

- Not run: the takedown drill, the rest of the API, WhatsApp, website, console and agents' tests, types and lint.
- `turbo run build` does not start on this machine; the shared packages were built with `pnpm -r run build` instead.
- This branch's name was given by the session and has a word that repo rule 8 forbids. Rename it when it lands.

## Left

- The four rows, for the orchestrator to add. Finding 1 before a page for these entries is built.
