# 19. Social buzz label (B46)

Written 30 Nov 2026. Feature H15 in `03`. Tracker row B46.

## What the founder asked for

In his walkthrough (item 1) the founder asked for a label on places and events that shows **real-world popularity**, for example "120+ mentions this week". He set two conditions:

1. **It must give real value.** It is there to help a group decide, not to decorate a card.
2. **It comes only from sources we may use.** The limit on where buzz data comes from is his to revisit later. Until he does, we use only the lawful sources in `plan/10` and repo rule 1.

The walkthrough notes (`docs/FOUNDER-WALKTHROUGH-2026-11-30.md`) were not in the repo when this was written. This spec follows the tracker row, the orchestrator's brief and `knowledge/research/2026-11-30-free-sustainable-place-data.md` section 6.

## What buzz is, and what it is not

**Buzz answers one question: "are people out there talking about this, right now?"** It counts how often accounts and people posted about, forwarded, saved, reviewed, shared or searched for a place or event in the last 7 days, across lawful sources (one mention per account or person per day).

| | Buzz (this spec) | Trending (`05`, H4) |
| --- | --- | --- |
| Question | Is this talked about this week, here and outside Plansy? | Is this rising on Plansy compared with its normal? |
| Inputs | Outside sources (Instagram, connected accounts, ticket pages, press, forwarded posters) **and** Plansy's own saves, Takes, shares and searches | Plansy actions only: plan wins, bookings, verified Takes, saves, views |
| Shown as | A label on one card, with a count and named sources | A feed (Explore) and a ranking input |
| Changes order? | No. Buzz is shown, not ranked (v1) | Yes: momentum in For You, Events tonight, New this week, Collections |
| Store | `ranking.buzz` | `ranking.momentum` |

The two stay **separate scores**. Buzz never changes a rating, never enters group scoring (`04`), and never changes the order of a feed in v1. A switch (`ranking.buzz.feed_weight`, default 0) lets us test it as a ranking input later, with an A/B test, as `18` requires for every model change.

## Why it gives real value

A label earns its place only if it changes what a group does. Buzz does three useful things:

1. **It warns.** "Selling fast on Mookh" means buy tonight. "150+ mentions this week" on a Friday means book ahead or expect a queue.
2. **It reassures.** A group torn between two places sees that one is actually live this week. People trust "other people are going" more than any rating.
3. **It explains.** Tapping the label shows where the talk comes from, with links: "Instagram: 41 posts by 23 accounts · Plansy: 38 people saved or reviewed it · 6 posters forwarded". Nothing is hidden behind a score.

It never pretends. When the data is thin there is no label at all. We never show "0 mentions", "not popular" or a guess.

## Sources we use

Only lawful sources. Each one is a row in `sources`, so it can be paused, purged or opted out of like any other source (`08`, `16`).

| Family | Signal | Source | When it is on | Counts as a mention? | Weight |
| --- | --- | --- | --- | --- | --- |
| Instagram | A post by **another** account that tags or names the venue or event | Instagram Business Discovery on the curated account list (`plan/10` section 4) | After Meta App Review | Yes, one per account per day | 1.0 |
| Instagram | Likes and comments on the venue's or promoter's own posts | Business Discovery, or the venue's connected account | After App Review; connected accounts after the claim flow asks | No (score only) | 0.5 × log of engagement above the account's normal |
| Instagram | Hashtag post count for an event | Instagram hashtag search (30 hashtags a week) | After App Review | No (score only) | 0.3 × log |
| Facebook, TikTok | The venue's own posts and reach | Connected Page or TikTok account, with consent | When a venue connects | No (score only) | As Instagram engagement |
| Ticketing | "Few left", a tier sold out, an extra date added | Ticket pages read politely inside robots.txt, or partner feeds | Now (B26 re-checks) | No; shown as "Selling fast" | few left 3, tier sold out 4, extra date 4 |
| Press | A news, blog or city guide piece naming the item | RSS and pages, facts only | Now | Yes, one per outlet per day | 1.0 |
| WhatsApp | A poster for the event forwarded to the Plansy number | B26 poster queue | Now | Yes, one per person who forwarded it | 1.0 |
| Plansy | Save, Take, share to WhatsApp | Our own app | Now | Yes, one per person per day | save 1, Take 2, share 1.5 |
| Plansy | Search or Ask that led to the item's page | Our own app (`place_viewed` or `event_viewed` from search or Ask) | Now | Yes, one per person per day | 0.5 |
| Reviews | New reviews this week | **Our own Takes** (any Take, one per person per day). Another platform's review count only once we keep its count history and its terms allow it: today `place_ratings_external` keeps one row per place and source, with no history, and TripAdvisor's terms are [U] | Takes now; others later | Yes | Take 2 |

**Never used:** Google review counts or ratings (we may not store them, so we cannot trend them, `plan/10` section 7); anything read logged in; personal Instagram accounts; Stories; private WhatsApp groups, Status or Channels; X (no Nairobi value); TikTok Research API (not for commercial use); any vendor scrape of social platforms. If the founder later widens the sources, each new one is a new family with its own cap and weight, and the rules below still apply.

**Launch reality.** Until Instagram App Review lands, buzz runs on ticketing, press, forwarded posters and Plansy. That is enough for "Selling fast" and for the busiest places; most cards will show nothing. That is honest, and it gets better as the curated list and venue connections grow.

## How it is computed

One job, `ranking.refresh_buzz()`, every hour. It reads the last 5 weeks of observations and Plansy actions and writes one row per item to `ranking.buzz`. Hourly is cheap (it is one SQL pass); the observations themselves arrive at each source's own cadence (`plan/10` section 5b).

1. **Collect.** Outside sources write observations through `ranking.record_buzz()` to `ranking.buzz_observations`: one row per item, source, channel, day and outside account. Plansy's own actions are read from `saves`, `takes` and tracked events (`share_to_whatsapp`, and `place_viewed` or `event_viewed` from search or Ask, signed-in people only).
2. **Keep only clean signals.** Drop rows whose source is paused or opted out, rows marked suspect by the adapter (bot patterns), items that are not live, events that have ended, and Plansy actions from people below the trust floor (0.3, as Trending).
3. **One voice each.** One account or person counts once per item, channel and day, however many times they post.
4. **Weigh.** Apply the weights in the table above. The venue's or promoter's own posts and paid partnerships count at 0.2 and are **not** in the shown count.
5. **Decay.** Each day's points halve every 3 days (`half_life_days`). A burst last Monday counts for less by Friday; a steady stream keeps its score.
6. **Cap.** Each family can add at most 30 points a day and 100 a week. One account counts at most 3 posts a day. No single source, however loud, can carry the label.
7. **Compare with normal.** The item's average week over the 4 weeks before is its baseline. "Rising" means this week is at least twice the baseline.
8. **Decide the label** (next section).

What the label counts is **mentions**: one per outside account, outlet or Plansy person per day that posted about, forwarded, saved, reviewed, shared or searched for the item, over the last 7 days. **Voices** are the different accounts and people behind them. Likes, hashtags, ticket signals, self-posts and paid posts help the score (or not at all, for suspect rows) but are never counted as mentions.

## When a label shows (and when it does not)

One label per card, the first that applies:

| Label | Shown when | Text (examples) |
| --- | --- | --- |
| **Selling fast** | An event, not sold out, cancelled or postponed, with "few left", a tier sold out or an extra date seen in the last 48 hours on a ticket source. One source is enough here: the ticket seller is the authority on its own stock, and the card says who and when | "Selling fast · Mookh" |
| **Talked about** | At least **20 mentions** this week, from at least **2 families** with at least **3 voices each**, a score of at least 10, and a newest signal under 72 hours old | "120+ mentions this week · Instagram, Plansy" ; with rising: "120+ mentions this week, up from last week" |
| **Saved on Plansy** | Not enough outside talk, but at least **15 trusted people** on Plansy saved, reviewed or shared it this week | "Saved by 40+ people on Plansy this week" |
| None | Anything else | Nothing. No placeholder, no "0", no "quiet" |

Counts are **rounded down** so we never overstate: below 100 to the ten (47 shows "40+"), from 100 to two figures (127 shows "120+", 1,340 shows "1,300+").

**When data is thin:**
- Below the thresholds: no label.
- Newest signal older than 72 hours: no label (stale talk is not buzz).
- One family only: no "Talked about" label, however big. One loud source is not buzz.
- A new city or a quiet week: almost no labels. That is the point; when a label shows, it means something.
- The detail sheet of an item with no label says nothing about buzz, unless the person opens "Why no buzz label?" from help (a static page explaining the rules).

Every threshold is in `app_config` (`ranking.buzz`) and changes without a release.

## How it resists gaming

| Risk | Defence |
| --- | --- |
| A venue posts about itself all day | Self-posts weigh 0.2 and are never counted as mentions |
| Paid influencer posts | Posts marked as paid partnerships (where the API shows it) weigh 0.2 and are not counted |
| Bought likes, bot followers | The adapter compares likes to the account's normal for its follower count, and follower jumps overnight; anything far off is marked suspect and dropped. If more than 30% of an item's points this week come from suspect rows (and there are at least 10 points), the item is **held** |
| One loud source | Per-family caps (30 a day, 100 a week) and the two-family rule |
| A sudden spike | A day at least 10 times the item's normal daily level (and at least 20 points) holds the label until a person in ops looks (`ranking.release_buzz_hold`, as Trending) |
| Fake Plansy accounts saving a place | Only people with a normal trust score count; one per person per day; Saved on Plansy needs 15 different people |
| Paying Plansy | Nothing. No deal, promotion, claim or subscription touches buzz, as for Trending (`05`) |
| A venue that does not want the label | `ranking.buzz_optouts`: the venue asks, ops add it, the label goes at the next run |

## Takedown, credit and privacy

- **Credit:** the label names its sources; the detail sheet links to each outside post or page we counted (links only, never copies of posts, captions or images).
- **Takedown:** a purge of a source deletes its buzz observations in the same transaction (a trigger on `purge_runs`), and the warehouse drops them from the lake (`specs.py`, purged with source). A paused or opted-out source stops counting at the next run. A listing taken down is not live, so `ranking.buzz_labels()` stops returning its label at once.
- **Personal data:** outside accounts are stored as a keyed fingerprint, never a handle or name. Forwarded posters are stored as a count of people per day, never a phone number. Plansy actions stay in their own tables; the buzz row holds counts only. The warehouse gets counts only: no link, no fingerprint.

## Card spec

Built in both kits in step 3 (`packages/ui-web/src/buzz`, `packages/ui-native/src/buzz`). The app screens that show it come with the redesigned screens (D8 to D10).

**On a card (feed, search, map sheet, Plan pitch):**
- One small pill under the title line, after the category and area. Never over the photo.
- Icon plus short text: a flame for Talked about, a ticket for Selling fast, a bookmark for Saved on Plansy. Neutral colour (not the brand accent), so it never looks like an ad or a "Promoted" tag.
- Text, at most 32 characters: "120+ this week", "Selling fast", "Saved by 40+". The source names go on the detail line, not the pill.
- Screen readers read the full sentence: "120 plus mentions this week on Instagram and Plansy, up from last week."
- Never on a card that is already marked "Sold out", "Cancelled" or "Not re-checked yet". Those warnings win (`buzzAllowedWith(flags)` in `packages/ranking`).
- Never inside the Huddle vote cards (`04`): buzz must not sway a vote. It may show on the pitch card before the vote opens.

**On the detail page:**
- The full sentence under the title: "120+ mentions this week · Instagram, Plansy · up from last week".
- Tap opens a sheet, "Where this buzz comes from": one line per family with its count, newest first, each with a link to the source page or post. Footer: "Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues cannot pay for this."
- For Selling fast: "Mookh shows few tickets left · checked 40 minutes ago" with the ticket button.

**States to design:** Talked about, Talked about and rising, Selling fast, Saved on Plansy, held (no label), none. Light and dark. Swahili copy is a later pass.

## What the code delivers in step 2

- Migration `20261203120000_b46_01_buzz.sql`, all in schema `ranking` (service key only): `buzz_observations` (outside signals, written only through `record_buzz()`), `buzz` (one row per item), `buzz_releases`, `buzz_optouts`, `refresh_buzz()` (the worker calls it every hour, like `refresh_momentum()`), `release_buzz_hold()`, `buzz_labels()`, `buzz_sources()`, `buzz01()` for a later ranking test, the `ranking.buzz` settings in `app_config`, the purge trigger, and the warehouse export view `wh_export.buzz_observations` (no link, no fingerprint).
- `packages/ranking`: `ranking.buzz(items)` and `ranking.buzzSources(kind, id)` on the client; `buzzText()`, `countText()`, `roundDownTwoFigures()` and `buzzAllowedWith()` for the wording and rules above. pgTAP checks in `sql-tests/b46_001_buzz_test.sql`, unit tests in `test/buzz.test.ts`.
- `services/warehouse`: the `buzz_observations` table spec (purged with its source) and `fact_buzz_daily` (one row per item, source, channel and local day: observations, voices, mentions, engagement, self, paid and suspect rows, ticket signals), with `tests/test_buzz.py`.

## What step 3 adds (built 2 Dec 2026)

**The hourly job.** The warehouse worker runs `bin/run.sh buzz-hourly` a few minutes past every hour. It calls `wh_export.refresh_buzz_hourly(hour)` (migration `20261203123000_b46_02_buzz_hourly.sql`), which rebuilds `ranking.buzz` through `ranking.refresh_buzz()`. It is safe to repeat:
- Each run is pinned to the start of its hour. The same hour run twice gives exactly the same labels.
- One run at a time: a lock in the database, and a lock file on the worker host.
- A late or retried run for an older hour is skipped, so labels never roll back.
- An hour in the future is refused.
- `ranking.buzz_runs` keeps one row per hour (items, labels, held, how many times it ran) for 90 days, so ops can see the job is alive.

The warehouse role may run this one function and nothing else in `ranking`.

**The discovery writer.** `writeDiscoverySignals()` in `packages/ranking` (`src/buzzSignals.ts`) turns what discovery already sees into observations, each with its source:
- **Ticket pages:** "few left", "a tier sold out" or "an extra date added", on events only.
- **Press:** one mention per outlet per day. The outlet is stored as a keyed fingerprint, never its name. Sponsored pieces are marked paid.
- **Forwarded posters:** a count of different people that day, never a number or a name.

The writer fetches nothing. It cannot write Instagram, Facebook or TikTok rows, and it refuses credit links to those sites. Links lose their query and fragment, and a link with a login is refused. Bad signals are reported one by one, so one bad page never loses a run. Wiring it into the Python discovery service (`services/discovery`) is left to B26's owner.

**The label and the sheet.** `BuzzPill` (on cards), `BuzzLine` (on the detail page) and `BuzzSheet` ("Where this buzz comes from") are in both kits:
- They draw what `ranking.buzzText()` and the new `ranking.buzzSheet()` return. With no label, they draw nothing.
- The sheet's words (one line per family, credit links newest first, the ticket line for Selling fast, the footer) come from `ranking.buzzSheet()`, so web and phone say the same thing.
- There is one story and test per state: none, held, hot (Talked about), rising, Selling fast, Saved on Plansy.

To wire them in, the integrator adds three lines (outside this workstream's files):
- `export * from "./buzz";` to each kit's `src/index.ts`.
- `...buzzStories` to the gallery stories.
- An exclude for `src/**/*.test.tsx` and `src/buzz/vitest.config.ts` in `ui-web/tsconfig.build.json`.

**Tests.**
- pgTAP: `packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql`.
- Database test of the writer: `packages/ranking/test/db/buzz-signals.test.ts`.
- Unit tests in `packages/ranking`: `buzz-signals.test.ts` and `buzz-sheet.test.ts`.
- Warehouse: `services/warehouse/tests/test_buzz_hourly.py`.
- Both kits: `src/buzz/buzz.test.tsx`. Run it with `vitest run --config src/buzz/vitest.config.ts`.

**Still to come.** The Instagram adapters arrive with the social connectors (plan/10, "B40 social connectors", to be renumbered) once Meta approves the app. Tracked events `buzz_label_shown`, `buzz_sheet_opened` and `buzz_source_tapped` (`18`) are sent by the app screens.
