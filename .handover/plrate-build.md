Status: finished
Model and effort I ran as: opus, medium

What I did: built ratings by source (RS) as shared logic in `ranking` and drawn blocks in both UI kits. Each source has its own labelled row: Friends, Plansy Takes and one outside rating (Google). A row's number is only ever its own source's number. Rows link out to the source's page; with the vendor off, the block shows "See on Google Maps" and "See on TripAdvisor" (no key needed).
The place page block has loading, empty, error and ready states, plus a one-line card rating ("★ 4.4 Plansy (38)"). The outside rating is read through the existing `private.place_vendor_ratings` SQL function (vendor stays paused, so it returns nothing today). Tests use the shared fixture world.
Not wired into the app screens or API routes: `apps/**` and `src/index.ts` are outside this part's files (see "What is left").

Files changed:
- packages/ranking/src/ratings/bySource.ts, read.ts, index.ts, ratings.test.ts, vitest.config.ts
- packages/ui-web/src/ratings/Ratings.tsx, types.ts, states.ts, stories.tsx, index.ts, ratings.test.tsx, vitest.config.ts
- packages/ui-native/src/ratings/Ratings.tsx, types.ts, states.ts, stories.tsx, index.ts, ratings.test.tsx, vitest.config.ts
- .handover/plrate-build.md

Tests run and result (cloud container, 2 Dec 2026):
- pnpm install --frozen-lockfile: packages installed. It exits 1 on ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts not approved). That is an existing setup issue; I did not change it.
- Base note: before any change, `ranking` tests failed 2 files and typecheck failed because `@tonightly/geo` and `@tonightly/fixtures` had no `dist`. I ran `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/fixtures build` (local build output, not committed), then everything below passed.
- ranking: typecheck pass (0 errors); `pnpm test`: Test Files 8 passed (8), Tests 85 passed (85); ratings: `pnpm --filter @tonightly/ranking exec vitest run --config src/ratings/vitest.config.ts`: Test Files 1 passed (1), Tests 20 passed (20); lint pass (exit 0)
- ui-web: typecheck pass (0 errors); `pnpm test`: Test Files 5 passed (5), Tests 294 passed (294); ratings: Test Files 1 passed (1), Tests 12 passed (12); lint pass (exit 0)
- ui-native: typecheck pass (0 errors); `pnpm test`: Test Files 6 passed (6), Tests 348 passed (348); ratings: Test Files 1 passed (1), Tests 12 passed (12); lint pass (exit 0)
- No CI and no GitHub Actions were run.

Self-check against the brief:
- Each rating shows its source label: `ratingsBySource` puts a non-empty `source` on every row and starts each spoken line with it. Tests:
  - ranking `ratings.test.ts`: "each rating shows its source label" › "friends, Plansy Takes and Google rows each carry their own label, in that order", "New on Plansy: no number under 5 Takes, still labelled" and "the card line names its source"
  - ui-web `ratings.test.tsx`: "ready: Friends, Plansy Takes and Google rows, each with its label…", "every row in every state has a visible, non-empty source label" and "the card line names its source"
  - ui-native `ratings.test.tsx`: the same three tests
- Ratings are never averaged together: no function takes a mean, and each row's value comes from its own input alone. Tests:
  - ranking: "a Plansy 3.0 and a Google 5.0 stay 3.0 and 5.0: no 4.0 anywhere"; "property: every row's number is its own source's number…" (fast-check, 300 runs); "shows at most one outside rating…"; the fixture-world test (50 fixture vendor ratings, each kept apart from Takes)
  - ui-web and ui-native: "draws only each source's own number, and no combined one" and "a row/tile with no number shows a dash, not a number from another source"
- Link-outs (the goal):
  - ranking: "the outside row links to its own page", "no outside rating (vendor off): Takes plus See on Google Maps and See on TripAdvisor", and "a non-https or broken source link is dropped…"
  - kits: "the outside row/tile … links/opens its own page, tracked" and "vendor off: See on Google Maps and See on TripAdvisor"
- Loading, empty and error states: ranking "loading, error and ready" and "empty: no friends, no Takes, no outside rating". Each kit has a test for loading, error (with Try again) and empty.
- Tests cover each line above: yes, named above.
- Hand-over says Status: finished and is pushed: yes, this file, on claude/plrate-build-a1-6d7u0b.

Known limits:
- Brief Step 2 asks for "routes and screens … on real routes". The files this part may touch are only `packages/*/src/ratings/**`, so I built no API route or app screen. The pieces are ready for the integrator:
  - API: call `readOutsideRatings(db, placeId, market)` and add the result as `outside` next to `getPlaceRatings` (the p1wire API serves only Takes and Friends today).
  - Phone: replace the `Ratings` tiles in apps/mobile/src/features/place/PlaceScreen.tsx with `ratingsBySource` and `RatingsBySource`.
  - Web: put `RatingsBySource` on the web place page; the e2e spec f03 already expects the "Ratings by source" heading.
  - Index files: add `export * from "./ratings/index.js"` to ranking/src/index.ts and `export * from "./ratings"` to the ui-web and ui-native src/index.ts.
- `ranking`'s tsconfig.build includes all of `src`, so `pnpm build` also emits the ratings test and vitest config into dist (harmless; the buzz folders in the kits do the same). Fixing it needs a tsconfig change outside this part's files.
- The kit types (`*Like`) repeat the ranking shapes, because the kits do not depend on ranking (same pattern as buzz). A ranking test pins the exact sample words the kits use.
- Gallery stories exist (`ratingsStories`), but they are not added to the gallery files (outside this part's files).
- The outside label comes from the SQL function ("Google"). If Nilay picks a Google Places key on 10 Jan instead of the vendor, that service must return the same item shape; `preferOutside` picks it by source key.
- Not checked in a browser or on a device; checked with jsdom and react-native-web only.

What is left or risky: the wiring listed above (API field, mobile and web place pages, index re-exports, gallery). Nothing else.

## Founder said
nothing
