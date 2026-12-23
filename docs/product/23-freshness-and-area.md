# 23. Freshness and area

Plan/17 T25, plan/19 P2 (stage P2 2.11 and P4.3). Built in ps25.

## What people get

- An event leaves browse lists, search, feeds and Tilly's suggestions the moment it starts.
- A Take or a photo by a person stops being pushed at people 90 days after it was posted.
- Places, events and feeds can be narrowed to one area of the city (Westlands, Kilimani, Karen and the rest).
- Every place page says when the place was last checked, or that it has not been checked yet.

Old items made the data look wrong. These rules stop old items showing as if they were current. Nothing is deleted.

## The rules

| Item | Maximum age | Where the rule applies | Where it does not apply |
|---|---|---|---|
| Event | Until its start time. An event starting in one minute is current; one that started one minute ago is not. | `GET /events` with no `from`, search with no `from`, every feed, Tilly's event suggestions | The event's own page, a saved event, a plan or a party that points at it, a caller's explicit time range |
| Take | 90 days after it was posted | Every feed (For You's friends signal, Friends, the quote on a collection card) | The place's own page, ratings, the author's own profile, data export |
| Photo by a person (`origin = 'user'`) | 90 days after it was uploaded | Any feed or row that pushes a photo (none does today) | The place's own page, the author's profile, data export |
| Photo owned by the venue or a partner | No limit | - | - |

Times are compared as instants. Dates are shown in the city's time zone (Nairobi: Africa/Nairobi).

The numbers live in code in two places, kept equal by a unit test:

- `apps/api/src/modules/freshness/rules.ts`: `TAKE_MAX_AGE_DAYS = 90`, `PHOTO_MAX_AGE_DAYS = 90`, `EVENT_GRACE_AFTER_START_MS = 0`.
- `supabase/migrations/20261212091000_ps25_freshness.sql`: `ranking.take_max_age()` is 90 days; `ranking.event_pool` keeps events with `starts_at >= from`; `ranking.search` uses the moment asked about as the default `from`.

## How each screen gets the rule

- **`GET /events`**: with no `from`, only events that start from now on, up to 14 days ahead. With `from`, the caller's range, as before.
- **Search (`GET /search`)**: with no `from` filter, only events that start at or after the moment asked about (was: 3 hours before it). With `from`, any event still on at `from`, as before. Meaning-search candidates now get the same time window.
- **Feeds (`GET /feeds/:feed`)**: every feed reads events through `ranking.event_pool`, which now keeps only events that have not started. Takes older than 90 days leave For You's friends signal (was 180 days), the Friends feed (a friend's reaction no longer lifts an older Take) and the collection quote. The Friends cold-start list already used 60 days.
- **Tilly**: an event that has started is never suggested, even when the window Tilly asked for opened earlier.
- **Trending now (`GET /trending`)**: `ranking.trending_feed` shows an event only while `starts_at >= now()`. A place is unaffected. The job's inputs and `ranking.trending_live` still keep an event until it ends, so staff see it in the queue.
- **For You with an area**: the candidates also include every place of the area asked for (`ranking.place_docs.area_id`), so a person far from that area still gets it. With no area, the candidates are exactly as before. The place pool has no distance limit here, and the event candidates have no distance cut-off, so nothing else drops the area's places.
- **Web browse lists (home, `/events`, sitemap)**: they never send a `from` at or before now. Once the window has begun (Tonight at 21:00, the weekend on Saturday, "Next 7 days") the page sends only `to` and the API starts at now. A window that begins later (Tonight asked at noon, the weekend asked on Tuesday) keeps its `from`. A cached page can lag by up to 300 seconds, so an event may show for up to 5 minutes after it starts.
- **Search guard**: the newest migration that defines `ranking.search` must keep the start-time rule (`ev_explicit`, `ev_from` defaulting to the moment asked about). A database-free test checks this, so a later migration that restores the old window fails the run.

## Area

- `GET /areas?city=nairobi` (or `?cityId=`) lists the city's areas: ID, name and slug. It is public.
- `GET /places`, `GET /events` and `GET /feeds/:feed` take an optional `areaId`. `GET /search` already took `areaIds`.
- An event's area is its place's area. An event with no place has no area, so it is left out when an area is chosen.
- An area of another city gives no results.
- No `areaId` means today's behaviour, unchanged.
- In feeds, a list card is kept only when some of its places are in the area. Friends' lists have no area, so they are left out when an area is chosen.
- How the person chooses the area on screen (the area switcher on Today and Explore) waits for prototype v3 (P4.3). This build only gives the API.

## "Checked <date>" on the place page

- **Checked 5 Dec 2026**: a person on our team or the venue last checked the details on that date (`lastVerified`), shown in the city's time zone.
- **Not checked yet · seen in a source 5 Dec 2026**: no person has checked it; a data source last listed it on that date (`lastSeen`). We never call this a check.
- **Not checked yet**: neither.
- The line shows as out of date when the last check is more than 7 days old (the shared rule, `STALE_LIMITS.placeMs`; pf20, 22 Dec 2026), or when there is no check.

Web: `PlaceCheckedLine` in `apps/web/src/consumer/components/cards.tsx`. Mobile: `freshnessLine` in `apps/mobile/src/features/place/PlaceScreen.tsx`.

## Assumptions for Nilay

These were decided for the build. Say if any is wrong.

1. The 90 days apply only to what is pushed at people: feeds, rows and suggestion signals that show a Take or a photo. A Take still shows on its place's own page, counts in ratings, stays on the author's own profile and in data export. Nothing is deleted.
2. Venue-owned place photos are not aged by this rule.
3. "Events drop at start time" applies to browse lists, search, feeds and Tilly. An event page, a saved event, a plan or a party that points at a started event still opens.
4. A caller who asks for an explicit time range keeps getting that range (for example, "what was on last night").
5. An event with no venue has no area, so it is hidden when an area is chosen.
6. Place pages use Nairobi's time zone until the API returns the city's own time zone with each place.
