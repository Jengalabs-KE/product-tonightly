# pwfix-venueweb (web venue pages)

Status: finished

Model and effort: as the brief set them (effort medium). No helpers or sub-sessions.
Base: origin/main at 232fbb6a3.

## What changed (majors from .review/pwalk13-r1.md)

- **M1, public page stays old.** The public place page's reads (place, Takes, ratings, dishes) now carry a tag for that place.
  After a listing save, "Still right", a reply or a reply taken down, the venue page calls the new web route
  `POST /api/places/[placeId]/refresh`. The route drops the tag only when the API shows the venue's listing to the caller
  (its team). The venue is told "live on your page now" only after that worked. If it failed, the words say
  "up to 10 minutes" (listing) or "up to 5 minutes" (replies).
- **M2, claim code expiry.** Now "The code works until Thursday 31 December, 3:06."
- **M4, reply not shown.** The place page reads the venue's reply and shows it under the Take, as "The venue replied".
- M3 (venue terms) not touched: it needs the founder's facts.

## Tests

Each new test was run before the fix and failed (9 failed, 9 passed, and the route test file failed with no route to import).

After the fix:

`npx vitest run "app/(venue)" "app/(consumer)/_lib" "app/(consumer)/places" "app/api/places" test/stale-page test/places test/next-config` (in apps/web)

    Test Files  22 passed (22)
          Tests  305 passed (305)

- Type check (`tsc --noEmit` in apps/web): no errors.
- Lint (eslint on app/(venue), app/(consumer)/_lib, app/(consumer)/places, app/api, src/consumer/lib): no findings.
- Web first-screen check (`node scripts/first-screen-check.mjs`):
  `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`
- One-off check on the production build with a made-up stand-in API (script not committed):
  after a change the page stayed old; after a stranger's refresh (403) still old; after the team's refresh (204)
  it showed "Closed for now" and the reply at once.
- The full suite was not run, as the brief says.

Turbo would not start here ("Exec format error"), so the packages the web app needs were built with `pnpm --filter`.

## Done when

- M1, a saved change shows at once or the words say how long: done, both.
- M2, the expiry shows the day: done.
- M4, the reply shows under the Take on the venue's page: done.
- M3 not touched: done.
- A test that failed first for each: done.
- Tests of changed files and neighbours: done. Type checks: done. Web first-screen check: done.

## Known limits

- The refresh clears the one web server that answers. With several servers and no shared cache, the others keep the old page
  for up to 10 minutes. Not checked on the real hosting.
- Only the place page is refreshed. Lists (Explore, map, search) and share cards keep their own cache times.
- A new Take from a guest can still reach the public page about 5 minutes late (noted in the walk, not one of the majors).
- A change to booking requests on WhatsApp does not refresh the page.
- The phone app was not touched.

## What is left

- M3 and the minors in the walk report.
- A walk of the three fixes in a real browser, with the real API.
