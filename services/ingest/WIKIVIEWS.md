# Wikipedia page views (pdwpv)

This job records, each day, how many people read the Wikipedia article of a Nairobi place or event. It is a trend count. It never changes a rating, and it is kept apart from the buzz label.

Few places have their own article. Expect a few dozen out of thousands: hotels, landmark restaurants, big clubs, theatres, festivals.

## Where it stands (8 Dec 2026)

- **Views (the pageviews API on `wikimedia.org`): allowed.** That host has no robots.txt, the data is CC0, and the job follows the access policy.
- **Finding articles (geosearch on `en.wikipedia.org` and `sw.wikipedia.org`): forbidden today.** Both robots.txt files say `Disallow: /w/` for every robot. The Wikimedia robot policy says "Honor every directive in our robots.txt file." The job reads robots.txt at run time. While it says no, `link` stops after one robots.txt request and makes no geosearch request. Nothing was built to get round it. The choice is Nilay's (see "Waiting on Nilay").
- So, today, no article can be linked, and `run` has nothing to fetch.

## What I read

All read logged out on 8 Dec 2026. "Read" means read in full or in the parts quoted. "Not checked" means I could not read it.

| Source | Link | Date read | Verdict |
|---|---|---|---|
| en.wikipedia.org robots.txt | https://en.wikipedia.org/robots.txt | 8 Dec 2026 | read |
| sw.wikipedia.org robots.txt | https://sw.wikipedia.org/robots.txt | 8 Dec 2026 | read |
| wikimedia.org robots.txt | https://wikimedia.org/robots.txt (redirects to https://www.wikimedia.org/robots.txt) | 8 Dec 2026 | read: 404, no file |
| Analytics API access policy | https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html | 8 Dec 2026 | read |
| Analytics API page-metrics examples | https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/examples/page-metrics.html | 8 Dec 2026 | read |
| Analytics API page views reference | https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html | 8 Dec 2026 | not checked: the body loads by script and could not be read; only headings |
| Analytics API page views concepts | https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/concepts/page-views.html | 8 Dec 2026 | read |
| Analytics API troubleshooting | https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/troubleshooting.html | 8 Dec 2026 | read |
| Wikimedia robot policy (last edited 16 Mar 2026) | https://wikitech.wikimedia.org/wiki/Robot_policy | 8 Dec 2026 | read |
| Wikimedia API rate limits (last edited 8 Nov 2026) | https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits | 8 Dec 2026 | read |
| User-Agent policy (last edited 27 Mar 2026) | https://foundation.wikimedia.org/wiki/Policy:User-Agent_policy | 8 Dec 2026 | read |
| API usage guidelines (v1.0, 26 Aug 2024) | https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines | 8 Dec 2026 | read |
| API etiquette | https://www.mediawiki.org/wiki/API:Etiquette | 8 Dec 2026 | read |
| Geosearch | https://www.mediawiki.org/wiki/API:Geosearch and https://www.mediawiki.org/wiki/Extension:GeoData | 8 Dec 2026 | read |
| Terms of Use | https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use | 8 Dec 2026 | read in part: section 4 read word for word; sections 10 to 15 only in summary |
| Rate limits FAQ | https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits/FAQ | — | not checked |
| Public dumps | https://dumps.wikimedia.org/other/analytics/ | — | not checked; not used |

### robots.txt, word for word

`en.wikipedia.org` and `sw.wikipedia.org` (the same rules for this block):

```
# Friendly, low-speed bots are welcome viewing article pages, but not
# dynamically-generated pages please.
...
User-agent: *
Allow: /w/api.php?action=mobileview&
Allow: /w/load.php?
Allow: /api/rest_v1/?doc
Allow: /w/rest.php/site/v1/sitemap
Disallow: /w/
Disallow: /api/
```

Geosearch lives at `/w/api.php?action=query&list=geosearch...`, so it is under `Disallow: /w/`. The REST API on the same hosts is under `Disallow: /api/`.

`wikimedia.org/robots.txt` redirects to `www.wikimedia.org/robots.txt`, which answers 404. Under the robots.txt standard (RFC 9309) a missing file allows everything. The pageviews API is at `https://wikimedia.org/api/rest_v1/metrics/pageviews/...`, so it is allowed.

### The operator's rules, word for word

- Robot policy: "Honor Robots.txt. Honor every directive in our robots.txt file." It is in the "Generally applicable rules", which "apply to any bot that connects to our environment."
- Robot policy, Action API without a login: "keep the concurrency of your requests to 1 at a time, and below 5 requests per second overall."
- Robot policy, REST API without a login: "keep the concurrency of your requests to 3 at a time, and below 5 requests per second overall."
- Robot policy: "When we reply with a 429 Too Many Requests status code respect the delay specified by the Retry-After header sent with the response."
- Rate limits page: a client with a proper User-Agent and no login gets 200 requests a minute; one with no identification gets 10. "If no such header is present, clients should wait at least five seconds, or implement exponential back-off."
- Access policy: "The API requires an HTTP User-Agent header for all requests." "To stay within a safe request rate, wait for each request to finish before sending another request." "Data provided by the API is available under the CC0 1.0 license". "By using the API, you agree to Wikimedia's terms of use and privacy policy."
- User-Agent policy: give "some way of contacting you, the operator", as "an email address, a website, or a wiki user". "Do not use generic agents such as "curl", "lwp", "Python-urllib"". Include the string "bot".
- API usage guidelines: must "Follow rate limiting requests"; must not "Send traffic via concurrent connections ... resulting in a degradation of service".
- API etiquette: "Making your requests in series rather than in parallel ... should result in a safe request rate." For non-interactive tasks, "use the maxlag parameter".
- Troubleshooting: "`404 not found` responses from the API can mean that there are `0` page views" and "zero values are omitted from API responses."
- Concepts: self-identified bots are "spider"; other automated traffic is "automated". The job asks for `user` only.
- Terms of Use, section 4: no "automated uses of the Project Websites that are abusive or disruptive", no "undue burden on an API".

Not confirmed by a page I could read: the exact list of `agent` values (`user`, `spider`, `automated`, `all-agents`). The concepts page names `spider` and `automated`; the example uses `all-agents`; `user` is from memory. The database also refuses any stored URL that does not say `/all-access/user/`.

## How the job behaves

- **Source:** `wikipedia_pageviews` in `public.sources`, type `dataset`, licence `open`. The job creates it on first use, **paused**. It never unpauses it.
- **Before any request:** `INGEST_CONTACT` is set; the source is not paused or opted out; no domain opt-out covers `wikipedia.org` or `wikimedia.org`. If any fails, the job says why, fetches nothing, writes nothing and exits 0.
- **User-Agent:** `PlansyWikiViewsBot/0.1 (<INGEST_CONTACT>) Python-urllib/3.x`. The contact must be an email address, an https page or `User:Name`. No address is written in the code.
- **Pace:** one request at a time, a fixed 1-second pause (60 a minute; the limit is 200), at most 400 requests a run.
- **Errors:** 429 or 5xx: wait for Retry-After, or 5 s doubling to 300 s, up to 4 retries, then stop. 401, 403, a block page, or a non-JSON answer: stop the run. 404 from the pageviews API: no views that window, not an error. 400: skip that one article.
- **robots.txt:** read at the start of a run for each host, before the first API request. 200: obeyed. 404: allowed. 401, 403, 5xx or an HTML page: everything treated as forbidden.
- **Views:** people only (`agent=user`), all access methods, daily, English and Swahili. The first fetch for an article reaches back 30 days for a baseline. The API loads a day's counts hours after the day ends, so a missing day is not proof of zero. Every run therefore re-asks the last 5 days up to `checked_through`, plus any newer days (never more than 30 days). `checked_through` moves only to the newest day the API returned. A 404 or an empty answer leaves it where it was, so a day that loads late is picked up on a later run. An article that never returns data is asked for at most 30 days each run, and never breaks the run. One row per article and day: a rerun replaces the count, never adds a row. For a day older than the newest checked day, no row means zero; for the newest days, no row means "not loaded yet".

## How articles are linked (and how coverage is counted)

`link` looks for geotagged articles in circles of 5 km on a 4.2 km grid, only around eligible items. Eligible means: a **live** place in a going-out category (food, drinks, nightlife, events, culture, family, hospitality), or a **live, upcoming, not cancelled** event, inside the Nairobi box, not under a takedown hold, not closed, and not opted out (Wikipedia opt-out or venue buzz opt-out). Removed places are not even read.

A link needs both:

- the article's pin within **250 m** of the place (2 km of an event's venue), and
- the title names the place (name score 0.92 or more by `match.py`'s rules, ignoring a bracketed qualifier like "(restaurant)"), or, for an event, exactly the event's or its series' name.

Never linked: a title qualified as a person ("(musician)", "(born 1980)"), a chain or company, a disambiguation page; an article pinned as a city, district, airport, river or other non-venue type; a road ("... Road", "... Avenue"); an area ("... Estate", "Westlands, Nairobi"); a list or topic page; a name that two or more places share (a chain); an article two items both claim; two articles for one item in one language. Each doubtful case is skipped and counted by reason.

Coverage, shown by `link` and `status`:

- **items checked:** eligible items in the box.
- **items linked:** checked items with at least one article.
- **doubtful pairs skipped:** item and article pairs that came close but failed a rule, by reason (far, doubtful_name, person, chain, road, area, two_articles, article_shared, ...).
- **not eligible:** items never considered.

What `link` does with a stored link, in this order:

1. **Item no longer eligible** (event ended or cancelled, place closed for good, item no longer live or gone): the link is dropped, whatever the search found, also when the search was cut short. This is judged from the item's own state, so an item that is only outside the `--area` searched is left alone.
2. **Renamed** (same page id, new title): whenever an answer lists it, cut off or not, the stored row takes the new title. Its views stay.
3. **Article not listed** (gone, or no longer passes the rules): dropped only where the search was complete. A geosearch circle that comes back at the 500-result cap is split into four smaller circles that cover it, again and again, to at most 4 levels and 120 extra requests per run (all languages together), at the same slow request rate. Only a circle still full at that limit counts as cut off (`circles_still_full`, `languages_cut_off`): the stored links of items within reach of it (the link distance limit beyond its edge) are kept. A link elsewhere in the same language is dropped. A language not searched to the end (the run stopped early) drops nothing, and neither does an item outside the area searched.

A dropped link is marked inactive (`active = false`): its views stay, nothing is fetched for it, and a later good search makes it active again. The two "one article per item and language" and "one item per article" rules cover active links only, so an inactive row never blocks a new link and is never deleted to make room. If waking an old row would give an item or an article a second active link, the active link wins and the old row stays inactive (`links_refused_taken`). Readers (ps208) must read links with `active and not blocked`. Only a takedown or a purge deletes links and views.

## Commands

Run from `services/ingest`, with `DATABASE_URL` and `INGEST_CONTACT` set.

```
python -m tonightly_ingest.wikiviews link --area nairobi
python -m tonightly_ingest.wikiviews run --area nairobi [--limit N] [--dry-run]
python -m tonightly_ingest.wikiviews takedown --place <id> | --event <id> | --article <url> [--request <takedown_requests id>]
python -m tonightly_ingest.wikiviews status
```

- `run --dry-run` lists the requests it would make. It needs no contact, makes no request and writes nothing.
- Exit codes: 0 done or waiting on a switch; 3 stopped by the remote side (robots.txt, 401, 403, block page, repeated 429). The scheduler should alert on 3.

## Schedule

Page views are daily, not hourly. Suggested lines for the scheduler (ps212 owns `infra/jobs/`):

- views: daily at 15:30 Africa/Nairobi (12:30 UTC): `run --area nairobi`. The API's days are UTC days and a day's counts load hours after it ends, so yesterday may still be missing even at this time. That is fine: every run re-asks the last 5 days, and a late day is picked up on the next run. Do not run it earlier than 12:00 UTC.
- links: weekly, Monday 04:10 Africa/Nairobi: `link --area nairobi` (only useful once geosearch is allowed)

## Who turns it on

Nilay, and only Nilay:

1. Decide D11, the contact detail, and set `INGEST_CONTACT` on the server.
2. Unpause the source: `update public.sources set paused = false where key = 'wikipedia_pageviews';` (or the admin console's source switch).

To switch it off again: pause it the same way. Writes stop at once (the database refuses them with error 55000).

## Takedown

- One place, event or article: `takedown --place <id>`, `--event <id>` or `--article https://en.wikipedia.org/wiki/<Title>`, with `--request <id>` when it came from `takedown_requests`. Its links and views are deleted, and an opt-out is recorded in `ranking.wikipedia_optouts` (an article also goes on `public.source_optouts` as a URL). The database refuses any later link to it.
- Venue buzz opt-outs (`ranking.buzz_optouts`) and URL or domain opt-outs (`public.source_optouts`) are honoured too. A URL opt-out added after a link exists (for example `private.admin_add_optout(url, 'url', ...)`) blocks that link at the start of the next `run`, before anything is fetched. The match decodes both sides and ignores case, so the plain and the percent-encoded forms of a title, and the mobile host, all match. The stored views stay until staff delete them or run `takedown --article`.
- The whole source: `select private.purge_source((select id from public.sources where key = 'wikipedia_pageviews'));`. It pauses the source and deletes every link and view it wrote, in one transaction.
- Within 24 hours, as for every source.

## Credit

Show where counts appear: "Page view counts: Wikimedia Foundation pageviews API (CC0), wikimedia.org". CC0 asks for no credit; we give it anyway.

## What is stored

Only counts and article facts: the item, language, article title, page id, how it matched, the distance, the daily count, the API URL, the source and the fetch time. No names, handles or photos of people. Articles about people are never linked.

## Tests

- No database: `python3 -m pytest -q tests/test_wikiviews.py`
- Database (on the server): `DATABASE_URL=... python3 -m pytest -q tests/test_wikiviews_db.py` and the pgTAP file `supabase/tests/pdwpv_wikipedia_views_test.sql`.
