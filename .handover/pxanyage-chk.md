# pxanyage-chk: the one check of task pxanyage

Status: finished
Ran as: opus, effort high.

## Result

0 blockers, 4 majors, 4 minors. Tests: fail. The report is `.review/pxanyage-chk.md`.

- Nobody is asked an age, and a missing age blocks nothing: met.
- "Said under 18" is its own value, and older unclear answers count as no answer: met.
- People who said they are under 18 are still shown or given 18+ places in some parts: **not met**. Main has the same gaps, so this change does not make them worse.
- The branch no longer merges cleanly. Three API files clash with pxclosed, and one of its tests needs one line changed.

## What changed

Two files only: the report and this hand-over. No product code. The merge with main (`ce15cfbc15dbe0c4f4889925a77819d54b07d83b`) stayed on this machine.

## Tests run

```
API, all 148 files        Tests  2 failed | 1920 passed | 10 expected fail (1932)
API modules, own settings advisory 39, consents 31, editorial 6, freshness 20, whatsapp offline 20 (9 skipped), whatsapp 82, ask 124, takes 143, seen 20: all passed
contracts                 Tests  363 passed (363)
huddle engine             Tests  273 passed (273)
fixtures                  Tests  37 passed (37)
ranking                   Tests  345 passed (345); database 137 passed (137)
notify                    Tests  278 passed (278); database 116 passed (116)
WhatsApp service          Tests  870 passed (870)
agents                    Tests  2380 passed (2380)
web                       Tests  2505 passed (2505)
web first screens         63 measured, 0 over 300.0 KB; biggest /me at 299.6 KB
phone                     Tests  1 failed | 2106 passed | 2 skipped (2109)
site                      pass 26, fail 0; store listing 73 passed (73)
SQL                       5693 checks, 1 failed; ranking 299, 2 failed; notify 27, 0 failed
```

One failure comes from this change (`plans-closed-place.test.ts`). The others fail the same on main; the report names each. Type checks pass in all 12 packages.

## Done when

1. The four points read and checked on the merge with main: **done**.
2. No age asked, and a missing age blocks nothing: **checked, met**.
3. Under-18 protection on web, phone, WhatsApp, Tilly and booking: **checked, not met** (majors 1 to 4).
4. The added rule on stored answers: **checked, met**, and the hand-over says so.
5. Tests of each changed package, all API module tests, type checks, first-screen check: **run**.
6. Sha of main given, report only, no steps to abuse anything: **done**.

## Known limits

- The web pages were read and tested, not opened by hand. No real phone.
- The ranking database tests ran with one trigger off in a throwaway database, because of a fault already on main.

## What is left

- The orchestrator decides: fix the four majors before landing, or land this and make them the next task. If it lands first, the switch's words promise more than the app does.
- Whoever lands it resolves the three clashes, keeping both sides, and changes the one test.

## Founder said

Nothing typed in this session.
