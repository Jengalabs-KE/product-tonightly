# 21. Trending and good for

Written 3 Dec 2026 for build-plan row `pbp02` (`plan/PLANSY-BUILD-PLAN-2026-12-03.md`, section 4). A spec only: no code.

**What a person gets.** On Explore, a Trending tab shows what is busy **now**, **tonight** and **this weekend**, for events, places and, later, things to do. Every row says why, in one short line, from real counts: "6 crews booked here this week", "Booked out last Saturday. Book ahead." On any place or event, up to three **good-for** chips say what it suits: date night, big groups, birthdays, work drinks, families, cheap eats, live music, late night, quiet talk, outdoor. Tap a chip and see the evidence, one line per kind of proof, each with a link. Ask Tilly "birthday for 8 tonight" and the answer uses the same chips and the same trending reasons. Tap "Book a table for 8" and the booking carries those reasons, word for word, to the venue request and the Booked pass.

**What this doc owns, and what it does not.** This doc builds on the Explore spec, doc `20` (`docs/product/20-explore-and-things-to-do.md`, row `pex02`, branch `oracle/pex02`). It adds only what is new for trending and good-for. It defines none of the following a second time; it cites them:

| Owned by | What | Where |
| --- | --- | --- |
| Doc `20`, part 2 | Day parts, the city day, every time window (Now, Today, Tonight, a picked day, This weekend), holidays, weather, the ranking sum, hard limits and the mix rule | `ranking.window()`, `app_config` `explore.time`, `ranking.explore` |
| Doc `20`, part 3 | The one Explore request and reply, the card shape, "Why this?" | `GET /explore`, `find_things` |
| Doc `20`, part 4 | The reason-code scheme (a code, an exact sentence, when it shows, whether it is personal), the night and day orders, at most 2 reasons on a card, the sensitive list, the rules for personal reasons | `packages/ranking/src/why.ts` (`pex34`) |
| Doc `20`, part 5 | Tilly's tools, the allow-list and the refused-host list | `services/agents/src/finder`, `live/` |
| Doc `20`, part 6 | The consent map for every personal signal: taste, saves and Takes as taste, follows, friends going or saving, what you asked Tilly, distance, seen history | `consents`, `ranking.affinity`, `ranking.item_seen` |
| Doc `20`, part 7 | The migration timestamp rules and the files of `pex20` to `pex50` | `supabase/migrations/2026120612…`, `2026120712…` |
| Doc `19` | The buzz label: Selling fast, Talked about, Saved on Plansy; its counts, caps and rounding | `ranking.buzz`, `ranking.buzzText()` |
| Branch `oracle/pltrend` | The built hourly Trending job, its lists, its admin queue and `GET /trending` | `ranking.trending_*`, `packages/ranking/src/trending.ts` |

Where this doc needs one of those, it says "as doc `20` part N" and adds nothing to it.

**Decisions this spec assumes** (section 8 of the plan): 8 (no Google-derived text, ever), 10 (the night model may read our own Takes; held), 20 (the 10 tags), 21 (outside buzz may change Trending order only, by a weight in settings), 22 (a person publishes; a rule later, held), 23 (least different people: 3, 8, 15 by stage), 24 ("booked out" from venue replies, with opt-out), 25 (KES 1,000 a head; 8 people), 26 (the occasion goes in the venue request unless the organiser removes it), 27 (public list pages later, held), 40 (the curator owns the queues).

**Each rule, and where this spec keeps it.**

| Rule | Where this spec keeps it |
| --- | --- |
| Repo rule 1 (`docs/product/08`): official APIs, open data, feeds, partners, our own data; no scraping past bot checks, no logged-in reading; facts and links only; credit; takedown within 24 hours | Part 6 (every family names its source and what it never reads); part 10 (purge covers every new table) |
| No Google data as evidence (decision 8) | Part 6, "Never"; `place_review_excerpts` and `place_ratings_external` are never read for good-for |
| Social pages are never fetched; official APIs only, after Meta approval | Part 2 (the social signal is the official-API buzz row only); part 6, family 7 (off until approval and the legal read of `pbp05` question 1) |
| Kenya Data Protection Act 2019 and the privacy pack (`docs/legal`) | Part 9, the consent map; part 8 (no personal reason in a hand-off) |
| Hard limits (doc `07`: allergies, diet, faith, age, budget are never traded away) | Part 7, "Order in Explore and Tilly"; part 5, "Never" column; part 8 (limits kept on the server, never returned; the agent re-reads them) |
| Section 5d, no dark patterns | Part 3 (no countdowns), part 4 (numbers only from stored rows, rounded down), part 2 (nothing paid) |
| Doc `19`: buzz is a label and its own score | Part 2 (buzz feeds Trending only through decision 21's weight); part 4 (no reason repeats a buzz label) |

## 1. Windows

**Trending uses doc `20`'s windows, and only those.** The three lists are doc `20`'s `now`, `tonight` and `weekend`, worked out by `ranking.window()` in city time with doc `20`'s holiday and edge-case rules. This doc adds no window and no new meaning of any window.

### What may be on each list

An item is on a window's list when it passes doc `20`'s time fit for that window **and** its trending score passes the guards in part 2.

| List | Events | Places | Things to do (`pbp119`) |
| --- | --- | --- | --- |
| Trending now | As doc `20`'s `now` window | As doc `20`'s `now` window | As doc `20`'s `now` window |
| Trending tonight | As doc `20`'s `tonight` window | Open for at least 60 minutes in the window (doc `20`'s day-part rule) | As places |
| Trending this weekend | As doc `20`'s `weekend` window | Open in the window on at least one of its days | As places |

- **No starting point.** A Trending list is for a city or an area, so it has no starting point. Doc `20` says what that means for `now`: travel counts as neutral and its travel limit is not applied.
- **The score is one 7-day score.** The built job (`pltrend`) scores each item on the last 7 days of signals. Each window list starts from that score, keeps the items that fit the window, and adds the aimed lift of part 2. The unfiltered 7-day list stays for the admin queue only. It is never shown under a window name, so "now" means one thing everywhere.
- **Area lists** (`pbp35`). An area with 5 or more items on a window's list gets its own list. With fewer, the city list is returned and the reply says "All of {city}". The city comes from the request, never from code.
- **Leaving a list.** Sold out, cancelled and ended items leave every list in the same hourly run (as built). An item that only fell below the guards keeps its published entry for 3 hours (`pbp32`, `grace_hours`), so a list does not flicker.

### The Today shelf title

The Today tab's "Trending in {city}" shelf (`pbp55`) picks one list by the clock, in city time:
1. From 15:00 to the end of the city day (doc `20`): **Tonight**.
2. Otherwise, from Thursday 12:00 until doc `20`'s weekend window ends: **This weekend**.
3. Otherwise: **Now**.

The shelf only picks which of doc `20`'s windows to read. It does not change them.

## 2. Signals

**One table of signals.** Rows 1 to 6 are built (`pltrend`, `ranking.trending_inputs()`). Rows 8 and 9 are built by `ps22`. Row 7 is new.

| # | Signal | What counts | Read from | Weight (settings) | One voice |
| --- | --- | --- | --- | --- | --- |
| 1 | `save` | A save of the item | `saves` | 2 | One per person, item and day |
| 2 | `take` | A live Take on the item | `takes` | 3 | As 1 |
| 3 | `rsvp` | A person "in" on a Plan whose result picked the item | `plan_results`, `pitches`, `plan_members` | 4 | As 1 |
| 4 | `link_out` | A ticket or venue link tap | `events_raw` (`outbound_link_tapped`, `ticket_link_tapped`) | 1 | As 1 |
| 5 | `buzz_mention` | Outside voices: press, forwarded posters, and, after Meta approval, official-API posts by other accounts. Never self, paid or suspect rows | `ranking.buzz_observations` (doc `19`) | `buzz_weight`, default 1 (decision 21; `pbp39`). Setting it to 0 removes outside buzz from the Trending lists in one change. **Only the Trending lists read this signal.** Explore, search and Tilly never do (part 7, "Order in Explore and Tilly") | One per outside account, outlet or forwarding person per day (doc `19`) |
| 6 | `new_source` | A newly found listing source for an event | `event_sources` | 2 | One per source |
| 7 | `booking` (**new**, `pbp34`) | A booking that reached `confirmed` | `bookings`, `booking_events` (`to_state = 'confirmed'`) | 4 | One per crew, place and day. A booking with no Plan counts its organiser as a crew of one |
| 8 | `pitch` (`ps22`) | A person pitched the item in a Plan. Never Tilly's pitches, withdrawn pitches, or a pitch whose pitcher is gone. Once per Plan, at its first pitch, so the count is a count of Plans | `pitches` | 2 | As 1 |
| 9 | `pick` (`ps22`) | A Plan's result picked the item. One per Plan: only its latest result counts. A cancelled or expired Plan does not count. Counted as the organiser | `plan_results`, `plans`, `pitches` | 3 | As 1 |

All weights, the 7-day window and the half-lives (24 hours for events, 48 for places, as built) live in `app_config` `ranking.trending_now`.

**Plan signals count as one kind.** `rsvp`, `pitch` and `pick` all come from Plans, and one Plan can give all three. So for "at least 2 different signals" and for the one-signal share cap they are one kind. One Plan alone can never put an item on the list.

**Small Plan counts are never shown.** A `pitch` or `pick` count under 3 still counts toward the score, but is left out of the reasons the admin queue and the app show. Only counts leave the database, never a Plan, pitch or person.

### Lift: one score that means "rising above normal" (`ps22`, T22)

A raw count always puts the same big venues on top. So the score is the **lift**: how far an item is above its normal level.

- **Level** = the item's plain weighted count over a stretch of time (no decay), with one bound: the **Plan part** (RSVPs, pitches and picks together) counts at most 13 for each different Plan behind it (a pick, a pitch and two RSVPs). So one big Plan cannot carry an item, and a rise in the number of Plans shows. A Plan that grows past that size adds nothing more. Saves, Takes and the other kinds are not capped.
- **Recent** = the level in the 7-day window.
- **Own normal** = the level in the 28 days before the window, divided by 4 (one week's worth). `baseline_days` in `app_config` changes the 28. Recent and normal are counted by the same rule, so a rise in an item's biggest signal shows in the lift.
- **Category normal** = the mean own normal of the items with history of the same city, kind and category.
- **Normal** = the item's own normal when it has history; its category's normal when it has none (0 for an empty category).
- **Lift** = (recent + 5) / (normal + 5). 1 means "as usual". The 5 keeps small counts calm and stops a zero normal from giving an endless score.

The guards above (least count, two kinds, least people, trust) apply first. Lift never lets an item past them. Between equal lifts, the decayed, capped sum (the old score, called `heat`) decides. The share cap applies to `heat` (the floor and the tie-break, and the score when there is no baseline); in the lift only the Plan part is bounded, as above. Other than Plan signals, one signal can raise the lift alone once an item has passed the guards.

Why the item's own normal, not the average of its own and its category's: in a category with one big venue, the average lifts every small place's normal far above its real level, so a small bar that doubled would score below a big venue at its usual level. The category's normal is used only where the item has no history of its own.

**Three rows.** Each scored item is in exactly one:

| Row | Rule |
| --- | --- |
| Trending | Has history, and lift 1.2 or more |
| New and rising | No history before the window (every new place and almost every event) |
| Reliable | Has history, and lift below 1.2 |

The rows are worked out (`splitTrendRows` in `packages/ranking`) but not yet stored or shown. The screens come in P3 and P4.

**Score units changed.** The stored `score` is now a lift (about 1 for "as usual"), not a sum of weighted counts. `auto_publish_score` (off by default) is therefore in lift units: a threshold of 3 means "three times its normal level". The jump hold (`jump_factor`) also compares lifts once a day of lift scores exists.

### Aimed signals

A signal is **aimed** at a window when it points at that window, not just at the item:
- **Tonight:** an RSVP or booking whose Plan date or booking slot falls in tonight's window; a save or link tap of an event that is on tonight.
- **This weekend:** an RSVP, booking or save made since Monday 05:00 (city time) for a Plan, slot or event inside the weekend window.
- **Now:** none. Now uses the plain score.

An aimed signal counts `aimed_lift` times (default 1.5) on that window's list only. It never changes the 7-day score or another list.

### Guards

| Guard | Rule | Row |
| --- | --- | --- |
| Trust | Only active accounts with trust 0.3 or more count (as built) | built |
| Least different people | `min_people`: 3 in the closed beta, 8 in the open beta, 15 at launch (decision 23). People, outside voices and listing sources each count once (as built) | `pltrend`, `pbp32` |
| No single signal carries an item | At least 2 different signals and a raw count of 5 (as built). New: no one signal may give more than `max_signal_share` (default 0.6) of an item's score; the excess is dropped | `pbp32` |
| A person publishes | Every new item waits in the admin queue (decision 22). One publish covers all three windows (`pbp33`). The score rule (`pbp133`) is held | built, `pbp33` |
| Jumps | A score 10 times or more the item's score 24 hours before (`jump_factor`) is held for a person, even once the score rule is on | `pbp32` |
| Venue opt-out | A venue on `ranking.buzz_optouts` never trends (as built). A venue may also opt out of the "booked out" line alone (part 3) | built, `pbp34` |
| Paid | Nothing a venue pays for, claims or subscribes to enters any signal, weight or list (section 5d) | all rows |

**A small beta, said honestly.** Short or empty lists are correct. Each screen says so (plan section 4c). We do not lower a guard to fill a list.

## 3. The "booked out" rule

**What it tells a person.** "This place filled up recently on a night like the one you want. Book ahead." It is a fact about the past, with its date. It is never a countdown and never a claim about tonight.

### When it is true

For one place and one **evening** (the night half of one city day, as doc `20` defines the halves), "booked out" is true when **any** of these holds:

| Cause | Rule | Source line in the sheet |
| --- | --- | --- |
| Venue replies | 2 or more `full` replies to our booking requests for that evening, from 2 or more **different organisers** | "Plansy booking requests, {weekday} {d Mon}" |
| Venue's own feed | A partner feed or the claimed venue's console said "fully booked" for that evening | "{Venue} said so, {d Mon}" |
| Ticket page (events in a series) | The ticket page of a session in the same series said "sold out" for that evening, read by our polite reader or a partner feed | "{Seller}, checked {d Mon}" |

- A `full` reply is the booking reply reader's own kind: `ReplySchema` in `services/agents/src/booking/reply.ts` reads "fully booked", "we are full", "no space", "no tables" and "hakuna nafasi" as `full` (checked in `pbp05`, question 4). A plain "no", "another time" or no reply never counts.
- One organiser asking twice counts once. Two requests in one Plan count once.
- A venue on `ranking.booked_out_optouts` never shows the line, from the next hourly run.

### How long it shows

From the end of that evening (05:00 the next city day) for 7 days (decision 24; `pbp34` test). Then it goes. The words name the evening:
- the evening just past: "Booked out last night. Book ahead."
- two to seven city days ago: "Booked out last {weekday}. Book ahead."
- for a series that sold out: "Sold out last {weekday}. Get tickets early."

### Where it is kept

- `ranking.full_replies` (new): place, evening date, a keyed fingerprint of the organiser (never their id), party-size band, when. Written once per `full` reply by the booking agent through `ranking.record_full_reply()`. Kept 35 days.
- `ranking.booked_out` (new): one row per place or series and evening that is true, with the cause, the count of organisers or the source, the source ids, and the end time. Rebuilt in the hourly Trending run.
- Nothing about a booking, a message or a person leaves these tables. The public sees only the sentence.

## 4. Reason codes with sentences

**The scheme is doc `20`'s** (part 4): every reason is a code and an exact sentence, built in code from stored rows, never by a model. This part adds two groups of codes, **Trend** and **Good for**, and says where they sit in doc `20`'s orders. Where doc `20` already has a code for the same fact, this doc uses it and adds nothing:

| Plan section 4a reason | Code used | Owner |
| --- | --- | --- |
| Friends: "3 friends are going" | `friends.going`, `friends.saved` | Doc `20` (personal; consent map row "Friends going or saving") |
| Selling fast | `buzz.label` (Selling fast) | Docs `19` and `20` |
| New | `new.this_week` | Doc `20` |

### New codes

`{count}` is printed by `trendCount()` (`pbp37`): below 10 the number stands ("6"); from 10 it is doc `19`'s `countText()`, rounded down with a plus ("40+", "120+"). Every printed number is a stored count (`pbp37` property test; the nightly audit `pbp118`).

| Code | Exact sentence | Shown when | Personal? |
| --- | --- | --- | --- |
| `trend.on_list` | "Trending {now · tonight · this weekend}" | The item has a published entry and is on that window's list | No |
| `trend.booked_out` | "Booked out last night. Book ahead." or "Booked out last {weekday}. Book ahead." | Part 3 | No |
| `trend.sold_out_last` | "Sold out last {weekday}. Get tickets early." | Part 3, for the next session of a series | No |
| `trend.booked` | "{count} crews booked here this week" | 5 or more crews with a confirmed booking in 7 days | No |
| `trend.going` | "{count} people are in on plans here this week" | 10 or more people "in" on Plans that picked it, in 7 days | No |
| `trend.saved` | "Saved by {count} people this week" | 15 or more people saved it in 7 days, **and** the item's buzz label is not "Saved on Plansy" (the same fact is never said twice) | No |
| `trend.social` | "{count} posts on Instagram this week" | 20 or more counted mentions from 3 or more accounts, **only** from official-API rows. Before Meta approval no such row exists, so it cannot be built (`pbp37` test) | No |
| `trend.press` | "In {n} city guides this week" | 2 or more outlets (doc `19` press rows) | No |
| `trend.rising` | "Up {n} places since yesterday" | The item rose 3 or more places on the same window's list since the run 24 hours before | No |
| `goodfor.tag` | "Good for {tag}" ("Good for big groups") | The tag's level is Fact, Checked or Strong and it is shown (part 7) | No |
| `goodfor.may_suit` | "May suit {tag}" | The level is Likely. Only in "People also say" on the item's page and in Tilly's wording. **Never** a card reason, a pill or a filter match unless "Include likely" is on | No |
| `goodfor.venue_says` | "The venue says: {fact}" | A claimed venue's own fact, in our words, including its own hours or price a head when no independent source agrees (part 6, family 4 rule). Only on the item's page. Never a chip, a card reason or a filter match | No |

Every new code is non-personal. The only personal reasons on any trending or good-for screen are doc `20`'s friends codes, under doc `20`'s rules.

### Where the new codes sit

- **Explore cards, search and Tilly's cards** use doc `20`'s night or day order with two inserts:
  - `goodfor.tag` is the first code of doc `20`'s Fit group. When the request names a good-for tag, the matching `goodfor.tag` moves up to right after the Time group.
  - A **Trend** group sits right after doc `20`'s Taste group: `trend.on_list`, then `trend.booked_out`, then `trend.sold_out_last`. The other trend codes show only in the sheet.
- **The Trending tab, the Today shelf and the "Why it's trending" sheet** use the **trending order**: Trend (`trend.booked_out`, `trend.sold_out_last`, `trend.booked`, `trend.going`, `trend.saved`, `trend.social`, `trend.press`, `trend.rising`), then Friends, then New, then doc `20`'s night or day order from its Time group. `trend.on_list` is not used here: the list already says it.
- **At most 2 reasons on a card, one per group** (doc `20`).
- **The "Why it's trending" sheet** lists every reason in the trending order, each with its count, source link and check time. Footer (plan section 4c): "Counted from real saves, plans, bookings and public posts in the last 7 days. Venues cannot pay for this."
- **The pill** (plan section 4c, the one-tag rule; `pbp54` helper): the first that applies of a warning flag (doc `20`'s `flags`), Selling fast, the `goodfor.tag` that matches the request, `trend.on_list`, the buzz label. A reason shown as the pill is not repeated in the why-line. On the Trending tab the trend pill is skipped.
- **Warnings win.** A card marked Sold out, Cancelled or Not re-checked yet shows no trend or good-for reason, as doc `19`'s `buzzAllowedWith()`.

### Evidence lines for the "Why good for…" sheet

These are not card reasons. They are the lines of the evidence sheet (`pbp50`, `pbp54`), one per family, each with its source link and date. The family numbers are part 6's.

| Code | Exact line | Family |
| --- | --- | --- |
| `gfe.take_picks` | "{count} Takes say so" | 1 |
| `gfe.take_text` | "{count} Takes describe it that way" | 2 |
| `gfe.groups` | big groups: "{count} groups of {size} or more went"; birthdays: "{count} birthday plans picked it"; work drinks: "{count} work outings picked it"; date night: "{count} date plans picked it" | 3 |
| `gfe.fact` | "Open till {HH:MM} on {weekday}s" · "About KES {amount} a head" (a food or drink price; never an entry price) · "Outdoor seating (OpenStreetMap)" · "Play area (OpenStreetMap)" · "{n} live-music nights in the last 8 weeks" · "Starts at {HH:MM}" · "Takes groups of up to {n}" | 4 |
| `gfe.team` | "Our team checked the venue's page, {d Mon}" | 6 |
| `gfe.social` | "{count} posts by other businesses mention it" | 7 |
| `gfe.press` | "In {n} city guides: {outlet}, {outlet}" | 8 |
| `gfe.licensed` | "{count} reviews from {partner}" | 9 |
| `gfe.against` | "{count} Takes disagree" | 1 and 2, against |

A `gfe.fact` line is written only for a value from a source that is not the venue (part 6, family 4 rule). A venue's own value never gets a `gfe.fact` line; it shows as "The venue says" on the page.

The sheet footer: "Counted from Takes, plans and public facts. Venues cannot pay for this." Then one button: **Not right**. A family line shows only when its count reaches its floor in part 6.

## 5. The 10 tags and their tag map

Decision 20 names ten tags. **No tag touches faith, health, sex, ethnicity, politics or who a place "is for".** None of the ten is on doc `20`'s sensitive list (`app_config` `ranking.sensitive`), and a test in `pbp41` proves it. Two more ("watching the game", "working from here") wait for a month of Takes (decision 20 (b)).

**Six reuse a tag that exists** in `tags` (seeded in `20261130100900_b08_10_reference_seed.sql`). **Four are new** (`pbp41`), added as `shared`.

| Key | Label | `tags.slug` | New? | Take picks that count (family 1) | What groups did (family 3) | Hard fact (family 4) | Events (`pbp48`) | Things to do (`pbp119`) | Never |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `date_night` | Date night | `good-for-dates` | No | `good-for-dates` | `plans.occasion = 'date'` with 2 people "in" | none | The venue's level at half weight | none | A place in the kids category |
| `big_groups` | Big groups | `big-groups` | No | `big-groups` | A confirmed booking, or a Plan with people "in", of 8 or more (`goodfor.big_group_size`, decision 25) | A thing to do whose largest group is 8 or more | Venue at half weight | Largest group 8 or more: Fact | |
| `birthdays` | Birthdays | `birthdays` | **Yes** (group `company`) | `birthdays` | `plans.occasion = 'birthday'` | none | Venue at half weight | none | |
| `work_drinks` | Work drinks | `work-drinks` | **Yes** (group `company`) | `work-drinks`; `after-work` at half weight | `plans.occasion = 'team_outing'` | none | Venue at half weight | none | |
| `families` | Families | `kid-friendly` | No | `kid-friendly`, `with-family` | none | A play area in open map data (`leisure=playground`) | `kids = yes` (`pex24`) and no age limit of 18 or more: Fact | "Good with kids" yes: Fact | An age limit of 18 or more; a club or adult venue; doc `20`'s age hard limit always wins |
| `cheap_eats` | Cheap eats | `cheap-eats` | **Yes** (group `price`) | `cheap-eats`; `budget` | none | A price a head at or under the city line (`goodfor.cheap_line`, KES 1,000 in Nairobi, decision 25), for food and drink places, **from a source that is not the venue** (part 6, family 4 rule). A price the venue entered alone is "The venue says" | Only when the category is food or drink (a food market, a food festival) **and** a sourced food or drink price a head is at or under the line: Fact. Free entry is not food: it never makes Cheap eats, and shows as doc `20`'s `price.free` | Only when it is a food or drink thing (a food market) **and** a sourced food or drink price a head is at or under the line: Fact. A free forest walk or museum day is never Cheap eats | A price with no source; free entry on its own; a ticket or entry price standing in for a food price |
| `live_music` | Live music | `live-music` | No | `live-music` | none | 3 or more live-music events at the place in 8 weeks, from our own `events` | Category or subcategory live music: Fact | none | |
| `late_night` | Late night | `late-night` | No | `late-night` | none | Hours open at 00:30 on a Friday or Saturday, **from a source that is not the venue** (part 6, family 4 rule), checked within 30 days. Hours the venue entered alone are "The venue says" | Starts at 22:00 or later, or ends after 00:30: Fact | Has doc `20`'s late day part: Fact | Hours older than 30 days (they become plain evidence, part 7) |
| `quiet_talk` | Quiet talk | `quiet-talk` | **Yes** (group `vibe`) | `quiet-talk` | none | none | Venue at half weight | none | A club; an event in the live-music category |
| `outdoor` | Outdoor | `outdoor` | No | `outdoor`; `rooftop` at half weight | none | Outdoor seating, a garden or a beer garden in open map data, or a park category | `setting` outdoor or both (`pex24`): Fact | Indoor or outdoor field is outdoor or both: Fact | |

- **Every "Hard fact" and "Fact" cell above follows the family 4 rule of part 6.** A stored value counts only when its winning source is not the venue itself. This covers hours, price, group size, play area, outdoor seating and any other stored field in the table, for places, events and things to do alike.
- **The map lives in data.** `good_for_tags` holds the ten keys, labels, slugs and order. The Take tags, their weights, the occasions, the size, the price line and the event rules live in `app_config` `goodfor`, per city where needed. A change needs no release.
- **The Take chip row** ("What was it good for?", `pbp58`) shows the ten labels and writes their slugs into `takes.tags`, as the tag picker does today. One tap; can be skipped.
- **Words in text** (family 2) come from the word list of `pbp07` (`ops/goodfor/lexicon.csv`): phrases for and against each tag, in English, Swahili and Sheng, with the negation words.
- **Open map tags.** `pbp05` (question 6) found that ingest maps only `playground` today. `outdoor_seating`, `beer_garden` and `live_music` are not mapped. `pbp43` adds them. Until then outdoor and live music come from other families.

## 6. Evidence families

Nine families, as plan section 4b. "Voice" is one person, crew, account or outlet. Weights and caps live in `app_config` `goodfor.families`; each family has its own on/off switch there.

| # | Family | What counts | Voice | Weight | Cap a tag | Half-life | Floor to show its line | Counts toward "2 families"? | On now? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Take picks | The tag picked on a live Take, or a tap on "What was it good for?" | A person | 1.0; 1.2 for a verified Take (`v2`, `v3`) | none | 365 days | 1 | Yes | Yes |
| 2 | Take text | Our own Take text marked "for" or "against" by the rules reader (`pbp44`), later by the night model on our own server (`pbp45`, decision 10) | A person (a Take counts once: a pick on the same Take wins) | 0.7 rules; 0.6 model | 6 | 365 days | 3 | Yes | Rules: after `pbp44`. Model: held (decision 10, `pbp131`) |
| 3 | What groups did | Part 5's occasions and group sizes, from Plans and confirmed bookings that picked the item | A crew (a keyed fingerprint of the Plan's crew, or the organiser alone) | 0.8 | 6 | 180 days | 3 crews | Yes | Yes |
| 4 | Hard facts | Part 5's facts, each from a stored field whose **winning source is not the venue itself** (see "The family 4 rule" below) | none (a fact) | Sets the level to Fact | n/a | Until the fact changes; hours older than 30 days stop being a Fact | 1 | Only when it counts as a plain voice (aged hours, part 7) | Yes |
| 5 | The venue says | A claimed venue's own facts ("groups up to 20", "kids' menu"), **and any stored field a chip reads whose winning source is the venue** (its hours, its price a head), until family 4 or 6 agrees | The venue | **0.** Shown only: it adds nothing to `for`, is not a voice and does not count toward "2 families" or "5 voices" | n/a | none | 1 | **No** | Yes. Shown as "The venue says" on the item's page, never a chip, never in any level. A venue cannot lift its own tag |
| 6 | Our team checked | A person confirmed it from the venue's own public page, with the link and date (`pbp16`, held on decision 4) | none (a check) | Sets the level to Checked | n/a | 180 days, then it needs a re-check | 1 | n/a | Yes, once `pbp16` runs |
| 7 | Public social posts | Posts by **other** business accounts naming the place, through the official API only, read for occasion words. Stored as tag, link and date; **never the caption** | An account | 0.5 | 1.5 | 90 days | 3 accounts | Yes | **Off.** After Meta approval (decision 7) **and** the legal read of Meta's section 12 (`pbp05`, question 1). Built on made-up posts (`pbp47`) |
| 8 | Press and city guides | "Best date spots" lists on sites cleared in plan section 2. Tag, link and date; never the words | An outlet | 0.8 | 2.4 | 365 days | 1 | Yes | Only cleared sites |
| 9 | Other review text | Text we hold a licence or written permission for | A reviewer of that partner | 0.5 | 3 | 365 days | 3 | Yes | **Off.** Held: `pbp135` |

**The family 4 rule (a venue never lifts its own chip).** A claimed venue's own answer wins the stored field (`20261130101700_b08_18_review_field_provenance.sql`, and the console, A3). So a field's winning value alone proves nothing. For each field a chip reads, `ranking.goodfor_own_refresh()` reads the field's provenance (`place_field_values`: field, value, source) and sorts every value by source:
- **Venue source** (the claimed venue or its staff, through the console, or a feed the venue itself pushes): shown as family 5, "The venue says". Never a Fact, never a voice, never counted.
- **Independent source** (open map data, a vendor, a partner feed not run by the venue, our own events from a seller, a team check): counts for family 4.
- **Source not recorded** for that field (provenance has no row, or the source cannot be named): treated as **not independent**. The field is shown on the item's page as plain information, adds nothing, and makes no Fact until a source is recorded or a team check (family 6) holds. An unknown source never counts as independent.

**When the venue and another source give the same value:** the independent row counts, on its own value and date. The venue's agreeing row adds nothing and the line cites the independent source. Taking the independent source down (a purge) drops the Fact at once, though the venue's value is still on the page.

**When they differ:** no Fact. The winning value (the venue's) shows as "The venue says" and the independent value is kept. The chip waits until the two agree or a team check holds.

**A venue's own events** (`events` entered or edited by a claimed venue) follow the same rule: their start time and price are venue-sourced unless a seller feed or a team check backs them.

**Trust.** A voice from an account with trust under 0.3 does not count. Between 0.3 and 0.5 it counts at half. (Same floor as Trending and doc `19`.)

**Never, in any family.**
- Google-derived text or ratings (decision 8). `place_review_excerpts` and `place_ratings_external` are never read for good-for.
- A caption, a post's text, an image or a review's words in any table. Only tag, direction, link and date.
- Anything read logged in, from a personal account, from Stories, or from any host on doc `20`'s refused-host list.
- A Take that is not live, is removed, or is not visible to everyone (part 9).
- Instructions found inside text. Text is data; a planted instruction changes nothing (`pbp15`, `pbp44`, `pbp45` tests).

## 7. Confidence rules

**For one item and one tag.**
1. Collect the evidence rows for and against. Each voice counts once per item and tag, in its strongest family. **Family 5 (the venue's own facts) is left out of every step below:** it has weight 0, is not a voice and is not a counting family, so a claimed venue cannot move its own level. (Check: 7 Take picks and 2 crews give for 7 + 1.6 = 8.6, confidence 8.6 ÷ 11.6 = 0.74, **Likely**, with or without the venue's fact. 4 picks give 4 ÷ 7 = 0.57, **Hidden**, with or without it. Required test, `pbp46`: both cases, and "venue-only is never a chip".)

**Required tests, `pbp46` (a venue never lifts its own chip):**
1. **Venue hours alone.** A claimed venue sets its Friday hours to 01:00 and no other source has hours: Late night is **Hidden**; the page shows "The venue says: open till 01:00 on Fridays". No chip, no filter match.
2. **Venue price alone.** A venue enters KES 900 a head and no other source has a price: Cheap eats is **Hidden**; "The venue says" shows it.
3. **Source not recorded.** Hours with no provenance row never make a Fact.
4. **Independent source agrees.** Open map data (or a team check) says open till 01:00 Fridays, checked within 30 days: Late night is a **Fact**, whether or not the venue says the same.
5. **They differ.** Venue says 01:00, open map data says 22:00 (or the reverse): no Fact.
6. **Purge.** The independent source is purged: the Fact goes in the same run, and the venue's value stays only as "The venue says".
2. Weight each row: family weight × trust × age (half-life of part 6).
3. Cap each family at its cap.
4. `confidence = for ÷ (for + against + 3)`. The 3 keeps one lone voice from looking certain (plan section 4b).
5. Pick the level:

| Level | Rule | Where it shows |
| --- | --- | --- |
| Fact | A hard fact from family 4 holds, from a source that is not the venue (part 6, family 4 rule) | A chip on the card and the page; matches filters. The sheet names the fact |
| Checked | A team check from family 6 holds | As Fact. The sheet names the check and its date |
| Strong | Confidence 0.75 or more, 5 or more voices, 2 or more families that count (part 6), and under a quarter against (against ÷ (for + against) < 0.25) | A chip; matches filters; Tilly says "good for" |
| Likely | Confidence 0.60 or more and 3 or more voices | The item's page only, under "People also say". Tilly says "may suit". Matches a filter only with "Include likely" |
| Hidden | Anything else | Nothing. We never show "not good for" |

**One family alone.** Take picks are people saying it in so many words. So family 1 alone may reach Strong when it has 8 or more voices and confidence 0.75 or more. With weight 1.0 that needs 9 picks and none against; 8 verified picks (weight 1.2) reach 0.76. Any other family alone never reaches Strong, because its cap keeps confidence under 0.75 (a cap of 6 gives at most 6 ÷ 9 = 0.67).

**Facts that age.** Hours from an independent source (the family 4 rule) checked more than 30 days ago are not a Fact. They count as one plain voice (weight 1.0) in family 4 until re-checked, and the card shows doc `20`'s flag "Hours may be out of date".

**A person checks** (decision 40).
- Every new Strong chip on the 200 most-viewed places waits for the curator before it shows (`pbp51`).
- Each week 50 shown chips are sampled at random. The curator marks each right or wrong. A family whose share right falls under 85% is switched off in `app_config` `goodfor.families` until fixed, and every level is recomputed (`pbp52`).

**Not right** (`pbp50`, `pbp52`).
- One report per person, item and tag. A second report from the same person changes nothing.
- 3 reports from trusted accounts (trust 0.5 or more) within 30 days hide the chip within the hour and send it to the curator.
- A curator reject hides the tag on that item for 90 days, unless the evidence for it doubles.
- A venue may dispute a chip; the dispute goes to the curator. A venue cannot delete evidence.

**Events** (`pbp48`) take tags from their own facts (part 5) and from their venue's level at half weight. An event with an age limit of 18 or more is never Families.

**Refresh.** All levels each night at 02:00 city time (`pbp46`). One item within 5 minutes of a new Take, a report or a curator decision. A purge recomputes every item it touched.

### Order in Explore and Tilly

Plan section 4d, in doc `20`'s request:
1. Doc `20`'s hard limits remove items first. A good-for level never brings an item back.
2. `filters.goodFor` (new, part 10) keeps items with every named tag at Fact, Checked or Strong. With `filters.includeLikely`, Likely items follow, after all the others.
3. `prefer.goodFor` and `prefer.trending` (new) add a small lift inside doc `20`'s sum, through two new parts in `ranking.explore.weights`: `good_for` and `trend`.
   - **Outside buzz never changes this order** (decision 21 lets it change the Trending lists only; doc `20` part 2: "Buzz is shown, not ranked"). The `trend` part is worked out from the **no-buzz score**: the item's 7-day trending score with signal 5 left out and nothing else changed (`ranking.trending_inputs()` returns it as `score_nobuzz`, kept on the entry beside `score`). `trend` = `trend` weight × the item's rank-share on that window's list built from `score_nobuzz` (1.0 for first, falling evenly to 0 for the last; 0 if not on it). The `buzz_weight` setting is not read here, so setting it to 0 or to 5 changes the Trending tab and does not change a single Explore or Tilly order.
   - `filters.trendingOnly` uses the same no-buzz list, so buzz cannot add or remove an item from an Explore answer either. A card's own `trend` field and "Trending tonight" line still say what the published Trending list says (shown, not ranked).
   - **The cap is a number.** Starting values in `ranking.explore.weights`: `good_for` 0.12 for Fact or Checked, 0.08 for Strong, 0.04 for Likely (the smallest gap between two levels is 0.04); `trend` at most **0.03**. A setting that puts `trend` at or above the smallest `good_for` gap is refused by the database. So trending never beats fit.
4. Doc `20`'s mix rule and Tonight rule then apply as written.
5. Tilly never turns Likely into "good for". It says "may suit" or "not confirmed yet" (`pbp67`).

## 8. The hand-off contract

When Tilly shows a place card, the card has one button: **"Book a table for {n}"** (plan section 3c). The tap writes a hand-off on the server and opens Booking details, filled in. The organiser taps **Send request**. That tap is the approval the booking rules need. No booking goes out without it.

**Only tables.** The booking agent books tables only (`pbp05`, question 5). An event card shows "Get tickets" and opens the seller's page. A thing to do shows its own booking link. Neither makes a hand-off.

### What a hand-off holds

| Field | Rule |
| --- | --- |
| `request` | The parsed Explore request (doc `20` part 3) with the good-for and trending parts of part 10. Kept as doc `20` keeps a parsed request: no typed words, no device position |
| `item` | One place id |
| `reasons` | Up to 4, in card order. Each: code, sentence, the facts it was built from, its sources with links, and the check time. **Never a personal reason**: no `friends.*`, `taste.*` or `distance.minutes`. **Never a private limit or budget either:** in a hand-off written from a Plan, `price.under_budget` is dropped, and no reason carries an amount taken from a member's private answers (a Plan's budget is the lowest member's private cap). A hand-off from a run keeps `price.under_budget` only when the budget is in the caller's own typed request, which the caller already knows. Built by the server; a client cannot send or change one |
| `goodFor` | The chips on the card: key and level |
| `trend` | Window and rank, if the item was on a list |
| `alternates` | Up to 2 more place ids from the same answer, each with its own reasons |
| `hardLimits` | **Server only.** The kinds applied (`allergy`, `diet`, `faith`, `age`, `budget`) are kept in the server's row for the draft check and are never returned: not by `GET /handoffs/:handoffId`, not in `GET /me/data-export`, not in the booking, the venue request or any reply. In a Plan of 2 or 3 a list of kinds would tell the crew one member's faith, diet or budget. The booking agent does not read this field; it re-reads each member's limits itself (see "What the booking agent must do") |
| `partySize`, `slot` | Set by the client in `POST /handoffs`, then checked against the request or the Plan (below). With no `slot`, the first open time in the request's window |
| `occasionLine` | "It's a birthday." when the request carries an occasion. In the draft by default; the organiser can remove it before Send (decision 26) |
| `createdBy`, `planId` | The caller, who must own the run or organise the Plan; the Plan, if any |
| `expiresAt` | 30 minutes after it was written. After that the app checks afresh and writes a new one |

### How it is written

`POST /handoffs` (`pbp68`) takes `{ runId, itemId, partySize, slot? }` or `{ planId, itemId, partySize?, slot? }`. It needs a signed-in account. **`partySize` and `slot` are the only fields a client sets besides the ids.** The server re-runs `find_things` with the stored parsed request, with the checked `partySize` as its `groupSize`, finds the item, and copies its card. If the item is no longer in the answer (ended, closed, over a limit), it refuses with the reason. The client sends no reason, chip, rank or limit.

**Who may use a run or a Plan.**
- **A run belongs to the caller.** A signed-in run is the caller's when its owner is the caller. A run made signed out belongs to that browser session (a secret session key, never in a URL or a reply). **At sign-in or sign-up the server claims the session's runs once:** it sets their owner to the new account and clears the session key, so a second account on the same device finds nothing, and a run is never claimed twice. Unclaimed signed-out runs expire after 24 hours. Any other run, whoever's it is, is refused as "not found", so nobody can copy another person's parsed request into their own hand-off.
- **A Plan needs its organiser.** `planId` is accepted only when the caller is that Plan's organiser, the Plan is open, and the item was picked for it or is in its answer. A member who is not the organiser is refused ("only the organiser can send a request"); they can suggest. The organiser is the `createdBy` of the hand-off.
- **Party size and slot are checked, not trusted.** `partySize` is a whole number from 1 up to the largest group the item takes and, when the request names a group size or the Plan a head count, it must be in the range the request or Plan allows (a request of "8" admits 8 only; a Plan admits 1 to the number of people "in" plus guests the organiser added). `slot` must be inside the request's window (doc `20`) and when the item is open. With a Plan and no `partySize`, the Plan's count is used. If a check fails the route refuses with the reason and writes nothing.
- **Required tests, `pbp68`:** another account's run, an unclaimed session's run from a different session, a non-organiser's Plan, a claimed run claimed again, an out-of-range `partySize` and a `slot` outside the window are each refused and write no hand-off; a run made signed out is accepted once after sign-in, with the party size asked after sign-in.

### What the booking agent must do (`pbp69`)

1. Start a draft from the hand-off.
2. Re-check hours, closures and every hard limit on fresh facts. For a Plan, the agent re-reads the members' limits from their own profiles on the server, at this step, and never from the hand-off. If a limit rules the place out, it stops (step 4) and says only "this place no longer fits the plan", never which limit or whose.
3. Keep the reasons unchanged, and show them word for word on Booking details, the Booked pass and "It's on", under "Why this place", with "when you picked it, {day} {HH:MM}". Counts are not re-counted.
4. Stop and say so if a fact changed: closed tonight, closed for now, over a limit. Offer the alternates.
5. Tell the venue the occasion only if the organiser left `occasionLine` in.
6. Send back what happened:
   - `confirmed` writes signal 7 (`booking`) for Trending and, for a party of 8 or more or a Plan with an occasion, a family 3 row for good-for.
   - A `full` reply writes `ranking.full_replies` (part 3), then the alternates are offered, each needing its own tap.
   - Any other decline offers the alternates. Nothing is written for trending.

## 9. The consent map

**Doc `20` part 6 is the consent map.** Every personal signal on these screens is one of its rows, used as it says:
- `friends.going` and `friends.saved` on Trending rows: doc `20`'s row "Friends going or saving" (personalisation **and** each friend's sharing setting). `pbp36` builds the counts for a list of items under that row.
- Taste, follows, seen history, distance: doc `20`'s rows, unchanged. Trending and good-for add no taste signal.

**What this doc adds** is not personal use. It is counts about a place or event, shown to everyone. Each new signal still needs a basis, a floor and a delete:

| Signal | Kept in | Used for | Basis | Floor before anything shows | When the person says no or deletes | On account deletion | Row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Take picks and Take text | `takes` (built); `good_for_evidence` holds the Take id, tag, direction, never the words | Good-for families 1 and 2 | The person chose to post a Take; the privacy notice says Takes "improve rankings" (`docs/legal/01`) | Family floors (part 6) | Deleting the Take or removing the tag deletes its rows (cascade) | Deleted with the Takes. If the person keeps Takes public as "Former user", the rows stay, re-keyed to the Take, with no link to them | `pbp41`, `pbp42` |
| Plans and confirmed bookings, as group facts | `good_for_evidence` with a keyed crew fingerprint; never a person, Plan or booking id in a public read | Good-for family 3 | Counts that cannot identify a person (`docs/legal/01`: "Counts that cannot identify you stay in our statistics"). **Open point for the advocate** | 3 crews | Not per person: one crew counts once | The rows hold no person. Plans the person organised are deleted as built, and their rows go at the next nightly run | `pbp42` |
| Confirmed bookings, as a trending count | `bookings` (built); `ranking.trending_inputs()` reads counts | Signal 7; `trend.booked` | As above | 5 crews for the sentence; `min_people` for the list | As above | As above | `pbp34` |
| Plan pitches and picks, as trending counts | `pitches`, `plan_results`, `plans` (built); `ranking.trending_inputs()` returns counts only, never a Plan, pitch or person id | Signals 8 and 9; the reasons on the list | Counts that cannot identify a person (`docs/legal/01`). Plans are private, so these become public counts: **open point for the advocate** to confirm the privacy-notice line covers Plan activity | 3 before a count shows in the reasons; `min_people` for the list | Withdrawing a pitch removes it from the next hourly run | Pitches keep no pitcher once the account goes (`on delete set null`), so they stop counting; a Plan the person organised is deleted as built | `ps22` |
| `full` replies | `ranking.full_replies` with a keyed organiser fingerprint, 35 days | "Booked out" | As above, and the venue's right to opt out (decision 24) | 2 different organisers | The venue can opt out | The organiser's rows are deleted | `pbp34` |
| "Not right" reports | `good_for_reports`: reporter id, item, tag, when; 180 days | Hiding a chip; the curator queue | The person's own action | 3 trusted reports | The person can withdraw a report | Deleted | `pbp41`, `pbp52` |
| Hand-offs | `handoffs`: organiser id, parsed request, reasons, and a server-only list of limit kinds that no route or export returns; deleted 30 days after it ends. The reasons copied to the booking stay with the booking, as built | The booking draft | Needed to do what the organiser asked | n/a | n/a | Deleted | `pbp68` |
| Good-for and trending taps | Tracked events (`pbp96`): item, tag key, window. No words, no precise location | Measures | As the analytics rules already built | n/a | As built | As built | `pbp96` |

**Rules.**
- **Only Takes visible to everyone count.** A Take whose author set Takes to "friends" or "only me" (`user_profiles.privacy.takes`) gives no evidence. Its count would tell people something the author chose not to show.
- **No public read ever returns a voice.** The evidence route returns counts and links per family, never a person, a crew, a Take id or a booking id (`pbp41` test).
- **Nothing sensitive is inferred.** No tag is sensitive (part 5). Hard limits stay hard limits (doc `20`); a good-for tag never reads, sets or hints at a diet, faith, health fact or age.
- **Personal reasons never travel.** Not in a hand-off, a Plan, a shared link, a venue request or a public page (doc `20`; part 8).
- **No personalisation consent is needed** for the shared lists and chips: everyone, signed in or out, sees the same Trending lists and the same chips. Only the friends reasons differ, under doc `20`.

## 10. Every table and route that changes

### Migration timestamps

Settled 3 Dec 2026, following doc `20` part 7's rules:
- every file is after the newest migration on `main` (`20261205130000_plfeeds_event_collections.sql`);
- every file is after doc `20`'s last (`20261207125000_pex_10_social_posts.sql`), and clashes with none of doc `20`'s eleven names;
- none uses a timestamp of the unmerged Trending branch (`oracle/pltrend`: `20261204130000`, `20261206160000`, `20261206160100`);
- they sit on 8 Dec 2026, ten minutes apart, numbered `pbp_01` to `pbp_12`;
- a row that needs a second migration adds 1 to the seconds of its first.

The block 8 Dec 12:00 to 13:50 is used by this doc. Other `pbp` rows with a migration (`pbp75`, `pbp86`, `pbp93`, `pbp99`) take times after it.

| Row | Migration | What it adds or changes |
| --- | --- | --- |
| `pbp33` | `20261208120000_pbp_01_trending_windows.sql` | Window and area on the lists; the window lists; aimed signals; grace; jump hold; settings |
| `pbp34` | `20261208121000_pbp_02_booked_out.sql` | The `booking` signal; `full_replies`; `booked_out`; its opt-out; purge |
| `pbp36` | `20261208122000_pbp_03_friend_counts.sql` | `ranking.friend_counts()` |
| `pbp41` | `20261208123000_pbp_04_good_for.sql` | The good-for schema: tags, evidence, levels, reports, samples, settings, rules, purge, admin functions |
| `pbp42` | `20261208124000_pbp_05_good_for_own.sql` | Evidence from our own data (families 1, 3, 4) |
| `pbp46` | `20261208125000_pbp_06_good_for_levels.sql` | Confidence and levels; the nightly and one-item refresh. Required tests: part 7 (venue-only is never a chip) and the six "venue never lifts its own chip" cases |
| `pbp48` | `20261208130000_pbp_07_good_for_events.sql` | Good-for on events |
| `pbp49` | `20261208131000_pbp_08_good_for_filter.sql` | `ranking.explore()` and search take good-for and trending |
| `pbp52` | `20261208132000_pbp_09_good_for_reports.sql` | Hiding on reports, reject holds, family switch-off |
| `pbp68` | `20261208133000_pbp_10_handoffs.sql` | `handoffs` |
| `pbp69` | `20261208134000_pbp_11_booking_from_handoff.sql` | Bookings keep the hand-off and its reasons |
| `pbp119` | `20261208135000_pbp_12_trending_activities.sql` | Things to do on the Trending lists and in good-for |

Rows with no migration: `pbp32` (job code; its database half is in `pbp_01`), `pbp35` (job code; the area column is in `pbp_01`), `pbp37` (reasons are code), `pbp38`, `pbp50`, `pbp51` (routes and screens over functions above), `pbp43`, `pbp44`, `pbp45`, `pbp47` (they write evidence rows through `pbp_04`'s function), `pbp54` to `pbp58`, `pbp66`, `pbp67`, `pbp70`.

### Tables

| Table | Change | Row |
| --- | --- | --- |
| `ranking.trending_lists` (branch `pltrend`) | **Changed.** Adds `window` (`week`, `now`, `tonight`, `weekend`; `week` is the 7-day base list, admin only) and `area_id`. The key becomes window, area, kind and item | `pbp33` |
| `ranking.trending_entries` (`pltrend`) | **Changed.** Adds `jump_held`. The database refuses auto-publish for a held entry. Ending waits `grace_hours` unless the item ended, sold out or was cancelled | `pbp33` |
| `ranking.trending_inputs()` (`pltrend`) | **Changed.** Adds signal 7, the aimed facts (Plan date, booking slot), the per-signal share, and a second score without signal 5 (`score_nobuzz`, stored on `trending_entries`) that Explore and Tilly read in place of the main score | `pbp33`, `pbp34`, `pbp49` |
| `ranking.trending_feed()` (`pltrend`) | **Changed.** Takes a window and an area; returns reason facts for `pbp37` | `pbp33` |
| `app_config` `ranking.trending_now` (`pltrend`) | **Changed.** Adds `min_people` by stage, `buzz_weight`, `aimed_lift`, `max_signal_share`, `jump_factor`, `grace_hours`, `weights.booking`, and the reason floors of part 4 | `pbp33` |
| `ranking.full_replies` | **New.** Part 3. Service only | `pbp34` |
| `ranking.booked_out` | **New.** Part 3. Service only; read through the trending reason facts | `pbp34` |
| `ranking.booked_out_optouts` | **New.** Venue, who added it, when. Staff write | `pbp34` |
| `ranking.record_full_reply()` | **New** function, called by the booking agent on a `full` reply | `pbp34` |
| `ranking.friend_counts()` | **New** function: for a viewer and a list of items, counts of friends going and saving, under doc `20`'s friends row. Counts only; no ids | `pbp36` |
| `tags` | **Changed (rows).** Adds `birthdays`, `work-drinks`, `cheap-eats`, `quiet-talk` as `shared` | `pbp41` |
| `good_for_tags` | **New.** The ten keys: tag id, label, order, on/off. Public read | `pbp41` |
| `good_for_evidence` | **New.** One row per item, tag, family and voice or fact: kind (`place`, `event`, `activity`), item id, tag key, family, direction, weight, a keyed voice fingerprint, Take id (cascade), source id (purge), link, fact in our words, observed and expiry times. Service only | `pbp41` |
| `good_for_levels` | **New.** One row per item and tag: level, confidence, voices, families, share against, state (`shown`, `waiting`, `rejected`, `hidden_reports`), held until, worked out at. Public reads rows that are `shown` and Fact, Checked, Strong or Likely only | `pbp41`, `pbp46` |
| `good_for_reports` | **New.** Part 9. The reporter reads their own; staff read all | `pbp41` |
| `good_for_samples` | **New.** The weekly 50: week, item, tag, family, verdict, by whom. Staff only | `pbp41` |
| `app_config` `goodfor`, `goodfor.families` | **New** settings: the tag map's numbers (part 5), family weights, caps, half-lives, floors and switches (part 6), level bars (part 7) | `pbp41` |
| `ranking.goodfor_evidence_write()` | **New** function: the one door for evidence rows from collectors (`pbp43`, `pbp44`, `pbp45`, `pbp47`). Refuses a Google-sourced row and any row carrying text | `pbp41` |
| `private.admin_goodfor_decide()`, `private.admin_goodfor_list()`, `private.admin_goodfor_sample()` | **New** admin functions, as `pltrend`'s: role checked, row locked, one audit row | `pbp41` |
| `ranking.goodfor_own_refresh()` | **New** function: families 1, 3 and 4 from our own tables, nightly | `pbp42` |
| `ranking.goodfor_levels_refresh()` | **New** function: all items, or one | `pbp46` |
| `ranking.goodfor_events_refresh()` | **New** function | `pbp48` |
| `ranking.explore()` (doc `20`) | **Changed.** Reads `filters.goodFor`, `filters.includeLikely`, `filters.trendingOnly`, `prefer.goodFor`, `prefer.trending`; returns each item's chips and trend facts | `pbp49` |
| `app_config` `ranking.explore` (doc `20`) | **Changed.** Adds the `good_for` and `trend` parts to the weights (part 7), with the `trend` cap of 0.03 and a database check that it stays under the smallest `good_for` gap. **Required tests, `pbp49`:** (a) changing, adding or deleting `ranking.buzz_observations` rows, and setting `buzz_weight` to 0 or 5, does not change the order or the set returned by `ranking.explore()` for any request, with `prefer.trending` and `filters.trendingOnly` on, and does change the Trending list; (b) the `trend` lift of any item is at most 0.03 and a setting at or above the smallest `good_for` gap is refused | `pbp49` |
| Occasion collections (`ranking.feed()`, built) | **Changed.** Read good-for levels instead of raw tag strength | `pbp49` |
| `handoffs` | **New.** Part 8. The organiser reads their own; only the service writes. The `hard_limits` column is service-only: no read policy, no view, not in the export. **Required tests, `pbp68`:** (a) `GET /handoffs/:handoffId` and `GET /me/data-export` never return `hardLimits`, for a Plan of 2 and of 3 where one member has a faith or diet limit; (b) a hand-off from a Plan never carries `price.under_budget` or any amount taken from a member's private budget, and the booking's frozen reasons and the venue request carry none | `pbp68` |
| `bookings` | **Changed.** Adds `handoff_id`, `reasons` (the frozen copy) and `occasion_line` | `pbp69` |
| `ranking.trending_lists`, `ranking.trending_entries`, `good_for_evidence`, `good_for_levels` | **Changed.** Kind allows `activity` (`activities`, doc `20`) | `pbp119` |
| `wh_export.good_for_levels` | **New** warehouse view: item, tag, level, counts. No voice, no link | `pbp41` |

**Takedown and purge cover every new table** (24 hours; the built purge path on `purge_runs`):

| Table | What a purge of a source, or a removal by item or venue, does |
| --- | --- |
| `good_for_evidence` | Deletes rows from that source; deletes rows of a removed item; the item is recomputed in the same run |
| `good_for_levels` | Recomputed. A level that falls below its bar is hidden at once |
| `good_for_reports`, `good_for_samples` | Rows of a removed item are deleted |
| `ranking.booked_out` | Rows from a purged ticket source or feed are deleted |
| `ranking.full_replies` | Rows of a removed place are deleted |
| `ranking.trending_lists`, `ranking.trending_entries` | A removed item leaves at once (built, through `ranking.trending_live()`) |
| `handoffs` | A hand-off for a removed item is ended |

`pex39`'s purge test gains a row for each table above.

### Routes

| Route | Change | Who | Row |
| --- | --- | --- | --- |
| `GET /trending` (`pltrend`) | **Changed.** Adds `window` (`now`, `tonight`, `weekend`), `area`, and kind `activity`. Each item carries all its reasons (code, sentence, count, source link, check time), so the "Why it's trending" sheet needs no route. Signed out: no friends reason. Empty window: an empty list, not an error | Anyone | `pbp38`, `pbp119` |
| `GET /explore` (doc `20`) | **Changed.** Request adds `filters.goodFor` (up to 2 keys), `filters.includeLikely`, `filters.trendingOnly`, `prefer.goodFor` (up to 2), `prefer.trending`. Each card adds `goodFor` (up to 3: key, level, label) and `trend` (window, rank), and the `pill` | Anyone | `pbp38`, `pbp49` |
| `POST /ask` (built; doc `20`) | **Changed.** The `understood` request carries the good-for and trending parts; cards as `GET /explore`; place cards carry the "Book a table for {n}" action | Anyone | `pbp66`, `pbp67` |
| `GET /places/:placeId`, `GET /events/:eventId`, `GET /activities/:activityId` | **Changed.** Up to 3 chips, strongest first; "People also say" (Likely); "The venue says"; the trend line | Anyone | `pbp50`, `pbp119` |
| `GET /good-for/tags` | **New.** The ten tags with labels and order, for the picker and the Take chip row | Anyone | `pbp50` |
| `GET /good-for/:kind/:itemId/:tag` | **New.** The evidence sheet: one line per family with counts, links and dates (part 4). A hidden tag returns not found | Anyone | `pbp50` |
| `POST /good-for/:kind/:itemId/:tag/reports` | **New.** "Not right". Rate-limited; a second report from the same person changes nothing | Members | `pbp50`, `pbp52` |
| `DELETE /good-for/reports/:reportId` | **New.** Withdraw your report | Members | `pbp52` |
| `GET /staff/good-for` | **New.** Waiting chips, conflicts, reports | Staff: curator, ops, founder | `pbp51` |
| `POST /staff/good-for/:levelId/decision` | **New.** Confirm, reject or hold, with a reason for reject and hold | As above | `pbp51` |
| `GET /staff/good-for/sample`, `POST /staff/good-for/sample/:sampleId` | **New.** The weekly 50 and their verdicts; precision per family | As above | `pbp51` |
| `GET /staff/trending`, `POST /staff/trending/:entryId/decision` (`pltrend`) | **Changed.** Show the window lists and the jump hold | As built | `pbp33` |
| `POST /staff/trending/booked-out-optouts`, `DELETE /staff/trending/booked-out-optouts/:placeId` | **New.** A venue's opt-out of the booked-out line | Staff: ops, founder | `pbp34` |
| `POST /handoffs` | **New.** Part 8. Body `{ runId, itemId, partySize, slot? }` or `{ planId, itemId, partySize?, slot? }`; `partySize` and `slot` are the only client-set fields and are checked against the request or Plan. The run must be the caller's (or the caller's session's, claimed once at sign-in); a Plan needs its organiser. Anything else is refused as not found | Members | `pbp68` |
| Sign-in and sign-up (built) | **Changed.** Claim the session's signed-out runs once (part 8) | Anyone | `pbp68` |
| `GET /handoffs/:handoffId` | **New.** Your own hand-off; another person's or an ended one is refused. Never returns `hardLimits` (part 8; test in the `handoffs` row) | Members | `pbp68` |
| `POST /handoffs/:handoffId/booking-draft` | **New.** The booking agent's draft from the hand-off (or from one of its alternates). The approval and send routes are unchanged | Members | `pbp69` |
| `POST /takes`, `PATCH /takes/:takeId` | **Unchanged.** The chip row writes tag slugs into `tags`, which already takes shared slugs | Members | `pbp58` |
| `POST /me/account-deletion` | **Changed.** Also deletes the person's reports, hand-offs, `full_replies` rows and evidence keyed to them (part 9) | Members | `pbp41`, `pbp34`, `pbp68` |
| `GET /me/data-export` | **Changed.** Includes the person's reports and hand-offs, without `hardLimits` | Members | `pbp41`, `pbp68` |

### Jobs

| Job | When | Row |
| --- | --- | --- |
| Trending (built, hourly): now also the three window lists, area lists, aimed signals, `booked_out` | Every hour, as built | `pbp33`, `pbp34`, `pbp35` |
| Good-for, all levels | Each night, 02:00 city time | `pbp42`, `pbp46`, `pbp48` |
| Good-for, one item | Within 5 minutes of a Take, report or decision | `pbp46` |
| Reports check: hide on 3 trusted reports | Every 15 minutes | `pbp52` |
| Rules reader over new Takes | Each night | `pbp44` |
| Night model over Takes | 22:00 to 06:00, held (decision 10) | `pbp45`, `pbp131` |
| Weekly sample of 50 | Monday 06:00 city time | `pbp51` |
| End hand-offs after 30 minutes; delete 30 days after they end | Every 5 minutes; each night | `pbp68` |
| Delete `full_replies` older than 35 days, reports older than 180 days | Each night | `pbp34`, `pbp52` |

**No route, job or collector in this doc fetches a Google, Instagram, Facebook, TikTok or X page,** or any host on doc `20`'s refused-host list. Social facts come only through the official API, after approval, into doc `20`'s `social_posts`.

## Twelve worked examples

All people and venues are made up. Venue names in quotes. Dates are December 2026: Monday 7, Tuesday 8, Wednesday 9, Thursday 10, Friday 11, Saturday 12, Sunday 13. Weights assume recent evidence (age near 0) and normal trust.

### Trending reasons

**T1. A place, Trending tonight.** "Mvua Rooftop", Westlands. Friday 11 Dec, 18:00.
- Counts in the last 7 days: 6 crews with a confirmed booking; 23 people "in" on Plans that picked it; 9 saves. Two different organisers got a `full` reply for Saturday 5 Dec. 2 of the viewer's friends who share are going tonight.
- Guards: 31 different people (over `min_people` 3); 4 signals; no signal over 60% of the score.
- Signed out, Trending tab, Tonight: "Booked out last Saturday. Book ahead." · "Open till 03:00". (Trending order: the Trend group gives the first; Friends is personal and New does not apply, so the second comes from doc `20`'s Time group, one reason per group.)
- A member with personalisation on: "Booked out last Saturday. Book ahead." · "2 friends are going".
- The sheet lists every reason: "Booked out last Saturday. Book ahead.", "6 crews booked here this week", "20+ people are in on plans here this week", then the friends line (members only) and "Open till 03:00". "Saved by 9 people this week" is **not** built (under 15). Each line has its source ("Plansy booking requests", "Plansy bookings", "Plansy plans") and "Updated 18:00".
- On Sunday 13 Dec at 05:00 the booked-out line ends (7 days after the evening ended).

**T2. An event, Trending this weekend, beside a buzz label.** "Sauti Sundays" jazz brunch at "Bustani", Sunday 13 Dec, 12:00. Seen Thursday 10 Dec, 13:00 (the Today shelf reads "This weekend": Thursday after 12:00).
- 47 different people saved it this week; doc `19` gives it the label "Saved by 40+ people on Plansy this week". 3 city guides listed it. First seen 4 days ago.
- `trend.saved` is not built: the buzz label says the same fact.
- Row: "In 3 city guides this week" · "New this week". The pill is the buzz label (Selling fast does not apply; no good-for filter; the trend pill is skipped on the Trending tab).

**T3. Rising, Trending now.** "Kito Grill", Kilimani. Wednesday 9 Dec, 13:00, signed out.
- It was 9th on the Now list at 13:00 yesterday and is 3rd now. Under the floors for booked, going and saved.
- Row: "Up 6 places since yesterday" · "Open till 23:00" (the Trend group, then doc `20`'s Time group, since Friends is empty and New does not apply).

**T4. A jump held; a social reason that cannot exist yet.** Amapiano night at "Club Ngoma", Saturday 12 Dec, 22:00 (a weekly series).
- Thursday 10 Dec: 14 people forwarded the poster (doc `19` poster rows); 2 outlets listed it. Its score went from 3 to 41 in a day: over 10 times. The entry is marked `jump_held` and waits for the curator.
- There are no official-API rows (no Meta approval), so `trend.social` cannot be built. No "posts on Instagram" line appears, whatever the poster count.
- Last Saturday's session showed "sold out" on the seller's page, checked 5 Dec 21:40.
- The curator publishes at 15:10. Row: "Sold out last Saturday. Get tickets early." · "Starts at 22:00" (one Trend reason, then doc `20`'s Time group). The sheet adds "In 2 city guides this week", the seller link and its check time.

### Chips with evidence

**G1. Strong: "Baobab Terrace", Big groups.**
- Family 1: 9 Takes picked "Big groups": 6 verified (1.2 each = 7.2), 3 not (3.0). Family 3: 4 crews of 8 or more went (0.8 each = 3.2). Against: 1 Take says "too small for a group" (0.7).
- For 13.4; against 0.7. Confidence = 13.4 ÷ 17.1 = 0.78. Voices 13; families 2; against 5%. **Strong.** Not a top-200 place, so it shows that night.
- Card chip: "Good for big groups". Sheet: "9 Takes say so" · "4 groups of 8 or more went" · "1 Take disagrees". Footer and **Not right**.

**G2. Fact, then out of date: "Mvua Rooftop", Late night.**
- Family 4: hours from OpenStreetMap (not the venue) say open till 03:00 on Fridays and Saturdays, checked 21 Nov. **Fact.** Family 1: 3 Takes also picked it. If the claimed venue also sets 03:00, nothing changes: the OpenStreetMap row counts and the venue's agreeing row adds nothing.
- **Venue alone:** "Kito Grill" has no outside hours. Its claimed venue sets Friday hours to 01:00. Late night stays **Hidden**; the page says "The venue says: open till 01:00 on Fridays". Likewise a venue-entered KES 900 a head never makes Cheap eats. When open map data later gives 01:00 (or a team check holds), Late night becomes a Fact; if the map says 22:00, there is no Fact.
- Sheet: "Open till 03:00 on Fridays (OpenStreetMap, checked 21 Nov)" · "3 Takes say so".
- On 22 Dec the hours are 31 days old. They stop being a Fact and count as one voice. For 4.0; confidence 4 ÷ 7 = 0.57: **Hidden**. The card shows doc `20`'s "Hours may be out of date". The chip comes back when the hours are re-checked.

**G3. An event's own facts, and the 18+ rule.** Garden market at "Bustani", Sunday 13 Dec, 10:00, free, `setting` outdoor, `kids` yes, no age limit.
- Facts (from the seller's feed, not the venue's console; fields the venue typed itself would be "The venue says" until a feed or team check agrees): outdoor (Outdoor), good with kids (Families). Two chips, both **Fact**: "Good for outdoor", "Good for families". "Free entry" is not food, so there is no "Good for cheap eats" chip and the market does not match that filter; the card says "Free" (doc `20`'s `price.free`). If its category were a food market with a sourced food price of KES 400 a head, Cheap eats would be a Fact.
- "Bustani" itself is Strong for Date night. At half weight that is not enough for an event chip, and it is not a fact of the market.
- The same venue's "Late Session", Saturday 12 Dec, 22:30, age limit 18: "Late night" is a Fact (starts after 22:00). **Families is never built**, even though the venue is good with kids by day.

**G4. Likely, then a chip hidden on reports: "Kahawa Corner".**
- Quiet talk: 4 Take picks (4.0) and one cleared city guide's "quiet coffee spots" list (0.8). For 4.8; confidence 4.8 ÷ 7.8 = 0.62; 5 voices; **Likely**. No chip. The page shows "People also say: may suit quiet talk". It matches a "Quiet talk" filter only with "Include likely".
- Work drinks is Strong there. On 9 and 10 Dec, 3 members with trust 0.5 or more tap **Not right** (it now closes at 18:00). At the next 15-minute check the chip is hidden and goes to the curator. The curator rejects: hidden for 90 days unless the evidence doubles. One audit row is written. A fourth report from one of the same people changes nothing.

### Asks with a hand-off

**A1. "Birthday for 8 tonight near Westlands, 2,000 each."** Wanjiru, a member, personalisation on, Friday 11 Dec, 18:00.
- Rules read: `window: tonight`, `where: { areas: [westlands] }`, `filters: { groupSize: 8, pricePerHeadMax: 2000, goodFor: [big_groups] }`, `prefer: { goodFor: [birthdays], trending: true }`. (The size is a need; the occasion is a preference.)
- `find_things`, then `check_fresh` on the top 4. Intro, built from the cards: "For a birthday of 8 tonight: these 3 are good for big groups. One is trending tonight."
- Cards: "Mvua Rooftop" (pill "Good for big groups"; why-line "Open till 03:00" · "2 friends are going", since doc `20`'s Friends group comes before the Trend group; "Trending tonight" is in "Why this?"); "Baobab Terrace" (pill "Good for big groups"; "Open till 23:00" · "Under your KES 2,000 a head"); "Kito Grill" (Checked for big groups and birthdays).
- She taps **Book a table for 8** on "Mvua Rooftop". The hand-off:

```
item: Mvua Rooftop
request: tonight · Westlands · 8 people · KES 2,000 a head · goodFor big_groups · prefer birthdays, trending
reasons:
  goodfor.tag        "Good for big groups"                     (14 Takes, 4 groups; checked 18:00)
  time.open_till     "Open till 03:00"                         (OpenStreetMap, checked 21 Nov)
  trend.on_list      "Trending tonight"                        (published 15:10)
  trend.booked_out   "Booked out last Saturday. Book ahead."   (Plansy booking requests, Sat 5 Dec)
goodFor: big_groups Strong · trend: tonight #1
alternates: Baobab Terrace, Kito Grill
occasionLine: "It's a birthday."
expiresAt: 18:34
```

- "2 friends are going" is not in it: a personal reason never is. `hardLimits` (here: budget) is kept on the server and does not appear in the hand-off she or anyone reads. The card's "Under your KES 2,000 a head" is not in it either: it is a card reason, not one of the four.
- She leaves the occasion line in and taps **Send request**. The venue says yes at 18:20. One `booking` signal is written for "Mvua", and a family 3 row (a party of 8). The Booked pass shows the four reasons word for word, "when you picked it, Fri 18:04".

**A2. A `full` reply, then the alternate.** Kevin, Saturday 12 Dec, 12:30: "date night tonight in kilimani, somewhere quiet".
- Request: `window: tonight`, `where: { areas: [kilimani] }`, `filters: { groupSize: 2, goodFor: [date_night] }`, `prefer: { goodFor: [quiet_talk] }`.
- Top card "Nyota Bistro" (Strong for date night). Hand-off; Send request at 12:36.
- The venue replies "Sorry, we are fully booked tonight". The reader marks it `full`. `ranking.full_replies` gets one row for "Nyota", Saturday evening, Kevin's organiser fingerprint. The app offers the 2 alternates; Kevin taps "Taa Lounge"; a new draft, a new Send.
- At 16:00 another organiser gets a `full` from "Nyota" for the same evening. The next hourly run makes "booked out" true. From Sunday 05:00 "Nyota" shows "Booked out last night. Book ahead." and from Monday "Booked out last Saturday. Book ahead.", until Sunday 20 Dec, 05:00.

**A3. A fact changes before Send.** Achieng, Tuesday 8 Dec, 11:00: "work drinks for 12 on Thursday after work, CBD".
- Request: `window: day`, `date: 2026-12-10`, `dayParts: [sundowner, evening]`, `where: { areas: [cbd] }`, `filters: { groupSize: 12, goodFor: [work_drinks, big_groups] }`.
- Top card "Kazi Bar". Hand-off at 11:05 (ends 11:35). At 11:10 the claimed venue marks itself "closed for now". At 11:12 she opens Booking details. The agent's fresh check stops the draft: "Kazi Bar is marked closed for now (the venue's update, 11:10). Here are your 2 other picks." Nothing is sent.
- She taps an alternate at 11:50. The hand-off has ended, so the app checks afresh: a new hand-off is written from the same request, the card's reasons are rebuilt, and she taps Send.

**A4. Swahili, signed out, then signed in.** A visitor on the web, Thursday 10 Dec, 20:00: "kitu ya familia weekend hii, nje" ("something for the family this weekend, outside").
- Request: `window: weekend`, `filters: { setting: outdoor, goodFor: [families] }`, `where: city`. Signed out: no personal reason.
- Cards: the garden market at "Bustani" (event; Families and Outdoor, both Fact; "Free" as a price, not as a chip; no booking button), Karura Forest walk (thing to do; Families and Outdoor from its fields; a walk-in), "Bustani" garden restaurant (place; Families Strong).
- The run behind these cards was made signed out, so it belongs to her browser session. She taps **Book a table** on "Bustani". A booking needs an account, so she signs in. At sign-in the server claims that session's runs once: the run is now hers. The app asks the party size (4). It calls `POST /handoffs` with `{ runId, itemId: Bustani, partySize: 4 }` (no `slot`; the request's weekend window and "Bustani"'s opening hours are used). The server checks the run is hers, that 4 is a whole number from 1 to the largest group "Bustani" takes (the request names no size, so no narrower range applies), then writes the hand-off from the same request with `groupSize: 4`. Had a different account on the same device tried the same `runId`, it would be refused as not found.
- After sign-in her own "Why this?" shows "2 friends saved this" (her personalisation is on). The hand-off still holds only "Good for families", "Open till 16:00", "Good for outdoor" and "Checked 2 hours ago on the venue page". The market and the forest walk make no hand-off: events open the seller's page and things to do their own link.

## Self-check

**Against "Done when" (row `pbp02`).**

| Line | Where |
| --- | --- |
| Windows | Part 1 |
| Signals | Part 2 |
| The "booked out" rule | Part 3 |
| Reason codes with sentences | Part 4 |
| The 10 tags and their tag map | Part 5 |
| Evidence families | Part 6 |
| Confidence rules | Part 7 |
| The hand-off contract | Part 8 |
| The consent map | Part 9 |
| Every table and route that changes | Part 10 |
| 12 worked examples: 4 trending reasons, 4 chips with evidence, 4 Asks with a hand-off | T1 to T4, G1 to G4, A1 to A4 |
| Doc `20` cited for windows, reason codes and consent map; none defined twice | The "What this doc owns" table; parts 1, 4 and 9 cite and add only |
| Each migration with a timestamp that clashes with none on main or in doc `20` | Part 10, "Migration timestamps" |
| Nothing paid; no scraping or logged-in reading of social sites | Parts 2, 6 and 10; every row here runs at $0 |

**Against row `pbp13`'s list.**

| Check | Where |
| --- | --- |
| Same windows as doc `20` | Part 1 uses `ranking.window()` and adds no window; the 7-day base list is admin only |
| Same reason-code scheme | Part 4 adds codes under doc `20`'s scheme and reuses `friends.*`, `buzz.label`, `new.this_week` |
| Same consent map | Part 9 points every personal signal at doc `20` part 6 and adds only non-personal counts |
| Rule 1 | Part 6, "Never"; part 10, purge table |
| Privacy pack | Part 9; open points 1 and 2 below |
| Doc `19` | Part 2 (buzz in Trending only by decision 21's weight); part 4 (no fact said twice; warnings win) |
| Hard limits | Part 7, "Order in Explore and Tilly"; part 5, "Never"; part 8 |
| Section 5d | Part 3 (no countdown), part 4 (stored numbers, rounded down), part 2 (nothing paid), part 7 (no "not good for") |

## Open points for the founder

1. **Plans and bookings as public counts.** Good-for family 3, `trend.going`, `trend.booked` and "booked out" turn private plans, bookings and venue replies into counts everyone sees. The privacy notice covers "counts that cannot identify you" but does not name this use. The advocate should confirm a line in `docs/legal/01` before the beta. The floors (3 crews, 5 crews, 10 people, 2 organisers) are the safeguard meanwhile.
2. **Friends' sharing for saves.** Doc `20` counts friends' saves only under "each friend's own sharing setting", but no setting for saves exists in `user_profiles.privacy`. Until one is added, `pbp36` should count a friend's saves only when their `visits` setting allows friends.
3. **The "8 Take picks alone" test in `pbp46`.** The plan's formula needs 9 plain picks, or 8 verified ones, to reach 0.75. Part 7 keeps the formula; `pbp46`'s case should use 8 verified picks or 9 plain ones.
4. **Two families of the plan wait on outside steps.** Family 7 waits for Meta approval and a lawyer's read of Meta's section 12 on derived data (`pbp05`, question 1). Family 6 waits for decision 4 (`pbp16`).
5. **Timestamp clash on the Trending branch.** `oracle/pltrend`'s first migration, `20261204130000_pltrend_01_trending_now.sql`, has the same timestamp as `main`'s `20261204130000_g2_01_group_loop.sql`. It must be renamed before `pltrend` merges. This doc's files avoid both.
6. **Database halves of `pbp32` and `pbp35`.** Those rows own job code only. Their columns (grace, jump hold, area) are in `pbp33`'s migration, so the rows must run in the plan's order.
7. **Take visibility.** Part 9 counts only Takes visible to everyone. If friends-only Takes should count as numbers, that is the advocate's call.
8. **How many friends.** Plan section 4a shows the friends reason at "2 or more friends". Doc `20` owns `friends.going` and shows it from 1. This doc follows doc `20`; if 2 is wanted, doc `20` changes, not this one.
