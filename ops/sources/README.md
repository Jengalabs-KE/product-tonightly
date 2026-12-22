# Sources: risk tiers, schedules and switches

**What it is for:** one list of every place our data comes from, how risky it is, how often we read it, and whether it is on. It matches `plan/10` (the cheap discovery plan, which replaces plan/09's source order) and founder decision #35 (free lawful sources first; the vendor only if the 10 Jan coverage test falls short). The admin console's Sources screen (X11) is where switches really change. This file is the plan the console should match.

## Files

| File | What it is |
| --- | --- |
| `sources.csv` | 36 sources: 28 in the main plan, 8 founder's-risk options (plan/10 section 11, A to H), **all 8 off** |
| `business-event-sources.csv` | 16 places business events come from: venues, chambers, associations, organisers, platforms |
| `event-feeds.csv` | Feed seeds, batch 1 (pex04): 69 Nairobi sources, and all 69 have a feed address: 2 iCal feeds, 57 RSS feeds and 10 pages with schema.org Event markup. `notes` starts with what the feed carries: `events` (21 rows: event entries, most with dates) or `press leads` (48 rows: news articles that may mention an event). Each row also has the page the feed was found on and the robots.txt result. The check was done by an automated session on 3 Dec 2026 (robots.txt first, each address read once); a person still needs to open each row before it is switched on, and to read the terms of the Luma and Meetup rows. Every `switch` is `off`. 2 rows (Business Today and Ghafla) are `disallowed`, because their robots.txt bars `/feed/`: they must not be read. pex11's fetcher must match `*` (any run of characters) and `$` (end of address) in robots.txt rules. `opscheck.py validate` refuses a row with a feed type and no address, a repeated address or site, and a row that is `on` when its robots.txt is not `allowed` |
| `hashtags.csv` | 30 hashtags to watch through Instagram's official hashtag search, once approved. Leads only; a person checks every lead |

## The live switch

`sources.csv` holds the live switch for each source. `source-register.csv` (one row per source in plan section 2, checked by `register_check.py`) copies it for our own data and Overture: submissions, posters, claimed venues, takes and signals, and Overture Maps are **on** because `sources.csv` says on. If the two files disagree, `sources.csv` wins until Nilay says otherwise.

The check lets a row be on only when its legal status is **Clear**, or when it is **Ask Nilay** and its `accepted_by` cell names the decision in `DECISIONS.md` that accepts the risk (written `#53`). The decision must exist, its number must appear only once, and it must name the source. A source cannot be on if a sentence naming it in that decision says it waits, is waiting, or is confirmed again before use (so Meetup cannot be on under #53). The check reads only those words and only the cited decision: a later decision that reverses it, or a hold written another way, is not noticed. Today that is Luma Nairobi (src-027), accepted in decision #53. A row marked No, Never, Paused, Feed terms [U] or Unknown [U] (robots.txt or terms not read, or the site not probed) stays off whatever it cites.

## Risk tiers (match `sources.risk_tier` in the database, 1 to 4)

| Tier | Label | Meaning | Example |
| --- | --- | --- | --- |
| 1 | Low | Consented, open-licensed or official API | Claims, submissions, Overture, Luma feeds, Business Discovery |
| 2 | Low-medium | Public pages or APIs inside their rules, facts only | schema.org markup, press, Brave, Google place IDs |
| 3 | Medium | Public pages where terms are unread or the site may object | Ticketing pages, venue sites, aggregators |
| 4 | High | **Founder's risk.** May break terms or carry copyright risk. Off until Nilay switches one on in writing and `DECISIONS.md` records it | Vendor Google data, logged-out Google, Instagram, TikTok and Facebook pages |

`opscheck.py validate` refuses any founder's-risk row that is not `off`, and any founder's-risk row that is not tier 4.

**Never built, at any tier** (repo rule 1, plan/10 section 11): logged-in or fake accounts, other people's sessions, rotating proxies, CAPTCHA solving, disguised browsers or user agents. Option E (Facebook) also needs repo rule 1 changed in writing first, because Facebook's robots.txt disallows all crawling.

## Switch states

- `on`: running, or done by a person on a schedule.
- `waiting`: lawful and planned, but waits for something named in `waits_for` (Meta App Review, a key, a parser, the 10 Jan test).
- `off`: not used. Every founder's-risk option, Hustlesasa (robots.txt unreadable, so nothing is fetched until a partner deal), Eventbrite and Meetup (low value), TikTok and X bulk.

**What changed from doc 16:** doc 16's S7 (Google data via a vendor) and S8 (Instagram and Facebook via a vendor) are now founder's-risk options A and C/E, off by default. Instagram comes in through Business Discovery (official) once approved, and until then through the curator's watch list read by hand (no tools, no copying) and posters forwarded to us.

## Schedules in one place

| What | How often |
| --- | --- |
| Submissions, claims, connected accounts | Real time |
| Instagram (Business Discovery or watch list) | Thu–Sat 2–4 times a day; other days twice (watch list: every 2 days) |
| Ticketing and event pages | Every 6–12 hours; hourly for events in the next 36 hours |
| Luma, feeds, newsletters | Daily |
| Venue websites | Weekly for the top 2,000; monthly for the rest; on change |
| Partner hotel offers | Weekly, and on each offer's end date |
| Business events | Daily (feeds, newsletters), weekly (pages); re-check 14 and 3 days before |
| Overture | Each monthly release |
| OSM | Daily diff, once the engine build is approved |

## How the curator adds a source

1. Add a row here (or in `business-event-sources.csv`) with tier, schedule and switch. Run `python3 ops/tools/opscheck.py validate`.
2. For a feed or seed page, add it to `services/discovery/config/cities/nairobi.toml` or `config/seeds/nairobi-jsonld.txt`, only after checking robots.txt allows us.
3. Check the first 20 items it brings by hand (`new_source_checks = 20` in the discovery config). Only then mark it `onboarded`.
4. On any complaint or block, pause it the same day in the console (X11) and set `switch` to `off` here with a note.
