# @tonightly/ui-web

Plansy's design system for the web (React + CSS variables). Built from `brand/tokens.json`, `brand/BRAND.md` and the clickable prototype in `design/prototype/`. Workstream B10.

It is in the pnpm workspace and reads `brand/tokens.json` directly. TODO: move onto `@tonightly/tokens` (the kit also needs its `extra.json` colours, so it is not a straight swap).

## Use it

```tsx
import "@tonightly/ui-web/styles.css"; // once, at the app root
import { ThemeProvider, Button, PlaceCard, TrustLabel, Freshness } from "@tonightly/ui-web";

<ThemeProvider theme="system">
  <PlaceCard name="Lantern House" meta="Rooftop grill · Westlands · KSh 1,800" art="rooftop"
    badges={<TrustLabel kind="verified" />} footer={<Freshness>Checked 2h ago</Freshness>} />
  <Button variant="glow" icon="sparkle">Book it, Tilly</Button>
</ThemeProvider>
```

- Theme: `ThemeProvider theme="light" | "dark" | "system"`, or set `data-theme="dark"` on `<html>`. "system" follows the device.
- CSS variable names match `packages/tokens` (`--bg`, `--primary`, `--space-4`, ...), so the two can be swapped after merge. Kit-only colours (soft tints, `--primary-text`, `--glow-text`, `--whatsapp`) come from `src/tokens/extra.json`.
- Fonts: load Bricolage Grotesque and Plus Jakarta Sans (Google Fonts, OFL); `gallery/index.html` shows the link. Without them the kit falls back to the system font.

## What is in it

| Group | Components |
| --- | --- |
| Foundations | `Text` (type scale), `Icon` (Phosphor + custom Huddle, Pitch, Stamp, Tilly), `Mark`, `Wordmark`, `AppIcon`, `Illustration` (9 scenes), `CrewArt` |
| Actions | `Button` (primary, glow, secondary, ghost, dark, white, whatsapp, danger; lg, sm, xs; loading), `IconButton`, `Chip`, `ChipRow`, `Toggle` |
| Inputs | `TextField`, `AskBar`, `TimeRangeSlider` (two handles + crew availability) |
| Labels | `Badge`, `TrustLabel` (Verified, Found, Unconfirmed, Claimed, Not claimed, Verified visit), `CredentialMark`, `Freshness`, `SourceLine`, `Notice`, `Stamp`, `Countdown`, `PitchCounter` |
| People | `Avatar`, `AvatarStack`, `TillyAvatar`, `TillyBubble`, `MyBubble` |
| Cards | `PlaceCard`, `EventCard`, `TakeCard` (with `Stars`), `PlanCard` |
| Decide | `HuddleVote`, `SwipeCard`, `RoundVoteButtons`, `TrackerSteps` |
| Structure | `TabBar` (the 5 main tabs), `SegmentedControl`, `Sheet` |
| States | `EmptyState`, `ErrorState` (brand copy from `BRAND.md`) |
| Tilly panel (v2 kit, `@tonightly/ui-web/v2`) | `TillyPanel` in a `TillyLayout`: a 400-wide side panel that pushes the page from 900 wide, the kit sheet under it; context chip, up to 3 prompts, answers, composer (mic and photo only when the page passes `onMic` / `onPhoto`). `useTillyShortcut` opens it on "/", Esc closes it, focus stays inside and goes back to the opener. Also `TillyMark`, `TillyLine`. |

Helpers: `formatCountdown`, `formatClock`, `avatarColor`, `contrast`, `passesAA`, `checkPairs`, `EMPTY_COPY`, `ERROR_COPY`.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm test` | Contrast checks, snapshots (every story in light and dark), accessibility and behaviour tests, token drift check. |
| `pnpm tokens` | Regenerates `src/tokens/generated.ts` and `src/styles/tokens.css` after `brand/tokens.json` or `extra.json` changes. |
| `pnpm contrast` | Writes `CONTRAST.md` (every pair, both themes). |
| `pnpm gallery:serve` | Builds the gallery and serves it on http://127.0.0.1:5182. |
| `pnpm gallery:shots` | Screenshots of each story into `gallery/shots/` (uses the machine's Playwright). |
| `pnpm build` | Checks tokens, compiles to `dist/`, writes `dist/styles.css` and `dist/tokens.css`. |
| `pnpm typecheck` | TypeScript, no output. |

## Accessibility

- **Contrast:** `src/a11y/pairs.ts` lists every colour pair the components draw. `test/contrast.test.ts` checks all 168 (84 pairs × 2 themes) against AA; `CONTRAST.md` has the numbers.
- **Labels:** every icon button needs a `label`. A test walks every story and fails on any button, link, input, switch, radio, tab, image, dialog or timer without a name, and on any SVG not hidden from screen readers.
- **Keyboard:** visible focus ring (Dusk, 2.5px) on every control. Arrow keys move through tabs, segmented controls and Huddle votes; the swipe card takes left (Pass), right (In) and up (Maybe); the sheet closes on Esc and gives focus back.
- **Text scaling:** all font sizes and control heights are in rem; a test fails on a px font size.
- **Tap targets:** primary buttons 52px; controls 40px or more; small buttons and chips pad their hit area to 44px. Checked in `test/a11y.test.tsx`.
- **Motion:** bounce only on votes; everything turns off under Reduce Motion.

## Status

Done (29 Nov 2026):

- Every component in the B10 scope, with a gallery story in light and dark, 64 snapshots, 294 tests passing, AA contrast on every pair.
- Gallery screenshots in `gallery/shots/` for the founder's taste review.

Assumptions and choices made without asking:

1. **Two colours differ from the prototype** because they failed AA. WhatsApp/M-Pesa button green `#1F8A4C` → `#1D8248` (white text 4.38 → 4.84). Error badge text on its pink tint uses `#BE2836` (4.90) instead of `#D12F3E` (4.15). Brand should take both into `tokens.json`.
2. **Kit-only colours** the prototype uses but `tokens.json` does not name (soft tints, dark-theme tints, glass, scrim) live in `src/tokens/extra.json`. Proposed for `tokens.json`.
3. **Versions** follow the B01 skeleton branch: React 19.3, TypeScript 5.9, Vitest. Output is ESM with extensionless imports, meant for a bundler (Next.js), not raw Node.
4. **Snapshots** are of rendered HTML from `@testing-library/react` in jsdom. Visual checks are the screenshots, not pixel tests.
5. **Illustrations** are the prototype's SVG scenes, ported as strings (`src/art/svg.ts`) and injected as static markup.
6. **Shared files are copies.** `src/art/svg.ts`, `src/icons/custom.ts`, `src/lib/format.ts`, `src/lib/copy.ts`, `src/a11y/*`, `src/tokens/extra.json` and `extra.ts` are byte-for-byte the same as in `packages/ui-native`. Move them into a shared package after the merge train; until then change both.
7. **Custom icons** (Huddle, Pitch, Stamp, Tilly) are first drafts on the Phosphor grid, outline only. Filled versions and a designer's pass are still owed.
8. **Avatar colours** come from a hash of the name over 7 brand colours that pass AA with white text; in a stack, a face that matches its neighbour steps to the next colour. The prototype hand-picked them per person.
9. **Countdown** never shows fake urgency: Glow by default, amber under an hour (configurable), "Closed" after.
10. Names, venues and prices in the gallery are made up (as in the prototype).

Review round 1 (Opus, 29 Nov 2026): 1 blocker and 5 majors found and fixed. Web sheet kept stealing focus from fields on re-render (now a focus trap with a stable close handler). Native views with labels or actions now set `accessible`, so VoiceOver reaches slider handles, swipe actions, stars, stamps, avatars, the countdown and tracker steps. Native chips use `aria-selected` (iOS and Android drop `aria-pressed`). Swipe and slider gestures read the latest props through refs. Tappable cards now carry trust labels and freshness: web uses a stretched link on the title, and native puts them in the spoken label. Stars use `glow-text` (3:1+). Minors fixed too: toggle off track, error icon pair, soft selected reaction chips, `TrustLabel` takes a `detail` and always leads with its kind, iOS tracker spinner size, and from no vote the first arrow on web Huddle picks In. Tests added for each.

Review rounds 2 to 4 (Opus) found nothing more in this kit; round 4 was clean.

Next:

- Founder's taste review of `gallery/shots/` (B10 done criterion).
- TODO: read colours from `packages/tokens`, fold `extra.json` into `brand/tokens.json`.
- Filled custom icons; real photo treatment for cards; motion for "It's on" (the moon rises) and stamp award.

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

The kit for the approved prototype v2 lives in `src/v2`. Import it from `@tonightly/ui-web/v2`, with its stylesheet `@tonightly/ui-web/v2.css`. The v1 kit above stays as it is until the app screens move over.

```tsx
import "@tonightly/ui-web/v2.css";
import { ThemeProvider, TodayScreen } from "@tonightly/ui-web/v2";

<ThemeProvider theme="system">
  <TodayScreen area="Westlands" plan={plan} data={feed} renderBuzz={(t) => <BuzzLabel item={t} />} />
</ThemeProvider>
```

- **Scoped:** `ThemeProvider` renders a `.p2` root. The brand v2 tokens (`src/v2/tokens.css`, made by `pnpm tokens:v2` from `packages/tokens`) and the kit styles (`src/v2/v2.css`, ported from `design/prototype-v2/styles.css`) apply only inside it, so v1 pages are not touched.
- **Fonts:** the system font stack for UI text, Figtree only for display styles. Text sizes are in rem, so they follow the browser's text size.
- **Parts and states:** the same as the native v2 kit (see `packages/ui-native/README.md`), with the same props except `onClick` for `onPress`. There is no haptics on the web. Tabs move with the arrow keys, and a sheet closes on Esc and gives focus back.
- `src/v2/feed.ts` and `src/v2/sample.ts` are the same files as in the native kit. A test checks that they match.
- `pnpm build` also writes `dist/v2/` and `dist/v2.css`.
