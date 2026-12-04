# pdes01-fix2 hand-over

Status: finished
Model: sonnet, effort: medium
Branch: claude/pdes01-fix2-a1-hsvlhl (based on oracle/pdes01 at 78abba33)

## What I did, per finding

### 1. [blocker] web Buttons used hooks (broke Next server components)
- Failed first: new test in `packages/ui-web/test/systemRules.test.tsx` ("the spinner waits 300 ms in CSS alone ... no hooks") failed on the old code.
- Fix: both web Buttons (`components/Button.tsx`, `v2/base.tsx`) no longer call any hook. The ring is in the markup while `loading` and CSS shows it after 300 ms (`opacity: 0` plus `tn-show` / `p2-show` keyframes with a 300 ms delay, in `kit.css` and `v2.css`; v2 shows it under Reduce Motion too, without the spin). The web `useDelayed` hook and its `lib/delayed.ts` are deleted, and the export is gone from `v2/motion.ts` and `v2/index.ts` (a module that imports `useState` fails on import in a server component). Native keeps its own `useDelayed` (native is client only).
- Test now checks that neither Button file mentions a hook and that the ring and the CSS delay exist.
- Not run: a real `next build` or server render of `apps/web`.

### 2. [major] Tag still took an icon
- Failed first: new test "a Tag takes one tone and no icon" (both kits) failed before the fix.
- Fix: `Tag` draws only the static live dot. The three kit callers (`playParts.tsx` "This month's big one" and "Picked for you", `stories.tsx` buzz) lost their icons in both kits. Snapshots updated.
- LEFT, outside my file list: `icon` is still in the `Tag` type as `@deprecated`, ignored, so these callers compile. Exact change to finish: delete `icon=...` from these calls and then remove the prop from `Tag` in both `v2/base.tsx` files:
  - `packages/ui-native/src/v2/buzz.tsx:47`, `packages/ui-web/src/v2/buzz.tsx:37` (`icon={iconFor(text.icon)}`)
  - `packages/ui-native/src/v2/exploreCard.tsx:326`, `packages/ui-web/src/v2/exploreCard.tsx:359` (`icon={tag.kind === "buzz" ? "trend-up" : undefined}`)
  - `packages/ui-native/src/v2/controlsStories.tsx:83`, `packages/ui-web/src/v2/controlsStories.tsx:81` (`icon="warning"`)
- Snapshot files outside the list that had to be updated because the drawn output changed: `packages/ui-web/test/__snapshots__/buzzV2.test.tsx.snap`, `controls.test.tsx.snap`, `exploreCard.test.tsx.snap`.

### 3. [major] play parts: rule 10 motions
- Failed first: native stamp-on-mount test and the count-roll test failed on old code.
- New `popShape(id)` and `playsOnMount(id)` in both `play.ts`: reaction 1 → 1.2 → 1; vote and everyone's-in 1 → 1.12 → 1; Stamp lands 1.12 → 1 with a fade; streak flame grows 0.92 → 1; counts and the streak number roll (6 px rise and fade, 180 ms). The vote-swipe haptic is now `selection`.
- Native `Pop`: uses those shapes, and plays on mount for the Stamp (it no longer skips the first render for it). Web `Pop`: new classes `pl-land`, `pl-grow`, `pl-roll`; `pl-pop` keyframe is now 1 → peak → 1 with no opacity (peak from `--pl-peak`), so a tapped reaction no longer blinks out. Reduce Motion still gives a 150 ms fade.
- Reaction counts roll in both kits. The streak card number rolls and the flame grows.
- One test per moment in `play.test.tsx` of both kits.

## Tests run (after the last commit)
- packages/ui-web: Test Files 12 passed (12), Tests 1019 passed (1019); `tsc --noEmit` and `eslint .` clean.
- packages/ui-native: Test Files 14 passed (14), Tests 1155 passed (1155) in the last full run (before the final stamp test edit; `test/play.test.tsx` re-run: 59 passed); `tsc --noEmit` and `eslint .` clean.
- packages/tokens: Tests 11 passed (11).
- tests/unit/check-taste.test.ts: Tests 4 passed (4).
- `node scripts/design/check-taste.mjs packages`: Total 74 hits in 28 files (no new kind of hit).
- Not run: database tests (none apply), device tests, `next build`, the wider `...[origin/main]` turbo run.

## What is left
- Finding 2: remove the ignored `icon` prop after the six callers above are changed (files outside this part's list).
- Findings 4 to 12 of round 1 were not in this part and are untouched.

## Founder said

(nothing typed in this session)
