# pf21-rev hand-over

Status: finished

Run as: the model and effort set in the brief (effort high). No sub-sessions or helpers.

Independent review of pf21 (`product-tonightly-build-bc2qbx` at `a939ad51`) on a local merge with main at `f6f4f8dc`. The merge was not pushed.

## Result

No blockers, 2 majors, 7 minors. Verdict: changes needed. Full report: `.review/pf21-r1.md`.

1. Major: the store build does not ignore `EXPO_PUBLIC_U1=fixtures`, though the store document promises it ignores every made-up-data switch.
2. Major: Today always says its trend counts come from "public mentions" too, even when there are none.

## What changed

Only `.review/pf21-r1.md` and this file. No code was changed.

## Tests run

- contracts: `Test Files  20 passed (20)` / `Tests  295 passed (295)`
- web: `Test Files  98 passed (98)` / `Tests  1721 passed (1721)`
- phone, in two halves: `Test Files  53 passed (53)` / `Tests  715 passed (715)` and `Test Files  53 passed (53)` / `Tests  1041 passed | 2 skipped (1043)`
- API on a local database, three files: `Test Files  3 passed (3)` / `Tests  26 passed (26)`
- First-screen check: `Budget kept.`
- Typecheck and lint clean for contracts, web, phone and API.

## Done when

- Review on a local merge that holds pf26: done. Main already had pf26.
- States and counts without real data, source and date: checked. Findings 2, 5, 6, 7, 8.
- Made-up data with the switch off, on web and phone, and in a normal build: checked, with a real export opened in a browser. Findings 1 and 3.
- The `trends` field with old apps and old API, and database grants: checked. No finding.
- Nairobi time: checked. Finding 8 only.
- Web first-screen size: checked, within the limit.
- `.review/pf21-r1.md` written: done.

## Known limits

- The full API suite was not run, only the files this work touches and the trending job.
- Nothing was run on a real phone or simulator.
- Finding 6 is from reading the code, not from a run.

## What is left

- Fix findings 1 and 2, then a check round.
- When landing, `packages/contracts/package.json` conflicts. Keep both sides (finding 9).
