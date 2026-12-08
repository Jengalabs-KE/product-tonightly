# pui13 review, round 3: the main-merge conflict resolution

Round: 3
Findings: 3
Blockers: 0
Majors: 1
1. [major] apps/mobile/src/features/tonight/picks/PicksWhy.tsx:8 The merge breaks main's rule that re-skinned screens draw from the kit only: PicksWhy.tsx imports `sourceText, safeHref` from "@tonightly/ui-native", so screens.test.tsx "imports no old kit component (v1) for drawing" fails on the branch (confirmed, 1 failed of 203). Fix: add `safeHref, sourceText` to the existing re-export at apps/mobile/src/ui/index.tsx:274 (`export { formatCountdown, trustText, ... } from "@tonightly/ui-native"`) and import both from "@/src/ui" in PicksWhy.tsx; then rerun screens.test.tsx.
2. [minor] apps/mobile/src/features/tonight/TonightScreen.tsx:44 Tilly's picks sits 4 points further in than everything else on Today. Main's kit layout insets every row at `space.gutter` (16): WhereChip, AskBar, ChipRow, SectionHead, FeedRow tiles, Right now. The wrapper at line 81 pads by 20 and the shelf (picks/TillyPicksView.tsx:15, `PAGE = 20`) pulls out 20 and then insets its header, Tilly line and cards by 20, so the shelf's title and first card start at 20 while the rows above and below start at 16. The 20 matched the old page padding, which main removed. Fix: set `PAGE = tokens.space.gutter` in TillyPicksView.tsx and `TILLY_PICKS_PAGE = space.gutter` (or drop both the wrapper and the shelf's negative margin, since the page no longer has side padding); update the new test in tillyPicks.test.tsx:533, whose `/const PAGE = (\d+);/` match would then need to follow the token.
3. [low] merge commit 604a5f63 (branch head) The subject reads "Merge claude/pui13-resolvm-a1-d63izf into oracle/pui13", which names the AI vendor in a commit message (CLAUDE.md rule 8, decision 146). It comes from the orchestrator's merge step, not from resolvm's files. Fix: have the merge step write the part name only (for example "Merge part resolvm into oracle/pui13"); the commit is already pushed, so do not rewrite it, just stop it recurring.
Tests: fail
Verdict: fix needed

## What was checked

Scope: the resolution in `git diff 951e2c42 6b6d578c -- . ':!.handover'` (TonightScreen.tsx and tillyPicks.test.tsx), on the branch head 604a5f63.

### Against main (69504b0e)
`git diff 69504b0e 6b6d578c -- apps/mobile/src/features/tonight/TonightScreen.tsx` shows additions only: the `TillyPicks` import, the `TILLY_PICKS_PAGE` constant and the padded wrapper around `<TillyPicks />`. Nothing main drew is changed or removed. Main's layout is kept whole: large title and bar, WhereChip, one AskBar, the Ask Plansy ChipRow, LivePlan, Events tonight, Right now, Trending, New this week, the For you / Seen switch (`Segmented`) and both feeds.

### Against the task side (5379f4f9)
`git diff 5379f4f9 6b6d578c --stat -- apps/mobile/src/features/tonight` touches only TonightScreen.tsx and the test; every other Tilly's picks file is the task's own. The task drew `<TillyPicks />` between `<LivePlan />` and the Events tonight row; it is there once, in the same place. Everything the dropped block alone drew (second AskBar, old chips, old `SegmentedControl`, For you / Seen, the feed rows) has a replacement in main's layout, each once. The old greeting line and its `session`/`name` state are gone with the block, as main intended (main's own top dropped them too).

### Leftovers
No unused import, state or helper: every name in the `@/src/ui` import is used; `tab`/`setTab` feed main's `Segmented`; `ASK_CHIPS` feeds the ChipRow; `SegmentedControl` and the old `@tonightly/ui-native` import are gone. `greeting` stays exported and unused on screen, as on main. Typecheck and lint agree (both pass).

### Markers
`git grep -n -E "^(<<<<<<<|=======|>>>>>>>|\|\|\|\|\|\|\|)( |$)"` prints nothing.

### Rules
No secrets, no personal data, no change to `main`. The only vendor mention is finding 3.

## Tests run (this session, on 604a5f63)
- Built analytics, fixtures, geo, huddle-engine: done.
- `pnpm --filter @tonightly/mobile typecheck`: pass.
- `pnpm --filter @tonightly/mobile lint`: pass.
- `vitest run src/features/tonight/__tests__ src/ui/__tests__/screens.test.tsx src/features/explore/__tests__`: Test Files 1 failed | 8 passed (9); Tests 1 failed | 202 passed (203). The failure is finding 1 (screens.test.tsx:299, reports `features/tonight/picks/PicksWhy.tsx`). The new padding test and the position test in tillyPicks.test.tsx pass.
