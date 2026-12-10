# Google Maps public place pages (`google_maps_web`)

This job would read Google Maps public place pages for venue facts: name, address, location,
category, hours, price band, rating and rating count, closed status. It is the frame only. **It makes
no request today**: Google's terms forbid this use, so no browser driver and no page selectors were
written. The job stops before any request, any browser and any database write, and says why.

Source: DECISIONS #46 and plan/19 item 2.14 (b). This part's brief is stricter than #46: the job runs
only where robots.txt **and** the terms allow it. #46's "Nilay accepts the terms-of-service risk"
does not open this gate. Whether to go further is Nilay's call (see "For Nilay" below).

## Source rules check

Checked on **8 December 2026** (`2026-12-08`), logged out, from the jenga-cloud server. Only these
three pages were requested; no place page and no search page was opened.

### robots.txt: allows place pages

<https://www.google.com/robots.txt>. Our crawler falls in the `User-agent: *` group, which says:

```
User-agent: *
Disallow: /maps/
Allow: /maps/place/
Allow: /maps/search/
```

The longest matching rule wins (RFC 9309), so `/maps/place/` pages are allowed. A separate group for
named AI crawlers says `Disallow: /maps`; our product token is not in it.

### Terms: forbid it

Google Maps Additional Terms of Service, Last Modified January 27, 2026:
<https://maps.google.com/help/terms_maps/?hl=en>. Section 2, Prohibited Conduct, says you may not:

> mass download or create bulk feeds of the content (or let anyone else do so)

> use Google Maps to create or augment any other mapping-related dataset (including a mapping or
> navigation dataset, business listings database, mailing list, or telemarketing list) for use in a
> service that is a substitute for, or a substantially similar service to, Google Maps

> copy the content (unless you are otherwise permitted to do so by the Using Google Maps, Google
> Earth, and Street View permissions page or applicable intellectual property law, including 'fair use')

(The terms write "fair use" in double quotes; single quotes here keep the record's JSON simple.)

Google Terms of Service, effective July 30, 2026: <https://policies.google.com/terms?hl=en>. Under
"Suspending or terminating your access", one ground is:

> scraping content that doesn’t belong to you

The same terms forbid "using automated means to access content from any of our services in violation
of the machine-readable instructions on our web pages (for example, robots.txt files ...)". robots.txt
allows place pages, so that line alone would not stop us; the Maps lines above do.

Collecting names, hours and ratings page by page into our places database is building or augmenting a
business listings database from Google Maps content. Plansy's map is a substitute for Google Maps for
going out. So the terms forbid it.

### Verdict

Robots: **allows**. Terms: **forbids**. Job allowed: **no**.

The verdict lives in [`clearance.json`](clearance.json); a test checks that this page and the file
agree.

## How the gate works

The job reads `clearance.json` before anything else. It runs only if the file exists and parses,
names `google_maps_web`, has robots verdict `allows`, terms verdict `allows`, `allowed: true`, and a
check date at most 30 days old. A page that could not be read is `not checked`, which counts as no.
Otherwise: no request, no browser, no database, a message saying why, and exit code 0.

Changing one flag does not make it run: `allowed: true` with terms `forbids` is still no, and even a
record that says yes everywhere stops, because this build has no live reader (`reader.live_reader()`
returns None).

## Commands

From `services/gmaps` (Python 3.12; on the server, the `tonightly-ingest:dev` image has everything):

```
python -m tonightly_gmaps check                       # the verdict and why
python -m tonightly_gmaps run --targets ids.txt       # the one command a scheduler would call
python -m tonightly_gmaps run --targets tests/fixtures/targets.txt --dry-run --fixtures tests/fixtures/pages
python -m tonightly_gmaps takedown --place <uuid> [--request <takedown_requests id>]
python -m tonightly_gmaps takedown --google-id <Google place ID>
python -m tonightly_gmaps purge                       # remove this source everywhere
```

`run` needs `DATABASE_URL` except in a dry run. `--targets` is a file with one Google place ID per
line: places we already have (from the free Places look-up). The job never creates a place.

Order in a run: clearance gate; reader; kill switch; then per place: takedown list, read, shape,
takedown list again (new-ID case), match to one of our places, personal-data scan, write.

## Slow-crawl settings

| Setting | Value | Note |
| --- | --- | --- |
| Gap between pages | 15 s (`--min-gap`) | never under 10 s, whatever is passed |
| Pages a night | 40 (`--page-cap`) | never over 50 |
| After an unreadable page | 600 s back-off | |
| Pushback | stop the run | 401, 403, 429, CAPTCHA, consent or login wall (`ReaderStopped`) |
| User agent | `PlansyPlacesBot/0.1 (public place pages only; honours robots.txt and takedowns)` | honest, no disguise |

A live reader, if Nilay ever clears one, must also: use Playwright for Python (Apache-2.0) with a plain
launch, no stealth or fingerprint package, sandbox on, no cookies kept, no login; read robots.txt at
run time and fetch nothing if it cannot; open only `/maps/place/` pages. It goes in an optional
dependency group. Tests use fakes and install no browser.

## Off and on (kill switch)

Migration `20261212360000_pdgmp_google_maps_web.sql` adds the `google_maps_web` row to
`public.sources`, **paused**. Paused or opted out: the run is skipped (not an error), with no request
and no write. The database also refuses any new row from a paused source (error 55000, B08 part 17).

```sql
update public.sources set paused = true  where key = 'google_maps_web';  -- off (and hides its values at once)
update public.sources set paused = false where key = 'google_maps_web';  -- on: Nilay's decision only
```

Switching it on does nothing while the clearance record says no.

## Takedown

One place: `python -m tonightly_gmaps takedown --place <uuid>` (or `select private.gmaps_web_takedown(<place>, <google id>, <request>)`).
It lists the place in `public.gmaps_web_takedowns`, deletes every value this source gave it, and
recomputes what is shown; other sources' values stay. After that, the place is never read, updated,
re-linked or re-created from this source: the job skips it before reading (by Google ID or our place
id) and after reading (same name within 150 m, for a new Google ID), and a database trigger refuses
this source's rows for a listed place in every table. The job never creates places at all.

Whole source: `python -m tonightly_gmaps purge` runs B08's `private.purge_source()` for this source:
it pauses the source, deletes every row from it everywhere, recomputes winners, and logs the run.
Either step takes seconds, well inside the 24-hour takedown promise.

## What is stored, and where it could show

Venue facts and counts only. No review text, reviewer names, photos, posts or questions and answers:
the record has no field for them. Every text value goes through discovery's phone and email checks;
a name with one refuses the record, another field with one is dropped. A business phone is kept only in
its normalised form, a website only if it is a safe link and not a Google link.

Provenance on every record: source `google_maps_web`, external ID (the Google place ID), page URL,
licence class `public_page`, credit "Google Maps", fetch time, extract version. The `place_sources` row
carries all of it (the ratings row carries the source id); the job writes no field values.

The one library the job ships is psycopg (LGPL-3.0), used unmodified.

**Before the source is ever switched on:** the public search score still averages every unpaused
source's `place_ratings_external` (`ranking` search documents), so a rating from this source would
shape public ranking. Leave this source out there first. The new-ID takedown check also needs the same
name within 150 m, so a renamed place under a new Google ID passes it.

Where values go (plan/18: Google content may not go on a non-Google map):

* **No `place_field_values` row is written, and `private.recompute_place_fields` is never called.**
  Every fact read (name, address, category, hours, price, phone, website, status) stays in
  `place_sources.raw_facts` only, with its provenance. Nothing from here can become a shown value in
  `public.places`. The database rules for hand-written field values (ranking, purge, takedown) stay.
* `place_ratings_external` and `place_external_ids`: the migration adds restrictive read rules, so
  visitors and app users never read this source's rows.
* `place_sources.raw_facts`: staff and service only.

## Tests

```
uv run pytest -q
uvx ruff check .
```

Offline, no database, no browser, made-up venues only. Database tests (for the server gate):
`supabase/tests/pdgmp_google_maps_web_test.sql`.
