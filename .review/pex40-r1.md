# Review: pex40, round 1 (check of the Explore kit parts)

IN PROGRESS. First push of findings; counts and verdict below are not final yet.

Reviewed: `git diff 608f8257 f31c33a5` on `origin/oracle/pex40-build-mac` (tip is still f31c33a5).
Reviewer: a fresh session, fable, high. Report only; nothing fixed.

Round: 1
Findings: 5
Blockers: 0
Majors: 1
1. [major] packages/ui-native/src/explore/model.ts:54 (same line in ui-web) The reason filter fails open. It trusts only the `personal` and `sensitive` flags on each reason and never looks at the code. The spec's reply (part 3) sends each reason as a code and a sentence only, so a reason such as `friends.going` or `taste.matches` passed straight from the reply is drawn on a shared screen and with personalisation off. `shared` left undefined counts as "not shared" and `personalised` left undefined counts as "on". Fix: work out "personal" from the code as well (`taste.*`, `friends.*`, `distance.minutes`), treat a reason with no code or an unknown code as personal, and make `shared` fail closed (required, or default true).
2. [minor] packages/ui-web/src/explore/ExploreParts.tsx:131 and packages/ui-native/src/explore/ExploreParts.tsx:133 The source link is used as given. No check that it is http or https. Fix: draw the link only for `http:` and `https:` in both kits.
3. [minor] packages/ui-native/src/explore/model.ts:17 The kind ids are the builder's own (`sights-culture`, `games-fun`). The spec's own request example uses `sights_and_culture` (Ask 5). Fix: use the spec's form, or have the spec name the ten ids.
4. [minor] packages/ui-native/test/explore.test.tsx:183 and packages/ui-web/test/explore.test.tsx:188 The 44 tests read words, not sizes. Details to follow.
5. [low] .handover/pex40-build.md:23 The hand-over says 17 stories. There are 21 (42 snapshots).
Tests: pass
Verdict: fix needed

## Tests run so far
- `pnpm --filter @tonightly/ui-native test`: pass. "Test Files  9 passed (9) / Tests  735 passed (735)" (hand-over: 735).
- `pnpm --filter @tonightly/ui-web test`: pass. "Test Files  8 passed (8) / Tests  682 passed (682)" (hand-over: 682).
- Typecheck and lint: not run yet.

## Ready for pui03, pex41 and pex42?
To follow.

## Not checked
To follow.
