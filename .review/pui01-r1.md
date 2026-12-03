# Review: pui01, round 1 (first notes, not final)

Reviewed: `git diff 2de7710a...origin/oracle/pui01` (tip c340162).
This is the first push. Tests are not run yet, so the `Tests:` line below says `fail` until they are.

Round: 1
Findings: 4
Blockers: 0
Majors: 1
1. [major] packages/ui-native/src/v2/structure.tsx:130 (used at apps/mobile/src/features/tonight/AskBar.tsx:13) The Tilly bar on Today is under the "at least 44 by 44" rule: the field is 40 high, the mic is 18 by 18 on web and 34 by 34 on a phone. On main the same bar was 44 high with a 42 mic, so this change makes Today's main control smaller. Fix: in the kit's `SearchField`, make the field 44 high and give the mic a 44 by 44 box. This needs the kit, which the build could not touch.
2. [minor] apps/mobile/src/shell/NotFound.tsx:13 and apps/mobile/src/shell/ErrorBoundary.tsx:33 Two buttons still say "Go to Tonight"; the tab is now Today. Both still open the right screen. The hand-over lists only the second. Fix: "Go to Today" in both, and in `components.test.tsx:46`.
3. [minor] apps/mobile/src/shell/dev/walk.mjs:121, apps/mobile/src/features/plan/e2e/maestro/f04-group-plan.yaml:15, apps/mobile/README.md:109 Hand-run scripts and the README still use the old tab names. `walk.mjs:121` waits for a tab called "Tonight" and will time out. No gate runs these. Fix: use the new labels.
4. [low] apps/mobile/src/features/tonight/AskBar.tsx:13 No sparkle on the Tilly bar. The prototype's field has none either and no rule asks for one. No fix in this row.
Tests: fail
Verdict: fix needed
