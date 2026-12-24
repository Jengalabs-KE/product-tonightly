# TikTok Creative Center trend counts (pdttc)

This job would read TikTok Creative Center's public trend pages for Kenya and keep one thing: how
many posts used a hashtag that clearly names a live Nairobi place or an upcoming Nairobi event.
It keeps no names, handles, videos or photos of people.

**Today the job does not fetch anything.** TikTok's terms forbid automated collection, and the
trend data is not on a public, logged-out page. `run` stops before any request and says why.
Nilay decides what happens next (see "Waiting on Nilay" below).

## What we checked (8 December 2026)

Every check was a plain, logged-out GET with an honest user agent. No login, no cookies, no
browser, no internal data endpoints.

| # | What | Link | Date | State | Finding |
|---|------|------|------|-------|---------|
| 1 | robots.txt of the trends host | https://ads.tiktok.com/robots.txt | 8 Dec 2026 | read | `User-agent: *` / `Allow: /`. Nothing is disallowed for a general crawler. |
| 2 | robots.txt of tiktok.com | https://www.tiktok.com/robots.txt | 8 Dec 2026 | read | Disallows everything for named AI and data crawlers (GPTBot, CCBot, Bytespider and others). For `*` it allows `/discover`, `/tag` and a few more, and disallows `/discover/trending/detail/` and `/search?`. The trends page does not live on this host. |
| 3 | The public trends page | https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en | 8 Dec 2026 | read | Answers `301` to https://ads.tiktok.com/creative/creativeCenter/trends. That page (`200`, about 21 kB) is a script shell titled "TikTok One Creative Suite" with a "Log in" button. The HTML holds **no hashtags, no counts and no country list**. The trend data is loaded later by page scripts from internal endpoints, which this job must not call. |
| 4 | Is Kenya listed | same page | 8 Dec 2026 | not checked | The country list is not in the HTML, so we could not see whether Kenya is offered without going past the script shell. We did not. |
| 5 | TikTok terms of service (rest of world, covers Kenya) | https://www.tiktok.com/legal/page/row/terms-of-service/en | 8 Dec 2026 | read | "Last updated: 1 December 2025". Section 5, "Your Access to and Use of Our Services": "You may not: ... use automated scripts to collect information from or otherwise interact with the Services". |
| 6 | Creative Center's own terms | https://ads.tiktok.com/business/creativecenter/ | 8 Dec 2026 | not checked | We found no terms page for the Creative Center itself. The page has no terms link in its HTML. The nearest are the TikTok One terms (https://ads.tiktok.com/resources/help/article/tiktok-one-terms-of-service?lang=en), which are for logged-in TikTok One account holders; we did not read them as covering a logged-out visitor. |
| 7 | Reuse licence for trend counts | none found | 8 Dec 2026 | not checked | No open licence or reuse terms for the trend numbers were found. |

## Verdict

- **Terms and robots: `forbidden`.** robots.txt on ads.tiktok.com allows it (row 1), but TikTok's
  terms bar "automated scripts to collect information" (row 5). This part's rule says: if the
  terms forbid it, the job stops.
- **Public data: `no`.** The logged-out page carries no trend data in its HTML (row 3).

Both are set in code as constants in `tonightly_ingest/tiktok_trends.py` (`TERMS_VERDICT`,
`PUBLIC_DATA`, `VERDICT_CHECKED`). No flag or environment variable overrides them. To change them
someone must re-check the pages, update this table, change the constants in a reviewed commit
and write a real parser (the current one returns "no public route").

## Waiting on Nilay

1. **DECISIONS #46 against this part's stop rule.** #46 lists "TikTok Creative Center public trend
   pages" as a source and records "I take the terms-of-service risk". This part's brief is
   stricter: "if robots.txt or the terms forbid it, the job stops". The terms do forbid it, so
   the job stops. Only Nilay can say whether #46 overrides the stop rule.
2. **Even if he does, there is no public route.** The data is not on a logged-out HTML page. Getting
   it would mean calling the page's internal endpoints, which need signed headers or tokens. The
   brief and rule 1 forbid forging or replaying those. So a "yes" on point 1 alone does not make
   this job work.
3. **The kill switch.** The source row `tiktok_creative_center` is created paused. Only Nilay
   unpauses it, and only after points 1 and 2 are settled.

## How to run

From `services/ingest`, with `DATABASE_URL` set to the service database:

```
python -m tonightly_ingest.tiktok_trends status
python -m tonightly_ingest.tiktok_trends run --dry-run
python -m tonightly_ingest.tiktok_trends run
python -m tonightly_ingest.tiktok_trends takedown --place <uuid> [--request <takedown uuid>]
python -m tonightly_ingest.tiktok_trends takedown --event <uuid> [--request <takedown uuid>]
python -m tonightly_ingest.tiktok_trends takedown --hashtag <tag> [--request <takedown uuid>]
```

- `status` prints the verdict, whether the source is paused or opted out, the row count and the
  newest fetch time. It makes no web request.
- `run` checks, in this order, and stops at the first "no", before any web request (robots.txt
  included): the verdict constants, the source row (paused, opted out, or Kenya switched off in
  `market_switches`), then robots.txt at run time. Today it stops at the verdict and exits 0
  with the reason. `--dry-run` does everything except write rows.
- Exit codes: 0 done or stopped on purpose; 2 stopped by the site (401, 403, login redirect,
  CAPTCHA or block page, robots.txt says no); 1 an error.

## How the client behaves (when it is ever allowed)

- Plain GET, user agent `PlansyTrendCounts/0.1 (trend counts only; honours robots.txt)`. No
  cookies, no browser, no `Authorization`, no signed or token header. Redirects are not followed.
- robots.txt is read at the start of every run. 401 or 403 on robots.txt means "disallow all";
  5xx means "stop".
- At most 3 pages a run, with a fixed 30-second pause between requests.
- 429 and 5xx: back off 60, 120, then 240 seconds (or `Retry-After`, capped at 600), then give up.
- Full stop on 401, 403, any redirect (a redirect to a login page is named as such), or a page that
  looks like a CAPTCHA or block page.

## What is kept, and what is dropped

A hashtag is kept only when all of these hold:

- the trend list is for Kenya (`KE`);
- the hashtag, with `#`, case, accents and punctuation removed, equals the full name of exactly one
  live Nairobi place or upcoming live Nairobi event, optionally followed by `nairobi`, `nbo`,
  `kenya` or `ke`, and is at least 6 characters. A name made only of generic, venue, time or genre
  words ("Rooftop Bar", "Nairobi Club", "Brunch", "Ladies Night", "Live Music") gets no hashtag
  key, because those tags trend for the whole country;
- that place or event is not removed, not under an open takedown, not opted out of buzz
  (`ranking.buzz_optouts`), not opted out here (`ranking.tiktok_trend_optouts`). A place also must
  not have opted out in any way the admin console records (`ranking.tiktok_venue_opted_out`): by
  its id, an outside id or its name, or by a domain, url or handle in its website or Instagram,
  in `public.source_optouts` or `public.discovery_optouts`. An event is checked by its own id;
- the hashtag is not, and might not be, a person's name: it is dropped if it equals any event
  performer or organiser, and dropped if the venue name looks like a person's name (a one-word
  name, or three, four or more plain words, with no digit and no venue or generic word such as
  "bar", "house" or "gardens"). A made-up one-word venue name is therefore dropped too.

Everything else is dropped in memory. Dropped hashtags are never stored and never logged; only
counts are logged. The parser's creator, sound-artist, handle, video and avatar fields are never
copied into a record: the record is built from a fixed list of fields.

## The table

`ranking.tiktok_trend_counts`: kind (place or event), item id, hashtag, country, day, posts,
rank, page URL, source id, fetched time. One row per item, hashtag and day; a rerun updates the
row, it never adds a second one. Row-level security is on. `public`, `anon`, `authenticated` and
the service key have no direct rights: the service key takes down and purges through functions, and
the job connects as the database owner. A paused or opted-out source cannot write to it
(error 55000). A row for an opted-out item or hashtag is silently refused by a trigger.

## Takedown (within 24 hours)

- Rows already stored are deleted by triggers in the same transaction when a place or event is
  set to `removed`, when a takedown request that covers it is opened or changed (and
  `private.admin_takedown_hold` holds it), and when a venue opt-out is added in `source_optouts`,
  `discovery_optouts` or `ranking.buzz_optouts`. Admin takedowns need no call to this job.
- One place, event or hashtag: `takedown --place|--event|--hashtag ... [--request <id>]`. It
  deletes the rows and records an opt-out in `ranking.tiktok_trend_optouts`, so no later run adds
  them again (the table trigger refuses them too). `--request` links the takedown request.
- The whole source: `select private.purge_source('<source uuid>', '<takedown uuid or null>');`
  as the service role. Find the uuid with `select id from public.sources where key =
  'tiktok_creative_center';`. The purge writes a `purge_runs` row; a trigger on it deletes every
  row this source wrote, in the same transaction. The source stays paused afterwards.

## Who turns it on

Nilay only: `update public.sources set paused = false where key = 'tiktok_creative_center';`.
The job never unpauses it. Even unpaused, `run` makes no request until the verdict constants are
changed in code after a new check.

## Credit line

"Trend counts: TikTok Creative Center (ads.tiktok.com/business/creativecenter), public trend pages."

## Schedule

Proposed line for the scheduler (owned by ps212, not added here):

```
tiktok_trends: hourly at :17, `python -m tonightly_ingest.tiktok_trends run`, 3 retries with back-off, alert on exit code 1 or 2
```

While the verdict is `forbidden`, each run exits 0 at once with the reason and makes no request.
