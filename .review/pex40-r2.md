# Review: pex40, round 2 (check of the Explore kit parts after the fix)

FIRST VERSION, FROM READING ONLY. The tests and the attacks have not run yet. This file is updated as they run.

Reviewed: `git diff f31c33a5 3b9fa2a` on `origin/oracle/pex40-fix1-mac`. The tip is 3b9fa2a.
Reviewer: a fresh session that did not write this code and did not review it before. Model fable, effort high. Report only; nothing fixed.

Short answer, so far: both majors of round 1 read as fixed. The fix brought one new major, which the check (chk2) found and I agree with: the kit hides "9 minutes from you" whenever personalisation is off, and the spec says that reason follows the location consent. A fix is needed for that one thing.

Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] packages/ui-web/src/explore/model.ts:58 and :74 (same bytes in ui-native) The filter hides `distance.minutes` ("9 minutes from you") when personalisation is off. The spec ties that reason to location, not to personalisation (part 4 rules, line 304; Ask 7, line 629). Fix: a separate location setting on `shownReasons`, the why line and the why sheet (off when left out) that alone decides `distance.minutes`; a shared screen still hides it; a test with Ask 7.
2. [minor] packages/ui-web/src/styles/kit.css:124 The scrolling chip row's 7px padding lies over what is next to the row, so a chip row above it on the web app's pages loses 2px of tap height. Fix: 4px for rows of normal chips and 7px only for rows of small chips, or a wider gap in the web app's toolbar; then measure.
3. [minor] packages/ui-web/src/explore/model.ts:83 (same in ui-native) `safeHref()` throws on a link that is not text, and the source line then fails to draw. Fix: no link unless `typeof href === "string"`.
4. [low] packages/ui-native/test/explore.test.tsx No test presses the native link, so the new catch on `openURL` is not tested. Fix: a test that presses the link with `openURL` made to fail.
5. [low] packages/ui-web/src/explore/model.ts:83 (same in ui-native) `safeHref()` passes http(s) addresses with no host (`https:///`). Fix: parse with `URL` and ask for a host.
6. [low] packages/ui-web/test/explore.test.tsx:131 (same in ui-native) The public list is tied to the spec only by a count of 19. Fix: a test that reads the spec's table.
Tests: not run yet
Verdict: fix needed

## Round 1, one by one

To be filled in after the attacks run.

## Tests

Not run yet.
