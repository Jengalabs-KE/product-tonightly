# @tonightly/ui-native

Plansy's design system for React Native (iOS and Android through Expo). Built from `brand/tokens.json`, `brand/BRAND.md` and the clickable prototype in `design/prototype/`. Workstream B10.

It is in the pnpm workspace and reads `brand/tokens.json` directly. TODO: move onto `@tonightly/tokens` (the kit also needs its `extra.json` colours, so it is not a straight swap). It ships TypeScript source (`src/index.ts`); Metro and Expo compile it, so there is no build step.

## Use it

```tsx
import { useFonts } from "expo-font";
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans";
import { ThemeProvider, PlanCard, HuddleVote } from "@tonightly/ui-native";

export default function Root() {
  const [loaded] = useFonts({ BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!loaded) return null;
  return <ThemeProvider theme="system">{/* app */}</ThemeProvider>;
}
```

- Peer dependencies: `react` 19, `react-native` 0.79+, `react-native-svg` 15, `phosphor-react-native` 3. The B01 mobile app already has the first three; add `phosphor-react-native`.
- Theme: `ThemeProvider theme="light" | "dark" | "system"` ("system" follows the phone). `useTheme()` gives `colors`, `space`, `radius`, fonts and `reduceMotion`.
- Fonts: one family name per weight (Android needs it). The default map matches `@expo-google-fonts`. Pass `fonts="system"` for the platform font, or your own `FontMap`.
- Same component names and props as `@tonightly/ui-web`, with `onPress` instead of `onClick`.

## What is in it

| Group | Components |
| --- | --- |
| Foundations | `Text` (type scale), `Icon` (Phosphor + custom Huddle, Pitch, Stamp, Tilly), `GradientFill` (moon, night), `Mark`, `Wordmark`, `AppIcon`, `Illustration` (9 scenes), `CrewArt` |
| Actions | `Button` (primary, glow, secondary, ghost, dark, white, whatsapp, danger; lg, sm, xs; loading), `IconButton`, `Chip`, `ChipRow`, `Toggle` |
| Inputs | `TextField`, `AskBar`, `TimeRangeSlider` (two handles + crew availability) |
| Labels | `Badge` (Live pulses), `TrustLabel` (Verified, Found, Unconfirmed, Claimed, Not claimed, Verified visit), `CredentialMark`, `Freshness`, `SourceLine`, `Notice`, `Stamp`, `Countdown`, `PitchCounter` |
| People | `Avatar`, `AvatarStack`, `TillyAvatar`, `TillyBubble`, `MyBubble` |
| Cards | `Card`, `PlaceCard`, `EventCard`, `TakeCard` (with `Stars`), `PlanCard` |
| Decide | `HuddleVote` (bounce on select), `SwipeCard` (pan gesture), `RoundVoteButtons`, `TrackerSteps` |
| Structure | `TabBar` (the 5 main tabs; usable as expo-router's `tabBar`), `SegmentedControl`, `Sheet` (Modal) |
| States | `EmptyState`, `ErrorState` (brand copy from `BRAND.md`) |
| Gallery | `Gallery`, `StoryFrame`, `stories` |

## Gallery

- **On a phone:** mount `<Gallery />` on a dev-only screen in the app (for example `app/(dev)/kit.tsx`). Every story shows in light and dark. Turn up the text size and VoiceOver or TalkBack there; that is the real check.
- **In a browser:** `pnpm gallery:serve` builds a react-native-web preview on http://127.0.0.1:5183. `pnpm gallery:shots` writes one screenshot per story to `gallery/shots/`.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm test` | Contrast checks, snapshots (every story in light and dark), accessibility and behaviour tests, token drift check. |
| `pnpm tokens` | Regenerates `src/tokens/generated.ts` after `brand/tokens.json` or `src/tokens/extra.json` changes. |
| `pnpm contrast` | Writes `CONTRAST.md`. |
| `pnpm gallery:serve` / `gallery:shots` | Browser preview on port 5183 / screenshots. |
| `pnpm typecheck` | TypeScript. |

## Accessibility

- **Contrast:** every colour pair the components draw is listed in `src/a11y/pairs.ts` and checked against AA in both themes (168 checks, all pass; `CONTRAST.md`).
- **Labels and roles:** React Native `role` and `aria-*` props throughout (button, switch, radio, tab, slider, dialog, timer, alert). A test fails on any control without a name and on any SVG not hidden from screen readers.
- **Screen-reader actions:** the swipe card offers In, Maybe and Pass as actions; each time-range handle is a slider that moves 15 minutes per swipe and reads "7:30pm".
- **Text scaling:** text follows the phone's setting, capped at 1.3× for display sizes and 2× for body so headlines still fit.
- **Tap targets:** primary buttons 52px; controls 40px or more; small buttons, chips and icon buttons get `hitSlop` to 44px.
- **Motion:** the vote bounce, Live pulse and sheet slide turn off when Reduce Motion is on.

## Status

Done (29 Nov 2026):

- Every component in the B10 scope, with a gallery story in light and dark, 64 snapshots, 348 tests passing, AA contrast on every pair.
- Gallery screenshots in `gallery/shots/` (browser preview) for the founder's taste review.

Assumptions and choices made without asking:

1. **Versions** follow the B01 skeleton branch: React 19.3, React Native 0.88, react-native-svg 15.16, react-native-web 0.21. Phosphor icons come from `phosphor-react-native` (MIT, free).
2. **Tests run through react-native-web in jsdom** (Vitest, like the B01 mobile app), not the React Native Jest preset. Snapshots are of the rendered tree as Expo's web build would draw it. `test/stubs/assets-registry.js` stands in for one image-asset module react-native-svg's web build imports; `gallery/rn-web-shim.js` does the same for the browser preview. Neither ships.
3. **Not yet run on a simulator or device** (no Mac or emulator in this cloud session). Gestures (swipe, slider drag), `Modal`, `hitSlop` and `boxShadow` need the Mac check in B12. `boxShadow` needs React Native 0.76+ (new architecture).
4. **Gradients** are drawn with react-native-svg (`GradientFill`), not `experimental_backgroundImage`, so they work on every supported version.
5. **Shared files are copies.** `src/art/svg.ts`, `src/icons/custom.ts`, `src/lib/format.ts`, `src/lib/copy.ts`, `src/a11y/*`, `src/tokens/extra.json` and `extra.ts` are byte-for-byte the same as in `packages/ui-web`. Move them into a shared package after the merge train; until then change both.
6. **Two colours differ from the prototype** because they failed AA (WhatsApp green `#1D8248`; error badge text `#BE2836`). See `src/tokens/extra.json`; proposed for `brand/tokens.json`.
7. **Custom icons** (Huddle, Pitch, Stamp, Tilly) are first drafts on the Phosphor grid, outline only.
8. **Avatar colours** come from a hash of the name over 7 brand colours that pass AA with white text; in a stack, a face that matches its neighbour steps to the next colour.
9. **Sheet** is a plain `Modal` with a scrim. A drag-to-dismiss sheet (for example `@gorhom/bottom-sheet`) can replace it in B12 if wanted; it is a free library.
10. Names, venues and prices in the gallery are made up (as in the prototype).

Review round 1 (Opus, 29 Nov 2026): 1 blocker and 5 majors found and fixed. Web sheet kept stealing focus from fields on re-render (now a focus trap with a stable close handler). Native views with labels or actions now set `accessible`, so VoiceOver reaches slider handles, swipe actions, stars, stamps, avatars, the countdown and tracker steps. Native chips use `aria-selected` (iOS and Android drop `aria-pressed`). Swipe and slider gestures read the latest props through refs. Tappable cards now carry trust labels and freshness: web uses a stretched link on the title, and native puts them in the spoken label. Stars use `glow-text` (3:1+). Minors fixed too: toggle off track, error icon pair, soft selected reaction chips, `TrustLabel` takes a `detail` and always leads with its kind, iOS tracker spinner size, and from no vote the first arrow on web Huddle picks In. Tests added for each.

Review round 2 (Opus): 1 new blocker, fixed. Making the error state one accessible element had hidden its action buttons from VoiceOver. Now only the message is grouped and announced as an alert; a Notice groups only plain-text content. A new test fails if any `accessible` view wraps a control. Minors fixed: the event card label no longer says "Checked" twice, a Countdown in a card's badges is spoken, and the place card footer sits outside the pressable, so a source link stays reachable. No majors.

Review round 3 (Opus): 1 major found and fixed. Illustrations hid the badges laid over them from screen readers, so a non-tappable card's "Unconfirmed" was never read. Now only the drawing is hidden. Minors fixed: a tappable place card no longer reads its footer twice, and the swipe card speaks its badge. Tests added.

Review round 4 (Opus): no blockers or majors. Done under the review cap.

Next:

- B12: mount `Gallery` on a dev screen; check on the iOS simulator and an Android emulator on the Mac (gestures, text size, VoiceOver, TalkBack).
- Founder's taste review of `gallery/shots/`.
- TODO: read colours from `packages/tokens`, fold `extra.json` into `brand/tokens.json`, move the shared files into one package.
- Filled custom icons; real photo treatment; the "moon rises" motion for It's on and the stamp award.

## Kit v3: prototype v3 (plan/19 P4 step 1, approved 13 Dec 2026)

The kit now draws prototype v3 (`design/prototype-v3`). The import path stays `/v2`, so a screen moves with no import change.

**What changed for every screen on the kit**

- **Roles.** Card, card-raised, sheet, fill, fill-2, hairline, glass, skeleton, map colours, elevation and the soft status fills now come from prototype v3 (`packages/tokens/src/v3`, made from `design/prototype-v3/tokens.css`). In dark mode a card is grey 900 and a raised card grey 800. Dark is grey, never black.
- **Tab bar.** A flat glass bar across the bottom with a hairline on top, not a floating pill. Tabs are muted; the selected one is primary text with a filled icon.
- **Tinted button** sits on the fill, not on the secondary grey. **Tags** are 22 tall.
- **Avatars** show up to two initials ("AK"), never a portrait.
- **Tilly's field placeholder** is second-line text: muted text fell under 4.5:1 on the v3 light sheet.

**New parts** (same names in both kits; the web takes `onClick`, the phone `onPress`)

| Part | What it is |
| --- | --- |
| `Art`, `ART_NAMES`, `ART_SVG`, `ART_USE` | The 13 Nairobi art files. Art standing in for a venue photo is labelled "Stand-in art"; pass `label={null}` for decorative art. |
| `ArtCard` | Art with the match score, then name, one meta line, one reason line. One tag at most. |
| `MatchScore`, `Reason` | The match pill (white on art, `flat` on a row) and the one-line reason with its strong part first. |
| `ListGroup`, `ListRow`, `IconTile`, `Radio`, `Check` | Inset grouped lists with a header and footer; rows at least 48 tall with a chevron, tick, value or control. Tile colours stay the same in both themes so the white glyph keeps 3:1. |
| `NavBar`, `Dock` | A pushed screen's bar (back or close, centred title) and the bottom action area. |
| `ArtEmptyState` | An empty state with a drawing from the art set, a title, one line and one button. |
| `kitV3`, `initials` | The v3 roles as data, and the initials rule. |

**Change the roles or the art:** edit prototype v3 (`python3 design/prototype-v3/build-tokens.py`), then run `pnpm generate` in `packages/tokens` and `pnpm tokens:v2` here. A test fails if a copy is stale.

## v2: prototype v2 (UI-1, decision 41)

The kit for the approved prototype v2 lives in `src/v2` and is imported from `@tonightly/ui-native/v2`. The v1 kit above stays as it is until the app screens move over.

```tsx
import { ThemeProvider, HapticsProvider, TodayScreen } from "@tonightly/ui-native/v2";
import * as Haptics from "expo-haptics";

const haptic = (k) =>
  k === "selection" ? Haptics.selectionAsync()
  : k === "light" ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  : k === "medium" ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
  : Haptics.notificationAsync(k === "success" ? Haptics.NotificationFeedbackType.Success : k === "warning" ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error);

<ThemeProvider theme="system" displayFont="Figtree_800ExtraBold">
  <HapticsProvider engine={haptic}>
    <TodayScreen area="Westlands" plan={plan} data={feed} renderBuzz={(t) => <BuzzLabel item={t} />} />
  </HapticsProvider>
</ThemeProvider>
```

- **Tokens:** brand v2 Cobalt (decision 34), copied from `packages/tokens/src/v2` into `src/v2/tokens.ts` (`pnpm tokens:v2`; a test fails when the copy is stale). Fill, hairline, glass and on-photo colours are derived from token colours with the prototype's formulas.
- **Fonts:** the phone's own font for all UI text (fontFamily left unset). Figtree only for the display styles; pass the loaded family name as `displayFont`.
- **Haptics:** the kit adds no dependency. The app passes an engine (above, with expo-haptics). Without one, haptics do nothing. The tab bar plays `selection` on a tab change, a sheet plays `light` when it opens, and the plan card's button plays `medium`.
- **Parts:** `TabBar` (Today, Explore, Plans, Activity, Me), `LargeTitleHeader` with `useCollapsingTitle`, `SearchField`, `Sheet` (grabber, medium and large detents), `PhotoCard`, `PlaceCard`, `EventCard`, `TrendingCard` (with a `buzz` slot), `TakeCard`, `PlanCard`, `FeedRow`, `GroupedList`, `CollectionTile`, `SectionHeader` with See all, `Shelf`, `EmptyState`, `LoadingState`, `Skeleton`, `Button` (filled, tinted, plain), `Tag`, `Photo`, `Avatar`, `AvatarStack`.
- **Today feed (decision 42):** `TodayFeed` renders Tonight near you, Trending in <city>, This weekend, From your friends, New this week and Collections, in that order. `TodayScreen` adds the large title, Ask Plansy, the live plan and the tab bar.
- **Buzz:** the buzz label and its sheet are their own component (built separately). The trending card takes the label through `buzz`, and the feed through `renderBuzz`.
- **States:** every card, the sheet, the header, the shelf and the feed have a default, an empty and a loading state (`src/v2/stories.tsx`). `test/v2.test.tsx` snapshots each in light and dark.
- Sample data (`src/v2/sample.ts`) is made up. Photos are the prototype's Unsplash stand-ins, hotlinked. Avatars use initials, so there are no faces.
