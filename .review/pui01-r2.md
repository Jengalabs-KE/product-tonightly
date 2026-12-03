# Review: pui01, round 2

Reviewed: `git diff a6f0b2af..2215d9bc` on `oracle/pui01` (fix round 1, part fix1). Report only; nothing was fixed.
Reviewer: a fresh session that did not write this code and is not the round 1 reviewer.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] packages/ui-native/src/v2/structure.tsx:135 The field is a fixed `height: 44`, but the kit's `Text` grows with the phone's text size. On iOS at "Larger Accessibility Sizes" from AX L up (font scale about 2.14), the one line is 22 × 2.14 ≈ 47 high and spills past the top and bottom of the pill. This is not new: the old 40 high field broke at the same size, and there the line also wrapped. Android tops out at a scale of 2.0 (22 × 2 = 44), so it still fits there. Found by reading the code and the kit's type tokens (`body-lg` 17 on 22); not run on a phone. Fix: `minHeight: 44` on the field instead of `height: 44`, so the pill grows with the text.
Tests: pass
Verdict: minors only

## Round 1 findings

- **Finding 1 (major): fixed.** The field is 44 high, the text button is 44 high, and the mic is a real 44 by 44 box with no `hitSlop`. How I checked: (a) I ran the shots script on a fresh web build. At 390, 360 and 320 wide, in light and dark, it measured field 350x44, 320x44 and 280x44, text button 294x44, 264x44 and 224x44, and mic 44x44 every time. (b) `v2.test.tsx` passes, and its new cases fail on the old code (see Tests).
- **Finding 2 (minor): fixed.** The line stays on one line and ends in "…" on narrow phones. How I checked: the same script run measured the line 22 high (one line of 22) at all three widths, inside the field and clear of the mic, "shortened with …" at 360 and 320. `today-360-light.png` shows "Ask Tilly: rooftop for 6 on Fri…".
- **Finding 4 (minor): fixed.** `NotFound.tsx:13` and `ErrorBoundary.tsx:33` say "Go to Today". Both still call `router.replace("/tonight")`. How I checked: I read the diff, and `components.test.tsx` passes. Its two new cases press each button, check `router.replace("/tonight")`, and check that no "Go to Tonight" button is left.
- Findings 3, 5, 6 and 7 were left on purpose. The fix makes none of them worse: the colours, the tokens and the two hand-run files are untouched.

## Tests

All run in this cloud container on the tip of `oracle/pui01` (2215d9bc), each in `timeout 900`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/mobile --filter=@tonightly/ui-native`: pass, `Tasks: 6 successful, 6 total`.
- `pnpm --filter @tonightly/ui-native exec vitest run test/v2.test.tsx`: `Test Files 1 passed (1)`, `Tests 273 passed (273)`.
- `pnpm --filter @tonightly/mobile exec vitest run src/shell/__tests__/components.test.tsx src/features/tonight/__tests__/askbar.test.tsx`: `Test Files 2 passed (2)`, `Tests 18 passed (18)`.
- **Do the new tests catch the old code?** I put back the old `structure.tsx` from a6f0b2af for a moment and ran `vitest run test/v2.test.tsx -t "v2 search field"`. Result: 4 failed, 2 passed. The field-height, mic-size, no-`hitSlop` and one-line cases failed. The two that passed (a tap calls `onPress` with no mic; the default line) test behaviour the old code already had. I then restored the file; `git status` was clean.
- Not run: lint, the full suite (the builder's pasted run: ui-native 674 passed, mobile 624 passed, 10 of 10 tasks), the database tests and the phone flows.

## The fix's own risks

- **Measured again at 390, 360 and 320 wide.** Pass. Numbers are above. Command: `pnpm --filter @tonightly/fixtures build`, `pnpm --filter @tonightly/mobile build:web`, then the script from `.handover/pui01-fix1.md` with `CHROMIUM_PATH=/opt/pw-browsers/chromium`, `PREVIEW_PORT=5188` and `SHOTS_OUT` in my scratch folder, so nothing in the repo changed. Exit 0. The one page notice (`Release build is missing EXPO_PUBLIC_PRIVACY_URL…`) is the app's own and was there before.
- **The other user (`today.tsx:132`) and the story (`stories.tsx:88`).** Pass. `TodayScreen` passes `onVoice`, which may be undefined. In the four snapshots where it is undefined, there is no mic and the right padding stays 12. In the four with a mic, the mic box takes the place of the right padding, so the icon sits 13 from the edge (it was 12). The default line "Ask Plansy" is kept, and a test checks it.
- **Larger text sizes.** Finding 1 above. It is minor because it starts at an iOS accessibility text size and was there before the fix.
- **Today's bar still opens `/ask` and `/ask?voice=1`, and the mic is named "Ask by voice".** Pass. `askbar.test.tsx` has not changed and passes (it is in the 18).
- **Both renamed buttons still reach `/tonight`.** Pass (finding 4 above).
- **The updated snapshots differ only by this change.** Pass. Exactly 8 snapshots changed: `SearchField-default` and `TodayScreen-default`, `-empty` and `-loading`, each in light and dark. A word diff shows only these changes: height 40 to 44, the padding and gap, min-height 40 to min-width 0 with min-height 44, the text's one-line classes with `flex-shrink: 1`, and the mic's 44 by 44 box.
- **The retaken `.shots/pui01/` match the code.** Pass. I compared my retaken shots pixel by pixel with the committed ones. Ten are identical, `today-360-*` included. On `plans-*` a 12 by 12 spot differs, with no pixel more than 16 of 255 off. That is noise, and the fix does not touch Plans.

## Did the fix stay in its lane

Yes. The changed files are `structure.tsx` (the `SearchField` function and its doc comment only), `v2.test.tsx` and its snapshot, `NotFound.tsx` and `ErrorBoundary.tsx` (one string each), `components.test.tsx`, `shots-pui01.mjs`, `.shots/pui01/**` and `.handover/pui01-fix1.md`. All are on the allowed list. Nothing extra changed: no other kit function, no `package.json` or lockfile, no workflow, no colour or token.

## Rules

- No secret, no personal data and no hard-coded machine path in the diff. The script keeps to ports 5180 to 5189 and stops only its own server.
- No GitHub Actions run or changed.
- No AI vendor named in code, comments, screens or commit messages. The one hit is the merge commit's subject, which quotes the assigned branch name; the brief says that is not a finding. Commits are by "Jenga Labs" and "jenga-cloud" with no AI credit line.
- `main` is untouched.
- UI rules for the bar: it uses only kit components and kit colours (`c.fill`, `c["text-muted"]`, `tokens.radius.pill`). Both tap targets are now at least 44 by 44, and both buttons have labels. Contrast has not changed (finding 3 from round 1 still stands, on purpose).

## Not checked

- Nothing ran on a real phone or an emulator. Sizes come from the web build. The text-size finding comes from reading the code.
- The web kit's own `SearchField` (`packages/ui-web`) is outside this part. The builder flagged it for a later row.
