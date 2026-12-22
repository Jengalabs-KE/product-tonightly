# 23. Premium feel: smooth scrolling, motion and polish

Written 16 Dec 2026, from Nilay's request: "review the UI and make it buttery smooth, with animation and smooth scrolling like Claude Duet and other apps. It has to feel premium, expensive and smooth."

Tracker row: F23 in `plan/16-next-sprint-backlog.md`. Status: **not started**. Nothing paid is needed: every library named here is free and open source.

## The goal, in one line

Every scroll, tap, swipe and screen change in Plansy feels instant, physical and calm, on a mid-range Android phone as well as an iPhone, in light and dark.

## What "premium" means here (the bar we test against)

People call an app "smooth" or "expensive" when these things are true. Each one is something we can check.

1. **No dropped frames.** Scrolling and animations hold 60 frames a second on a mid-range Android, and 120 on a ProMotion iPhone. A frame has 16 ms (8 ms at 120 Hz). Animations never run on the JavaScript thread.
2. **Touch answers at once.** Every press shows a response within 100 ms: a slight scale or dim, and a light haptic where it confirms something.
3. **Motion follows the finger.** Sheets, cards and swipe decks track the finger exactly. Letting go carries on at the finger's speed, with no jump.
4. **Motion can be interrupted.** Tapping or grabbing something mid-animation takes over smoothly. Nothing has to finish before the next touch counts.
5. **Springs, not timers.** Movement uses springs with little or no bounce, so it settles naturally. Fixed-time curves stay for fades and colour only.
6. **Things keep their place.** A card that opens into a place page grows from where it was (shared-element move). Going back returns it there. The scroll position is kept.
7. **No layout jumps.** Images fade in over a blurred or coloured placeholder of the right size. Loading uses skeletons shaped like the real content, never spinners in the middle of a page.
8. **Restraint.** One idea moves at a time. Durations stay short (150 to 350 ms). Nothing loops or wobbles for decoration.
9. **Reduce Motion is respected.** With the phone's Reduce Motion on, moves become short fades, and nothing slides or zooms.
10. **Same feel on web.** The web app uses the same timings and springs, smooth scroll, and view transitions between pages.

Reference apps to study by eye before designing: Claude Duet (Nilay's reference; no public write-up found, so judge it on the device), Apple Maps and Music sheets, Airbnb listing to detail, Things 3, Arc Search, Linear mobile, Revolut. Record what each does for points 1 to 9 in the audit file.

## What we have today (checked 16 Dec 2026 on main)

- **No smooth-animation library on the phone.** `react-native-reanimated` and `react-native-gesture-handler` are not installed. Seven files use React Native's old `Animated` API, which runs on the JavaScript thread and drops frames when the app is busy.
- **Plain lists.** 34 files use `FlatList` or `ScrollView`. None uses a recycling list (`FlashList`). Long feeds (Today, Explore, Takes) will stutter on Android.
- **Haptics are thin.** Only one small helper (`packages/ui-native/src/v2/haptics.tsx`), used in two places.
- **Reduce Motion is ignored on the phone.** Only three web style files check it.
- **Motion tokens exist but are flat.** `packages/tokens/src/tokens.css` has durations and curves, but no spring values. "slow" and "celebrate" are the same 240 ms as "base", and nothing in the phone kit reads them.
- **No web motion layer.** No view transitions between pages and no shared timing library; about 14 web style files hand-write their own transitions.

## The work

Order: the audit first (step 1), then the foundation (2 to 4), then the screens (5 to 9), then the check (10). One branch per step, `oracle/tonightly-motion-<step>` (or `cloud/tonightly-motion-<step>`).

| # | Step | What is done | Model |
| --- | --- | --- | --- |
| M1 | **Audit** | Go through every screen on a real Android phone and an iPhone, in release builds, light and dark, with the frame-rate monitor on. For each screen, score points 1 to 9 above (pass, weak, fail), note dropped frames while scrolling, and list the fixes. Study the reference apps and write down what to copy. Output: `design/audit/2026-12-motion-audit.md`, with one row per finding and a severity, ranked. The `impeccable` skill's audit and animate modes can drive this pass. | Opus |
| M2 | **Motion system** | Spring and timing tokens in `packages/tokens` (for example `snappy`, `smooth`, `gentle` springs, and `press`, `fade`, `move` timings). Read by both kits. One `useReducedMotion` rule both kits follow. Short `design/MOTION.md`: which motion for which job, with do and don't. | Opus |
| M3 | **Phone foundation** | Add Reanimated 4, Gesture Handler, FlashList v2 and `expo-haptics` (all free, all work with Expo 58 and the new architecture). Move the seven old `Animated` files to Reanimated. A shared `Pressable` with press scale and haptic in `packages/ui-native`. Image loading with `expo-image`, blur-hash placeholders and fade-in. | Opus |
| M4 | **Web foundation** | View transitions between pages in Next 16, a small motion helper (CSS first; the `motion` library only where CSS cannot do it), one press style, smooth anchored scrolling, skeletons in `packages/ui-web`. Same timings as M2. | Sonnet |
| M5 | **Lists and scrolling** | Every long list on FlashList v2 with memoised rows. Headers that shrink and blur as you scroll (Today, Explore, place page). Scroll position kept when going back. Pull-to-refresh with a custom, calm indicator. | Opus |
| M6 | **Screen changes** | Native-stack moves everywhere. Card to place page and event page as a shared-element move. Bottom sheets (filters, Add to plan, Pitch) that follow the finger with snap points. Tab switches that keep each tab's scroll. | Opus |
| M7 | **Gestures** | Swipe deck for group decisions (F18) with physics, tilt and a clear match moment. Swipe actions on list rows. Long press menus with a lift and a haptic. All interruptible. | Opus |
| M8 | **Small moments** | Vote taps, pitch added, plan decided, booking confirmed: each gets one short, tasteful animation and a haptic. Number changes count up. Toasts and Undo slide and settle. Empty and error screens fade in, never pop. | Sonnet |
| M9 | **Loading and images** | Skeletons for every screen that loads, shaped like its content. No layout shift when data arrives. Images sized before they load. Prefetch the next row's images on Today and Explore. | Sonnet |
| M10 | **Check and review** | Re-run the M1 audit on the same phones. Every screen passes points 1 to 9, or has a written reason. Record frame-rate numbers before and after. Opus review until no blocker or major (repo rule 7). Short screen recordings for Nilay. | Opus |

## How to check (for every step)

- Test on **release builds** on real phones (a mid-range Android and an iPhone), not only the simulator or debug builds. Debug builds are slower and hide nothing useful.
- Turn on the frame-rate monitor and scroll each long list fast for 10 seconds. Note any frame drops.
- Turn on Reduce Motion and check each changed screen again.
- Light and dark mode both.
- Run only the tests your change touches (repo rule 11): `pnpm turbo run lint typecheck test --filter='...[origin/main]'`. Refresh snapshots only for screens you changed. No GitHub Actions.
- Previews on ports 5180 to 5189 only (repo rule 6).

## Done means

- The M10 audit shows every screen passing the ten points, with before and after frame-rate numbers.
- No animation in the phone app runs on the JavaScript thread.
- Every long list uses FlashList.
- Reduce Motion works across the app.
- Nilay has seen the recordings and says it feels premium.

## Risks and notes

- Reanimated and FlashList need the new architecture. Expo 58 and React Native 0.88 already run it, so this should be a small step; confirm in M3.
- Shared-element moves are the hardest part on Android. If one looks broken on Android, ship a fade there and keep the move on iOS.
- Too much motion looks cheap. Every animation must earn its place in `design/MOTION.md`.
- This touches most screens. Run it after the Explore v3 and Takes screens land, or the two will clash in the same files.

## Sources

- Reanimated performance guide: https://docs.swmansion.com/react-native-reanimated/docs/guides/performance
- FlashList v2 (Shopify engineering): https://shopify.engineering/flashlist-v2
- Apple, Designing Fluid Interfaces (WWDC 2018) and Animate with springs (WWDC 2023): https://developer.apple.com/wwdc23/10158
- Building fluid interfaces (summary of the 2018 talk, with code): https://medium.com/@nathangitter/building-fluid-interfaces-ios-swift-9732bb934bf5
