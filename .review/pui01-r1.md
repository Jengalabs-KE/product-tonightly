# Review: pui01, round 1

Reviewed: `git diff 2de7710a...origin/oracle/pui01` (tip c340162). Report only; nothing was fixed.

Round: 1
Findings: 7
Blockers: 0
Majors: 1
1. [major] packages/ui-native/src/v2/structure.tsx:130 (used at apps/mobile/src/features/tonight/AskBar.tsx:13) The Tilly bar on Today breaks the "every tap target at least 44 by 44" rule. Measured in the browser: the field is 40 high and the mic is 18 by 18. On a phone the mic's touch margin makes it 34 by 34. On main the same bar had a 44 high field and a 42 mic, so this change makes Today's main control smaller. Fix: in the kit's `SearchField`, make the field 44 high and give the mic a real 44 by 44 box (a touch margin does nothing on web). The build could not touch the kit, so the fix round needs `structure.tsx` added to its file list.
2. [minor] packages/ui-native/src/v2/structure.tsx:133 (used at apps/mobile/src/features/tonight/AskBar.tsx:5) On a 360 wide phone, the usual Android width, the line "Ask Tilly: rooftop for 6 on Friday…" wraps to two lines. The text is then 44 high inside the 40 high field and touches its top and bottom. The same at 320. It fits at 390, the only width the screenshots cover. Fix: in the kit's `SearchField`, keep the text to one line and let it shrink (`lines={1}`, `flexShrink: 1`).
3. [minor] packages/ui-native/src/v2/structure.tsx:133 The Tilly bar's grey line on its fill, over the old light page colour, is about 4.49 to 1. The rule is 4.5 to 1. Dark is 5.76 to 1. The hand-over says this row adds no colour pair; it does put the v2 pair on the old page. Fix: a slightly darker `text-muted` on fills in the kit, or correct the hand-over and accept it.
4. [minor] apps/mobile/src/shell/NotFound.tsx:13 and apps/mobile/src/shell/ErrorBoundary.tsx:33 Two buttons still say "Go to Tonight"; the tab is now Today. Both still open the right screen, so no main path breaks. The hand-over lists only the second. Fix: "Go to Today" in both, and in `components.test.tsx:46`.
5. [minor] apps/mobile/src/shell/dev/walk.mjs:121, apps/mobile/src/features/plan/e2e/maestro/f04-group-plan.yaml:15, apps/mobile/README.md:109 Hand-run scripts and the README still use the old tab names. `walk.mjs:121` waits for a tab called "Tonight" and will time out. The plan feature's own copy of the f04 flow still taps "Plan"; the hand-over does not list it. No gate runs these and no rule is broken. Fix: use the new labels.
6. [low] apps/mobile/src/features/tonight/__tests__/askbar.test.tsx:51 The "kit tokens only" rule has a test for `AskBar.tsx` only. For `tabs.ts`, `TabsLayout.tsx` and `RootLayout.tsx` it was checked by a hand-run search. I read all three and found no hex colour, px font size or px radius. Fix: run the same source check over the three shell files.
7. [low] apps/mobile/src/features/tonight/AskBar.tsx:13 No sparkle on the Tilly bar. The prototype's field has none either, and no rule asks for one ("Jacaranda only for Tilly" limits where the colour goes; it does not demand it here). No fix in this row.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

Yes, all three.
- The build brief has a definition of done with a test per case.
- `.handover/pui01-shell.md` has the full lint, typecheck and test run of the mobile package: 41 files, 622 tests, 7 of 7 tasks. It pastes the count lines and says lint and typecheck printed nothing.
- The self-check against the brief is there, point by point, with nine known limits.

## What I ran

In this cloud container, on the tip of `oracle/pui01`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/mobile`: pass, 5 of 5 tasks.
- `pnpm --filter @tonightly/mobile exec vitest run` on the five named files (`components.test.tsx`, `tabs.test.ts`, `tabsLayout.test.tsx`, `shell-walk.test.tsx`, `askbar.test.tsx`): 5 files, 42 tests, all pass, 23 seconds.
- Not run: lint, the full suite, the database tests, the phone flows (all still tagged `pending`).
- One extra check, not a test: I built the web app and opened it in a browser with the test fakes, on port 5188. My script stayed outside the repo. Results are below.

## The task's own checks

- **`/tonight` links.** Pass. A direct load of `/tonight`, `/explore`, `/plans`, `/activity` and `/me` draws the right screen and marks the right tab. `/` lands on `/tonight` with Today chosen. The route files keep their names, so `Gate`, `links.ts`, `NotFound`, `ErrorBoundary` and `StubScreen` still reach `/tonight`. The map `today` to `tonight` is one object, read both ways.
- **Dark and light with two theme providers.** Pass. Both follow the phone, and the app has no theme switch of its own, so they cannot disagree. All ten screenshots are readable. The tab labels on the glass bar over the old page colour are 17 to 1 in light and 15 to 1 in dark; the chosen tab is 6.4 and 6.6 to 1. The one near miss is finding 3.
- **The bar under the screens.** Pass. One bar, nothing doubled. Plans' two party buttons and Explore's "Search with filters" button sit clear above it. The bottom gap is the safe area when that is larger than 25, and a test checks 34 and 0. The Tilly bar opens `/ask` and the mic opens `/ask?voice=1`; the bar is not shown on Ask.
- **Old tab names outside the file list.** Findings 4 and 5. None breaks a main path or a promised rule.
- **Tilly bar tap sizes and the sparkle.** Finding 1 (major) and finding 7 (low).
- **The phone flow files.** Pass. `f01` and `f02` look for "Ask Tilly.*", which matches the bar's text and label. `f04`, `f05` and `f08` tap "Plans". `f03` ("Explore") and `f09` ("Me") needed no change. No flow taps "Tonight".
- **`.shots/pui01/` against `design/prototype-v2/shots/`.** The bar matches the prototype: glass capsule, five labels in order, chosen tab in the accent colour. The differences the hand-over lists are right: the bar does not float over the feed, no Plans dot, no Me photo, and the screens above it are still the old kit. Those belong to the screen rows.

## Rules

- Only files in the build's list changed. No `package.json`, lockfile, workflow or `packages/ui-native` change. `main` is untouched.
- No secret, no personal data (made-up fixture names only), no hard-coded machine path. The screenshot script uses port 5187 and stops only its own server.
- No AI vendor named in code, comments or screens. The merge commit's subject quotes the assigned branch name; the brief says that is not a finding.

## Why finding 1 is a major

The 44 by 44 rule is one of the four rules promised for every row, and Today's main control does not keep it on any phone, every time the screen opens. It is also a step back from main. The field alone (40 high, 300 wide) would be a minor. The mic at 18 by 18 on web is what makes it a major.

Findings 1, 2 and 3 are all in the kit's `SearchField`. The build was told to use it as it is and not to touch the kit, and it named the tap sizes as a known limit. So the builder followed the brief; the fix needs a decision to let a fix round change that one kit function.

## Not checked

- Nothing ran on a real phone or an emulator. Sizes and colours come from the web build and from reading the code.
- Haptics on the tab bar do nothing until `HapticsProvider` is mounted (a known limit in the hand-over; it needs a new package).
