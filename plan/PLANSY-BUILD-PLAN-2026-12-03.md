# Plansy: one build plan

Written 3 Dec 2026 (state checked at 16:00 EAT; `origin/main` was `2de7710`, and moved to `761daea` while this was written). Status: **proposal. Nothing here is built by this file. Nothing was bought, signed up for or sent.**

**What Nilay asked (3 Dec):**
- "What about the plan's web scrapers and crawlers, and ensuring that Explore and the agent work together and actually make the user stick with the platform, and it is addicting and helps."
- "Ensure in the UI you can find trending events, and also see trending restaurants, what they're good for, from the reviews and the social media."
- "And how to make the agent cheap, affordable, maybe even free."
- "Create the build plan comparing what we have, what to add, and then do the briefs."

**This file is the one plan.** It joins five earlier pieces of work:

| Piece | Where | Used here as |
| --- | --- | --- |
| Explore and Tilly plan (rows `pex01` to `pex88`) | `origin/oracle/tonightly-explore-plan-mac`, `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` | **The plan of record for `pex` rows.** Ids kept |
| Engagement addendum | `origin/oracle/tonightly-engage-plan-mac`, `plan/EXPLORE-ENGAGEMENT-2026-12-03.md` | Journeys, habit loop, collector health. Its rows are renumbered `pbp` |
| Trending and good-for (stopped run) | local branch `oracle/tonightly-trend-plan-mac` | Design kept. Rows renumbered `pbp` |
| Agent cost (stopped run) | local branch `oracle/tonightly-cost-plan-mac` | Ladder and numbers kept. Rows renumbered `pbp` |
| UI plan (rows `pui01` to `pui28`) | local branch `oracle/tonightly-ui-plan-mac`, `design/PLANSY-UI-EXPLORE-2026-12-03.md` | Screens. `pui` ids kept; the UI lane owns them |

The three stopped runs each used `pex90` and up for different rows. Those ids clash, so none is used here. **New rows are `pbp01` and up.**

**How to read the marks.** [V] read on the owner's own page on 3 Dec. [F] from the facts note of `pex01` (`knowledge/research/2026-12-explore-source-facts.md`, branch `oracle/pex01-check-mac`). [S] from the feed seed list of `pex04` (branch `oracle/pex04-seeds1-mac`); that list is still in check. [P10] from `plan/10` (30 Nov). [E] our estimate. [C] worked out from other numbers here. **[U] not verified. Nobody may rely on it until a named row checks it.**

## Summary

- **Most of the engine is built. Little data flows through it.** One outside event source is on (Luma Nairobi). 68 feed seeds, 120 things to do and 7 partner emails sit on branches, waiting for a check or for Nilay.
- **Sources are now named** (section 2): 100 or so Nairobi sites and accounts, each with what we take, how, how often, where it is kept, what its terms say and whether we may use it. Where terms were not read the table says [U]. **No source that needs broken terms, a login or a way round bot checks is in any startable row.** They are decisions 1 to 8 in section 8.
- **One new finding to act on:** Luma's terms bar using site content without written permission [F]. Luma is the one source that is on today. See decision 2.
- **Explore and Tilly become one thing** through one request (when, where, what, who for) that every screen, alert and agent reads. Section 3 walks 10 journeys end to end, each with a test.
- **Trending and "good for" are designed** (section 4). Trending is built on a branch and waits for a fix. Good-for is new: 10 tags, each with evidence a person can open.
- **Sticky, honestly** (section 5): a weekly loop built on the weekend, strict alert limits, and tests that keep tricks out.
- **Cost** (section 6): $0 today. On the ladder, about $3 a month at 1,000 users, $47 at 10,000 and $350 at 100,000 [C][E]. Rules and stored data alone are $0 at any size. Tilly stays free for users.
- **The queue** (section 7): 58 `pex` rows and 132 `pbp` rows in 6 waves. **15 rows are marked READY.** None of them needs a database, a key, an account or money.
- **44 decisions for Nilay** (section 8). 12 were already answered "recommended for now" by sprint decision D20.

## 0. Rules this plan keeps

| Rule | How |
| --- | --- |
| Data rule (repo rule 1) | Collectors use only official APIs, open data, public feeds, sitemaps, schema.org markup on pages we may read, partner feeds, and what venues and users send us. The reader obeys robots.txt, never logs in, and stops on a block, a login wall or a CAPTCHA |
| No Google pages | No row fetches any Google page. Google place IDs and the live rating wait for the 10 Jan decision. The paid vendor file stays paused |
| Social | Instagram, Facebook, TikTok and X pages are never fetched. Only official APIs, only business accounts, only after Meta approves our app. **No READY row makes a real Meta or TikTok call** |
| Nothing paid before go-live (decision 40) | No queued row needs a key, an account or money. Paid switches are separate held rows |
| Kenya Data Protection Act 2019 | Personal results only with the personalisation consent. Location only with the location consent. No real people in fixtures. Nothing sensitive is inferred |
| Decisions are Nilay's | No row creates an account, sends an email or accepts terms |
| No test runs on GitHub (rule 11) | Each row runs only its own package's lint, typecheck and tests |
| No vendor names | Rows say "the model" or "a small open model" |

## 1. What we have

State on 3 Dec, 16:00 EAT. "Main" means merged into `origin/main`.

### 1a. Crawlers and data

| Part | Where | State |
| --- | --- | --- |
| Places from Overture Maps (57,837 in Nairobi) | `services/ingest` | On main. Loaded by hand; no timetable |
| Places from OpenStreetMap, matched to Overture | `services/ingest` | On main (merged 3 Dec, `plb43`) |
| Discovery pipeline: fetch, change check, parse, match, score, queue, re-check, takedown | `services/discovery` | On main. Runs nightly on the server at zero spend |
| Polite reader | `services/discovery/src/discovery/fetch.py` | On main. Obeys robots.txt, one request per host at a time, no cookies, no login. Refuses social hosts and private addresses |
| Feed adapters: Luma, iCal, RSS | `adapters/feeds.py` | On main. **Only Luma Nairobi is on** |
| schema.org markup adapter | `adapters/jsonld.py` | On main. 1 seed |
| Ticketing readers: Ticketsasa, Mookh, Quicket | `adapters/ticketing.py` | On main, **off**. Stay off (decision 1) |
| Social adapters: Instagram Business Discovery, connected Instagram, Facebook Page, TikTok | `adapters/social_ig.py`, `social_fbtt.py` | **On main since 3 Dec (`plsocial`), off by default.** Built on made-up replies. Waits for Meta App Review |
| Submissions: form, link, poster | `adapters/submissions.py`, `apps/api/src/modules/submissions` | On main. A person decides each one |
| Poster reading | `adapters/poster.py` | Stub. Posters go to a person |
| Reading pages with no markup | `extract.py` | On main, but no model is set. Such pages wait (`pex16`) |
| Vendor import (Google data from a paid vendor) | `services/vendor-import` | On main, off, paused by decision 40 |
| Link-out tracking | `apps/api/src/modules/linkouts` | Merged after 16:00 (`pllo`, `761daea`). Not yet mounted in the app's route table |
| Source facts: 6 licences, 25 Nairobi sites | branch `oracle/pex01-check-mac` | In check. Not merged |
| Feed seeds: 68 named Nairobi sites | branch `oracle/pex04-seeds1-mac` | In check. All switched off. Not merged |
| Things to do: 120 for Nairobi | branch `oracle/pex05-list-mac` | **Unverified first pass** (confidence 0.3 on rows). In check |
| Partner emails: 7 drafts | branch `oracle/pex06-emails-mac` | Drafted. **Not sent.** Nilay sends |
| Seed finder | branch `oracle/pex10-build-mac` | Being built now |
| Source lists | `ops/sources`, `ops/accounts`, `ops/events` | 36 sources, 16 business-event sources, 30 hashtags, 49 recurring events. The Instagram account list is empty |

### 1b. Explore, ranking, trending, good-for

| Part | Where | State |
| --- | --- | --- |
| Search and 12 feeds | `packages/ranking` | On main. Taste comes from onboarding only |
| Collections and the five Today feeds on real data | `plfeeds` | On main |
| Buzz label and hourly job | `packages/ranking` | On main. Almost nothing feeds it. Its failing test was fixed (`plrank`, merged) |
| Explore spec | branch `oracle/pex02-spec-mac`, `docs/product/20-explore-and-things-to-do.md` | Written. Review round 1 found **0 blockers, 8 majors**. Fix round runs now on `oracle/pex02-fix1-mac` |
| Explore kit parts (time switch, kind chips, why line, why sheet, source line) | branch `oracle/pex40` | Built, check done. Waits for merge |
| "Trending now" hourly job, route, screens | branch `oracle/pltrend` | Built. Review found 2 blockers (never scheduled; no admin page). Fix round `pltrend-fix1` is pending on the server |
| Trending windows (tonight, weekend), reasons | none | Not started |
| Good-for tags with evidence | none | Not started. Parts exist: 6 matching tags, tag picks on Takes, `place_tags` |
| Things to do as a kind of item | none | Not started (`pex20` to `pex24`) |
| One Explore request (`ranking.explore()`, `GET /explore`) | none | Not started (`pex30`, `pex35`) |
| Explore on the phone and web | `apps/mobile`, `apps/web` | On main: search, chips, list or map. No Ask bar, no "when" switch, no reasons |
| v2 look (prototype v2 kit) | `packages/ui-native/src/v2`, `ui-web/src/v2` | Kit on main, **used by no screen**. UI lane rows `pui01`, `pui02`, `pui05`, `pui06` have branches with no work yet |

### 1c. Tilly, the booking agent, money, cost

| Part | Where | State |
| --- | --- | --- |
| Tilly's finder (Ask level 1) | `apps/api/src/modules/ask`, `services/agents/src/finder` | On main. **Answers by rules from our own data. No model key, no search key** |
| Tilly fix round | branch `oracle/plask`, part `plask-fixf` | Accepted majors, pending on the server |
| Voice on the Ask bar | `plaskm` | On main. Never calls a paid service; needs a free on-device speech module |
| Ask on the web | `apps/web/app/(consumer)/ask` | On main, but does its own search. Does not call Tilly (`pex43`) |
| Live web path (search plus our reader) | `services/agents/src/live` | Coded, off. No key |
| Booking agent | branch `oracle/p10b29` (review 2 on `oracle/p10b29-rev2-mac`) | Built, in review. **Not merged** |
| Self booking with hold and change | `plself` | On main |
| WhatsApp venue side | branch `oracle/plwa` | Clean, waits for merge |
| Venue claims routes | branch `oracle/b44v` | Held on a test change |
| Payments and square up | `services/payments`, `apps/api/src/modules/squareup` | On main. The money review (`plpayfx`) has not run |
| Caps and breakers | `usage_counters`, `budget_days`, `app_config` | On main: 20 Asks a day, 5 live web Asks a day, $0.50 a person a month, a company cap per service per day |
| Cost page in admin | `apps/admin/app/(console)/cost` | On main: spend per service per day |
| Rules before the model, lasting caches, one kill switch, cost per user | none | Not started (section 6) |
| Alerts: Thursday ideas, saved-place news, quiet hours, caps, switches | `services/notify` | On main |
| Takes, "Did you go?", Seen | `pltakes`, `plseen` | On main |
| Measures | `services/warehouse` | On main: week 1 and month 1 return, crews planning, alert opens. Missing: day 1 return, plans per active user, share rate |

### 1d. The gaps a user would feel

| # | Gap | Closed by |
| --- | --- | --- |
| 1 | Explore looks empty: one live event source | Wave 2 |
| 2 | "What can we do on Saturday afternoon?" has no answer | `pex20` to `pex24` |
| 3 | "Tonight" means three different things in three places | `pex30` |
| 4 | Explore and Tilly do not know about each other | Wave 4 glue rows |
| 5 | No trending you can see; no "good for" | Wave 3 |
| 6 | A suggestion does not carry through to the booking | `pbp68` to `pbp71` |
| 7 | Nothing brings a person back on Thursday with a real reason | Wave 5 |
| 8 | The app does not look like the approved prototype | UI lane (`pui` rows) |

## 2. Crawlers and sources

### 2a. How to read the legal status

| Status | Means | May a row switch it on? |
| --- | --- | --- |
| **Clear** | Open licence, official API inside its terms, our own data, or consent | Yes |
| **Feed, terms [U]** | A public RSS or iCal feed exists [S]. robots.txt allows [S]. The site's terms were not read | Only after decision 3 |
| **Ask Nilay** | robots.txt allows, but the terms could not be read or the call is a business one [F] | Only after the named decision |
| **No** | robots.txt bars it, could not be read, or the terms bar it [F] | No. Only a partner feed or written permission |
| **Never** | Needs a login, a way round bot checks, or a host we refuse | No, whatever anyone says |

Two lists disagree on two malls. The facts note could not read robots.txt at `westgatemall.co.ke` and `junctionmall.co.ke` [F]. The seed list read it at `westgate.co.ke` and `thejunction.co.ke` [S]. Until the `pex04` check settles which address is right, both malls are **[U], off**.

### 2b. Open data and official APIs

| Source | What we take | How | How often | Kept in | Terms | Official API or feed? | Legal status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Overture Maps | Every place: name, type, location, phone, website | Open data download | Monthly | `places`, `place_sources`, `place_field_values` | Open licence; credit shown | Yes (download) | Clear |
| OpenStreetMap | Places, hours, tags for parks, museums, sport, outdoor seating | Open data extract | Weekly | Same, plus `activities` (new, `pex20`) | ODbL: credit shown [F] | Yes | Clear |
| Overpass API | Small top-up queries on OpenStreetMap | Official API | Weekly at most | Same | About 10,000 requests a day per user on the main server, fair use [F] | Yes | Clear at polite volume. Ask Nilay before heavy load |
| Wikidata | Sights, museums, parks, with stable ids | Official API | Monthly | `activities`, `place_external_ids` | CC0 for structured data [F] | Yes | Clear |
| Wikivoyage | "See" and "do" entries | Official API | Monthly | Facts and a link only; we write our own line | CC BY-SA 4.0 [F] | Yes | Clear, if no text is copied |
| MET Norway forecast | Weather by hour; sunset is worked out in code | Official API | Hourly at most, per city | City context table (new, `pex33`) | CC BY 4.0 and NLOD 2.0; name ourselves; under 20 requests a second; obey the Expires header [F] | Yes | Clear |
| Foursquare OS Places | A second open place list | Download behind a sign-up [P10] | Monthly | Not used | Not read [U] | Yes, with an account | Ask Nilay (decision 13) |
| Ticketmaster Discovery API | Events in cities where it sells. No Kenya cover [U] | Official API with a key | Not used | Not used | 5,000 calls a day, 5 a second; terms not read in full [F] | Yes, with an account | Ask Nilay (decision 15) |
| Eventbrite API | An organiser's own events only; public search is closed [F] | Official API with a token | Not used | Not used | 2,000 calls an hour per token; terms not read in full [F] | Yes, with an account | Ask Nilay (decision 6) |
| Brave Search API | Web search for gaps and for Tilly's live Asks | Official API with a key | Night gap list; at most 5 live Asks a person a day | Results may not be stored on a standard plan [V] | $5 free credit a month, a card is asked for [V] | Yes | Ask Nilay (decision 9). Held: `pex82` |
| Google Places API | Place ids; live rating on tap, never stored | Official API | On tap | `place_external_ids` (ids only) | Free up to 1,000 taps a month, then about $20 per 1,000 [P10] | Yes | Waits for the 10 Jan decision |
| Paid vendor file of Google data | Ratings, counts, hours, review excerpts | Vendor import | Monthly | `place_ratings_external`, `place_review_excerpts` | Founder's risk (`docs/product/08`) | No | **Paused.** Decision 8. Never used as good-for evidence |

### 2c. Our own data and what people send us

| Source | What we take | How | How often | Kept in | Terms | Legal status |
| --- | --- | --- | --- | --- | --- | --- |
| Venue and promoter submissions | Events, from a form, a pasted link or a poster | Our own form | Real time | `event_submissions`, `verification_queue`, then `events` | Our own terms; consent on the form | Clear |
| Posters forwarded on WhatsApp | Events | Our own number; a person reads each | Real time | Same | Consent of the sender | Clear |
| Claimed venues | Hours, menu, booking method, "groups up to 20" | Venue console | Real time | `venue_claims`, `venue_changes`, `place_field_values` | Our own terms | Clear |
| Links, screenshots and posters a user shares | A lead for an event or place | Share to Plansy, the Ask bar | Real time | `verification_queue` | Consent. A normal web link is read politely. **A social link is shown, never fetched** | Clear |
| Takes, saves, plans, RSVPs, bookings | Trending signals and good-for evidence | Our own app | Hourly and nightly | `takes`, `saves`, `plans`, `bookings`, `place_tags` | Our own terms; personalisation consent for personal use | Clear |
| Our list of 120 Nairobi things to do | Day parts, time needed, price band, booking link | A person's look-up of operators' own pages, facts only (`pex05`) | Re-checked every 90 days | `activities` | Each row's source site must be Clear or approved. Rows whose only source is a "No" site (for example the wildlife service) stay unpublished until a person confirms them another way | In check |
| Weekly programmes list (quiz, salsa, karaoke, brunch, markets) | 60 weekly nights and days | A person's look-up of venues' own public pages (`pbp06`) | Each programme confirmed every 30 days | `event_series`, `event_sessions` | Only sites robots.txt allows; no social page; facts only | Clear per row, or the row is left out |
| Recurring big events (49 listed for 2027) | "Expected in February" | Our own table | Monthly | `events` (expected) | Ours | Clear |
| Kenya holidays | Long weekends | Our own table | Yearly | Warehouse calendar | Ours | Clear |
| Partner feeds | The cleanest events and offers | A feed the partner sends or allows (`pex18`) | Every 3 hours by day | `events`, `event_sources` | The partner's written yes | Clear once a partner says yes. Held: `pex84` |

### 2d. Ticketing and listing sites

All of these stay **off**. Each is in section 8, never in a startable row.

| Site | What it has | robots.txt | Terms | Official API or feed? | Legal status |
| --- | --- | --- | --- | --- | --- |
| Ticketsasa (`ticketsasa.com`) | Paid events, prices, ticket links | Allows all; sitemap listed [F] | Read on its bookings site: no copy or scrape clause found [F]. Nilay has not read them himself | None found [U] | **Ask Nilay.** Reader built, off. A partner feed is better (email draft 01 to 04) |
| Mookh (`mookh.com`) | Paid events | Allows `/`; bars account and ticket paths [F] | **Bar copying without prior written consent** [F] | None found [U] | **No.** Only with written consent |
| Quicket Kenya (`quicket.co.ke`) | Paid events | Blocks 138 named bots; no general group seen [F] | Could not be read [F] | None found [U] | **No**, until its terms are read |
| Hustlesasa (`hustlesasa.com`) | Paid events | Empty file: could not be read [F] | Not fetched | None found [U] | **No.** Partner feed only |
| Luma Nairobi (`luma.com/nairobi`) | Tech, community and business events | Open to us; sitemap listed [F] | **Bar use of site content without express written permission** [F] | A calendar feed per calendar [U: whether the terms treat the feed differently] | **Ask Nilay (decision 2). On today** |
| Meetup Nairobi | Community events | Allowed [S] | Not read [U] | An API behind an account [U] | Ask Nilay (decision 6). Off |
| Eventbrite (public pages) | Organisers' events | Not checked [U] | Not read [U] | See 2b | Ask Nilay (decision 6). Off |
| 10times and other aggregators | Business events | Not checked [U] | Not read [U] | None found [U] | Ask Nilay (decision 6). Off |

### 2e. Culture, museums, parks

| Site | What we take | How | How often | Terms | Legal status |
| --- | --- | --- | --- | --- | --- |
| National Museums of Kenya (`museums.or.ke`): Nairobi National Museum, Railway Museum, Nairobi Gallery, Uhuru Gardens | Events and notices | One shared RSS feed [S]; the feed may be news, not events (check in `pex04`) | Daily | Could not be read [F] | Feed, terms [U]. Page reads: Ask Nilay (decision 4) |
| Kenya Cultural Centre | Shows | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Kenya Museum Society | Talks, trips | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Italian Cultural Institute Nairobi | Culture events | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Sarakasi Trust | Shows | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Aga Khan Development Network (`the.akdn`) | Culture events | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Friends of Karura Forest | Walks, runs, notices | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Giraffe Centre | Notices, hours | RSS feed [S] | Weekly | Not read [U] | Feed, terms [U] |
| Nature Kenya; East African Wildlife Society | Walks, talks | RSS feeds [S] | Daily | Not read [U] | Feed, terms [U] |
| Goethe-Institut | Culture events | A per-site reader (`pex19`) | Daily | Could not be read; robots.txt opens pages [F] | Ask Nilay (decision 4) |
| KICC (`kicc.co.ke`) | Conferences, expos | A per-site reader | Daily | No terms page found [F] | Ask Nilay (decision 4) |
| British Institute in Eastern Africa | Talks | No feed found [S] | n/a | Not read [U] | Off until a feed or markup is found |
| Alliance Française Nairobi | Culture events | None | n/a | robots.txt could not be read [F] | **No.** Partner email (draft 07) |
| British Council Kenya | Culture events | None | n/a | robots.txt could not be read [F] | **No.** Partner email |
| Kenya National Theatre; Karen Blixen Museum; Nairobi City Parks; Nairobi City County | Shows, hours | None | n/a | robots.txt could not be read; the address may be wrong [F] | **No**, until the right address is found and read |
| Kenya Wildlife Service (`kws.go.ke`) | Park fees and hours | None | n/a | robots.txt could not be read [F] | **No.** Fees come from a person or a partner |

### 2f. Malls, cinemas, hotels, venues, organisers

| Site | What we take | How | How often | Terms | Legal status |
| --- | --- | --- | --- | --- | --- |
| The Hub Karen | Mall events | RSS feed [S]; robots.txt allows [F] | Daily | Could not be read [F] | Feed, terms [U]. Page reads: Ask Nilay (decision 4) |
| Capital Centre | Mall events | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Two Rivers Mall | Mall events | No feed [S]; a per-site reader | Daily | Could not be read [F] | Ask Nilay (decision 4) |
| Thika Road Mall; Prestige Plaza | Mall events | No feed found [S] | n/a | Not read [U] | Off until a feed or markup is found |
| Westgate; The Junction | Mall events | See the note in 2a | n/a | Not read [U] | [U], off |
| Sarit Centre; Village Market; Yaya Centre | Mall events | None | n/a | robots.txt could not be read [F] | **No.** Partner email (draft 06) |
| Garden City Mall | Mall events | None | n/a | Terms read, no scrape clause; robots.txt could not be read [F] | **No** |
| Century Cinemax | Film times | A per-site reader | Daily | Could not be read; robots.txt allows [F] | Ask Nilay (decision 4) |
| Anga Cinemas | Film times | None | n/a | robots.txt not found [F] | **No** |
| Tribe Hotel | Events, offers | RSS feed [S] | Daily | Not read [U] | Feed, terms [U] |
| Carnivore (Tamarind group); Sarova Stanley; Fairmont The Norfolk; Nairobi Serena; Villa Rosa Kempinski; Alchemist; Artcaffe; Circle Art Gallery | Events, offers, hours | schema.org markup where the seed finder (`pex10`) finds it. No feed found [S] | Daily for events, weekly for hours | Not read [U] | Off until `pex10` finds markup and decision 4 is answered. Otherwise claims and submissions |
| Blankets and Wine; Nairobi Design Week; Kenya Rugby Union; Cricket Kenya; Standard Chartered Nairobi Marathon; EABL; Magical Kenya; Kenya Tourism Board; Kenyatta University; Institute of Economic Affairs | Big events and dates | As above. No feed found [S] | Daily | Not read [U] | As above. Dates also sit in our recurring list |
| Slum Film Festival; iHub; Nairobi Garage; USIU Africa; Kenya Bankers Association; Kenya Railways | Events, talks | RSS feeds [S] | Daily | Not read [U] | Feed, terms [U] |
| Business list in `ops/sources`: KAM, KNCCI, KEPSA, AmCham Kenya, Africa Tech Summit, Agricultural Society of Kenya, Kenya Publishers Association, ICT Authority, Startup Grind Nairobi | Business events | Not probed yet; `pex10` probes each | Daily | Not read [U] | [U], off |

### 2g. Media and city guides

Media give **leads** and at most **one buzz mention per outlet per day**. We keep the fact and the link, never the article text.

| Site | How | How often | Kept in | Terms | Legal status |
| --- | --- | --- | --- | --- | --- |
| Kenyans.co.ke; Tuko; Business Daily; Capital FM; The Elephant; Citizen Digital; Kenyan Digest; Nairobi Wire; Hapa Kenya | RSS feeds [S] | Daily | `discovery_items` as leads; buzz through `ranking.record_buzz()` | Not read [U] | Feed, terms [U] |
| Nation Africa; Nairobi News; The Standard and Standard Entertainment; The Star; Pulse Live; Capital Lifestyle; Techweez; TechCabal; Kenyan Wall Street; Kenya Insights; Africa Business Communities | No feed found [S] | n/a | n/a | Not read [U] | Off until a feed is found |

### 2h. Social

| Source | What we take | How | How often | Kept in | Legal status |
| --- | --- | --- | --- | --- | --- |
| Instagram Business Discovery | Latest posts of 300 to 1,000 **named business accounts**. The list is empty today | Meta's official API | 2 to 4 times a day | `discovery_items`; the link, date and facts, never the caption or image | Clear **after** Meta business verification and App Review. Held: `pex81` |
| Instagram hashtag search | Leads for new promoters, 30 hashtags a week [P10] | Official API | Weekly | Leads only | As above |
| A venue's own Instagram, Facebook Page or TikTok | Its own posts and Page events | Official APIs, with the venue's consent | Near real time | `events`, `event_sources`, trust 1.0 | Clear after App Review and the venue's connect step. Held: `pex87` |
| A user's own Instagram, X or TikTok | Follows and likes, for personal results | Official sign-in APIs only | n/a | Not designed | Future. Held: `pex88`. Decision 12 |
| Facebook events, Instagram pages, TikTok pages, X | Nothing | **Never fetched.** Facebook's robots.txt forbids it; Instagram redirects to a login [P10] | n/a | n/a | **Never.** Refused in code; a test tries each host (`pex39`) |

**The honest limit.** There is no lawful, free way to search social media in the open. What people post on personal accounts and in stories stays out of reach. Posters and screenshots that users share cover part of the gap.

### 2i. Freshness targets and health checks

| Source type | Fresh within | Health check | Who acts when it goes red |
| --- | --- | --- | --- |
| iCal, RSS, Luma, partner feeds | 3 hours by day; nightly at least (`pbp21`) | Stale, empty, never gave an item (`pbp20`) | Curator |
| schema.org markup pages | 24 hours; hourly in the last 6 hours before an event | Blocked, empty, stale | Curator |
| Per-site readers | 24 hours | Blocked, empty | Curator |
| Submissions and posters | A person reads each within 4 working hours [E] | Queue overdue | Curator |
| Venue pages for hours | 8 days; the top 300 places weekly | Blocked, stale | Curator |
| Open data | OpenStreetMap 8 days; Overture and Wikidata 35 days (`pbp23`) | Counts within 5% of the last run | Build queue |
| Things to do | 90 days; hours older than 30 days say "may be out of date" (`pbp24`) | Check date on the card | Curator |
| Weekly programmes | 30 days per programme | "Not re-checked yet" label | Curator |
| Weather | 1 hour | No forecast newer than 6 hours | Build queue |
| Social APIs (when on) | 8 hours | Token ends within 14 days; use above 80% of the limit (`pbp26`) | Nilay (Meta), build queue |
| The city as a whole | Each window has enough items | "Saturday night: 6 events" against a floor (`pbp27`) | Curator |

Targets from `docs/product/13`: 90% of the city's events in the app, 90% of listings checked inside their window, takedowns done within 24 hours, always.

### 2j. How the city stays fresh every night at zero cost

| When (Nairobi time) | What runs | Built? |
| --- | --- | --- |
| Every 15 minutes | Due re-checks, the live writer, monitoring, a heartbeat | Yes |
| 00:00 to 06:00 | The night crawl: each due source once, 300 fetches and 45 minutes at most | Yes |
| After 06:00 | The night report: found, published, queued, errors, cost. New line: "N of M sources inside target" | Report yes; line in `pbp20` |
| 07:00 to 22:00, every 3 hours | The day pass: feeds only. An unchanged feed costs one small request | `pbp21` |
| Hourly | Buzz, weather, trending | Buzz yes; `pex33`; `pltrend` fix |
| 10:00 | The thin-city count and the morning desk page | `pbp27`, `pbp30` |
| 22:00 to 06:00 | The small open model on our own server reads pages with no markup, one at a time. Off until decision 10 | `pex16`, `pbp31`; held `pex83` |
| Weekly, monthly, every 90 days | Open data refresh; things to do re-check | `pbp23`, `pbp24` |

**Why it costs nothing.** It runs on our own server. Reading is by rules and markup. Feeds answer "not changed" most of the time. Open data is free. The zero-spend switch refuses any priced call in code.

**What stays thin, said plainly.** Paid ticketed events, until decision 1. Events that live only on Instagram, until Meta approves the app. Posters need a person until decision 10. The coverage test (`pex61`) and seven real nights (`pbp29`) give the true numbers.

## 3. Explore and Tilly as one

### 3a. The one request

Everything reads the same request: **when** (now, today, tonight, weekend, a picked day), **where** (an area, near me, the city), **what** (places, events, things to do, a good-for tag), **who for** (me, a plan, a crew), plus budget a head and group size.

| Reader | How it uses the request | Row |
| --- | --- | --- |
| Explore screen | `GET /explore` | `pex35`, `pex41`, `pex42` |
| Tilly | The tool `find_things` | `pex44` |
| A link | The request is coded into the link, so a shared link opens the same view | `pbp59` |
| A plan | A plan made from an Ask or a card keeps the request | `pbp62`, `pbp63` |
| Tilly's picks inside a plan | Candidates come from the same request | `pbp64` |
| The Thursday alert | The weekend window for that crew | `pbp94` |
| A re-plan after a cancel | The plan's own request, freshly checked | `pbp65` |
| The booking agent | A hand-off that carries the request and the reasons | `pbp68`, `pbp69` |

One meaning of each window, in city time, set in settings (`pex30`): **Now** is open or starting within 2 hours. **Today** is from now to 17:00. **Tonight** is 17:00 to 05:00. **Weekend** is Friday 17:00 to Sunday night, and a public holiday beside it joins.

### 3b. Tilly's tools

Tilly stays a fixed pipeline with tools owned by code. The model never fetches anything. Page text is data. The reading step has no tools.

| Tool | What it does | Row |
| --- | --- | --- |
| `find_things` | The one request, over places, events and things to do, with `goodFor` and `trending` | `pex44`, `pbp66` |
| `check_fresh` | Re-reads the stored source pages of up to 4 results, to catch "sold out" or "cancelled" | `pex45` |
| `open_knowledge` | Wikidata, Wikivoyage, OpenStreetMap, for thin answers | `pex46` |
| `read_shared` | The user's own link, screenshot or poster. A social link is shown, never fetched | `pex47` |
| `social_recent` | Posts we already hold from named business accounts. Off until Meta approves | `pex50` |
| `web_search` and `read_page` | One search, then our polite reader. Off until decision 9 | built; held `pex82` |
| `queue_find` | Sends every live find to a person | built |
| `make_handoff` | Writes the booking hand-off on the server (3c) | `pbp68` |

### 3c. The hand-off to the booking agent

On a place card Tilly shows one button, for example **"Book a table for 8"**. The tap writes a hand-off on the server and opens Booking details, filled in. The organiser taps **Send request**. That tap is the approval the booking rules need. **No booking goes out without it.** For an event the button is "Get tickets" and opens the seller's page.

| The hand-off holds | Detail |
| --- | --- |
| The parsed request | Window, party size, good-for tags. Never the words typed |
| The item | A place, for a table |
| Up to 4 reasons | Each with its facts, sentence, sources and check time. **Never a personal reason** (friends, taste) |
| Good-for level and trending rank | As shown on the card |
| Up to 2 alternates | Offered first if the venue says no |
| The hard limits applied | By name |
| An end time | 30 minutes. After that the app checks afresh |

The booking agent must: start a draft from it; re-check hours and limits on fresh facts; keep the reasons unchanged; show the same reasons, word for word, on Booking details, on the Booked pass and on "It's on"; stop and say so if a fact changed (cancelled, closed tonight, sold out); tell the venue the occasion only if the organiser leaves that line in (decision 26); and send back what happened, so a confirmed booking counts for trending and a "full" reply counts for "booked out".

### 3d. Ten golden journeys

Each journey has **one test on made-up data**. The test acts as each person through the API on a fixed clock, with fake WhatsApp, SMS, payments and model. It fails if any request leaves the test box. The harness is `pbp106`. The people and places are made up (the crew "five-friends", organiser Wanjiru, Kito Grill, Baobab Terrace, Mvua Rooftop).

**J1. Friday 18:00. "Birthday for 8 tonight near Westlands, 2,000 each."** Test: `pbp107`.

| Step | Screen | Tilly and data | Hand-off |
| --- | --- | --- | --- |
| 1 | Explore, Ask bar | The bar sends Explore's request (Tonight, Westlands) with the question | |
| 2 | Ask | `find_things` (tonight, party 8, good for birthdays and big groups, trending preferred), then `check_fresh` on the top 4 | |
| 3 | Ask | 3 cards: "Good for big groups · Trending tonight", each with sources | |
| 4 | New plan | "Start a plan with these 3" keeps date, window, area, budget, head count, and the cards as pitches | |
| 5 | Plan vote, guest page | The crew votes. The plan locks on Mvua Rooftop | |
| 6 | Booking details | "Book a table for 8" | Hand-off written. She taps Send request |
| 7 | Booked, It's on | Venue says yes. The pass shows the same reasons | A booking signal is written |
| 8 | Take | The morning after: "Did you go?", then "What was it good for?" | Good-for evidence |

The test proves: every card has a source and fits budget and area; the plan holds the request; one booking request and one confirmation; the reasons are equal on the card, the draft and the pass; no message between 23:00 and 09:00 except for tonight's plan; the night counts once toward the north star.

**J2. Thursday 16:00. The weekend alert, one tap to a plan.** Test: `pbp108`.

| Step | Screen | Tilly and data |
| --- | --- | --- |
| 1 | None | The crew has no weekend plan. The Thursday producer asks the one request for "this weekend" for this crew (`pbp94`) |
| 2 | Lock screen | One alert to the organiser: "3 ideas for Saturday with [crew]. Start a plan?" |
| 3 | New plan | The tap opens a plan with the 3 ideas as pitches |
| 4 | Share sheet | One more tap shares it |

The test proves: one alert a week at most; none for a crew with a plan, a muted crew or a switched-off type; the 3 ideas equal the top 3 of `GET /explore`; a member without consent adds nothing to the taste used.

**J3. Saturday 11:00. A family: "something outdoors with kids this afternoon under 1,500".** Test: `pbp109`.

| Step | Screen | Tilly and data |
| --- | --- | --- |
| 1 | Ask (voice or text) | Rules read: today, afternoon, with kids, outdoor, budget 1,500 |
| 2 | Ask | `find_things` over things to do first; weather and daylight fit |
| 3 | Activity page | "Dry afternoon, good for outdoors" and "Walk in", with the fee's check date |
| 4 | Plan | "Plan this" for 4. No vote needed |
| 5 | Directions, Take | "Did you go?" |

The test proves: every result is open in the afternoon, good with kids and under budget; with a rainy saved forecast the top result is indoor; hours checked more than 30 days ago say "may be out of date".

**J4. Wednesday 13:00. Browsing Explore, no Tilly, a ticketed event.** Test: `pbp110`.

| Step | Screen | Data |
| --- | --- | --- |
| 1 | Explore | Opens on the window that fits the clock |
| 2 | Explore, Trending tab | Switch to Tonight. Read the why lines |
| 3 | Event page | Save it. Sources and check time show |
| 4 | Plan | "Plan this". The event's date and time are fixed in the plan |
| 5 | Seller's page | "Get tickets" names the seller. The tap is counted |
| 6 | Take | Next morning: "Did you go?" yes. It counts toward the north star |

The test proves: Explore's Tonight equals Tilly's tonight for the same clock; an ended event is in no window; an empty window says so and offers Ask with the window filled in.

**J5. A friend sends an Instagram post about a party. The user shares it to Plansy.** Test: `pbp111`.

| Step | Screen | Tilly and data |
| --- | --- | --- |
| 1 | Share sheet, Ask | `read_shared`: the social link is **not fetched**. Tilly shows it and asks for a screenshot |
| 2 | Ask | The screenshot joins the poster queue for a person |
| 3 | Ask | `find_things` looks for a match by venue and date. If none, an "Unconfirmed" card from what the user typed |
| 4 | Plan | The pitch carries the trust label |
| 5 | None | The curator verifies it. The card in the plan updates; members are told once if the facts differ |

The test proves: zero calls to any social host; an unconfirmed card is never "Verified"; a curator "reject" removes the card and tells members once.

**J6. A new event at a saved place.** Test: `pbp112`.

| Step | Screen | Data |
| --- | --- | --- |
| 1 | None | The night crawl finds a new verified event at a place a member saved |
| 2 | Lock screen | One alert, inside the caps |
| 3 | Event page | A fresh check on open |
| 4 | New plan | "Plan this with my crew" |
| 5 | Lock screen | On a later alert she taps "Mute this kind". The type goes off at once (`pbp98`) |

The test proves: one alert per person per place per day; none in quiet hours or over the caps; after a mute the next is held back.

**J7. The booked event is cancelled at 15:00.** Test: `pbp113`.

| Step | Screen | Tilly and data | Hand-off |
| --- | --- | --- | --- |
| 1 | None | A re-check reads "cancelled" on the source page | |
| 2 | Lock screen, Plan | Each member is told once, with the source | |
| 3 | Plan | Tilly puts 3 replacements in the plan from the plan's own request, freshly checked (`pbp65`) | |
| 4 | Plan vote | A quick vote, then lock | |
| 5 | Booking details | Book again | A new hand-off; a new approval tap |

The test proves: the event leaves Explore, search and Ask in the same tick; one message per member; every replacement fits the first request; the same path works when a venue declines.

**J8. A new person joins from a plan link and says no to personalisation.** Test: `pbp114`.

| Step | Screen | Data |
| --- | --- | --- |
| 1 | Guest page | Votes with a first name only |
| 2 | Onboarding | Consents asked one at a time. She declines personalisation and location |
| 3 | Explore | The order every signed-out person sees. No personal reasons |
| 4 | Ask, Plan | Her first plan, from the request only |

The test proves: her order equals the signed-out order exactly; no reason names her taste, friends or distance; no taste row exists for her; she is in no experiment if she declined analytics.

**J9. Sunday 11:00. What friends did, and the next plan starts.** Test: `pbp115`.

| Step | Screen | Data |
| --- | --- | --- |
| 1 | Today tab | A card: "3 friends went out this weekend". In the app only, no push (`pbp101`) |
| 2 | Seen | She reacts to a Take and saves the place |
| 3 | New plan | "Plan this" for next Friday |
| 4 | None | Next Thursday no alert goes to this crew: it has a plan |

The test proves: the count holds only friends who allow sharing; zero shows no card, never a made-up number.

**J10. Tilly finds nothing: "live jazz tonight in Karen".** Test: `pbp116`.

| Step | Screen | Tilly and data |
| --- | --- | --- |
| 1 | Ask | `find_things` gives nothing. `open_knowledge` gives nothing useful |
| 2 | Ask | Tilly says so and shows the closest thing (jazz in Lavington tomorrow) |
| 3 | Ask | "Tell me when one shows up" saves a watch: the parsed request only, for 30 days (`pbp93`) |
| 4 | Admin | The miss joins the gap list (`pex49`) |
| 5 | Lock screen | Four nights later a jazz night in Karen is published. One alert |
| 6 | Event page, Plan | "Plan this" |

The test proves: the stored watch holds no typed words; one alert for the first match; the watch ends after 30 days; a sixth watch is refused.

## 4. Trending and good for

### 4a. Trending

Three scores do three jobs. **Momentum** (built) changes order inside feeds and is not shown. **Buzz** (built) is one label on a card and never changes order. **Trending** (branch `oracle/pltrend`) is its own ranked list with reasons.

| List | What may be on it |
| --- | --- |
| Trending now | Any live place; any event not yet over. 7 days of signals |
| Trending tonight | Events on between 17:00 and 05:00 tonight; places open then. Plus signals aimed at tonight |
| Trending this weekend | Events from Friday 17:00 to Sunday night; places open then. Plus plans, bookings and saves made since Monday |

Things to do join as a third kind once they exist (`pbp119`).

**Signals.** Saves, Takes, people "in" on a plan, link-out taps, outside mentions (press, forwarded posters; Instagram after approval), a new source for the event, and, new, **confirmed bookings**. One voice per person per day.

**Guards.** A least number of different people before anything trends (decision 23). No single signal can carry an item. A person publishes first (decision 22). A venue that opted out never trends. Sold out, cancelled and ended events leave at once. A ten-times jump in a day is held for a person. **Nothing a venue pays for touches a trending list.**

**Real reasons.** Built in code from stored counts, never by a model. At most 2 on a card.

| Reason | Example | Shown when |
| --- | --- | --- |
| Friends | "3 friends are going" | 2 or more friends who share. Only to that person, with personalisation on. Never on a shared screen |
| Selling fast | "Selling fast · [seller], checked 40 min ago" | The seller's own page said so in the last 48 hours |
| Booked out | "Booked out last Friday. Book ahead." | Two "full" replies from two organisers for that evening, or the ticket page said sold out, or the venue's feed said so (decision 24) |
| Going | "40+ people are in on plans here this week" | 10 or more people |
| Booked | "9 crews booked here this week" | 5 or more crews |
| Saved | "Saved by 60+ people this week" | 15 or more people |
| Social | "40+ posts on Instagram this week" | 20 or more counted mentions from the official API, from 3 or more accounts. **Cannot show before Meta approval: there are no such rows** |
| Press | "In 3 city guides this week" | 2 or more outlets |
| Rising, New | "Up 14 places since yesterday" · "New this week" | |

Counts are rounded **down**. A number that is not in a stored row cannot be printed; a test proves it (`pbp37`). A nightly audit recounts a sample of what was shown (`pbp118`).

**A small beta, said honestly.** With a few hundred testers most lists will be short or empty. That is correct. The screen then shows "New this week" and "On tonight" under their true names. We do not lower the bar until a list looks full.

### 4b. Good for

Ten tags (decision 20): **date night, big groups (8 or more), birthdays, work drinks, families, cheap eats, live music, late night, quiet talk, outdoor.** No tag touches faith, health or who a place "is for".

| # | Evidence family | What counts | On now? |
| --- | --- | --- | --- |
| 1 | Take picks | A person picked the tag on a Take, or tapped "What was it good for?" after a night | Yes |
| 2 | Take text | Our own review text, read by rules, then by a small open model at night on our own server | Rules now; the model after decision 10 |
| 3 | What groups did | A party of 8 or more went; a plan marked as a birthday. Counts only, from 3 or more crews | Yes |
| 4 | Hard facts | Open past midnight on Friday; price a head under the city's line (decision 25); outdoor seating or a play area in open map data; 3 or more live-music nights in 8 weeks | Yes |
| 5 | The venue says | A claimed venue's own facts. Shown as "The venue says", never as a chip | Yes |
| 6 | Our team checked | A person confirmed it from the venue's own public page, with the link (`pbp16`) | Yes |
| 7 | Public social posts | Posts by **other** business accounts that name the place, through the official API, read for occasion words only | After Meta approval. Built on made-up posts now |
| 8 | Press and city guides | "Best date spots" lists from sites we may read. The tag, link and date; never the words | Only sites cleared in section 2 |
| 9 | Other review text | Only text we hold a licence or written permission for. **Never Google-derived text** (decision 8) | Off. Held: `pbp135` |

**Confidence.** For one item and one tag: add up the evidence for and against, each weighted by family, trust and age. One voice counts once. `confidence = for ÷ (for + against + 3)`. The 3 keeps one lone voice from looking certain.

| Level | Rule | Where it shows |
| --- | --- | --- |
| Fact or Checked | A hard fact or a team check | A chip on the card and page; in filters. The sheet says which fact |
| Strong | 0.75 or more, from 5 or more voices and 2 or more families, under a quarter against | A chip; in filters; Tilly says "good for" |
| Likely | 0.60 or more, from 3 or more voices | The place page only, under "People also say". Tilly says "may suit" |
| Hidden | Anything else | Nothing. We never show "not good for" |

**Evidence a person can open.** "Why good for big groups?" lists one line per family: "14 Takes say so", "6 groups of 8 or more went", "Open till 03:00 on Fridays", "Our team checked the venue's page, 2 Dec". Each has a link. One button: "Not right". Three trusted reports hide a chip within the hour.

**Events** take tags from their own facts (category, start time, price, age limit) and from the venue at half weight. An 18+ event is never "families".

**A person checks.** Every new Strong chip on the 200 most-viewed places waits for the curator. Each week 50 shown chips are sampled. A family under 85% right is switched off until fixed (decision 40).

### 4c. The UI

The look is prototype v2. Parts are built once in both kits and drawn the same on iOS, Android and web.

**The one-tag rule.** A card shows one pill and one why-line. The pill, first that applies: a warning (Sold out, Cancelled) · Selling fast · the good-for chip that matches the filter · the trend pill · the buzz pill. The why-line holds at most 2 reasons: "3 friends are going · Good for big groups".

| Screen | What is new | Rows |
| --- | --- | --- |
| Today | The "Trending in Nairobi" shelf. Its title follows the clock: now, tonight from 15:00, this weekend from Thursday noon | `pbp55` |
| Explore | A time switch and kind chips (`pex41`, `pex42`). A **Good for** chip row; two quick chips follow the day ("Work drinks" on Friday at 17:00; "Families" on Sunday morning) | `pui07`, `pbp56` |
| Explore, Trending tab | A window switch (Now · Tonight · Weekend) and an Events · Places switch. Ranked rows: number, photo, name, one pill, the why-line | `pbp55`, `pbp57` |
| Good-for picker | A half sheet: 10 chips, pick up to 2, "Include likely". Shows the match count before it closes | `pbp54`, `pbp56` |
| Filters | A "Good for" section; a "Trending only" switch | `pbp56` |
| Place and event pages | Up to 3 chips, strongest first. A trend line when it trends. "People also say". "The venue says" | `pbp56`, `pbp57` |
| "Why it's trending" sheet | Every reason, its real count, source link and check time. Footer: "Counted from real saves, plans, bookings and public posts in the last 7 days. Venues cannot pay for this." | `pbp54`, `pbp55` |
| "Why good for…" sheet | One line per evidence family, with links, and "Not right" | `pbp54`, `pbp56` |
| Take | One row of chips: "What was it good for?" One tap. Can be skipped | `pbp58` |
| Tilly's cards | The why-line with trending and good-for. The button "Book a table for 8" | `pbp67`, `pbp70` |
| Booking details, Booked, It's on | "Why this place": the reasons from Tilly's card | `pbp70` |
| "What people are talking about" page | Ranked buzz with sources; a plain note before Meta approval | `pui08`, `pui09` |
| Admin | Trending page; Good-for queue | `pltrend` fix; `pbp51` |

**States every screen has:** loading; full; thin ("That's all that's trending tonight", then "On tonight"); empty ("Nothing is trending in Nairobi yet", then "New this week" under its own name); filter finds nothing (with "Include likely" and "Ask Tilly"); error; offline (the last list, marked with its time); signed out or personalisation off (no friend or taste reasons). Light and dark. Phone at 390 wide; web at 1440 and 390.

### 4d. How Tilly uses them

1. **Reads the occasion** by rules, in English, Swahili and Sheng. "Birthday for 8 tonight" becomes: tonight, party of 8, good for birthdays and big groups, trending preferred (`pbp66`).
2. **Orders the results.** Hard limits first. Then Strong, Fact or Checked matches. Then Likely. Trending is a small lift and never beats fit.
3. **Explains with facts from the cards.** The intro is built by code: "For a birthday of 8 tonight: these 3 are good for big groups. Two are trending tonight."
4. **Says so when it does not know.** It never turns "likely" into "good for".
5. **Hands to the booking agent** with the reasons (section 3c).

## 5. Stickiness, honestly

Going out is a **weekly** habit. So the aim is not daily opens or minutes in the app. The aim: **when someone thinks "what are we doing this weekend?", Plansy is what they open, because last time it worked.**

### 5a. The weekly loop

| Part | What it is here | Built? |
| --- | --- | --- |
| Trigger from outside | Thursday weekend ideas for a crew with no plan. "You're invited" from a friend. News at a saved place. A match for "tell me when". Sunday: what friends did, in the app | First three built. Others: `pbp93`, `pbp100`, `pbp101` |
| Trigger from inside | "What's on tonight?", a friend's link, a poster in a chat | Ask bar on Explore (`pex41`); share to Plansy (`pex48`) |
| One-tap action | **One tap to a ready plan, one more to share it.** From an alert, an answer, a card or a friend's Take | `pbp62`, `pbp63`, `pbp94`, `pui18` |
| Reward | A good night that happened with little work. In the app: "It's on"; friends' reactions; answers that get better | Mostly built |
| Investment | Tastes, crews, saves, Takes, watches. Each makes the next answer better, and "Why this" shows that it did | `pex32`, `pex34` |

The investment belongs to the person. They can see it, switch it off, export it and delete it.

| Day | What we may send | What they do |
| --- | --- | --- |
| Monday to Wednesday | Nothing, unless a saved place has news or a watch matches | Browse, save, ask |
| Thursday afternoon | At most one weekend alert, to the organiser of a crew with no plan | One tap to a plan |
| Friday and Saturday | Plan messages only | Go out |
| The morning after | "How was it?" once, after 09:00 | One-tap rating |
| Sunday | A card in the app with what friends did | React, save, plan next week |

### 5b. Measures and targets

| Measure | Meaning | Target | From |
| --- | --- | --- | --- |
| D1 return | New sign-ups who open again the next day | 25% | [E]. Low on purpose: a weekly product |
| D7 return | Active on any of days 7 to 13 | 35% | `13` (week 1) |
| D30 return | Active on any of days 28 to 34 | 25% | `13` (month 1) |
| Plans per active user per week | Plans made in the week ÷ people active in the week | 0.5 | [E] |
| Time to first plan | Median from sign-up to the first plan or ticket tap | Under 2 days | `13` |
| Share rate | Plans shared with someone within an hour | 70% | [E] |
| Ask to shared plan | Median time, in one sitting | Under 3 minutes | [E] |
| Explore sessions that end in an action | A save, a plan, a ticket or venue tap | 35% | [E] |
| Crews with a plan in 2 of the last 4 weeks | The habit measure | 30% of active crews | `13` |
| Alerts opened; alerts turned off | Per type | 15%; under 2% | `13` |
| Nights out confirmed (north star) | As in `13` | 1,500 a month by month 3 | `13` |

**Must not get worse:** alert turn-off and mute rate; account deletions per 1,000 actives; "Did you go?" answered "no"; group rating; privacy complaints.

Day 1 return, plans per active user and share rate are not counted yet (`pbp97`).

### 5c. Switchable experiments

One at a time per screen. Each has a switch in settings, a main measure and a guardrail. The same person always gets the same arm. People who declined analytics get the default and are not counted. One group in ten sees no experiment. In a small beta the numbers are a direction, not proof (decision 37). **An experiment may never change a count or a reason.**

| # | Arms | Main measure | Row |
| --- | --- | --- | --- |
| X1 | Explore opens on the window that fits the clock / always Tonight | Sessions that end in an action | `pbp104` |
| X2 | Plain Ask bar / 3 prompts that fit the time | Asks per session | `pbp104` |
| X3 | Why line on cards / only in the sheet | Card taps | `pbp104` |
| X4 | Thursday 16:00 / Thursday 12:30 / Wednesday 18:00 | Thursday plans started | `pbp105` |
| X5 | 3 ideas named / 1 idea with its reason | Plans locked from the alert | `pbp105` |
| X6 | "How was it?" as a one-tap rating first / the Take writer first | Visits with a review in 3 days | `pbp105` |

### 5d. No dark patterns

| Never | Kept out by |
| --- | --- |
| Streaks, daily goals, "don't break it", streak guilt | A banned-word check on every alert and screen string (`pbp12`) |
| Fake scarcity or countdowns | "Selling fast" only when the seller said so, with the source and time. Every number carries a source id (`pbp12`, `pbp118`) |
| Fake social proof | "2 friends are going" only for real friends who allow it. Nothing at zero |
| Shaming words | The banned-word check; review `pbp120` |
| Asking again for a refused consent | A consent is asked once; after that only from settings |
| Hiding the way out | "Turn off all ideas" in one tap. Delete account within three taps of Me |
| Alerts at night | Quiet hours 23:00 to 09:00 (built). Only tonight's plan may break them |
| Too many alerts | A weekly cap: 1 a day and 3 a week in the beta (decision 31). A type left unopened 3 times pauses for 28 days (`pbp99`) |
| No way to mute | "Mute this kind" on the alert itself; "STOP" on WhatsApp (`pbp98`) |
| Reading contacts | Not built and not planned. Friends come from crews and invite links |
| Acting before consent | Kenya Data Protection Act 2019: personal alerts and reasons only with the personalisation consent; location only with the location consent |
| Paid placement in picks | Never in Tilly's picks, a group's shortlist, a trending list or a good-for chip |

## 6. Cost

**Today Tilly costs $0.** No model host, search key or speech host is on. Decision 40 keeps it so until go-live.

**The model is not the cost. Web search is.** A parse of an Ask is about $0.00013. One web search is $0.005 [V], about 40 times more. So the plan cuts searches first.

### 6a. The ladder

Each request climbs only as far as it must.

| Rung | What | Cost |
| --- | --- | --- |
| a | Rules and stored data. No model | $0 |
| b | Cached answers, and results worked out at night | $0 at question time |
| c | A small open model on our own server, at night, in batches (decision 10) | $0; the server exists |
| d | The cheapest hosted open model, for hard cases only, with short prompts | Fractions of a cent |
| Never | A big model in the hot path | |

| Kind of request | First | Then | Never |
| --- | --- | --- | --- |
| Find things | a: rules read the Ask; the store answers; code ranks | b: caches. d: a small model parses only when rules are not sure | A model that names places from memory |
| Find things the store lacks | b: at night the gap list is answered ahead | The free look-ups. Then d: one search and 2 to 4 pages | A search-engine scraper; a logged-in page |
| Plan a night | a: the group engine and hard limits pick; templates give reasons | d: a small model turns free text into fields | A model choosing the picks |
| Answer a fact question ("open now?", "parking?") | a: the fact is a field; the answer is a template with source and date | b: a fresh pull. An empty field says "not confirmed" | A guess |
| Read a page | a: markup and feeds, by code | c: pages with no markup wait for the night | A paid page-reader |
| Read a poster | a: text recognition on the phone, then rules | c: the night model reads the text. d: an image model only when a must-have field is missing | Sending every image to a model |
| Parse a venue's reply | a: rules for yes, no, full, a time, a deposit | d: only a model that passes the zero-false-confirmed gate; otherwise the human desk | A "confirmed" from a weak read |
| Write a message | a: templates with slots | Nothing | Free text from a model to a venue |
| Trending and good-for reasons | a only | | A model writing a reason |

### 6b. Caps, kill switch, fallback, meter

| Guard | Value | State |
| --- | --- | --- |
| Per person per day | 20 Asks; 5 live web Asks | Built |
| Per person per month | $0.50 today; $0.10 proposed (decision 43) | Built; from settings in `pbp88` |
| Company, per service, per day | $5 build, $15 beta, $40 launch today; $2, $5, $15 proposed | Built; `pbp88` |
| Fallback to rules | Breaker tripped or model down: rules read the Ask, the store answers, and the answer says so | Built |
| Never cut | Booking messages, sign-in codes, tonight's reminders | Built |
| **Kill switch** | One setting: full, no live search, or rules only. One button on the Cost page. In force within 30 seconds | `pbp86` |
| Free allowance guard | At 90% of a free credit the service falls back instead of billing | `pbp89` |
| Booking calls inside the caps | On refusal: rules, then the human desk. A booking is never dropped | `pbp85` |
| Cost map | A test fails when the code has a model call the map does not list | `pbp08` |
| **Admin cost meter** | Cost per active user; share of Asks per rung; cache hits; cost per kind; the month's forecast | `pbp87` |

What the user sees at a cap: "Tilly is answering from what we already know today. Live search is back tomorrow at midnight." No countdown tricks. No upsell.

### 6c. An eval set per kind of request

Traffic moves down a rung only when the cheaper rung meets the pass mark. The check is `pbp90`.

| Kind | Eval set | Pass mark | Hard rule |
| --- | --- | --- | --- |
| Find things | The 1,060 finder cases on main, plus 80 new in `pex44` and 60 occasion Asks in `pbp66` | Rules-first within 1 point of model-first; 90% right | 0 invented items; 0 hard-limit breaks |
| Plan a night | 150 group and solo cases; 40 privacy cases | Same picks as today | 0 breaks; 0 leaks |
| Fact questions | 100 questions over records with filled and empty fields (`pbp11`) | 95% name the right field | An empty field always reads "not confirmed" |
| Read a page | 150 pages and feed items with known answers | Date, time, venue 95%; price 90% | 0 invented events |
| Read a poster | 60 made-up posters, as image and as text (`pbp79`) | Text-first within 2 points of image-first | A missing date or venue never publishes |
| Parse a reply | 300 made-up venue replies (`pbp10`, `pbp17`); 36 exist today | 97% overall | **0 false "confirmed"** |
| Money in a reply | 40 traps (`pbp17`, `pbp91`) | | An amount or time must appear digit for digit in the venue's own words |
| Good-for reading | 300 made-up, labelled texts (`pbp15`) | 9 in 10 of "for" marks right | A planted instruction changes nothing |

### 6d. Cost per active user per month

Use per monthly user is assumed from `plan/03`: 15 Ask turns, 0.6 plans, 0.1 bookings [E]. With the ladder, 12 of 15 turns need no model [E]; `pbp09` measures the true share.

| Option | | 1,000 users | 10,000 users | 100,000 users |
| --- | --- | --- | --- | --- |
| As planned before (model first, hosted) | Per user | $0.014 | $0.015 | $0.012 |
| | A month | $14 | $150 | $1,200 |
| **The ladder, hosted open model for hard cases** | Per user | $0.0025 | $0.0047 | $0.0035 |
| | A month | **about $3** | **about $47** | **about $350** |
| The ladder plus our own server at night | A month | $0 to $1 | about $40 | about $330 |
| Rules and our data only | A month | $0 | $0 | $0 |

All figures [C] from prices marked [V] on 30 Nov and use marked [E]. **[U] until measured in the beta** (`pbp138`). Not in these numbers: WhatsApp messages, SMS codes and hosting (`plan/08`).

**No GPU.** A rented GPU only beats pay-per-use above about 200,000 monthly users [C][U] (decision 42). The night model on four CPU cores reads about 60 pages a night at a cautious share of the machine [E]; `pex83` measures it.

### 6e. Keeping Tilly free to users

| How | Detail |
| --- | --- |
| It costs almost nothing | About KSh 0.65 a user a month on the ladder [C]. Planned link-out income is KSh 17 a user a month (`docs/business/03`) |
| Phones do the heavy lifting | Speech to text and text recognition on the device (decision 44) |
| Every answer is paid for once | A live find goes to the queue, then the store. The next person gets it from rung a |
| Venues give data, not money | A claimed venue keeps its facts right. No venue fees |
| Honest caps | Said plainly, with the reset time. No "pay to keep asking" |
| Later | Sponsored items are labelled and never in Tilly's picks. A paid tier buys more live search, not today's free things (decision 46) |

