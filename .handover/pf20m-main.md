# pf20m-main: pf20m brought onto main

Status: finished
Model and effort: as named in the brief, medium.
Branch: `claude/pf20m-main-pt6n0l`, made from `origin/main` at `40d5c1d1a`.
Part brought over: `origin/claude/pf20m-fix1-bv3x4v` at `cd0e35062`. Its clean check: `origin/claude/pf20m-c2-review-4444g7`.

## What changed

pf20m's own work only: everything after its merge of pf20 (`8424c39b2`), as one patch on main. pf20's work was not brought again. No database step. 16 files clashed. Every other file took pf20m's change as it was.

## What was settled, clash by clash

| File | Main had | pf20m had | Settled |
|---|---|---|---|
| Today's match line, web `TodayRows.tsx` and phone `today/model.ts`, with their two tests | "49% match · reason", at the right scale (pxlooks) | the reason only, no percentage (U33) | **pf20m's. The two cannot both be kept.** |
| Phone `shell/api.ts` | one retry, only for the same account (`asOneAccount`), and it noted the time of the last answer | no noted time (U27) | main's account rule, without the noted time |
| Phone `RootLayout.tsx` | a second banner (`NotToldBanner`) and the saved time | no saved time (U27) | main's second banner, and pf20m's offline line |
| Phone Ask `OptionCard.tsx` | a "Book" button on the row | source and date on small cards too (U43) | both |
| Web `PlanHome.tsx` | "I decide" and other parts load later, through `later()` | "I decide" loads later, through `next/dynamic` | main's: it already does this and more |
| Web `Pitches.tsx` (imports only) | lighter imports | the price and date helpers (U38) | both |
| Takes test helper | `seen()` | `verifiedDaysAgo` | both |
| Web plan and guest `screen-claims` tests | moved to the one count of who is coming | the same move, other made-up names | main's |
| Web plan `_tests/views.tsx` | draws through `PlanHome` | draws "I decide" by itself, and exports `askedData` | main's way, with `askedData` kept for pf20m's test |
| Web plan snapshots | main's | pf20m's | made again from the merged code; the only difference from main is "about" before three prices |
| `STATUS.md` | main's | pf20m's entry | both; the entry now says it is on main |
| `.handover/pf20m.md` | not there | there | kept |

## Behaviour changed beyond keeping both

**One.** Today no longer shows a match percentage, on web or phone. Main showed one at the right scale since pxlooks; pf20m removes it on purpose (U33). To have it back, change `matchLine` in the two files above.

Everything else is either both sides kept, or a pf20m change listed in `.handover/pf20m.md`.

## Tests run

Every test of each changed package, on local test databases with all 143 migrations.

- contracts: `Test Files  26 passed (26)`, `Tests  359 passed (359)`
- huddle-engine: `Test Files  20 passed (20)`, `Tests  273 passed (273)`
- agents: `Test Files  52 passed (52)`, `Tests  2384 passed (2384)`
- notify unit: `Test Files  15 passed (15)`, `Tests  278 passed (278)`
- notify database: `Test Files  8 passed (8)`, `Tests  118 passed (118)`
- whatsapp service: `Test Files  29 passed (29)`, `Tests  870 passed (870)`
- API, in 4 parts:
  - `Test Files  37 passed (37)`, `Tests  506 passed | 1 expected fail (507)`
  - `Test Files  36 passed (36)`, `Tests  370 passed | 5 expected fail (375)`
  - `Test Files  1 failed | 35 passed (36)`, `Tests  1 failed | 503 passed | 4 expected fail (508)`
  - `Test Files  36 passed (36)`, `Tests  508 passed (508)`
- **API WhatsApp**: `Test Files  10 passed (10)`, `Tests  82 passed (82)`; its `test-offline` folder: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- API modules: takes `Tests  144 passed (144)`, ask `119 passed (119)`, consents `31 passed (31)`, advisory `39 passed (39)`, freshness `20 passed (20)`, seen `20 passed (20)`, editorial `6 passed (6)`
- admin unit: `Tests  131 passed (131)`; admin database: `Tests  156 passed (156)`
- site: `# tests 30`, `# pass 30`, `# fail 0`
- web: `Test Files  162 passed (162)`, `Tests  2489 passed (2489)`
- phone: `Test Files  2 failed | 132 passed (134)`, `Tests  2 failed | 2099 passed | 2 skipped (2103)`
- Type checks and lint: clean in all ten changed packages.
- **Web first-screen check**: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.` The plan page is **296.1 KB** (main: 295.5 KB). `/me` is 299.8 KB on main too.

## What fails

Fails on main too (the same file was run on main at `40d5c1d1a`):

- API `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Run at about 21:10 Nairobi time. The file is already in `docs/OPEN-ITEMS.md` as failing in the evening.
- Phone `src/ui/__tests__/screens.test.tsx`, "Ask (answer)". Main's "Book" button is missing from the stored snapshot. With the snapshot updated for a look, the button was the only difference, so pf20m adds nothing to it. Not updated here: it is main's, and the brief says change nothing wider.

Failed once, not on main, and passed when run again:

- Phone `me/__tests__/screens.test.tsx`, "off then on brings WhatsApp back too". Failed in the full phone run with other suites running beside it. Run again with one other file, it passed here and on main. pf20m does not change that file.
- API WhatsApp `huddle-parity` (2,000 random plans) went over its 5-second limit once under load. With a 30-second limit it passes, here and on main.

## Done when

- Branch from `origin/main`: done.
- Only this part's own work: done. Each changed file was compared with pf20m's own change; the differences are the clashes above, and four test files where main already had the same lines.
- Both behaviours kept: done, but for the match percentage.
- All tests of each changed package, API WhatsApp tests, type checks, web first-screen check: done.
- Say what fails on main too: done.

## Known limits

- `i-decide-lazy.test.tsx` still passes, but it no longer proves that the view is fetched on demand: main's test helper fetches the late parts first. Main's `later.test.tsx` covers late loading itself.
- `/me` has 0.2 KB left before the limit. That is main's.
- Not run: the browser journey, the Playwright specs, the database SQL tests (no database step here), the phone's own API tests (`test:api`), a real phone.
- Main moved by two commits during this work (`909259897`, `1a34c5bd4`). A trial merge with them has one conflict, in `STATUS.md` only, where both sides add an entry at the top: keep both. They are not in this branch, and the merged result was not tested.

## What is left

- Land this branch.
- Nilay's five questions and the open minors, in `.handover/pf20m.md` and `.review/pf20m-r1.md`.
