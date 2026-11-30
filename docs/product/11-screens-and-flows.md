# 11. Screens and flows

For the designer. Screens are listed per platform, then the main flows step by step. Feature IDs point to `03`. The 2020 Respia screens (login, onboarding tiles, discover cards, restaurant page tabs, profile tabs, "Just for You" feed) in `knowledge/respia-2020/D-whiteboards-and-screens.md` are the starting sketches.

## Platforms

| Platform | Who | Notes |
| --- | --- | --- |
| iOS and Android apps | Consumers | One shared code base. Must run well on low-end Android with patchy data (A18). |
| Web app | Consumers, web guests from links, venues (light page), ops | Same consumer screens, responsive. The plan link and party link open here without install. |
| WhatsApp (Plansy number) | Consumers | Not screens: message flows with buttons and lists (O10), in 1:1 chats only. Plansy's numbers are never in a crew's own WhatsApp group (decision 36); the only exception is the pilot's hand-run desk test (WG-T), run by a person. |
| Admin console (web) | Ops team | Internal. |

## Navigation (consumer app)

Bottom bar with 5 tabs:
1. **Home**: the Ask bar at the top, then Tonight (Right Now, Events tonight, plans in progress), then For You and Friends tabs.
2. **Explore**: search, map, categories, collections, New this week, Opening soon, This weekend, Business this month, Deals and staycations.
3. **Plan** (centre, big button): start a plan; list of active and past plans and crews.
4. **Activity**: notifications, invites, alerts, reactions.
5. **Me**: profile, saves and collections, reviews, settings, privacy.

## Screen list

### Consumer app and web

| # | Screen | Main content | Features |
| --- | --- | --- | --- |
| 1 | First open | Short brand moment, then "Find what's on tonight" | A1 |
| 2 | Sign in | Phone + code, Google, Apple; "Skip for now" | A2, A3 |
| 3 | Persona start | 3 taps: who you are, budget, neighbourhood | P1 |
| 4 | Allergies | Animated allergen tiles, "none" option | A4 |
| 5 | Diet and faith | Chips | A5 |
| 6 | Taste picks | Food and going-out tiles across categories | A6, P2 |
| 7 | Permissions (in context) | Location, contacts, notifications, each when first needed | L1 |
| 8 | Home | Ask bar, Tonight strip, For You and Friends tabs | H1, H2, O9 |
| 9 | Ask results | Short intro, result cards with Verified/Found/Unconfirmed labels, "still searching" state, follow-up chips | O9, `17` |
| 10 | Explore | Search, chips, categories, feeds list | B1–B4 |
| 11 | Search results | List and map toggle, filters | B3, B6 |
| 12 | Filters sheet | All filters | B3 |
| 13 | Map | Pins, filter chips, card carousel | B6 |
| 14 | Feed screens | New this week, Opening soon, This weekend, Business this month, Deals, collections | `05` |
| 15 | Right Now | Open now, walk-in, travel time, queue | B7 |
| 16 | Place page | Photos, name, badges, ratings by source, freshness line, tags, actions (Book, Suggest, Save, Review, Directions), tabs: Overview, Menu, Reviews, Events | C1–C17 |
| 17 | Menu | Dishes, search, filters (my allergies, group allergies, vegetarian) | C3, C4 |
| 18 | Reviews list | Network view / public view toggle, verification badges | G16 |
| 19 | Event page | Event details, source and checked time, Get tickets, Plan this | `09` |
| 20 | Concierge chat | Chat with cards and buttons; voice input | I1 |
| 21 | New plan | Occasion, day, time slider, who, area, deadline | D1–D5 |
| 22 | Invite | Recents, crews, contacts, keycode, WhatsApp share | D2 |
| 23 | Plan home | Status steps (Time, Suggest, Vote, Decided, Booked), chat, members' status (not private answers) | D6, D22 |
| 24 | Availability | Works for me / different time (slider) / can't make it | D5, D6 |
| 25 | Private needs | Budget cap, not tonight, start area | D19 |
| 26 | Suggest | Search within the plan, suggestions left counter, concierge picks | D8–D10 |
| 27 | Vote list | Cards with Love/Yes/Fine/No | D11 |
| 28 | Swipe | Card stack | D12 |
| 29 | Deciding | Short animation | D16 |
| 30 | Decided | Winner, reason, runners-up, booking status, can't make it | D16 |
| 31 | Booking | Request details, Send request, tracker, call yourself, message venue link | F2, F3, F9 |
| 32 | Re-plan | Options and quick re-vote | D21 |
| 33 | Plan card (the night) | Where, when, who, directions, parking, running late, share plan, ride home, split bill | E1–E6 |
| 34 | Bill split | Scan or enter bill, split mode, each share, pay or request | E6 |
| 35 | Home safe | "Did you get home?" check | E5 |
| 36 | Review composer | Overall slider, tags, criteria, photo, voice, text; AI draft view with transcript | G1–G5, G14 |
| 37 | Host a party | Type, details, location, visibility, options | J4 |
| 38 | Party page (host) | Guest list, answers, chip-in, message guests | J4–J6 |
| 39 | Party invite (guest, web) | Details, RSVP, questions | J4 |
| 40 | Profile | Header, followers, tabs: Reviews, Spots, Lists, About | A10 |
| 41 | Saves and collections | Favourites, collections | A14 |
| 42 | Crews | Groups, past plans, group memory | E10, D24 |
| 43 | Activity | Notifications and alerts | `18` |
| 44 | Settings | Account, interests, notifications per type, language, low-data mode | A17, A18 |
| 45 | Privacy | Who sees what, consents, download data, delete account | L2, L3 |
| 46 | Submit an event / Add a missing place / Forward a poster | Form with AI fill | J2, O16 |
| 47 | Report | Report a problem, a review, a user, an event | C11, G13 |

### Web guest (no install)
| # | Screen | Notes |
| --- | --- | --- |
| W1 | Plan invite landing | Plan summary, "Join with your phone number" |
| W2 | Code entry | One-time code |
| W3 | Plan home (light) | Availability, private needs, suggest, vote or swipe, decided, plan card |
| W4 | "Get the app" prompt | Shown once, after the plan locks |

### Light venue page (web, MVP)
| # | Screen | Notes |
| --- | --- | --- |
| V1 | Claim landing | "Is this your venue?" |
| V2 | Verify | Code, Instagram link or documents |
| V3 | Venue terms | Plain-language terms including "ads never change reviews" and booking opt-in |
| V4 | Listing editor | Hours, contact, booking method, photos, tags |
| V5 | Menu and allergens | Upload, AI extraction review, allergens per dish |
| V6 | Bookings from Plansy | Read-only list |
| V7 | Reviews | List, reply |
| V8 | Remove or correct | Takedown requests |

### Admin console (web)
| # | Screen | Notes |
| --- | --- | --- |
| X1 | Verification queue | Source and extraction side by side; approve, edit, merge, reject; filters by category and urgency |
| X2 | Place editor and merges | Field history and sources; merge or split |
| X3 | Events editor | Status, series, recurring table |
| X4 | Claims | Pending venue claims |
| X5 | Moderation | Reviews, comments, users, parties reported |
| X6 | Takedowns | 24-hour clock per request |
| X7 | Agent log and controls | Per agent, per venue, pause switches |
| X8 | Bookings desk | Stuck bookings, human concierge |
| X9 | Data quality | Coverage, freshness, duplicates, by area |
| X10 | Cost dashboard | Spend by service, caps and alerts |
| X11 | Sources | Source list, risk tier, reliability, opt-outs, vendor switches, review-text switch per market |

## Main flows

### F-1. Onboarding (target under 60 seconds)
1. First open (1) → Sign in (2) or Skip.
2. Persona start (3): 3 taps.
3. Allergies (4) → Diet and faith (5): one screen each, skippable.
4. Taste picks (6): pick at least 3 tiles, or skip.
5. Home (8). Location is asked the first time the user taps Near me or Right Now; contacts the first time they invite from contacts.

### F-2. Home and Ask
1. Home shows the Ask bar ("Ask for anything: 'rooftop for 6 tonight'"), the Tonight strip and feeds.
2. User types or holds the mic, sends.
3. Ask results (9): cards appear in under 3 seconds from our database; a "Searching the web..." row shows if level 2 runs; extra results slide in.
4. Each card: Book or Get tickets, Plan this, Save, Directions.
5. "Wrong or missing?" at the bottom.

### F-3. Place page
1. Card tap → Place page (16).
2. Top: photos, name, Claimed and other badges, category, area, price per head, open or closed now.
3. Ratings by source rows, freshness line.
4. Action row: Book, Suggest to plan (if a plan is active), Save, Review, Directions.
5. Tabs: Overview (description, tags, hours, safety and comfort tags, booking method, map), Menu, Reviews, Events.
6. Bottom: "Report a problem".

### F-4. Group plan (full rules in `04`)
1. Plan tab → New plan (21): occasion, day, time slider, area, deadline (defaults set).
2. Invite (22) → WhatsApp share.
3. Plan home (23) shows the opening message and members answering (24).
4. Each member sets private needs (25) once.
5. Suggest (26): counter "2 of 3 left"; concierge picks appear marked.
6. Vote (27) or Swipe (28).
7. Lock → Deciding (29) → Decided (30).
8. Organiser taps Book (31) → tracker; confirmation goes to all.
9. If declined → Re-plan (32).
10. Night: Plan card (33) → Bill split (34) → Home safe (35).
11. Morning: review prompt → Review composer (36).

### F-5. Booking (organiser)
1. Decided screen → "Book this".
2. Booking sheet: date, time inside the window, party size, name, notes (occasion, high chair, diets). Shows route: "Plansy will WhatsApp the venue" or "This venue hasn't joined yet: message them from your WhatsApp" (wa.me link) or "Call them".
3. Tap Send request.
4. Tracker: Sent → Seen → Confirmed. Timer shows "Usually replies in 15 min".
5. Confirmation card in the plan; calendar add.

### F-6. Concierge chat
1. Chat opens with suggestions ("Plan Friday with my crew", "Something new this weekend").
2. Answers are cards with buttons, not long text.
3. Any booking or payment step opens the normal booking or payment sheet for the user's tap.

### F-7. Review
1. Prompt "How was [place]?" → overall slider.
2. Tags chips → optional criteria sliders (collapsed).
3. Hold mic for a voice note → draft appears with the transcript; edit.
4. Add photos → Post. Verification badge applied automatically where possible.

### F-8. Host a party
1. Plan tab → Host a party (37).
2. Type, name, date, location (venue or private address), visibility, options.
3. Share link → guests RSVP on web (39).
4. Party page (38): guest list, chip-in, message guests.

### F-9. Profile
Profile header (photo, name, area, followers, following, Follow) → tabs: Reviews, Spots, Lists, About (favourite cuisine, badges).

### F-10. Venue claim (light venue page)
1. Venue owner opens the claim link → V1 "Is this your venue?" → Claim.
2. Verify (V2) → Terms (V3), including WhatsApp booking opt-in.
3. Listing editor (V4) with a checklist: hours, booking method, photos, menu, allergens.
4. Menu (V5): upload → review extracted dishes → confirm allergens.
5. Bookings (V6) and Reviews (V7) from then on.

### F-11. Admin verification
1. Queue (X1) sorted by urgency (events in the next 48 hours first).
2. Open item: source on the left, fields on the right, evidence highlighted.
3. Approve, edit, merge with an existing item, or reject with a reason; "Message organiser" when unsure.
4. Takedowns (X6) have a visible 24-hour countdown.

### F-12. WhatsApp (Plansy number)
1. User taps "Plan on WhatsApp" or a venue QR → chat opens with a greeting and buttons: Start a plan, What's on this weekend, My plans.
2. Start a plan → occasion and day buttons → "Here's your plan link to share" (web app) → reminders arrive as messages. An organiser can also start with one plain message ("dinner Friday at 8, 6 of us, Kilimani"); Tilly asks only for what is missing and runs the plan in the chat (decision 36; caps in `07` section 1).
2a. Friends answer on the plan link, or send JOIN from the message the organiser forwarded (which of the two leads is open: decision D-2 in `docs/product/audits/2026-11-30-whatsapp-agent-design.md`). On the page, "Get updates on WhatsApp" after "I'm in" opens their own WhatsApp with "JOIN <code>" typed in (`plan/12` 1.4). Sending it opens the chat; Tilly's reply then asks for consent (C-WAC, and C-WAR for reminders).
3. Forward a poster → "Thanks, we'll check it; here's what we read" with the extracted fields.
4. Off-topic → polite refusal and the main buttons.

## Design notes
- Visual direction comes from `brand/`. The 2020 orange-and-white, rounded cards and bottom tab bar can inform, not bind.
- Every listing card must fit freshness and source in one small line.
- Group screens should feel like a game: quick, playful, with a clear countdown to the deadline.
- Never show a private answer (budget, limits, who voted No) on a shared screen.
- Large tap targets, works one-handed, readable outdoors at night (dark mode first-class).
