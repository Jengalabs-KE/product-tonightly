# pxlooks

Status: finished

Model and effort: sonnet, medium. Started from origin/main at 028f64882.

## What changed

All four faults were still on main.

1. **Area and When chips on Today:** the white-on-night colours now apply only inside the dark banner (`consumer.css`, one selector). Below it the chips have the kit's own colours.
2. **/me and /me/privacy:** the `.p2` button reset now skips the older kit's buttons, switches and segmented options (`v2.css`, one selector). Its strength is unchanged for every other button.
3. **Offline words on the web:** "Your vote is saved and will send when you're back online." is now "Your vote didn't save. Try again." (`ui-web/src/lib/copy.ts`). `PlanHome.tsx` needed no edit. The phone keeps its words (`ui-native` has its own copy).
4. **Match percent:** the 0 to 1 score is now multiplied by 100, on web and phone (one line each).

`page.tsx` was not touched. `TodayRows.tsx` (web) changed on one line.

## Tests run

The new and corrected tests failed before the fix and pass after it. The full suite was not run.

- apps/web: `hero-chips`, `today`, `me/`, `press`, `nav`, plan `views`, `kit-only`, `theme`: `Test Files  11 passed (11)`, `Tests  457 passed (457)`
- packages/ui-web: `p2-reset`, `offline-copy`, `controls`, `snapshots`, `tilly`, `pui04*`, `exploreCard`, `goodFor`: `Test Files  7 passed (7)`, `Tests  517 passed (517)`
- apps/mobile: `todayRows`: `Test Files  1 passed (1)`, `Tests  8 passed (8)`
- `tsc --noEmit` clean in ui-web, web and mobile. `eslint` clean on the changed files.
- Five snapshots updated. The only difference in each is the offline sentence.
- Browser check in Chromium on a small static page with the real style sheets (not the running app), light theme, before and after: chips readable, the off switch shows its track, the buttons look like buttons.

## Done when

- Check each fault on main first: done.
- Fix each with a test that failed first: done, all four.
- Chips readable below the banner: done.
- Switches and buttons on /me and /me/privacy drawn: done.
- Web no longer promises to keep a vote; phone unchanged: done.
- Our picks prints the right percent, web and phone: done.

## Known limits

- The offline screen that carries the new sentence shows when a plan fails to load (signed-in and guest plan pages). No vote has been cast at that moment, so "Your vote didn't save" can read oddly there. It is the brief's wording.
- The running app and dark theme were not walked in a browser.
- The assigned branch name does not follow the repository's branch-name rule (CLAUDE.md, "Where work happens"). Rename or land it accordingly.

## What is left

Nothing for this brief. STATUS.md was not edited.
