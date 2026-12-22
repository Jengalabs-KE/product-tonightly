# pft-rev: hand-over

Status: finished

22 Dec 2026. Independent review, round 1, of `origin/claude/premium-feel-scores-doc-8pbwxp` (4f2971da) against `origin/main` (8bc1b019). Ran as: the model set in the brief, effort high. (Model names are left out of committed files, rule 8; the model is given in the session's reply.) No helpers were started.

## Result

Not clean: 0 blockers, 1 major, 6 minors. Full report: `.review/pft-r1.md`.

The major: on the web app, Reduce Motion switches all CSS motion off (`packages/ui-web/src/styles/kit.css:21`, older code), so there is no 150 ms fade. The new rule and `design/MOTION.md` promise one. Nothing unsafe happens. One sentence in MOTION.md closes it; or group W1 changes `kit.css`.

## What changed

- `.review/pft-r1.md`: the report.
- `.handover/pft-rev.md`: this file.
- No product code changed. Nothing was fixed, as asked.

## Tests run

On a clean copy of the reviewed branch:

```
packages/tokens      Test Files  3 passed (3)      Tests  21 passed (21)       typecheck 0
packages/ui-web      Test Files  15 passed (15)    Tests  1303 passed (1303)   typecheck 0
packages/ui-native   Test Files  16 passed (16)    Tests  1276 passed (1276)   typecheck 0
```

## Done when, line by line

- **Spring times and `linear()` curves match, 350 ms or less:** yes for the web values, checked by a separate calculation. Phone springs run on past 350 ms for the last 1% (finding 4).
- **Reduce Motion gives a 150 ms fade:** yes in the variables, old names included, and in the phone kit. No on the real web app (finding 1).
- **No old name lost or changed by accident:** yes. Only `slow` and `celebrate` changed, on purpose. One reader: the guest page's moon.
- **Generated files match the build:** yes, no difference after running it.
- **A browser without `linear()` is not left broken:** yes. The `element.animate` error is not reachable today (finding 3).
- **MOTION.md says nothing the code does not do:** no (findings 1, 2, 4, 5 and 6).
- **Tests and typecheck run:** yes, all pass.
- **Report written:** yes.

## Known limits

- A browser without `linear()` was imitated with a made-up curve name, not run for real.
- Not run: the `apps/web`, `apps/mobile` and `apps/admin` tests, lint, a real phone. The brief did not ask for them.
- The reviewed branch and this one have names that break decision 146. Both were assigned. Rename when landing.

## What is left

Fix finding 1, and best also 2, 5 and 6 (all in `design/MOTION.md`). Then a short check.
