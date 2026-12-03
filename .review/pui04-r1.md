# Review: pui04, round 1

Draft. The code is read; the tests have not run yet. The `Tests:` line below is a placeholder until they have. Findings may still be added or changed.

Reviewed: `oracle/pui04` at db9943b against `main` (task start 761daea).

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/v2.css:417 The brief asks for a 3:1 control edge on the stepper buttons. The stepper pill is the 6% `--fill` on the sheet and its buttons have no edge of their own (same in packages/ui-native/src/v2/goodFor.tsx:98 and :116). The tests check the glyph against the fill instead (packages/ui-web/test/goodFor.test.tsx:346, packages/ui-native/test/goodFor.test.tsx:283). The hand-over says so. Fix: Nilay or the kit owner decides: accept the glyph as the control's 3:1 mark and change the brief's words, or give the stepper pill a 3:1 ring in both kits.
2. [minor] packages/ui-web/src/v2/buzz.tsx:37 The on-photo pill (`onPhoto`, also packages/ui-native/src/v2/buzz.tsx:47) is white text on the kit's glass tag. On a light photo it falls under 4.5:1. The test checks it over one dark colour only (packages/ui-web/test/buzzV2.test.tsx:350). It is the kit's existing glass tag, already used this way on photos, so the part does not add the weakness. Fix: say in the `onPhoto` prop note that the pill must sit on a scrim, and test the worst case the kit promises (the scrim colour), or darken the glass for all glass tags in a kit task.
3. [minor] packages/ui-web/src/v2/buzz.tsx:107 The buzz sheet always opens at the medium height (55% of the screen; packages/ui-native/src/v2/buzz.tsx:122 too). For hot and rising the footer "how it is counted" and "Done" sit below the fold on a phone. The close button stays in view and the sheet scrolls, so nothing is lost. Fix: add a `detent` prop that passes through to `Sheet`, or use `large` when there are more than two source rows.
4. [minor] packages/ui-web/src/v2/goodFor.tsx:29 A `groupSize` outside 2 to 20, or not a whole number, is clamped and rounded for display only (packages/ui-native/src/v2/goodFor.tsx:32 too). The chip can read "Groups of 20" while the screen still holds 50, and `onGroupSize` is not called, so the label and the screen's filter can differ. Only a wrong input from the screen gets here. Fix: say in the prop note that the screen must pass a whole number from 2 to 20, or show plain "Groups" when the number is not valid.
5. [minor] packages/ui-web/test/goodFor.test.tsx:220 No test for a `groupSize` that is not a whole number, not a number (NaN), or for `value` changing while the sheet is open; no link test with a leading control character or an upper-case `HTTPS://` (packages/ui-web/test/buzzV2.test.tsx:263; the same lists in the two `packages/ui-native/test` files). Fix: add these cases to both kits' tests.
Tests: fail
Verdict: minors only
