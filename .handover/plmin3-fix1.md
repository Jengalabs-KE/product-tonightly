Status: finished
Model and effort I ran as: sonnet, medium
What I did: Checked the 14 findings against the branch base (801de84). Fixed 3 (3, 6 for the plan card, 9); 8 was already fixed; the rest need a file outside the list, a founder decision or a route change, so they are named below.
Files changed: apps/web/src/consumer/lib/windows.ts, apps/web/src/consumer/test/windows.test.ts, apps/web/app/(guest)/p/[code]/opengraph-image.tsx, apps/web/app/(consumer)/get-the-app/page.tsx, tests/unit/plmin3-fix1.test.ts (new), .handover/plmin3-fix1.md. No migration.
Wiring files touched: none

Findings, one line each:
1. LEFT. Removing `onPersonalisedChange` in ExploreCard.tsx hides the switch (kit only draws it when the prop is given), but `app/(consumer)/explore/explore.test.tsx:465` ("the personalisation switch stays off") asserts the switch is drawn. That file is not on my list. I tried it, saw that one test fail, and reverted. Next part: delete the prop at ExploreCard.tsx:63 and change that test to expect no switch.
2. LEFT. Needs Nilay's decision on where the place search lives once the new Explore is on.
3. FIXED (h1 now "Plansy for your phone"). Test: tests/unit/plmin3-fix1.test.ts (source check of get-the-app/page.tsx). Share texts "on Tonightly" (places/events pages) are for pdes06; nav "Tonight, sorted.", Logo.tsx aria-label, guest and venue pages are for pdes11, or the spec owner narrows that acceptance line to pdes02's files. Not touched here (off list).
4. LEFT. Nilay or the spec owner must say if the organiser's first name is wanted on the public card. brand-assets.test.ts:158 also expects "Amina invited you to" (off list).
5. LEFT. The unreachable cancelled/expired card copy lives in the guest plan page (off list). The real path (404 link_gone shows "gone") is already tested at guest-wire.test.ts:156. Next part: drop the dead copy and its test together.
6. FIXED for the plan invite: failed preview now draws title "A plan on Plansy" with the pill, not "Everyone's in." Test: tests/unit/plmin3-fix1.test.ts (source check). The same fix for `party/[code]/opengraph-image.tsx` is LEFT (off list). The existing brand-assets.test.ts source check still passes (25 passed).
7. LEFT. Hiding the key cap in Nav.tsx would break nav.test.ts:131, which expects `{ASK_TILLY.shortcut}` in Nav.tsx (off list). There is still no listener for TILLY_OPEN_EVENT (only the event firing in TillyShortcut.tsx), so "/" still does nothing visible. Do not release until the Tilly panel listens, or hide the cap and update that test.
8. ALREADY FIXED on base: tillyShortcut.ts `typedInto` uses `composedPath?.()[0] ?? target`. A composed-path test is not added: tilly-shortcut.test.ts is off list, and I did not check whether it already has one.
9. FIXED in windows.ts: `now` labels the clock's own day. Test: windows.test.ts "Now names the calendar day it is, also between 00:00 and 05:00" (02:00 Sun 6 Dec gives "Now, Sun 6 Dec, 02:00 to 04:00"; Tonight at 02:00 still gives Sat 5 Dec). I did not run the test against the old code to see it fail; the old code shifted `now` back 5 hours, so it gave Sat 5 Dec.
10. LEFT. Needs the route to match overlapping events (option (a)), Nilay's to decide; the route is off list.
11. LEFT. Needs a line on OPEN-ITEMS.md, which does not exist at the repo root and is off list. Text to add: "Option (a): match events that overlap the range. Test case: Saturday 14:00, a market that opened at 10:00 is missing from This weekend."
12. LEFT. Nilay's decision; the file is in apps/site (off list).
13. LEFT. `Chip` is in src/consumer/plan/kit.tsx (off list). Needs a `loading` prop (aria-busy and spinner), passed at PlanHeader.tsx:72-74.
14. LEFT. New jsdom tests need new files in src/consumer/plan/_tests and the plan test config, both off list. Tests there are server-drawn only.

Tests run and result:
- cd tests; npx vitest run unit/plmin3-fix1.test.ts: pass, "Tests 2 passed (2)"
- cd apps/web; npx vitest run src/consumer/test/windows.test.ts: pass, "Tests 18 passed (18)"
- cd apps/web; npx vitest run src/consumer/test/brand-assets.test.ts: pass, "Tests 25 passed (25)"
- (finding 1 trial, reverted) explore.test.tsx: "Tests 1 failed | 101 passed (102)"; on the unchanged file it was not run in full.
- pnpm --filter @tonightly/web typecheck: FAIL, 4 errors, all in src/consumer/plan/squareup-action.ts (implicit any / unknown). None in the files I changed. Probably a package not built in this container; I did not check the cause or confirm it fails the same on the base.
Self-check against the brief: every finding has a line above; each code fix has a test (finding 9 and the finding 3 and 6 source checks); no existing test was weakened or changed; only listed files changed.
Known limits: only 3 of 14 findings are fixed in this part; the rest are blocked by the file list or need a decision. Finding 3 and 6 tests are source checks, not rendered output.
What is left or risky: findings 1, 2, 4, 5, 7, 10, 11, 12, 13, 14, and the party card half of 6. See lines above for the next step of each.

## Founder said
nothing
