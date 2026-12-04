# pdes01 designer review, round 1 (4 Dec 2026)

Fresh Opus/high review of the before/after shots in this folder, against FIX-SPEC-2026-12-04 "## pdes01" and the system rules. Commit b967dbec.

**Verdict: NOT CLEAN.** 1 blocker, 8 majors, 9 minors. Decision 144 caps: up to 3 rounds; minors go to OPEN-ITEMS.

## Blocker
1. **Dark filled button is pastel blue (#93B2FF) with dark text** (v2-Button-default, v2-EmptyState-default, v2-StampEarned-default). Rules 1, 7 and 12 want Cobalt with white text in light and dark. Fix: the filled `Button` in `ui-web/src/v2/v2.css` and `ui-native/src/v2/base.tsx` uses `primary-fill` / `on-primary-fill`.

## Major
2. **v1-buttons dark: the same pastel primary** on "Start a plan" and "Book it, Tilly". Fix: map v1 `primary` / `on-primary` to the fill roles in the bridge or in `extra.json`.
3. **v1-buttons: disabled ("Lock my votes") and loading ("Sending") are faded blue.** Fix: v1 disabled is a `surface-2` fill with a `text-muted` label, no opacity.
4. **v1-buttons dark: "I'll book myself" (ink kind) lost its fill.** Fix: the v1 ink kind uses `surface-2` in dark.
5. **v2-EmptyState-default: no 64 px disc.** The disc is optional and the story passes no icon; there is no body line. Fix: always render the disc with a default glyph; give the story a body line.
6. **v1-tracker: "Waiting for their answer" spins with no end** (`tn-spinner` on web, `ActivityIndicator` in the native Tracker). Fix: a static filled dot or a clock glyph.
7. **StampEarned and reactions on web keep banned reward motion:** the stamp `.drop` (falls 80 px, scales 1.4) and the 10-particle burst `.pts`. Fix: the stamp uses `pl-pop` (1.12 to 1 with a fade); delete the particle span.
8. **Acceptance evidence is missing:** no pressed shot, no disabled v2 Button shot, no Motion story with replay, no Reduce Motion shots, no plan home (m-30) shot. Fix: add these stories and shots.
9. **v1-empty light: the art tile is near-black on a light page.** Rule 8 bans the v1 illustration. Fix: the v1 `EmptyState` renders the glyph disc instead of the art.

## Minor (to OPEN-ITEMS if not fixed)
- v1-badges dark: white on the lavender "New" and "Live" pills (#D585F5) is about 2.5:1 (it was so before). Use ink text on `flare-300`.
- v1-plan-card: the charcoal card almost vanishes in dark and is a black slab in light. Add a hairline edge in dark.
- v1-plan-card: avatars keep the old purple and orange. Map them to bridged roles.
- `glow-soft` (#FFEBDD) and `flare-soft` (#FFE3EE) are not bridged. Map them to `primary-soft` and `accent-soft`.
- v2 LoadingState and Sheet-loading in light: the skeletons barely show on white. Use one step darker on `surface`.
- v2-Sheet dark: a pastel focus ring traces the sheet's top edge. Focus the close button or the title.
- The v1 buttons gallery caption still talks about Glow. Rewrite it.
- The v1 Button spinner shows at once. Reuse `useDelayed` (300 ms).
- The StampEarned pills carry icons ("New Stamp", "+120 XP"). Drop the icons.

## Out of scope
The purple skyline art on place cards (pdes02 on); two tags on the StampEarned header (pdes10); "Found on their Instagram" and the trust pills (pdes06); the story frame cropped by the floating tab bar (shot harness).
