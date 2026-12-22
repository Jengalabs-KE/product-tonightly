# gmread-p1: the Google Maps reader

Status: finished

Run: gmread-p1-a1. Model: Sonnet 5.6. Effort: high (as launched by the brief).
Branch: `oracle/gmread-p1-a1` (commits only, no push).

## Founder said

Nothing. He did not type in this session.

## Result in short

The reader is written and tested. **It cannot collect anything yet.** The one live trial met Google's
"limited view" for signed-out visitors on its first page and stopped. The source is still paused in
staging (read and checked: a run there says SKIPPED and asks nothing). No schedule is installed.

## Tests (only `services/gmaps`)

    168 passed in 0.66s
    ruff check: All checks passed!

Covered: each way the gate stays shut; matching; parsing; hours; takedown and opt-out; the 15 s gap;
the nightly cap; robots.txt; 401, 403, 429, CAPTCHA, consent and login walls; how the browser is
launched (against a fake browser).

Not run: database tests (no migration changed). The write to the database keeps its old SQL and was
not re-run against a real database. The three new reads (`targets`, `nearby`, `optouts`) were run on
staging in a read-only session: 5,973 target places, 133 neighbours for the first, 0 opt-outs.

## The trial (23 Dec 2026, dry run, no database)

| Pages asked (limit 10) | Read | Matched | With hours | With a rating |
| --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | 0 |

Plus one request for robots.txt. **What stopped it:** the search for the first venue (About Thyme)
went straight to its place page, which said "limited view of Google Maps". The job counts that as a
login wall. I did not try again, and no page was saved.

Seen on that page before the stop (not stored, not counted above): name, pin, rating 4.5, 2,813
reviews, hours for seven days (two of them holiday rows), and address, website and phone buttons. No
price. A feature ID, not a `ChIJ` place ID. The page's script made 2 requests to paths robots.txt
refuses a crawler.

So the parsing of a real place page is **not proven**. After the trial I added the one-label-a-day
hours form seen there; it has run on a made-up page only. The price rule has never met a real page.

## For Nilay to decide

1. **Is the "limited view" notice a wall?** The facts we want were on the page behind it. I counted it
   as a wall, because the job must not guess in its own favour. If it is not one, the change is one
   line in `parse.py` (`_WALL_TEXT`), and a second trial is needed. Sign-in, consent, CAPTCHA and
   401/403/429 would still end the run. Signing in is not an option.
2. **robots.txt and the page's own requests.** robots.txt allows the two kinds of page we open. The
   page then asks for other addresses it refuses a crawler. Blocking them would stop the page drawing.

## What I did beyond or differently from the brief

* The owner's decision opens the gate only over terms read as `forbids`. Terms `not checked` stays
  shut even with the decision.
* `clearance.json` now says `allowed: true`. Off means: source paused, no schedule.
* The gap floor went up from 10 s to 15 s.
* A live dry run **without** `DATABASE_URL` asks real pages (at most 10): it is how the trial ran, and
  it reads no kill switch or takedown list.
* New: `Dockerfile`, `seccomp-chromium.json` (Playwright's published profile), `bin/run.sh`, and
  Playwright 1.66.1 in an optional group. The server does not let Chromium's sandbox start outside a
  container. The sandbox stays on. No host setting was changed.
* A page with no `ChIJ` ID is kept under its feature ID (`0x…:0x…`). It will not match a `google` ID
  we may hold in that other form.
* The image `tonightly-gmaps:dev` carries this run's label, so cleanup may remove it. Rebuild with the
  command in the README.

## Dates to watch

The rules check is dated 8 Dec. The gate closes on its own on **8 January 2027** until someone reads
robots.txt and the terms again.

## To show it in the app (a second part)

Changes needed, in this order:

1. **Search score first, before the source is ever un-paused.** In `ranking.refresh_places`
   (`20261201120000_b25_01_search_docs.sql`, the `vendor` block) add `and s.key <> 'google_maps_web'`,
   in a new migration with a database test. Today any unpaused source's rating shapes the score.
2. **Read rules.** Keep the two restrictive policies and `place_sources` staff-only. Add one server
   function, like `private.place_vendor_ratings`, that returns for one live place: rating, count, price
   band, hours, closed status, date read and page link, only while the source is not paused or opted
   out. Call it from `GET /places/:id/ratings` (`outside.ts`) and the place details route. Keep
   `NON_PUBLIC_SOURCE` out of the general credit list; the new block carries its own credit.
3. **Source and date beside each value.** For example "Google Maps 4.4 (1,210), read 23 Dec", with the
   link. The same for hours, price and closed status. Never blended with Plansy's rating. Never copied
   into `places.hours`, `price_level` or `status`.
4. **Hours.** A missing day shows as "not known". `ranking.week_ranges` reads a missing day as closed,
   so these hours must not feed "open now" until that is fixed.
5. **The map.** `apps/web/components/PlacesExplorer.tsx` and
   `apps/mobile/src/features/explore/ExploreScreen.tsx` show a map that is not Google's. No Google
   value on a pin, a map card or a sheet over the map. Only on a place page with no map on screen
   (plan/18).
6. **Closed status.** A person confirms it before our place is marked closed.
7. **Schedule.** A line in `infra/jobs/sources.conf`; exit code 3 is not retried (see
   `docs/runbooks/scheduled-jobs.md`).

**Nights for a first pass.** 5,973 live going-out places, 40 pages a night (unchanged). About **150
nights** if each search goes straight to the place page, as the one trial search did; about **300
nights** if each needs a search and a page. Time per night is about 10 to 15 minutes, so the cap sets
the pace, not the clock. **With the limited view counted as a wall, a first pass never finishes.**
Most-viewed places go first, but staging has no recorded views yet, so today the order is category,
then name. Likely duplicates in our own list (two entries for one bar) will land on the unsure list.

**Proposed DECISIONS row:** | 58 | Showing Google Maps facts | Rating, count, price, hours and closed status show only on a place page with no map on screen, each labelled "Google Maps, read <date>" with a link, never blended, never in the search score, never copied into our own fields | Nilay |
