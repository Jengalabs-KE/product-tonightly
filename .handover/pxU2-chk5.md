# pxU2-chk5

Status: finished
Ran as: model opus, effort high. No helpers.

A check of pxU2-fix4 (`c86b3b608`) alone. Report only. The report is `.review/pxU2-r5.md`.

## The answer

May it land: **no**. The six majors of round 4 are closed. One new major came with the change (safety; page and severity are in the report, the detail is with the owner). Two older tests are red by day. Both repairs are small.

## What changed

Two files: `.review/pxU2-r5.md` and this one. No code, no test, no row in `docs/OPEN-ITEMS.md`. Ready rows are in the report.

## Tests run

At `c86b3b608`:

```
apps/mobile, night, plan, ui and the shell:  Test Files 1 failed | 82 passed (83)     Tests 2 failed | 1868 passed | 2 skipped (1872)
apps/mobile, all other features:             Test Files 132 passed (132)              Tests 1898 passed (1898)
packages/ui-native:                          Test Files 35 passed (35)                Tests 1443 passed (1443)
joined with main, tests/unit:                Test Files 19 passed (19)                Tests 172 passed (172)
types (apps/mobile, packages/ui-native) and lint (ui, night, shell): exit 0
aim.mjs --touch: 320 touches: 0 open something else; 20 points were out of sight; 10 came too late to count; 0 failed
my look:    {"presses":1322606,"moves":1704,"scenes":300,"failed":0} and {"presses":2053563,"moves":2506,"scenes":360,"failed":0}
my touches: {"taps":432,"wrong":0,...,"failed":0} and {"taps":219,"wrong":0,...,"failed":0}
double taps: {"taps":138,"wrong":0,"answered":125,...,"failed":0,"gone":13,"phone":27}
```

The 2 failed are the two tests that depend on the hour (report, minor 4).

## Done when

- The report is pushed: yes.
- No test runs any more: yes. Every run has ended.

## Known limits

- Browser build only. No real phone, no screen reader, no real server.
- My own browser tool is not in the repository. It had faults of its own at first. They were mended, and the part they touched ran again.
- The rest stands under "Not checked" in the report.

## What is left

1. Mend major 1 in `apps/mobile/src/ui/Steady.tsx`, with a test. The owner has the detail.
2. Mend the two tests in `takes.test.tsx`.
3. Put the ready rows into `docs/OPEN-ITEMS.md`.
4. Check those two repairs alone, then land. Keep both first sections at the top of `STATUS.md`.
