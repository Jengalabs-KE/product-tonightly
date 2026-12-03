Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the kit code from origin/oracle/pex40-fix1-mac at 3b9fa2a (the tip had not moved), with the copy as its own commit.
Added a third setting `locationOn` to `shownReasons`, `WhyLine` and `WhySheet` (same name in both kits). It alone decides `distance.minutes`.
Wrote the tests first and saw them fail (4 failed in ui-web), then fixed `model.ts` and the parts. Tests now pass.

Files changed:
- packages/ui-native/src/explore/model.ts, ExploreParts.tsx
- packages/ui-web/src/explore/model.ts, ExploreParts.tsx
- packages/ui-native/test/explore.test.tsx, packages/ui-web/test/explore.test.tsx
- (copied from 3b9fa2a, unchanged by the fix: exploreStories.tsx, tap.ts, both snapshot files, both index.ts, kit.css)
- .handover/pex40-fix2.md

Wiring files touched: both index.ts (+5 each) and kit.css (chip row rule, 3 added 1 removed), all from the copy commit only. No export line was added: the new constant LOCATION_REASON_CODE stays inside model.ts.

Tests run and result:
- ui-native test: pass. Test Files 9 passed (9), Tests 746 passed (746) (742 before the fix: 4 new)
- ui-web test: pass. Test Files 8 passed (8), Tests 693 passed (693) (689 before the fix: 4 new)
- ui-native typecheck (tsc --noEmit): pass, no output
- ui-web typecheck (tsc --noEmit): pass, no output
- ui-native lint (eslint .): pass, no output
- ui-web lint (eslint .): pass, no output
- Before the fix the 4 new tests failed in ui-web (ran only ui-web red; the native tests are the same text).

Self-check against the brief:
- Ask 7 (shared false, personalisation off, location on): "Open till 02:00" then "9 minutes from you" in both kits. Test: "Ask 7: ..." in both explore.test.tsx.
- Location off or left out hides it whatever personalisation says, forged values (1, "true", "yes", {}, null) included. Test: "the distance reason follows the location setting alone" in both kits.
- Shared screen, or `shared` left out, hides it with location on. Same test.
- Taste and friends reasons still need not shared and personalisation on. Location alone never shows them. Test: "the code decides what is personal" (now loops with locationOn: true).
- Why line and why sheet pass the setting through. Tests: "the why line hides the distance reason ..." and "the sheet shows the distance reason ..." in both kits.
- model.ts is byte for byte the same in both kits (`cmp` printed "same") and the prop name `locationOn` matches. The existing parity tests pass.
- Snapshots: none changed by the fix (git status showed only the six source and test files modified). No story draws a distance reason, so no story needed the setting.
- Sensitive reason never shown, even with distance code. A reason with no code or an unknown code stays personal and ignores `locationOn`. Both in the test.
- All six commands pass (counts above).
- `git diff --stat origin/oracle/pex40...HEAD` lists only files on the allowed list.
- Every commit carries the Part-Token line (checked before the push).

Known limits:
- A reason with code `distance.minutes` and `personal: true` is still decided by location alone (the code wins). The spec marks that reason personal and ties it to location, so I read this as right; say if you want the flag to also require personalisation.
- The app screens that call these parts must pass `locationOn` from the location consent; the kit does not read it itself.
- Findings 2 to 6 of the report are not touched, as the brief says.

What is left or risky: nothing for this part. Whoever builds the Explore screens must pass `locationOn`; if left out, the distance reason is hidden (fail closed).

## Founder said
nothing
