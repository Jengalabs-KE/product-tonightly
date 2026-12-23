Round: 1
Findings: 4
Blockers: 0
Majors: 0
Minors: 4
Tests: fail (1 of 2,077. The same test fails on plain `main`; it does not come from this branch)

1. [minor] apps/mobile/src/features/place/ReviewsTab.tsx:221, 242. A Take can go missing from the list. The Takes tab now keeps the older pages when you look at another tab, and reads only the first page again when you come back. If a new Take arrived meanwhile, the first page moves down by one, and the Take pushed off its end is in neither part. Tried on the merge: 20 Takes, "More Takes" (22 shown), Overview, one new Take arrives, back to Takes. The list shows the new one, 1 to 19, then 21 and 22. Take 20 is gone, with nothing said. Before this work the tab started again, so this could not happen. Fix: when the new first page is not the one the older pages were read after, drop the older pages and use its own cursor.
2. [minor] apps/mobile/src/features/place/ReviewsTab.tsx:242, 297. Coming back to the Takes tab with a poor signal swaps Takes already loaded for an error. Tried on the merge: 22 Takes loaded, Overview, back to Takes, and the new read fails. No Takes are shown, only the error and "Try again". `main` also ends in the error here, but this work says the tab keeps what it had, and `design/MOTION.md` says to keep old content on screen while it reloads. Fix: if this list was already read, keep it and show the error under it.
3. [minor] apps/mobile/src/features/event/EventScreen.tsx:209. A long venue name and address is now cut after two lines on the event page. On `main` it is shown whole. People need it to find the event, and large text or a small phone cuts it sooner. The hand-over names this limit. Read in the code, not seen on screen. Fix: remove `lines={2}`. The two held lines already stop the page moving in the usual case.
4. [minor] apps/mobile/src/features/place/__tests__/premium.test.tsx (the last event test). Its name says Takes are rows of the event page's list, but the made-up API always answers with no Takes for an event, so no event Take is ever drawn in a test. "More Takes" and coming back to the tab with older pages have no test either, which is why finding 1 got through. Fix: give the event some Takes, and add the case in finding 1.

Verdict: no blocker and no major. Ready to land. Findings 1 and 2 are small and worth fixing soon.

## What was reviewed

- `origin/claude/pfp4-mobile-bugs-9ansyg` at `bb0487190d6f6f0795ab89520d549224f33a8c2c`.
- Merged locally with `origin/main` at `615c97d7366cdafc767cfe4fb15e5177a1fa3e29`. No conflict. The merge was not pushed.
- The hand-over says the branch is not built on pf20, so all of its changes were reviewed.
- Judged against group P4 (M3-13, M5-06, M6-04, M9-03) in `docs/design/PREMIUM-FEEL-SCORES-2026-12-22.md`, `design/MOTION.md` and `.handover/pfp4.md`. The builder's own brief is not in the repository.
- One package changes: `apps/mobile`.

## Items

| Item | Result |
| --- | --- |
| M3-13 press | Done. All the listed controls use the kit's `Pressable`. "See safe dishes" has no press test (the hand-over says so); the code is the same as its neighbours. |
| M5-06 long lists | Done. See the browser check. |
| M6-04 photo and tabs | Done as far as it can be. The photo box and its tag are there while the page loads, and tabs fade in 150 ms with the bar still. No card has a photo or a tag yet, so no photo moves until M6-03. The hand-over says this plainly. |
| M9-03 loading | Done. Old results stay, faint, until the new ones arrive. The page shapes match the pages. |

## Tests

On the merge:

| Check | Result |
| --- | --- |
| All `apps/mobile` tests | `Test Files  1 failed \| 131 passed (132)`<br>`Tests  1 failed \| 2074 passed \| 2 skipped (2077)` |
| Type check, `apps/mobile` | clean |
| Lint, `apps/mobile` | clean |

The failure is `src/ui/__tests__/screens.test.tsx`, "Ask (answer): a snapshot in each theme, and the two differ". Run alone on plain `main` at `615c97d73`, the same file gives `Tests  1 failed | 19 passed (20)`, with the same difference: a new "Book" button. It came with `b02aa08bb` (pfask), which did not update the snapshot.

Not run: `test:api`, the package's two database test files. They need the local Supabase container, which is not running here. Neither file touches search, place, event or thing.

## Browser check

The merge's web build in Chromium at 393 by 852, light, with made-up data.

- Search, 200 results: 13 or 14 rows drawn at a time, and number 200 is reached after "Show more". Typing keeps the cursor in the box while results change. "Searching…" and faint old results show during a slow search, then the new ones.
- Place, 200 Takes: 9 drawn at a time, none overlapping, and number 200 is reached. A reaction in the middle of the list went to the right Take and the page did not jump.
- Place and event loading: the shapes match the pages. On the event page the Tickets card stayed at the same height before and after the venue arrived.

Not checked: a real phone, dark mode, the thing page in a browser, and a merge with pf20. The hand-over's phone list still stands.

## For the orchestrator

- `main` is red on the Ask snapshot above. It needs its own small fix.
- The branch name names a vendor (decision 146). Rename it when landing.
- pf20 is still not on `main` and touches the place and search screens. Whichever lands second needs the tests run again.
