# What the best going-out, group-planning and booking apps do that Plansy does not (ps06)

Date: 13 Dec 2026. Plan 19 item 0.6. Writing only: no product code changed.

## How to read this note

- Sources are the repo's own research and plans, not new web look-ups. Where this note adds a claim about an app from general knowledge, it is marked **[unchecked]** and should be confirmed before it drives a decision.
- Checked against the docs (`docs/product/*`, plan/17, plan/19) and `STATUS.md`, not against the code. A gap marked "planned" is in the docs but may not be built.
- Already in the plan: T22 to T52 in `plan/17-review-feedback-build-plan.md` came from five research passes on 8 Dec. This note does not repeat them. It lists them once (section 1), then adds what those passes did not cover (sections 3 to 6).
- "Plansy has it" means it is on `main` or on a pushed branch listed in `STATUS.md` (11 Dec). Check `STATUS.md` before relying on it.

## 1. Gaps already turned into tasks (T22 to T52)

| Area | Best-app behaviour | Plansy task |
| --- | --- | --- |
| Discovery | Google Maps lists and trending by rise, not raw count; match score with a reason; time-of-day rows; vibe chips | T22 to T26 |
| Save from social | Paste or share a TikTok or Instagram link into a saved list | T27 |
| Come back later | DICE and Fever follow venues, waitlist alerts | T28 |
| Thin data at launch | Time Out style hand-picked lists | T29 |
| Safety | Area advisories on protest days | T30 |
| Takes | Dish tags, popular dishes (Yelp), photo consent | T31, T32 |
| Group flow | Partiful nudges and reminders, Luma waitlist and caps, Doodle hidden votes, Apple Invites organiser notes, share cards for WhatsApp | T33 to T41 |
| Getting home | Bolt, Uber and Little links, share trip, "home safe?" ping | T42 |
| Booking agent | Venue replies 1/2/3, status labels, no-show caps, AI disclosure, deposits by M-Pesa | T43 to T47 |
| Language | Swahili and Sheng asks | T48 |
| Nairobi basics | Safaricom prefixes, data cost, event sources, ODPC registration | T49 to T52 |

## 2. What the leading apps do, and where Plansy stands

| App kind | What it does best | Plansy now |
| --- | --- | --- |
| Google Maps | One place for search, lists, reviews, hours, directions, Ask Maps itineraries (market note 1.1) | Plansy has lists, Ask and a shared suggestion engine that is still in progress (`STATUS.md`: no hours, friends' saves or trending counts on live rows). Its real gap is reach: Maps knows every venue's live hours and busy times. |
| Beli | Friend-ranked lists with a rank you build by comparing two places | No pairwise "which was better?" ranking. See gap G1. |
| Partiful | Invite page that feels like a party before it starts; reminders; guest list with faces **[unchecked]** | T33, T34, T37 cover link, nudges and notes. Not covered: a "who is coming" wall with photos and a host note on the invite page. See G2. |
| Luma, DICE, Fever | Ticket in one tap, calendar add, waitlist, refunds, "your friends are going" | Calendar add and "friends are going" are not in the task list. See G3. |
| OpenTable, Resy, Eat App | Real-time slots, deposits, reminders with one-tap cancel, a "reserve with Google" button **[unchecked]** | Booking is by Tilly asking the venue (T43). No live slots except where a venue uses Eat App. EatOut in Kenya resells Eat App. |
| Doodle and When2meet | Pick a time by overlap of everyone's free hours | Plansy votes on time slots. No calendar overlap. See G4. |
| Splitwise and Tricount | Running balances across several nights, reminders to settle | T40 covers one night. Balances across nights are not covered. See G5. |
| Wolt, Glovo, Uber Eats | Live order and delivery tracking, loyalty | Out of scope: Plansy is about going out. Note that Glovo and Uber Eats are heading to one owner (11-29 market note), which matters for any delivery link-out. |

## 3. New gaps this note adds

| # | Gap | What the best apps do | Suggested size |
| --- | --- | --- | --- |
| G1 | No personal ranking of places visited | Beli: "which was better?" comparisons build a personal score list that friends can read **[unchecked]** | Small. Use after Takes exist. Next sprint. |
| G2 | The invite page shows no faces or photos of who is coming (names are already shown after joining, doc 04) | Partiful: names and a host note on one page **[unchecked]**. Plansy must show first names only and respect consent (repo rule 2). | Small. With T37. |
| G3 | Planned, not in the T-list: "add to calendar" is E2 in doc 03 and `friends.going` is in doc 20 | Luma, DICE, Fever: add to calendar; "3 friends going" **[unchecked]** | Small. "Add to calendar" is a file download, no cost. |
| G4 | No free-hours overlap | Doodle: a grid of times; Google Calendar connection is optional **[unchecked]** | Medium. A manual grid first; no calendar permission. |
| G5 | No balances across nights | Splitwise: running totals per friend **[unchecked]** | Medium. Needs a design for how money states work first. Not this sprint. |
| G6 | No memory of "last time we went here" | Google Maps timeline and Apple Invites recap **[unchecked]** | Small. T41 album can carry it. |
| G7 | Not a gap: crews are planned (D1, D24, Q8 in doc 03; doc 18) | Standing groups so a new plan starts in two taps | None. |
| G8 | Offline plan card is planned (doc 14); a plan page that works on a poor signal is not specified | Maps offline areas; Wolt shows a light view on slow data **[unchecked]** | Small. T50 covers weight; add "plan page works with a poor signal". |

## 4. What Nairobi needs that global apps do not give

The repo's 29 Nov market note (section 5) and plan/17 carry the sources. Summary, in order of weight:

1. **M-Pesa first.** Deposits (T47) and bill split (T40) must end in an M-Pesa prompt the person approves. No card-first flow. Card is a later option.
2. **WhatsApp first.** Invites, votes, venue replies and reminders must work inside WhatsApp. Plansy has the share card (T33) and the gateway brief (B06). The venue side is the harder half: venues reply by WhatsApp or a phone call, not by app (T43).
3. **Data cost.** First screen under 300 KB, photos under 40 KB, a low-data switch (T50).
4. **Getting home safe.** Rides at night are a safety issue, not a convenience. T42 covers links. Not in T42: shared rides to the venue are D25 in doc 03, marked V2. Pulling it forward is Nilay's decision. Bolt and Uber both price by trip **[unchecked]**.
5. **Swahili, Sheng and mixed asks.** T48 measures it (T48).
6. **Safety and area advisories.** T30 covers protest days. Not covered: late-night area risk and venue-specific "we had a problem here" reports. Needs a moderation rule first.
7. **Cash and tipping.** Many venues take cash or M-Pesa till numbers. The split should allow "paid in cash" (done on `oracle/sob-pt40`).
8. **Power cuts and no signal.** The plan page must still show the venue, time and map link from cache. Part of G8 (offline plan card, doc 14).
9. **Trust in ticket links.** Scam events exist (T51). Show the source and a "bought here" mark; never open unknown ticket links inside Plansy.

## 5. Respia 2020 flows not yet built

From `knowledge/respia-2020/A-product-record.md`. Checked by reading the readout against the plan; confirm with the code before building.

| Respia flow | Status |
| --- | --- |
| Food allergy and preference pages at onboarding, with a warning when a venue has high allergen risk | T38 and T7 cover the asks. The venue-side **allergen warning and menu filters (vegetarian, heavy meal, "my allergy")** are not planned. Needs menu data (the menu tab moves to next sprint). |
| "Credential mark" for venues that share menu, allergy and nutrient data | Not planned. Fits the venue side (`docs/product/10-venue-side.md`). |
| Suggest limit per person in a group | Planned: doc 04 cuts it to one more suggestion; doc 14 lists suggestion limits. |
| Time chosen as a range slider that the organiser confirms | Plansy votes on slots; the occasion and time slider is in the MVP scope (doc 14) and doc 04 describes slots. Overlap of free hours is G4. |
| "Right Now" walk-in mode | T24. |
| Keyword highlights and trending by words in reviews | Idea only in Respia. Not planned. Low value until Takes volume exists. |
| Tag friends in a review | Not planned. Needs a consent rule (T32). |
| Web link for voters without the app | Done (guest page). |
| Preference bubbles (reviews matched to people like you) | Open question in Respia. Taste pick (T7) is the start. |
| Restaurant consultancy (trend advice to venues) | Not planned. A later venue-side product. |

## 6. What not to copy

- Hidden paid placement in lists (T32 rule: paid placement never changes which Takes show).
- AI booking that sounds sure when it is not (T44). The market note cites a 2025 test that found agent booking slow and unreliable.
- Notifications on every vote. Partiful-style nudges (T34) should be capped at two a plan.

## 7. Suggested order

1. Gaps that are small and free: G2 (photos on the invite page), G3 (schedule E2 and `friends.going` if not yet built), G8 (poor-signal plan page). They fit the sprint if a row has room.
2. Next sprint: G1, G4, G6, G7, ride sharing by area.
3. Needs a decision from Nilay first: G5 (money across nights), any card payment, allergen and menu data.

## 8. What I could not verify

- No new web look-ups were made in this pass. Every **[unchecked]** line needs one check against the app's own help page before it is quoted outside this repo.
- Figures for competitors (users, fees) are in `2026-11-29-market-data-booking-research.md`, with their own caveats.
