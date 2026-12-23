# pxwajoin-chk hand-over

Status: finished
Model and effort: opus, high

Checked `whatsapp-join-headers-u10kri` at `8c244bdef`, merged locally with `origin/main` at `615c97d73`. The merge was not pushed.

Result: **ready to land.** 0 blockers, 1 major, 5 minors. The major is old, not from the branch, and does not hold it up. Full report: `.review/pxwajoin-r1.md`.

## What changed

Only two files: this one and `.review/pxwajoin-r1.md`. No code.

## Tests run

- whatsapp, three runs: `Tests  2 failed | 76 passed (78)`, `Tests  1 failed | 77 passed (78)`, `Tests  1 failed | 77 passed (78)`
- whatsapp offline: `Tests  29 passed (29)`
- ask: `Tests  117 passed (117)`
- takes: `Tests  143 passed (143)`
- seen: `Tests  20 passed (20)`
- advisory: `Tests  39 passed (39)`
- consents: `Tests  31 passed (31)`
- editorial: `Tests  6 passed (6)`
- freshness: `Tests  20 passed (20)`
- API plans, three parts: `Tests  169 passed (169)`, `Tests  193 passed (193)`, `Tests  139 passed (139)`
- API guests and auth, two parts: `Tests  118 passed (118)`, `Tests  151 passed (151)`
- Web guest pages: `Tests  390 passed (390)`. Web plans: `Tests  590 passed (590)`
- Phone plans: `Tests  158 passed | 2 skipped (160)`
- Type checks of API, web and phone: clean.

## Done when

- A WhatsApp join works: yes.
- The rules of `4ea9f21b8` hold on web, app and WhatsApp: yes.
- All API module tests with their own settings: run. All pass but the two old WhatsApp tests.
- API plans, guest and auth tests, and type checks: run, all pass.
- The sha of `main` merged: `615c97d73`. Most API runs were on `b162f8a29`; the commit between them changes only the two UI packages.
- What still fails there: `webhook.test.ts` "stores each event once, sealed" (every whole run) and `order-and-crash.test.ts` "keeps the delivery and cost rows" (some runs). Both failed before `4ea9f21b8` too. The causes are found, and both are in the tests.
- Report only, with the counts at the top: yes.

## Known limits

- Not tried with a real WhatsApp message, a real browser or a real phone.
- The other API test folders and the full tests of other packages were not run.

## What is left

- Land the branch.
- A small job for the old major: someone invited from a crew who sends JOIN is told they are in, but is not counted.
- A small job for the two old tests and the two reply texts. The fixes are in the report.
