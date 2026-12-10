# Source sweep: more open repositories and data sources for Nairobi (pdswp)

Written 8 Dec 2026. Research and reading only: nothing was installed, cloned or run, no account, key or sign-up was used, and no page was fetched more than once or twice. Every date in the "Read" columns is 8 Dec 2026 unless marked.

This sweep answers Nilay's ask of 8 Dec ("find other ways to scrape … we need all the data") **inside the current repo rule 1**. Sources that need a login, a bot-block bypass, a proxy, or that robots.txt or the terms forbid, are listed so nobody re-checks them, but they are not recommended.

## Summary

**Add now (5 new sources, all open data, no key, no crawling of a third-party site):**

1. **All the Places** (data CC0): weekly open download of chain-store locations, with opening hours where brands publish them. Fills: places, hours. Kenya spiders exist (Naivas, Papa John's and others); going-out coverage is thin and not yet measured. Verdict: use, allow-listed spiders only. A record is kept only if its spider has been checked one by one (see row A1). `rubis_ke`, `goodlife_pharmacy_ke` and `dominos_pizza_ke` are dropped now (Domino's KE inherits `ROBOTSTXT_OBEY = False` from its storefinder and reads a host whose robots.txt disallows everything).
2. **openfootball / football.json** (CC0): fixtures for the English Premier League, the top European leagues and more, 2026-27 season files present. Fills: events for the next 14 days ("big match tonight" nights at bars).
3. **holidays** Python library (MIT, Kenya included): Kenyan public holidays offline. Fills: events (long weekends, holiday eves) and trend context.
4. **name-suggestion-index** (BSD-3): brand names, categories and Wikidata links for chains (a Nairobi café chain is in it). Fills: places (category, matching duplicates).
5. **GDELT** (free for commercial use; a citation and a link to gdeltproject.org are needed wherever GDELT-based counts are used or shown, in the app and in any export): news mentions every 15 minutes. Fills: hourly trends (mention counts for Nairobi places and events).

**Needs Nilay (account, key, money or a terms call):**

- **Madfun** and **Ticketyetu**: two Kenyan ticketing sites not yet briefed. robots.txt allows event pages; both terms bar copying without consent. Same position as Mookh: ask for written consent or a feed.
- **EatOut Kenya**: robots.txt allows everything and restaurant pages show opening hours, but the terms page shows no terms text. Partner ask is better; it is a near-competitor.
- **Panoramax** street-level photos: CC BY-SA 4.0 per picture, no key, robots.txt allows us, some Nairobi pictures exist (captured 30 Nov 2026). Terms page not read, so not "use" yet.
- **Common Crawl**: lets us read venue pages' schema.org markup without crawling the venues. Terms allow commercial use with caution; its data host refused our server (HTTP 403), and each page stays under its owner's terms.
- **Flickr API**: CC-licensed photos; needs a key, and a commercial app must apply for a commercial key.

**Main gaps left:**

- **Ratings**: no new open source of ratings for Nairobi was found. Ratings stay with Google on tap, TripAdvisor (earlier note) and our own Takes.
- **Club nights and walk-in events**: they live on Instagram and Resident Advisor; RA's terms bar bots. Venue claims and promoters remain the route.
- **Photos of venues (not streets)**: no new open source; Panoramax and Mapillary show façades at best.
- **Hourly trends specific to Nairobi**: GDELT is news-weighted; social chatter needs Nilay's own lanes (TikTok Creative Center, Instagram on his account).
- The GitHub topics `events` and `places` are mostly unrelated software; `social-media-scraping` is almost all login, bypass or pay-per-result scrapers. They yielded little.

## How each verdict was decided

- **use**: open licence or terms read and allowing our use, robots.txt does not forbid it, no login, key, proxy or bypass.
- **use as separate job**: as "use", but the tool is AGPL or GPL, so it runs only as its own process and no code is copied or imported.
- **Nilay's decision**: needs an account, key or money, or terms bar copying without consent, or the terms could not be read.
- **do not use**: robots.txt or terms forbid it, or it needs a login, proxy, CAPTCHA or bot-block bypass, or it is non-commercial only. The rule broken is named.
- A repository's own README claims are not proof; where only a README or search index was seen, the row says so.

## Table A. New data sources

| # | Source | Link | What it gives for Nairobi | Licence (read from) | Last activity | Login, key, proxy, bypass? | robots.txt (read 8 Dec) | Terms (read 8 Dec) | Gap filled | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | All the Places | https://github.com/alltheplaces/alltheplaces ; data: https://data.alltheplaces.xyz/runs/latest.json | Chain branches with name, address, coordinates, often opening hours and brand Wikidata ID. Kenya-only spiders found by code search: Naivas, Papa John's KE, KCB, Posta Kenya; global chains may add more. Dropped now: `dominos_pizza_ke` (its own file shows no settings, but it inherits from locations/storefinders/dominos_pizza_international.py, which sets `custom_settings = {"ROBOTSTXT_OBEY": False}`, and it reads order.golo03.dominos.com/store-locator-international/, whose robots.txt is `User-agent: *` / `Disallow: /`), `rubis_ke` (posts to a mobile-app endpoint, api.rubiskenya.com, with a hard-coded client ID: not a public page or documented public API) and `goodlife_pharmacy_ke` (`requires_proxy = True`, so it runs through the paid Zyte API with a country proxy). The project's settings file also defines a Camoufox stealth-browser mode with robots.txt obeying switched off and a Cloudflare Turnstile mode for CAPTCHA solving, which repo rule 1 bars for us. Going-out share not measured | Data CC0, code MIT (LICENSE file read) | Repo pushed 8 Dec 2026; latest run 28 Nov to 2 Dec 2026, 5,909 spiders, 47.5 million lines | None: one public download (output.parquet, about 3.4 GB for the world) | Data host alltheplaces-data.openaddresses.io: content signals only, no Disallow lines | Licence file is the only terms; CC0 for data. All the Places collects from brands' own sites; that the brands allow it is their claim, not proof. CC0 gives up All the Places' own rights only; CC0 section 4(c) does not clear anyone else's rights in data taken from brand sites | places, hours | **use, allow-listed spiders only** (download the weekly file, filter to Kenya; we fetch nothing from brand sites). A record is kept only if its `@spider` is on an allow-list, checked one spider at a time. The check covers the spider's whole class chain (the spider, its parent classes and its storefinder): `custom_settings`, `ROBOTSTXT_OBEY`, `requires_proxy`, `user_agent` and download handlers. It needs: no `requires_proxy`; no Camoufox, Playwright-captcha or Zyte settings; robots.txt obeyed; the source is a public page or a documented public API; the robots.txt and terms of every host the spider actually requests read (not only the brand's home site). No spider counts as checked until all of these are done and recorded for it, so none is allowed yet. `rubis_ke`, `goodlife_pharmacy_ke` and `dominos_pizza_ke` are dropped |
| A2 | openfootball / football.json | https://github.com/openfootball/football.json | Fixtures and results; 2026-27 files for England 1 and 2, Spain, Germany, Italy, France, Portugal, Netherlands. Kenyan Premier League not present | CC0 1.0 (LICENSE.md read) | Pushed 3 Dec 2026 | None; plain download of a public repository | raw.githubusercontent.com has no robots.txt (404) | GitHub Acceptable Use read: "Scraping does not refer to the collection of information through our API"; bars use for spam. The data itself is CC0 | events (match nights in the next 14 days) | **use** (download through git or the GitHub API, daily) |
| A3 | holidays (Python library) | https://github.com/vacanza/holidays | Kenyan public holidays, offline (holidays/countries/kenya.py exists) | MIT (LICENSE read) | Pushed 8 Dec 2026 | None; no network at run time | Not applicable (no fetching) | MIT licence; no service terms | events (holiday eves, long weekends), trend context | **use** |
| A4 | name-suggestion-index | https://github.com/osmlab/name-suggestion-index | Canonical brand names, OSM tags and Wikidata IDs for chains; a Nairobi café chain is in data/brands/amenity/cafe.json. Kenya coverage not counted | BSD-3-Clause (LICENSE.md read) | Pushed 8 Dec 2026 | None | raw.githubusercontent.com: none (404) | As A2 | places (category, chain matching) | **use** |
| A5 | GDELT (Events and GKG 15-minute files; DOC 2.0 API) | https://www.gdeltproject.org/about.html ; https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/ | News articles and mention counts worldwide every 15 minutes; Nairobi share not measured | Terms: "available for unlimited and unrestricted use for any academic, commercial, or governmental use"; the About page also says "any use or redistribution of the data must include a citation to the GDELT Project and a link to this website (https://www.gdeltproject.org/)", so a citation and a link to gdeltproject.org are needed wherever GDELT-based counts are used or shown, in the app and in any export | Site footer 2013-2022; the files are still published (not re-checked today) | No key or account (DOC API post, 2017) | data.gdeltproject.org: no robots.txt (404). api.gdeltproject.org: not checked from here (connection reset) | Read (about page) | trends (hourly counts) | **use** for the bulk files on data.gdeltproject.org; the API host only after its robots.txt is read. GKG has a persons field: never store it |
| A6 | Madfun (Kenyan ticketing) | https://madfun.com | Paid events and ticket links (not counted) | Not a licence; terms "Last updated: 30th May 2025" | Not checked | Event pages are public | Allows all except /travel/hotels, /travel/flights, /search, /api/; content signal "search=yes, ai-train=no, use=reference"; AI training bots barred | Section 11: "Unauthorized reproduction, distribution, or modification is strictly prohibited." No scraping clause | events | **Nilay's decision** (written consent or a feed, as for Mookh) |
| A7 | Ticketyetu (Kenyan ticketing) | https://ticketyetu.com | Paid events and ticket links (not counted) | Terms, no date shown | Not checked | Event pages are public | Allows all except account, pay, gate, table, vendor and /api paths; sitemap listed | 17.3 bars users to "reproduce, copy, modify, reverse engineer, distribute and commercially exploit any part of the Platform"; section 4 bars "automated purchasing" | events | **Nilay's decision** (written consent or a feed) |
| A8 | EatOut Kenya | https://eatout.co.ke | Restaurant pages with opening hours (checked on one Westlands page); no rating shown | None found | Not checked | Pages are public | `Disallow:` (empty: everything allowed); sitemap index listed | https://eatout.co.ke/terms-and-conditions/ loads but shows no terms text: could not be read | places, hours | **Nilay's decision** (terms unreadable; a partner ask fits better) |
| A9 | Panoramax (street-level photos) | https://api.panoramax.xyz/api | Street photos; 5 returned for a Nairobi box (central and south-east), captured 30 Nov 2026 and 6 Sep 2024; total not shown | CC BY-SA 4.0 per picture (API field) | 30 Nov 2026 (newest picture seen) | No key for search | api.panoramax.xyz: only two named bots barred | Not found or not read (home pages show only a title) | photos (façades, credited) | **Nilay's decision** (terms not read yet; then likely use, linking not re-hosting) |
| A10 | Common Crawl (and its URL index) | https://commoncrawl.org/terms-of-use | Archived copies of Nairobi venue pages, to read schema.org hours and events without crawling the venues | Terms "LAST UPDATED: March 7, 2024": limited non-exclusive licence; content "may be subject to separate terms of use" of owners; advises legal counsel before commercial use | Not checked | No key in the terms | data.commoncrawl.org: not checked from here (CloudFront HTTP 403 to our server) | Read | places, hours, events | **Nilay's decision** (owners' terms still apply; data host refused our server) |
| A11 | Flickr API | https://www.flickr.com/services/api/tos/ | CC-licensed photos tagged Nairobi (not counted) | Per photo; terms "Last updated: May 9, 2018" | Not checked | Key needed; a revenue-earning app must apply for a commercial key | Not checked | Read: commercial use needs CC licences that allow it; at most 30 photos per page; cache only "for reasonable periods" | photos | **Nilay's decision** (key and commercial application) |
| A12 | Open-Meteo weather | https://open-meteo.com/en/terms | Hourly forecast | Data CC BY 4.0 | Not checked | No key on free tier | Not checked | Read: "You may only use the free API services for non-commercial purposes." | trends context (rain nights) | **do not use** the free tier (non-commercial only; MET Norway in the earlier note is the free path) |
| A13 | Web Data Commons schema.org extraction | https://webdatacommons.org/structureddata/ | Event, LocalBusiness and Restaurant subsets from the October 2024 Common Crawl (released 10 Jan 2025) | Page: "We publish the corpora for research purposes only." | Release 2025-01-10 | None | Not checked | Read | places, events | **do not use** (research use only) |
| A14 | Openverse API (CC image search) | https://api.openverse.org | CC-licensed images | Code MIT; terms "Effective as of 5 May 2022" (read only as a summary) | Not checked | Anonymous use not confirmed | Disallows /v1/images/ and /v1/audio/ for every agent | Partly read | photos | **do not use** (robots.txt bars the image endpoint) |
| A15 | Resident Advisor | https://ra.co | Club nights, some in Nairobi (not counted) | None | Not checked | Pages public | Allows event pages for general agents; bars /api/, /pro/, /user/ and named AI bots | 4.4(f) bars "automated devices, scripts, bots, spiders, crawlers or scrapers (except for standard search engine technologies)" | events | **do not use** (terms forbid bots) |
| A16 | Shazam charts | https://www.shazam.com/charts/top-50/kenya/nairobi | A "Top 200 Kenya" weekly chart (no Nairobi chart) | None | Weekly | Pages public | Allows chart pages | Apple Media Services terms (Last Updated 14 Sep 2026, date read only as a summary): "You may not use any software, device, automated process … to scrape, copy" | trends | **do not use** (terms forbid scraping) |
| A17 | KartaView | https://kartaview.org | Street photos | Not checked (page shows only "Loading KartaView...") | Not checked | Not checked | Not checked | Not checked | photos | not checked |
| A18 | Bluesky Jetstream (public firehose) | https://docs.bsky.app/blog/jetstream | Public posts stream for mention counts | Not checked (pages returned empty) | Not checked | Not checked | Not checked | Not checked | trends | not checked |
| A19 | Nager.Date holidays API | https://date.nager.at | Public holidays | Not checked: moves to another domain, not followed | Not checked | Not checked | Not checked | Not checked | events | not checked (A3 covers the need offline) |

## Table B. Tools and repositories from the GitHub topics

These are tools, not sources, so they get no brief-gen row. A tool for a briefed source is noted against that source. The scraper comparison itself (Crawlee against Crawl4AI) is ps02's work. Licences here come from the GitHub search index (it reads the LICENSE file); where the LICENSE file itself was read, the row says so. Repositories owned by one person are named by project only, with no personal account name; GitHub search finds them by that name.

| Repository | Use for Plansy | Licence | Last push | Login, proxy, bypass? | Verdict |
| --- | --- | --- | --- | --- | --- |
| changedetection.io | Watch venue and event pages for changes before a full re-read (freshness) | Apache-2.0 | 7 Dec 2026 | Has optional proxy and browser-stealth settings: keep them off | use (as a tool, inside robots.txt) |
| scrapinghub/extruct | Read schema.org, microdata and OpenGraph from pages; a check on our own `jsonld` parser | BSD-3-Clause | 15 Oct 2026 | None | use (as a tool) |
| trafilatura | Clean main text from venue and news pages | Apache-2.0 | 7 Dec 2026 | None | use (as a tool) |
| scrapy/scrapy | Crawler framework with robots.txt and auto-throttle built in | BSD-3-Clause | 3 Dec 2026 | None | use (as a tool; ps02 compares crawlers) |
| google-maps-scraper (Go) | A possible tool for the briefed Google Maps public-pages lane (DECISIONS #46) | MIT | 4 Dec 2026 | README (claim, not proof) offers proxies and review collection: both must stay off; reviewers' names never stored | note for the Google Maps lane only; not a new source |
| humanized_opening_hours | Parse OSM opening_hours | AGPL-3.0 | 21 Oct 2021 | None | separate job only; prefer an MIT parser such as openhours (MIT, Go, pushed 13 Oct 2026) |
| Publidata/opening_hours_converter | OSM hours to dates | AGPL-3.0 | 2 Dec 2026 | None | separate job only |
| firecrawl/firecrawl, getmaxun/maxun | Hosted-style crawlers | AGPL-3.0 | Dec 2026 | Cloud versions use proxies | separate job only, if at all (ps02 covers crawlers) |
| Scrapling | Fetcher and parser | BSD-3-Clause | 8 Dec 2026 | Ships stealth and anti-bot features | do not use its stealth features (bot-block bypass); its plain parser is allowed |
| CloakHQ/CloakBrowser, jo-inc/camofox-browser, patchright, NopeCHALLC/nopecha-extension, omkarcloud/botasaurus, curl_cffi (impersonation) | Browser stealth, CAPTCHA solving, fingerprint faking | MIT or Apache-2.0 | 2026 | Built for bot-block or CAPTCHA bypass | do not use (rule 1: no CAPTCHA or bot-block bypass) |
| Douyin_TikTok_Download_API | TikTok and Douyin download | Apache-2.0 | 6 Dec 2026 | Works around TikTok's site | do not use (TikTok terms forbid automated collection; sites.py) |
| Topic `social-media-scraping` (omkarcloud/instagram-scraper, ChocoData-com/*, proxidize/x-scraper and the rest of the top 30) | Instagram, TikTok, X, Facebook, Snapchat, LinkedIn scrapers, several "pay per result" | Mostly MIT; some none | 2025-2026 | Logins, cookies, proxies or paid actors; personal data (emails, phones) | do not use (rule 1: no logins, proxies or personal data; Meta and TikTok terms). Instaloader stays Nilay's own lane |
| apify/crawlee, unclecode/crawl4ai | Already in DECISIONS #46 | Apache-2.0 | Dec 2026 | — | already briefed (ps02) |

## What was searched and how far it got

Searched with the GitHub search API (top results by stars) and by reading pages, on 8 Dec 2026:

- **Topic `web-scraping`**: top 40 read. Useful: changedetection.io, extruct, trafilatura, Scrapy; a Google Maps tool noted. About a quarter are stealth, CAPTCHA or anti-bot tools (do not use). Finished for the top 40; the long tail not read.
- **Topic `social-media-scraping`**: top 30 read. Nothing usable inside rule 1. Finished.
- **Topic `events`**: top 30 read. Almost all are software "event" libraries; event platforms (pretix, Hi.Events, Attendize, Indico) are ticketing software, not data. No Nairobi source. A follow-up search for iCal event scrapers found only Facebook-event and UFC scrapers (not usable). Finished for the top 30.
- **Topic `places`**: top 30 read. Almost all are Google Places autocomplete wrappers. No new source. Finished for the top 30.
- **Close topics followed**: `opening-hours` (top 20: parsers only, licences in Table B), `poi` (top 25: spreadsheet libraries and Chinese map tools, none usable), "kenya open data" (top 25: civic data, a dead Open Duka, admin boundaries; nothing for going-out places). Led to All the Places, name-suggestion-index, openfootball and holidays.
- **Open sources that are not repos**: GDELT, Common Crawl, Web Data Commons, Openverse, Panoramax, KartaView, Flickr, Open-Meteo, Nager.Date, Bluesky, Shazam charts, and three Kenyan sites (Madfun, Ticketyetu, EatOut) plus Resident Advisor.

Not searched or not finished:

- Kenya's national open data portal and Nairobi City County data (pex01 found the county site unreachable); Tourism Regulatory Authority lists of classified hotels and restaurants; Kenya Gazette notices. Worth a short follow-up: these could give licensed venue lists.
- Other Kenyan ticketing or listing sites (Tikiti, Hustlesasa is already ruled out in sites.py) and music charts (Boomplay, Audiomack).
- Sports fixture APIs with keys (football-data.org, TheSportsDB): would be "Nilay's decision"; openfootball covers the need without a key.
- Mastodon public trends, Wikivoyage (already in the pex01 note), OpenTripMap and Geoapify (both need keys).
- Coverage counts: no download was made, so Nairobi row counts for All the Places, name-suggestion-index and GDELT are not measured.

## Limits of this note

- Terms were read once, logged out, partly through a page-reading helper that gave short quotes; where only a summary was available the table says so.
- "Last activity" comes from the GitHub search index, not from commit logs.
- No candidate's Nairobi coverage was measured; the first job for each "use" source is to measure it.
- Link re-check of the "use" rows (8 Dec): the All the Places run file and the GDELT pages answered (GDELT's about page with a redirect). The github.com repository pages could not be opened from our server (our own network proxy refused them, not GitHub); each of those repositories was confirmed through the GitHub search API, and its LICENSE file was read from raw.githubusercontent.com.
