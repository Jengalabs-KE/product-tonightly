# YouTube trend counts (source `youtube_data_api`)

This job would count, for a few Nairobi places and events a day, how many recent YouTube videos
name them and how many views those videos have. It uses only the official YouTube Data API v3 with
an API key. It never opens a youtube.com page.

**Verdict: `forbidden`.** YouTube's developer policies bar the use this job was built for. The code
carries the verdict as a constant (`VERDICT` in `tonightly_ingest/youtube.py`). While it is not
`allowed`, `run` makes no request and writes no count. No setting, flag or environment variable
changes it; only a code change that Nilay approves can. Everything else is built and tested, so the
job is ready if Nilay gets YouTube's written approval (see "What would make it allowed").

## What we read

All pages were read logged out on 8 December 2026. None of them shows a "last updated" date.

| What | Link | Status |
|---|---|---|
| YouTube API Services Terms of Service | https://developers.google.com/youtube/terms/api-services-terms-of-service | read |
| YouTube API Services Developer Policies | https://developers.google.com/youtube/terms/developer-policies | read (sections III.A, III.C.5, III.D, III.E.2, III.E.4, III.E.6 from the page text; section IV, the definitions, not checked word for word) |
| Developer Policies guide (allowed and not allowed uses) | https://developers.google.com/youtube/terms/developer-policies-guide | read |
| Branding guidelines | https://developers.google.com/youtube/terms/branding-guidelines | read |
| Getting started: default quota | https://developers.google.com/youtube/v3/getting-started | read |
| Quota cost of each call | https://developers.google.com/youtube/v3/determine_quota_cost | read |
| search.list reference | https://developers.google.com/youtube/v3/docs/search/list | read |
| videos.list reference | https://developers.google.com/youtube/v3/docs/videos/list | read |
| Error codes | https://developers.google.com/youtube/v3/docs/errors | read (the first part word for word; the end of the page only in summary) |
| Quota and compliance audits | https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits | read |
| robots.txt, `youtube.googleapis.com` (the only host the job calls) | https://youtube.googleapis.com/robots.txt | read |
| robots.txt, `www.googleapis.com` | https://www.googleapis.com/robots.txt | read: 404, no file |

## Findings

### 1. New or derived metrics: forbidden (this is the deciding rule)

Developer Policies, III.E.4.h: API clients must not "access or use API Data to create new or derived
data or metrics." The same item says data from elsewhere shown next to API Data needs "a clear and
prominent disclosure" that it is not from YouTube.

Developer Policies guide: "Don't use YouTube's API to offer independently calculated or derived
metrics or data that replace or provide new data that isn't available via YouTube's API services."

The guide allows only this: "Acceptable metrics are those that use only YouTube API data and combine
them via simple mathematical calculations (combine them via addition, subtraction, averages,
multiplication, division). These metrics must not incorporate any other external data sources."

The guide also says: "These policies are only applicable to audited developers with analytics use
cases that have explicitly applied for permission to create additional metrics and/or store
statistical data through the standard quota extension request from (starting June 01, 2026)." and
"If you have not applied for this permission and/or your use case has not been approved, don't
create derived metrics and/or store data beyond what is permitted in the developer policies."

What it means for us: "videos that name this Nairobi place this week" is a new number. YouTube does
not offer it; we make it by matching video titles against our own place and event list (an outside
data source). Even the plain view total of those videos is tied to our place list. That is a derived
metric with outside data, which needs an approved audit first. We have none.

### 2. Mixing with other data: forbidden

Developer Policies guide, under "not allowed": "Merge or combine YouTube API data with any other
data." and "Display data from YouTube next to data from other platforms without clarifying the
difference between the types and sources of data."

Developer Policies, III.E.2.a: "Do not aggregate API Data except that you may only aggregate API Data
relating to YouTube channels" under the same content owner, viewable only by that owner.

What it means for us: the sprint plan (row 2.8) puts outside signals into one trending score
(ps208). Feeding YouTube counts into that score merges them with Plansy's own data and the other
sources. Counting videos from many channels into one number per place is aggregation across content
owners.

### 3. Keeping the data: 30 days at most

Developer Policies, III.E.4.b: an API client "must not store statistics retrieved as Non-Authorized
Data for more than 30 days." III.E.4.d: a client "may temporarily store limited amounts of
Non-Authorized Data" for no more than 30 calendar days, then "must either delete or refresh the
stored data." (Non-Authorized Data is data read with an API key, without a user signing in; the
exact definition in section IV was not checked word for word.)

What the code does: every row expires 29 days after it was fetched, and every run (paused or not)
deletes expired rows first.

### 4. Screens: credit, privacy policy and YouTube terms

Terms of Service, section 10.3: "All API Clients must provide proper attribution in accordance with
the YouTube Branding Guidelines and these Terms of Service (where applicable) when using the YouTube
Brand Features."

Branding guidelines: "You should feature the appropriate branding logo on any page where the YouTube
API has a presence. The logo should appear next to the location where the API implementation appears
on the page. Any logo used within an application must be clickable and needs to link back to YouTube
content or to a YouTube component of that application." Also: "You must never use the YouTube name
or any abbreviation ... in conjunction with the overall name of your application."

Developer Policies, III.A.1: "API Clients must display a link to YouTube's Terms of Service
(https://www.youtube.com/t/terms), and they must also state in their own terms of use that, by using
those API Clients, users are agreeing to be bound by the YouTube Terms of Service."

Developer Policies, III.A.2: "Each API Client must require users to agree to a privacy policy before
users can access the API Client's features and functionality." The policy must say the client uses
YouTube API Services and link to the Google Privacy Policy (http://www.google.com/policies/privacy).

What it means for us: any screen that shows a YouTube count needs the YouTube logo linking to
YouTube next to it, a "From YouTube" label set apart from Plansy's own numbers, a link to YouTube's
terms, and Plansy's terms and privacy policy updated as above. None of those screens exist.

### 5. Quota and cost

Getting started: "Projects that enable the YouTube Data API have a default quota allocation of 100
`search.list` calls, 100 `videos.insert` calls, and 10,000 units per day combined for all other
endpoints. Default quota, which is subject to change..." and "All API requests, including invalid
requests, incur at least a one-point quota cost."

Quota costs: "Daily quotas reset at midnight Pacific Time (PT)." and "The `search.list` and
`videos.insert` methods have their own quota buckets. Each of these methods has a default daily limit
of 100 per day. The quota cost is 1 per call." `videos.list` costs 1 unit and takes up to 50 video IDs.

Audits: "If you would like to request additional quota beyond the default allocation, you must first
complete an audit to show that your project is in compliance with the YouTube API Services Terms of
Service."

What the code does: at most 80 `search.list` calls and 200 units of `videos.list` a Pacific day,
and at most 20 searches a run. Both are counted before each call. The free quota costs nothing; a
key needs a Google Cloud project, which is Nilay's step.

### 6. Errors

Error codes page: "`quotaExceeded (403)` ... The request can't be completed because you have exceeded
your quota" and "`rateLimitExceeded (403)` ... The request rate limit has been exceeded. Wait and
retry the request." No 429 is listed on the part of the page read word for word.

What the code does: any 401 or 403 (including both of the above) stops the run at once. A 429 or a
5xx backs off (2, 4, 8 seconds) and tries again three times, then stops the run.

### 7. Scraping and robots.txt

Developer Policies, III.E.6: no scraping of YouTube; "Public search engines may scrape data only in
accordance with YouTube's robots.txt file" or with YouTube's prior written permission. The job does
not scrape: it calls only `https://youtube.googleapis.com/youtube/v3/search` and `/videos`.

`https://youtube.googleapis.com/robots.txt` is YouTube's general file. It disallows `/results`,
`/comment`, `/watch_ajax` and similar web paths for every agent; it does not disallow `/youtube/v3/`.
`https://www.googleapis.com/robots.txt` returns 404. The API host is allowed by robots.txt.

### 8. Places and businesses

Not found: no rule in what we read names places, venues or businesses. The rules above apply anyway.

## What would make it allowed (Nilay's choice)

1. Apply for YouTube's API Compliance Audit with an analytics use case and ask for permission to make
   a derived metric ("videos that name a venue") and to use it with other data; go ahead only on
   written approval. Then change `VERDICT` to `allowed` in a reviewed commit, with the approval's
   date in this file.
2. Or drop the job. The other trend sources (Wikipedia pageviews, Google Trends, TikTok Creative
   Center, Reddit) do not depend on it.

Showing plain YouTube numbers with no matching to places (for example the view count of a video a
venue posts itself, shown as "From YouTube") is a different, smaller feature; it was not checked here.

## How it works

- Entry point: `python -m tonightly_ingest.youtube <command>`, from `services/ingest`, with
  `DATABASE_URL` set. No new dependency: standard library and `psycopg`.
- `run --area nairobi [--limit N] [--dry-run]`
  1. Deletes expired rows, and the rows of any item that is removed, under a takedown hold or opted
     out in any list (always, also while paused or forbidden, before the verdict check).
  2. Stops, exit 0, with one plain line, when: the verdict is not `allowed`; the source is paused or
     opted out; or `YOUTUBE_API_KEY` is not set. No request is made.
  3. Picks the items: live upcoming events first (soonest first), then places not read for longest
     (never read first). Only live listings in the area box, not removed, not under a takedown, not
     opted out. One rule, `ranking.youtube_item_blocked`, decides "removed, held or opted out" for
     the candidate list, the save guard and the delete. It reads this source's opt-outs,
     `ranking.buzz_optouts`, `public.source_optouts` with scope `venue` (the app stores a lower-cased
     venue name, matched with the place name, the event's own `venue_text`, or an event's title) and
     `public.discovery_optouts` of kinds `place_ids`, `venues` and `organisers` (an event's organiser
     name). An event follows its venue: it is also blocked when its place is removed or under an open
     or closed takedown hold, and its counts are deleted in the same transaction (the place trigger
     sweeps its events; the takedown trigger sweeps every blocked item). Places only in going-out
     categories (food, drinks, nightlife, culture, events), not permanently closed. Names that are or
     could be a person's name are skipped.
     An event is searched only when it has a known venue (its linked place), the venue's name is not
     a person's, and its title, once the venue name, event words (live, concert, show, tour, party,
     night, nights, fest, festival, experience, edition), activity words (jazz, brunch ...), filler
     words and joining words (at, in ...) are taken out, has nothing left. So "Jazz Night at Kifaru
     Lounge" at Kifaru Lounge is searched; "Nviiri Live at Carnivore" is not. A place word alone is
     not enough, and a venue word never clears a person word. Skipped events are counted in the run
     log by reason (never a name). Events with only a `venue_text` and no place are never searched.
  4. For each item: one `search.list` call (videos published in the last 7 days, Kenya region),
     asking only for the video id and title; then one `videos.list` call for the view counts of the
     videos whose title names the item. Titles are checked in memory and dropped.
  5. Writes one row per item and Nairobi day. A rerun of the same day updates that row, never adds a
     second one.
  - `--dry-run` prints the items and queries it would use. It makes no request and writes no count
    (expired rows are still deleted).
- The source row is type `feed`, licence class `public_page`: the closest of the six classes for a
  public source used under its own terms without a contract (`partner` needs an agreement, `open` an
  open licence, `vendor` a paid feed).
- `takedown --place <id> | --event <id> [--request <takedown request id>]` deletes the item's rows and
  adds it to `ranking.youtube_optouts`, so no later run reads it.
- `status` prints the verdict, the switch, whether a key is set (never the key), today's budget and
  the row counts.

### Who turns it on

The source row `youtube_data_api` is created paused on first use. Only Nilay unpauses it:

```sql
update public.sources set paused = false where key = 'youtube_data_api';
```

That alone does nothing while the verdict is `forbidden`.

### How Nilay makes the key (steps only; nothing here was done)

1. Google Cloud console, signed in with the company Google account: create a project, for example
   "plansy-trends".
2. APIs and services, Library: enable "YouTube Data API v3".
3. APIs and services, Credentials: create an API key. Restrict it to "YouTube Data API v3" and to the
   server's IP address.
4. Put it on the server as `YOUTUBE_API_KEY` in the job's environment, not in git.
5. Do not add billing; the free quota is enough and the job never goes past it.

The key travels only in the `X-goog-api-key` header. It is never put in a URL, a log line, an error,
a stored row or a test fixture.

### Credit the screens must show

Next to every YouTube number: the YouTube logo (from the branding guidelines), clickable, linking to
YouTube; the words "From YouTube", kept apart from Plansy's own numbers; and a link to
https://www.youtube.com/t/terms. Plansy's terms and privacy policy must say Plansy uses YouTube API
Services and link to the Google Privacy Policy. "YouTube" must never be part of the app's name.

### Takedown

- One place or event: `python -m tonightly_ingest.youtube takedown --place <uuid> --request <uuid>`
  (or `--event`). Run it within 24 hours of the request.
- The whole source:
  ```sql
  select private.purge_source((select id from public.sources where key = 'youtube_data_api'), '<takedown request uuid>');
  ```
  The purge pauses the source and a trigger deletes every `ranking.youtube_counts` row from it in the
  same transaction.
- The app's own takedown paths need no command: a listing moved to `removed` (the console's
  `admin_remove_listing`), a new `buzz_optouts` row, an open or closed takedown request naming the
  item, and a new venue, place-id or organiser opt-out each delete the item's counts in the same
  transaction (triggers in the migration). Every run also sweeps, as a second net.

### Schedule

Once a day is what the quota allows with a margin: 80 searches a Pacific day, 20 a run, so four runs
a day at most. Suggested line for the scheduler (ps212): `youtube-counts: daily 06:15 Africa/Nairobi,
python -m tonightly_ingest.youtube run --area nairobi --limit 20`. Exit 0: done or waiting (verdict,
switch or key); exit 3: stopped by the API (quota, 401, 403, or retries used up): alert.
