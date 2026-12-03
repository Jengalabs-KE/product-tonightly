# 18. Data flywheel and warehouse

Everything the discovery agents (`16`) and the finder (`17`) collect, and everything people do in the app, feeds one loop. This is why Plansy gets better every day.

## The loop, in words

1. **Discovery agents and the finder bring in places and events** (and their changes: openings, closures, prices, sold out).
2. **They fill the feeds** (`05`): Events tonight, New this week, Opening soon, This weekend, Business this month, Right Now. They also bring the outside signals behind the buzz label (`19`): mentions, ticket pressure, forwarded posters.
3. **People use them**: search, save, suggest, vote, book, go, review, share.
4. **Their actions become signals**: what people like, what groups pick, what nobody could find.
5. **Signals train the models**: taste profiles, group taste merge, "people like you", quality and freshness scores, ranking weights.
6. **Better models make better feeds, suggestions and group picks**, so more people plan here.
7. **Demand signals steer discovery**: unanswered searches ("kids' birthday venues in Westlands") tell the agents what to look for next, and tell venues what people want.
8. **Retention actions** (alerts, Thursday weekend plans, crew birthdays, group memory) bring people back, which adds more signals.
9. **Venues see the demand** and claim their pages, keep data fresh and add deals, which improves step 1.

## The warehouse

A warehouse we own, separate from the app database, loaded continuously. Main rule: **we keep history**. Every table that changes keeps every version with valid-from and valid-to dates, so we can answer "when did this place open, what did it cost in March, how often did this promoter cancel?"

### Main tables

| Table | One row per | Key fields | History |
| --- | --- | --- | --- |
| places | Place | IDs (ours, Google, Overture, OSM), name, category, location, area, status, price band, booking method | Every change versioned |
| place_field_sources | Place × field × source | Value, source, licence class, fetch time, confidence | All versions; purge by source possible (`08`) |
| events | Event (and series instance) | Title, category, venue, start, end, price tiers, ticket URL, status, age limit | Every change versioned (status changes kept) |
| event_sources | Event × source | Source URL, first seen, last checked, extraction evidence, confidence | All versions |
| sources | Source (site, account, vendor, feed) | Type, risk tier, reliability score, opt-out flag | Versioned |
| venue_changes | Change | Place, type (opening, closing, new menu, moved), date, source | Append-only |
| prices | Place or event × item | Item (dish, drink, ticket tier, deal), price, currency, date seen | Append-only |
| deals | Deal | Place, terms, days, valid dates | Versioned |
| users | User (pseudonymous ID) | Signup date, city, consent flags | Versioned; deleted on request |
| taste_profiles | User × date | Taste vector, top tags, diet and allergy flags (separate, restricted) | Daily snapshots, 12 months |
| groups and plans | Group, plan | Members (pseudonymous), occasion, window, candidates, votes, result, booking outcome | Append-only |
| bookings | Booking | Route, timings, outcome, party size | Append-only |
| reviews | Review | Place, ratings, tags, verification level, text (ours only) | Versioned |
| searches | Finder request | Parsed intent, level used, results shown, clicked, answered or not, cost | Append-only, raw text kept 90 days then dropped |
| interactions | Event in the app | See tracking plan | Append-only, 24 months then aggregated |
| demand_signals | Area × category × week | Unanswered searches, saves without supply, booking failures | Aggregated, anonymous |
| buzz_observations | Item × source × channel × day × outside account | Mentions, voices, engagement, ticket signal, self, paid and suspect flags (`19`). No link, account fingerprint, handle or phone number reaches the warehouse | Every version kept; purged with its source |
| fact_buzz_daily | Item × source × channel × day | Observations, voices, mentions, engagement, self, paid and suspect rows, ticket signals. Lets us check which sources make buzz labels and tune the weights | Rebuilt nightly from the lake |

The warehouse worker also runs the hourly buzz job (`buzz-hourly`, `19` step 3). It rebuilds the labels in the database through `wh_export.refresh_buzz_hourly` and logs each hour in `ranking.buzz_runs`. Nothing from it reaches the lake.
| costs | Day × service | Spend on maps, vendors, messaging, models, search | Append-only |

Sensitive fields (allergies, diet, faith, exact location, contact hashes) sit in a restricted area with stricter access and are never used in demand data sold or shown to venues.

## Event tracking plan

Every event carries: pseudonymous user ID, session, time, platform, app version, city, screen, and, where relevant, place ID, event ID, plan ID. No names, phone numbers or exact coordinates in the event stream (area only).

| Area | Events |
| --- | --- |
| Onboarding | signup_started, signup_completed, consent_given/declined (per type), taste_picked, allergy_set |
| Discovery | feed_viewed (feed name), card_impression, card_tapped, place_viewed, event_viewed, filter_used, map_opened, outbound_link_tapped (ticket or venue, with affiliate flag) |
| Finder | ask_submitted (text or voice), ask_level_used, ask_results_shown, ask_result_tapped, ask_no_result, ask_clarified, ask_report_wrong |
| Saves and social | place_saved, list_created, follow, reaction, comment, share_to_whatsapp |
| Group | plan_created, invite_sent, invite_opened, web_guest_joined, availability_answered, cant_make_it, suggestion_added (source), concierge_pick_added, vote_cast (type), swipe, plan_locked (how), replan_started |
| Booking | booking_requested (route), booking_confirmed, booking_declined, booking_no_reply, waitlist_joined, ticket_link_tapped |
| The night | reminder_sent, leave_now_tapped, running_late, ride_link_tapped, home_safe_confirmed, bill_split_started, payment_requested, payment_completed |
| Reviews | review_started (type), voice_recorded, review_posted (verification level), review_edited, review_reported |
| Retention | alert_sent (type), alert_opened, thursday_plan_shown, thursday_plan_accepted, memory_viewed |
| Venue side | listing_claimed, listing_edited, menu_uploaded, booking_replied, takedown_requested |
| Data ops | item_discovered (source), item_auto_published, item_queued, item_approved, item_rejected, item_corrected, item_cancel_detected |
| Buzz (V1, with the label) | buzz_label_shown (kind), buzz_sheet_opened, buzz_source_tapped |

## Model training plan

| Model | Trained on | Used for | Cold start | How we evaluate |
| --- | --- | --- | --- | --- |
| Taste profile (per user) | Onboarding picks, saves, votes (Love/Yes/No), visits, reviews, finder requests, dwell time | For You, suggestions, member score T in `04` | Onboarding picks and city popularity | Offline: predict next save and vote (ranking accuracy); online: save rate, vote agreement |
| Group taste merge | Past plans: candidates, votes, final pick, post-visit ratings | Concierge picks (D10), group score | Average of members' profiles | Share of plans where the concierge pick wins or gets no "No"; group post-visit rating |
| "People like you" | Co-saves, co-votes, co-visits | Bubble relay (`05`), "people with your taste liked this" | Follows and onboarding similarity | Click and save lift against a control |
| Place quality score | Our reviews (trust-weighted), verified visits, return visits, booking no-shows, third-party ratings as a fading prior | Q in `04`, feeds | City average plus third-party prior | Agreement with later verified reviews; complaints |
| Freshness and reliability | Source corrections, cancellations, venue confirmations | Confidence in `16`, freshness labels | Fixed starting values per source type | Correction rate per source |
| Event attendance prediction | Saves, plans, ticket taps, past events of the promoter | Ranking of Events tonight | Category and venue averages | Did predicted busy events get more plans? |
| Buzz weights (`19`) | `fact_buzz_daily` against plans, bookings and sold-out events that followed | Buzz label thresholds and weights; later, whether buzz should rank | Hand-set weights in `19` | Do labelled items get more plans and fewer "it was dead" Takes? Share of labels from each family |
| Ranking weights | All of the above, per feed | Feed scoring (`05`) | Hand-set weights in `05` | A/B tests on the metrics in `13` |
| Booking reply time (per venue) | Booking logs | Bookability A in `04`, timers in `07` | Category averages | Prediction error in minutes |
| Wait-time estimate (V1) | Waitlist logs (ETA reuse) | Quoted waits | Server estimates, ETA method | Error against actual seating time |

Rules:
- Models never train on allergy, faith or health data except to filter (hard limits).
- No model uses third-party review text as training data for our own rating.
- Retrain weekly at MVP; daily for ranking once volume allows. Every model change is A/B tested before full rollout.

## Retention actions and triggers

| Action | Trigger | Channel | Limit |
| --- | --- | --- | --- |
| New event at a favourite place | A saved or often-visited place gets a new verified event | Push | Max 1 a day for this type |
| "A new rooftop opened near you" | New opening in the user's areas that fits their taste above a threshold | Push, New this week | Max 2 a week |
| Opening soon | A place the user would like announces an opening date | Push the day before | |
| Price drop or deal | A saved place or event gets a deal or lower price | Push | Max 2 a week |
| Tickets on sale | A followed artist or promoter's event goes on sale (V1) | Push | |
| Thursday weekend plan | Every Thursday 4pm, for each active crew: "3 ideas for Saturday, start a plan?" | Push; on WhatsApp instead for users who opted in (marketing consent and WhatsApp), with the marketing template `weekend_ideas`, once Meta approves it (founder decision #14, 30 Nov 2026) | Once a week, skippable per crew |
| Crew birthday reminder | A crew member's birthday (only if that member shared it) 10 days ahead | Push to the other crew members | Once per birthday |
| Group memory | 1 month after a great night (high group rating) | Push: "Back to [place]?" | Max 1 a month per crew |
| Year in review | Mid December | In app, shareable | Yearly |
| Review nudge | Morning after a plan | Push | Once per plan |
| Win-back | No open in 21 days | Push with one strong idea | Once every 3 weeks |

Global limit: no more than 1 push a day and 5 a week per user, all types; quiet hours 11pm–9am except plan-of-tonight messages. Each type can be turned off.

## Privacy

- **Consent:** tracking for personalisation is explained at signup; users can turn personalisation off (feeds then use city popularity). Location, contacts and microphone have their own consents (`12`). Birthdays are shared only by choice.
- **Pseudonymous warehouse:** user IDs in the warehouse are pseudonymous; the key to real identities is held separately.
- **Retention:** raw finder text 90 days; raw interaction events 24 months then aggregated; voice notes deleted after the review is posted (7 days if not); deleted accounts removed from the warehouse within 30 days (aggregates stay).
- **Anonymised demand data:** what venues see (or what we may one day sell) is aggregated by area, category and week, with a minimum of 20 distinct users per cell, never individual behaviour, never sensitive fields.
- **Data rights:** download, correction and deletion include the warehouse (`12`).
- **Third-party data:** vendor-sourced data stays in its own source tables so it can be purged by source (`08`).
