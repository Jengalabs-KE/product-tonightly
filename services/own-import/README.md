# Own-data import (plan/19 row 2.9, design plan/20)

Data Nilay collects himself, with his own tools on his own machine, goes into Plansy through an
allow-list, carries its source on every value, and comes out again in one step.

**This service only reads files that are delivered to it.** It never fetches anything, never signs
in anywhere, never runs or schedules a collection and never calls the founder's tools. It has no
HTTP client (a test checks that). The scraper jobs of plan/19 row 2.14 are a different part.

**Off until switched on.** A new source starts paused and off in every market. Switching it on, or
changing a market, needs the founder by name and a reason; the database refuses it otherwise.

## What it keeps and what it drops

| Kept (licence class `own_collected`, source `own.<platform>.<tool>`) | Never read, so never stored |
| --- | --- |
| Places: name, location, category, address, area, country, website, the venue's own Instagram link, hours, price band, open or closed | Phone and WhatsApp numbers (choice C3), e-mail, owner names, photos, follower lists, popular times, menus |
| The platform's public rating, count and spread, and the public page for the credit link | Reviewer names, IDs, profile links, photos, review links, owner replies, likes |
| Up to 5 review excerpts per place, 300 characters, contact details and handles removed, **only where the review-text switch is on** (off by default, choice C2) | Organiser, performer and poster names, poster images, guest lists, comments |
| Events: title, times, venue, category, ticket and event page, lowest price | Handles, account IDs, post links, captions, comments, photos, video |
| Trend counts per item and day: people, posts, the venue's own posts | Anything a plug-in does not name |

A key that is not on the plug-in's allow-list is never read, never logged and never stored. A trend
line with a value under `handle`, `username`, `author`, `owner`, `profile_url` or `post_url` refuses
the whole file.

Own data ranks **last** (licence rank 7, choice C1): it shows only where no venue, our own checks,
open data, partner, public page or vendor value exists for that field.

## Run it

Docker only. Commands run against `DATABASE_URL` (by default the test database `tonightly_b27`,
built by `services/vendor-import/bin/test-db.sh`; never the shared `postgres` one).

```bash
cd services/own-import
bash bin/test.sh                         # lint and every test (unit only without the local stack)
bash bin/run.sh check samples/places-example          # allow-list and manifest check, no database

bash bin/run.sh source add own.instagram.instaloader --platform instagram --kinds trends --credit "Instagram"
bash bin/run.sh source status
bash bin/run.sh source on  own.instagram.instaloader --by <founder id> --decided "8 Dec 2026: Instagram counts for Westlands only"
bash bin/run.sh market     own.instagram.instaloader KE on --by <founder id> --decided "..."
bash bin/run.sh import inbox/<folder> --dry-run
bash bin/run.sh import inbox/<folder>
bash bin/run.sh holds list | holds accept <id> --by <id> | holds reject <id> --by <id>
bash bin/run.sh source off own.instagram.instaloader
bash bin/run.sh purge --confirm own.instagram.instaloader --by <founder id> --decided "..." [--takedown <id>] [--block-platform]
bash bin/run.sh takedown item --source <key> --place <id> | --event <id> | --trend <id> | --excerpt <id> --by <id> [--takedown <id>]
bash bin/run.sh drill samples/places-example --on-a-copy --by <founder id>
```

## A delivery

A folder in `inbox/` (git-ignored) with two files:

* `manifest.json`: `source_key`, `kind` (`places`, `reviews`, `events`, `trends`), `format`
  (`own-places-v1`, `own-reviews-v1`, `own-events-v1`, `own-trends-v1`), `platform`, `market`
  (`KE`), `collected_from`, `collected_to`, `records` (line count), `data_sha256`, and optionally `tool`;
* `data.jsonl`: one JSON record per line. See `samples/` (made-up data, addresses ending `.example`).

Logins, cookies, session files, proxy settings and tool configs never go in a delivery, in the
database or in git.

## How a run works

One transaction under a per-source lock: a failed or stopped run keeps nothing.

1. **Check the delivery**: manifest present and allow-listed; hash and line count match; kind,
   format and platform agree with the source.
2. **Check the switches**: the source is not paused (a dry run may run on a paused source), not
   purged, on in the market, its platform not blocked; never a `google_maps` source while a Google
   Places key is configured (S12).
3. **Read** each line through its plug-in (allow-list), and **validate** it. A broken record is
   skipped and counted by number and reason, never by content. Over 5% broken refuses the file.
4. **Skip** opted-out places and domains, removed or held listings, and blocked items.
5. **Match** places with B27's matcher: 0.9 and up merges, 0.6 to 0.9 goes to a person, below is new.
   A new place waits for a person until the source is onboarded (choice C4).
6. **Write**: field values with the record's own `fetched_at`; ratings (a jump past
   `vendor.refresh_jump` is held for a person); excerpts only where review text is on; a "closed"
   on a place we list as open goes to a person; events wait in the discovery store until onboarded;
   trend counts through `ranking.record_buzz` with `voice_key = '*'` and no link.
7. **Log** the run in `vendor_import_runs` (counts and hashes only) and **delete** the delivered
   folder (choice C6). Only folders inside `inbox/` are deleted.

A dry run does all of this, then rolls back; only its run log row stays.

## Switches, takedown and purge

| Switch | Effect |
| --- | --- |
| `source off` | At once: values stop winning, ratings and excerpts stop being served, places only this source names are hidden, buzz labels and trending rows for its items go. New rows are refused (55000). |
| `market <key> KE off` | The same, in that market only. A city key (`city:nairobi`) wins over its country. A missing key means off. |
| `own_review_text` (app_config) | Own excerpts show only where this and the vendor review-text switch (with its dated plan) are both on. Seeded off. |
| `takedown item` | Deletes this source's data on one place, event or trend item, recomputes, hides if needed, and blocks it (`own_import_blocks`). An excerpt's text hash is blocked for every source. |
| `purge --confirm` | B08's `purge_source` through B21's founder door: every row from the source, in one transaction. `--block-platform` stops every own source for that platform. A purged source stays paused until the founder reopens it (`source on --reopen-purged`). |

B27 (bought vendor data) stays off. Its switches never touch own sources, and the other way round:
this service imports only B27's pure code (`match`, `clean`, `hours`, `price`, `categories`,
`ratings`), never its command line, switches or database code.
