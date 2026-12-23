# @tonightly/ranking: search, feeds and ranking v1 (B25)

## Status

30 Nov 2026, branch `oracle/tonightly-ranking` (workstream B25). **Built and tested; review rounds in
`STATUS.md` (the root file, B25 section).** Not merged.

| Done criterion (plan/04 B25) | Result |
| --- | --- |
| p95 under 300 ms on 10,000 places and 5,000 events, on the server | One call at a time: **214 and 217 ms** on two runs. Four at once: 280 ms at server load 6, **414 ms** at load 9.9 (other sessions share the 4 cores). Includes searches that wait for a 150 ms stand-in provider, deep pages, chips and Plans ([bench/RESULTS.md](bench/RESULTS.md)). Concurrent load to re-check on staging |
| Tests that hard limits always filter | Every fixture person (30) and every Plan (12), search with 8 queries and all 12 feeds, checked by an oracle that reads the raw menus, tags, ages (an event's and its venue's), prices and Plan needs, never the search documents. Every card is checked: places, events, and the place or event behind a deal, a Take or a visit. 30 places are made unsafe for every allergen on purpose |
| Relevance checks on 50 Nairobi queries | **60 of 60** pass, with and without the embedder: the 50, plus 10 traps (category words, numbers that are not prices, short words that look like areas, a signed-in person) |
| Cold-start behaviour as specified | Tested: new person, person who follows nobody, new place, personalisation off |

Tests: 45 unit, 37 database, 61 SQL checks; B08's own 1,575 checks still pass with these migrations.

## What it does

Search and every MVP feed, in Postgres, for the API to call:

- **Search** (docs/product/03 B1 to B4): one search bar for places and events. It reads plain words
  ("rooftop in Westlands under 2k", "open now", "tonight", "vegetarian"), copes with typos
  ("cinamon cafe", "hornbil taproom") and takes the filters behind every chip.
- **Twelve feeds** (docs/product/05): For You, Friends (Seen), Nearby, Trending, Occasion collections,
  Right Now, Events tonight, New this week, Opening soon, This weekend, Business this month, Deals.
- **Hard limits always apply**, in search and in every feed (Friends too: a friend's Take on an 18+ bar
  is not shown to someone under 18): allergies, diet and faith rules, age (an event's own and its
  venue's), "not tonight", and a budget cap or group size when given. They come from the person's own
  profile, or from every approved member of a Plan who is in. A request can add limits but never
  remove them, and ages are always worked out on today's date. Anything that breaks one is never
  returned; anything we cannot confirm is shown with a flag and loses a little score. A diet word we
  do not know is kept and flagged, never dropped; intolerances are flagged, not filtered. Lists are
  the exception: a list card is shown, and its places are filtered when it is opened.
- **Taste from onboarding**: the 3-tap persona start and the taste tiles become category weights and
  top tags; the embeddings job adds the taste vector.
- **Embeddings** behind one provider interface. The free local hashing embedder works now; the real
  model plugs in after the bake-off without touching search.

Every card carries what the app must show: source, when it was last checked, the flags ("not
confirmed for peanut allergy", "18+", "sold out", "not re-checked yet", "offer"), and why it is there.

## How the API uses it

```ts
import { createRanking, HashingEmbedder, HttpEmbeddingProvider } from "@tonightly/ranking";

const ranking = createRanking({ db: pool, embedder: HttpEmbeddingProvider.fromEnv() ?? new HashingEmbedder() });

// The signed-in person's ID from the checked session, or null when signed out.
const results = await ranking.search(userId, { q: "rooftop westlands under 2k", lat, lng });
const page = await ranking.feed(userId, "for_you", { lat, lng, page: 0 });
const forThePlan = await ranking.feed(userId, "events_tonight", { planId }); // limits of every member who is in
```

`db` is anything with `query(text, values)` (a `pg` Pool fits). It must connect as a database role
that is `service_role` or a member of it (for example `set role service_role` on a pooled
connection): schema `ranking` is granted to nothing else. The API must check Plan membership too (the
database does, and refuses), and should rate-limit Plan searches: comparing results with and without a
Plan can hint at the group's private needs. Location goes in only with the person's
location consent (the app sends it; the API passes it on). Without it, distance is measured from the
Plan's area, the person's home area, or the city centre, and cards say which (`display.from`).

### The worker's jobs

| Job | Call | When |
| --- | --- | --- |
| Refresh queued documents | `select ranking.refresh_dirty()` | Every minute. Small writes refresh at once; a bulk write over 1,000 rows, a write while B08 recomputes winning values, or a job that sets `ranking.defer`, queues. A finished purge and a source switch drain the queue in their own transaction. |
| Trending | `select ranking.refresh_momentum()` | Every hour |
| Embeddings | `runEmbeddingJob(db, provider)` | Every few minutes; a first full run at night (plan/05). It also refreshes each person's taste neighbours. |
| Onboarding | `saveOnboardingTaste(db, userId, answers)` | When the person finishes onboarding |
| A held Trending item | `select ranking.release_momentum_hold('place', id)` | When ops have looked at an item that jumped tenfold in a day (the release holds for a day of runs) |
| Buzz (B46) | `select wh_export.refresh_buzz_hourly(now())`, run by the warehouse worker (`services/warehouse`, `buzz-hourly`) | Every hour; pinned to the hour, safe to repeat, logged in `ranking.buzz_runs` |
| A held buzz item | `select ranking.release_buzz_hold('place', id)` | When ops have looked at an item held for a tenfold day or for suspect signals |
| Outside buzz signals | `writeDiscoverySignals(db, signals, { fingerprintKey })` (ticket, press, posters), which calls `ranking.record_buzz($1::jsonb)` | The discovery adapters, as they read (docs/product/16) |

## Buzz label (B46)

The social buzz label (docs/product/19) is separate from Trending and is **shown, not ranked**: no feed
reads it while `ranking.buzz.feed_weight` is 0. After a search or a feed, the API asks for the labels of
the cards on the page and words them:

```ts
const labels = await ranking.buzz(page.items);              // Map keyed "place:<id>" / "event:<id>"
const b = labels.get(`place:${id}`);
const text = b && buzzAllowedWith(card.flags) ? buzzText(b) : null;   // { icon, pill, line, spoken }
const sources = await ranking.buzzSources("place", id);     // outside posts and pages counted, with links
const sheet = buzzSheet(b, sources, new Date());            // the words of "Where this buzz comes from"
```

The UI kits draw `text` and `sheet` (`BuzzPill`, `BuzzLine`, `BuzzSheet` in `src/buzz` of ui-web and ui-native).

`ranking.refresh_buzz()` builds `ranking.buzz` every hour from `ranking.buzz_observations` (outside signals
the adapters send through `ranking.record_buzz()`) and Plansy's own saves, Takes, shares and searches. Labels:
Selling fast, Talked about (20+ mentions, two families with 3+ voices each, fresh), Saved on Plansy (15+
trusted people), or nothing. Settings in `app_config` `ranking.buzz`. Checks: `sql-tests/b46_001_buzz_test.sql`
and `b46_002_buzz_hourly_test.sql` (pgTAP), `test/buzz.test.ts`, `test/buzz-sheet.test.ts`, `test/buzz-signals.test.ts`
and `test/db/buzz-signals.test.ts` (the writer against the database; needs no fixture world).

## Search

1. **Read the words** (`src/query.ts`, no model): areas and their aliases ("Kili", "town", "South
   B"), price caps ("under 2k", "below KES 1,500"), "open now", "tonight", tags ("live music", "date
   night"), diets, category words, venue types and near-misses of known words. A misspelt word is
   searched next to its correction, because it may be a name.
2. **Find candidates**: full text (English stems plus whole words, accent-blind, the last word also
   as a prefix while typing), trigram similarity on names, places with a named tag or type, and,
   when the words find fewer than 20, the nearest by meaning.
3. **Score**: relevance (text rank, name similarity, a strong-name lift, a type lift in proportion
   to how much of the query it explains), quality, taste, distance and tag matches. A place closed for
   now goes down unless its name was typed.
4. An area read from the words is relaxed when it leaves fewer than 3 results (the extra cards are
   flagged `outside_area`); words that match nothing, with filters that say enough, show what fits
   the filters (`words_not_matched`). Both are decided on the first page, so later pages continue the
   same list; `hasMore` says whether there is another page.
5. The query vector is asked for only when the first page is not full, and only from the model the
   stored vectors were made with.
6. Browsing with chips and no words looks across the whole city (an area chip far from you, a rare
   type), not just near you. Chips only places have (tags, rating, diet, allergen, bookable, price
   band) leave events out.

Explicit chips are stricter than profile limits: a "Vegetarian" chip needs a confirmed yes; a
vegetarian profile only needs "not a known no".

## The feeds

Weights are in `app_config` (`ranking.weights.<feed>`, `ranking.feeds`, `ranking.mix`,
`ranking.trending`, `search.weights`) and change without a release.

| Feed | What is in it | Order | Rules |
| --- | --- | --- | --- |
| For You | Places, events (next 7 days), lists | 0.30 taste, 0.20 friends' relay, 0.15 context, 0.15 quality, 0.10 novelty, 0.10 momentum | Per 10 cards: at least 2 new to you, at most 2 events, at most 1 list, at least 1 new place, at least 1 outside your top 3 categories; categories in proportion to your interest weights |
| Friends (Seen) | Takes, shared visits and public lists from people you follow | 0.40 closeness, 0.20 freshness, 0.15 taste, 0.15 quality, 0.10 friends' reactions | Only what each author allows (same rule as B08's row-level security); blocked people never; the viewer's hard limits; 14 days unless friends keep reacting; at most 3 per author per 10 |
| Nearby | Places within 3 km (or the radius asked) | 0.35 distance, 0.25 taste, 0.20 quality, 0.10 open now, 0.10 fresh data | 1 new place in every 10 |
| Trending | Places and events rising this week | (this week − expected) / √(expected + 10) | Plan win 5, booking 4, verified Take 3, save 2, page view 0.2; trusted people only; at least 15 people; capped per day; a tenfold jump in a day is held for a person |
| Collections | The team's collections, or the places in one or for an occasion tag | 0.4 tag strength, 0.3 quality, 0.2 taste, 0.1 momentum | One short quote that uses the tag, from a Take the viewer may see |
| Right Now | Open for the next 90 minutes, walk-in or bookable within the hour, within 30 minutes' travel | 0.35 space (unknown: 0.5), 0.25 travel, 0.25 taste, 0.15 quality | Hours not known come after known-open places, flagged; every card says there is no live space info yet |
| Events tonight | Every live event until 05:00 (or this weekend too) | 0.30 taste, 0.25 in your plans, 0.20 travel, 0.15 momentum, 0.10 price fit | Coverage first: nothing is dropped for its score; cancelled out; sold out last; not re-checked in 48 hours for an event in the next 3 days goes down, flagged |
| New this week | Places first seen, opened or with a new menu or chef, and events added, in 7 days | 0.35 taste, 0.25 confidence, 0.20 momentum, 0.20 travel | Confidence 0.80 or more; only venue changes a person checked; a place known only from bulk open or vendor data is never "new" on its first sighting alone; card says how we found it and whether the team confirmed that change |
| Opening soon | Dated openings | By date, then taste | Only human-checked; "date may change" |
| This weekend | Friday 17:00 to Sunday events, and offers on those days | As Events tonight | Categories in proportion to interest weights |
| Business this month | Business events in 30 days | 0.35 interest, 0.25 organiser reliability, 0.20 date, 0.20 travel | Paid events from an organiser we do not know only once verified |
| Deals | Live offers now or in 14 days | Soonest expiry first, then taste | Fits budget and interests; offers are always labelled |

### Cold start

| Who | What happens |
| --- | --- |
| New person (fewer than 3 saves, Takes, visits or votes) | For You uses `ranking.weights.for_you_cold`: city-wide quality and the team's collections first, onboarding taste lightly. `coldStart: "new_user"` |
| Follows nobody | Friends shows public Takes by trusted local reviewers ("people with your taste") and `prompt: "start_plan"` |
| New place (first seen in 30 days, and not only from a bulk load) | Quality from the city average; a New tag; an exploration slot in For You and Nearby |
| Personalisation off | Not personal at all: the cold weights, no taste (`parts.cold_start_reason: "not_personal"`, no new-user prompt) |
| A Plan | The members' tastes averaged, every in-member's limits |

## Data

Schema `ranking` (service key only), from four migrations:

| File | What it adds |
| --- | --- |
| `20261201120000_b25_01_search_docs.sql` | `ranking.place_docs` and `ranking.event_docs` (search text, hard-limit facts, opening times, taste features, quality, tag strength, embeddings, all indexed), refresh functions and triggers, the queue, the purge refresh; an index on `places (city_id, first_seen)` |
| `20261201120100_b25_02_search.sql` | The context (hard limits, taste, where from), the scoring helpers, `ranking.search` |
| `20261201120200_b25_03_feeds.sql` | Momentum, `ranking.can_see`, the pools, `ranking.feed`, taste neighbours, all weights |
| `20261201120300_b25_04_taste_embeddings_rights.sql` | Onboarding taste, the embeddings store, model switch, settings and vocabulary, the grants |

The listing tables stay the truth: every read joins `places` or `events` for listing status, status,
age, price and capacity, so a takedown or purge counts at once. Documents hold only what is slow to
work out. Embeddings live in the documents, not `places.embedding` (an update there writes a history
row with the whole old vector each time); a document whose text changes loses its vector at once.

## Run the tests

```bash
pnpm --filter @tonightly/ranking test                  # unit tests (no database)
bash packages/ranking/scripts/dev-reset.sh             # builds tonightly_b25 and loads the fixtures (10 s)
cd packages/ranking && pnpm test:db                    # database tests
bash packages/ranking/scripts/run-sql-tests.sh         # SQL checks (rights, privacy, hours, refresh)
bash packages/ranking/scripts/run-sql-tests.sh supabase/tests   # B08's tests on a fresh tonightly_b25
pnpm --filter @tonightly/ranking relevance             # the 50 queries
```

Everything runs in this workstream's own databases (`tonightly_b25`, `tonightly_b25_scale`) inside
the shared stack; the scripts refuse any other database. The shared `postgres` database is only read
(by the load test, read-only).

## Assumptions (change here if the founder or a later workstream decides otherwise)

1. **Signed-out visitors see 18+ places, flagged.** So does everyone signed in, with
   the same label: nobody is asked their age (pxanyage). Only someone who said themselves they are
   under 18 (the switch in Me, or a date of birth they gave) never sees them.
2. **Hours not known** do not keep a place out of Right Now; it comes after the known-open ones,
   flagged (`ranking.feeds.right_now_unknown_hours`). Open data has no hours yet, so a strict rule
   would leave Right Now empty until discovery fills them.
3. **No live space data at MVP**: Right Now scores space as unknown (0.5) and says so.
4. **Friends' saves are not shown** in Friends or used for "friends interested": saves have no privacy
   setting. Events tonight's social part uses the person's own Plans only.
5. **"Verified" stands in for "checked by a person"** in Business this month (paid, unknown organiser)
   until the queue marks human checks on events.
6. **Trusted reviewers** for the follows-nobody start are people with a trust score of 0.8 or more,
   until creators have a flag.
7. **The hashing embedder is a placeholder.** It catches shared words and typos, not meaning. Meaning
   search runs only when the words find fewer than 20 candidates.
8. **One page view counts once per pseudonymous viewer per day**, and views do not count towards the
   15 different people for Trending (they cannot be checked for trust), but they do count in the
   score (0.2 each, within the daily cap).
9. **Friends leaves out public plans** (spec H1): Plans have no public setting yet.
10. **Paging:** every page of a feed comes from the same 300 best candidates, so a feed ends after 300
    cards (Events tonight included; more than 300 events tonight in one city is beyond launch).
11. **Mix rules are per 10 cards** and scale with a bigger page. Categories follow interest weights by a
    small lift (at most 0.15), not a fixed share.
12. **Not built yet** (no data for them): novelty from impressions, hides and mutes, friends' ratings
    counting double in quality, Trending keywords (V1), live space signals.

## For other workstreams

- **B09 (API):** the request and response shapes are in `src/types.ts` until `packages/contracts`
  exists; please copy them there and this package will re-export them. Route lines asked for:
  `GET /search`, `GET /feeds/:feed`, `POST /me/taste/onboarding`. Call with the service key and the
  checked user ID; pass location only with location consent. Schedule the worker jobs above.
- **B13, B15, B17, B18 (apps):** cards must show `display.source`, `display.checked_at` and every
  flag; `coldStart` and `prompt` drive the empty states.
- **B26, B27 (loaders):** set `select set_config('ranking.defer', 'on', true)` in a bulk load and call
  `select ranking.refresh_dirty()` at the end (or wait for the worker). A purge and a source switch
  refresh by themselves. Set `first_seen` to when a place was first seen anywhere (not the load time)
  when the source knows it.
- **B28 (Tilly):** level 1 of the finder is `ranking.search` with the person's ID (and the Plan when
  there is one); its limits are applied in the query before any model sees a candidate (plan/03 G3).
  Search does not return deals, and gives `relevance` and `score`, not a confidence; the finder's
  "3 results at 0.80" rule needs its own mapping (or ask for a confidence field).
- **B08/B11 (areas):** the parser only knows the aliases in `areas.aliases`. Worth adding: Upper Hill,
  "Westy", "Eastleigh" as one name. Area words of 5 letters or fewer are never matched fuzzily.
- **B30 (trust):** quality reads `takes.weight` and the author's trust score; authors under 0.2
  do not count.
- **B33 (fixtures):** events carry their venue's type in `subcategories` ("Rooftop house sessions"
  is filed under comedy), and `tag_slugs` and `diet_support` sometimes disagree. The loader here
  maps the fixtures to B08's column names; it can move into `packages/fixtures` when that package
  points its seed at the real schema.
- **Integrator:** `@tonightly/ranking` needs `pg` and `tsx` as dev dependencies (lockfile changed
  here); the database tests are not part of `pnpm test` (they need the stack).
