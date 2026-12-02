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

Bottom bar with 5 tabs. Labels follow N-12 (`plan/13` section 6, taken as recommended): Today, Explore, Plans, Activity, Me; the labels are one line of config.
1. **Today**: the Ask bar at the top, then Tonight (Right Now, Events tonight, plans in progress), then For You and Friends tabs.
2. **Explore**: search, map, categories, collections, New this week, Opening soon, This weekend, Business this month, Deals and staycations.
3. **Plans** (centre, big button): start a plan (Simple mode); list of active and past plans and crews.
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
| 8 | Today (home) | Ask bar, Tonight strip, For You and Friends tabs | H1, H2, O9 |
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
| 21 | New plan (Simple mode) | Step 1 what and when ("same as last time", three presets, five occasions); step 2 three options with "use these 3", pick 2 or 3, add by search or pasted link, or "Let Tilly pick"; "More options" (one tap away, never shown first) opens shapes B, C and D, the open vote, slots, deadline | D1–D5; `04` modes and shapes |
| 22 | Share and invite | One share message (WhatsApp first); add friends by name (named guests, "they know"); head count; crew link; keycode; contacts only from launch (N-22) | D2; `04` step 3 |
| 23 | Plan home | Leader and options with picks or votes; who is in by first name; "who's waiting on whom"; countdown to the cutoff (K1); "what happens if no one votes"; "what changed"; the lock prompt; "Just pick"; "We decided in the chat"; "The group said 2" | D6, D22; `04` steps 4 to 6 |
| 24 | Time slots (shapes B, C) | Up to 3 slots; tap the ones that work; "In, but later" note on shape A | D5, D6 |
| 25 | Private needs (open vote only) | Budget cap, not tonight, start area | D19 |
| 26 | Suggest (open vote only) | Search within the plan; "1 suggestion left"; list of 6; Tilly picks (2 at most) | D8–D10 |
| 27 | Vote list (open vote) | Cards with **In / Maybe / Pass**; one Can't with a private reason; In by name, Maybe, Pass and Can't as counts, totals after your own vote; "small plans are not anonymous" line | D11; `04` step 5 |
| 28 | Swipe (app only) | Card stack: right In, left Pass, tap Maybe | D12 |
| 29 | Deciding | Short animation | D16 |
| 30 | Decided ("It's on") | Winner, "why this won" line, who decided, time, who is in, runners-up, booking status, the card as an image and a line to post, can't make it | D16; `04` steps 7, 8 |
| 31 | Booking sheet | Route chosen for the venue: "Tilly books" (agent or desk; only to a desk-confirmed number, inside K6 and desk hours K24, with the reason when not offered), "Message the venue", "Call the venue", walk-in places; the exact message shown before the tap; "Nothing is sent without you"; tracker | F2, F3, F9; `04` step 9 |
| 31a | Hold sheet | Venue, time, head count, confirm-by time (K7), and word for word the confirm, release and "may we confirm by X instead?" messages; one tap | `04` step 9; `plan/12` 2.3, 2.4 |
| 31b | "Did they say yes?" | Yes / No / Another time / Still waiting / Wrong number; "Confirmed by you" | `plan/12` section 3 |
| 31c | Still on | "Still on for 8pm, 6 people?" (K14) | `plan/12` K14 |
| 32 | Re-pick | Asker: "Ask for another place" with a reason chip and one preferred place. Organiser: Keep, Swap, Quick re-pick (In / Maybe / Pass on at most 3), Pick another; with a confirmed table, "This means cancelling a confirmed table at …" | D21; `04` step 10 |
| 32a | Helper | "Can you help book?" (K9); "Let Sam help" | `04` step 10 |
| 32b | Changes | Cancel sheet with the exact venue message; move the day (change request first); table lost (next place, call script, walk-ins together); head-count change of 2 or more | `04` step 10; `plan/12` 2.5 |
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
| W1 | Plan landing | Place or options, time and a count ("Wanjiru + 3"), no friends' names. Simple mode: each option is a button, "I'm in, B works" (one tap, RSVP and pick), and "Can't make it"; "None of these work for me" link. A first name or a name chip on a first visit. No phone code, no password. Under 300 KB. |
| W2 | "Get updates on WhatsApp" | Shown right after "I'm in"; opens the guest's own WhatsApp with a ready message to the Plansy number (WG2) |
| W3 | Plan home (light) | Who is in (first names, after joining); open vote: In / Maybe / Pass, one Can't, one place added; slots; decided card; plan card; "Ask for another place"; "We're here" |
| W4 | Crew link | "Join Otieno's crew" until joined once; a chooser with more than one live plan |
| W5 | "Get the app" prompt | Shown once, after the plan locks |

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
| X8 | Bookings desk (desk console, stage B) | Every hold with its K7 on one screen, alarm 15 minutes before; stuck bookings; venue contact notes (who said yes to messages, GD-18); the closed-day 10:00 read of the desk line |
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

### F-4. Group plan, Simple mode (default; full rules in `04`)
1. Plans tab → New plan (21): what and when → three options, or "Let Tilly pick" → share one message (22). About 6 taps; "same as last time" makes it 4.
2. Friends open the link (W1): one tap "I'm in, B works". Silent friends: the organiser adds them by name and sets the head count.
3. Plan home (23): picks come in; countdown to the cutoff (K1); the lock prompt at K1 or on early agreement.
4. Lock → Deciding (29) → Decided (30): "It's on", the "why" line, the card to post.
5. Book (31) → tracker, or the self routes and "Did they say yes?" (31b). Before the lock, the hold sheet (31a) if the lock would come too late.
6. Changes: re-pick (32), helper (32a), cancel, move, table lost (32b). Still on (31c).
7. The night: Plan card (33), "We're here" → Square up (34) → Home safe (35).
8. Morning: "Did you go?" and the review prompt → Review composer (36).

### F-4a. The open vote ("More options")
1. From New plan (21) or Plan home (23), "More options": shape, slots (24), deadline. If friends already picked, each pick becomes an In on the same place, one In per friend per place, nobody counted twice (`04` step 5, "Picks when the vote opens").
2. Friends: "I'm in, Mama Rocks works" on top, then In / Maybe / Pass on up to 6 places (27) or swipe (28, app only); one Can't; one suggestion (26); private needs (25).
3. Lock and the winner rule as in `04` step 7, then F-4 from step 4.

### F-5. Booking (organiser or co-organiser)
1. Decided screen → "Book this".
2. Booking sheet (31): date, time, head count, name, notes (occasion, high chair, diets). Shows the route: "Tilly will ask the venue for you" (only to a number the desk has confirmed, inside K6 and desk hours) or "Message the venue from your WhatsApp" (wa.me link) or "Call them", with the reason when Tilly's route is not offered.
3. The sheet shows the exact message; tap Send.
4. Tracker: Sent → Seen → Confirmed ("Booked with Plansy"), or Held until 3:20pm, or No reply (K11) with the self routes and the next place.
5. Confirmation card in the plan; calendar add. Money asked: the venue's words and "Pay the venue directly"; "Deposit paid".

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
2. Verify (V2) → Terms (V3), including WhatsApp booking opt-in (a yes that the desk still checks by a call, GD-18). No fees, no tiers (decision 37).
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
- Never show a private answer (budget, limits, who said Maybe, Pass or Can't, who asked for another place) on a shared screen. Only In is shown by name.
- Every row of the scenario table in `plan/12` section 4 has a screen state (G6 acceptance).
- Large tap targets, works one-handed, readable outdoors at night (dark mode first-class).
