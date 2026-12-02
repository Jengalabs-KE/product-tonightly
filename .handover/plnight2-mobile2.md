Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Brought in the reviewed night feature from oracle/plnight (night paths only), then took the earlier attempt's (claude/plnight2-mobile-a1-kl504k) refusal logic and ride-link note and tests.
Wired the refusal words into the Home safe screen, which the earlier attempt never did: 409 says "This plan was called off", 403/404 say "You're no longer on this plan", neither retries; only a network error says "couldn't reach Plansy" and retries.
Bolt and Little stay on the maker's home page (no public destination link; see Known limits).
Files changed:
- apps/mobile/src/features/night/** from origin/oracle/plnight (first commit; stk.ts removed as there)
- apps/mobile/src/features/night/data/homeSafeTell.ts (outcomes: told / waiting / called-off / left; refusals never retry)
- apps/mobile/src/features/night/screens/HomeSafe.tsx (shows the refusal words; no "Try again now" for a refusal)
- apps/mobile/src/features/night/logic/links.ts (comment: why Bolt and Little carry no venue; dated check)
- apps/mobile/src/features/night/__tests__/homesafe-errors.test.ts (new), ride-links.test.ts (new), screens.test.tsx (3 new screen tests)
- .handover/plnight2-mobile2.md
Tests run and result (all through the heavy gate):
- pnpm --filter @tonightly/mobile test: pass. Test Files 26 passed (26); Tests 439 passed (439)
- pnpm --filter @tonightly/mobile typecheck: pass (tsc --noEmit and tsc -p tsconfig.node.json, no output)
- pnpm --filter @tonightly/mobile lint: pass (eslint ., no output)
- pnpm install --frozen-lockfile: packages installed; pnpm then stopped with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts), which is the base setup, not my change. I built the four workspace packages the mobile app needs with `pnpm turbo run build --filter='@tonightly/mobile^...'` (dist/ is git-ignored).
Self-check against the brief:
- 409 shows 'This plan was called off' and does not retry: homesafe-errors.test.ts "409 says the plan was called off, and is not retried" (data layer) and screens.test.tsx "409 on 'I'm home' says the plan was called off, offers no retry and sends nothing more" (screen: note text, no tell-again button, one route call after 50 ms).
- 403 and 404 show 'You're no longer on this plan' and do not retry: homesafe-errors.test.ts (data layer, both statuses) and screens.test.tsx "%i on 'I'm home' says the person is no longer on the plan, with no retry" for 403 and 404.
- A network error still shows 'couldn't reach Plansy' and retries: homesafe-errors.test.ts "a network error is 'waiting' and is tried again", "the timer keeps trying on a network error until it gets through", "server trouble, a busy server and a plain Error are not refusals: they retry"; screens.test.tsx "'I'm home' with no connection is kept ... sent once Plansy can be reached".
- Bolt and Little carry the venue's place, or the hand-over says why they cannot: they cannot (see Known limits); ride-links.test.ts "Bolt and Little open the app maker's home page, with no unpublished parameters" pins that, and "Uber carries the venue's pin and name" pins Uber.
- Tests cover each line above: names listed here.
- Review minor homeSafeTell.ts:43 (the route's own refusals counted as "couldn't reach"): fixed by the outcome split. Review minor links.ts:51: handled as above.
Known limits:
- Bolt and Little: neither documents a public link or app scheme that takes a destination (checked from the repo's own notes and what the earlier attempt recorded on 2 Dec 2026; I did not browse the web in this headless run). So their buttons keep the home page, `fillsDropOff: false`, and the card shows the venue's address to paste. The comment in links.ts says to add a format in `rideLinks` if either publishes one. Mac device check of all three links still owed.
- A refusal is remembered in memory for this run only; a restart asks the route once more on the next tap or the next retry pass. That is intended (the person may have rejoined) and tested.
- The refusal is shown on the Home safe screen only; no other screen reads it.
What is left or risky: nothing else. The screen's refusal path was not checked in a phone-size browser walk, only in the jsdom screen tests.

## Founder said
nothing
