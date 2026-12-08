Status: finished
Model and effort I ran as: opus, high (web look-ups done by six sonnet helpers)

What I did: wrote `plan/18-free-source-plan.md`, the free-source plan for places, reviews, events and social trends in Nairobi, with a table per kind, a by-area table, the TikTok options, the P2 step map and every page read. Re-read each source's terms page on 8 Dec 2026, logged out, no accounts. Named 11 decisions for Nilay (D1 to D11).

Files changed: plan/18-free-source-plan.md (new), .handover/ps01-build.md (new)
Wiring files touched: none

Tests run and result:
- `git diff --name-only origin/main...HEAD`: pass
  ```
  .handover/ps01-build.md
  plan/18-free-source-plan.md
  ```
- `grep -n "^## " plan/18-free-source-plan.md`: pass (six parts)
  ```
  19:## 1. Summary for Nilay
  48:## 2. Sources by kind
  130:## 3. By area
  165:## 4. TikTok: the options and a recommendation
  182:## 5. What P2 builds from this
  200:## 6. Sources read, with dates
  ```
- Part-Token check (`git log ... | awk 'NF<2'`): printed nothing before each push.

Self-check against the brief:
- Places, reviews, events and social trends each have a table with coverage, limits, terms, cost and gaps: sections 2a to 2d use the nine columns from the brief. I read every row; empty values say "—" only where nothing applies (for example, the refresh column of a "do not use" source).
- Every source named in plan/19 0.1 appears with a verdict: the grep finds Overture, OpenStreetMap, Foursquare (open places and API), Google Places, venue claims, partner feeds, Takes, Ticketsasa, Mookh, Quicket, venues' own pages, Instagram hashtag search, TikTok and in-app signals. Each has a verdict cell.
- Every T51 source appears: Myjiji, Quicket Kenya, Madfun, allevents.in, EatOut, Eat App and Nairobi Restaurant Week are rows in 2c. The fallback (venue pages, promoter submissions) is in 2c, and so is the rule of official ticket links only.
- Sources are shown by area, and unmeasured cells say so: section 3 has nine launch areas plus the rest of the city. Every count cell says "not measured", and a second table names the command or P2 step that measures each column. The only measured number is city-wide (Overture 57,837, from `STATUS.md`).
- Every terms claim has a link, the date read and how it was checked: claims are marked [own], [3 Dec], [2nd] or [not checked] in the tables. Section 6 lists every page with its link and the method (74 lines with links). All pages were read on 8 Dec 2026 unless marked 3 Dec.
- Anything paid or needing an account is Nilay's decision, and nothing was signed up for: D2 (Google billing account and key), D4 (Foursquare account), D7 (Meta app), D9 (B27 vendor), D10 (Tripadvisor) and allevents.in's licence are marked as his. No account, key or payment was used.
- The hand-over says `Status: finished` and is pushed: this file.

Known limits:
- Every page went through a page reader that returns a summary, so quotes may not be word for word. Plan/18 says so.
- The ticket-site helper fetched pages with a browser-like name tag rather than an honest one. It made one request per page and passed no block: Quicket's security check was left as "not checked". Future reads should use our own honest name tag (3 Dec rule).
- The brief points to `services/ingest/config/cities/nairobi.toml` for the area list, but that file holds only the city box. I used the nine launch areas in `packages/geo/data/source/launch-areas.json` and noted the 23 names in `services/discovery/config/cities/nairobi.toml`.
- No count by area could be measured from here (no staging database in this session). Every area cell says "not measured".
- Pages not read: Google service-specific terms, Instagram Terms of Use, the events terms of Ticketsasa, Quicket, Myjiji, KenyaBuzz, Hustlesasa and Eat App, Tripadvisor Terra's link-back rules, and Foursquare's API storage terms. Whether a Google billing account needs a card was not read on Google's page today. Myjiji's address came from a search.
- No Claude Doc copy: this session has no docs connector, so no link is at the top of plan/18.

What is left or risky (lines for the files other steps own):
- STATUS.md: "plan/18 free-source plan written (ps01); waiting for Nilay's approval (D1) and decisions D2 to D11."
- DECISIONS.md: record Nilay's answers to D1 to D11 in plan/18 section 1.
- docs/product/08: (1) the Tripadvisor Content API is retired and replaced by Terra: 1,000 free items per account, once, and no caching. (2) Google requires the reviewer's name and photo next to each review, so "A Google Maps reviewer" cannot be used for live Google reviews. (3) Google Places content may not be shown on a non-Google map. (4) Downloading Foursquare open places now needs an account and token.
- plan/19: 2.1 Foursquare depends on D4 and Google on D2. 2.7 has no free API that gives review text without reviewer identity: change it to "Takes plus the live Google rating and count, and a link to Google Maps". 2.6 ticket sites wait on D5 (Mookh's terms need written consent; allevents.in bars crawling). 1.9 (N6) pulls from the public Overpass server, whose wiki says it is not for heavy commercial use: one pull is fine, but the weekly job should use the Geofabrik Kenya file. 2.12: Overture publishes monthly, so the weekly job loads only when a new release is out.
- Risk for legal: Meta's Platform Terms bar "surveillance", defined to include processing data about places and events. Have it read before Instagram data is combined.

## Founder said
nothing
