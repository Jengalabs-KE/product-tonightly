Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the 11 reviewed files from dfea672, then fixed major 2 (read on past visit-only pages, max 3 a go; More Takes under the empty state) on web and phone.
Fixed major 1: web merge, reaction lock, name fill-in and delete moved into plain functions in `_lib/feed.ts` with node tests; phone tests added for failed delete, failed More Takes and a repeated Take.
Files changed: apps/web/app/(consumer)/takes/_lib/feed.ts, _components/TakesFeed.tsx, _tests/feed.test.tsx; apps/mobile/src/features/takes/Feed.tsx, __tests__/pb7takes.test.tsx; apps/mobile/src/features/me/__tests__/b17Fake.ts (plus the unchanged copy of Composer, TakeBlock, compose.ts, compose.test.tsx from dfea672); .handover/pb7rev-fix1.md
Wiring files touched: none
Tests run and result:
- web takes vitest (--config takes/vitest.config.ts): pass. "Test Files 3 passed (3) / Tests 61 passed (61)"
- mobile vitest (src/features/takes/__tests__ + me/__tests__/seen.test.tsx): pass. "Test Files 5 passed (5) / Tests 53 passed (53)"
- typecheck web + mobile: pass ("apps/web typecheck: Done", "apps/mobile typecheck: Done")
- lint web + mobile: pass ("apps/web lint: Done", "apps/mobile lint: Done")
Self-check against the brief:
- Web read-on, cap 3: feed.test.tsx "page 0 with no Takes ... reads on", "stops at 3 pages a go and next ends at the last page read" (next = 3), "stops when pages run out".
- Web empty state More Takes only while nextPage set: feed.test.tsx "the empty state shows More Takes while a next page is set, and not when it is not" (renders TakesFeedView).
- Phone page 0 only visits loads on, and after the cap More Takes under the empty state: pb7takes.test.tsx two cases.
- Visits-only next page on tap, both apps: web "a tap on More Takes whose next page holds only visits ..."; phone "a tap on More Takes whose next page holds only visits ...".
- Web no repeats and error line keeps rows: "adds no Take already shown", "a page that only repeats Takes reads on", "a failed More Takes gives the plain error line and keeps the rows".
- Web reaction lock refuses a second call and releases after failure: "the reaction lock" two cases.
- Web failed delete keeps the card: "a failed delete leaves the card in place".
- Web late name does not bring back a deleted card: "a late place name fills in ... does not bring back a deleted one".
- Phone failed delete, failed page 1, repeated Take: three cases in pb7takes.test.tsx (fake got `failing` routes and `seenScript` pages).
Known limits:
- The web reaction lock is now a ref (no re-render when it frees), as it was never drawn on screen.
- A More Takes read replaces the friends state with the merged rows, so a reaction that lands while the read is out is not kept on screen until reload (same as before for the phone).
- On the phone, if the first load's later page fails, the whole friends load shows the load error (page 0 is not kept). More Takes failures do keep page 0.
- Findings 3 to 9 of the review are minors and were not touched.
What is left or risky: nothing

## Founder said
nothing
