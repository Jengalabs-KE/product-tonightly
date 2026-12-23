# pt4-merge: pt4 onto the stack of 24 December

Status: finished. Three checks are not green; all three also happen on the stack without this merge (below).
Ran as: model sonnet, effort medium (as the brief set).
Branch: `claude/pt4-merge-conflict-c1dn8n` (the branch this session was given).
Merge commit: `8e7f619f3` (`origin/oracle/pt4-land` into `origin/oracle/stack-1224a`).
The full suite of the repository was not run, by rule. The tests run are the ones the brief names: every package pt4 touches.

## What changed

- `apps/api/src/app.ts`: both kept. The bigger body limit for `/feedback` (pt5), then the venue guard on every answer (pt4).
- `apps/web/src/consumer/plan/Decided.tsx`: the stack's one booking link to the booking page stays. pt4's test note shows for a real place, and that link is hidden while the plan is only locked. pt4's older "message or call the venue" block on this card is gone, because the stack had already removed it. A booking already made still shows "See the booking".
- `STATUS.md`: a third clash, not named in the brief. Both sets of notes kept.
- `apps/web/src/consumer/plan/_tests/made-up-venue.test.tsx` (pt4's test): it now expects the stack's words, "Book the table", and also checks that a real place does not show them.

## Did any behaviour change beyond keeping both

One thing follows from putting the two together: "Book the table" (new on the stack) is hidden at a real place in the test, as pt4 does with its own booking link. Nothing else.

## Tests run

```
API            Test Files  1 failed | 152 passed (153)    Tests  1 failed | 2053 passed | 10 expected fail (2064)
contracts      Test Files  26 passed (26)                 Tests  359 passed (359)
notify         Test Files  15 passed (15)                 Tests  278 passed (278)
notify (db)    Test Files  8 passed (8)                   Tests  116 passed (116)
whatsapp       Test Files  29 passed (29)                 Tests  870 passed (870)
web            Test Files  165 passed (165)               Tests  2580 passed (2580)
web first screens   63 measured, 1 over 300.0 KB; biggest /me at 300.1 KB
mobile         Test Files  2 failed | 140 passed (142)    Tests  2 failed | 2163 passed | 2 skipped (2167)
infra/staging/test-staging.sh   167 ok, 0 FAIL
Type checks: API, web, mobile, contracts, notify, whatsapp   no errors
Lint: the same six packages                                   no errors
```

## Not green

1. API, `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": fails every time (3 of 3) with "This Plan is decided or closed". Same failure on the stack without this merge. It may depend on the clock; not looked into.
2. Web first screen: `/me` is 300.1 KB against 300.0 KB. The stack without this merge measures the same 300.1 KB.
3. Mobile, `screens.test.tsx`, "Ask (answer)" snapshot: fails on the stack without this merge with the same differing lines. The snapshot was not updated.

The other mobile failure (`afterSaveMount.test.tsx`, the save toast) passed when run again with only `screens.test.tsx`. It looks like it fails only under load.

## Done when (the task's lines)

- Started from the stack and merged pt4-land as one commit: yes.
- Clash files keep both sides: yes.
- Tests of the clash files and neighbours, and all tests of each package pt4 touches: run; not all green (above).
- Type checks: yes.
- Web first-screen check: run; `/me` over by 0.1 KB, as on the stack.
- This hand-over, saying whether behaviour changed: yes.

## Known limits

- From reading the code, not tried: at a real place in the test, opening the booking page by its address still shows the form, now with the stack's "Copy the message". The number and WhatsApp are blank and the server refuses to save. pt4 already listed the form as a limit.
- `services/whatsapp` does not build (`TS6059`, `src/people/cli.ts` imports from `evals/`). That import is on the stack without this merge. Its tests and type check pass.
- `scripts/db-start.sh` fails on this machine's Docker (the known blank-line check). The network was made by hand; the script is unchanged.
- The browser end-to-end tests were not run.

## What is left

- Fix or accept the three checks that are not green, on the stack.
- The merge session's own tests, then landing.

## Founder said

Nothing.
