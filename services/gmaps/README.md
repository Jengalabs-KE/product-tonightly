# Google Maps public place pages (`google_maps_web`)

This job reads Google Maps public place pages for venue facts: opening hours, rating, number of
reviews, price band, closed status, and the address, category, business phone and website beside them.
**Google's terms forbid this.** The owner decided to do it anyway (below). The source is **paused** in
the database and **no schedule is installed**.

**State on 23 December 2026: it cannot collect anything yet.** The one live trial met a wall on its
first page, Google's "limited view" for signed-out visitors, and stopped (see "The trial").

Source: DECISIONS #46 and plan/19 item 2.14 (b).

## Source rules check

Checked on **8 December 2026** (`2026-12-08`), logged out, from the jenga-cloud server. Only these
three pages were requested for the check. It is good for 30 days: from 8 January 2027 the job stops
until a person reads robots.txt and the terms again and updates [`clearance.json`](clearance.json).

### robots.txt: allows place pages and searches

<https://www.google.com/robots.txt>. Our crawler falls in the `User-agent: *` group, which says:

```
User-agent: *
Disallow: /maps/
Allow: /maps/place/
Allow: /maps/search/
```

The longest matching rule wins (RFC 9309), so `/maps/place/` and `/maps/search/` are allowed. A
separate group for named AI crawlers says `Disallow: /maps`; our product token is not in it.

**One limit to know.** robots.txt is applied to the pages the job opens. A Maps page draws itself by
script, and that script asks for addresses under paths robots.txt refuses a crawler (the trial counted
them). The job does not block those, or the page would not draw. It does not ask for pictures, media
or fonts.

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

Collecting names, hours and ratings page by page into our places database is building or augmenting a
business listings database from Google Maps content. Plansy's map is a substitute for Google Maps for
going out. So the terms forbid it.

### The owner's decision

Nilay, 22 December 2026, in the server session, after being told that Google's terms forbid it and
that it risks a block or a legal letter:

> we need to get that data form our scraper, we need to ensure that scraper get all taht infor along
> with trending social media gogle greviews etc

DECISIONS #46 (8 December 2026) had already accepted the terms risk, with guardrails. The guardrails
stay.

### Verdict

Robots: **allows**. Terms: **forbids**. Job allowed: **yes**, by the owner's decision.

## How the gate works

The job reads `clearance.json` before anything else. It runs only if **all** of these hold:

* the file exists, parses and names `google_maps_web`;
* the robots verdict is `allows`;
* the terms were read: the verdict is `allows`, or it is `forbids` **and** `owner_decision` has all of
  `who`, `date` (a real date, not in the future), `words` and `decision` (a `DECISIONS #` row);
* `allowed` is `true`;
* the check date is at most 30 days old and not in the future.

A page that could not be read is `not checked`, which counts as no, whatever the owner decided. The
terms verdict stays `forbids`: it is true. Otherwise: no request, no browser, no database, a message
saying why, and exit code 0.

**The quickest ways to stop it:** pause the source (below), or set `allowed` to `false`.

## Commands

The live reader needs the container (Chromium's sandbox is on, and this server does not let it start
outside one):

```
docker build -t tonightly-gmaps:dev -f services/gmaps/Dockerfile services/gmaps   # once
services/gmaps/bin/run.sh check                                  # the gate's verdict and why
services/gmaps/bin/run.sh run                                    # the command a scheduler would call
services/gmaps/bin/run.sh run --dry-run                          # reads and matches, writes nothing
services/gmaps/bin/run.sh takedown --place <uuid> [--request <takedown_requests id>]
services/gmaps/bin/run.sh takedown --google-id <Google place or feature ID>   # only if we hold that ID
services/gmaps/bin/run.sh purge                                  # remove this source everywhere
```

`run.sh` passes on `DATABASE_URL` (staging) and `GMAPS_DOCKER_NETWORK`, and keeps the job's memory in
`~/.local/state/plansy-gmaps` (`GMAPS_STATE_DIR` changes it). With the source paused, `run` and
`run --dry-run` say "SKIPPED" and ask nothing.

`--targets <file>` reads a file of our places instead of the database (one JSON object a line:
`place_id`, `name`, `lat`, `lng`, `category`, and optionally `area`, `city`, `phone`, `website`).
Through `run.sh` the file must be inside the repository (`/repo/...`) or the job's folder (`/state/...`).
**Without `DATABASE_URL` such a dry run makes real requests, at most 10 pages:** there is no kill
switch or takedown list to read, so it is for a trial only.

A run on made-up pages, with no network:

```
python -m tonightly_gmaps run --targets tests/fixtures/targets.jsonl --dry-run --fixtures tests/fixtures/web
```

## One run, in order

Clearance gate; kill switch; one-run lock; a wall met earlier today stops it; robots.txt read now.
Then for each of our places:

1. Skip it, before asking anything, if it is taken down or opted out. An opt-out is looked for in our
   name, our ID, our outside IDs, our website and our Instagram; "@handle" and "handle" are the same.
2. Search `/maps/search/<name> <area> <city>` centred on our pin, or open the page matched last time.
   The result's name and Google ID, then the page's name, Google ID and website, get the same test. If
   only they are opted out, nothing is stored and our place is not tried again for 90 days.
3. Take the page only if the loader's own rules (`services/vendor-import/tonightly_vendor/match.py`)
   would merge it with our place on their own, and with no other of our places. A near name that is
   not certain, two alike results, or a page already linked to another place go to
   `~/.local/state/plansy-gmaps/unsure.jsonl` for a person. **Nothing unsure is stored.**
4. Shape, scan for personal data, write.

The kill switch, the takedown list and the opt-outs are read from the database again before every page
(after the 15 s wait) and before every write. A pause during a run ends it there; a page already being
read is finished, and nothing from it is stored.

**Which places, in what order.** Our live places in drinks, nightlife, food, events and culture, not
permanently closed and with no takedown hold. First the matched places people viewed that are a week
old, then places never tried, most viewed first (30 days of `place_viewed`), then the rest, oldest
first. A place is tried again after 7 days (matched), 14 (unreadable) or 90 (unsure, not found,
refused).

## Slow-crawl settings

| Setting | Value | Note |
| --- | --- | --- |
| Gap between pages | 15 s (`--min-gap`) | never under 15 s, whatever is passed; one page at a time |
| Pages a night | 40 (`--page-cap`) | never over 50; searches count; counted across runs of one day |
| After an unreadable page | 600 s, then 1200 s | three in a row end the run |
| Pushback | stop the run, nothing more that day | 401, 403, 429, CAPTCHA, consent or login wall |
| User agent | `PlansyPlacesBot/0.1 (public place pages only; honours robots.txt and takedowns)` | honest, no disguise |

The browser is Playwright for Python (Apache-2.0) with a plain launch: no stealth or fingerprint
package, no proxy, sandbox on, a new empty context for every page (no cookie is kept), no login. A
wall page is recognised from its address and not even loaded. Nothing is ever clicked, typed or
solved. Exit code 3 means the site pushed back.

## Opening hours

`{"0": ["17:00-23:00"], "1": []}`, with 0 = Monday. `[]` means the page said "Closed". **A day that is
not there is "not known", never closed**: a day the page does not give, a holiday row ("Hours might
differ"), or a day that cannot be read. (Plansy's search today reads a missing day as closed. That
must change before these hours are shown.)

## The trial (23 December 2026)

One dry run from the jenga-cloud server, no database, five well-known Nairobi venues, at most 10
pages.

| Pages asked | Pages read | Places matched | With hours | With a rating |
| --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | 0 |

**What stopped it:** the first page, the search for the first venue, went straight to a place page
that said "limited view of Google Maps". The job treats that as a login wall. It was not tried again.

**What that page still showed,** seen before the run stopped and not stored: the place name, its pin,
a rating (4.5), a review count (2,813), hours for seven days (two of them holiday rows), and address,
website and phone buttons. No price was seen. The page gave a feature ID (`0x…:0x…`), not a `ChIJ`
place ID. Its script made 2 requests to paths robots.txt refuses a crawler.

So the facts were on the page, but behind a notice this job counts as a wall. Whether that notice is
a wall is the owner's call, not the job's. The reader's rules for reading a place page have run on
made-up pages only.

## Off and on (kill switch)

Migration `20261212700000_pdgmp_google_maps_web.sql` adds the `google_maps_web` row to
`public.sources`, **paused**. Paused or opted out: the run is skipped (not an error), with no request
and no write. The database also refuses any new row from a paused source (error 55000, B08 part 17).

```sql
update public.sources set paused = true  where key = 'google_maps_web';  -- off (and hides its values at once)
update public.sources set paused = false where key = 'google_maps_web';  -- on: Nilay's decision only
```

## Takedown

One place: `run.sh takedown --place <uuid>` (or `select private.gmaps_web_takedown(<place>, <google id>, <request>)`).
It lists the place in `public.gmaps_web_takedowns`, deletes every value this source gave it, and
recomputes what is shown; other sources' values stay. After that, the place is never searched for,
read, updated, re-linked or re-created from this source: the job skips it before asking (by our place
id, or the same name within 150 m) and after reading (by Google ID too), and a database trigger
refuses this source's rows for a listed place in every table. The job never creates places at all.

**`--place` is the sure way.** `--google-id` works only when we hold that very ID. Google has two kinds
for one place, `ChIJ…` and `0x…:0x…`, and the page the job reads often gives only the second. When no
place of ours has the ID, the command says "no place of ours found, use --place" and exits with code 1:
the ID is listed, but nothing was deleted. Find our place and run it again with `--place`.

Whole source: `run.sh purge` runs B08's `private.purge_source()` for this source: it pauses the source,
deletes every row from it everywhere, recomputes winners, and logs the run. Either step takes seconds,
well inside the 24-hour takedown promise. `purge` does not clear the job's own folder
(`~/.local/state/plansy-gmaps`), which holds our place ids, dates and the unsure list.

## What is stored, and where it could show

Venue facts and counts only. No review text, reviewer names, photos, posts or questions and answers:
review cards are cut from the page before anything is read, and the record has no field for them.
Every text value goes through discovery's phone and email checks; a name with one refuses the record,
another field with one is dropped. A business phone is kept only in its normalised form, a website
only if it is a safe link and not a Google link.

Provenance on every record: source `google_maps_web`, external ID (the Google place or feature ID),
page link, licence class `public_page`, credit "Google Maps", fetch time, extract version.

**Before the source is ever switched on:** the public search score still averages every unpaused
source's `place_ratings_external` (`ranking` search documents), so a rating from this source would
shape public ranking. Leave this source out there first. The new-ID takedown check needs the same
name within 150 m, so a renamed place under a new Google ID passes it.

Where values go (plan/18: Google content may not go on a non-Google map):

* **No `place_field_values` row is written, and `private.recompute_place_fields` is never called.**
  Every fact read (name, address, category, hours, price, phone, website, status) stays in
  `place_sources.raw_facts` only, with its provenance. Nothing from here can become a shown value in
  `public.places`.
* `place_ratings_external` and `place_external_ids`: the migration adds restrictive read rules, so
  visitors and app users never read this source's rows.
* `place_sources.raw_facts`: staff and service only.

## Tests

```
uv run pytest -q
uv run ruff check .
```

Offline, no database, no browser, made-up venues only. Database tests (for the server gate):
`supabase/tests/pdgmp_google_maps_web_test.sql`. The libraries the job ships are psycopg (LGPL-3.0)
and, for a live run, Playwright (Apache-2.0), both used unmodified. `seccomp-chromium.json` is
Playwright's published profile (Apache-2.0): Docker's default, plus creating user namespaces, which
Chromium's sandbox needs.
