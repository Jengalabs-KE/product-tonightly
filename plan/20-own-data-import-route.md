# 20. Import route for data Nilay collects himself

Design for plan/19 task 0.3 (`plan/19-sprint-plan-2026-12-08.md:50`), covering N10
(`plan/17-review-feedback-build-plan.md:278`). Step 2.9 builds it (`plan/19…:95`). Step 2.13 drills its
takedown (`plan/19…:99`, T5 at `plan/17…:35`). Design only: no code and no migration in this part.

Readable copy for Nilay: no shared document could be made from this session; this file is the
copy. See the hand-over `.handover/ps03-build.md`.

## 1. Summary for Nilay

**What you do.** You run your own tools on your own machine (for example Instaloader or TikTok-Api,
`plan/19…:183`). You turn their output into one of the four file shapes in section 2: places, reviews,
events or trend counts. You put the file and a short manifest in the import inbox. You decide, in words,
when a new source may go live.

**What Plansy does.** The import route reads files you deliver. It never fetches anything, never signs
in anywhere, never runs or schedules a collection, and never calls your tools. Build agents never write
or run a tool that gets round bot blocks, CAPTCHAs, logins or rate limits (N11, `plan/17…:279`). Repo
rule 1 is unchanged; only you can edit it (N12, `plan/17…:280`).

For each file the route:

1. reads only the fields on the allow-list (section 2); everything else is never read;
2. drops personal data at the door: no names, handles, profile links, photos of people or personal
   phone numbers;
3. matches places to the ones we hold, holds unsure cases for a person, and logs the run;
4. stores every value with its source tag, licence class and the time it was collected (section 3);
5. obeys a kill switch per source, a switch per market, and the review-text switch (section 5);
6. can remove one item, one place or a whole source within 24 hours, and blocks it from coming back
   (section 6).

A value from your data never beats a venue's own answer, our own checks, open data, a partner feed, a
public page or bought vendor data. It only fills gaps.

**Choices only you can make** (recommendation first):

| # | Choice | Recommendation |
| --- | --- | --- |
| C1 | Where your data ranks against other sources | **Last**, below bought vendor data (licence rank 7, section 3). |
| C2 | Whether review text from your files is ever shown | **Off.** It can only come on in a market where the vendor review-text switch is also on, so it follows DECISIONS 25 (off at public launch). |
| C3 | Phone and WhatsApp numbers from your files | **Rule, not a choice: never read.** We cannot tell a business line from a person's own phone (repo rule 2). Venue claims and open data supply numbers. |
| C4 | New places that only your data knows | **Held for a person** until 20 of that source's items are checked with at most 2 corrections. After that, a new place goes live when its candidate confidence (source reliability × the quality of its allow-listed fields) is 0.8 or more; below that it stays held. (A new place has no match score, so the match score cannot be the test.) |
| C5 | Trend files | **Rule, not a choice: counts only, made on your machine.** The import route never sees a handle or a post link, and social platforms deliver trend counts only (S2). |
| C6 | The delivered file after import | **Deleted after a successful run**; a failed or refused delivery is deleted or quarantined within 24 hours (only its SHA-256 hash stays in the run log). |
| C7 | Markets | **Kenya only** at first (`{"KE": true}` on each source). |
| C8 | Credit wording | Name the platform and link to its public page for the place: "Google Maps rating 4.4 (1,210), checked 12 Nov". Never "via third-party data", which means bought data. |
| C9 | Repo rule 1 | Yours to edit or keep (N12). This design works either way: it only reads files. |

## 2. The files you deliver

### 2.1 Delivery

Each delivery is a folder in `services/own-import/inbox/` (git-ignored, like
`services/vendor-import/.gitignore:2`). It holds two files:

* `manifest.json`: what the file is;
* `data.jsonl`: one JSON record per line.

Manifest fields (all required unless marked):

| Field | Meaning |
| --- | --- |
| `source_key` | The source this file belongs to, for example `own.instagram.1`. A neutral key: it never names the tool (section 3.1). Must already exist (section 3). |
| `kind` | `places`, `reviews`, `events` or `trends`. |
| `format` | `own-places-v1`, `own-reviews-v1`, `own-events-v1` or `own-trends-v1`. |
| `platform` | Where the data was collected: `google_maps`, `instagram`, `tiktok`, `facebook`, `web` or `other`. Must match the source. |
| `market` | Country code, for example `KE`. |
| `collected_from`, `collected_to` | Dates the collection covered. |
| `records` | Number of lines in `data.jsonl`. |
| `data_sha256` | Hash of `data.jsonl`. |
| `tool` (optional) | Tool name and version, for your own record. Stored in the run log as text only. It is the only place a tool name is kept. |

What is **never** in a delivery, in the database or in git: logins, cookies, session files, proxy
settings, tool configs or notes on how a collection got past a block. Those stay on your machine or in
the company files.

### 2.2 Field allow-lists

The plug-in reads only the keys named below. A key that is not listed is never read, never logged and
never stored, whatever it holds. This is the same rule as B27's plug-ins
(`services/vendor-import/tonightly_vendor/formats/base.py:15-29`, "reads only the keys it needs",
`services/vendor-import/README.md:130-133`).

**Places (`own-places-v1`)**

| Read | Notes |
| --- | --- |
| `external_id` | The platform's own key for the place. Stored in `place_external_ids` under `system` = the source key. |
| `name`, `lat`, `lng` | Required. A record without them is skipped and counted. `name` is scrubbed (2.3). |
| `category_raw` | Scrubbed (2.3), then mapped to our categories with B27's mapper (`tonightly_vendor/categories.py`). |
| `address`, `locality`, `country` | Text, 300 characters at most, scrubbed (2.3). |
| `website` | Cleaned with B27's `clean.website` (`clean.py:140`), then by the URL rule in 2.3: query string and fragment removed, and any social profile or post link refused (B27's cleaner alone keeps every host but Google, with its query string). |
| `hours` | `{"0": ["12:00-23:00"]}`, 0 = Monday, as B27 (`model.py:49`). |
| `status` | `open`, `closed_temporarily` or `closed_permanently`. A closure goes to a person, never straight to the listing. |
| `price_band` | 1 to 4. |
| `rating`, `rating_count`, `spread` | The platform's public rating and count. |
| `page_url` | The platform's public page for the place, for the credit link. Cleaned by the URL rule in 2.3. A social host is allowed only for a place page on that platform's own place-page path shape (for example a Google Maps place path); never a profile or post. |
| `fetched_at` | When your tool saw the record. Required. |

Never read, even if present: phone, WhatsApp, email, owner name, `instagram` and any other social handle or
profile link (a claimed venue gives its own account; a business account cannot be told from a person's),
photos, reviewer data, follower lists,
"people also visited", popular-times graphs, menus copied from photos.

Made-up example:

```json
{"external_id": "plc-0001-example", "name": "Made-up Rooftop Grill", "lat": -1.2921, "lng": 36.8219,
 "category_raw": "Bar & grill", "address": "1 Example Road", "locality": "Westlands", "country": "KE",
 "website": "https://rooftop-grill.example", "hours": {"4": ["17:00-02:00"], "5": ["17:00-02:00"]},
 "status": "open", "price_band": 3, "rating": 4.4, "rating_count": 1210,
 "page_url": "https://maps.example/place/plc-0001-example", "fetched_at": "2026-12-07T19:20:00+03:00"}
```

**Reviews (`own-reviews-v1`)**

| Read | Notes |
| --- | --- |
| `external_id` | The place's key, as in the places file. The place must already be matched. |
| `text` | Cleaned with B27's `clean.scrub` (`clean.py:24`: contact details removed) and cut to 300 characters (`clean.cut`, `clean.py:33`). |
| `rating` | 1 to 5. |
| `review_date` | Date only. |
| `fetched_at` | Required. |

Never read: author name, author ID, profile link, author photo, review link, photos, owner reply, likes,
"local guide" level, machine translation. At most 5 excerpts per place, as B27
(`services/vendor-import/README.md:18`).

Made-up example:

```json
{"external_id": "plc-0001-example", "text": "Great view at sunset, the grill takes a while on Fridays.",
 "rating": 4, "review_date": "2026-11-29", "fetched_at": "2026-12-07T19:21:00+03:00"}
```

**Events (`own-events-v1`)**

| Read | Notes |
| --- | --- |
| `external_id` | The platform's key for the event. |
| `title` | 200 characters at most, scrubbed (2.3). |
| `starts_at`, `ends_at` | With time zone. `starts_at` required. |
| `venue_external_id` or `venue_lat` + `venue_lng` + `venue_name` | Links the event to a place. `venue_name` is scrubbed (2.3). |
| `category_raw` | Scrubbed (2.3), then mapped to our event types. |
| `ticket_url` | The organiser's or ticket seller's public page only. URL rule in 2.3. |
| `price_from`, `currency` | Lowest price, in the currency's main unit. |
| `page_url` | Public event page, for credit. URL rule in 2.3: a post or profile link on a social host is refused. |
| `fetched_at` | Required. |

Never read: poster images, organiser or performer personal names, guest lists, "going" lists, comments,
contact numbers.

Made-up example:

```json
{"external_id": "evt-0042-example", "title": "Made-up Friday Jazz Night", "starts_at": "2026-12-12T20:00:00+03:00",
 "ends_at": "2026-12-12T23:30:00+03:00", "venue_external_id": "plc-0001-example", "category_raw": "Live music",
 "ticket_url": "https://tickets.example/e/0042", "price_from": 1500, "currency": "KES",
 "page_url": "https://events.example/e/0042", "fetched_at": "2026-12-07T19:30:00+03:00"}
```

**Trend counts (`own-trends-v1`)**

One line per item, platform, channel and day. Counts only.

| Read | Notes |
| --- | --- |
| `item_kind` | `place` or `event`. |
| `item_external_id` or `item_id` | The platform key from a places or events file, or our own place or event ID. Unknown items are skipped and counted; a trend file never creates a place. |
| `family` | `instagram`, `tiktok` or `facebook` (B46's families, `20261203120000_b46_01_buzz.sql:31`). |
| `channel` | `mention`, `hashtag` or `own_post`. |
| `day` | Local date. |
| `voices` | Distinct people that day, **not counting the venue itself or its paid partners** (counted on your machine). A person who posts three times is one voice. |
| `mentions` | Posts that day, after your cap of 3 per person per day (B46's `max_mentions_per_voice_day`, `b46_01_buzz.sql:112`). Includes the venue's own and paid posts; they are taken off below. |
| `self_posts`, `paid_posts` | Posts by the venue itself, and paid partnerships. Never stored as mentions: the importer stores `mentions − self_posts − paid_posts` as `mentions` and `min(voices, that number)` as `voices`; a row where either is 0 or less is skipped and counted (S11). |

Never read, and must not be in the file: handles, account IDs, names, post links, captions, comments,
photos, video. With choice C5, the import route has no way to learn who posted. A social platform
(`instagram`, `tiktok`, `facebook`) can deliver this format only (S2).

### 2.3 Personal data in text and links

* **Every free-text field** (`name`, `category_raw`, `address`, `locality`, event `title`, `venue_name`,
  review `text`) goes through `clean.scrub` (`clean.py:24`), which removes phone numbers, emails and
  `@handles`, and is then cut to its length limit. Tests `event_title_scrubbed` and
  `test_free_text_fields_scrubbed`.
* **Every URL** (`website`, `page_url`, `ticket_url`) loses its query string and fragment, so share and
  tracking tags (`igshid`, `fbclid`, `utm_*`) never reach the database. Test `urls_lose_query_strings`.
* **Social profile and post links are refused.** A URL on a social host (Instagram, TikTok, Facebook, X,
  and the like) whose path is a profile, a post, a reel or a story is dropped, and the field stays empty.
  The only exception is `page_url` for a place's page on its own platform, on an allow-list of path
  shapes. Test `website_drops_social_profiles`.
* **Names inside text cannot be caught by rules.** A title can still say "DJ <a person's name>". This is a
  stated risk (section 8). The cover is the takedown path (section 6.1 and the event scrub in S15), not a
  claim that the text is clean.

Made-up example:

```json
{"item_kind": "place", "item_external_id": "plc-0001-example", "family": "instagram", "channel": "mention",
 "day": "2026-12-06", "voices": 14, "mentions": 17, "self_posts": 2, "paid_posts": 0}
```

Worked case: the venue, 2 paid partners and 1 fan who posts 3 times in a day. The file says `voices: 1`
(the fan only; the venue and partners are not counted), `mentions: 6`, `self_posts: 1`, `paid_posts: 2`.
The importer stores `mentions` 3 and `voices` `min(1, 3)` = 1. A row whose only posters are the venue or
paid partners has `voices: 0` and is skipped.

## 3. Source tags, licence class, risk tier and provenance

### 3.1 One source per platform and tool

Every platform and tool pair is its own row in `public.sources`
(`supabase/migrations/20261130100200_b08_03_places.sql:7-25`), so each can be switched off and purged
alone, as each vendor is (`services/vendor-import/README.md:128-133`).

| Column | Value for your sources |
| --- | --- |
| `key` | Neutral source key `own.<platform>.<n>`, for example `own.instagram.1`, `own.google_maps.1`. It never names the tool: the key is the `system` on `place_external_ids`, readable for a live place, and B27's read returns it to the API. The tool name stays in the run log only. Fits the key check at `b08_03_places.sql:9`. |
| `type` | New value `own` (schema change S1). Not `vendor`: B27's global `vendor_sources` switch pauses every `type = 'vendor'` source (`20261203122700_b27_01_vendor_import.sql:247-249`), and B27 stays off (N8). Your data must not ride on that switch. |
| `licence_class` | New value `own_collected` (S1). Not `vendor`: B27's Google tile and its label "via third-party data" read `licence_class = 'vendor'` (`b27_01_vendor_import.sql:510-545`). |
| `risk_tier` | 4 (the highest, as the vendor at `b27_01_vendor_import.sql:21`). |
| `reliability` | 0.5 to start. The warehouse moves it from curators' checks (`services/warehouse/README.md:125-135`). |
| `paused` | **true** at creation. Switching on is a recorded decision (section 5.1). |
| `market_switches` | `{}` at creation, which means off everywhere. You turn on `{"KE": true}`. |
| `name` | For example "Instagram counts, collected by Plansy". Shown in the admin console only. |
| `url_or_handle` | The platform's home page, for example `https://www.instagram.com`. Never a person's account. |

A side table `own_sources` (S2) holds what the `sources` row cannot: the platform, the kinds of file the
source may deliver, and the credit label shown to users.

### 3.2 Licence rank

`private.licence_rank` (`b08_03_places.sql:40-44`) orders venue 1, ours 2, open 3, partner 4,
public_page 5, vendor 6. Add `own_collected` = 7 (S1). B08's recompute picks winners by this rank first
(`20261130100800_b08_09_data_jobs.sql:48-53`; the same for things to do at
`20261207121100_pex_01_activities.sql:397`). So a value from your data shows only where no other
running source gives that field. This holds the rule "never beats a venue's own answer, our own checks
or open data".

### 3.3 Provenance stored per value

| Kind | Where each value lives | Provenance on the row |
| --- | --- | --- |
| Place facts | `public.place_field_values`, one row per place, field and source (`b08_03_places.sql:128-143`) | `source_id`, `licence_class = 'own_collected'`, `fetched_at` = the record's `fetched_at` (not the import time), `confidence` = source reliability × match score |
| Place link | `public.place_sources` (`20261129000000_schema_v0.sql:61`; FK to `sources.key` at `b08_03_places.sql:146-150`) and `public.place_external_ids` with `system` = source key (`b08_03_places.sql:101-109`) | Source key; `raw_facts` holds only the allow-listed facts |
| Ratings | `public.place_ratings_external` (`b08_03_places.sql:153-165`) | `source_id`, `as_of` = date of `fetched_at` |
| Review excerpts | `public.place_review_excerpts` (`b08_03_places.sql:168-180`): 300 characters, no reviewer name, photo, ID or link | `source_id`, `market`, `review_date` |
| Events | B02's discovery store: `discovery_sources` row with `adapter = 'own_import'`, `source_type` = the new `own_import` value ranked last (S14), and `source_ref` = our source (`20261130101100_b08_12_b02_discovery.sql:12-25`); `discovery_item_sources` keeps each source's own facts (`b08_12…:62-75`). B26 publishes to `events`, and `event_sources` keeps the link (`20261130100300_b08_04_events.sql:65-79`). Own items are never re-checked (S13) | `source_id`, `url` = `page_url` (stored, never fetched), `first_seen`, `last_checked` null, `evidence` per field |
| Things to do | `activity_field_values` and `activity_sources` (`pex_01_activities.sql:133-170`) if a place record maps to one | As places |
| Trend counts | `ranking.buzz_observations` (`b46_01_buzz.sql:26-59`), written only through `ranking.record_buzz` (`b46_01_buzz.sql:126-181`) | `source_id`, `family`, `channel`, `day`, `observed_at` = end of `day`; `voice_key = '*'`, `url` null, the existing `voices` and `mentions` columns, filled as in S11, always with `is_self` and `is_paid` false |
| The run | Run log (section 4) | File name, SHA-256, counts, errors by record number. Never content |

Photos are never imported (`place_photos` gets no rows from these sources), so no Google or social photo
is ever re-hosted.

## 4. Import steps

The route is a new service, `services/own-import`. It **copies the shape** of B27 and **shares its pure
code**: it imports B27's matcher (`tonightly_vendor/match.py`, `decide` at `match.py:164`), cleaners
(`clean.py`), hours, prices and categories as a library. It does **not** share B27's command line,
switches or run logic, because those are tied to `licence_class = 'vendor'`, the global
`vendor_sources` switch and the "never with a Google key" start-up rule for bought data. B27 stays off
(N8); switching B27 on or off must never touch your sources, and the other way round.

Commands (mirroring `services/vendor-import/README.md:37-50`):

```
own-import source add own.instagram.1 --platform instagram --kinds trends --credit "Instagram"
own-import source status
own-import source on  own.instagram.1 --founder <staff id> --decided "8 Dec 2026: Instagram counts for Westlands only"
own-import market     own.instagram.1 KE on|off --founder <staff id> --decided "…"
own-import import inbox/<folder> --dry-run
own-import import inbox/<folder>
own-import holds list | holds accept <id> | holds reject <id>
own-import source off own.instagram.1
own-import purge --confirm own.instagram.1 [--takedown <id>]
own-import takedown item  --source <key> --place <id> | --event <id> | --excerpt <id> [--takedown <id>]
own-import drill <folder> --on-a-copy
```

### 4.1 Steps of one run

1. **Check the delivery.** Manifest present; `data_sha256` matches; `records` matches the line count;
   `kind` and `platform` match the source's `own_sources` row; the source exists and has `type = 'own'`.
2. **Check the switches.** The source is not paused (a dry run may run on a paused source, a real run
   may not: B08 refuses rows from a paused source with error 55000, `20261130101600_b08_17_review_source_switch.sql:77-113`).
   The manifest's market is on in `market_switches`. A purged source is refused. A source whose
   platform is `google_maps` is refused while a Google Places key is configured (S12), for the same
   reason B27 refuses (`b27_01_vendor_import.sql:548-563`).
3. **Read** each line through the format's plug-in. Only allow-listed keys are read (section 2.2).
   Personal data is never read, so it cannot be stored.
4. **Validate** each record: required fields, types, ranges (ratings 0–5, price band 1–4, text 300
   characters), coordinates inside the market's city boxes, `fetched_at` not in the future and not older
   than the manifest's `collected_from`. A broken record is skipped and counted by reason and record
   number, never by content (B27's `RecordError`, `formats/base.py:11-12`).
5. **Skip what must not come in**: places and domains on `source_optouts`
   (`20261130100700_b08_08_ops_agents_analytics.sql:132-140`) and `discovery_optouts`
   (`b08_12…:126-135`); removed listings (B21 drops these at the door,
   `20261202170000_b21_01_admin_actions.sql:170-195`); anything on the new `own_import_blocks` list
   (S9, section 6); excerpts whose text hash is blocked (`b27_01_vendor_import.sql:425-450`, which
   already applies to every source).
6. **Match** places with B27's rules: same external ID, or nearby (100 m; 300 m for large venues), or
   the same website within 1 km; score **0.9 and up** merges, **0.6 to 0.9** goes to a person, below that
   is a new place (`services/vendor-import/README.md:62-65`). **Events** are matched by discovery's dedupe
   code (`services/discovery/src/discovery/dedupe.py`), which own-import calls as a library: same ticket
   link, or same venue place, start within 2 hours and the same normalised title. A match with an event a
   better source already lists only attaches the own source (no field is written). No match creates the
   item in the discovery store with the `own_import` source type, which ranks last (S14). When a better
   source later lists the same event, its values replace the own values. Trend and review lines must name
   an item we already hold. Every URL in a record is also checked: a `page_url` host must belong to the
   source's platform, and a `web` or `other` source may not use the hosts of the named platforms.
7. **Write** inside one transaction, under a per-source lock (as B27, `importer.py:632-633`):
   * matched places: new `place_field_values` rows, then B08 recomputes winners
     (`b08_09_data_jobs.sql:37-77`);
   * new places: `candidates` rows (`b08_08…:23-37`) with a `verification_queue` item, reason
     `new_source`, until the source is onboarded (choice C4); after that, live as bulk data;
   * ratings: a jump past `vendor.refresh_jump` (`b27_01_vendor_import.sql:571-574`) is held in
     `vendor_rating_holds` (`b27_01…:50-75`, which takes any source) and the old value stays;
   * excerpts: only where the review-text switch is on for that place and market (section 5.3);
     otherwise none is stored;
   * a "closed" status on a place we list as open: a `venue_changes` item for a person; it never changes
     the listing by itself (as B27, `README.md:72-75`);
   * events: `discovery_items` with `decision = 'queue'` until onboarded, `next_check_at` null, so no
     re-check ever fetches them (S13);
   * trend counts: `ranking.record_buzz`, which skips paused sources and unknown items
     (`b46_01_buzz.sql:152-157`), with the self and paid posts taken off the counts (section 2.2, S11).
8. **Log** the run (section 4.3) and delete the delivered folder (choice C6). The command line catches
   every error and logs only the record number and the reason, never a record's values, so no file text
   reaches the server log or the Postgres log (a database check error prints the failing row, so the CLI
   validates first and never lets one fire on file content).

**Nothing is ever fetched, for any item.** Discovery's re-check job fetches the link of every live or
pending item whatever its adapter (`freshness.py:146-200`). S13 keeps own items out of it, so a post or
ticket link from your files is stored and shown but never requested by our servers. Test
`test_recheck_makes_no_request_for_own_item`.

A **dry run** does steps 1 to 6, then rolls back. It prints counts: records read, skipped by reason,
matched, held, new, refused. It writes only a run log row with `dry_run = true`.

### 4.2 What makes a run fail whole

Nothing from the file is kept if any of these happens:

* manifest missing, hash or record count wrong, or `kind`/`platform` not the source's;
* source unknown, not `type = 'own'`, paused, purged, or its market off;
* a `google_maps` source while a Google key is configured;
* more than 5% of records broken (likely the wrong format);
* any record carries a field the plug-in treats as a personal-data tripwire with a value in it, in a
  trend file (`handle`, `username`, `author`, `owner`, `profile_url`, `post_url`). The plug-in checks only
  that these key names are present, never their values (they stay "never read", 2.2). The trend format
  must be counts only; a file that is not is refused, and the run log says which key, never its value.
  A refused or failed delivery is deleted or quarantined (hash only) within 24 hours;
* the run is stopped, loses its lock, or any database error occurs (one transaction, as B27,
  `README.md:58`).

### 4.3 Run log

Reuse `public.vendor_import_runs` (`b27_01_vendor_import.sql:25-45`). It already takes any source,
keeps counts and file hashes only, and is staff-read-only. Change its `mode` check to add `events`,
`trends` and `market_switch` (S10). A failed or stopped run is logged either way.

## 5. Switches

All three switches are read at read time, so turning one off hides at once; deletion follows.

### 5.1 Kill switch per source (`sources.paused`)

| | |
| --- | --- |
| Who | Off: curators, ops, founder. On: founder only, with a reason (`admin_source_update`, `b21_01_admin_actions.sql:1469-1511`). |
| New source | Starts paused. Switching on writes who decided, when and why to `source_decisions` (S3); a trigger refuses the change unless the actor is a staff member with the founder role and a reason is given, whatever door it comes through (S4). The command line takes the founder's staff id and sets that actor. |
| What disappears, at once | The source's place values stop winning: B08 recomputes every place it touched (`b08_09_data_jobs.sql:161-174`), so the next source's value shows, or the field empties. Its ratings, excerpts and photos stop being served: the API reads with the service key, so row-level policies do not apply to it; the one read that counts is `private.place_own_ratings` (S6), which applies `source_readable` (`b08_03_places.sql:321-324`), `own_market_on` and `source_review_text_on`. The policies at `:383-389` stay as a second guard. A place that only this source names is hidden (the generalised hiding rule, section 5.4). **An event that no running source still lists is hidden too** (S15); it shows again when the source is allowed again and no takedown holds it. Trend counts stop counting (`b46_03_buzz_first_seen.sql:74-75`, `pltrend_03_inputs_people_rsvp.sql:79`) and its buzz sheet rows stop showing (`b46_01_buzz.sql:422`). Search documents refresh in the same transaction (`b25_01_search_docs.sql:847`). |
| What disappears, within the hour | Buzz labels and trending lists that rested on the source. Today they wait for the next hourly run (`b46_02_buzz_hourly.sql:27-60`); S11 makes the switch clear them at once. |
| What is refused | Any new row from the source, in every table that records a source (error 55000, `b08_17…:117-118`). |
| On again | Values come back by recompute; hidden places show again if the rule now allows and no takedown holds them (`b27_01…:142-161`). A purged source cannot come back this way (section 6.4). |

### 5.2 Market switch (`sources.market_switches`)

Today nothing honours this column (`STATUS.md:134`). For `type = 'own'` sources it becomes binding (S5):

* Keys are country codes (`"KE"`) or cities (`"city:nairobi"`); a city key wins over its country.
* A **missing key means off**. A new source has `{}`, so it is off everywhere.
* Only the founder may change it (`b21_01_admin_actions.sql:1485-1490`).

What disappears, at once, in that market: the source's place values stop winning there (recompute
filters by `private.own_market_on`, S5); its ratings and excerpts there stop being served (through
`private.place_own_ratings`, S6, which the API must use; the restrictive policy, like B27's at
`b27_01…:288-307`, is a second guard only); places and events in that market that only this source names
are hidden (S8, S15); its trend counts there stop counting. The importer refuses rows for that market. A
trigger on `market_switches` runs the recompute and hide or show for the places and events of that source
in the market that changed, and drains the search refresh queue (`ranking.drain`) as a pause does (S5).

### 5.3 Review-text switch

Today `private.review_text_on(place, market)` reads only the `vendor_review_text` flag and DECISIONS 25's
dated plan (`b27_01_vendor_import.sql:494-500`, replacing `b08_03_places.sql:335-340`). It has no
source, so it cannot tell your excerpts from bought ones.

New rule (S7): `private.source_review_text_on(source, place, market)` is true only when **all** of these
hold:

1. `private.review_text_on(place, market)` is true (the vendor switch and its dated plan are on);
2. for a source with `licence_class = 'own_collected'`: a new flag `own_review_text` is on for the
   place's city or country (`private.flag_on`, `flag_on_country`,
   `20261130100100_b08_02_reference_and_people.sql:288-300`). Seeded **off** at global scope;
3. the source's market switch is on for that market.

So your review text is off by default, and can never be on where bought review text is off, including
after 2 Apr 2027 when the plan turns it off for the public launch (`b27_01…:565-570`).

What disappears, at once: `private.place_own_ratings` (S6) applies `source_readable`,
`own_market_on` and `source_review_text_on`, and the API serves own ratings and excerpts only through it.
The excerpt read policy on `place_review_excerpts` (`b08_03_places.sql:385-387`) also calls the new
function, but the API skips row-level policies, so the function is the guard that counts. Within a day: B08's nightly deletion
(`b08_09_data_jobs.sql:313-320`) also calls it and deletes them. While off, the importer stores no
excerpts.

### 5.4 What "a running source must name the place" means here

B27's rule (`private.b27_needs_hiding`, `b27_01_vendor_import.sql:114-125`): a place that has vendor
values stays live only if a running source, allowed in its market, gives it a name. For your sources the
rule is the same, with "vendor" widened to "vendor or own-collected" and "allowed in its market" meaning
the source's market switch (S8):

* a place only your data knows goes hidden when its source is paused, opted out, switched off in that
  market, or purged;
* a place that also has an Overture, OpenStreetMap, venue or partner name stays live; only your values
  go;
* the same guard stops any other door (a rejected takedown, a merge undo, a publish) putting such a place
  live (`b27_01…:188-222`);
* after a purge, a place only your data named is emptied to "Listing removed", as B27 does
  (`b27_01…:367-417`), so the row keeps no content of yours;
* **events follow the same rule** (S15): an event is hidden when no running source, allowed in its market,
  still lists it, on pause, opt-out, market-off or purge; and after a purge or an item takedown, an event
  only your data named has its title and venue text emptied on `events`, and its title and location
  emptied on `discovery_items` (the event version of "Listing removed"). Today `purge_source` and
  `purge_discovery_source` keep those bare facts (`b08_09…:275-281`, `b08_12…:215-218`), and a title is
  free text that can name a person, so they must go.

## 6. Takedown and purge

Every notice is a `takedown_requests` row with its 24-hour due time
(`b08_08_ops_agents_analytics.sql:102-130`); staff act through B21's console
(`pex_01_activities.sql:776-845` for targets, `:847` onward for the action). This matches the policy
(`docs/legal/05-takedown-policy.md:11`, `:30-38`, `:62-72`).

### 6.1 One item

| Item | Action | Blocked from re-import by |
| --- | --- | --- |
| One review excerpt | `private.vendor_excerpt_takedown` (`b27_01…:453-471`): deletes that text for the place from every source | Text hash in `vendor_excerpt_blocks` (`b27_01…:425-450`); the trigger already covers every source |
| One source's data on one place (wrong or unwanted facts, rating) | New `private.own_item_takedown(source, place, request)` (S9): deletes that source's field values, rating, excerpts, `place_sources` and external IDs for the place; recomputes; hides the place if the rule in 5.4 says so; tombstones it for the warehouse | `own_import_blocks` row (scope `item`, platform + external ID + place). The importer skips it; a trigger refuses it from any `own` source |
| One event from one source | Same function for events: deletes that source's `event_sources` and `discovery_item_sources` rows; the event is hidden if no source is left (as `purge_source`, `b08_09…:271-278`), and, if only own data named it, every copy of it is emptied or deleted, as the purge does (S15(b): the merged `payload`, `events_history`, `ticket_url`, embedding and answer cache included) | `own_import_blocks` (scope `item`, platform + external ID + event, and the event ID it came from) |
| One trend count | Same function: deletes the source's `buzz_observations` for the item, and the item's `ranking.buzz` row so the label goes now | `own_import_blocks` (scope `item`); also `ranking.buzz_optouts` if the venue asks for no label (`b46_01_buzz.sql:62-69`) |
| Personal data of a non-user found anyway | Hide at once (`admin_takedown_act` hide), then the item action above | Allow-list change in the plug-in plus a block row (policy step 3, `05-takedown-policy.md:66`) |

### 6.2 One place (a venue's notice)

`admin_takedown_act` with "remove" runs `private.admin_remove_listing` (`b21_01_admin_actions.sql:108-145`):
the place is set to removed and loses every outside source's values, ratings, excerpts, photos and raw
facts, its embedding, cached answers and old versions, and the warehouse is told. Things to do at the
venue go too (`pex_01_activities.sql:628-640`). A removed listing stays removed: later rows from any
loader are dropped at the door (`b21_01…:147-202`). The venue's domain or handle goes on the opt-out
lists (`admin_add_optout`, `b21_01…:206`), which the importer checks before it writes (step 5).

### 6.3 One source (a platform's notice, or your own choice)

Founder only: `private.admin_source_purge` (`b21_01_admin_actions.sql:1514-1535`), or
`own-import purge --confirm <key>`. Both run B08's `private.purge_source` (`b08_09_data_jobs.sql:181-309`;
it is defined once, and later migrations hook into it through `purge_runs` triggers). The source is
paused first, then every row from it is deleted, winners are recomputed, places left with no source are
hidden, and a proof is written to `purge_runs` (`b08_08…:157-167`) and the run log.

If the notice is from the platform (for example Instagram asks us to remove all its data), add an
`own_import_blocks` row with scope `platform`. Then no `own` source for that platform can be switched on
or write a row, so a new source key cannot bring the data back.

### 6.4 Blocked from re-import

* A purged source stays paused. Switching it on is refused unless the founder adds
  `--reopen-purged` with a reason (as B27, `services/vendor-import/README.md:83`, `switches.py:140`).
* Item and platform blocks (`own_import_blocks`, S9) are append-only, hold no content (keys and hashes
  only), outlive a purge, and are checked by the importer and by a trigger on every table an `own`
  source writes.
* Excerpt hashes (`vendor_excerpt_blocks`) and removed listings (`admin_keep_removed_children`) already
  block every source.

### 6.5 Every place a copy can live, and what clears it

| Where | Cleared by | Within |
| --- | --- | --- |
| `place_field_values`, the `places` row's columns | `purge_source` delete + recompute (`b08_09…:225-263`) | The purge transaction |
| `places_history`, `events_history`, `deals_history` (old versions) | `purge_source` (`b08_09…:288-294`); B27 scrub hook for rows only your data named (`b27_01…:406-409`, widened by S8) | The purge transaction |
| `place_sources.raw_facts`, `place_external_ids` | `purge_source` (`b08_09…:233-238`) | The purge transaction |
| `place_ratings_external`, `place_review_excerpts`, `place_photos` | `purge_source` (`b08_09…:227-236`) | The purge transaction |
| `candidates`, `verification_queue`, `venue_changes`, `deals`, `page_cache` | `purge_source` (`b08_09…:239-248`); open queue items closed (`b27_01…:333-337`) | The purge transaction |
| `vendor_rating_holds` | B27 purge hook (`b27_01…:332`) | The purge transaction |
| Events, `event_sources`, B02's discovery store and its history | `purge_source` (`b08_09…:231`, `:271-278`) and `purge_discovery_source` (`b08_12…:198-231`) | The purge transaction |
| **Event title, venue text and location** of events only own data named (`events.title`, `events.venue_text`, `discovery_items.title`, `discovery_items.location`) | The event scrub (S15), run by the purge and by `own_item_takedown`. The purge keeps these bare facts for events another source lists; the takedown of an event only own data named empties them and every other copy (S15(b)) | The purge transaction |
| Things to do | `activity_on_purge_started` (`pex_01_activities.sql:577-601`) | The purge transaction |
| "Good for" evidence | `ranking.on_purge_run_goodfor` (`20261208123000_pbp41b_01_good_for.sql:677-689`) | The purge transaction |
| **Search** documents (`ranking.place_docs`, `ranking.event_docs`) and `places.search_text` | B25 drains the refresh queue at purge end (`b25_01_search_docs.sql:825-845`); `search_text` is generated | The purge transaction |
| Embeddings | Cleared for re-embedding (`b08_09…:280-284`) | The purge transaction |
| Tilly's **cache** of answers (`answer_cache`) | `purge_source` (`b08_09…:285`) | The purge transaction |
| Feeds | `ranking.feed` reads live documents and listings; nothing is stored per source | At once |
| **Trend** observations (`ranking.buzz_observations`) | `ranking.on_purge_run_buzz` (`b46_01_buzz.sql:185-192`) | The purge transaction |
| Buzz labels (`ranking.buzz`) | **Gap today**: kept until the next hourly run. S11 adds a purge and switch hook that deletes the rows of affected items | The purge transaction (after S11) |
| Trending lists (`ranking.trending_lists`, `ranking.trending_entries`) | **Gap today**: an item already on the list keeps its rank until the next run. S11 deletes affected list rows and sets open entries to `ended` | The purge transaction (after S11) |
| **Warehouse** lake | `warehouse_tombstones` rows (`b08_09…:296-297`); the warehouse applies purges and tombstones to every landing file (`services/warehouse/README.md:38`, `:92-93`). Excerpts are not exported (no `wh_export` view for them, `20261130120000_b32_warehouse.sql:611-697`); buzz is exported as counts only (`b46_01_buzz.sql:444`) | Next warehouse run; the drill checks it runs within 24 hours |
| Marts (`public.mart_*`) | Rebuilt from the cleaned lake at the next publish (`services/warehouse/README.md:43`) | Next warehouse run |
| The delivered file in the inbox | Deleted after a successful run (C6); a failed or refused delivery is deleted or quarantined (hash only) within 24 hours; a purge also deletes any folder for that source still waiting | At once; 24 hours for failed deliveries |
| Process logs (CLI output, Postgres log) | The CLI logs only record numbers and reasons; no row values reach a log (4.1 step 8). Name the Postgres log retention in the drill report | Log retention period |
| Run logs, `purge_runs`, `source_decisions`, audit log | Kept 7 years as the record (`05-takedown-policy.md:52-54`). They hold counts, hashes and keys, never content | Not cleared, by design |
| Database backups | Hold purged rows until they age out. Name the backup retention in the drill report; a restore must re-run every purge since the backup | Backup retention period |
| Phones' offline cache and any API response cache | App data refresh on next open; API responses for place pages must not be cached longer than 1 hour | 1 hour (a rule with a test: 7.2 and test 55) |

## 7. Schema and code changes, and tests

### 7.1 Schema changes (as text; step 2.9 writes the migration)

* **S1. New type and licence class.** `public.sources.type` check (`b08_03_places.sql:10-11`) adds `'own'`.
  `licence_class` checks on `sources` (`:16`), `place_field_values` (`:134`) and
  `activity_field_values` (`pex_01_activities.sql:142`) add `'own_collected'`.
  `private.licence_rank` (`b08_03_places.sql:40-44`) returns 7 for `'own_collected'`.
* **S2. `public.own_sources`**: `source_id uuid primary key references sources(id) on delete restrict`;
  `platform text not null check (platform in ('google_maps','instagram','tiktok','facebook','web','other'))`;
  `kinds text[] not null check (kinds <@ array['places','reviews','events','trends'] and cardinality(kinds) > 0)`;
  `credit_label text not null check (char_length(credit_label) between 2 and 60)`;
  a check that `platform in ('instagram','tiktok','facebook')` allows only `kinds = array['trends']`
  (social platforms deliver trend counts only; a venue's own account comes from a claim, not from here);
  `onboarded boolean not null default false`; `checks integer not null default 0`;
  `corrections integer not null default 0`; timestamps. A trigger requires
  `sources.type = 'own'` and `licence_class = 'own_collected'`. Staff read; service writes.
* **S3. `public.source_decisions`**: `id`, `source_id` FK, `action text check (action in ('on','off','market','review_text','reopen_purged'))`,
  `detail jsonb`, `decided_by uuid not null references staff(id)` (the staff table that `admin_begin` reads), `reason text not null check (char_length(reason) >= 10)`,
  `decided_at timestamptz not null default now()`. Append-only (no update or delete; same pattern as
  `discovery_append_only`, `b08_12…:164-185`). Kept 7 years.
* **S4. Trigger `sources_own_decision`** before update of `paused`, `opted_out`, `market_switches` on
  `public.sources`, for `type = 'own'`: on `paused true → false` or any `market_switches` change, require
  that `private.actor()` (`b08_01_foundation.sql:37-40`) is a **staff row with the founder role** and
  `current_setting('tonightly.decision_reason')` is 10+ characters, else raise 55000; insert the
  `source_decisions` row. A service connection can set `tonightly.actor` to any UUID, so "not null" is not
  enough; the trigger looks the actor up in the staff table, so the founder-only promise holds for every
  door, not only `admin_source_update` (`b21_01_admin_actions.sql:1469-1511`, which keeps its own check).
  `own-import source on` and `own-import market` take `--founder <staff id>`, set `tonightly.actor` to it
  and the reason from `--decided`; without a founder staff id they stop before the database call. Refuse `paused → false` while
  the source's last `purge_runs` row is newer than its last `reopen_purged` decision, or while an
  `own_import_blocks` row of scope `platform` matches its platform. New `own` sources must be inserted
  with `paused = true` (check on insert).
* **S5. Market switch.** New `private.own_market_on(p_source uuid, p_city uuid, p_country text) returns boolean`:
  true for any source not of type `own`; for `own`, the city key `city:<slug>` if present, else the
  country key, else false. Change `private.recompute_place_fields` (`b08_09_data_jobs.sql:51-52`) to
  add `and private.own_market_on(s.id, pl.city_id, pl.country)` to the winner filter (join `places pl`),
  and the same in `private.activity_recompute_fields` (`pex_01_activities.sql:377-400`). New trigger
  `sources_own_market_changed` after update of `market_switches` for `type = 'own'`: recompute every place
  the source touched, then hide or show places by the rule in S8 and events by S15, and call
  `ranking.drain` as `ranking.on_source_switch` does on a pause (`b25_01…:850-860`), so search documents
  do not keep own values until the worker runs.
* **S6. Ratings read.** The API reads with the service key, so row-level policies do nothing on that path;
  only a function the API calls can hide a value. New read
  `private.place_own_ratings(p uuid, p_market char(2))`, built like `place_vendor_ratings`
  (`b27_01…:510-545`) but for `licence_class = 'own_collected'`, with the credit label from
  `own_sources` and the platform page link from `place_sources`. **It applies three tests to every row:**
  `private.source_readable(source)` (not paused, not opted out), `private.own_market_on(source, city,
  country)` and, for excerpts, `private.source_review_text_on(source, place, market)` (S7). Own ratings
  and excerpts are served only through it. A restrictive policy on `place_ratings_external` for anon and
  authenticated (`own_market_on`) stays as a second guard.
* **S7. Review text.** New `private.source_review_text_on(p_source uuid, p uuid, market char(2))` as in
  section 5.3. Replace the `place_review_excerpts_read` policy (`b08_03_places.sql:385-387`) to call it
  with `source_id`; `private.place_own_ratings` (S6) calls it for the API path. Change `private.delete_switched_off_excerpts` (`b08_09_data_jobs.sql:313-320`) to
  call it. Seed `app_config ('global', 'own_review_text', false, is_public true)`. Add both to the
  helper list the app roles may call (`supabase/tests/001_coverage_test.sql`).
* **S8. Hiding rule.** Change `private.b27_needs_hiding` (`b27_01_vendor_import.sql:114-125`) so its
  first test reads `s.licence_class in ('vendor','own_collected')` and the running-source test adds
  `and private.own_market_on(s.id, pl.city_id, pl.country)`. Change `private.b27_source_switched`
  (`b27_01…:166`) to run for `new.licence_class in ('vendor','own_collected')`, and
  `private.b27_on_purge_started` (`b27_01…:339`) to scrub for both classes. Keep the names so every
  caller follows.
* **S9. `public.own_import_blocks`**: `id`, `scope text check (scope in ('item','platform'))`,
  `platform text not null`, `external_id text`, `place_id uuid`, `event_id uuid`, `item_kind text`,
  `takedown_request_id uuid references takedown_requests(id) on delete set null`, `created_by uuid`,
  `created_at`. Check: scope `item` needs `external_id` or a place or event ID. Append-only. Trigger
  `own_blocked` before insert on `place_field_values`, `place_sources`, `place_ratings_external`,
  `place_review_excerpts`, `event_sources`, `discovery_item_sources` and `ranking.buzz_observations`:
  for rows from an `own` source, drop the row (return null) if a block matches its platform and item.
  An item block always carries the place or event ID it was taken from. New
  `private.own_item_takedown(p_source uuid, p_kind text, p_id uuid, p_request uuid)` as in 6.1,
  service role only, logged with `private.log`. For an event that only own data named, it runs the event
  scrub (S15). The same scrub runs inside the purge (`b27_on_purge_started` hook, S8).
* **S10. Run log modes.** `vendor_import_runs.mode` check (`b27_01…:28-29`) adds `'events'`, `'trends'`,
  `'market_switch'`.
* **S11. Trend rows and caches.** `ranking.buzz_observations.voice_key` check
  (`b46_01_buzz.sql:36`, `:52`) allows `'*'` on `mention` rows. **No column is added**: the existing
  `not null` columns `voices` and `mentions` (`b46_01_buzz.sql:37-38`, written by `record_buzz` at `:138`)
  carry the own counts, and every other adapter's rows stay as they are. A trigger requires, for `own`
  sources, `voice_key = '*'`, `url is null` (no post links, so no person can be traced), `is_self = false`
  and `is_paid = false`. The file's `voices` already leaves out the venue and its paid partners (2.2). The
  importer stores `mentions − self_posts − paid_posts` as `mentions` and `min(voices, mentions stored)` as
  `voices`; a row left with 0 of either is skipped and counted. So the venue and paid partners are never in
  `voices`: venue + 2 paid partners + 1 fan posting 3 times gives `voices` 1. **`ranking.refresh_buzz`
  (`b46_03_buzz_first_seen.sql:32`, join at `:74-75`) is changed so the signal rows also carry `star_voices`
  (the `voices` of a counted `'*'` mention row) and a family's voices are
  `greatest(count(distinct voice)` for named voices, `max(poster_voices)`, `max(star_voices))`**: the
  busiest day stands in, as for posters at `b46_03:148-149`, never the sum over days. One person posting on
  three days is 1 voice and earns no family. (Today the `voice <> '*'` filter at `b46_03:148` gives own rows
  0 voices, so they could never reach `min_family_voices`.) Mentions are **not** changed: B46 already adds a
  counted `'*'` row's `voices` to `mentions` (`b46_03:87`), and the rule stays "voices, not posts".
  `ranking.trending_inputs`
  (`pltrend_03_inputs_people_rsvp.sql:17`, joins at `:79`, `:87`) gets the same change. Both also add `private.own_market_on`. New
  hook on `purge_runs` insert and on a source pause: delete `ranking.buzz` rows and
  `ranking.trending_lists` rows for items with observations from that source, and set their open
  `ranking.trending_entries` to `ended`. This closes the gap for every source, not only yours.
* **S12. Google content check.** New `private.google_content_on()`: true when `private.vendor_source_on()`
  (`b27_01…:559-563`) is true or a running `own` source has platform `google_maps`. Start-up checks that
  refuse a Google Places key call it. B09's start-up check today calls `vendor_source_on`; it is changed to
  call `google_content_on` (7.2, test 52).
* **S13. Own items are never re-checked.** Discovery's `run_rechecks` and `recheck_url`
  (`services/discovery/src/discovery/freshness.py:146-200`) fetch the ticket link or source page of every
  live or pending item. Own items get `next_check_at` null and `recheck_url` returns none for adapter
  `own_import`; `run_rechecks` also skips that adapter as a second guard. A re-check run makes no request
  for an own item.
* **S14. Events: matching and rank.** Discovery picks winning fields by `PRECEDENCE` of `SourceType`
  (`services/discovery/src/discovery/models.py:62-76`, `dedupe.py:191-203`) in memory, in the discovery
  pipeline. Add `own_import` to `SourceType`, ranked last in `PRECEDENCE`. Own sources get
  `discovery_sources.source_type = 'own_import'`. The importer calls the dedupe step as in 4.1 step 6. The
  writer (`writer.py:553-562`, `:640-655`) is changed so that a later better source's values replace the
  values of an event an own source created, and own re-imports never overwrite a value a better source
  holds.
* **S15. Events: hide and scrub.** (a) `private.b27_needs_hiding`'s event version: an event hidden when it
  has own values and no running source, allowed in its market, lists it, called on pause (`b08_09:162-174`
  `source_pause_changed`), opt-out, market-off (S5) and purge; shown again when allowed and no takedown holds
  it. Today pause recomputes places only, and the discovery writer keeps such an event live
  (`writer.py:410-412`, `status_only`). (b) The event scrub: for an event only own data named, empty
  `events.title` and `events.venue_text` (the real column, `b08_04_events.sql:27`) and
  `discovery_items.title` and `discovery_items.location` to a fixed "Listing removed" text. The purge
  (`purge_source`, `b08_09_data_jobs.sql:275-294`, and `purge_discovery_source`, `b08_12…:213-218`)
  already clears the rest, and its hook calls the scrub. **`own_item_takedown` for an event that only own
  data named does the same emptying itself**, because it runs neither purge. On `discovery_items`:
  `payload`, `score_parts` and `reasons` set empty, and `venue_name` (a real column there) set null. On
  `events`: `title`, `venue_text` (fixed text), and `ticket_url`, `description`, `organiser_name` and
  `performers` cleared. It deletes the event's `events_history` and `answer_cache` rows, sets the event's
  `embedding` to null and writes a warehouse tombstone. An event a better source also lists keeps its text:
  only this source's `event_sources` and `discovery_item_sources` rows go, and the discovery item is set
  back for a re-merge from the sightings that remain.

### 7.2 Code changes

* New service `services/own-import`: package `tonightly_own`, CLI as in section 4, plug-ins
  `own_places_v1`, `own_reviews_v1`, `own_events_v1`, `own_trends_v1` (each a `Plugin` subclass as in
  `formats/base.py:15-29`). Depends on `tonightly_vendor` as a path dependency for `match`, `clean`,
  `hours`, `price` and `categories` only.
* `services/own-import/.gitignore`: `inbox/`, `*.session`, `*.cookies`, `*.cfg`.
* `services/own-import/samples/`: made-up files only, web addresses ending in `.example`.
* Admin console (B21): show `own` sources with their market switches, decisions and blocks. The console
  cannot target an excerpt, one source's data on a place, or a trend item today (`admin_takedown_targets`
  takes places, events and activities only), so those actions run from the `own-import takedown` command
  line; adding console targets is left for later. No new admin power: switching on stays founder-only.
* B09 serves own ratings and excerpts only through `private.place_own_ratings` (S6), not by reading the
  tables; B09's start-up check calls `private.google_content_on()` (S12) instead of `vendor_source_on`.
* API responses for place pages are not cached longer than 1 hour (test 55).
* Discovery (B02): `own_import` source type, re-check skip and event winner change (S13, S14).

### 7.3 Tests for step 2.9 (one per rule)

Python tests in `services/own-import/tests/`, database tests in `supabase/tests/`.

| # | Rule (section) | Test |
| --- | --- | --- |
| 1 | Only allow-listed keys are read (2.2) | `test_places_plugin_ignores_unknown_keys`: a record with `phone`, `owner_name`, `photos`, `reviewer` stores none of them |
| 2 | Reviews keep no reviewer data (2.2) | `test_reviews_plugin_drops_author_and_links` |
| 3 | Review text is scrubbed and cut (2.2) | `test_review_text_scrubbed_and_300_chars` |
| 4 | Events keep no posters or personal names (2.2) | `test_events_plugin_drops_poster_and_people` |
| 5 | Trend file with a handle fails whole (4.2) | `test_trend_file_with_handle_refused_whole` |
| 6 | Trend rows store `'*'` and no link (2.2, S11) | pgTAP `own_buzz_rows_have_no_person` |
| 7 | Phone and WhatsApp never read (C3) | `test_places_plugin_never_reads_phone` |
| 8 | Manifest hash and count checked (4.2) | `test_manifest_mismatch_fails_whole` |
| 9 | Over 5% broken fails whole (4.2) | `test_broken_share_fails_whole` |
| 10 | One transaction (4.2) | `test_error_midway_keeps_nothing` |
| 11 | Dry run writes nothing but its log (4.1) | `test_dry_run_rolls_back` |
| 12 | Source tag and provenance on every value (3.3) | pgTAP `own_values_carry_source_licence_fetched_at`: `fetched_at` = record time |
| 13 | Never beats venue, ours or open data (3.2) | pgTAP `own_collected_ranks_last`: with venue, staff, open, vendor values present, the own value never wins |
| 14 | Match thresholds (4.1) | `test_match_09_merges_06_holds_below_new` |
| 15 | New places held until onboarded (C4) | `test_new_place_queued_until_onboarded` |
| 16 | Rating jump held (4.1) | `test_rating_jump_held_old_value_kept` |
| 17 | Closure goes to a person (4.1) | `test_closed_status_makes_venue_change` |
| 18 | Opted-out and removed places skipped (4.1) | `test_optout_and_removed_skipped` |
| 19 | New source starts paused (3.1, S4) | pgTAP `own_source_inserted_paused` |
| 20 | Switch-on records who, when, why (5.1, S4) | pgTAP `own_on_needs_actor_and_reason`: without either, 55000; with both, one `source_decisions` row. Also `own_on_refuses_non_founder_actor`: an actor that is any UUID, a curator or an ops staff member gets 55000 and no row; only a founder staff id switches on, and `decided_by` references that staff row |
| 21 | Paused source refuses writes (5.1) | pgTAP `own_paused_refuses_rows` (55000) |
| 22 | Kill switch hides values, ratings, excerpts, sole-source places at once (5.1) | pgTAP `own_pause_hides_now`: also calls `private.place_own_ratings` and gets no own rating or excerpt |
| 23 | Kill switch clears buzz labels and trending rows at once (5.1, S11) | pgTAP `own_pause_clears_buzz_and_trending` |
| 24 | Missing market key means off (5.2) | pgTAP `own_market_missing_is_off` |
| 25 | Market off hides in that market only (5.2) | pgTAP `own_market_off_hides_ke_not_gb`: also calls `private.place_own_ratings` for a KE and a GB place; the trigger drains the search queue |
| 26 | City key wins over country (5.2) | pgTAP `own_market_city_beats_country` |
| 27 | Only founder changes market switches (5.2) | admin test `curator_cannot_change_own_market` |
| 28 | Own review text off by default (5.3) | pgTAP `own_review_text_default_off` |
| 29 | Own text never on where vendor text is off, incl. the dated plan (5.3) | pgTAP `own_review_text_follows_vendor_plan` |
| 30 | Text switch off hides at once and nightly deletes (5.3) | pgTAP `own_review_text_off_hides_then_deletes`: `private.place_own_ratings` returns no excerpt the moment the flag goes off; the nightly job then deletes them |
| 31 | Hiding rule: sole-source place hidden, shared place stays (5.4) | pgTAP `own_needs_hiding_sole_vs_shared` |
| 32 | No door puts a hidden own-only place live (5.4) | pgTAP `own_guard_blocks_live` |
| 33 | B27 switch does not touch own sources, and the other way round (4) | pgTAP `vendor_switch_leaves_own_alone` |
| 34 | Google key refused with a `google_maps` own source (S12) | `test_google_key_refuses_google_maps_source` |
| 35 | One excerpt taken down and blocked (6.1) | pgTAP `own_excerpt_takedown_blocks_hash` |
| 36 | One place's data from one source taken down and blocked (6.1) | pgTAP `own_item_takedown_place_blocked` |
| 37 | One event from one source taken down and blocked (6.1) | pgTAP `own_item_takedown_event_blocked` |
| 38 | One trend item taken down; label gone now (6.1) | pgTAP `own_item_takedown_trend` |
| 39 | Venue removal reaches own data and blocks it (6.2) | pgTAP `own_place_removed_stays_removed` |
| 40 | Source purge leaves nothing (6.3) | `test_purge_proof_own_source` (B27's proof list, `services/vendor-import/README.md:92-104`) |
| 41 | Platform block stops any own source of that platform (6.3) | pgTAP `own_platform_block_refuses_new_key` |
| 42 | Purged source cannot be switched on without reopen (6.4) | pgTAP `own_purged_stays_paused` |
| 43 | Run log holds no content (4.3) | `test_run_log_counts_and_hashes_only` |
| 44 | Delivered file deleted after success (C6) | `test_inbox_folder_deleted_after_import` |
| 45 | Nothing fetched (1) | `test_no_network_calls`: the test runs with networking blocked and passes; a check that `tonightly_own` imports no HTTP client |
| 46 | Pause, opt-out or purge hides events no running source lists (5.1, S15) | pgTAP `own_pause_hides_events`: an own-only event is hidden, a shared event stays, the event shows again on switch-on |
| 47 | Market off hides events in that market (5.2, S15) | pgTAP `own_market_off_hides_events` |
| 48 | A re-check run fetches nothing for own items (4.1, S13) | `test_recheck_makes_no_request_for_own_item`: a fetcher that fails on any call; own items have `next_check_at` null and are skipped |
| 49 | Own event loses to a better source (4.1, S14) | `own_event_loses_to_ticketing_source`: an own-created event, then a ticketing or venue source lists it; the better title, times and link win and a later own import changes none |
| 50 | Social platforms deliver trends only (S2) | pgTAP `social_source_trends_only`: an `instagram`, `tiktok` or `facebook` source with `places`, `reviews` or `events` kinds is refused |
| 51 | No Instagram handle read from a place (2.2) | `places_plugin_never_reads_instagram`: a record with `instagram` stores nothing from it |
| 52 | Google check at start-up (S12, 7.2) | `test_b09_startup_refuses_google_key_with_google_maps_source` |
| 53 | Trend rows can earn `talked_about`; self and paid posts are not mentions (2.2, S11) | pgTAP `own_trend_row_earns_talked_about`: three own days with `voices` ≥ `min_family_voices` earn the label; a row of 17 mentions with 2 self and 3 paid stores 12; a row of all self posts is skipped; the existing `voices` and `mentions` columns are used and no column is added; one voice posting on three days (voices 1 each day) earns no family, because the busiest day is counted, not the sum; a row whose only voices are the venue or paid partners (file `voices` 0) earns none; the venue + 2 paid partners + 1 fan with 3 posts stores `voices` 1 |
| 54 | Free text, URLs and social links (2.3) | `event_title_scrubbed` (a title with a phone number, an email and an `@handle` is cleaned), `urls_lose_query_strings` (`?igshid=…&utm_source=…#x` is gone from `website`, `page_url`, `ticket_url`), `website_drops_social_profiles` (an Instagram, TikTok or Facebook profile or post link in `website` is empty; a `web` source with an Instagram `page_url` is refused); also `test_free_text_fields_scrubbed` for `name`, `address`, `locality`, `category_raw` and `venue_name` |
| 55 | API cache of place pages at most 1 hour (6.5) | `test_place_page_cache_max_age_3600` |
| 56 | Event scrub after purge and takedown (5.4, 6.1, S15) | pgTAP `own_event_scrub_after_purge_and_takedown`: for an event only own data named, `events.title`, `events.venue_text`, `discovery_items.title` and `discovery_items.location` are the fixed text after the purge and after `own_item_takedown`; also, after `own_item_takedown`, `discovery_items.payload` is `{}` and holds no title or venue name (checked by text search), `discovery_items.venue_name` is null, `events.ticket_url` is null, no `events_history` or `answer_cache` row is left for the event, its embedding is null and a warehouse tombstone exists; an event a better source also lists keeps its text |
| 57 | Failed and refused deliveries are cleaned (4.2, 6.5) | `test_failed_delivery_removed_within_24h` |
| 58 | No file text in process logs (4.1) | `test_cli_logs_record_number_only` |

### 7.4 Takedown drill for step 2.13

On a copy of the database, with a made-up delivery of 200 places, 300 excerpts, 40 events and 500
trend rows in one `own` source, all shared with fixture open data where possible:

1. File a takedown request in admin for one excerpt, one place, one event and the whole source.
2. Act on each: the place removal through the console (`admin_takedown_act`); the excerpt, item and
   source actions through the `own-import takedown` and `purge` command line, because the console cannot
   target them today (7.2).
3. Check, for each, every row of the table in 6.5: no copy left in places, history, raw facts, external
   IDs, ratings, excerpts, candidates, queue, events, discovery store, things to do, good-for evidence,
   search documents, embeddings, answer cache, buzz observations, buzz labels, trending lists and
   entries; warehouse tombstones written and applied by a warehouse run; the inbox empty. **For every
   event only the own source named, check that `events.title`, `events.venue_text`,
   `discovery_items.title` and `discovery_items.location` hold the fixed "Listing removed" text, that
   `discovery_items.payload` is empty and holds no title or venue name, that `events_history` has no row
   for the event, and that
   process logs and the Postgres log hold no record text.** Also check that a re-check run made no request
   for an own item.
4. Re-import the same delivery: nothing taken down comes back.
5. Record the time from request to last check. Pass: under 24 hours end to end, and under 1 hour for
   everything but the warehouse run.

## 8. Risks, stated plainly

* **Platform terms.** Instagram, TikTok, Facebook and Google Maps terms forbid automated collection
  without permission, and some forbid using the data commercially. Tools that get round blocks or log in
  break those terms. Accounts can be banned and the platform can send a notice or sue. This is your risk
  (N10, N11). Plansy limits harm by storing facts and counts, crediting the platform, and removing a
  whole platform's data in one step (6.3).
* **Copyright in review text.** Each review belongs to its author. Showing it without a licence is a
  copyright risk under the Copyright Act 2001, separate from platform terms
  (`docs/product/08-places-data-plan.md:32`). That is why review text is off by default (C2) and short.
* **Personal data (Kenya Data Protection Act 2019).** Collecting people's handles, names, faces or
  numbers is processing personal data without consent. The allow-lists keep it out of Plansy, and the
  trend format is counts only (C5). Names inside free text (an event title that names a performer) cannot
  be caught by rules; the takedown path and the event scrub are the cover. But your own machine still
  holds raw tool output with personal data.
  Delete it as soon as the counts file is made. Plansy cannot control what stays on your machine.
* **Database rights and Google's terms.** Mixing Google Maps content collected outside Google with a
  Google Places key breaks Google's platform terms; S12 refuses the two together.
* **Accuracy.** Collected data can be stale or wrong. It ranks last (C1), new places wait for a person
  (C4) and closures never change a listing by themselves.
* **Backups.** A purge cannot reach database backups until they age out (6.5). A restore must re-run
  every purge since the backup date.
* **What remains yours alone:** running the tools; the legality of collection; holding and deleting the
  raw output on your machine; answering platform notices about your accounts; and editing repo rule 1 if
  you want it changed (N12). Plansy's share is what it stores and shows, and that follows the rules
  above.
