Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Added "use client" to AskCard so the web app builds; changed the f02 no-match case to match the page.
Ran the end-to-end specs on a production build: 23 passed, 3 failed (f02 card case twice, weight once). Details below.

Files changed:
- apps/web/app/(consumer)/ask/AskCard.tsx
- apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts
- .handover/pex43-fix3.md
- no migration

Wiring files touched: none

Tests run and result (all through the heavy gate):
- `pnpm --filter @tonightly/web build`: pass. "✓ Compiled successfully in 18.0s", "✓ Generating static pages using 3 workers (21/21) in 3.6s", route list includes "ƒ /ask".
- `pnpm --filter @tonightly/web test`: pass, "Test Files  26 passed (26)", "Tests  366 passed (366)". The brief's "58 expected" is the two Ask test files only; this command runs the whole web package.
- `pnpm --filter @tonightly/web typecheck`: pass, `tsc --noEmit`, no errors.
- `E2E_PROD=1 ... e2e -- f02-home-and-ask lowend-layout weight`: FAIL, "23 passed (2.2m)", "3 failed". The extra `--` made Playwright run all 26 tests, so f03 and f04 ran too (all passed).
  - f02 desktop: home PASS; Ask shows cards FAIL (line 30, expected > 1 card, received 1); no-match PASS.
  - f02 low-end-android: home PASS; Ask shows cards FAIL (same, 1 card); no-match PASS.
  - lowend-layout: PASS on desktop (16.9s) and low-end-android (16.8s).
  - weight: FAIL, two budgets just over:
    - /explore total 462878 bytes, budget under 460800 (452 KB against 450).
    - /ask?q=rooftop%20for%206 JavaScript 276506 bytes, budget under 276480 (26 bytes over).
    - All pages: `/` JS 257, total 399; `/explore` 260, 452; `/events` 251, 412; place 268, 416; event 257, 388; `/ask` 270, 412 (KB).
- Scratch run (desktop f02 only, temporary edits, then restored with git checkout): "3 passed", "1 failed" (the failure was intended).
  - With line 30 loosened to > 0, the whole "Ask shows cards" case passed, so the card count is its only failing check on desktop.
  - A temporary test with a query that does show a card failed on `toHaveCount(0)`: "Expected: 0, Received: 1".
  - The no-match page showed both "Nothing on our list yet for karaoke. Try another area or day. ..." (Tilly) and "Nothing matches all of that." (empty state). The regular expression's first match is Tilly's line.

How the e2e run differed from the brief:
- Port 5180 is held by the staging site (plansy-staging-front-1) and 5187 by another session's proxy. Running there would have tested those, so I used web 5182 and API 5183, and built the web with that API address.
- `E2E_PROD=1` alone does not start a production server (the Playwright config starts `next dev`), so I ran `next start` myself and stopped it afterwards.
- I used my own database `tonightly_pex43fix3` (315 places, 150 events), not the shared `tonightly_web_test`, and dropped it afterwards.
- Playwright started the API itself on 5183. I did not check whether its worker also started.
- Before testing I ran `pnpm install --frozen-lockfile` (ended only on the usual ignored build scripts) and built the workspace packages.

Self-check against the brief:
- Web app builds with the Ask page: yes, build above.
- Unit tests and typecheck pass: yes, 366 and clean.
- No-match case passes on the page as it is and fails if a card shows: yes. It passed in both projects; the card-count check was shown to fail in the scratch run.
- f02, weight and lowend-layout ran with E2E_PROD=1, failures named with numbers: yes.
- Files listed, status finished, committed: yes. Not pushed: the session instruction says commit only, the orchestrator reads this folder.

Known limits:
- The scratch run was desktop only; the later checks of the "Ask shows cards" case were not run on low-end-android.
- The weight overruns were not compared with a build without this change (without it the app does not build).

What is left or risky:
- f02 "Ask shows cards" still fails: "rooftop for 6 tonight" gives 1 pick (Lantern Rooftop) from the seeded data in rules-only mode, and the spec expects more than 1. I did not change it (not in this brief). Someone should decide: either `apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts:30` becomes `toBeGreaterThan(0)`, or the seed or Tilly should give more than one pick.
- weight fails on /explore total and /ask JavaScript (numbers above). "use client" on AskCard sends the card and its UI kit imports to the browser, which may add to /ask JavaScript; this was not measured. /explore is not touched by this part.
- `apps/web/README.md` and the Playwright config do not say that E2E_PROD=1 needs a production server started by hand.

## Founder said
nothing
