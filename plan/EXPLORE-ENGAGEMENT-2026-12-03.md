# Explore and Tilly as one loop people come back to

Written 3 Dec 2026. An addendum to `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` (called "the Explore plan" below; its rows are `pex01` to `pex87`). Status: **proposal, waits for Nilay's decisions in section 5.** Nothing here is built. Nothing was bought, signed up for or sent.

**What Nilay asked (3 Dec):** "What about the web scrapers and crawlers? And ensuring that Explore and the agent work together and actually make the user stick with the platform, and it is addicting and helps."

**How to read the marks.** [C] checked in the code on this branch on 3 Dec 2026. [13] taken from `docs/product/13-metrics.md`. [18] taken from `docs/product/18-data-flywheel-and-warehouse.md`. [E] our estimate, to be reset after 8 weeks of real data.

## Summary

- **The collectors are sound but not complete.** Nine adapters are built and the night job is careful: it obeys robots.txt, waits between requests, never logs in and stops on a block [C]. Three things are missing. No source has a written freshness target or a named owner. Nothing reads a source more than once a night, so "live within 6 hours" [13] cannot be met. And the open data (the places themselves) is loaded by hand with no timetable [C]. Section 1 lists 12 gaps and 13 rows close them, all at $0.
- **Explore and Tilly are two rooms today.** One request should run through everything: what Explore shows, what Tilly answers, what goes into a plan, what the Thursday alert offers and what replaces a cancelled night. Section 2 walks 10 journeys end to end. Each has a test on made-up data. 10 glue rows join the parts.
- **"Addictive" means it works, every week.** Going out is a weekly habit, not a daily one. So the loop is built around the weekend: a useful prompt on Thursday, one tap to a ready plan, a good night, and a Sunday feed of what friends did. Section 3 names the measures, the targets and 8 experiments, each with a switch.
- **The limits are already mostly in code** [C]: quiet hours 23:00 to 09:00, at most 1 alert a day and 5 a week, a limit per alert type, a switch per type and a master switch. This plan adds one-tap mute, automatic quietening when alerts are ignored, and tests that keep dark patterns out.
- **54 new rows, `pex90` to `pex152`,** in 5 waves (section 4). 51 need no account, no key and no money. 3 are held.
- **10 decisions for Nilay** (section 5), numbered D12 to D21 so they follow the Explore plan's D1 to D11.

## 0. How this addendum keeps each hard limit

| Limit | How it is kept |
| --- | --- |
| Data rule (repo rule 1) | No new row reads a page the Explore plan did not already allow. The day pass (`pex92`) is for feeds only. Social pages are never fetched. The fixture night test (`pex100`) tries every refused host |
| No dark patterns | No streaks. No made-up scarcity or countdowns. No made-up social proof. No shaming words. Leaving, muting and deleting are never hidden. `pex142` turns each of these into a test; `pex143` reviews them |
| No notification spam | Quiet hours, the daily and weekly caps and the per-type limits stay as built [C]. Added: one-tap mute on every alert (`pex134`), automatic pause after 3 ignored alerts (`pex135`), a lower weekly cap for the beta (D12) |
| Consent first (Kenya Data Protection Act 2019) | Personal alerts and reasons only with the personalisation consent. Friends' activity only where each friend's sharing setting allows it. Contacts are never read. People who declined analytics are not put in experiments and are not counted |
| Nothing paid | Every row runs with no key and no paid service. Models stay off (`zero_spend = true` [C]) |
| No personal data in git | Every journey test runs on the made-up scenario people and places that exist in `packages/fixtures` [C] |

## 1. Collectors: coverage, health and gaps

### 1a. What was checked

On `origin/main` (the same as this branch for `services/discovery` [C]):

- **Adapters in the registry:** `luma`, `ical` and `rss` (one feed adapter), `jsonld` (schema.org markup), `ticketing` (Ticketsasa, Mookh, Quicket), `poster`, `whatsapp_posters`, `submissions`, `vendor`.
- **The fetcher (`fetch.py`):** obeys robots.txt and Crawl-delay, one request per host at a time, no cookies, no login, no proxy, no retry round a block. A 401, 403, 429, a CAPTCHA page or a login redirect stops the source. 13 social hosts are refused whatever link leads there. Private addresses are refused.
- **The schedule (`schedule.py`):** cron wakes a tick every 15 minutes. The night crawl runs from 00:00 to 06:00, each source once, with a budget of 300 fetches and 45 minutes. Every tick also runs due re-checks (60 pages a tick), the live writer, monitoring and a heartbeat. A night report is written after the window. Cadences are nightly, weekly and monthly only.
- **Monitoring (`monitor.py`):** 12 alert kinds: blocked, failed, empty, budget, source breaker, city breaker, company budget, night unfinished, tick gap, opt-out violation, queue overdue, writer errors.
- **The city config:** 11 sources listed. **Only `luma:nairobi` is on and has an address.** The venue feed list and the organiser RSS list are empty. The three ticketing readers are off (D1).

### 1b. Coverage table

Owner means **who acts when the health check goes red**. "Curator" is the person on the data desk (see D20). "Build queue" means a fix row is opened. "Nilay" means a decision, a key or a partner.

| Source type (Explore plan section 2) | Collector | Fresh target | Health check | Owner | State and gap |
| --- | --- | --- | --- | --- | --- |
| Overture places | `services/ingest` loader | 35 days | Run record: counts within 5% of the last run | Build queue | Built, **run by hand; no timetable** (C3): `pex94` |
| OpenStreetMap places and hours | `services/ingest` (`osm.py`) | 8 days | Run record; ODbL credit present | Build queue | Built, by hand (C3): `pex94` |
| OpenStreetMap and Overture activity tags | Activity loader `pex21` | 8 days | As above | Build queue | Queued; refresh in `pex94` |
| Wikidata, Wikivoyage | Wiki collector `pex23` | 35 days | Run record; no description text stored | Build queue | Queued; refresh in `pex94` |
| Venue claims, "add a missing place" | Our own forms | Real time | `queue_overdue` | Curator | Built |
| Venue websites (LocalBusiness markup) | `jsonld`; seeds from `pex10` | 8 days; top 300 places weekly (built) | `source_blocked`, `source_empty`, new `source_stale` | Curator | Built; 1 seed. **Cannot start from a sitemap** (C5): `pex93` |
| Foursquare open places | None | n/a | n/a | Nilay | Waits for D9 |
| Google IDs and live rating | Official API, later | Live | n/a | Nilay | Waits for the 10 Jan decision |
| Data vendor | `vendor` adapter | 35 days | Kill switch and purge (built) | Nilay | Built, off |
| Submissions: form, link, poster, WhatsApp posters | `submissions`, `poster`, `whatsapp_posters` | A person reads each within 4 working hours [E] | `queue_overdue` | Curator | Built; poster reading is a stub (D3) |
| iCal and RSS feeds, Luma | `ical`, `rss`, `luma` | **3 hours by day**, nightly at least | `source_stale`, `source_empty`, `source_never` | Curator | Built; **nightly only** (C2): `pex92`. Seeds: `pex04`, `pex11` |
| schema.org Event markup | `jsonld` | 24 hours; re-checks hourly inside 6 hours (built) | As above | Curator | Built; 1 seed; `pex93` |
| Ticketing pages | `ticketing` | 24 hours | `source_blocked`, `source_stale` | Nilay (terms), then Curator | Built, off: `pex80`, D1 |
| Hustlesasa | None, by design | n/a | n/a | Nilay | Only by a partner feed |
| Partner feeds | `pex18` | 3 hours by day | `source_stale`; broken rows reported | Nilay (the partner), Curator | Queued; day pass in `pex92` |
| Community calendars with no feed | Per-site readers `pex19` | 24 hours | `source_blocked`, `source_empty` | Curator | Queued |
| Pages with no markup | `extract.py` with a local model `pex16` | 8 days | Nightly page cap; shape check | Nilay (D3) | Queued, off |
| Instagram Business Discovery, hashtags | `oracle/plsocial` adapters | 8 hours | **None today** (C8): token expiry, usage headers | Nilay (Meta), Build queue | Held: `pex81`; health in `pex98` |
| Venue-connected social | `oracle/plsocial`; flow `pex87` | 1 hour | As above; disconnect removes posts | Curator | Held |
| Weekly programmes | Series from sources `pex13` | 30 days per programme | "Not re-checked yet" label after 30 days | Curator | **No list and no loader for the curator's own entries** (C6): `pex96`, `pex97` |
| Recurring big events (49) | Our table | Checked monthly | Expected events inside 60 days with no date are listed | Curator | Listed; **nobody is told** (C9): `pex99` |
| Press and city-guide RSS | `rss` | 24 hours | `source_stale` | Curator | Built; feeds from `pex04` |
| Newsletters | `pex85` | 24 hours | n/a | Nilay (D10) | Held |
| Web search for gaps | Tilly's search, `pex82` | Driven by unanswered Asks | Budget breaker (built) | Nilay (D4) | Held |
| Facebook, Instagram, TikTok, X pages | **Never** | n/a | Refused-host test (`pex39`) | n/a | Refused in code [C] |
| Our own things-to-do list | Loader `pex22` | 90 days | Check date on the card | Curator | **No re-check job** (C7): `pex95` |
| Operators' own pages (fees, hours) | `jsonld`, `pex19` | 90 days | "May be out of date" after 30 days for hours | Curator | Through `pex95` |
| Weather and daylight | Worker job `pex33` | 1 hour | No forecast newer than 6 hours | Build queue | Queued; check added in `pex91` |
| Kenya calendar and holidays | Our table | Covers the next 12 months | A test fails when it does not | Curator | Built; check added in `pex99` |
| Experience marketplaces, cinema times | None | n/a | n/a | Nilay | Later; `pex01` checks |
| Tilly's live look-ups (section 2d, steps 2 to 6) | `pex45` to `pex50`, `pex82` | At question time | Fetch caps; refused hosts; every find goes to the queue | Build queue | Queued or held |

### 1c. The gaps

| # | Gap | Why it matters | Row |
| --- | --- | --- | --- |
| C1 | No source has a written owner, freshness target or health check | A source can go quiet and nobody is asked to act | `pex90` |
| C2 | Nothing is read more than once a night. The cadences are nightly, weekly, monthly [C] | An event announced at 09:00 is live the next morning at best. The target is under 6 hours [13] | `pex92` |
| C3 | Overture, OpenStreetMap and Wikidata have no timetable and no run record [C] | Closed places stay; new ones are late | `pex94` |
| C4 | "Empty" is only noticed after three good nights followed by a zero [C]. A source that never gave anything, or that has not succeeded for days, raises nothing | New seeds can sit dead | `pex91` |
| C5 | Only the ticketing reader can start from a sitemap [C]. The seed finder (`pex10`) will find event sitemaps on venue sites that nothing can then read | Found seeds are wasted | `pex93` |
| C6 | Weekly programmes can come from sources (`pex13`) but the curator has no list to fill and no loader | Weeknights look empty | `pex96`, `pex97` |
| C7 | Section 3f of the Explore plan says things to do are re-checked every 90 days. No row does it | Wrong fees and hours on day activities | `pex95` |
| C8 | The social API client has no health check: a token can lapse, a limit can be near | Social goes dark without a word | `pex98` |
| C9 | Nothing looks at the city as a whole: "Saturday night has 6 events" | Explore looks thin on the night that matters | `pex99` |
| C10 | No single test proves every source type has a working collector | A new source type can be listed with nothing behind it | `pex100` |
| C11 | No proof on real nights that the targets are met | Targets stay a wish | `pex101` |
| C12 | Alerts go to a log file and an optional webhook [C]. No page tells the curator "do these four things today" | Checks go red and stay red | `pex102` |

### 1d. How the city stays fresh every day, at zero cost

| When (Nairobi time) | What runs | Built? |
| --- | --- | --- |
| Every 15 minutes, all day | Due re-checks: daily for events in the next 7 days, every 3 hours on the day, hourly in the last 6 hours. The live writer. Monitoring. A heartbeat | Built |
| 00:00 to 06:00 | The night crawl: every due source once, in the order of the city config, each inside its budget | Built |
| First tick after 06:00 | The night report: found, published, queued, held, errors, cost, per source. New: "N of M sources inside their target" | Built; `pex91` adds the line |
| 07:00 to 22:00, every 3 hours | The day pass: feeds only (iCal, RSS, Luma, partner feeds). A conditional request first, so an unchanged feed costs one small request and no parsing | `pex92` |
| Hourly | Buzz job (built), weather (`pex33`), Trending (`pltrend`) | Part built |
| 10:00 | The thin-city count for the next 7 days, and the morning desk page | `pex99`, `pex102` |
| Weekly | Top 300 places re-checked (built). OpenStreetMap refresh. Markup seeds | `pex94` |
| Monthly | Overture and Wikidata refresh. Recurring big events checked | `pex94`, `pex99` |
| Every 90 days | Things to do re-checked | `pex95` |

**Why it costs nothing.** Everything runs on our own server. Reading is by rules and markup, never a model (the zero-spend switch refuses model calls even if a key is set [C]). Feeds answer "not changed" for almost every request. Open data is free. The capacity is ample: about 60 feeds and 200 seed pages at one request per host every 5 seconds fit well inside a 6-hour night [E].

**What is still thin after all this, said plainly.** Events that live only on Instagram stay out of reach until Meta approves the app (D2). Paid ticketed events stay thin until D1. Posters need a person until D3. The coverage test (`pex61`) and the seven-night check (`pex101`) give the real numbers.

## 2. Ten golden journeys

Each journey is one real use, end to end. Each has **one test on made-up data** that drives the API as each person, with a fixed clock and fake WhatsApp, SMS, payments and model (the fakes exist in `tests/fakes` [C]). The harness is `pex115`. A journey passes only when every step passes and no request leaves the test box.

**The one rule behind all ten:** the same request (when, where, what kind, budget, group size) is carried from step to step. Explore, Tilly, the plan, the alerts and the re-plan all read it. That request is `ranking.explore()` (`pex30`) behind `GET /explore` (`pex35`) and Tilly's `find_things` (`pex44`).

Fixture people and places are the scenario set: the crew "five-friends" with organiser Wanjiru, and the made-up places Kito Grill, Baobab Terrace, Mvua Rooftop and others [C].

### J1. Friday 18:00, four friends, "something fun tonight near Westlands", KES 2,000 each

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Wanjiru opens Explore and types in the Ask bar | Explore, then Ask | The bar passes Explore's current request (Tonight, Westlands) to Tilly (`pex106`) | The request |
| 2. Tilly answers with 3 cards | Ask | `find_things` (tonight 17:00 to 05:00, Westlands, budget 2,000, group 4); `check_fresh` on the top 4 | Events, places, things to do; hard limits of the asker; sources and check times |
| 3. "Start a plan with these 3" | New plan | The plan takes date, window, area, budget, head count and the 3 cards as pitches (`pex108`) | The request; the cards with sources |
| 4. She shares the link to the crew's WhatsApp group | Plan, share sheet | `plan_invite` to members; the guest page for the rest | Crew members; no contacts read |
| 5. Three friends swipe and vote | Plan vote (app), guest page (web) | Huddle engine scores; "Let Tilly pick" uses the same request (`pex110`) | The whole group's hard limits, kept private |
| 6. The plan locks on Mvua Rooftop | Plan result | `plan_locked` to all | Lock reason (mark P1) |
| 7. She taps Book | Plan booking | Booking agent asks the venue on WhatsApp after her approval; `booking_confirmed` | Venue's confirmed number |
| 8. Reminders and directions | Plan, directions | `plan_reminder` on the day; "leave now" | Travel time from each member's area |
| 9. "We're here", then the morning after "Did you go?" | Plan, Take | `review_nudge` the morning after, never in quiet hours; one-tap rating; optional Take | Visit proof for the trust level |
| 10. Sunday: friends see it in Seen | Seen | The Take appears for friends her sharing setting allows; "Plan this" on the card (`pex113`) | Follows; sharing settings |

**Test (`pex116`):** `apps/api/test/journeys/j01-friday-westlands.test.ts`. Asserts: the 3 cards each have a source and are inside budget and area; the plan holds the five request fields; 4 people end "in"; one booking request and one confirmation; no message is sent between 23:00 and 09:00 except for tonight's plan; the night counts once toward the north star; the Take is in a friend's Seen and not in a stranger's.
**Glue missing:** `pex106`, `pex108`, `pex110`, `pex113`.

### J2. Thursday 16:00, the weekend alert, one tap to a plan

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. The crew has no weekend plan | None | The Thursday producer (built) asks the Explore request for "this weekend" for this crew (`pex111`) | The crew's usual areas and budget; taste only of members who said yes to personalisation |
| 2. One alert to the organiser | Lock screen | `thursday_plan`: "3 ideas for Saturday with [crew]. Start a plan?" Sent only inside the caps | 3 ideas with sources |
| 3. Tap | New plan for that crew | The link opens the plan with the 3 ideas as pitches | The same 3 ideas |
| 4. Tap "Share" | Share sheet | `plan_invite` | Crew members |
| 5. The crew decides | As J1 steps 5 to 6 | | |

**Test (`pex117`):** `j02-thursday-alert.test.ts`. Asserts: exactly one alert for the week; none for a crew with a weekend plan, a muted crew or an organiser who switched the type off; the 3 ideas equal the top 3 of `GET /explore` for the weekend window; two taps from alert to shared plan; a member without consent adds nothing to the taste used.
**Glue missing:** `pex111` (today the ideas come from the older feed code, not the Explore request [C]).

### J3. Saturday 11:00, a family, "something outdoors with kids this afternoon under 1,500"

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Ask by voice or text | Ask | Rules reader: today, afternoon, with kids, outdoors, budget 1,500 (`pex44`) | Parsed request only |
| 2. Tilly answers | Ask | `find_things` over things to do first; weather fit | Activities (`pex20` to `pex22`), day parts, forecast, daylight |
| 3. A card says "Dry afternoon, good for outdoors" and "Walk in" | Ask, then the activity page | "Why this" from facts (`pex34`) | Weather credit; fee and hours with check date |
| 4. "Plan this" for 4 people, no vote needed | Plan (solo or family) | A plan with one pitch, locked by the organiser | The request |
| 5. Directions, then "Did you go?" | Directions, Take | As J1 steps 8 to 9 | |

**Test (`pex118`):** `j03-saturday-kids.test.ts`. Asserts: every result is open in the afternoon, marked good with kids and under budget; with a rainy saved forecast the top result is indoor; an activity whose hours were checked more than 30 days ago carries "may be out of date"; the night (here a day) counts toward the north star after "we went".
**Glue missing:** `pex109` ("Plan this" on a thing-to-do card).

### J4. Wednesday 13:00, browsing Explore, no Tilly, a ticketed event

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Open Explore; it opens on the window that fits the clock | Explore | `GET /explore` (today) | Shared windows |
| 2. Switch to Tonight; read the why lines | Explore | The same route, new window | Events first |
| 3. Save two; open one event | Event page | Save is a taste signal (with consent) | Sources, check time |
| 4. "Plan this", share with two friends | Plan | Event date and time are fixed in the plan | The event |
| 5. "Get tickets" | Link out to the ticket page | `ticket_link_tapped` | Ticket link and credit |
| 6. The next morning: "Did you go?" yes | Take | Counts toward the north star (ticket click-out followed by "we went" [13]) | |
| 7. An empty window says so | Explore | "Nothing on right now. Ask Tilly" passes the request on | |

**Test (`pex119`):** `j04-explore-browse.test.ts`. Asserts: Explore's Tonight equals Tilly's tonight for the same clock; an ended event is in no window; the plan made from an event cannot change its date; the empty-window Ask carries the window; one north-star night.
**Glue missing:** `pex105`, `pex106`, `pex109`.

### J5. A friend sends an Instagram post about a party; the user shares it to Plansy

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Share the link from the other app | Share sheet, then Ask (`pex48`) | `read_shared`: a social link is **never fetched**. Tilly shows it and asks for a screenshot | Nothing from the social site |
| 2. Share the screenshot | Ask | The image joins the poster queue for a person (or a model, after D3) | The image, with consent |
| 3. Tilly checks the store for a match by venue and date | Ask | `find_things`; if found, a card with its own sources; if not, an "Unconfirmed" card from what the user typed | Our store |
| 4. "Start a plan" | Plan | The pitch carries the trust label | |
| 5. Later the curator verifies the event | None | The card in the plan updates to "Verified"; if the facts differ, members are told once | Queue decision |

**Test (`pex120`):** `j05-shared-link.test.ts`. Asserts: a fetch spy sees zero calls to any social host; an unconfirmed card is never labelled Verified; the plan's pitch updates when the queue decides; a curator "reject" removes the card and tells members once.
**Glue missing:** `pex108`.

### J6. A new event at a saved place

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. The night crawl finds a new verified event at a place a member saved | None | Saved-place producer (built) | Saves |
| 2. One alert, inside the caps | Lock screen | `favourite_place_event`: "New at [place]: [title], Saturday 20:00" | Event facts. From visit history the place name is left off the lock screen (built [C]) |
| 3. Tap | Event page | Fresh check on open | Sources |
| 4. "Plan this with my crew" | New plan | As J4 step 4 | |
| 5. She taps "Mute this kind" on a later alert | Lock screen or Activity | The type goes off at once (`pex134`) | Her switches |

**Test (`pex121`):** `j06-saved-place-alert.test.ts`. Asserts: one alert per person per place per day; none in quiet hours; none when today's alert or this week's cap is used; none with the type off; after "Mute" the next one is suppressed with the reason `type_off`; the event page shows the source and check time.
**Glue missing:** `pex109`, `pex134`.

### J7. The night changes: the booked event is cancelled at 15:00

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. A re-check reads "cancelled" on the source page | None | Re-check (built) or `check_fresh` | Source page status |
| 2. Members are told once | Lock screen, Plan | The plan shows "Cancelled by the organiser of the event" with the source | |
| 3. Tilly offers 3 replacements in the plan | Plan | `find_things` with the plan's own request, then `check_fresh` (`pex112`) | Same window, area, budget, group limits |
| 4. A quick vote, then lock | Plan vote | Engine re-plan rules (built) | |
| 5. Book again | Plan booking | Booking agent | |

**Test (`pex122`):** `j07-night-changes.test.ts`. Asserts: the cancelled event leaves Explore, search and Ask in the same tick; each member gets one message, not two; every replacement is inside the original request and none is ended; re-plan to a new lock inside 30 minutes of test time; the same test with a venue "declined" reply gives the same path.
**Glue missing:** `pex112`.

### J8. A new person joins from a plan link, says no to personalisation

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Opens Wanjiru's link, votes as a guest | Guest page (web) | No account needed | A first name only |
| 2. After the night, installs and signs up | Onboarding | Consents asked one at a time; she declines personalisation and location | Consent record |
| 3. Opens Explore | Explore | The non-personal order; no personal reasons (`pex31`, `pex34`) | City popularity only |
| 4. Asks Tilly, starts her first plan | Ask, Plan | As J1 steps 2 to 4 | The request only |
| 5. She gets plan messages but no idea alerts | | Alerts need consent wording that covers them (built [C]) | |

**Test (`pex123`):** `j08-new-person-no-consent.test.ts`. Asserts: her Explore order equals the signed-out order exactly; no reason on any card names her taste, friends or distance; no taste or affinity row exists for her; time from sign-up to first plan is recorded; she is in no experiment if she declined analytics; turning personalisation on later changes the order in the next request.
**Glue missing:** none beyond `pex31`.

### J9. Sunday 11:00: what friends did, and the next plan starts

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. A card on the home tab: "3 friends went out this weekend" | Tonight tab | Sunday recap, in the app only, no push by default (`pex137`, D13) | Friends' Takes and shared visits, each friend's sharing setting |
| 2. Opens Seen, reacts to a Take | Seen | The friend gets the reaction in Activity | |
| 3. Saves the place | Seen card | A taste signal (with consent) | |
| 4. "Plan this" for next Friday | New plan | The plan takes the place and "next Friday evening" | |
| 5. Next Thursday no alert is sent to this crew | | The crew already has a weekend plan | |

**Test (`pex124`):** `j09-sunday-seen.test.ts`. Asserts: the recap counts only friends who allow sharing and shows nothing when the count is zero (never a made-up number); a friend who switched sharing off is absent; save and "Plan this" work from the Seen card; the Thursday producer skips the crew.
**Glue missing:** `pex113`, `pex137`.

### J10. Tilly finds nothing: "live jazz tonight in Karen", then "Tell me when one shows up"

| Step | Screen | Tilly and system | Data used |
| --- | --- | --- | --- |
| 1. Ask | Ask | `find_things` gives nothing; `open_knowledge` gives nothing useful | |
| 2. Tilly says so plainly, shows the closest thing (jazz in Lavington tomorrow) | Ask | No padding with poor matches | |
| 3. "Tell me when one shows up" | Ask | A watch is saved: the parsed request only, never the words, for 30 days (`pex114`) | Kind, area, day parts |
| 4. The unanswered Ask joins the gap list | Admin, Gaps tab | `pex49`; the curator or the seed finder looks for a source | Grouped needs, no typed words |
| 5. Four nights later the crawl publishes a jazz night in Karen | None | The watch matcher runs after the live writer | New live events |
| 6. One alert, inside the caps | Lock screen | "Live jazz in Karen this Friday. Take a look?" | The event |
| 7. Tap, then "Plan this" | Event page, Plan | | |

**Test (`pex125`):** `j10-tell-me-when.test.ts`. Asserts: the empty answer says nothing was found and offers the closest item with its distance in days and area; the stored watch holds no typed words; one alert for the first match, none for the second; the watch ends after 30 days or on delete; a sixth watch is refused with a clear message.
**Glue missing:** `pex114`.

**A variant kept in the same test file:** the same Ask from a city we have not loaded answers from open knowledge and says "Plansy is new here".

## 3. The habit loop

### 3a. The shape of the habit

Going out is a **weekly** habit. So the aim is not daily opens. The aim is: **when someone thinks "what are we doing this weekend?", Plansy is the first thing they open, because last time it worked.**

| Part | What it is here | Built? |
| --- | --- | --- |
| **Trigger from outside** | Thursday weekend ideas for a crew with no plan. "You're invited" when a friend starts a plan. A new event at a saved place. A match for a "tell me when". A new event that fits saved tastes (with consent). Sunday: what friends did (in the app) | First three built [C]. Others: `pex114`, `pex136`, `pex137` |
| **Trigger from inside** | The thought "what's on tonight?", a friend's link, a poster in a chat | The Ask bar on Explore (`pex41`); share to Plansy (`pex48`) |
| **Action** | **One tap to a ready plan, one more to share it.** From an alert, an Ask answer, an Explore card or a friend's Take | `pex108`, `pex109`, `pex111`, `pex113` |
| **Reward** | The real one is a good night that happened with little work. In the app: "It's on" when the plan locks; friends' reactions to a Take; the list of your nights; answers that get better | Mostly built; the last comes from `pex32` |
| **Investment** | Tastes, crews, saves, Takes, watches. Each makes the next answer better, and "Why this" shows that it did ("You saved 3 rooftop bars") | `pex32`, `pex34` |

**The investment belongs to the person.** They can see it, switch it off, export it and delete it. The delete and export routes exist [C]. A habit that holds people by hiding the door is not the one we want.

### 3b. The weekly rhythm

| Day | What a person may get from us | What they do |
| --- | --- | --- |
| Monday to Wednesday | Nothing we start, unless a saved place has news or a watch matches | Browse, save, ask |
| Thursday afternoon | At most one weekend alert, to the organiser of a crew with no plan | One tap to a plan |
| Friday and Saturday | Plan messages only: votes, "It's on", reminders, directions | Go out |
| The morning after | "How was it?" once per plan, after 09:00 | One-tap rating, maybe a Take |
| Sunday | A card in the app with what friends did | React, save, plan next week |

### 3c. Alert rules (the honest budget)

| Rule | Value | State |
| --- | --- | --- |
| Quiet hours | 23:00 to 09:00, plus the person's own; only tonight's plan may break them | Built [C] |
| Alerts we start | At most 1 a day and 5 a week, all types together | Built [C]. D12 proposes 3 a week for the beta |
| Per type | Thursday ideas 1 in 6 days; saved-place 1 a day; new near you 2 a week; win-back 1 in 21 days | Built [C] |
| Switches | One per type, a master switch, mute per crew for Thursday ideas | Built [C] |
| One-tap mute | "Mute this kind" on the alert itself and on its row in Activity; "STOP" on WhatsApp | `pex134` |
| Automatic quietening | 3 alerts of one type left unopened: that type pauses for 28 days, and a line in the app says so with "turn back on" | `pex135` |
| Win-back | At most 2, three weeks apart. Then silence until the person opens the app | `pex135` |
| Personal alerts | Only with the personalisation consent; the alert says why ("Because you saved…") | `pex136` |
| Marketing | Only with the separate marketing consent | Built [C] |

### 3d. What we will never build

| Never | Kept out by |
| --- | --- |
| Streaks, daily goals, "don't break it" | Banned-word test on every alert template and screen string (`pex142`) |
| Made-up scarcity or countdowns. "Few left" shows only when a ticket page said so, with the source and the check time | A test that every number on a card carries a source ID (`pex142`) |
| Made-up social proof. "2 friends are going" shows only real friends who allow it, and nothing when the count is zero | Journey J9; `pex142` |
| Shaming words ("No thanks, I like boring weekends") | Banned-word test; review `pex143` |
| Asking again for a permission someone refused | A consent is asked once; afterwards only from settings (test in `pex142`) |
| Hiding the way out | "Turn off all ideas" in one tap; delete account within three taps of the Me tab; both are screen tests (`pex142`) |
| Red badges for ideas | Badges only for plans the person is in |
| Alerts at night | Policy tests exist [C]; every journey test asserts it again |
| Reading contacts | Not built and not planned here. Friends come from crews and invite links |

### 3e. Measures and targets

| Measure | Meaning | Target | From |
| --- | --- | --- | --- |
| D1 return | New sign-ups who open again on the next calendar day | 25% | [E]. Low on purpose: this is a weekly product |
| D7 return | New sign-ups active on any of days 7 to 13 | 35% | [13] "week 1 retention"; the warehouse already counts it this way [C] |
| D30 return | New sign-ups active on any of days 28 to 34 | 25% | [13] "month 1 retention" [C] |
| Plans made per weekly active user per week | Plans created in the week divided by people active in the week | 0.5 | [E]. One plan a fortnight each |
| Share rate | Plans shared with at least one other person within an hour of being made | 70% | [E] |
| Time to first plan | Median from sign-up to the first plan made or ticket tap | Under 2 days | [13] |
| Ask to shared plan | Median time from an Ask to a shared plan, in one sitting | Under 3 minutes | [E]; mark P5 asks for about 6 taps |
| Ask to plan rate | Asks with cards that lead to a plan within a day | 15% | [E] |
| Explore sessions that end in an action | A save, a plan, a ticket or venue tap | 35% | [E] |
| Crews with a plan in 2 of the last 4 weeks | The habit measure | 30% of active crews | [13] |
| Thursday plan accepted | Crews shown it that start a plan | 10% | [13] |
| Alerts opened; alert turn-off | Per type | 15% open; under 2% turn-off | [13] |
| Nights out confirmed (north star) | As defined in `13` | 1,500 a month by month 3 | [13] |

**Guardrails (must not get worse):** alert turn-off and mute rate; master-switch-off rate; account deletions per 1,000 actives; "Did you go?" answered "no"; group rating (4.2 of 5 [13]); privacy complaints.

**Found while reading:** the warehouse counts D7, D30, weekly over monthly users, crews planning and alert opens [C]. It has no D1, no plans per active user and no share rate (`pex133`). The alert type names in the tracking plan (`new_event_favourite`) differ from the names in the alert catalogue (`favourite_place_event`) [C]; `pex132` adds a map and a test.

### 3f. Experiments

One at a time per screen. Each has a switch in `app_config`, a main measure and a guardrail. Assignment is stable per person (`pex138`). People who declined analytics get the default and are not counted. A 10% group sees no experiments at all, so the sum of changes can be read. In a small beta the numbers are a direction, not proof: run each for 2 full weeks, and do not call a winner under 400 people an arm [E] (D17).

| # | Switch | Arms | Main measure | Guardrail | Row |
| --- | --- | --- | --- | --- | --- |
| X1 | `experiments.explore_default_window` | Explore opens on the window that fits the clock / always on Tonight | Explore sessions that end in an action | Time to first card tap | `pex139` |
| X2 | `experiments.ask_bar_prompts` | Plain Ask bar / bar with 3 prompts that fit the time ("Tonight under 2,000") | Asks per Explore session; Ask to plan rate | Asks with no result | `pex139` |
| X3 | `experiments.why_line` | Why line on cards / only in the sheet | Card taps; "Not for me" taps | Personalisation switched off | `pex139` |
| X4 | `experiments.thursday_time` | Thursday 16:00 / Thursday 12:30 / Wednesday 18:00 | Thursday plan accepted | Turn-off rate of the type | `pex140` |
| X5 | `experiments.thursday_content` | 3 ideas named / 1 idea with its reason | Plans locked from the alert | Turn-off rate | `pex140` |
| X6 | `experiments.ask_to_share` | "Start a plan with these 3" / "Send to my crew" (plan made and share sheet in one tap) | Share rate; time from Ask to share | Plans abandoned unshared | `pex141` |
| X7 | `experiments.after_night_prompt` | One-tap rating first / the Take writer first | Visits with a review in 3 days (20% [13]) | Review nudge turn-off | `pex141` |
| X8 | `experiments.sunday_recap` | Sunday recap card on / off | Plans started from Seen in the next 7 days; D7 | Sharing switched off by friends | `pex141` |

## 4. The build queue: rows `pex90` to `pex152`

**How to use it.** The same columns as the Explore plan's section 5. The rows are not in the agency build plan yet. The priority numbers (132.xx) are a proposal; the scribe gives the final ones. Proposed tier: 4.

- **Rows in one lane run one after another** (the After column) because they share files. Where a row touches a file that an Explore-plan row also owns, After names that row.
- **Every build row is followed by review** under decision 144 (rule 7).
- **No GitHub Actions** (rule 11). Each row runs only its own package's lint, typecheck and tests. Rows with database tests run on the server.
- **Nothing paid, no account, no key** in any queued row.
- % is the share of a week's usage [E].

### Wave 7: collectors complete and healthy

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.01 | 4 | `pex90` | Plansy | 7 | The source register: every source type in section 1b gets an owner, a freshness target in hours and a named health check, in the source list. One rule in the ops check | `ops/sources/sources.csv`, `ops/sources/README.md`, `ops/tools/opscheck.py` (one rule) | pex17 | build | cloud, server | Every row has the three fields; `opscheck.py validate` fails on a planted row with no owner and passes on the real file; the README table matches section 1b | 0.3 | queued |
| 132.02 | 4 | `pex91` | Plansy | 7 | Freshness targets in the night job: each source carries `fresh_target_hours`. New alerts: `source_stale` (last good run older than the target) and `source_never` (on for 3 nights, never gave an item). Weather older than 6 hours raises one too. The night report gains "N of M sources inside target" | `services/discovery/src/discovery/monitor.py`, `config.py` (one field), `tests/test_fresh_targets.py` | pex90 | build | cloud, server | Fixed-clock tests: a source 50 hours stale against a 24-hour target raises one alert and the next good run resolves it; a never-yielding source alerts on night 3; an off source never alerts; the report shows the share | 0.4 | queued |
| 132.03 | 4 | `pex92` | Plansy | 7 | The day pass: feed sources (iCal, RSS, Luma, partner feeds) may set `every_hours`, 3 at least. Day ticks read them with a conditional request first. Page sources stay nightly | `services/discovery/src/discovery/schedule.py`, `config.py` (one field), `tests/test_day_pass.py` | pex91, pex18 | build | cloud, server | Fixed clock: a feed set to 3 hours is read at most 6 times between 07:00 and 22:00; an unchanged feed costs one request and no parse; an event added to a saved feed at 10:00 is live or queued by 13:15; a markup or ticketing source with `every_hours` is refused at load; spend is 0 | 0.5 | queued |
| 132.04 | 4 | `pex93` | Plansy | 7 | Markup sources can start from a sitemap: move the sitemap start out of the ticketing reader into the markup adapter, with an include rule and a page cap | `services/discovery/src/discovery/adapters/jsonld.py`, `tests/test_jsonld_sitemap.py`, fixtures | pex92, pex19 | build | cloud, server | A saved venue site with an events sitemap yields its 6 planted events; pages outside the include rule are not fetched (fetch spy); the ticketing tests still pass unchanged | 0.3 | queued |
| 132.05 | 4 | `pex94` | Plansy | 7 | Open data on a timetable: `ingest refresh` runs what is due (OpenStreetMap weekly, Overture and Wikidata monthly), writes a run record with counts, and marks a vanished place "may have closed" for a person instead of deleting it. A cron installer in the style of the discovery one, not installed by this row | `services/ingest/tonightly_ingest/refresh.py`, one command in `cli.py`, `services/ingest/deploy/install-cron.sh`, tests | pex25 | build | server | On a saved old and new extract the added, changed and vanished counts are right; nothing is deleted; a second run changes nothing; a count more than 5% off the last run exits non-zero; `--print` shows the cron lines | 0.5 | queued |
| 132.06 | 4 | `pex95` | Plansy | 7 | Things-to-do re-check: every 90 days re-read each activity's source page with the polite reader. Hours older than 30 days get "may be out of date". Two "not found" answers hide the activity and queue it | `services/discovery/src/discovery/activity_recheck.py`, one hook line in `schedule.py`, tests | pex92, pex22, pex14 | build | server | Fixed clock: an activity checked 91 days ago is re-read once; a changed fee is queued, never auto-published; the label shows at day 31; no social host is called | 0.4 | queued |
| 132.07 | 4 | `pex96` | Plansy | 7 | The weekly programmes list: 60 weekly nights and days in Nairobi (quiz, salsa, karaoke, live band, open mic, brunch, markets) from venues' own public pages. Facts only | `ops/events/weekly-programmes.csv`, `ops/events/README.md` | none | lookup | cloud, server | 60 rows with venue, weekday, start time, title, price band, source link and date checked; at least 5 for each weekday; the ops check passes; no personal data | 0.3 | queued |
| 132.08 | 4 | `pex97` | Plansy | 7 | Load the weekly programmes as series with dated nights. A programme not confirmed by a source for 30 days shows "Not re-checked yet". A claimed venue's value wins | `services/discovery/src/discovery/programmes.py`, tests | pex13, pex96 | build | server | 60 rows give 60 series with nights for the next 4 weeks; a second run changes nothing; a 31-day-old programme carries the label; a feed event for the same night merges into the series | 0.4 | queued |
| 132.09 | 4 | `pex98` | Plansy | 7 | Social API health, on fixtures: alerts for a token that ends within 14 days, usage headers above 80% of the limit, and an account that went private or vanished. Never retried another way | `services/discovery/src/discovery/social_health.py`, tests | `plsocial-fix1`, pex91 | build | cloud, server | Saved API replies raise each alert once and resolve it; a private account is dropped from the list and queued for a person; with the social switch off nothing runs | 0.3 | queued |
| 132.10 | 4 | `pex99` | Plansy | 7 | The thin-city count: each morning count live items per window for the next 7 days against floors in the city config. Below a floor: one alert that names the window ("Saturday night: 6 events"). Also lists expected big events inside 60 days with no date, and fails when the holiday table does not cover 12 months | `services/discovery/src/discovery/coverage_watch.py`, `config/cities/nairobi.toml` (floors), tests | pex91, pex30 | build | server | Fixture world with 6 Saturday events and a floor of 20 raises one alert and resolves it at 20; the windows are read from the shared settings, not copied; the holiday check fails on a table that ends in 3 months | 0.4 | queued |
| 132.11 | 4 | `pex100` | Plansy | 7 | The fixture city night: one test in which every adapter in the registry reads a saved source and the items reach the store. It reads the source register and fails when a source type has neither a collector nor a held row | `services/discovery/tests/test_city_night.py`, fixtures | pex93, pex95, pex97 | build | server | Each source type yields an item with a source, a credit and a check time; a planted source type with no collector fails the test; every refused host is tried and refused; spend is 0 | 0.4 | queued |
| 132.12 | 4 | `pex101` | Plansy | 7 | Seven real nights on the server, no code: read the seven night reports and the day-pass counts against the targets | hand-over only | pex92, pex11 | build | server | The hand-over gives, per source, nights inside target, items and blocks. 9 in 10 switched-on sources are inside target on 6 of 7 nights; zero retries on a blocked host; zero spend; each miss has a cause and a next step | 0.3 | queued |
| 132.13 | 4 | `pex102` | Plansy | 7 | The morning desk page in the admin console: one page of what needs a person today (stale or blocked sources, thin windows, overdue queue items, expected events to date), each with its owner and the next step | `apps/admin/app/(console)/desk/`, tests | pex60, pex99 | build | server | With 4 planted problems the page lists 4 lines, worst first, each linking to its fix page; with none it says "Nothing needs you today"; staff only | 0.4 | queued |

### Wave 8: glue, so Explore and Tilly are one

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.20 | 4 | `pex105` | Plansy | 8 | The request in a link: one coder that turns an Explore request (when, where, kinds, budget, group size) into a link and back. App links and web addresses open the same window | `packages/contracts/src/explore-link.ts`, tests | pex35 | build | cloud, server | 30 round-trip cases pass; an unknown or broken link opens plain Explore; no personal value can be put in a link (test) | 0.3 | queued |
| 132.21 | 4 | `pex106` | Plansy | 8 | Explore and Tilly hand over to each other on the phone: the Ask bar sends Explore's current request with the question; Tilly's answer has "See all in Explore", which opens the same request; an empty window offers Ask with the window filled in | `apps/mobile/src/features/explore/` (hand-over), `apps/mobile/src/features/ask/` (hand-over) | pex41, pex48, pex105 | build | cloud, server | Screen tests: an Ask from "Tonight, Westlands" reaches the Ask route with that window and area; "See all in Explore" opens that request; checked at phone size, light and dark | 0.4 | queued |
| 132.22 | 4 | `pex107` | Plansy | 8 | The same hand-over on the web | `apps/web/app/(consumer)/explore/` (hand-over), `apps/web/app/(consumer)/ask/` (hand-over) | pex42, pex43, pex105 | build | cloud, server | Page tests as `pex106`; the address bar holds the request, so a copied link opens the same view | 0.4 | queued |
| 132.23 | 4 | `pex108` | Plansy | 8 | A plan made from an Ask keeps everything: date, window, area, budget a head, head count, and the cards as pitches with their sources, check times and trust labels. The tracking event records that the plan came from Tilly | `apps/api/src/modules/plans/` (make-from-request part), `packages/contracts/src/plans.ts` (one input type), `apps/mobile/src/features/ask/model/`, tests | pex44, pex106 | build | server | API test: an Ask for "tonight, Westlands, 4 people, 2,000 each" gives a plan with those five fields and 3 pitches with sources; an ended or cancelled card cannot be pitched; older plan tests pass | 0.5 | queued |
| 132.24 | 4 | `pex109` | Plansy | 8 | "Plan this" in one tap on every card and page: place, event and thing to do. The plan takes the item as its first pitch and the window from the request. An event's date and time are fixed in the plan | `apps/mobile/src/features/explore/` (card action), `apps/mobile/src/features/event/`, `apps/mobile/src/features/place/sheets.tsx`, tests | pex106, pex108 | build | cloud, server | Screen tests for the three kinds; a plan from an event cannot change its date; one tap from card to a ready plan, one more to the share sheet | 0.4 | queued |
| 132.25 | 4 | `pex110` | Plansy | 8 | Tilly's picks inside a plan come from the Explore request: candidates from `find_things` with the plan's window, area, budget and the group's hard limits. Things to do can be picked for a day plan | `services/agents/src/suggest/agent.ts`, `apps/api/src/modules/pitches/` (candidates part), tests | pex44 | build-plus | server | For a fixture plan (Friday night, Westlands, 2,000) the 3 picks are all in the Explore reply for the same request; none is ended; nobody's private limit is shown; the caps per plan hold; older suggest tests pass | 0.5 | queued |
| 132.26 | 4 | `pex111` | Plansy | 8 | Thursday ideas come from the Explore request: the weekend window, the crew's usual areas and budget, and taste only from members who said yes. The alert's link opens a new plan with the 3 ideas as pitches | `services/notify/src/producers/thursday-nudge.ts`, `services/notify/src/producers.ts` (ideas part), `apps/mobile/app/crew/[crewId]/new-plan.tsx`, tests | pex30, pex32, pex108 | build | server | The 3 ideas equal the top 3 of the Explore reply for that crew's weekend; a member without consent changes nothing; the link opens a plan with those 3; one alert a week at most; older producer tests pass | 0.4 | queued |
| 132.27 | 4 | `pex112` | Plansy | 8 | Re-plan from the same request: when a plan's pick is cancelled, sold out or declined, Tilly puts 3 replacements in the plan from the plan's own request, freshly checked. Each member is told once | `services/agents/src/plan/manager.ts` (re-plan part), `apps/api/src/modules/plans/` (re-plan part), tests | pex108, pex110, pex45 | build-plus | server | A cancelled fixture event triggers one message per member and 3 replacements inside the original window, area and budget; a second cancel signal sends nothing more; re-plan counts as "More ideas" in the caps | 0.5 | queued |
| 132.28 | 4 | `pex113` | Plansy | 8 | After the night feeds the next one: "Did you go?" yes leads to a one-tap rating, then an optional Take. The visit shows in friends' Seen where sharing allows. Each Seen card has Save and "Plan this" | `apps/mobile/src/features/seen/`, `apps/api/src/modules/seen/` (card actions), tests | pex32, pex109 | build | server | A fixture visit appears for a friend and not for a non-friend or when sharing is off; Save and "Plan this" work from the card; the rating is one tap; with consent the visit raises that kind for the person | 0.4 | queued |
| 132.29 | 4 | `pex114` | Plansy | 8 | "Tell me when one shows up": a watch holds the parsed request only, lives 30 days, 5 a person at most. A matcher runs after the live writer. One alert on the first match, inside the alert caps. Watches are listed and deleted in settings and go with the account. High risk (migration), cap 4 | `supabase/migrations/20261208120000_pex_07_ask_watch.sql`, `supabase/tests/pex_ask_watch_test.sql`, `apps/api/src/modules/ask/watch.ts`, `services/notify/src/producers/ask-watch.ts`, one catalogue row and one template | pex44, pex49 | build-plus | server | pgTAP: a person reads only their own watches; no typed words are stored; account deletion removes them. Tests: first match alerts once, second does not; day 31 ends the watch; the sixth is refused | 0.6 | queued |

### Wave 9: the golden journey tests

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.40 | 4 | `pex115` | Plansy | 9 | The journey harness: loads the made-up world (people, crews, places, events, things to do) on a fixed clock; acts as each person through the API; runs the worker and the alert drain; uses the fake WhatsApp, SMS, payments and model; collects tracking events; fails if any request leaves the box | `apps/api/test/journeys/harness.ts`, `apps/api/test/journeys/README.md`, one smoke test | pex35 | build-plus | server | The smoke test signs in two made-up people, makes and shares a plan, moves the clock a day and reads the events; a planted outside request fails the run; no real name or number in any fixture | 0.6 | queued |
| 132.41 | 4 | `pex116` | Plansy | 9 | Journey J1: Friday night, four friends, Westlands | `apps/api/test/journeys/j01-friday-westlands.test.ts` | pex115, pex108, pex110, pex113, pex45 | build | server | Every assert in section 2, J1 passes | 0.4 | queued |
| 132.42 | 4 | `pex117` | Plansy | 9 | Journey J2: the Thursday alert to a plan | `apps/api/test/journeys/j02-thursday-alert.test.ts` | pex115, pex111 | build | server | Every assert in J2 passes | 0.3 | queued |
| 132.43 | 4 | `pex118` | Plansy | 9 | Journey J3: Saturday afternoon with kids | `apps/api/test/journeys/j03-saturday-kids.test.ts` | pex115, pex33, pex109 | build | server | Every assert in J3 passes | 0.3 | queued |
| 132.44 | 4 | `pex119` | Plansy | 9 | Journey J4: browsing Explore to a ticketed night | `apps/api/test/journeys/j04-explore-browse.test.ts` | pex115, pex109 | build | server | Every assert in J4 passes | 0.3 | queued |
| 132.45 | 4 | `pex120` | Plansy | 9 | Journey J5: a shared social link and a screenshot | `apps/api/test/journeys/j05-shared-link.test.ts` | pex115, pex47, pex108 | build | server | Every assert in J5 passes | 0.3 | queued |
| 132.46 | 4 | `pex121` | Plansy | 9 | Journey J6: a new event at a saved place, and mute | `apps/api/test/journeys/j06-saved-place-alert.test.ts` | pex115, pex109, pex134 | build | server | Every assert in J6 passes | 0.3 | queued |
| 132.47 | 4 | `pex122` | Plansy | 9 | Journey J7: the night changes | `apps/api/test/journeys/j07-night-changes.test.ts` | pex115, pex112 | build | server | Every assert in J7 passes, for a cancelled event and for a declined booking | 0.4 | queued |
| 132.48 | 4 | `pex123` | Plansy | 9 | Journey J8: a new person who says no to personalisation | `apps/api/test/journeys/j08-new-person-no-consent.test.ts` | pex115, pex34, pex138 | build | server | Every assert in J8 passes | 0.3 | queued |
| 132.49 | 4 | `pex124` | Plansy | 9 | Journey J9: Sunday, what friends did, the next plan | `apps/api/test/journeys/j09-sunday-seen.test.ts` | pex115, pex113, pex137 | build | server | Every assert in J9 passes | 0.3 | queued |
| 132.50 | 4 | `pex125` | Plansy | 9 | Journey J10: nothing found, then "tell me when"; and the unloaded-city variant | `apps/api/test/journeys/j10-tell-me-when.test.ts` | pex115, pex114, pex46 | build | server | Every assert in J10 passes | 0.4 | queued |
| 132.51 | 4 | `pex126` | Plansy | 9 | The journeys in the flow list: add J1 to J10 as flows F-13 to F-22 with their screens and steps, so no screen can quietly drop out. Two screen walks on the phone: J1 and J4 | `tests/e2e/flows.ts`, `apps/mobile/src/features/explore/e2e/` (two walks) | pex109, pex116 | build | cloud, server | The flow list's own check passes with 22 flows; the two walks pass on fixtures and count the taps: Ask to shared plan in 8 or fewer, a friend's vote in 1 | 0.4 | queued |
| 132.52 | 4 | `pex127` | Plansy | 9 | Review the journeys: walk J1, J3 and J9 on the fixture app at phone size, light and dark, against section 2 | `.review/pex-journeys-r1.md` | pex126, pex124 | review | cloud, server | No blocker or major left open; each step of the three journeys is seen working or has a finding | 0.3 | queued |

### Wave 10: the habit loop, measures and experiments

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.60 | 4 | `pex130` | Plansy | 10 | The habit spec: triggers, the weekly rhythm, alert rules, the never list, the words for each new alert, the measures with exact definitions, and the experiment register. Brings `13` and `18` in line | `docs/product/21-habit-loop.md`, `docs/product/13-metrics.md`, `docs/product/18-data-flywheel-and-warehouse.md` | none | deep | cloud, server | The doc has those 7 parts; each measure names its tracking events; each experiment has a switch, arms, a measure, a guardrail and a stop rule; every alert has its words and its limits | 0.4 | queued |
| 132.61 | 4 | `pex131` | Plansy | 10 | Review the spec against the hard limits in the brief, the privacy pack and decisions 12, 21 and 40 | `.review/pex130-r1.md` | pex130 | review | cloud, server | No blocker or major left open; questions for the advocate listed | 0.2 | queued |
| 132.62 | 4 | `pex132` | Plansy | 10 | New tracking events: Explore viewed (window), why opened, not for me, plan shared, alert muted, alert paused, watch made, experiment shown. A map from alert catalogue names to tracked names, with a test that fails on an unmapped type | `packages/analytics/src/plan.ts`, `contract.ts`, tests | pex131 | build | cloud, server | The contract tests pass; every type in the alert catalogue maps to a tracked name; no event carries typed words or a precise location | 0.3 | queued |
| 132.63 | 4 | `pex133` | Plansy | 10 | Measures in the warehouse and on the scorecard: D1, plans per weekly active user, share rate, time to first plan, Ask to plan rate, Explore sessions that end in an action, mute rate. D7 and D30 are shown under those names | `services/warehouse/tonightly_warehouse/funnel.py`, `scorecard.py`, `tests/test_retention.py`, fixtures | pex132 | build | server | On a made-up event log with hand-worked answers each measure matches; the scorecard shows each with its target; people who declined analytics are not counted | 0.5 | queued |
| 132.64 | 4 | `pex134` | Plansy | 10 | One-tap mute: "Mute this kind" as an action on every alert and on its row in Activity; "Turn off all ideas" in one tap in settings; an undo line | `services/notify/src/api.ts`, `services/notify/src/channels/expo.ts` (actions), `apps/mobile/src/features/activity/`, `apps/mobile/src/features/settings/`, tests | pex132 | build | server | A mute tap switches the type off with no further screen; the next alert of that type is suppressed as `type_off`; the muted event is recorded; settings shows it and can undo it | 0.4 | queued |
| 132.65 | 4 | `pex135` | Plansy | 10 | Automatic quietening: 3 alerts of one type unopened in a row pause that type for 28 days, with a line in the app and "turn back on". Win-back stops after 2 unanswered. The weekly cap for alerts is read from settings (D12) | `supabase/migrations/20261208121000_pex_08_notify_pause.sql`, `services/notify/src/policy.ts`, `config.ts`, tests | pex134 | build-plus | server | Policy tests: the third unopened alert sets the pause and the fourth is suppressed; opening one clears the count; plan messages are never paused; the cap follows the setting; older policy tests pass | 0.5 | queued |
| 132.66 | 4 | `pex136` | Plansy | 10 | The taste-match alert: one new verified event a week that fits what a person saved or went to, only with the personalisation consent, and the alert says why. Off by default | `services/notify/src/producers/taste-match.ts`, one catalogue row and one template, tests | pex32, pex135, pex114 | build | server | A person with 3 saved live-music items gets one alert for a new live-music night, with the reason; none without consent; none inside quiet hours or over the caps; with the switch off nothing is queued | 0.4 | queued |
| 132.67 | 4 | `pex137` | Plansy | 10 | The Sunday recap card: on Sunday from 10:00 the home tab shows what friends did this weekend, from Takes and shared visits. In the app only. Nothing when there is nothing | `apps/api/src/modules/seen/` (recap route), `apps/mobile/src/features/tonight/` (card), tests | pex113 | build | server | The count holds only friends who allow sharing; zero shows no card; the card opens Seen; it is gone on Monday; no push is sent | 0.4 | queued |
| 132.68 | 4 | `pex138` | Plansy | 10 | The experiment switchboard: `experiments.<name>` in `app_config` with on, arms, share and end date. A stable arm per person from a hash. One "shown" event per person per day. A 10% group that sees none. People who declined analytics get the default and are left out. Staff see the list, read only | `packages/core/src/experiments.ts`, `apps/api/src/modules/system/` (experiments route), `apps/admin/app/(console)/experiments/`, tests | pex132 | build | server | The same person gets the same arm in 1,000 calls; the shares are within 2 points on 10,000 made-up people; switching off gives everyone the default in the next request; a past end date switches it off | 0.5 | queued |
| 132.69 | 4 | `pex139` | Plansy | 10 | Experiments X1 to X3 on Explore: the default window, the Ask bar prompts, the why line | `apps/mobile/src/features/explore/` (arms), `apps/web/app/(consumer)/explore/` (arms), tests | pex138, pex107, pex109 | build | cloud, server | With each switch off the screen is the default; each arm has a screen test; the shown event fires once | 0.4 | queued |
| 132.70 | 4 | `pex140` | Plansy | 10 | Experiments X4 and X5 on the Thursday alert: the time and the content. Every arm stays inside quiet hours and the caps | `services/notify/src/producers/thursday-nudge.ts` (arms), `config.ts`, tests | pex138, pex111, pex135 | build | server | Fixed-clock tests: each arm sends once in its own slot and never twice in a week; the one-idea arm carries its reason; off means Thursday 16:00 with 3 ideas | 0.3 | queued |
| 132.71 | 4 | `pex141` | Plansy | 10 | Experiments X6 to X8: Ask to share in one tap, the after-night prompt, the Sunday recap | `apps/mobile/src/features/ask/` (arm), `apps/mobile/src/features/takes/` (arm), `apps/mobile/src/features/tonight/` (arm), tests | pex138, pex137, pex109 | build | cloud, server | As `pex139`, for the three; the one-tap share arm never shares without the person choosing who | 0.4 | queued |
| 132.72 | 4 | `pex142` | Plansy | 10 | Honest design as tests: a banned-word check over every alert template and screen string (streaks, "last chance", "don't miss", shaming); every number on a card must carry a source ID; every alert type is switchable unless it is sign-in or safety; a refused consent is not asked again; "Turn off all ideas" in one tap and "Delete account" within three taps of the Me tab | `tests/unit/honest-design.test.ts`, `ops/tools/copylint.py`, tests | pex136, pex137 | build | cloud, server | The check fails on 10 planted bad strings and passes on the real ones; the reach tests pass on the phone screens; a planted alert type with no switch fails | 0.4 | queued |
| 132.73 | 4 | `pex143` | Plansy | 10 | Dark-pattern and privacy review of waves 8 to 10: alerts, the recap, watches, experiments, the words, against section 3d and the Kenya Data Protection Act notes in `docs/legal/` | `.review/pex-habit-r1.md` | pex142, pex141 | security-review | cloud, server | No blocker or major left open; each finding has a test; questions for the advocate listed | 0.3 | queued |
| 132.74 | 4 | `pex144` | Plansy | 10 | Bring the docs in line: feeds, screens and flows, metrics, the source list; tracker and status | `docs/product/05`, `11`, `16`; `STATUS.md`, `TRACKER.md` | pex127, pex143 | scribe | cloud, server | Each doc matches what was built; the source list check passes | 0.2 | queued |

### Wave 11: held

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 132.90 | 4 | `pex150` | Plansy | 11 | Thursday ideas on WhatsApp for people who chose it: switch on `notify.thursday_whatsapp`; first-week check | settings only | pex111 | build | server | A week of sends stays inside the caps; every message carries STOP; a STOP switches the type off | 0.2 | held: Meta approves the `weekend_ideas` template (decision 14) |
| 132.91 | 4 | `pex151` | Plansy | 11 | The taste-match alert goes live | settings only | pex136, pex143 | build | server | The switch is on; the first week's open and turn-off rates are in the hand-over | 0.2 | held: D7 wording approved by the advocate; D14 |
| 132.92 | 4 | `pex152` | Plansy | 11 | First reading of real numbers: the measures in 3e against their targets, the first experiment's result, and new targets | `docs/product/13-metrics.md`, a short note in `knowledge/research/` | pex133 | deep | cloud, server | Each measure has its real value, the target is kept or reset with a reason, and one next experiment is named | 0.3 | held: 4 weeks of beta data |

**Size.** Waves 7 to 10: 51 rows, about 19.5% of a week's usage [E]. Wave 11: 3 rows, about 0.7%.

**Order that gives a visible result soonest:** `pex90` to `pex92` (sources have owners and feeds are read by day), `pex96` (weeknights fill), then `pex105` to `pex109` (Explore, Tilly and the plan are joined), `pex115` and `pex116` (the first journey is proven), `pex134` (mute), then the rest.

**What must be built first from the Explore plan.** Wave 7 needs `pex11`, `pex13`, `pex17` to `pex19`, `pex22`, `pex25`. Waves 8 and 9 need `pex30` to `pex35`, `pex41` to `pex49`. So this addendum mostly runs after the Explore plan's waves 2 to 4. Only `pex96` and `pex130` can start today.

## 5. Decisions for Nilay

Numbered on from the Explore plan's D1 to D11.

| # | Decision | Options | Recommended | What waits for it |
| --- | --- | --- | --- | --- |
| D12 | The weekly cap on alerts we start. Today's built limit is 1 a day and 5 a week | (a) 3 a week for the first 8 weeks of the beta, 1 a day, raised only if turn-off stays under 2%. (b) Keep 5 a week. (c) 2 a week | **(a)**. Trust is cheaper to keep than to win back | `pex135` (the setting's value) |
| D13 | Friends' activity as a trigger | (a) A Sunday card in the app only. (b) Also a push, off by default, for people who switch it on. (c) None | **(a)** now; (b) only if the recap experiment (X8) shows people want it | `pex137` |
| D14 | Alerts for new events that fit saved tastes | (a) Build now, off; switch on at the beta for people with the personalisation consent, one a week. (b) Saved places only, as today. (c) Later | **(a)** | `pex136`, `pex151` |
| D15 | "Tell me when one shows up" | (a) Build now: it turns a miss into a reason to return, and it tells the curator what to find. (b) Later | **(a)** | `pex114`, journey J10 |
| D16 | Reading feeds by day, every 3 hours, as well as at night. Feeds only; pages stay nightly. Requests are small and polite | Yes / no, nightly only | **Yes.** Without it "live within 6 hours" cannot be met | `pex92`, `pex101` |
| D17 | Experiments in a small beta | (a) One at a time per screen, two full weeks each, read as a direction until 400 people an arm. (b) Wait for 1,000 weekly actives. (c) None; decide by judgement | **(a)** | `pex138` to `pex141` |
| D18 | The first targets for the new measures: D1 25%, plans per weekly active user 0.5, share rate 70%, Ask to plan 15%, Explore sessions ending in an action 35%, Ask to shared plan under 3 minutes | Accept as first guesses / change any | **Accept**, and reset after 8 weeks of data as `13` says | `pex130`, `pex133` |
| D19 | Automatic quietening: pause an alert type for 28 days after 3 unopened; stop win-back after 2 | Yes / no / other numbers | **Yes** | `pex135` |
| D20 | Who is the curator, the owner of the morning desk page, until someone is hired | (a) Nilay, about 10 minutes each morning, until the beta. (b) A named part-time person from the beta. (c) Nobody; the page is read weekly | **(a) then (b).** A check with no owner is not a check | `pex90`, `pex102` |
| D21 | Where this queue goes | (a) Copy `pex90` to `pex152` into the agency build plan behind the Explore plan's rows, tier 4. (b) Move the mute, quietening and honest-design rows (`pex134`, `pex135`, `pex142`) ahead of the beta as must-haves. (c) Both | **(c)** | The whole queue |

**Also confirm:** "addictive" is measured by crews that plan in 2 of the last 4 weeks and by nights that happened, not by time in the app. No row here aims at minutes or daily opens.

## 6. Risks and how each is reduced

| Risk | How it is reduced |
| --- | --- |
| The loop is tidy but the hub is thin, so answers disappoint | Wave 7 comes first. The thin-city count and the coverage test show the real state before any alert is switched on. Tilly says "nothing found" rather than padding |
| Alerts feel like spam | Lower cap in the beta (D12), one-tap mute, automatic quietening, turn-off rate as a guardrail on every experiment |
| Friends' activity feels like being watched | Each friend's own sharing setting; in-app only; the advocate checks the words (D7 of the Explore plan) |
| Experiments mislead on small numbers | One at a time, two weeks, a floor of 400 an arm before a winner is called, a 10% group that sees none |
| Journey tests pass on made-up data but the real app differs | Two screen walks on the phone (`pex126`), a walked review (`pex127`), and seven real nights for the data (`pex101`) |
| Two rows edit the same file | The After column orders every shared file: `schedule.py`, `monitor.py`, the notify catalogue, the Explore and Ask screens |
| The day pass annoys a site | Feeds only, a conditional request first, the same 5-second gap per host, and the block rule that stops a source on any push-back |
| The queue is long: 54 rows on top of 57 | D21 (b) pulls three must-haves forward. Waves 9 and 10 can slip without blocking the beta |
| Cost creeps in | No row needs a key. The experiment switchboard, the alerts and the tests all run on what exists |
