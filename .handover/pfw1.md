# pfw1 hand-over (row PF33, group W1: web kit, shell and session)

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort medium. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing in this session.

All 11 items are done, one commit each. None was shown to be wrong. M9-09's guess (the font) is now proven.

## Scores, before and after

These are my own marks, by the rules in the scores file. Point 1 is never a pass by those rules.

| Screen | Point | Before | After | Why |
| --- | --- | --- | --- | --- |
| Header, tabs and footer | 2 press | fail | pass | Every header, tab and footer link answers |
| Header, tabs and footer | 10 between pages | fail | weak | Moving on fades. Going back still cuts |
| "Table freed" alert | 2 press | weak | pass | Same press rule |
| "Table freed" alert | 3 follows the finger | fail | pass | The kit sheet drags |
| "Table freed" alert | 4, 5 springs, can be caught | weak | pass | Leaves at the finger's speed; a touch catches it |
| Sign in | 2 press | weak | pass | 12 of 12, was 1 of 12 |
| View as | 2 press | pass | pass | 12 of 12, was 3 of 12 counting header and footer |
| Not found | 2 press | weak | pass | 3 of 3, was 2 of 3 |
| Table freed, Sign in, View as, Not found | 10 between pages | weak | weak | Same limit on going back |

The "Table freed" marks come from its shared sheet. I dragged the "Report a problem" sheet on the same page, not that one. No real phone was used.

## Item by item

| Item | Before | After |
| --- | --- | --- |
| M4-01, 02, 03 press | place 10 of 25, What's on 1 of 25, Explore 2 of 25, Plans 1 of 15, a plan 5 of 25 | all of them, on every page measured |
| M4-03 waiting link | nothing shows until the next page answers | the tapped link stays dimmed |
| M4-04 page change | cut | 150 ms fade, bars stay still. Links inside a page glide. None of it under Reduce Motion |
| M4-05 spinner | a thin line | a ring |
| M4-06 loading | Sign in shifts 0.018 as the footer jumps | 0.000. Signed-in pages start as a page skeleton, one screen high |
| M5-09 long pages | What's on: 149 to 162 ms of layout (slowed 4 times) | 34 to 72 ms with the new class on |
| M6-10 sheets | grab bar does nothing; vanish on close | follow the finger, close past 35% or on a flick, spring back, closing move |
| M7-07 swipe card | always 240 ms on letting go; the voted card just vanished | leaves at the finger's speed, votes when it has gone, a touch catches it and takes the vote back |
| M8-09 | 900 ms bounce nothing used | deleted |
| M9-09 font swap | Privacy 0.0165, Get the app 0.0157 | both 0.0004 |

**M9-09, the proof.** With the font files blocked, the shift went away. The stand-in font was the wrong width, so a paragraph broke into one more line. Next's own stand-in needs Arial, which Android does not have. There is now one for Arial and one for Roboto, sized per weight. With only Roboto installed, Get the app went from 0.0091 to 0.0064: one paragraph still wraps differently.

## For the next groups

- **W2, M5-10:** put `.c-below` on sections far down the page, and set `--c-below` near their real height. No page uses it yet.
- **All web groups:** `PageSkeleton`, `CardSkeleton` and `RowSkeleton` are in both kits.
- **All web groups:** `Sheet` moves by itself. Keep it mounted and pass `open`. If you unmount it, it vanishes with no closing move.
- **W3:** Plans still shifts 0.088, the same as before. Its card moves when the list arrives.

## Files outside W1's list

- `apps/web/src/consumer/plan/_tests/setup.tsx`: its stand-in for `next/link` needed the link status hook.
- `apps/web/src/consumer/plan/_tests/__snapshots__/views.test.tsx.snap`: the swipe card's style changed.
- `STATUS.md` was not touched, because W1 does not own it. Suggested line: "pfw1 (web kit, shell and session, 11 items): finished; web screen groups can start."

`apps/web/next.config.ts` needed no change: Next 16.3 dropped the view transition flag.

## Tests run

```
packages/ui-web   Test Files  17 passed (17)   Tests  1337 passed (1337)   typecheck 0  lint 0
apps/web          Test Files  98 passed (98)   Tests  1712 passed (1712)   typecheck 0  lint 0 (app and src/consumer)
```

Before this work: ui-web 1303, apps/web 1698. No database tests: nothing there changed.

- **First screen weight** (limit 300 KB): home 285.3 KB, was 282.1. Sign in 278.0 KB, was 275.1.
- **Looked at,** before and after, phone and laptop, light and dark: Sign in, View as, Not found, a place, What's on, Explore, Plans, a plan, an open sheet, the swipe card at rest and held. Settled pages look the same, except that the footer on Sign in and View as now sits below the first screen on a phone and lower on a laptop.
- **Reduce Motion** in the browser: sheets fade in 150 ms, the card votes at once, pages do not fade. The press under Reduce Motion (dim only) is checked by tests.

## Done when

- **Every item is done or shown to be wrong:** yes, 11 of 11 done.
- **With its score before and after:** yes, above.

## Known limits

- Going back does not fade: React draws it at once so the scroll is kept.
- Links on cards load a whole new page. They fade, but do not stay dimmed while waiting. That is in other groups' files.
- Browsers without view transitions just cut, as before.
- All of this ran in Chromium with made-up data. Safari, real phones and Android's own Roboto were not tried.
- The branch name carries a vendor name (decision 146). Rename it when landing.
- `main` has moved by 6 commits since this branch merged it. I did not merge again.

## What is left

Nothing in W1.
