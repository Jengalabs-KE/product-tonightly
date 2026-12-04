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

**Decision numbers.** "Decision 7" means row 7 of section 8 in this file. "Repo DECISIONS #40" means the repo's own decisions file. "D20" is sprint decision D20 of 3 Dec.

**How to read the marks.** [V] read on the owner's own page on 3 Dec. [F] from the facts note of `pex01` (`knowledge/research/2026-12-explore-source-facts.md`, branch `oracle/pex01-check-mac`). [S] from the feed seed list of `pex04` (branch `oracle/pex04-seeds1-mac`); that list is still in check. [P10] from `plan/10` (30 Nov). [E] our estimate. [C] worked out from other numbers here. **[U] not verified. Nobody may rely on it until a named row checks it.**

## Summary

- **Most of the engine is built. Little data flows through it.** One outside event source is on (Luma Nairobi). 68 feed seeds, a things-to-do list (about 71 rows planned) and 7 partner emails sit on branches, waiting for a check or for Nilay.
- **Sources are now named** (section 2): 100 or so Nairobi sites and accounts, each with what we take, how, how often, where it is kept, what its terms say and whether we may use it. Where terms were not read the table says [U]. **No source that needs broken terms, a login or a way round bot checks is in any startable row.** They are decisions 1 to 8 in section 8.
- **One new finding to act on:** Luma's terms bar using site content without written permission [F]. Luma is the one source that is on today. See decision 2.
- **Explore and Tilly become one thing** through one request (when, where, what, who for) that every screen, alert and agent reads. Section 3 walks 10 journeys end to end, each with a test.
- **Trending and "good for" are designed** (section 4). Trending is built on a branch and waits for a fix. Good-for is new: 10 tags, each with evidence a person can open.
- **Sticky, honestly** (section 5): a weekly loop built on the weekend, strict alert limits, and tests that keep tricks out.
- **Cost** (section 6): $0 today. On the ladder, about $3 a month at 1,000 users, $47 at 10,000 and $350 at 100,000 [C][E]. Rules and stored data alone are $0 at any size. Tilly stays free for users.
- **The queue** (section 7): 58 `pex` rows and 133 `pbp` rows in 6 waves. **9 rows are marked READY** (`pex16` came off on 4 Dec: it is already built and in review). None of them needs a database, a key, an account, money, unmerged work or an open decision. (The first draft had 15. Review round 1 moved five back: three wait for a small new row, `pbp19`; one waits for the Explore spec; one is held for decision 4.)
- **47 decisions for Nilay** (section 8). 11 were already answered "recommended for now" by sprint decision D20.

## Rules this plan keeps

| Rule | How |
| --- | --- |
| Data rule (repo rule 1) | Collectors use only official APIs, open data, public feeds, sitemaps, schema.org markup on pages we may read, partner feeds, and what venues and users send us. The reader obeys robots.txt, never logs in, and stops on a block, a login wall or a CAPTCHA |
| No Google pages | No row fetches any Google page. Google place IDs and the live rating wait for the 10 Jan decision. The paid vendor file stays paused |
| Social | Instagram, Facebook, TikTok and X pages are never fetched. Only official APIs, only business accounts, only after Meta approves our app. **No READY row makes a real Meta or TikTok call** |
| Nothing paid before go-live (repo DECISIONS #40) | No queued row needs a key, an account or money. Paid switches are separate held rows |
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
| Vendor import (Google data from a paid vendor) | `services/vendor-import` | On main, off, paused by repo DECISIONS #40 |
| Link-out tracking | `apps/api/src/modules/linkouts` | Merged after 16:00 (`pllo`, `761daea`). Not yet mounted in the app's route table |
| Source facts: 6 licences, 25 Nairobi sites | branch `oracle/pex01-check-mac` | In check. Not merged |
| Feed seeds: 68 named Nairobi sites | branch `oracle/pex04-seeds1-mac` | In check. All switched off. Not merged |
| Things to do: about 71 for Nairobi (Nilay, 4 Dec) | branch `oracle/pex05` | 63 checked rows after fix round 1; fix round 2 adds bars, clubs and map points |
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
| WhatsApp venue side | branch `oracle/plwa` | Merged to main (`7cf1cff`, 3 Dec) |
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
| Our list of about 71 Nairobi things to do, bars and clubs included | Day parts, time needed, price band, booking link | A person's look-up of operators' own pages, facts only (`pex05`) | Re-checked every 90 days | `activities` | Each row's source site must be Clear or approved. Rows whose only source is a "No" site (for example the wildlife service) stay unpublished until a person confirms them another way | In check |
| Weekly programmes list (quiz, salsa, karaoke, brunch, markets) | 60 weekly nights and days | A person's look-up of venues' own public pages (`pbp06`) | Each programme confirmed every 30 days | `event_series`, `event_sessions` | Only sites robots.txt allows; no social page; facts only. The venues' terms were not read [U] | Ask Nilay (decision 4). Held: `pbp06` |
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

**Today Tilly costs $0.** No model host, search key or speech host is on. Repo DECISIONS #40 keeps it so until go-live.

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

## 7. What to add: one queue

**How to use it.** The columns are those of the agency build plan, section 3. The `pex` rows are already there; their text here is short, and the full text is in the plan of record. The `pbp` rows are new: the orchestrator's owner copies them in and the scribe gives the final priority numbers (decision 47). Pri here is a proposal. Tier 4 is the rest of the Plansy beta scope.

- **Ids.** `pex01` to `pex88` keep their ids. New rows are `pbp01` to `pbp141`. The numbers `pbp122` to `pbp129` are not used. (`pbp19` was free in the first draft; the fix after review round 1 uses it.)
- **Duplicates removed.** The three stopped plans each had a spec row, a facts row, a mute row, an experiments row, an honest-design row and a docs row. Each is here once. Where a UI row (`pui`) already owns a screen, the `pbp` row does only the part behind it and names the `pui` row in After.
- **One row at a time per file.** Two rows that own the same file or folder always have an After path between them, so they cannot be started together. Words in brackets after a path say which part a row changes; they do not make two rows safe to run side by side.
- **Every row is 30 to 90 minutes** and has a test or a check in "Done when".
- **Can run on.** "mac" means no database stack is needed. "server" means it needs Supabase, which runs on the server only.
- **Each build row is followed by review** until a round finds no blocker or major issue (rule 7).
- **No test runs on GitHub** (rule 11). Each row runs only its own package's lint, typecheck and tests.
- **Nothing paid, no account, no key** in any row outside wave 6.
- **% is the share of a week's usage** [E].
- **Status.** The 9 rows that can start now carry the one-word status that marks them startable. They need nothing that is unmerged, undecided or on the server. "queued" rows wait for the rows in After. "gated" rows wait for a branch to merge. "held" rows wait for Nilay, Meta, a partner or beta data; two of them are in wave 1 (`pbp06`, `pbp16`, decision 4) and the rest are wave 6.
- **Five rows were startable in the first draft and now wait.** `pbp01`, `pbp07` and `pbp12` each add a CSV under `ops/`, so they come after `pbp19`, which waits for the `pex04` and `pex05` merges. `pbp02` waits for the Explore spec review (`pex03` clean). `pbp06` is held for decision 4.

**The order.** Waves follow what unblocks most and what makes people stick soonest:

1. Facts, specs and test sets: cheap, and everything else reads them.
2. Fill the hub: an empty Explore gives nobody a reason to return.
3. The one request, then trending and good-for on top of it.
4. Tilly, the screens, the hand-off, and the cost ladder.
5. The habit loop, the ten journey tests, and proof.
6. Held.

**Work already in flight, not re-queued here:**

| Lane | What is still needed | Rows that wait for it |
| --- | --- | --- |
| `pltrend-fix1` (pending on the server) | Schedule the hourly job; the admin page; item ids on link-out taps | `pbp32`, `pex41`, `pex42` |
| `pex04` feed seeds and `pex05` things-to-do list (both in check) | Merge `pex04` first, then `pex05`. Both edit `ops/tools/opscheck.py` | `pex05`; `pbp19`, then every row that adds a CSV under `ops/`: `pbp01`, `pbp06`, `pbp07`, `pbp12`, `pbp16`. Also `pex17` |
| `plask-fixf` (pending on the server) | Tilly's accepted majors | None directly; `pex44` builds on it |
| `pex02-fix1` (running) | The 8 majors of the spec review | `pex20`, then all of wave 3; `pbp02` (doc `21` builds on doc `20`) |
| Booking agent `p10b29` (in review) | Merge | `pbp34`, `pbp69`, `pbp81`, `pbp82`, `pbp84`, `pbp85` |
| `b44v` venue routes (held on a test change) | Merge | `pex87` |
| `plpayfx` money review (never ran) | Run it | Nothing here; it guards payments |
| UI lane: `pui01` to `pui28` | The v2 shell, the Explore card, Tilly anywhere, picks on Today, the weekend plan, "Plan this", the booking screens, the talked-about page | `pbp54`, `pbp56`, `pbp70`, `pbp117` |

### Wave 1: facts, specs, lists and test sets

Most of these need nothing but a laptop. The six `pex` rows at the top are done on branches and are being checked now (task A2 of the PL-A session).

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.01 | 4 | `pex01` | Plansy | 1 | Check licences and limits, and robots.txt and terms for 25 named Nairobi sites. Logged out | `knowledge/research/2026-12-explore-source-facts.md` | none | lookup | mac | One row per source with a clear yes, no or "ask Nilay" | 0.2 | in check: `oracle/pex01-check-mac` |
| 131.02 | 4 | `pex02` | Plansy | 1 | The Explore spec: things to do, day parts, windows, the one request, reason codes, Tilly's tools, the consent map | `docs/product/20-explore-and-things-to-do.md` | none | deep | mac | The 7 parts are there; 10 worked Asks; each migration listed with its timestamp | 0.5 | fix round 1 running: `oracle/pex02-fix1-mac` |
| 131.03 | 4 | `pex03` | Plansy | 1 | Review the spec against rule 1, the privacy pack and the hard limits | `.review/pex02-r1.md` | pex02 | review | mac | No blocker or major left open | 0.2 | round 1 done: 0 blockers, 8 majors. Round 2 after the fix |
| 131.04 | 4 | `pex04` | Plansy | 1 | Feed seeds, batch 1: public iCal, RSS or marked-up events pages for 60 Nairobi sites | `ops/sources/event-feeds.csv`, `ops/sources/README.md`, `ops/tools/opscheck.py` (one rule) | none | lookup | mac | 60 or more rows with feed address, type and robots.txt "allowed"; validate passes | 0.3 | in check: 68 rows, all off, `oracle/pex04-seeds1-mac` |
| 131.05 | 4 | `pex05` | Plansy | 1 | The Nairobi things-to-do list: about 71 day and night activities, bars and clubs included, facts only, no day trips (Nilay, 4 Dec: "Accept ~71 rows"; "Yes, add bars and clubs") | `ops/activities/nairobi.csv`, `ops/activities/README.md`, `ops/tools/opscheck.py` (its own `SPECS` entry), `ops/tools/tests/test_opscheck.py` | pex02, pex04 merged | lookup | mac | About 71 rows with the spec's columns, a real source page and a map point each; about 40 night rows, bars and clubs included; free only where the page says so; validate passes | 0.4 | fix round 2 queued (`pex05` fix2, cloud), on `oracle/pex05` |
| 131.06 | 4 | `pex06` | Plansy | 1 | Draft the partner emails for Nilay to send: four ticketers, one listing guide, malls, culture centres | `ops/messages/partner-feeds/` | none | scribe | mac | 7 drafts under 150 words each; nothing is sent | 0.1 | drafted, not sent: `oracle/pex06-emails-mac`. Nilay sends (decision 5) |
| 135.001 | 4 | `pbp01` | Plansy | 1 | The source register by name: every source in section 2 as one row, with owner, freshness target in hours, health check, terms as read, legal status and the decision it waits for. A check script fails on a row with no owner or no legal status | `ops/sources/source-register.csv`, `ops/sources/register_check.py`, its test | pbp19 | scribe | mac | Every source named in section 2 has a row; terms not read say [U]; the check fails on a planted bad row and passes on the real file; no source marked No or Never has switch "on"; `validate` passes | 0.3 | queued |
| 135.002 | 4 | `pbp02` | Plansy | 1 | The trending and good-for spec: windows, signals, the "booked out" rule, reason codes with sentences, the 10 tags and their tag map, evidence families, confidence rules, the hand-off contract, the consent map, every table and route that changes. It builds on the Explore spec, doc `20` (`pex02`): doc `21` cites doc `20` for the shared windows, the reason-code scheme and the consent map, defines none of them a second time, and adds only what is new for trending and good-for | `docs/product/21-trending-and-good-for.md` | pex03 clean | deep | mac | The doc has those 9 parts; 12 worked examples (4 trending reasons, 4 chips with evidence, 4 Asks with a hand-off); nothing doc `20` owns is defined twice; each migration listed with a timestamp that clashes with none on main | 0.5 | queued |
| 135.003 | 4 | `pbp03` | Plansy | 1 | The habit-loop spec: triggers, the weekly rhythm, alert rules, the never list, the words of each new alert, each measure with its exact definition and tracking events, the experiment register | `docs/product/22-habit-loop.md` | none | deep | mac | The doc has those 7 parts; each measure names its events; each experiment has a switch, arms, a measure, a guardrail and a stop rule | 0.4 | READY |
| 135.004 | 4 | `pbp04` | Plansy | 1 | Cost facts: check each [U] in section 6 on the owners' own pages (free allowances and their data-use terms, batch discounts, small open model sizes and licences, server prices, on-device text recognition terms). Logged out; no sign-up. Vendor names stay in this note only | `knowledge/research/2026-12-agent-cost-facts.md` | none | lookup | mac | Each fact has a value, a link and the date seen, or "could not read"; a table at the end confirms or corrects every [U] in section 6 | 0.3 | READY |
| 135.005 | 4 | `pbp05` | Plansy | 1 | Trending and good-for facts: Meta's terms on keeping a tag made from a post; whether the booking reply reader keeps "full" as a reason; whether the booking agent books anything but tables; how many Nairobi places carry outdoor, play-area and live-music map tags. Public pages and our own repo only | `knowledge/research/2026-12-trending-goodfor-facts.md` | none | lookup | mac | One row per question: the page or file read, the date, the answer, and yes, no or "ask Nilay" | 0.2 | READY |
| 135.006 | 4 | `pbp06` | Plansy | 1 | The weekly programmes list: 60 weekly nights and days in Nairobi (quiz, salsa, karaoke, live band, open mic, brunch, markets), facts only, from venues' own public pages that robots.txt allows. No social page, no ticketing site, and no site marked "no" or "ask Nilay" in section 2. A venue whose page says its content may not be copied is left out. **Not started before decision 4:** nobody has read these venues' terms, so by section 2a each is "Ask Nilay", not "Clear" | `ops/events/weekly-programmes.csv`, a section in `ops/events/README.md` | pbp19 | lookup | mac | 60 rows with venue, weekday, start time, title, price band, source link, date checked, robots.txt "allowed", and the terms link with the date they were read; at least 5 for each weekday; no row from a refused host; no personal data; `validate` passes | 0.4 | held: decision 4 |
| 135.007 | 4 | `pbp07` | Plansy | 1 | The good-for word list: phrases for and against each of the 10 tags, in English, Swahili and Sheng, with the negation words ("not", "too", "hakuna") | `ops/goodfor/lexicon.csv`, `ops/goodfor/README.md`, `ops/goodfor/check.py` | pbp19 | lookup | mac | 25 or more "for" and 8 or more "against" phrases per tag; the check script passes; `validate` passes; no personal data | 0.3 | queued |
| 135.008 | 4 | `pbp08` | Plansy | 1 | The cost map: one list of every model task and paid tool in the code, each with its rung, token budget and breaker service. A test fails when the code has a call the map does not list | `services/agents/src/guardrails/cost-map.ts`, its test | none | build | mac | The map lists every task found on main; a made-up task added in a test makes the check fail; the package's tests pass | 0.3 | READY |
| 135.009 | 4 | `pbp09` | Plansy | 1 | Measure the rules: run every eval Ask on main through the rules alone and report the share read right, by language, with the 20 commonest misses | `services/agents/eval/suites/rules-share.ts`, a report in `services/agents/eval/reports/` | none | build | mac | The report gives the share for English, Swahili and Sheng and lists the misses; a spy proves no model or network call is made | 0.3 | READY |
| 135.010 | 4 | `pbp10` | Plansy | 1 | Venue-reply set, part 1: grow from 36 to 150 made-up replies (yes, no, full, another time, questions), a third in Swahili, Sheng or mixed. No real names or numbers | `services/agents/eval/bakeoff/sets/venue-replies.ts` | none | build | mac | 150 replies, each with the expected answer and time; the set loads in the harness; the personal-data check finds nothing | 0.4 | READY |
| 135.011 | 4 | `pbp11` | Plansy | 1 | The fact-question set: 100 made-up questions ("open now?", "parking?", "dress code?", "how much?") over records with filled and empty fields, in English and Swahili | `services/agents/eval/suites/fact-set.ts`, its loader test | none | build | mac | 100 cases, each naming the right field or "not confirmed"; 25 or more hit an empty field; the set loads in the suite runner | 0.3 | READY |
| 135.012 | 4 | `pbp12` | Plansy | 1 | Honest words as a test: a banned-word check over every alert template and screen string on main (streaks, "last chance", "don't miss", shaming words, made-up countdowns) | `ops/tools/copylint.py`, `ops/tools/tests/test_copylint.py`, `ops/tools/copylint-words.csv` | pbp19 | build | mac | The check fails on 10 planted bad strings and passes on the real ones, or lists each real hit for a fix; the word list covers English and Swahili; `validate` passes | 0.3 | queued |
| 135.013 | 4 | `pbp13` | Plansy | 1 | Review the trending and good-for spec against doc `20` (the same windows, reason codes and consent map, none defined twice), rule 1, the privacy pack, doc `19`, the hard limits and section 5d | `.review/pbp02-r1.md` | pbp02 | review | mac | No blocker or major left open; no clash with doc `20`; fixes are in the doc | 0.2 | queued |
| 135.014 | 4 | `pbp14` | Plansy | 1 | Review the habit-loop spec against section 5d, the privacy pack and repo DECISIONS #12, #21 and #40 | `.review/pbp03-r1.md` | pbp03 | review | mac | No blocker or major left open; questions for the advocate listed | 0.2 | queued |
| 135.015 | 4 | `pbp15` | Plansy | 1 | The labelled good-for set: 300 made-up short reviews and captions, each marked for or against per tag. No real people, no copied text | `services/discovery/tests/fixtures/goodfor/labelled.jsonl`, a README | pbp07 | build | mac | 300 rows; 20 or more "for" per tag; 60 with no tag; 30 with a planted instruction; a second pass re-labels 50 at random and agrees on 45 or more | 0.4 | queued |
| 135.016 | 4 | `pbp16` | Plansy | 1 | The team-checked seed: good-for facts for 150 well-known Nairobi places (private room, play area, garden, band nights, closing time), each from the venue's own public page that robots.txt allows. **Not started before decision 4**, for the same reason as `pbp06` | `ops/goodfor/nairobi-seed.csv` | pbp07, pbp05, pbp19 | lookup | mac | 150 rows, each with tag, the fact, the source link, the date, robots.txt "allowed", and the terms link with the date they were read; no Google page; no social page; the check script passes; `validate` passes | 0.5 | held: decision 4 |
| 135.017 | 4 | `pbp17` | Plansy | 1 | Venue-reply set, part 2: to 300, with 60 or more money and trap cases (deposit amounts, till numbers, personal numbers, "pay now", STOP, planted instructions, a yes for the wrong time or size) | `services/agents/eval/bakeoff/sets/venue-replies.ts` | pbp10 | build | mac | 300 replies; 60 or more traps; every "almost yes" is marked as not a yes | 0.4 | queued |
| 135.018 | 4 | `pbp18` | Plansy | 1 | Shortlist the night model on paper: three small open models with size, licence, memory need and public speed on 4 CPU cores, and the test plan for `pex83`. Names stay in this note only | `knowledge/research/2026-12-night-model-shortlist.md` | pbp04 | lookup | mac | Three candidates, each with a model-card link and a licence that allows our use; the test plan names the sets and pass marks | 0.2 | queued |
| 135.019 | 4 | `pbp19` | Plansy | 1 | Make room for data files that carry their own check. Today `validate` fails on any CSV under `ops/` that is not in its `SPECS` list, so a row that adds a CSV breaks the ops test. Add a short second list of CSVs that are checked by their own row. It names five files: `ops/sources/source-register.csv`, `ops/events/weekly-programmes.csv`, `ops/goodfor/lexicon.csv`, `ops/goodfor/nairobi-seed.csv`, `ops/tools/copylint-words.csv`. A listed file may be missing. When it is there, the personal-data check still reads it. Any other CSV still fails. This row adds no data file | `ops/tools/opscheck.py` (the unknown-CSV rule only), `ops/tools/tests/test_opscheck.py` | pex04 merged, pex05 merged | build | mac | In a test folder each of the five files passes `validate`, there or missing; a CSV not on either list still fails; a listed file with a planted phone number fails; `validate` passes on the real `ops/` | 0.2 | gated: `pex04` and `pex05` merges (all three edit `opscheck.py`) |

### Wave 2: fill the hub and keep it fresh

Events start to flow, and every source gets a target and a check.

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.10 | 4 | `pex10` | Plansy | 2 | Seed finder: read each known venue website once; find feeds, schema.org events, an events sitemap and business social handles; write a proposal file. Never switches a source on | `services/discovery/src/discovery/seedprobe.py`, tests, one command in `cli.py` | none | build | mac | On 12 saved sites it finds every planted feed; unreadable robots.txt is skipped; social hosts are refused; no model call | 0.4 | building: `oracle/pex10-build-mac` |
| 131.11 | 4 | `pex11` | Plansy | 2 | Seeds apply: build the city's feed and markup lists from the seed file plus approved finder rows; then one real night run on the server | `services/discovery/src/discovery/seedapply.py`, `config/cities/nairobi.toml`, `config/seeds/`, tests | pex04, pex10 | build | server | Offline tests pass; the night run reads 40 or more sources, zero spend, zero blocked-host retries | 0.4 | queued. The real night run needs decision 3 |
| 131.12 | 4 | `pex12` | Plansy | 2 | Event matching v2: sure keys, matching against live events, "sources disagree" goes to a person, a labelled set of 60 pairs | `services/discovery/src/discovery/dedupe.py`, `writer.py` (match part), tests | pex11 | build-plus | server | 0 wrong merges and 27 of 30 true merges on the set; undo still works | 0.6 | queued |
| 131.13 | 4 | `pex13` | Plansy | 2 | Series and sessions: weekly nights become one series; festivals get sessions; big recurring events show as "expected" | `services/discovery/src/discovery/series.py`, `writer.py` (series part), tests | pex12 | build | server | 4 weeks of "quiz Tuesday" give 1 series with 4 nights; a 3-day festival gives 3 sessions | 0.4 | queued |
| 131.14 | 4 | `pex14` | Plansy | 2 | Ended and vanished: the sweep, proven across feed, search, Ask and the event page | `services/discovery/src/discovery/freshness.py`, tests; `packages/ranking/test/db/ended.test.ts` | pex13 | build | server | An event past its end is in no feed, search or Ask answer; two "not found" checks hide it | 0.4 | queued |
| 131.15 | 4 | `pex15` | Plansy | 2 | Buzz inputs: discovery writes ticket signals and press mentions through `ranking.record_buzz()` | `services/discovery/src/discovery/buzzout.py`, tests | pex14 | build | server | A fixture night writes three ticket signals and one press mention per outlet per day; a purge removes them | 0.4 | queued (its blocker, the buzz test, is fixed on main) |
| 131.16 | 4 | `pex16` | Plansy | 2 | A zero-cost reader for pages with no markup: a provider for a model served on our own server, off by default, with a nightly page cap, a time limit and a shape check. Tested against a fake local endpoint. The model is not installed by this row | `services/discovery/src/discovery/extract.py`, `budget.py`, tests | none | build | mac | 20 saved pages read into the event shape against the fake endpoint; a page with planted instructions gives valid output and no action; with the setting unset nothing changes; spend stays 0 | 0.4 | in review: built on `oracle/pex16`, review round 1 found 1 major; not startable (review `.review/plansy-bplan-plan-mac-r1.md`, major 3) |
| 131.17 | 4 | `pex17` | Plansy | 2 | Source health: the source list, the database's sources and the city config must agree; per-source yield and last success in the night report | `ops/tools/opscheck.py` (new command), `services/discovery/src/discovery/monitor.py`, tests | pex04 merged, pex16, pbp19 | build | mac | The check fails on a planted mismatch and passes on main | 0.3 | queued |
| 131.18 | 4 | `pex18` | Plansy | 2 | Partner feed adapter: a feed described by a small settings file (JSON, CSV or iCal), trust 1.0, credit "via [partner]". Made-up sample feeds only; no partner is contacted | `services/discovery/src/discovery/adapters/partner.py`, `adapters/__init__.py`, sample feeds, tests | none | build | mac | Three made-up partner feeds load with the right fields and credit; a broken row is reported and skipped | 0.3 | READY |
| 131.19 | 4 | `pex19` | Plansy | 2 | Per-site readers, batch 1: up to 4 culture or community sites with no feed. Each has its own switch, off until the facts note and decision 4 say yes | `services/discovery/src/discovery/adapters/community.py`, `sites.py`, fixtures, tests | pex01 merged, pex18 | build | mac | Each reader parses its saved pages; a site not cleared cannot be switched on (test) | 0.5 | queued. Switch-on needs decision 4 |
| 131.20 | 4 | `pex20` | Plansy | 2 | Things-to-do schema: the `activities` table, sources per field, row-level rules, purge hooks, search documents. High risk | `supabase/migrations/20261206120000_pex_01_activities.sql`, `supabase/tests/pex_activities_test.sql` | pex03 clean | build-plus | server | pgTAP: reads see only live rows; a purge removes a source's values; older tests pass | 0.6 | queued |
| 131.21 | 4 | `pex21` | Plansy | 2 | Activity loader from open map data: tags to kinds and day parts | `services/ingest/tonightly_ingest/activities.py`, tests | pex20 | build | server | The saved Nairobi extract gives activities in 12 or more kinds with credits; a second run changes nothing | 0.4 | queued |
| 131.22 | 4 | `pex22` | Plansy | 2 | Load our own things-to-do list, matched to places | `services/ingest/tonightly_ingest/activities_list.py`, tests | pex05 merged, pex21 | build | server | Every row of the list loads (about 71, Nilay 4 Dec); 90% or more match a place; the rest are queued for a person | 0.3 | queued |
| 131.23 | 4 | `pex23` | Plansy | 2 | Wiki collector: sights from Wikidata; Wikivoyage entries as facts and links only | `services/ingest/tonightly_ingest/wiki.py`, tests | pex01 merged, pex22 | build | mac | Saved replies load with ids and credit; no description text is copied (test) | 0.4 | queued |
| 131.24 | 4 | `pex24` | Plansy | 2 | Day parts for places, events and activities | `supabase/migrations/20261206121000_pex_02_dayparts.sql`, `services/ingest/tonightly_ingest/hours.py`, tests | pex23 | build | server | pgTAP: a club is late, a museum is morning and afternoon | 0.4 | queued |
| 131.25 | 4 | `pex25` | Plansy | 2 | City pack: one command loads any city and writes an empty discovery config | `services/ingest/tonightly_ingest/city.py`, a migration, tests | pex24 | build | server | A dry run for Mombasa prints counts; Nairobi's output is unchanged | 0.5 | queued |
| 135.020 | 4 | `pbp20` | Plansy | 2 | Freshness targets in the night job: each source carries a target in hours. New alerts: stale (last good run older than the target) and never (on for 3 nights, no item). The night report gains "N of M sources inside target" | `services/discovery/src/discovery/monitor.py`, `config.py` (one field), `tests/test_fresh_targets.py` | pex17, pbp01 | build | mac | Fixed clock: a source 50 hours stale against a 24-hour target raises one alert and the next good run clears it; a never-yielding source alerts on night 3; an off source never alerts | 0.4 | queued |
| 135.021 | 4 | `pbp21` | Plansy | 2 | The day pass: feed sources may be read every 3 hours between 07:00 and 22:00, with a "changed since?" request first. Page sources stay nightly | `services/discovery/src/discovery/schedule.py`, `config.py` (one field), `tests/test_day_pass.py` | pbp20, pex18 | build | mac | Fixed clock: a feed is read at most 6 times a day; an unchanged feed costs one request and no parse; an event added at 10:00 is live or queued by 13:15 | 0.4 | queued (decision 36) |
| 135.022 | 4 | `pbp22` | Plansy | 2 | Markup sources can start from a sitemap, with an include rule and a page cap | `services/discovery/src/discovery/adapters/jsonld.py`, `tests/test_jsonld_sitemap.py`, fixtures | pex19 | build | mac | A saved venue site with an events sitemap yields its 6 planted events; pages outside the rule are not fetched (spy); the ticketing tests pass unchanged | 0.4 | queued |
| 135.023 | 4 | `pbp23` | Plansy | 2 | Open data on a timetable: one command runs what is due (OpenStreetMap weekly, Overture and Wikidata monthly), writes a run record, and marks a vanished place "may have closed" for a person instead of deleting it | `services/ingest/tonightly_ingest/refresh.py`, one command in `cli.py`, tests | pex25 | build | server | On a saved old and new extract the added, changed and vanished counts are right; nothing is deleted; a count more than 5% off the last run exits non-zero | 0.4 | queued |
| 135.024 | 4 | `pbp24` | Plansy | 2 | Things-to-do re-check: every 90 days re-read each activity's source page; hours older than 30 days say "may be out of date"; two "not found" answers hide it and queue it | `services/discovery/src/discovery/activity_recheck.py`, one hook line in `schedule.py`, tests | pex22, pex14, pbp21 | build | server | Fixed clock: an activity checked 91 days ago is re-read once; a changed fee is queued, never auto-published; no social host is called | 0.4 | queued |
| 135.025 | 4 | `pbp25` | Plansy | 2 | Load the weekly programmes as series with dated nights; a programme not confirmed for 30 days says "Not re-checked yet" | `services/discovery/src/discovery/programmes.py`, tests | pex13, pbp06 | build | server | 60 rows give 60 series with nights for the next 4 weeks; a second run changes nothing; a feed event for the same night merges into the series | 0.4 | queued (waits for `pbp06`, held on decision 4) |
| 135.026 | 4 | `pbp26` | Plansy | 2 | Social API health, on made-up replies only: alerts for a token that ends within 14 days, use above 80% of the limit, and an account that went private. Never retried another way. No real call | `services/discovery/src/discovery/social_health.py`, tests | pbp20 | build | mac | Saved replies raise each alert once and clear it; a private account is dropped and queued for a person; with the social switch off nothing runs (spy) | 0.3 | queued |
| 135.027 | 4 | `pbp27` | Plansy | 2 | The thin-city count: each morning count live items per window for the next 7 days against floors in the city config; one alert names the thin window | `services/discovery/src/discovery/coverage_watch.py`, `config/cities/nairobi.toml` (floors), tests | pbp20, pex30 | build | server | A fixture world with 6 Saturday events and a floor of 20 raises one alert and clears at 20; the holiday check fails on a table that ends inside 12 months | 0.4 | queued |
| 135.028 | 4 | `pbp28` | Plansy | 2 | The fixture city night: one test in which every adapter in the registry reads a saved source and the items reach the store. It reads the source register and fails when a source type has neither a collector nor a held row | `services/discovery/tests/test_city_night.py`, fixtures | pbp22, pbp24, pbp25 | build | server | Each source type yields an item with a source, a credit and a check time; every refused host is tried and refused; spend is 0 | 0.5 | queued (through `pbp25` it waits for `pbp06`, held on decision 4) |
| 135.029 | 4 | `pbp29` | Plansy | 2 | Seven real nights on the server, no code: read the seven night reports and the day-pass counts against the targets | hand-over only | pbp21, pex11 | build | server | Per source: nights inside target, items, blocks. 9 in 10 switched-on sources inside target on 6 of 7 nights; zero retries on a blocked host; zero spend | 0.2 | queued |
| 135.030 | 4 | `pbp30` | Plansy | 2 | The morning desk page in admin: what needs a person today (stale or blocked sources, thin windows, overdue queue items), each with its owner and next step | `apps/admin/app/(console)/desk/`, tests | pex60, pbp27 | build | server | With 4 planted problems the page lists 4 lines, worst first; with none it says "Nothing needs you today"; staff only | 0.4 | queued |
| 135.031 | 4 | `pbp31` | Plansy | 2 | Night batch runner: a worker that sends waiting texts to a model address on the same machine, only 22:00 to 06:00, one at a time, pausing when the load is high. Made-up answers only; nothing is installed | `services/discovery/src/discovery/night_batch.py`, tests | pex16 | build | mac | The worker runs only inside the window, stops at high load, resumes without reading an item twice, and sends nothing with zero spend on unless the address is local | 0.4 | queued |

### Wave 3: one request, trending and good-for engines

The one Explore request first. Trending and good-for build on it.

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.30 | 4 | `pex30` | Plansy | 3 | `ranking.explore()`: the one request with shared windows, city time, the holiday rule, the mix rule and every hard limit. High risk | `supabase/migrations/20261207120000_pex_04_explore.sql`, `packages/ranking/src/explore.ts`, tests | pex20, pex24, pex14 | build-plus | server | Fixed-clock cases return the right kinds; cancelled and ended never show; older ranking tests pass | 0.6 | queued |
| 131.31 | 4 | `pex31` | Plansy | 3 | Consent is the switch: personalisation consent drives the ranking switch; location consent gates distance | `apps/api/src/modules/consents/`, `apps/api/src/modules/users/`, tests | pex30 | build | server | Withdrawing consent gives the non-personal order in the next request | 0.4 | queued |
| 131.32 | 4 | `pex32` | Plansy | 3 | Personalised events: learn from saves, Takes, plan wins, RSVPs and follows | `supabase/migrations/20261207121000_pex_05_affinity.sql`, `packages/ranking/src/affinity.ts`, tests | pex31 | build-plus | server | With consent off the order equals the non-personal order exactly; deleting the account deletes the rows | 0.6 | queued. Live only after the advocate checks the words (decision 18) |
| 131.33 | 4 | `pex33` | Plansy | 3 | Weather and daylight: one job per city per hour at most, off by default | a migration, `apps/api/src/worker/weather.ts`, `packages/ranking/src/context.ts`, tests | pex01 merged, pex32 | build | server | Rain at 15:00 lowers an outdoor item; with the switch off no call is made | 0.4 | queued |
| 131.34 | 4 | `pex34` | Plansy | 3 | "Why this": reason codes and sentences built from facts, at most 2 on a card | `packages/ranking/src/why.ts`, `test/why.test.ts` | pex33 | build | mac | 40 table cases pass; no personal reason with consent off; no sensitive word in any sentence | 0.4 | queued |
| 131.35 | 4 | `pex35` | Plansy | 3 | `GET /explore`: contract, route, limits | `packages/contracts/src/explore.ts`, `apps/api/src/modules/explore/`, tests | pex34 | build | server | Contract tests pass; an item with no source is never returned | 0.4 | queued |
| 131.36 | 4 | `pex36` | Plansy | 3 | Meaning search on the free route: the embedder is read from settings | `apps/api/src/modules/places/discovery.ts`, `packages/ranking/src/embeddings/`, tests | pex35 | build | mac | With no setting, results are unchanged | 0.3 | queued |
| 131.37 | 4 | `pex37` | Plansy | 3 | Review waves 2 and 3 for correctness | `.review/pex-w23-r1.md` | pex25, pex36 | review | mac | No blocker or major left open | 0.3 | queued |
| 131.38 | 4 | `pex38` | Plansy | 3 | Privacy review: consent, affinity, reasons, deletion, fixtures | `.review/pex-privacy-r1.md` | pex34 | review | mac | No blocker or major left open; questions for the advocate listed | 0.2 | queued |
| 131.39 | 4 | `pex39` | Plansy | 3 | Data-rules review of every collector, with a test that tries each refused host | `.review/pex-data-rules-r1.md`, `services/discovery/tests/test_refused_hosts.py` | pex19, pex25 | security-review | server | The test passes; the takedown drill removes an item from Explore, search and Ask | 0.3 | queued |
| 135.032 | 4 | `pbp32` | Plansy | 3 | Trending guards from the review that the fix round does not cover: a least number of different people (from settings), a 3-hour grace before an item is ended, the ten-times-jump hold, its own feed name in tracking. First check what `pltrend-fix1` already did and skip that | `packages/ranking/src/trending.ts`, `trendingJob.ts`, tests | `pltrend` merged | build | server | One person alone cannot put an item on a list; an item off the list for 2 hours stays published; a ten-times jump waits for a person | 0.4 | gated: `pltrend-fix1` |
| 135.033 | 4 | `pbp33` | Plansy | 3 | Trending windows: the job writes Now, Tonight and Weekend lists on the shared windows; one publish covers all three | a migration, `packages/ranking/src/trendingJob.ts`, tests | pbp32, pex30 | build | server | Fixed clock, Friday 16:00: tonight's 20:00 event is in Tonight and Weekend; next Wednesday's is in neither; a place closed tonight is not in Tonight | 0.5 | queued |
| 135.034 | 4 | `pbp34` | Plansy | 3 | The booking signal and the "booked out" fact, with source, purge and opt-out | a migration, `packages/ranking/src/bookedOut.ts`, tests | pbp33, the booking agent merged, pbp05 | build-plus | server | Two "full" declines from two organisers for Friday make it true for 7 days; one does not; a sold-out ticket page does; a purge or opt-out removes it | 0.5 | gated: `p10b29` merge; decision 24 |
| 135.035 | 4 | `pbp35` | Plansy | 3 | Area lists in the job, and the city from the request, not from code. The screens' side of this is in `pbp55` (phone) and `pbp57` (web), which own the Explore folders | `packages/ranking/src/trendingJob.ts`, tests | pbp33 | build | server | An area with 5 items returns its own list; with 4 the city list returns and says so; the job has no city name in code | 0.3 | queued |
| 135.036 | 4 | `pbp36` | Plansy | 3 | Friend counts for a list of items: saves and going, only friends who share, only with the person's consent, never a name unless that friend allows it. High risk (privacy) | a migration, `packages/ranking/src/friendCounts.ts`, tests | pex31 | build-plus | server | Consent off gives no friend fact; a friend with sharing off is not counted; fewer than 2 gives nothing; deleting an account removes its part; no real people in fixtures | 0.6 | queued |
| 135.037 | 4 | `pbp37` | Plansy | 3 | Trend reasons: the codes, sentences, rounding down, order, at most 2 on a card, the full list for the sheet | `packages/ranking/src/trendWhy.ts`, `test/trendWhy.test.ts` | pex34, pbp34, pbp36 | build | mac | 40 table cases pass; a property test proves every printed number is a stored count rounded down; the social reason cannot be built without an official-API row | 0.4 | queued |
| 135.038 | 4 | `pbp38` | Plansy | 3 | The trending contract and routes: `GET /trending` takes a window and an area and returns reasons; `GET /explore` items carry their trending rank | `packages/contracts/src/trending.ts`, `explore.ts`, the trending route `apps/api/src/modules/places/trending.ts`, tests | pex35, pbp37 | build | server | Contract tests pass; a signed-out call gets no friend reason; an empty window returns an empty list, not an error | 0.4 | queued |
| 135.039 | 4 | `pbp39` | Plansy | 3 | Social into buzz, on made-up posts only: stored official-API posts by other business accounts become buzz mentions, with self, paid and suspect marks. Off until Meta approves. The Trending buzz weight is read from settings. No real call | `services/discovery/src/discovery/buzz_social.py`, tests; one settings read in `packages/ranking/src/trending.ts` | pex15, pbp32 | build | server | Made-up posts write one mention per account per day; a venue's own post is marked self; a personal account is refused; with the switch off nothing is written (spy) | 0.4 | queued (decision 21) |
| 135.040 | 4 | `pbp40` | Plansy | 3 | Review the trending wave: correctness, privacy of friend counts, and a hand recount of every number on 20 fixture cards | `.review/pbp-trending-r1.md` | pbp38, pbp39 | review | server | No blocker or major left open; the recount matches 20 of 20 | 0.3 | queued |
| 135.041 | 4 | `pbp41` | Plansy | 3 | Good-for schema: the tag levels per item, evidence rows, reports, the 4 new tags, settings, row-level rules, purge and takedown hooks. High risk | a migration, `supabase/tests/pbp_good_for_test.sql` | pbp13 | build-plus | server | pgTAP: the public reads shown rows only; evidence reads as counts and links, never a voice; a purge of a source removes its evidence; older tests pass | 0.6 | queued |
| 135.042 | 4 | `pbp42` | Plansy | 3 | Evidence from our own data, nightly: Take picks, what groups did (3 crews at least), hours, price, our event history | a migration, `packages/ranking/src/goodForOwn.ts`, tests | pbp41 | build | server | 6 people picking "Good for dates" give 6 rows; open till 03:00 on Friday gives a late-night fact; parties of 8 from 3 crews count and from 2 do not | 0.5 | queued |
| 135.043 | 4 | `pbp43` | Plansy | 3 | Evidence from open map data and from the team-checked seed, with credit | `services/ingest/tonightly_ingest/goodfor_facts.py`, one command in `cli.py`, tests | pbp41, pbp16, pbp23 | build | server | The saved Nairobi extract gives outdoor and families facts with the map credit; 150 seed rows load as "checked" with their links; a second run changes nothing | 0.4 | queued (waits for `pbp16`, held on decision 4) |
| 135.044 | 4 | `pbp44` | Plansy | 3 | The rules reader: the word list with negation, three languages, over Take text | `services/discovery/src/discovery/goodfor/rules.py`, tests | pbp15 | build | mac | On the 300 labelled texts 9 in 10 of its "for" marks are right and it finds 6 in 10 of the true ones; a planted instruction changes nothing; no network call | 0.4 | queued |
| 135.045 | 4 | `pbp45` | Plansy | 3 | The model reader: a nightly batch through the own-server provider of `pex16`; a fixed output shape; a nightly cap and a time limit; off by default. The model is not installed by this row | `services/discovery/src/discovery/goodfor/model.py`, `budget.py` (one cap), tests with a fake endpoint | pbp44, pex16 | build | mac | Against the fake endpoint 300 texts come back shape-valid; a planted instruction gives valid output and no action; a bad shape is dropped and counted | 0.4 | queued |
| 135.046 | 4 | `pbp46` | Plansy | 3 | Confidence and levels: a nightly refresh and one for a single item; family caps, evidence against, age, the level rules of section 4b | a migration, `packages/ranking/src/goodFor.ts`, tests | pbp42 | build | server | 25 table cases: one loud family cannot reach Strong; 8 Take picks alone can; a quarter against blocks Strong; venue-only is never a chip; an 18+ place is never "families" | 0.5 | queued |
| 135.047 | 4 | `pbp47` | Plansy | 3 | Outside-text evidence, on made-up posts and pages only: stored official-API captions and allowed press pages become tag, link and date, never the words. Google-sourced rows are refused. Off until Meta approves. No real call | `services/discovery/src/discovery/goodfor/outside.py`, tests | pbp44 | build | server | A made-up caption "birthday dinner at…" gives one birthdays row with its link; no caption text is in any table (test); a Google-sourced row is refused | 0.4 | queued |
| 135.048 | 4 | `pbp48` | Plansy | 3 | Good-for on events: category, start time, price, age limit, the organiser's words, and the venue's tags at half weight | a migration, `packages/ranking/src/goodForEvents.ts`, tests | pbp46 | build | server | A 22:30 gig is late night and live music; a free day market at a garden venue is cheap, outdoor and families; an 18+ event is never families | 0.4 | queued |
| 135.049 | 4 | `pbp49` | Plansy | 3 | Filter and search: `ranking.explore()` and search take good-for tags and "include likely"; occasion collections read confidence. High risk | a migration, `packages/ranking/src/explore.ts` (filter part), tests | pbp46, pex30 | build-plus | server | "Date night, tonight" returns only Strong, Fact or Checked items; "include likely" adds the Likely ones after them; older ranking tests pass | 0.6 | queued |
| 135.050 | 4 | `pbp50` | Plansy | 3 | The good-for API: up to 3 tags on place and event cards; the evidence route; the "Not right" route with a rate limit | `packages/contracts/src/goodfor.ts`, `apps/api/src/modules/goodfor/`, tests | pbp49 | build | server | Contract tests pass; evidence returns counts and links per family; a hidden tag is never returned; a second report from the same person changes nothing | 0.4 | queued |
| 135.051 | 4 | `pbp51` | Plansy | 3 | The admin good-for queue: waiting chips, conflicts, reports; confirm, reject, hold; the weekly sample of 50 and precision per family | `apps/admin/app/(console)/goodfor/`, tests | pbp50 | build | server | A waiting chip on a top-200 place does not show until confirmed; a reject hides it and writes one audit row; the sample page shows 50 and a precision figure | 0.5 | queued |
| 135.052 | 4 | `pbp52` | Plansy | 3 | The fix loop: 3 trusted reports hide a chip within the hour; the venue's dispute; a reject holds for 90 days unless the evidence doubles; a family under 85% is switched off | a migration, `apps/api/src/modules/goodfor/` (reports part), tests | pbp51 | build | server | Each rule has a fixed-clock test; a purge then a recompute removes a chip that fell under the bar; a venue cannot remove evidence | 0.4 | queued |
| 135.053 | 4 | `pbp53` | Plansy | 3 | Review the good-for wave: correctness, data rules (no Google, no caption text, purge), privacy of behaviour evidence, planted text | `.review/pbp-goodfor-r1.md` | pbp47, pbp48, pbp52 | review | server | No blocker or major left open; each finding has a test | 0.3 | queued |

### Wave 4: Tilly, screens, the hand-off and the cost ladder

Explore and Tilly become one. The UI lane's `pui` rows run beside these (see the note under the tables).

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.40 | 4 | `pex40` | Plansy | 4 | Explore kit parts for both kits: time switch, kind chips, why line, why sheet, source line | `packages/ui-native/src/explore/`, `packages/ui-web/src/explore/` | pex02 | build | mac | A story and a test per state, light and dark | 0.4 | built, check done: `oracle/pex40`. Waits for merge |
| 131.41 | 4 | `pex41` | Plansy | 4 | Explore on the phone: the Ask Tilly bar, the time switch, kinds, list or map on `GET /explore`, honest empty states | `apps/mobile/src/features/explore/` | pex35, pex40, `pltrend` merged | build-plus | mac | Each window loads; an empty window says so and offers Ask; checked at phone size, light and dark | 0.6 | gated: `pltrend-fix1` |
| 131.42 | 4 | `pex42` | Plansy | 4 | Explore on the web: the same; the events page reads the shared windows | `apps/web/app/(consumer)/explore/`, `events/` | pex35, pex40, `pltrend` merged | build-plus | mac | Page tests as `pex41`; the web's own "tonight" range is gone | 0.6 | gated: `pltrend-fix1` |
| 131.43 | 4 | `pex43` | Plansy | 4 | Ask on the web calls Tilly | `apps/web/app/(consumer)/ask/` | pex42 | build | mac | The page shows Tilly's cards with sources; the page's own search is removed | 0.4 | queued |
| 131.44 | 4 | `pex44` | Plansy | 4 | Tilly on the Explore request: `find_things`; the rules reader learns day, night, "with kids", outdoors, free; city time | `services/agents/src/finder/`, `apps/api/src/modules/ask/catalog.ts`, a new eval suite | pex35 | build-plus | server | 80 new Asks get the right window and kind 9 times in 10 by rules alone; the older eval cases pass | 0.6 | queued |
| 131.45 | 4 | `pex45` | Plansy | 4 | Fresh pull: re-read the stored source pages of up to 4 results with our polite reader. No key, no model | `services/agents/src/live/fresh-pull.ts`, tests | pex44 | build | mac | A stored event whose page now says cancelled leaves the answer; social hosts are never called (spy) | 0.4 | queued |
| 131.455 | 4 | `pex45b` | Plansy | 4 | Fresh pull wiring (doc 20 part 7): the re-check table and its purge, the `tilly.reader` setting read from `app_config`, one recheck row per page read, the `pages` cost booked before each read, the `agent_tool_calls` log, and the hook into Tilly's finder and the agents entry point. One `FreshPull` instance lives with the API, so the 6-hour cache works | `supabase/migrations/20261207123000_pex_08_item_rechecks.sql` (table `item_rechecks`, purge path), `services/agents/src/live/fresh-pull.ts` (setting and log wiring), `services/agents/src/finder/explore.ts` (call `check_fresh`), `services/agents/src/index.ts` (one shared `FreshPull`), tests | pex45 | build | server | The setting is read from `app_config`; one `item_rechecks` row per page read; pages cost booked before the read; a purge test; one `FreshPull` instance lives with the API | 0.4 | queued |
| 131.46 | 4 | `pex46` | Plansy | 4 | Open knowledge look-up for thin answers and for cities we have not loaded | `services/agents/src/live/open-knowledge.ts`, tests with saved replies | pex01 merged, pex45 | build | mac | At most 1 request a second per service; nothing is marked Verified | 0.4 | queued |
| 131.47 | 4 | `pex47` | Plansy | 4 | Your link, screenshot or poster in Ask: a normal page is read politely; a social link is shown, never fetched | `services/agents/src/live/shared-link.ts`, `apps/api/src/modules/ask/reader.ts`, tests | pex46 | build | mac | A social link causes no call to that site (spy); private addresses and login redirects are refused | 0.4 | queued |
| 131.48 | 4 | `pex48` | Plansy | 4 | Share to Plansy on the phone | `apps/mobile/src/features/ask/`, `apps/mobile/app.json` (share target only) | pex47 | build | mac | A shared link lands in Ask in the test app | 0.4 | queued |
| 131.49 | 4 | `pex49` | Plansy | 4 | Gap loop: Asks we could not answer become a nightly gap list | `apps/api/src/modules/ask/` (gap export), a Gaps tab in admin | pex47, pbp76, pbp88, pbp89 (they change files in the same folder) | build | server | 10 unanswered fixture Asks appear grouped; no typed words are shown | 0.4 | queued |
| 131.50 | 4 | `pex50` | Plansy | 4 | Official social for Tilly, on made-up posts: `social_recent` reads posts already stored. Off until Meta approves. No real call | `services/agents/src/live/social-recent.ts`, tests | pex44 | build | mac | A stored post about tonight appears as "Found on Instagram" with its link; with the switch off no call is made | 0.4 | queued (its blocker, `plsocial`, is merged) |
| 131.51 | 4 | `pex51` | Plansy | 4 | Security review of Tilly's live paths | `.review/pex-tilly-sec-r1.md` | pex47 | security-review | mac | No blocker or major left open; each finding has a test | 0.3 | queued |
| 131.52 | 4 | `pex52` | Plansy | 4 | Review the screens against prototype v2 | `.review/pex-ui-r1.md` | pex41, pex42, pex43 | review | mac | 9 out of 10 on the kit's bar | 0.2 | queued |
| 135.054 | 4 | `pbp54` | Plansy | 4 | Kit parts, both kits, on the v2 look: the trend pill and line, the window switch, the ranked row, the good-for picker sheet, the two "why" sheets, the one-tag rule as a helper. (The chip row and buzz parts are `pui04`) | `packages/ui-native/src/v2/trend.tsx`, `goodForSheets.tsx`; the same in `packages/ui-web/src/v2/`; stories, tests | pbp13, pex40 merged, `pui04` | build | mac | A story and a test per state in section 4c, light and dark; the helper never returns two pills; taps meet the kit's minimum size | 0.5 | queued |
| 135.055 | 4 | `pbp55` | Plansy | 4 | Phone: Explore's Trending tab with the three windows and the Events and Places switch; the Today shelf title by the clock; the "Why it's trending" sheet. The city and area come from the request | `apps/mobile/src/features/explore/` (trending files), `apps/mobile/src/features/tonight/` (shelf title) | pbp38, pbp54, pex41 | build-plus | mac | Each window loads from fixtures; thin and empty say what section 4c says; the sheet shows each count with its source; no phone trending screen has "Nairobi" in code; phone size, light and dark | 0.6 | queued |
| 135.056 | 4 | `pbp56` | Plansy | 4 | Phone: the good-for picker, the Filters section, the block on place and event pages, the "Why good for" sheet with "Not right" | `apps/mobile/src/features/explore/components/`, `place/`, `event/` (good-for parts) | pbp50, pbp54, pbp55, `pui07` | build-plus | mac | Picking "Date night" changes list and map; no match shows the line with both buttons; "Not right" sends once and greys the chip | 0.6 | queued |
| 135.057 | 4 | `pbp57` | Plansy | 4 | Web: trending and good-for on `/explore`, place and event pages, at 1440 and at phone width | `apps/web/app/(consumer)/explore/`, `places/`, `events/` (trending and good-for parts) | pbp50, pbp54, pex42 | build-plus | mac | Page tests as `pbp55` and `pbp56`; signed out shows no friend reason; no web trending page has "Nairobi" in code | 0.6 | queued |
| 135.058 | 4 | `pbp58` | Plansy | 4 | "What was it good for?" on the Take, phone and web: one row of chips, one tap, can be skipped | `apps/mobile/src/features/takes/`, `apps/web/app/(consumer)/takes/` (the chip row) | pbp41, pbp54 | build | mac | A tap adds the tag to the Take; a skip posts the Take unchanged; the row never blocks "Post take" | 0.3 | queued |
| 135.059 | 4 | `pbp59` | Plansy | 4 | The request in a link: one coder that turns an Explore request into a link and back, for the app and the web | `packages/contracts/src/explore-link.ts`, tests | pex35 | build | mac | 30 round-trip cases pass; a broken link opens plain Explore; no personal value can be put in a link (test) | 0.3 | queued |
| 135.060 | 4 | `pbp60` | Plansy | 4 | Explore and Tilly hand over to each other on the phone: the Ask bar sends Explore's request; Tilly's answer has "See all in Explore"; an empty window offers Ask with the window filled in | `apps/mobile/src/features/explore/` (hand-over), `apps/mobile/src/features/ask/` (hand-over) | pex41, pex48, pbp59, pbp56 | build | mac | An Ask from "Tonight, Westlands" reaches the Ask route with that window and area; "See all in Explore" opens that request | 0.4 | queued |
| 135.061 | 4 | `pbp61` | Plansy | 4 | The same hand-over on the web; the address bar holds the request | `apps/web/app/(consumer)/explore/` (hand-over), `ask/` (hand-over) | pex42, pex43, pbp59, pbp57 | build | mac | Page tests as `pbp60`; a copied link opens the same view | 0.4 | queued |
| 135.062 | 4 | `pbp62` | Plansy | 4 | A plan made from an Ask keeps everything: date, window, area, budget a head, head count, and the cards as pitches with sources and trust labels | `apps/api/src/modules/plans/` (make-from-request part), `packages/contracts/src/plans.ts` (one input type), tests | pex44 | build | server | An Ask for "tonight, Westlands, 4 people, 2,000 each" gives a plan with those five fields and 3 pitches with sources; an ended card cannot be pitched; older plan tests pass | 0.5 | queued |
| 135.063 | 4 | `pbp63` | Plansy | 4 | A plan from one item, for all three kinds (the API behind "Plan this"; the sheet is `pui18`). An event's date and time are fixed in the plan | `apps/api/src/modules/plans/` (make-from-item part), tests | pbp62 | build | server | A plan from a place, an event and a thing to do each has the item as first pitch; a plan from an event cannot change its date | 0.4 | queued |
| 135.064 | 4 | `pbp64` | Plansy | 4 | Tilly's picks inside a plan come from the Explore request, with the group's hard limits | `services/agents/src/suggest/agent.ts`, `apps/api/src/modules/pitches/` (candidates part), tests | pex44 | build | server | For a fixture plan the 3 picks are all in the Explore reply for the same request; none is ended; nobody's private limit is shown | 0.5 | queued |
| 135.065 | 4 | `pbp65` | Plansy | 4 | Re-plan from the same request: when a pick is cancelled, sold out or declined, Tilly puts 3 replacements in the plan, freshly checked. Each member is told once | `services/agents/src/plan/manager.ts` (re-plan part), `apps/api/src/modules/plans/` (re-plan part), tests | pbp62, pbp63, pbp64, pex45, pbp85 | build | server | A cancelled fixture event gives one message per member and 3 replacements inside the first window, area and budget; a second cancel signal sends nothing more | 0.5 | queued |
| 135.066 | 4 | `pbp66` | Plansy | 4 | Tilly reads occasions: the rules reader maps occasion and party size to good-for tags and a trending preference; `find_things` passes them | `services/agents/src/finder/rules.ts`, `query.ts`, a new eval set | pex44, pbp49, pbp78 | build | server | 60 new Asks in English, Swahili and Sheng get the right tags 9 times in 10 by rules alone; every older eval case passes | 0.5 | queued |
| 135.067 | 4 | `pbp67` | Plansy | 4 | Tilly answers with them: the order of section 4d; reasons on each card from code; the intro built from the cards; the "may suit" and "not confirmed yet" wording | `services/agents/src/finder/answer.ts`, `format.ts`, tests | pbp66, pbp37, pbp73 | build | server | "Birthday for 8 tonight" on fixtures returns 3 cards that pass the hard limits with good-for and trend reasons; every fact in the intro is on a card | 0.5 | queued |
| 135.068 | 4 | `pbp68` | Plansy | 4 | The hand-off: the contract of section 3c, a route that writes it on the server, the 30-minute end, the alternates. High risk | `packages/contracts/src/handoff.ts`, `apps/api/src/modules/handoffs/`, a migration, tests | pbp67 | build-plus | server | Contract tests pass; a client cannot supply or change reasons; an expired or foreign hand-off is refused; a friend or taste reason is never stored in it | 0.6 | queued |
| 135.069 | 4 | `pbp69` | Plansy | 4 | The booking agent takes the hand-off: a draft from it; the booking rules re-run on fresh facts; the reasons kept with the booking; the approval gate untouched. High risk | `apps/api/src/modules/bookings/` (draft from hand-off), a migration, tests | pbp68, the booking agent merged | build-plus | server | A hand-off gives a draft with the same reasons; no message leaves without a spent approval (the gate's own tests pass); a place now closed tonight stops the draft and says so | 0.6 | gated: `p10b29` merge |
| 135.070 | 4 | `pbp70` | Plansy | 4 | Wire the hand-off into the booking screens of `pui19` and `pui22`: "Book a table for 8" on Tilly's card; "Why this place" on Booking details, Booked and It's on; the alternates after a decline | `apps/mobile/src/features/ask/` (card button), `apps/mobile/src/features/plan/booking/` (reasons row), the same on web: `apps/web/app/(consumer)/ask/` (card button), `apps/web/app/(consumer)/plans/` (reasons row) | pbp69, pbp54, pbp60, pbp61, `pui19`, `pui22` | build | mac | One tap opens Booking details filled in; the Booked pass shows the card's reasons word for word with "when you picked it"; a decline offers the alternates, each needing its own tap | 0.5 | queued |
| 135.071 | 4 | `pbp71` | Plansy | 4 | The hand-off proved end to end on the fake venues: Ask, hand-off, approve, venue says yes; and Ask, decline, alternate | `tests/e2e/` (two flows), `tests/fakes/` (two venue scripts) | pbp70 | build | server | Both flows pass; the reasons on the card, the draft and the pass are equal by code and by text; a confirmed booking of 8 writes a booking signal | 0.5 | queued |
| 135.072 | 4 | `pbp72` | Plansy | 4 | Security and privacy review of the hand-off: reasons cannot be forged; nothing personal reaches a shared screen or the venue; planted text in a Take cannot reach a booking message | `.review/pbp-handoff-sec-r1.md` | pbp71 | security-review | server | No blocker or major left open; each finding has a test | 0.3 | queued |
| 135.073 | 4 | `pbp73` | Plansy | 4 | Record which rung answered each Ask (rules, parse cache, answer cache, model, live web) on the run, with no typed words | `services/agents/src/finder/answer.ts` (run meta), `apps/api/src/modules/ask/store.ts`, tests | pex44 | build | server | 100 fixture Asks give a count per rung in `agent_runs`; a test proves no request text is stored | 0.3 | queued |
| 135.074 | 4 | `pbp74` | Plansy | 4 | Rules first: in the finder's understand step try the rules when they are sure, then the parse cache, then the model, then the rules as fallback. "Sure" is one function | `services/agents/src/finder/router.ts` (understand step), `finder/rules.ts`, tests | pbp09, pex44 | build | server | On the eval set 70% or more of Asks make no model call; routing is within 1 point of model-first; the hard-limit suites stay at 0 | 0.5 | queued (decision 41) |
| 135.075 | 4 | `pbp75` | Plansy | 4 | Caches that last: check what `answer_cache` already holds; put the parse cache and the answer cache behind one port with a database store; a takedown clears answers that cite the source | `services/agents/src/finder/cache.ts`, `apps/api/src/modules/ask/store.ts`, a migration if needed, tests | pbp74, pbp73 | build | server | A second API copy gets a hit on the first copy's answer; the hit survives a restart; a takedown removes the cached answer | 0.5 | queued |
| 135.076 | 4 | `pbp76` | Plansy | 4 | Nightly warm-up: answer the 500 commonest Ask keys (intent, area, window, budget band) from the store and fill the cache; again on Thursday and Friday afternoon | `apps/api/src/modules/ask/warm.ts`, a job entry, tests | pbp73, pbp75 | build | server | A fixture run fills 500 keys with no model or network call (spy); a warmed Ask answers from the cache; the job stops inside 5 minutes | 0.4 | queued |
| 135.077 | 4 | `pbp77` | Plansy | 4 | Night gap fill: answer the top of the gap list at night with the free steps (store, fresh pull, open knowledge). Finds go to the queue. A search is used only when an allowance exists | `services/agents/src/live/night-gaps.ts`, tests | pex49, pbp76 | build | mac | 10 fixture gaps give queued finds with sources; with zero spend on no priced call is made (spy) | 0.4 | queued |
| 135.078 | 4 | `pbp78` | Plansy | 4 | Fact questions with no model: "open now?", "parking?", "dress code?", "how much?" map by rules to a field and answer from a template with source and date; an empty field says "not confirmed" and joins the gap list | `services/agents/src/finder/facts.ts`, `finder/rules.ts` (question words), tests | pbp74, pbp11 | build | mac | On the 100-question set 9 in 10 are answered by rules; no answer states a fact that is not on the record | 0.4 | queued |
| 135.079 | 4 | `pbp79` | Plansy | 4 | Poster ladder on the server, with a 60-poster made-up set (each as image and as text): rules for date, time, price and venue first; the text model next; an image model last, only when a must-have field is missing | `services/agents/src/live/poster.ts`, `services/agents/eval/bakeoff/sets/posters.ts`, tests | pex47 | build | mac | On the set half the posters or more need no model; no more than 1 in 5 reach the image step; a poster with no date or venue never publishes | 0.5 | queued |
| 135.080 | 4 | `pbp80` | Plansy | 4 | Text recognition on the phone: when a free on-device module is present, read the poster's text there and send it with the image; without it, send the image alone | `apps/mobile/src/features/ask/` (poster path) | pex48, pbp04, pbp70 | build | mac | With a fake module the upload carries the text; without it the image goes alone; no paid service is called | 0.3 | queued (decision 44) |
| 135.081 | 4 | `pbp81` | Plansy | 4 | Wider reply rules: yes, no, full, another time and deposit patterns in Swahili and Sheng, drawn from the 300-reply set. YES by rules is a closed list | `services/agents/src/booking/reply.ts` (rules only), tests | pbp17, the booking agent merged | build | mac | On the 300 replies rules read 6 in 10 or more with 0 false "confirmed"; every earlier reply test passes | 0.5 | gated: `p10b29` merge |
| 135.082 | 4 | `pbp82` | Plansy | 4 | One map of task to tier, from settings: each model call names its task and takes its tier, output limit and retries from the map. Hot-path tasks get one try | `services/agents/src/model/tasks.ts`, one line at each of the five call sites: `services/agents/src/booking/reply.ts`, `finder/classify.ts`, `finder/extract.ts`, `plan/manager.ts`, `review/helper.ts`, tests | pbp08, pbp74, pbp81, pbp91, the booking agent merged | build | mac | Changing a tier in settings changes the call in a test with no code change; a failed hot-path call is not retried | 0.4 | gated: `p10b29` merge, then `pbp81` and `pbp91` (same file) |
| 135.083 | 4 | `pbp83` | Plansy | 4 | Prompt diet: fixed text first and changing text last in every prompt; a token budget per task held by a test; pages trimmed to main text | `services/agents/src/finder/classify.ts`, `finder/extract.ts`, `booking/reply.ts` (prompt text), tests | pbp82, pbp91 | build | mac | A parse is at most 450 tokens in; a page 2,500; a reply 500; the recorded-answer suites still pass | 0.4 | queued |
| 135.084 | 4 | `pbp84` | Plansy | 4 | Messages from templates only: the booking request, follow-up, reminder, invite and summary texts come from templates with slots, in English and Swahili | `services/agents/src/booking/` and `services/agents/src/plan/` (message text only), tests | the booking agent merged, pbp83 | build | mac | The 40 scripted bookings send only template text; the cost map shows no model task on the write path | 0.4 | gated: `p10b29` merge |
| 135.085 | 4 | `pbp85` | Plansy | 4 | Booking and plan-manager model calls go through the caps. On refusal: rules, then the human desk. A booking is never dropped | `services/agents/src/booking/agent.ts` (reply step), `services/agents/src/plan/manager.ts`, tests | the booking agent merged, pbp82, pbp84 | build | server | With the breaker tripped an unclear reply goes to the desk and no model is called; the spend shows in `budget_days` | 0.4 | gated: `p10b29` merge |
| 135.086 | 4 | `pbp86` | Plansy | 4 | The kill switch: one setting (full, no live search, rules only), read on each request and held for 30 seconds; one button for the founder role on the Cost page; each change is logged | `apps/api/src/modules/ask/runtime.ts`, `apps/admin/app/(console)/cost/`, a migration for the setting, tests | pbp74 | build | server | After a flip to rules only the next Ask makes no model or search call inside 30 seconds (spy); bookings still run on rules and the desk; the change is in the audit log | 0.5 | queued |
| 135.087 | 4 | `pbp87` | Plansy | 4 | The cost meter, part 2: cost per active user over 30 days, share of Asks per rung, cache hit rates, cost per kind of request, the month's forecast, top 20 spenders by id | `apps/admin/app/(console)/cost/`, `apps/admin/src/server/data.ts`, tests | pbp73, pbp86 | build | server | The page shows the six figures from fixture data; no name, number or request text appears; only staff with the cost role can open it | 0.5 | queued |
| 135.088 | 4 | `pbp88` | Plansy | 4 | Caps from settings, per stage; the "limit reached" lines give the reset time | `services/agents/src/finder/limits.ts`, `apps/api/src/modules/ask/runtime.ts`, tests | pbp86 | build | server | Changing the month cap in settings changes when a test user is stopped; the default equals today's values until decision 43 is answered | 0.3 | queued |
| 135.089 | 4 | `pbp89` | Plansy | 4 | Allowance guard: a counted free allowance per provider. At 90% the service falls back instead of billing. With zero spend on, a priced call is refused in code | `services/agents/src/live/allowance.ts`, `apps/api/src/modules/ask/store.ts`, tests | pbp86, pbp75 | build | server | The 901st of 1,000 searches is refused in a test and the Ask answers from the store; with zero spend on a priced call throws before any request leaves | 0.4 | queued |
| 135.090 | 4 | `pbp90` | Plansy | 4 | The rung check: a script that compares the cheaper rung with the dearer one on each eval set of section 6c and says pass or fail | `services/agents/eval/suites/rung-parity.ts`, tests | pbp74, pbp78 | build | mac | The report has a line per kind with both scores and the verdict; a planted fault in the rules makes it fail; it runs on recorded answers at $0 | 0.4 | queued |
| 135.091 | 4 | `pbp91` | Plansy | 4 | Money and booking checks in code: an amount, till or time from a model must appear digit for digit in the venue's words or the reply becomes "unclear"; a payment request to a personal number goes to a person | `services/agents/src/booking/reply.ts` (the check after the read), tests | pbp81 | build | mac | The trap cases all end "unclear" or at the desk; 0 false "confirmed" on the 300 | 0.4 | queued |
| 135.092 | 4 | `pbp92` | Plansy | 4 | Review the ladder and the guards: can a person, a page or a venue reply make spend pass a cap; the switch; retries; the caches after a takedown; the pass marks | `.review/pbp-cost-r1.md` | pbp85, pbp89, pbp90, pbp91 | security-review | mac | No blocker or major left open; each finding has a test | 0.3 | queued |

### Wave 5: the habit loop, the journey tests and proof

What brings people back, measured, with the tricks kept out.

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.60 | 4 | `pex60` | Plansy | 5 | Admin: the "Same event?" view and the source health board | `apps/admin/app/(console)/queue/`, `sources/` | pex12, pex17, pex49 | build | server | A queued pair shows both sources side by side with merge, keep apart, undo | 0.4 | queued |
| 131.61 | 4 | `pex61` | Plansy | 5 | The coverage tool: compare a hand-made list of one Nairobi weekend with the hub and print the scorecard. A made-up sample list only | `ops/coverage/README.md`, `ops/tools/coverage.py`, the sample list at `ops/tools/tests/fixtures/coverage-sample.csv` (inside a tests folder, which `validate` skips), tests | none (reads a file, not the database) | build | mac | On the sample it prints share covered, hours to live and wrong items per 100; the README tells a person how to make the real list | 0.3 | READY |
| 131.62 | 4 | `pex62` | Plansy | 5 | Second-city dry run on the server, data only | hand-over only | pex25, pex30, pex10 | build | server | Counts of places, things to do and feeds found for Mombasa; nothing is published | 0.3 | queued |
| 131.63 | 4 | `pex63` | Plansy | 5 | Bring the docs in line with what was built | `docs/product/05`, `11`, `16`, `17`; `STATUS.md` | pex52 | scribe | mac | Each doc matches what was built | 0.2 | queued |
| 135.093 | 4 | `pbp93` | Plansy | 5 | "Tell me when one shows up": a watch holds the parsed request only, lives 30 days, 5 a person at most. One alert on the first match, inside the caps. High risk | a migration, `supabase/tests/pbp_ask_watch_test.sql`, `apps/api/src/modules/ask/` (watch part), tests | pex44, pex49 | build-plus | server | pgTAP: a person reads only their own watches; no typed words are stored; account deletion removes them. First match alerts once; day 31 ends the watch; the sixth is refused | 0.6 | queued (decision 35) |
| 135.094 | 4 | `pbp94` | Plansy | 5 | Thursday ideas come from the Explore request: the weekend window, the crew's usual areas and budget, taste only from members who said yes. The alert opens a new plan with the 3 ideas | `services/notify/src/producers/thursday-nudge.ts`, `producers.ts` (ideas part), tests | pex30, pex32, pbp62 | build | server | The 3 ideas equal the top 3 of the Explore reply for that crew's weekend; a member without consent changes nothing; one alert a week at most | 0.5 | queued |
| 135.095 | 4 | `pbp95` | Plansy | 5 | After the night feeds the next one: "Did you go?" yes leads to a one-tap rating; the visit shows in friends' Seen where sharing allows; each Seen card has Save and "Plan this" | `apps/mobile/src/features/seen/`, `apps/api/src/modules/seen/` (card actions), tests | pex32, pbp63 | build | server | A fixture visit appears for a friend and not for a non-friend or when sharing is off; Save and "Plan this" work from the card | 0.5 | queued |
| 135.096 | 4 | `pbp96` | Plansy | 5 | New tracking events: Explore viewed (window), why opened, not for me, trending and good-for taps, hand-off made, plan shared, alert muted, watch made, experiment shown. A map from alert names to tracked names, with a test | `packages/analytics/src/plan.ts`, `contract.ts`, tests | pbp13, pbp14 | build | mac | The contract tests pass; every alert type maps to a tracked name; no event carries typed words or a precise location | 0.4 | queued |
| 135.097 | 4 | `pbp97` | Plansy | 5 | Measures in the warehouse and on the scorecard: D1, plans per active user per week, share rate, time to first plan, Ask to plan rate, Explore sessions that end in an action, mute rate | `services/warehouse/tonightly_warehouse/funnel.py`, `scorecard.py`, tests | pbp96 | build | server | On a made-up event log with hand-worked answers each measure matches; people who declined analytics are not counted | 0.5 | queued |
| 135.098 | 4 | `pbp98` | Plansy | 5 | One-tap mute: "Mute this kind" on every alert and on its row in Activity; "Turn off all ideas" in one tap in settings; an undo line | `services/notify/src/api.ts`, `channels/expo.ts` (actions), `apps/mobile/src/features/activity/`, tests | pbp96 | build | server | A mute tap switches the type off with no further screen; the next alert of that type is held back; settings shows it and can undo it | 0.4 | queued. Must be in before the beta |
| 135.099 | 4 | `pbp99` | Plansy | 5 | Automatic quietening: 3 alerts of one type left unopened pause that type for 28 days, with a line in the app; win-back stops after 2; the weekly cap is read from settings | a migration, `services/notify/src/policy.ts`, `config.ts`, tests | pbp98 | build | server | The third unopened alert sets the pause and the fourth is held back; plan messages are never paused; the cap follows the setting | 0.4 | queued (decisions 31, 39). Must be in before the beta |
| 135.100 | 4 | `pbp100` | Plansy | 5 | The taste-match alert: one new verified event a week that fits what a person saved or went to, only with the personalisation consent; the alert says why. Off by default | `services/notify/src/producers/taste-match.ts`, one row in `services/notify/src/catalogue.ts`, one template in `services/notify/src/templates.ts`, tests | pex32, pbp99 | build | server | A person with 3 saved live-music items gets one alert with the reason; none without consent, in quiet hours or over the caps; with the switch off nothing is queued | 0.4 | queued (decision 34) |
| 135.101 | 4 | `pbp101` | Plansy | 5 | The Sunday recap card: from Sunday 10:00 the Today tab shows what friends did this weekend. In the app only. Nothing when there is nothing | `apps/api/src/modules/seen/` (recap route), `apps/mobile/src/features/tonight/` (card), tests | pbp95, pbp55 | build | server | The count holds only friends who allow sharing; zero shows no card; it is gone on Monday; no push is sent | 0.4 | queued (decision 33) |
| 135.102 | 4 | `pbp102` | Plansy | 5 | Trending and good-for inside alerts, push only: in the Thursday ideas; "a thing you saved is moving"; "your Take counted". Each type has its switch | `services/notify/src/catalogue.ts`, `templates.ts`, `producers/trending.ts`, tests | pbp38, pbp50, pbp99, pbp100 | build | server | Every number in a template comes from a stored row (test); the daily and weekly caps hold; each type can be switched off | 0.4 | queued |
| 135.103 | 4 | `pbp103` | Plansy | 5 | The experiment switchboard: a setting per experiment with on, arms, share and end date; a stable arm per person; one "shown" event a day; one group in ten sees none; people who declined analytics get the default | `packages/core/src/experiments.ts`, `apps/api/src/modules/system/` (experiments route), tests | pbp96 | build | server | The same person gets the same arm in 1,000 calls; switching off gives everyone the default in the next request; both arms return equal counts and reasons for the same item | 0.5 | queued (decision 37) |
| 135.104 | 4 | `pbp104` | Plansy | 5 | Experiments X1 to X3 on Explore: the default window, the Ask bar prompts, the why line | `apps/mobile/src/features/explore/` (arms), `apps/web/app/(consumer)/explore/` (arms), tests | pbp103, pbp61, pbp60 | build | mac | With each switch off the screen is the default; each arm has a screen test; the shown event fires once | 0.4 | queued |
| 135.105 | 4 | `pbp105` | Plansy | 5 | Experiments X4 to X6: the Thursday alert's time and content, and the after-night prompt. Every arm stays inside quiet hours and the caps | `services/notify/src/producers/thursday-nudge.ts` (arms), `apps/mobile/src/features/takes/` (arm), tests | pbp103, pbp94, pbp99, pbp58 | build | server | Each arm sends once in its own slot and never twice in a week; off means Thursday 16:00 with 3 ideas | 0.4 | queued |
| 135.106 | 4 | `pbp106` | Plansy | 5 | The journey harness: loads the made-up world on a fixed clock; acts as each person through the API; runs the worker and the alert drain; uses the fake WhatsApp, SMS, payments and model; fails if any request leaves the box | `apps/api/test/journeys/harness.ts`, a README, one smoke test | pex35 | build | server | The smoke test signs in two made-up people, makes and shares a plan, moves the clock a day and reads the events; a planted outside request fails the run | 0.6 | queued |
| 135.107 | 4 | `pbp107` | Plansy | 5 | Journey J1: Friday, a birthday for 8, the hand-off and the booking | `apps/api/test/journeys/j01-friday-birthday.test.ts` | pbp106, pbp62, pbp64, pbp71 | build | server | Every proof listed under J1 in section 3d passes | 0.4 | queued |
| 135.108 | 4 | `pbp108` | Plansy | 5 | Journey J2: the Thursday alert to a plan | `apps/api/test/journeys/j02-thursday-alert.test.ts` | pbp106, pbp94 | build | server | Every proof under J2 passes | 0.3 | queued |
| 135.109 | 4 | `pbp109` | Plansy | 5 | Journey J3: Saturday afternoon with kids | `apps/api/test/journeys/j03-saturday-kids.test.ts` | pbp106, pex33, pbp63 | build | server | Every proof under J3 passes | 0.3 | queued |
| 135.110 | 4 | `pbp110` | Plansy | 5 | Journey J4: browsing Explore to a ticketed night | `apps/api/test/journeys/j04-explore-browse.test.ts` | pbp106, pbp63, pbp38 | build | server | Every proof under J4 passes | 0.3 | queued |
| 135.111 | 4 | `pbp111` | Plansy | 5 | Journey J5: a shared social link and a screenshot | `apps/api/test/journeys/j05-shared-link.test.ts` | pbp106, pex47, pbp62 | build | server | Every proof under J5 passes | 0.3 | queued |
| 135.112 | 4 | `pbp112` | Plansy | 5 | Journey J6: a new event at a saved place, and mute | `apps/api/test/journeys/j06-saved-place-alert.test.ts` | pbp106, pbp63, pbp98 | build | server | Every proof under J6 passes | 0.3 | queued |
| 135.113 | 4 | `pbp113` | Plansy | 5 | Journey J7: the night changes | `apps/api/test/journeys/j07-night-changes.test.ts` | pbp106, pbp65 | build | server | Every proof under J7 passes, for a cancelled event and for a declined booking | 0.4 | queued |
| 135.114 | 4 | `pbp114` | Plansy | 5 | Journey J8: a new person who says no to personalisation | `apps/api/test/journeys/j08-no-consent.test.ts` | pbp106, pex34, pbp103 | build | server | Every proof under J8 passes | 0.3 | queued |
| 135.115 | 4 | `pbp115` | Plansy | 5 | Journey J9: Sunday, what friends did, the next plan | `apps/api/test/journeys/j09-sunday-seen.test.ts` | pbp106, pbp95, pbp101 | build | server | Every proof under J9 passes | 0.3 | queued |
| 135.116 | 4 | `pbp116` | Plansy | 5 | Journey J10: nothing found, then "tell me when" | `apps/api/test/journeys/j10-tell-me-when.test.ts` | pbp106, pbp93, pex46 | build | server | Every proof under J10 passes | 0.3 | queued |
| 135.117 | 4 | `pbp117` | Plansy | 5 | The journeys in the flow list, so no screen can quietly drop out; two screen walks on the phone (J1 and J4) that count the taps | `tests/e2e/flows.ts`, `apps/mobile/src/features/explore/e2e/` (two walks) | pbp107, pbp110, pbp104, `pui18` | build | mac | The flow list's own check passes with the 10 new flows; Ask to shared plan takes 8 taps or fewer; a friend's vote takes 1 | 0.4 | queued |
| 135.118 | 4 | `pbp118` | Plansy | 5 | The honesty audit: each night recount every trending number and good-for count on a sample of shown items from stored rows; fail loudly on any that cannot be reproduced | `ops/tools/honesty.py`, tests, a line in the server runbook | pbp40, pbp53 | build | server | A planted wrong count is caught; a clean fixture night passes; the report lists the items checked | 0.4 | queued |
| 135.119 | 4 | `pbp119` | Plansy | 5 | Things to do join: a third kind on the Trending lists, and good-for tags from their facts | `packages/ranking/src/trending.ts`, `goodForEvents.ts` (activity part), a migration, tests | pex24, pbp48, pbp39 | build | server | A karting track with 6 saves from 6 people trends this weekend; a park is outdoor and families from its facts | 0.4 | queued |
| 135.120 | 4 | `pbp120` | Plansy | 5 | Dark-pattern and privacy review of waves 4 and 5: alerts, the recap, watches, experiments, the words, against section 5d and the Kenya Data Protection Act notes in `docs/legal/` | `.review/pbp-habit-r1.md` | pbp102, pbp105, pbp12 | review | mac | No blocker or major left open; each finding has a test; questions for the advocate listed | 0.3 | queued |
| 135.121 | 4 | `pbp121` | Plansy | 5 | Final review across the waves (the one-tag rule, the hand-off contract, section 5d), then bring the docs in line: `05`, `06`, `11`, `13`, `18`, `19`; `STATUS.md` | `.review/pbp-final-r1.md`; those docs | pbp117, pbp118, pbp120 | review | mac | No blocker or major left open; each doc matches what was built; doc `13` holds the measures of section 5b | 0.4 | queued |

### Wave 6: held

Each row waits for Nilay, for Meta, for a partner or for beta data. **No session starts any of these.**

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.80 | 4 | `pex80` | Plansy | 6 | Switch on the ticketing readers Nilay allows; first-night check | `services/discovery/config/cities/nairobi.toml`, `ops/sources/sources.csv` | pex12 | build | server | Events from each allowed site are live or queued with ticket links and credit; no blocked host | 0.2 | held: decision 1 |
| 131.81 | 4 | `pex81` | Plansy | 6 | Instagram Business Discovery live: load the account list, first week inside the real limits | `services/discovery/config/`, `ops/accounts/` | pex17 | build | server | A week of runs stays under the limits; personal accounts are never read | 0.4 | held: Meta App Review and business verification (decision 7) |
| 131.82 | 4 | `pex82` | Plansy | 6 | Live web search inside the free credit | settings only; a short runbook | pex49 | build | server | 20 live Asks answer with sources; spend is $0 | 0.3 | held: decision 9 (3 Jan) |
| 131.83 | 4 | `pex83` | Plansy | 6 | A model for reading pages: install the small open model on our server, or point at the host Nilay picks; measure pages a night and accuracy | settings; a report | pex16, pex44, pbp18 | build | server | The report names a pick per job; hard-rule cases pass; spend matches the decision | 0.5 | held: decision 10. (The agency plan lists this row as queued; this plan keeps it held, as the PL-A session was told) |
| 131.84 | 4 | `pex84` | Plansy | 6 | First partner feed live | a settings file per partner | pex18 | build | server | The partner's events show with "via [partner]" | 0.2 | held: a partner's yes (decision 5) |
| 131.85 | 4 | `pex85` | Plansy | 6 | Newsletter intake from a team inbox | `services/discovery/src/discovery/adapters/inbox.py`, tests | pex18 | build | mac | Saved emails become queued events; no personal addresses are stored | 0.4 | held: decision 11 |
| 131.86 | 4 | `pex86` | Plansy | 6 | Official ticketing API adapters for the first city outside Kenya | `services/discovery/src/discovery/adapters/ticket_api.py`, tests | pex25 | build | mac | Saved API replies load as events with credit | 0.4 | held: decisions 14, 15 |
| 131.87 | 4 | `pex87` | Plansy | 6 | "Connect your Instagram, Facebook Page or TikTok" in the venue claim flow | `apps/web/app/(venue)/` (connect step), venue routes | `b44v` merged | build-plus | server | On Meta's test accounts a venue connects and its posts arrive; disconnect removes them | 0.6 | held: Meta App Review; `b44v` |
| 131.88 | 4 | `pex88` | Plansy | 6 | Future: a user connects their own Instagram, X or TikTok for personal results. Official sign-in APIs only | to be planned | a planning pass | scribe | mac | A plan Nilay has answered | 0 | held: future (decision 12) |
| 135.130 | 4 | `pbp130` | Plansy | 6 | Social live: Instagram mentions into buzz and good-for; first week inside the real limits | settings; `ops/accounts/` | pbp39, pbp47, pex81 | build | server | A week of runs stays under the limits; social reasons appear only on items with real rows | 0.3 | held: Meta App Review (decision 7) |
| 135.131 | 4 | `pbp131` | Plansy | 6 | The night model on for good-for: run it on the 300 labelled texts, then on one night of real Takes; set the thresholds | settings; a report in `services/discovery/` | pbp45, pex83 | build | server | The report shows right and found rates per tag against rules alone; the model is kept only where it helps; spend is 0 | 0.3 | held: decision 10 |
| 135.132 | 4 | `pbp132` | Plansy | 6 | Switch on the hosted small model for hard cases only, with the caps of decision 43, a 20-Ask check and a spend report | settings; a runbook in `services/agents/` | pex83, pbp82, pbp86, pbp90 | build | server | 20 hard Asks answer; spend equals the meter; the kill switch stops it in a test | 0.3 | held: nothing is paid before go-live (repo DECISIONS #40) |
| 135.133 | 4 | `pbp133` | Plansy | 6 | Trending auto-publish above a score, with the jump hold | one setting; a runbook line | pbp40 | build | server | Two weeks of human publishing show under 5% rejects; a jump is still held for a person | 0.2 | held: decision 22 |
| 135.134 | 4 | `pbp134` | Plansy | 6 | Alerts on WhatsApp: Thursday ideas and the trending alert, for people who chose it | `services/notify/src/templates.ts`; the template request text for Nilay | pbp94, pbp102 | build | server | The template is approved; every message carries STOP; a STOP switches the type off | 0.3 | held: Meta template approval (decision 34) |
| 135.135 | 4 | `pbp135` | Plansy | 6 | Licensed or partner review text as good-for evidence | a settings file per partner | pbp47 | build | server | A partner's reviews give evidence rows with credit; the market switch off removes them | 0.3 | held: a licence or written permission (decision 8) |
| 135.136 | 4 | `pbp136` | Plansy | 6 | Public list pages for trending and good-for, with share cards, behind a switch | `apps/web/app/(consumer)/[city]/trending/`, `[city]/good-for/[key]/` | pbp57, pbp118 | build | mac | Each page renders signed out with reasons and sources; an empty list is marked "do not index" | 0.4 | held: decision 27 |
| 135.137 | 4 | `pbp137` | Plansy | 6 | The taste-match alert goes live | settings only | pbp100, pbp120 | build | server | The first week's open and turn-off rates are in the hand-over | 0.1 | held: the advocate checks the words (decision 18) |
| 135.138 | 4 | `pbp138` | Plansy | 6 | Re-price on real use: after 4 weeks of beta replace every [E] in section 6 with measured numbers | this file, `plan/03` section 7 | pbp87 | scribe | mac | Section 6 shows measured use and cost per user beside the estimates | 0.2 | held: 4 weeks of beta data |
| 135.139 | 4 | `pbp139` | Plansy | 6 | A free allowance at a second host, for tests and fallback, public page text only | settings; a note in `services/agents/` | pbp04, pbp89 | build | server | The allowance guard holds it inside the free limits; no request carries personal data | 0.2 | held: decision 42 (Nilay creates any account) |
| 135.140 | 4 | `pbp140` | Plansy | 6 | Bring `plan/03` section 7 and `plan/08` into line with the cost decisions, so there is one set of numbers | `plan/03-ai-and-agents.md`, `plan/08-costs.md` (Tilly lines) | none | scribe | mac | The three files give the same per-user figure, caps and order of rungs | 0.2 | held: decisions 41 to 46 |
| 135.141 | 4 | `pbp141` | Plansy | 6 | First reading of real numbers: each measure of section 5b against its target, the first experiment's result | `docs/product/13-metrics.md`, a short note in `knowledge/research/` | pbp97 | scribe | mac | Each measure has its real value; the target is kept or reset with a reason | 0.2 | held: beta data |

**Size.** 191 rows: 58 `pex` and 133 `pbp`. By wave: 25, 28, 32, 52, 33 and 21. About 74% of a week's usage in all [E]. Wave 6 is about 6 of those points. The 9 startable rows are about 3.

**What a user sees soonest.** After wave 2 (about 25 rows) Explore has events from many sources. After `pex30` to `pex35` and `pbp32` to `pbp38`, Trending fills. After `pbp41` to `pbp46`, the first good-for chips show. The 150 team-checked places, and the 60 weekly programmes of wave 2, come only after decision 4 (`pbp16`, `pbp06`). After `pex41`, `pex44` and `pbp60` to `pbp63`, Explore and Tilly are one.

## 8. Decisions for Nilay

**Marked "D20":** sprint decision D20 (3 Dec, "make recommended decisions for now, and don't let anything block Plansy") already took the recommended option. Nilay can change any. **Marked "new":** not asked before.

### 8a. Sources and terms (nothing here is in a startable row)

| # | Decision | Options | Recommended | Waits |
| --- | --- | --- | --- | --- |
| 1 | **Ticketing sites.** Readers are built and off. Mookh's terms bar copying without written consent [F]. Quicket's robots.txt blocks 138 named bots and its terms could not be read [F]. Hustlesasa's robots.txt could not be read [F]. Ticketsasa's terms were read by a session and no copy clause was found [F]; Nilay has not read them. (D20, was PX-D1) | (a) All stay off. Nilay sends the partner emails. Ticketsasa goes on only after Nilay reads its terms himself and says yes. Mookh only with written consent. Quicket and Hustlesasa only by a partner feed. (b) All off until a partner says yes. (c) On at the founder's risk | **(a)** | `pex80`. The biggest source of paid Nairobi events |
| 2 | **Luma.** It is the one source that is on. Its terms bar use of site content without express written permission [F]. Whether that covers its public calendar feed is [U] (new) | (a) Keep the calendar feed on, never read its pages, and ask Luma in writing. (b) Switch it off today until Luma says yes. (c) Keep as is | **(b) if you want no risk; otherwise (a).** One setting switches it off. Your call | The only live event source |
| 3 | **Public feeds whose terms nobody read.** About 30 Nairobi sites publish an RSS feed [S]; robots.txt allows; the terms are [U] (new) | (a) Read the feeds: a feed is published to be read; we keep facts and links, give credit, and remove within 24 hours on request. (b) Read a feed only after its terms are read. (c) Only with written permission | **(a)**, with a terms pass on the 10 biggest before the beta | The real night run in `pex11`; `pbp21`, `pbp29` |
| 4 | **Page reads on sites marked "ask Nilay":** KICC, National Museums of Kenya, Goethe-Institut, Two Rivers Mall, The Hub Karen, Century Cinemax, and venue or hotel sites where the seed finder finds markup. robots.txt allows; terms could not be read [F] (new) | (a) Read schema.org markup only, facts and links, on sites whose robots.txt allows. (b) Only after each site's terms are read. (c) Only by partner feed | **(b) for the six named sites; (a) for markup a venue put on its own events page** | `pex19` switch-on; markup seeds from `pex10`; `pbp06` and `pbp16`, where a person takes facts by hand from venues' own pages whose terms nobody read. The answer should say whether that is allowed and on what condition |
| 5 | **Sites marked "no"** (robots.txt could not be read, or terms bar it): Alliance Française, British Council, Sarit Centre, Village Market, Garden City, Yaya Centre, Anga Cinemas, Kenya National Theatre, Karen Blixen Museum, the wildlife service, city parks, the county, Mookh, Quicket, Hustlesasa. And the 7 drafted partner emails, which only Nilay may send (new; the emails were PX-D1) | (a) They stay off. Send the 7 emails this week. (b) Stay off; emails later | **(a)** | `pex84`. Nothing is sent by any session |
| 6 | **Meetup, Eventbrite and aggregators such as 10times.** Public pages; terms [U]. Their APIs need accounts [F] (new) | (a) Off. Organisers' events reach us through their own sites, feeds and submissions. (b) Read the terms, then decide. (c) Create the API accounts | **(a) now, (b) before the open beta** | Nothing queued |
| 7 | **Meta business verification and App Review.** Free and slow. All lawful social waits on it (D20, was PX-D2: start now; it is Nilay's own action) | Start now / later | **Start now** | `pex81`, `pex87`, `pbp130`; live `pex50` |
| 8 | **Google data.** The paid vendor file stays paused. Google-derived text is never good-for evidence. No session fetches any Google page (was TG-D6) | (a) As stated. (b) Use the vendor's stored text as evidence if it is ever switched on | **(a)** | `pbp47`, `pbp135` |
| 9 | **The Brave search key.** $5 free credit a month; a card is asked for [V] (D20, was PX-D4) | (a) 3 Jan. (b) Now. (c) Never | **(a)** | `pex82` |
| 10 | **A small open model on our own server.** Night batches only, 22:00 to 06:00, never in front of a waiting user. It reads pages with no markup, poster text, and our own Takes for good-for; Take text never leaves our server (D20 took PX-D3 (b); this narrows it and adds Takes) | (a) Yes, as stated. (b) Pages only, not Takes. (c) Rules only | **(a)** | `pex83`, `pbp131` |
| 11 | **A team inbox for newsletters** (D20, was PX-D10) | When the Plansy domain exists / now / skip | **When the domain exists** | `pex85` |
| 12 | **Future: a user connects their own Instagram, X or TikTok.** Official sign-in only; consent; easy disconnect (was PX-D12) | Plan it later / not at all | **Plan later** | `pex88` |
| 13 | **Foursquare's open place list** needs a free sign-up (D20, was PX-D9) | Sign up / skip | **Skip** unless the 10 Jan coverage test shows a gap | Nothing |
| 14 | **Second city for the data-only dry run** (D20, was PX-D8) | Mombasa / Kampala / other | **Mombasa** | `pex62`, `pex86` |
| 15 | **Free keys for other cities** (Ticketmaster and others) (D20, was PX-D11) | When the city is picked / now | **When the city is picked** | `pex86` |

### 8b. Explore, trending, good-for, the UI

| # | Decision | Options | Recommended | Waits |
| --- | --- | --- | --- | --- |
| 16 | **Where the new parts sit, and the time switch** (D20, was PX-D5). Open point from the spec review: the spec added "Tomorrow" to the switch | (a) Explore gets the Ask bar, the switch (Now, Today, Tonight, Weekend, pick a day) and kinds; Today keeps the feed; "Tomorrow" is a word Tilly understands, not a switch position. (b) Add Tomorrow to the switch | **(a)** | `pex40` to `pex42` |
| 17 | **Things to do as a new kind of item** (D20, was PX-D6) | Yes now / places only / later | **Yes now** | `pex05`, `pex20` to `pex24` |
| 18 | **Personalisation consent words.** One switch, clearer words; the advocate checks them (D20, was PX-D7; the advocate check is Nilay's action) | One switch / a switch per signal | **One switch** | `pex32` and `pbp137` go live only after the check |
| 19 | **Which pages Tilly may read live.** The spec review found the built reader uses a block list, not the promised allow-list (new; being fixed in `pex02-fix1`) | (a) An allow-list: host kinds we know plus venue sites already stored. (b) Keep the block list, made complete | **(a)** | `pex45`, `pex47`, `pex82` |
| 20 | **The good-for list** (was TG-D1) | (a) The 10 named. (b) Add "watching the game" and "working from here" now | **(a) now; (b) after a month of Takes** | `pbp02`, `pbp07`, `pbp41` |
| 21 | **May outside buzz change the order of the Trending lists?** Doc `19` says buzz is shown, not ranked (was TG-D2) | (a) Yes, on the Trending lists only, with a weight in settings. (b) No | **(a)**. The weight can go to 0 in a minute | `pbp39` |
| 22 | **Who publishes a trending item** (was TG-D3) | (a) A person, always. (b) A person for 2 weeks, then a rule above a score, with jumps still held | **(b)** | `pbp133` |
| 23 | **How many different people make something "trending"** (was TG-D4) | 3 / 8 / 15 | **3 in the closed beta, 8 in the open beta, 15 at launch.** Lists will be short at first, and say so | `pbp32` |
| 24 | **"Booked out last Friday"** from venues' own replies to our booking requests (was TG-D5) | (a) Yes, by the rule in section 4a, with the venue's right to opt out. (b) Only from ticket pages. (c) Never | **(a)** | `pbp34` |
| 25 | **Two numbers:** the "cheap eats" line and what "big group" means (was TG-D9) | KES 800 / 1,000 / 1,500 a head [E]; 6 or 8 people | **KES 1,000 and 8.** Both sit in settings | `pbp42` |
| 26 | **Telling the venue the occasion** ("it's a birthday") (was TG-D12) | (a) In the draft by default; the organiser can remove it before the tap. (b) Off unless added | **(a)** | `pbp69` |
| 27 | **Public web pages for trending and good-for lists** (was TG-D11) | Yes / signed-in only / later | **Yes, once the honesty audit has passed 7 nights in a row** | `pbp136` |
| 28 | **The buzz page:** its name, and whether to ship it before Meta approves (UI plan Q3, Q4) | "What people are talking about" / "Talked about". Ship now with a plain note / wait | **"What people are talking about"; ship now with the note** | `pui08`, `pui09` |
| 29 | **Tilly on other screens, and voice on the web** (UI plan Q2, Q5) | A nav-bar button / a floating button. Hide the mic unless the browser can do speech on the device / use the browser's speech service | **Nav-bar button; hide the mic** | `pui10`, `pui12` |
| 30 | **Holds and the after-save tray** (UI plan Q7, Q9) | Holds only at venues that agreed / nowhere at the beta. Tray on with its off switch / off | **Only where agreed; tray on, at most once in 10 minutes** | `pui15`, `pui24` |

### 8c. Stickiness

| # | Decision | Options | Recommended | Waits |
| --- | --- | --- | --- | --- |
| 31 | **Weekly cap on alerts we start.** Built: 1 a day, 5 a week | (a) 3 a week for the first 8 weeks, raised only if turn-off stays under 2%. (b) Keep 5. (c) 2 | **(a)** | `pbp99` |
| 32 | **The Thursday weekend push.** It is built and on by default. The UI plan asked for off by default (new: the two plans disagree) | (a) On by default for organisers of a crew with no plan, inside the cap, with one-tap mute. (b) Off by default, offered once | **(a)**, because mute and quietening land first (`pbp98`, `pbp99`) | `pbp94`, `pui14` |
| 33 | **Friends' activity as a trigger** | (a) A Sunday card in the app only. (b) Also a push, off by default | **(a)** | `pbp101` |
| 34 | **New alerts:** a weekly taste-match alert, and trending inside alerts | (a) Build now, off; push only; on at the beta for people with the personalisation consent. (b) WhatsApp too. (c) Later | **(a)** | `pbp100`, `pbp102`, `pbp134` |
| 35 | **"Tell me when one shows up"** | Build now / later | **Build now.** It turns a miss into a reason to return | `pbp93` |
| 36 | **Read feeds by day, every 3 hours.** Feeds only; pages stay nightly | Yes / nightly only | **Yes.** Without it "live within 6 hours" cannot be met | `pbp21` |
| 37 | **Experiments in a small beta** | (a) One at a time per screen, two full weeks each, read as a direction until 400 people an arm [E]. (b) Wait for 1,000 weekly actives. (c) None | **(a)** | `pbp103` to `pbp105` |
| 38 | **First targets** for the new measures in section 5b | Accept as first guesses / change any | **Accept; reset after 8 weeks of data** | `pbp03`, `pbp97` |
| 39 | **Automatic quietening:** pause a type for 28 days after 3 unopened; stop win-back after 2 | Yes / no / other numbers | **Yes** | `pbp99` |
| 40 | **Who is the curator.** Someone must own the morning desk page, the trending publish queue and the weekly good-for sample (about 10 minutes a day and 30 minutes a week) | (a) Nilay until the beta, then a named part-time person. (b) A named person from week one. (c) Nobody | **(a).** A check with no owner is not a check | `pbp01`, `pbp30`, `pbp51` |

### 8d. Cost

| # | Decision | Options | Recommended | Waits |
| --- | --- | --- | --- | --- |
| 41 | **Order in the hot path.** `plan/03` says a model reads every Ask | (a) Rules first; the model only when rules are not sure. (b) Model first. (c) Rules only | **(a)**, held by the rung check | `pbp74` |
| 42 | **Hardware and free allowances.** A rented GPU pays only above about 200,000 monthly users [C][U] | (a) No GPU. Free allowances at model hosts for tests and fallback only, public page text only; Nilay creates any account. (b) Rent a GPU at night. (c) Run the beta on a free allowance | **(a)** | `pbp139` |
| 43 | **Caps, now the cost is lower, and what happens when the free search credit runs out** | (a) $0.10 a person a month; $2, $5, $15 a day by stage. Before go-live, live search stops for the month and Tilly says so; after go-live, pay up to $25 a month until 10,000 users. (b) Keep today's caps | **(a)** | `pbp88`, `pbp89` |
| 44 | **Speech and text recognition** | (a) On the phone first; hosted only as a fallback after go-live. (b) Hosted | **(a)**; test Swahili and Sheng on the phone before the beta | `pbp80` |
| 45 | **Venue replies, if no open model passes the zero-false-confirmed gate** | (a) Rules plus the human desk. (b) A closed model for this one job | **(a)** first | `pbp81`, `pbp85` |
| 46 | **How Tilly stays free, and the target to hold** | (a) Free with honest caps, paid for by link-outs; sponsored items labelled and never in picks; engineering target $0.005 a monthly user from 10,000 users, with $0.04 kept as the buffer in the business plan. (b) Charge for Tilly | **(a)** | `pbp87`, `pbp140` |

### 8e. The queue

| # | Decision | Options | Recommended | Waits |
| --- | --- | --- | --- | --- |
| 47 | **Where this queue goes** (new) | (a) Copy `pbp01` to `pbp141` into the agency build plan behind the `pex` rows, tier 4. (b) Also mark `pbp98`, `pbp99` and `pbp12` (mute, quietening, honest words) as must-haves before the beta. (c) Both. And: is `pex83` queued (agency plan) or held (this plan)? | **(c); `pex83` held until you say the server may run a model at night** | The whole queue |

**Also confirm:** every founder's-risk option in `plan/10` section 11 (A to H) stays off. No paid placement, deal, claim or subscription ever touches a trending list, a trend reason, a good-for chip or Tilly's picks.

### 8f. What is not verified

| What | Why | Who checks |
| --- | --- | --- |
| Terms of about 60 named sites | Only 25 sites were read by `pex01`, and many of those could not be read | Decisions 3 and 4; a terms pass before the beta |
| The 68 feed seeds, and robots.txt for each | `pex04` is still in check. Two malls have two different addresses in two lists | The `pex04` check (task A2) |
| The things-to-do list (about 71, Nilay 4 Dec) | 63 rows checked against their pages; no map points yet; 18 rows to correct | `pex05` fix round 2, then its check |
| Whether Luma's terms cover its calendar feed | Not read | Decision 2 |
| What `pltrend-fix1` and `plask-fixf` will change | Both are pending on the server; not seen | `pbp32` checks first |
| Every cost figure | Worked out from 30 Nov prices and assumed use | `pbp04`, `pbp09`, then `pbp138` |
| Every measure target marked [E] | First guesses | Decision 38; `pbp141` |
| Meta's terms on keeping a tag made from a post; whether the booking reply reader keeps "full" | Not read | `pbp05` |
| Owns paths of `pbp` rows on unmerged branches (trending, booking agent) | The files are not on main yet | Each row's brief, at launch |
| Whether `answer_cache` on main already lasts across restarts | The table exists; the code path was not read | `pbp75` checks first |
