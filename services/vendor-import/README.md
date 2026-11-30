# Vendor import (B27)

Bought place and review data goes into Plansy cleanly, and comes out again in one step.

**Off by default** (plan/10, 30 Nov 2026). Nothing has been bought. The founder decides after the
coverage test on 10 Jan: the vendor path or a Google Places key, **never both**. This service
refuses to run with both (see "Switches").

It reads files the founder delivers. It never fetches from a vendor, never signs up for anything,
and is not a scraper.

## What it keeps and what it drops

| Kept (licence class `vendor`, source `vendor.apify`) | Dropped at the door, never read |
| --- | --- |
| Name, category, location, address, area, phone, website, hours, price band, open or closed | Reviewer names, IDs, profile links, photos |
| Google rating, review count, rating spread, date checked | Place photos (links expire; we never re-host) |
| Up to 5 review excerpts per place, 300 characters each, contact details removed, shown as "A Google Maps reviewer", **only where the market's review-text switch is on** | Owner replies, review links, machine translations |
| The vendor's place ID (purged with the source) | Anything not named in the plug-in |

A vendor value never beats a venue's own answer, our own checks or open data: the shown value is
recomputed from every source (B08). Labels follow the data plan: "Google rating 4.4 (1,210), via
third-party data, checked 12 Nov". The API reads it through `private.place_vendor_ratings()`,
which applies every switch.

## Run it

Docker only; nothing is installed on the host. Commands run against `DATABASE_URL`, or by
default the test database `tonightly_b27` (never the shared `postgres` one).

```bash
cd services/vendor-import
bash bin/test-db.sh                    # build tonightly_b27 from every migration (about 20 s)
bash bin/test.sh                       # lint and every test, on a fresh tonightly_b27
bash bin/test-db.sh pgtap              # every supabase/tests file on tonightly_b27

bash bin/run.sh source status          # switches and rows per table
bash bin/run.sh source on --founder-decided "18 Jan 2027: coverage test thin, vendor chosen, no Google key"
bash bin/run.sh import inbox/<file>.json --dry-run
bash bin/run.sh import inbox/<file>.json                         # places (Apify Google Maps)
bash bin/run.sh import inbox/<reviews>.jsonl --format apify-google-maps-reviews
bash bin/run.sh refresh inbox/<month>.json                       # monthly ratings and counts
bash bin/run.sh holds list | holds accept <id> | holds reject <id>
bash bin/run.sh apply-decisions                                   # after the admin console decided vendor matches
bash bin/run.sh text-switch KE on|off   ;  bash bin/run.sh text-switch --apply-plan
bash bin/run.sh source off                                        # vendor data off at once
bash bin/run.sh purge --confirm vendor.apify [--takedown <id>]    # cannot be undone
bash bin/run.sh excerpt-takedown list --place <place id>          # one review's notice: find it
bash bin/run.sh excerpt-takedown remove <excerpt id> [--takedown <id>]  # gone now, blocked for good
bash bin/run.sh drill samples/apify-nairobi-500.json --on-a-copy  # the drill, on a copy only
```

Bought files go in `inbox/` (git-ignored). The purchase record and the vendor's terms stay in the
company files, not in git.

## How an import works

One transaction: a failed or stopped run keeps nothing.

1. Read the file (JSON array, JSON lines, or `{"items": [...]}`) through its plug-in.
2. Keep places inside the city's box (`--city nairobi`, or `all`).
3. Match each to our places (docs/product/08 "De-duplication"):
   * the same vendor ID, or nearby (100 m; 300 m for hotels, malls, stadiums), or the same phone or website within 1 km;
   * a score from name, distance, category, phone and website: **0.9 and up** merges, **0.6 to 0.9** goes to a person (the verification queue), below makes a new place;
   * never on our own: a venue inside another (a hotel and its lounge), names equal only once generic words go, chain branches across town, two strong matches.
4. Skip opted-out venues (checked against the vendor's record and our matched place's website,
   Instagram and IDs; whatever the vendor already held about an opted-out place is removed),
   listings removed or held by a takedown, and cities or countries where vendor data is off.
   A hidden listing stays hidden.
5. New places go live as bulk data (like the Overture load). Matched places get the vendor's values as extra field values.
6. Ratings are written; a big jump on a refresh is **held** for a person and the old value stays.
7. Excerpts are replaced only where review text is on; otherwise none is stored.
8. A vendor "closed" on a place we list as open goes to a person (a venue-change item in the admin
   console); it never changes the place by itself. Match items the curator decides in the admin
   console (B21 publishes or merges); `apply-decisions` then adds the vendor's ID, credit and rating.

One run per source at a time (a database lock); a run that stops or fails is logged either way.

## Switches

| Switch | Where | Effect |
| --- | --- | --- |
| Vendor data on or off | Global `app_config vendor_sources` (also the admin console's switch) | Off pauses every vendor source: their values stop being served, new rows are refused (55000), and every place no running source names is hidden. On brings back what the switch paused (not a purged source: `source on` refuses one unless the founder adds `--reopen-purged`) and shows again every place the rule now allows (not one a takedown holds or staff merged away). `source on` needs the founder's decision in words. A new vendor key starts paused |
| Vendor data off in one city or country | `vendor_sources` with scope `city:…` or `country:…` (the console) | Hides there the places no allowed source names, and hides vendor ratings and excerpts there from readers and the API; the importer adds nothing there. A city row wins over its country's. Vendor values that only fill gaps on shared places (a phone, hours) still show there: request to B08 in STATUS.md |
| The one rule | `private.b27_needs_hiding` | A place may be live only if a running source allowed in its market names it. Checked on every switch, by a guard on any change to live, and at commit for new places, so no door (a rejected takedown, the listing switch, a merge undo, a publish) shows a vendor place while vendor data is off |
| Never with a Google key | Start-up check in every command that brings vendor data in | Refuses while `GOOGLE_PLACES_API_KEY` (or `GOOGLE_MAPS_API_KEY`) is set in the shell or the repo's `.env` and vendor data is on. `private.vendor_source_on()` lets other services check too |
| Review text per market | `app_config vendor_review_text`, scope `country:KE` | Off hides excerpts at once (read time), then deletes them and proves none is readable. DECISIONS 25 dates in `vendor_review_text.plan`: on 1 Mar 2027 (closed beta), off 2 Apr 2027 (public launch). B08's `review_text_on` (row policy, importer, nightly deletion, the API's read) treats a due "off" step as off even before any job runs (Nairobi dates; a manual country "on" after that date is respected, a city one is not); `--apply-plan` (daily) applies each step once, deletes the excerpts, and respects later manual changes |
| Jump thresholds | `app_config vendor.refresh_jump` | Rating moves 0.5 stars or more (20+ reviews), count up by half and 50+, count down by a tenth and 10+ |

## Purge and proof

`purge` runs B08's `private.purge_source()`, then proves:

* no row from the source in any table that records one (found from the foreign keys), except
  the records of what happened (run log, purge runs, spot checks);
* no place, outside ID or old version still names the source;
* places another source knows keep their listing and their name, category and location;
* places only the vendor knew are hidden, not deleted, and their row keeps none of the vendor's
  content: a name or location the vendor gave that no running source gives becomes "Listing
  removed" or the city centre, details are cleared, old versions deleted, and such a row never
  comes back unnamed; listings B21 removed that are still linked to the vendor are emptied too.
  Links and Plans that point at them still work;
* signed-out visitors read no vendor rating or excerpt; the map still loads; the API serves nothing;
* the source refuses new rows.

**One review** (a notice from a reviewer or Google, answered within 24 hours): `excerpt-takedown
remove` deletes that excerpt for the place and keeps a hash of its text (never the text) in
`vendor_excerpt_blocks`. A trigger drops any later copy at the door, so no vendor file brings it
back, even after a purge and a new purchase.

The proof goes into `vendor_import_runs`, linked to the purge run (and to the takedown request,
if any). B27's migration also clears held ratings and closes the vendor's open queue items on
any purge, from wherever it is started.

**Drill result, 30 Nov 2026** (made-up 500-venue file on the fixture Nairobi, `tonightly_b27`):
455 places with a Google tile, 1,426 excerpts served → 0 straight after the switch → all deleted;
purge 6 s; 176 shared places kept; 279 vendor-only places hidden; nothing left; new rows refused.
Screens before and after: `screens/README.md`.

## Speed

Import of the 500-venue file: about 6 s. Purge: about 7 s for 455 places. Switching vendor data
off or on runs B08's recompute for every vendor place (about 5 ms each, so minutes for a whole
city) inside one transaction; the importer refreshes table statistics after each import so the
per-place checks plan well. For a city-scale switch, run it from the command line rather than
the console (request to B21 in STATUS.md).

## Add a vendor

Write `tonightly_vendor/formats/<name>.py` with a `Plugin` subclass that reads only the keys it
needs into `VendorPlace` (or `VendorReviews`), register it in `formats/__init__.py`, add a
made-up sample in the vendor's documented shape and a test. Each vendor gets its own source key,
so each can be switched off and purged alone.

## Samples (all made up)

`samples/` holds files in Apify's documented output shape, built on the fixture Nairobi
(`bin/run.sh sample --fixtures <seed>/json/places.json`): the 500-venue import, a month-later
refresh, a reviews-actor file, and the fixture venues as the open-data base
(`seed-open-places`, test databases only). Reviewers are "Made-up Reviewer NNN"; web addresses
end in `.example`.

## Assumptions

* Price bands for Kenyan shillings per person: 1 up to 750, 2 up to 2,000, 3 up to 4,000, 4 above.
* Vendor reliability 0.75; a place's new vendor values carry that confidence.
* Queue items from the vendor are due in 72 hours.
* After a purge, places only the vendor knew stay hidden and scrubbed; a new import would add them
  again as new places only if the founder reopens the purged source (`source on --reopen-purged`).
* A held rating jump is superseded by any later value the refresh writes; an older hold cannot be
  accepted over a newer rating.
