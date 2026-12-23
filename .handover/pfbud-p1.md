# pfbud-p1 hand-over

Status: finished

Model: sonnet (claude-sonnet-5-6), effort medium.

## Read before landing

**On current main, `/plans/[id]` goes 117 bytes over 300 KB with this branch.** On this branch alone every page
is under.

| `/plans/[id]`, bytes (limit 300,000) | |
|---|---|
| main alone | 299,995 (5 free) |
| main plus this branch | 300,117 |

The cost is the item 2 fix (commits `58e3eaca0`, `b18ab3987`, `b4616a189`). The other commits add nothing to any
page. Either trim `/plans/[id]` by 150 bytes or more first, or land item 2 after a trim. I did not edit that page:
it is not in this task. Then run the first-screen check again.

A likely trim: `/plans/[id]` still loads the 32 KB schema chunk (zod) with its first screen. Loading it later,
as main did for booking, should win far more than needed. Not tried.

## Founder said
- 2026-12-23 07:12 EAT (arrived in the chat, signed by the orchestrator), word for word: "Orchestrator, order 39:
  please start no new tests, builds or other heavy commands until I write 'go on' (about 25 minutes). Let a running
  one finish. Reading, writing and committing may go on; do not end your session for this and do not report
  untested work as finished."
  What I did: started nothing heavy after it. All checks below had already finished, on the final code.

## Base
The branch starts at `76cfb9e5c`, not at current main: the brief forbids merging. Main moved during the run.
`git merge-tree` of the final code with `origin/main` was clean. The combined sizes above come from an export of
that tree.

## What changed, by number
- **pf26-r1 2 (page left open across a new version).** When a file the page needs answers 404, the page reloads
  by itself, at most once in five minutes. If the person has typed something, it does not reload: their text stays
  and it says "Plansy has been updated. Reload this page to carry on." Offline or a server restart still says it
  cannot reach Plansy. New file `apps/web/src/consumer/lib/stale-page.ts`; the venue and night error texts let the
  new message through. No session file touched.
- **pf26-r1 4 (broken page measured "ok").** The check now rejects a page that failed after it answered 200. The
  marker the review suggested would have failed healthy pages (`/sign-in` carries an empty one).
- **pf26-r1 5 (no tests for the lazy download).** Tests for a failed download, the second try and two first calls
  sharing one download.
- **pf26-r1 6 (one test file alone).** `pnpm --filter @tonightly/web test <file>` runs that file and no build.
- **pf26-r1 7 (web image).** Skipped: main already leaves `.next-budget` out. A test now holds it.
- **pf26-c1 1 (API image).** `**/.next-budget` added to `infra/staging/api.Dockerfile.dockerignore`.
- **pf26-c1 2 (booking page).** See below. The page is not changed.

## pf26-c1 2: the booking page
- At this branch's base it is 299.3 KB. The weight that could go was the 32 KB schema chunk, loaded because the
  self-booking calls used the contracts' checks directly.
- **Main has already won it: 240.2 KB.** `SelfBooking.tsx` now loads those calls on first use. That is about
  59 KB, well over the 10 KB asked. Nothing is left for pf35b to do for the 10 KB.

## Tests and shown runs
- Failed first: broken-page test 3 of 5 failed; recovery test had no module, and later the reload-loop case failed;
  one-file test had no module; API image test 1 of 2 failed. The download tests describe behaviour that already
  worked, so I broke the client on purpose: each then failed.
- Final, the diff's tests and those beside them: `Test Files  16 passed (16)`, `Tests  197 passed (197)`.
- Web typecheck clean; eslint clean on the changed folders.
- One file alone: `pnpm --filter @tonightly/web test test/staging-ignore.test.ts`, `Tests  2 passed (2)`.
- Broken pages, real build with two planted pages (removed after): before, both "ok" (157.9 and 157.8 KB); after,
  both "Not measured", exit 1.
- Browser walk, production build, files made to answer 404 as after a deploy: number typed on `/sign-in` stayed,
  with the reload message; `/me` with nothing typed reloaded once; with the file still missing it did not loop.
  The walk first found a reload loop (three reloads), which is fixed and has a test.

## Done when
- Each number has a test or a shown run: **met** (2, 4, 5, 6 tests; 7 and c1 1 test; c1 2 measured).
- All 57 pages still under 300 KB: **met on this branch** (`58 measured, 0 over 300.0 KB; biggest
  /plans/[id]/booking at 299.3 KB`). **Not met on current main plus this branch**: `61 measured, 1 over`, see the top.

Not run: the full web suite, API, phone, database tests, the Playwright flows.

## Left open
- The recovery file is fetched just after each page loads (not part of the first screen). A deploy in that very
  short gap gives the old "can't reach" message.
- A reload keeps typed text from being lost, but not other choices on the page (a tapped chip, say).
- If the reload does not help and the person signs out, only the browser is signed out, as when offline.
- Main's newer lazy imports outside the client (`selfBookingCalls`) do not have this recovery.
- A network error from the lazy client now has an empty internal message, to save bytes; every screen uses its own
  words.

## Line for STATUS.md
- pfbud-p1: PF26 minors 2, 4, 5, 6, 7 and check minors 1, 2 done on the branch. Before landing on main, trim
  `/plans/[id]` (main has 5 bytes free; the new-version recovery needs about 122).
