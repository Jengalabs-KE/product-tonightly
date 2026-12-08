Status: finished
Model and effort I ran as: opus, medium

What I did: `GET /places/:placeId/ratings` now also returns `outside` (the one outside rating from `private.place_vendor_ratings`, checked again by a pure parser in `outside.ts`) and `reviewsLink` ("Read reviews on Google Maps", built only from a `place_external_ids.system = 'google'` ID while the `google` source is not paused or opted out). Both are optional in the contract.
Web and phone show an outside row or tile with source label, number, count and "via ..., checked <date>", plus its link. They show credited excerpts under the Takes on the reviews view, and the Google Maps link when there is no outside row. Nothing is averaged. An answer without the new fields renders as before.

Files changed:
- apps/api/src/modules/takes/outside.ts (new)
- apps/api/src/modules/takes/contract.ts (OutsideExcerpt, OutsideRating, ReviewsLink; `outside`, `reviewsLink` optional and nullable on PlaceRatings)
- apps/api/src/modules/takes/takes.ts (getPlaceRatings)
- apps/api/src/modules/takes/README.md ("Ratings shown" row)
- apps/api/test/outside-ratings.test.ts (new, pure)
- apps/api/src/modules/takes/test/takes.test.ts (new "outside ratings" describe, database)
- apps/web/app/(consumer)/_lib/takes.ts, apps/web/app/(consumer)/_lib/TakesPanel.tsx, apps/web/app/(consumer)/_lib/test/consumer.test.ts
- apps/mobile/src/features/place/PlaceScreen.tsx, apps/mobile/src/features/place/ReviewsTab.tsx
- apps/mobile/src/features/explore/__tests__/hubFake.ts (a `ratingsExtra` object tests can fill), apps/mobile/src/features/explore/__tests__/screens.test.tsx

Wiring files touched: apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx (one line: passes `ratings.ratings?.outside` to TakesPanel)

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed; pnpm then exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not approved). This did not affect any check below.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/outside-ratings.test.ts`: pass
    Test Files  1 passed (1)
         Tests  18 passed (18)
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/_lib/test/vitest.config.ts"`: my 6 new tests pass; 1 test fails, and it fails the same way on the base without my change (see "What is left or risky"):
    Test Files  1 failed | 1 passed (2)
         Tests  1 failed | 90 passed (91)
    FAIL consumer.test.ts > consumer pages use real routes > each data page reads from the API
    expected { p: 'explore/page.tsx', api: false } to deeply equal { p: 'explore/page.tsx', api: true }
  Base (git stash, same command): Tests  1 failed | 84 passed (85), the same assertion.
- `pnpm --filter @tonightly/mobile exec vitest run src/features/explore/__tests__ src/features/place/__tests__`: pass
    Test Files  7 passed (7)
         Tests  131 passed (131)
  (Workspace packages must be built first: `pnpm --filter "@tonightly/api^..." --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`.)
- `pnpm turbo run lint typecheck --filter=@tonightly/api --filter=@tonightly/web --filter=@tonightly/mobile`: turbo cannot start child processes in this cloud container ("Exec format error (os error 8)" on every task, before any of my code runs). I ran the same package scripts through pnpm instead:
    `pnpm --filter @tonightly/api --filter @tonightly/web --filter @tonightly/mobile --no-bail run typecheck`: apps/api Done, apps/web Done, apps/mobile Done
    `pnpm --filter @tonightly/api --filter @tonightly/web --filter @tonightly/mobile --no-bail run lint`: apps/api Done, apps/web Done, apps/mobile Done

Database tests owed (server gate):
- apps/api/src/modules/takes/test/takes.test.ts: the new describe "outside ratings (plan/19 row 2.7)" (6 cases), plus the existing "ratings" cases, which now also call the vendor function and the Google ID read
- apps/api/src/modules/takes/test/moderation.test.ts (calls getPlaceRatings; not changed, but the route changed)

Self-check against the brief:
- Parser keeps good items and drops malformed ones, non-https links and extra fields such as a reviewer's name: done. Tested in apps/api/test/outside-ratings.test.ts ("parseOutside keeps good items", "drops malformed items", "excerpts").
- No more than one outside source and 5 excerpts: done. Tested in the same file ("at most one outside source", "keeps at most 5"); the contract also refuses more than 5.
- Switches off gives `outside: null`; text switch off gives the number without excerpts; a paused source gives neither number nor link: written in takes.test.ts and owed to the server gate. Pausing the vendor source removes the number. Pausing or opting out the `google` source removes the link.
- Outside numbers never change the Takes or Friends numbers: written in takes.test.ts ("outside numbers never change ..."), owed.
- Web shows the outside row and credit when present, the Google Maps link when not, and still renders an answer without the new fields: done. Tested in consumer.test.ts ("outside rating on the place page", 6 cases, all pass). These are reader and wording tests; the test file is .ts and does not render React.
- Phone does the same: done. Tested in screens.test.tsx (4 rendered cases on PlaceScreen: older answer, outside tile + link + excerpts, Google Maps link only, non-https dropped).
- Hand-over lists the database tests owed, says finished, and is pushed: yes.

Known limits:
- Which IDs count as Google place IDs: on main only `place_external_ids.system = 'google'` holds them (b08_03 seeds source `google`, "place ID only"). Vendor IDs (`fixture-vendor` uses `fxv-...`; real vendor keys) are never sent to Google. An ID must also be 16 to 512 characters of letters, digits, `-` and `_`.
- The database function builds the outside row's `moreUrl` from the vendor's own external ID as if it were a Google place ID. The API does not trust that: it drops any google.com link from the function and uses the `reviewsLink` URL instead (or no link when no Google place ID is stored). A non-Google https link passes through.
- The Google link is the public Maps URL (`/maps/search/?api=1&query=<name>&query_place_id=<id>`). No key, no Google API call.
- An excerpt longer than 1,000 characters is dropped, not cut.
- The web excerpts block sits under the Takes in the "Takes" tab. The phone puts it at the end of the Reviews tab. Plain kit parts, no redesign.
- takes.test.ts switches the global `vendor_sources` and `country:KE vendor_review_text` flags inside each case and puts them back in `finally`. The "review text on" case depends on `vendor_review_text.plan`. After 2 Apr 2027 that plan step turns text off for KE unless the flag was set after that date, so the case may then need its date or plan row pinned.

What is left or risky:
- No free review API is wired (plan/18: no free API gives review text we may show without a reviewer's identity, or keep). Today an outside number appears only if Nilay switches vendor data on, and excerpts only with the review-text switch too. Otherwise the page shows our Takes, Friends and the Google Maps link.
- Nilay's decision D2: a Google Cloud billing account and a Places key, to show the live Google rating and count. Not built and no key added. Per plan/10, the vendor path and a Google key cannot both be on, so D2 and the vendor switch are one either/or choice (due 10 Jan). D3 stands: no Google review text from the API.
- The web check "each data page reads from the API" is already red on the base for `explore/page.tsx` (not my file). Output above.
- `pnpm turbo` cannot spawn tasks in this cloud container (Exec format error). On the server, run the brief's turbo command as written.
- Off-list change I did not make: none needed.

## Founder said
nothing
