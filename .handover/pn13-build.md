Status: finished
Model and effort I ran as: Sonnet 5.5 (sonnet), high
What I did: Added the store-build marker `EXPO_PUBLIC_STORE_BUILD=1` to the `production` profile only, read in `shell/storeBuild.ts`.
With it on, the picks fixture, the Tilly fixture, made-up posters and the fixture link reader are all off, whatever other variables are set.
Added tests, changed the plansy-build test to expect exactly the marker, and added a "Demo reviews are staging only" section to the release doc.

Step 2.1 list: every way made-up data can reach a screen (non-test, non-dev code under apps/mobile/src)
1. Picks shelf: `TillyPicks.tsx` uses `fixturePicksPort()` (made-up ratings, "Plansy" review source) when `picksFixtureAllowed()` (dev build or `EXPO_PUBLIC_PICKS_FIXTURE=1`). Now shut by the marker.
2. Tilly: `useTilly.ts` `tillyMode()` returns the fixture when `EXPO_PUBLIC_TILLY=fixture`. Now live whenever the marker is on (also guarded inside `makeTilly`).
3. Posters on the Ask sheet: `AskScreen.tsx` used `fixturePosters` when `EXPO_PUBLIC_TILLY=fixture` or `!hasRoute("createSubmission")`. Now goes through `appPosterPort()`.
4. Posters in the Tilly sheet and the link cards: `useLinksAndPosters.tsx` had the same rule. Now `appPosterPort()`.
5. Link reader: `useLinksAndPosters.tsx` used `fixtureLinkReader` (made-up pages) when `EXPO_PUBLIC_TILLY=fixture`. Now `appLinkReader()`, which gives the closed reader in a store build.
6. Dev-only, not reachable from a store build: `features/me/dev/seed.ts` `seedDemo` (only `preview-b17.mjs` calls it, against a private preview database); `packages/fixtures` seed (writes JSON and SQL files, not run by the app); maestro and `dev/*.mjs` walk scripts.
7. Other rating or review text in the app (place, search, explore, night, takes) reads from the API, not from fixtures. No fixture import found there.

What the store build does when the submission route is missing (`!hasRoute("createSubmission")`):
- Ask screen "Send us an event" sheet: gets a closed port. Choosing a photo or pasting a link ends with the plain line "Sending events isn't switched on in this version yet." Nothing is read and no made-up event is shown.
- Tilly sheet poster cards: port is null, so the card shows the existing "can't read this poster" line (`POSTER_WORDS.noPort`).
- Pasted links: the closed reader gives the existing one plain line.
- If the route exists, the store build uses the live poster port, even with `EXPO_PUBLIC_TILLY=fixture`.

Files changed:
- apps/mobile/eas.json
- apps/mobile/src/shell/storeBuild.ts (new)
- apps/mobile/src/features/tonight/picks/fixtureGate.ts
- apps/mobile/src/features/ask/model/useTilly.ts
- apps/mobile/src/features/ask/AskScreen.tsx
- apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx
- docs/store/eas-release.md
- apps/mobile/src/shell/__tests__/plansy-build.test.tsx
- apps/mobile/src/shell/__tests__/storeBuild.test.ts (new)
- apps/mobile/src/features/tonight/__tests__/tillyPicks.test.tsx
- apps/mobile/src/features/ask/__tests__/ports.test.ts
- apps/mobile/src/features/ask/anywhere/__tests__/store-build.test.ts (new)
- .handover/pn13-build.md

(`TillyPicks.tsx` needed no change: it already asks `picksFixtureAllowed()`.)

Wiring files touched: apps/mobile/eas.json (the `production` profile `env` gets `EXPO_PUBLIC_STORE_BUILD: "1"`; `preview` and `preview-aab` untouched).

Tests run and result:
- `pnpm install --frozen-lockfile` and `pnpm --filter "@tonightly/mobile^..." build`: pass.
- `pnpm exec vitest run` (from apps/mobile) on plansy-build.test.tsx, storeBuild.test.ts, tillyPicks.test.tsx, ports.test.ts, store-build.test.ts, links-cards.test.tsx, screen.test.tsx: pass.
  Last lines: `Test Files  7 passed (7)` / `Tests  185 passed (185)`.
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors). One error in my new test was found on the first run (image type) and fixed.
- `pnpm --filter @tonightly/mobile lint`: pass (`eslint .`, no output).

Self-check against the brief:
- production carries the marker and nothing else; preview and preview-aab do not: `plansy-build.test.tsx` asserts `production.env` equals `{EXPO_PUBLIC_STORE_BUILD:"1"}` and both preview profiles have no `env`. The no-secrets checks still pass.
- Marker on, PICKS_FIXTURE=1, also dev true: `tillyPicks.test.tsx` case "the store build never draws the fixture": `picksFixtureAllowed(true, true)` is false, and a mount with the flag and the stubbed marker draws no shelf and no made-up text.
- Marker on, TILLY=fixture: Tilly is live: `ports.test.ts` ("the store build is live even with EXPO_PUBLIC_TILLY=fixture"), through arguments and through stubbed real variables.
- Marker on, TILLY=fixture or route missing: no made-up posters or link reader results: `anywhere/__tests__/store-build.test.ts` (poster port is live or null, never the fixture; closed port rejects with the plain line; reader refuses the pages the fixture would read).
- Marker off unchanged: the existing cases in tillyPicks, ports, links-cards, screen and plansy-build still pass; new cases check marker off still gives the fixture.
- Every other path from 2.1: items 1 to 5 shut and tested. Item 6 is dev-only tooling (named in the doc and under limits). Item 7 reads the API.
- Doc section "Demo reviews are staging only" in `docs/store/eas-release.md`: read it after writing.
- Hand-over is `Status: finished` and pushed.

Known limits:
- The tests stub the variable and call the functions. I did not run a real EAS build or a bundler run to see the marker inlined (brief forbids EAS). The marker is read as a literal `process.env.EXPO_PUBLIC_STORE_BUILD`, as the other `EXPO_PUBLIC_*` reads are.
- `AskScreen` uses `appPosterPort` and `closedPosters` imported from `useLinksAndPosters.tsx` (the only allowed place to put them). A screen-level test of the closed sheet in a store build was not added; the pure functions are tested.
- `EXPO_PUBLIC_BOOKING_TEST_MODE=1` (plan/data/bookingPort.tsx) can still switch on the booking test mode in a release build. It makes no reviews or ratings, so it is outside this part.
- A person could still build the `production` profile with the marker removed from eas.json; the plansy-build test fails if so.

What is left or risky:
- Nothing in the allowed files. `seedDemo` (features/me/dev/seed.ts) can write made-up Takes into whatever database `preview-b17.mjs` points at via `DATABASE_URL`. The script builds its own local config (`TONIGHTLY_ENV: "local"`), so it does not touch production today. Exact fix if wanted: make `seedDemo` refuse to run unless the database host is local (check `new URL(url).hostname` is `localhost` or `127.0.0.1`). That file is not in this part's list, so I did not change it.
- `packages/fixtures` seed writes JSON and SQL files; nothing runs them against a database.

## Founder said
nothing
