Status: finished
Model and effort I ran as: sonnet, high
What I did: Attempt 2 of pguest2-wire. Copied attempt 1's files (from `claude/pguest2-wire-a1-ahspzn`) onto this branch in one commit with this attempt's own trailer (no merge). Re-ran every check; all pass. No code was changed or improved.
Files changed: all of attempt 1's `apps/` changes, copied unchanged: everything under `apps/web/app/(guest)` (README.md, layout.tsx, `p/[code]/{page,loading,error}.tsx`, `guest-api/**`, `_components/guest/**`, `_styles/guest-v2.css`, `_lib/guest/**`, `_tests/guest-*.test.ts`, `_e2e/**` including shots). These are the files attempt 1 brought in from `oracle/pguest` (plain copy), plus its own wiring changes (`backend.ts`, `contract.ts`, `outcome.ts`, `mock.ts`, `guest-wire.test.ts`, `loading.tsx`, `error.tsx`, `fake-api.mjs`, `guest-real.spec.ts`, `playwright.config.ts`). Plus `.handover/pguest2-wire.md`. `git diff --stat origin/claude/pguest2-wire-a1-ahspzn HEAD -- apps` prints nothing.
Wiring files touched: `apps/web/app/(guest)/layout.tsx` and `apps/web/app/(guest)/p/[code]/page.tsx` (copied from attempt 1, unchanged by me).

Tests run and result (from the repo root, or `apps/web` for Playwright):
- `pnpm install --frozen-lockfile`: ended with "Ignored build scripts: esbuild, sharp" (the approval message the brief says is fine); packages installed.
- `pnpm --filter "@tonightly/web^..." build`: pass.
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/web test`: pass. `Test Files  18 passed (18)`, `Tests  206 passed (206)`.
- `pnpm --filter @tonightly/web build`: pass (next build; `/p/[code]`, `/guest-api/[code]`, `/guest-api/[code]/[action]` listed).
- Playwright, from `apps/web`: `PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`: `36 passed (19.2s)`. Ports 5186, 5187, 5188; the run stops its servers when it ends. Without `PW_CHROMIUM` all 36 failed to start only because the browser version Playwright wanted (chromium_headless_shell-1255) is not installed here; the installed one is 1243. That is why `PW_CHROMIUM` is set. No base failures.
- Not run: the API database tests of `oracle/pguest` (not on this branch; no Docker in cloud).

Self-check against the brief:
- The branch holds attempt 1's files and no other change: `git diff --stat origin/claude/pguest2-wire-a1-ahspzn HEAD -- apps` is empty. Base had not changed those paths since 12413b1 (only `.handover` differed), so there was no block.
- Opening a link shows the plan from the real route: `guest-wire.test.ts` (route, URL and token header tests) and `guest-real.spec.ts` "opening a link shows the plan the real route sent, not a mock plan": both pass in this run.
- 'I'm in' then Done shows 'Your pick: <place>': `guest-real.spec.ts` "I'm in, a name, then Done shows 'Your pick: <place>'": passes (phone-390 and desktop-1440).
- 'I can't make it' shows the out state and clears the pick: `guest-wire.test.ts` ("out shows the out state, no place is picked...") and `guest-real.spec.ts` "I can't make it shows the out state and clears the pick, also after a reload": pass.
- A closed plan and a link turned off each show their own state: `guest-wire.test.ts` and `guest-real.spec.ts` ("a link turned off shows its own message and no plan", "a closed (locked) plan shows It's on, with no vote buttons"): pass.
- The mock is never used when TONIGHTLY_ENV is staging or production: `guest-wire.test.ts` ("TONIGHTLY_ENV=staging|production with GUEST_PLAN_MOCK=1 still calls the API", "the mock is on only with the flag and a local or test environment"); also the browser run on port 5188 (staging, flag set) shows the "link expired" message for a mock code: pass.
- The hand-over says `Status: finished` and is pushed: this file, pushed on `claude/pguest2-wire-a2-pqv0ly`.

Known limits (carried from attempt 1, not changed):
- The real API routes exist only on `oracle/pguest` (`apps/api/src/modules/guests/routes.ts`, `packages/contracts/src/guests.ts`). Their database tests have never run. The browser flow uses a stand-in (`_e2e/fake-api.mjs`) written from the contract, so "works in production" needs those routes deployed and `API_URL` set on the site.
- An API that answers 404/405/501 with no guest code still makes the page fall back to the old phone-and-code page (`PlanApp`). Kept on purpose (a decision); the server logs a warning naming the missing route. Showing "can't open this" instead is a one-line change in `p/[code]/page.tsx`.
- With no `API_URL` or `NEXT_PUBLIC_API_URL` on staging or production, the page says "can't open this right now" and logs an error.
- The real API answers 404 `link_gone` for cancelled or expired plans, so "called off" and "ended" copy shows only if the API changes; a called-off plan reads "This link has expired" today.
- `apps/web/app/(guest)/README.md` still says the page waits for G3's routes (out of date). It is on this part's list now, but the brief said not to redo or improve the work, so I did not edit it. Severity: minor (doc mismatch).
- The link card image (`p/[code]/opengraph-image.tsx`) still uses the old preview route; not touched.
- `guest-wire.test.ts` sets `globalThis.React` itself because of the classic-JSX transform in vitest; the vitest config is outside this part's list.

What is left or risky:
- Merge and deploy the API guest routes (`oracle/pguest` API part), run their database tests (`pnpm --filter api test:db`), set `API_URL` on the site, then run `guest-real.spec.ts` against the real API instead of the stand-in.
- Update the (guest) README to describe the wired page.
- Collection: the brief's own commit trailer rule was followed; every commit since the base carries the Part-Token line. I added no co-author line (the brief and CLAUDE.md forbid one).

## Founder said
nothing (checked at the end of the session: no message from Nilay was typed in this session)
