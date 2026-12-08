# Wikimedia Commons photos

A pipeline job that finds free-licence photos of going-out places on Wikimedia Commons and links them on
the place page. It stores links only, never image files. Every photo carries its licence, a credit line,
a link to its file page, its source and the time it was fetched.

**Today the job does not fetch.** Commons' robots.txt disallows the API path the job needs, and
Wikimedia's Robot policy says to honour every robots.txt directive. The job reads robots.txt first and
stops there (exit 3). Whether to go further is Nilay's decision. The code has no way round it.

## What we found (read logged out, 8 Dec 2026)

| Claim | Source | Status |
|---|---|---|
| robots.txt of commons.wikimedia.org, group `User-agent: *`, has `Allow: /w/api.php?action=mobileview&`, `Allow: /w/load.php?`, `Allow: /api/rest_v1/?doc`, `Allow: /w/rest.php/site/v1/sitemap`, then `Disallow: /w/` and `Disallow: /api/`. So `/w/api.php?action=query` (what the job needs) is disallowed. Python's robots parser agrees. | https://commons.wikimedia.org/robots.txt | read |
| Its comment: "There is a special exception for API mobileview to allow dynamic mobile web & app views to load section content." No exception for `action=query`. | same | read |
| robots.txt of upload.wikimedia.org: `User-agent: *` / `Disallow: /wikipedia/commons/archive/`. Thumbnails (`/wikipedia/commons/thumb/...`) are not disallowed. The job never fetches from this host; screens would show the thumbnail. | https://upload.wikimedia.org/robots.txt | read |
| Robot policy: "Honor every directive in our robots.txt file." | https://wikitech.wikimedia.org/wiki/Robot_policy | read |
| Robot policy, action API without login: "keep the concurrency of your requests to 1 at a time, and below 5 requests per second overall." On 429: "respect the delay specified by the Retry-After header". "Where supported, use batch requests." | same | read |
| Robot policy, media: "Always keep a total concurrency of at most 2, and limit your total download speed to 25 Mbps". | same | read |
| API etiquette: make requests "in series rather than in parallel". Non-interactive tasks "should use the `maxlag` parameter"; "lower values are nicer" (the page's example uses `maxlag=1`; it gives no recommended value). On `ratelimited`, retry with more time between requests, e.g. exponential back-off. | https://www.mediawiki.org/wiki/API:Etiquette | read |
| API etiquette: "API requests to Wikimedia wikis must include a meaningful User-Agent header" and "Set an informative User-Agent string with contact information, or you may be IP-blocked without notice." | same | read |
| User-Agent policy: contact "should be given as an email address, a website, or a wiki user"; without a User-Agent, or with a generic one, "your request will fail with an HTTP 403 error". Format `<client name>/<version> (<contact information>) <library/framework name>/<version>`. | https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy | read |
| Terms of Use, section 4, forbids "automated uses of the Project Websites that are abusive or disruptive of the services, violate acceptable usage policies where available, or have not been approved by the Wikimedia community" and "placing an undue burden on an API". | https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use | read (first half verbatim) |
| Terms of Use: reuse must follow the content's licence; credit may be a hyperlink or URL to the page reused; the licences allow commercial use; using the APIs means following the API policies. | same | not checked (only a summary of the second half was read) |
| Commons reuse: "Directly using a Commons file via embedding its URL ("hotlinking") is also possible, but is not recommended." The licence still applies. | https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia | read |
| Commons reuse: follow the author's requested attribution where given; link to the licence when the licence requires it. Whether a link to the file page alone is enough credit is not stated there. | same | read |
| CC BY 4.0, section 3(a)(2): "it may be reasonable to satisfy the conditions by providing a URI or hyperlink to a resource that includes the required information." CC BY-SA 4.0 has the same clause. | https://creativecommons.org/licenses/by/4.0/legalcode.en | read (BY); BY-SA not checked |
| CommonsMetadata gives `License`, `LicenseShortName`, `LicenseUrl` through `prop=imageinfo&iiprop=extmetadata`; "For multi-licensed images, these values are currently unreliable." | https://www.mediawiki.org/wiki/Extension:CommonsMetadata | read |
| `iiextmetadatafilter`, the limits of `list=geosearch` (radius, limit) and the `Restrictions` / `NonFree` fields. | the API's own help page | not checked |
| Wikimedia's preferred thumbnail widths (the job uses 960 px). | | not checked |
| Commons:Credit line, and Commons:Reusing content outside Wikimedia/technical. | | not checked |

**Verdict:** forbidden for now, by robots.txt (`Disallow: /w/` covers `/w/api.php`) together with the Robot
policy's "Honor every directive in our robots.txt file". Nothing else we read forbids the use: the API
etiquette and the User-Agent policy describe how a bot should call the API, and the licences allow
commercial reuse with credit.

## How the job works

```
python -m tonightly_ingest.commons run --area nairobi [--limit N] [--dry-run]
python -m tonightly_ingest.commons takedown --url <file page URL> [--request <takedown request id>]
python -m tonightly_ingest.commons takedown --place <place id> [--request <takedown request id>]
python -m tonightly_ingest.commons status
```

Environment: `DATABASE_URL`, and `INGEST_CONTACT` (the contact Wikimedia asks for in the User-Agent).
Never put a contact in the code or in git.

`run` checks, in this order, and stops before any network read if one fails:

1. `INGEST_CONTACT` is set. If not, it prints that the job waits on Nilay's decision D11 and exits 0.
2. The source row `wikimedia_commons` (type `dataset`, licence class `open`). The first run creates it
   **paused**. Paused or opted out: exit 0, nothing fetched or written.
3. No domain opt-out names a Commons host.
4. robots.txt allows `/w/api.php`. Disallowed or unreadable: exit 3, nothing written.

Then it re-checks the files it already shows (by page id, 50 a request), searches 150 m around each
place that may get photos, and writes the result in one short transaction.

Being polite: one request at a time, a 2-second pause between requests, `maxlag=5`, at most 400
requests a run (`--limit` caps the places searched). 429, 5xx, `maxlag` and `ratelimited` back off
(Retry-After when given, else 10 s doubling, at most 300 s) and retry up to 4 times. 401, 403, a block
error or any answer that is not JSON stops the run (exit 4) and nothing is written. When the request
cap is reached, what was fetched is written and the rest waits for the next run.

### Which places and which files

- Places: live, inside the area box, a going-out category (not `other`), not closed, not removed, not
  under a takedown hold, no venue opt-out (by place id or name).
- A file is linked only when it is geotagged within 150 m of the place **and** its title or a category
  names the place (every distinctive word of the place's name, or a spelling variant by `match.py`'s
  name score). Nearness alone is never enough. A place named by one short word ("Sky Bar") needs its
  whole name in the text.
- Skipped: files whose title or categories show people (portraits, crowds, performers, weddings and the
  like, honorifics such as "Mr" or "Dr", guests, diners, patrons, customers, visitors, tourists, revellers, and Commons' personality-rights warning), files that are not
  photos (maps, logos, diagrams, drawings, SVG), images under 960 x 480 px. **The people filter reads
  words only and can miss.**
- Skipped, counted as `skipped:person_name`: titles that credit a person ("by <Name>" in any
  case, "photo by", "photographer", "©", "(c)") or carry two capitalised words ("<Name> <Name>"),
  outside the place's own name, in one of these forms: in parentheses, after "photo", at the start or
  end of the title set off by a comma or dash, before a year at the end, before "<word>ing at/in", or
  before "at" or "in". The same rule runs when the job re-checks a file it already shows, so a renamed
  file is removed. It errs on the side of skipping (some place-only titles go too, such as
  "<Place> - Nairobi Kenya"). **The name rule reads words only and can still miss** a name in another
  form.
- At most 3 files a place, nearest first. A file belongs to one place only.
- Licences: only CC0, public domain, CC BY 4.0 and CC BY-SA 4.0. Every other licence is skipped and
  counted (`skipped_licence:<name>` in the run's counts), so Nilay can decide whether author names may
  be stored later (older CC versions ask for the author's name).

### What is stored

Never the author, uploader, artist or credit fields: the job does not ask the API for them.

- `place_photos`: `origin = 'link_only'`, `outside_url` = the 960 px Commons thumbnail URL,
  `source_id` = the `wikimedia_commons` source, `licence` = `CC0-1.0`, `PD`, `CC-BY-4.0` or
  `CC-BY-SA-4.0`, `credit` = "Wikimedia Commons, <licence>".
  (`SHOW_THUMBNAIL` in `commons_match.py` switches `outside_url` to the file page if hotlinking should
  stop.)
- `place_sources`: `source = 'wikimedia_commons'`, `source_id` = the Commons page id, licence,
  `attribution` = "Wikimedia Commons, <licence>, <file page URL>", `fetched_at`, and `raw_facts` with
  the file page URL, licence URL, title and distance only.

Reruns add nothing twice, refresh a changed licence, and remove a file that was deleted, relicensed to
one we do not take, or now shows people.

## The switch

The source is created paused. **Only Nilay switches it on**, from the admin console (sources) or with:

```sql
update public.sources set paused = false where key = 'wikimedia_commons';
```

Before that, three things are his: the robots.txt question above, the contact detail (D11), and
whether to hotlink thumbnails ("possible, but not recommended"). **Switching it on publishes photos nobody has looked at.** The people filter reads words in titles and
categories. It cannot see people in a picture, and most interior shots of bars and clubs carry no such
word, so some photos will show identifiable customers. Holding every photo back until a person has
checked it needs a review flag on `place_photos` (a migration). That is Nilay's or ps204's call and is
not built. Until then, pause the source to hide everything at once.

Pausing it again hides every Commons
photo at once (`place_photos` is readable only while its source is on) and refuses new rows.

## What the screens must show

For every Commons photo, next to the image:

- the credit line from `place_photos.credit`, e.g. "Wikimedia Commons, CC BY-SA 4.0";
- the licence name linked to the licence URL (`place_sources.raw_facts.licence_url`):
  CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/ ·
  Public domain https://creativecommons.org/publicdomain/mark/1.0/ ·
  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ ·
  CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/;
- a link to the file page ("Photo details" or the credit itself linked), from `raw_facts.file_page` or
  the end of `place_sources.attribution`. The file page carries the author's name and the full licence
  terms; this link is how the credit is given.
- no cropping or edits without saying so (CC BY / BY-SA ask to indicate changes).

## Takedowns (within 24 hours)

1. Log the request in `takedown_requests` (the admin console does this).
2. Run `python -m tonightly_ingest.commons takedown --url <file page or image URL> --request <id>`.
   It removes that photo and its provenance row and records the file page URL in `source_optouts`
   (scope `url`, through `private.admin_add_optout`), so no later run adds it again. It works while the
   source is paused and needs no network.
3. A venue that wants no photos: run
   `python -m tonightly_ingest.commons takedown --place <place id> --request <id>`. In one transaction,
   with no network, it deletes that place's Commons photo and provenance rows and adds a Commons-only
   opt-out (scope `venue`, pattern `wikimedia_commons:<place id>`, lower case), so no later run searches
   it. **This takedown is for Commons photos only.** No other job reads that pattern: the vendor import
   does not drop or hide the place's other data because of it. (A plain place id or name opt-out set in
   the admin console is still honoured by this job, but it is global and the vendor import reads it
   too.) It works while the source is paused and with no contact set, and never touches another
   source's photos.
4. The whole source: pause it, then purge (founder only):

```sql
select private.purge_source((select id from public.sources where key = 'wikimedia_commons'),
                            '<takedown request id>'::uuid);
-- or, from the admin console: private.admin_source_purge(<founder id>, <source id>, <request id>, '<reason>')
```

`python -m tonightly_ingest.commons status` shows the switch, the counts, the last fetch time and how
many Commons URLs are taken down.

## Tests

- `tests/test_commons.py`: no network, no database. Switches, robots.txt, blocks, back-off, the cap,
  licences, matching, people and map filters, no author or contact in any row or log, rows, reruns,
  takedown URLs.
- `tests/test_commons_db.py`: against the local database (`DATABASE_URL`), rolled back. Owed at the
  server gate.
