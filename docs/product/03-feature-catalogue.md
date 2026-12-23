# 03. Feature catalogue

Every feature, grouped by area. Feature IDs (A1, D12...) are used in every other doc.

**Origin key**
- **R20** = Respia 2020–21 record (`knowledge/respia-2020/`), with the source file named.
- **ETA** = the 2021 ETA waitlist product (`C-eta-waitlist-record.md`).
- **RS-n** = idea number n in the 2026 research (`knowledge/research/2026-11-29-market-data-booking-research.md`, section 6).
- **New** = added in these docs.

**Priority key:** MVP (first Nairobi launch), V1 (about 3–6 months after), V2 (6–12 months), Later (no date), Dropped (decided against, reason given).

**[open]:** Nilay decides (`docs/business/08-business-model.md`, section 7).

**AI key:** None, Light (classification, extraction, ranking signals), Core (the feature is the AI).

**Names in the app** (from `brand/BRAND.md`; these docs use the plain words on the left):

| In these docs | In the app |
| --- | --- |
| Group of friends | Crew |
| Group plan | Plan |
| Suggest a place; suggestion limit (D8) | Pitch; pitch limit |
| Vote and swipe (D11, D12) | Huddle. Yes shows as **In**, Fine by me as **Maybe**, No as **Pass**. Love has no brand name yet (open decision OD-2). |
| Decided screen (D16) | It's on |
| Concierge; "Plansy pick" | **Tilly**; "Tilly's pick" |
| Friends feed (H1) | Seen |
| Review | Take |
| Badges (A12, H12) | Stamps |
| Split the bill (E6) | Square up |
| Home tab | Tonight |

## A. Account, onboarding and profile

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| A1 | First-open moment | Short animated brand moment on first open only (under 2 s); no splash on later launches. | R20 App_Specs item 2 (changed from 3–5 s every launch) | MVP | None |
| A2 | Guest browsing | Browse places, events and lists without an account. Group, review and social actions ask for sign-up. | R20 App_Specs item 4 | MVP | None |
| A3 | Sign-in | Phone number + one-time code (default in Kenya), Google, Apple. Email later. First name and photo encouraged ("more real than Twitter"). | R20 App_Specs item 5; phone OTP new | MVP | None |
| A4 | Allergy onboarding | Pick allergies and intolerances with animated allergen pictures (nuts, gluten, dairy, shellfish, eggs, soy, sesame, fish, and more). Skippable, editable. Used as hard filters and warnings. | R20 App_Specs item 6, onboarding | MVP | None |
| A5 | Diet and faith | Vegan, vegetarian, pescatarian, Jain, Hindu vegetarian, halal, kosher, no pork, no alcohol. More than three choices, as the 2020 wireframe notes asked. | R20 Wireframe_analysis; RS-6 | MVP | None |
| A6 | Taste picks | Tap food and going-out tiles (nyama choma, Indian, sushi, pizza, rooftops, live music, clubs, cafés, karaoke...). Builds the first taste profile. | R20 "Food Preference" page; extended to nights out | MVP | Light |
| A7 | Budget comfort | Usual spend per head in KES (or local currency), kept private. | RS-7 | MVP | None |
| A8 | Usual start points | Optional home, work or "usually from" areas (area level, not exact address) for travel fairness. Location consent asked at that moment. | New (for RS-11) | MVP | None |
| A9 | Learned taste profile | Updates the profile from saves, votes, visits, reviews and friends. User can see and edit "what Plansy thinks you like". | RS-4 | V1 | Core |
| A10 | Profile page | Name, photo, followers and following, reviews, favourite spots, "about me" facts (favourite cuisine), Follow button, places visited. Tabs: Reviews, Spots, About. | R20 App_Specs item 11; 2020 profile screenshot | MVP | None |
| A11 | Trust score | Internal score per user from account age, verified visits, review quality, reports. Drives review weight and anti-fraud. Not shown as a number. | R20 business record (credibility score) | MVP (basic) | Light |
| A12 | Badges | "Local" (reviewed local places), "Trusted Taster" (trust threshold, the old "Respian" badge), "First to review", city stamps. Rules avoid attention-seeking spam. | R20 business record; RS-20 | V1 | None |
| A13 | Profile magazine | A designed page of a user's best reviews and lists. | R20 business record | Later | Light |
| A14 | Favourites and collections | Heart to save. Sort saves into playlist-style collections ("Date ideas", "Team lunch"). Collections can be shared and used as suggestion sources. | R20 App_Specs; business record | MVP (favourites), V1 (collections) | None |
| A15 | Door QR save | A QR sticker at the venue door opens its Plansy page to save, review or join the waitlist. | R20 whiteboard 1694; ETA QR | V1 | None |
| A16 | Find friends | Match contacts by hashed phone number, with consent; unmatched numbers are not kept. Or invite by link. | New (Kenya DPA) | MVP | None |
| A17 | Language | English first; Swahili UI in V1; concierge understands Sheng from MVP. | New | MVP (English), V1 (Swahili) | Light |
| A18 | Low-data mode | Small app, compressed images, cached plan card and directions offline. | RS-27 | MVP | None |

## B. Discovery and search

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| B1 | Search with quick chips | One search bar; one-tap chips for common filters (Open now, Near me, Under KES 2k, Vegetarian, Live music). | R20 Wireframe_analysis | MVP | None |
| B2 | Cuisine and type search | A search box for cuisines and venue types instead of a long scroll. | R20 Wireframe_analysis | MVP | None |
| B3 | Filters | Distance, travel time, open at a time, rating, price per head, cuisine, occasion, diet and faith, allergens, group size, bookable, outdoor seating. | R20 App_Specs item 8; extended | MVP | None |
| B4 | Tags as filters | Popular tags shown as chips on the feed; "see more" pop-up to search the full tag list. | R20 Changes_to_wireframe | MVP | None |
| B5 | Place card | Photo, name, type, rating by source, verified tick, 1–2 line description, distance and travel time near the top, map link, price per head, favourite, "Suggest to group" when a plan is active. | R20 App_Specs item 8; Final_changes | MVP | None |
| B6 | Map view | Places and events on a map, with the same filters. | R20 Feature_design; business record | MVP | None |
| B7 | Right Now | Places open now, walk-in friendly, reachable within about 15–30 minutes, with queue or "space now" signals where known. | R20 Wireframe_analysis | MVP | Light |
| B8 | Surprise me | One tap, one pick within your filters, with a reason. | RS-10 | V1 | Core |
| B9 | Ask in plain words | "Quiet rooftop in Westlands, vegetarian options, under 2k, for 4 on Saturday" returns results and can start a plan. | New | MVP | Core |
| B10 | Change area and visitor mode | Set a different area or city; visitor mode adds safety notes, card payment and ride info first. | R20 App_Specs (change location); New | MVP (area), V1 (visitor mode) | None |
| B11 | Accessibility filters | Step-free entry, accessible toilet, quiet hours, kid-friendly. | RS-30 | V1 | None |
| B12 | Safety and comfort tags | Parking, security at the door, well-lit entrance, women-friendly, noise level, card/M-Pesa accepted. | RS-13, RS-15 | MVP | Light |
| B13 | Busy now | Live "quiet / busy / packed" from check-ins, venue input and waitlist length. | RS-14 | V1 | Light |
| B14 | Deals calendar | Happy hours and group deals by day, clearly marked as offers. | RS-21 | V1 | None |

## C. Place page

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| C1 | Core info | Name, photos, location and map link, opening hours, contact, description, tags, price per head. | R20 App_Specs item 9 | MVP | None |
| C2 | Action buttons | Favourite, Book, Review, Suggest to group, Directions, Call or WhatsApp. | R20 App_Specs item 9; 2020 wireframe | MVP | None |
| C3 | Menu | Menu list and photos, searchable. Built from venue upload or the venue's own website, extracted by AI and checked by the venue. | R20 App_Specs item 9 | MVP | Core (extraction) |
| C4 | Menu filters | Vegetarian, heavy meal or light bite, "my allergies" and "other people's allergies" (for the group), popular dishes. | R20 App_Specs section 2 | V1 (MVP: vegetarian and "my allergies" where data exists) | Light |
| C5 | Allergen warning | A clear warning when a place or dish has high risk for your allergens, with "data from the venue on [date]" or "not confirmed". | R20 onboarding intent | MVP | None |
| C6 | Tags from reviews | Tags built from review keywords and tag picks, shown at the top so people get the gist fast. | R20 App_Specs | MVP | Light |
| C7 | Keyword highlights | Key words in reviews ("delicious", "slow service") highlighted while scrolling. | R20 Features doc (ML highlights) | V1 | Light |
| C8 | Ratings by source | Separate rows: Friends, Plansy, and Google (live, with attribution) or a vendor-sourced figure where the data plan allows. Never a blended score of third-party ratings. | RS 2.5; New | MVP | None |
| C9 | Review summaries | Google's own review summary shown live with attribution where available; our own "what people say" summary of Plansy reviews. | Founder brief; New | MVP (Google live), V1 (own summary) | Core |
| C10 | Freshness line | "Hours confirmed by the venue 3 days ago" or "Last checked 2 months ago". | New | MVP | None |
| C11 | Report a problem | Closed, moved, wrong hours, wrong price, safety concern. Feeds the freshness queue. | RS 2.5 freshness | MVP | Light |
| C12 | Claimed badge | Shows the venue has claimed and verified its listing (the 2020 verified tick). | R20 App_Specs item 8; RS-33 | MVP | None |
| C13 | Credential mark ("Info Verified") | Earned by venues that share full menu names, allergen data and, optionally, calories and nutrients, kept up to date. | R20 App_Specs section 2 | V1 | None |
| C14 | Night Safe mark | The 2020 COVID safety emblem, updated: venue meets a public checklist (door security, lit entrance and parking, a staff code against harassment, first aid, safe ride pick-up point), confirmed by venue and by user reports. Checklist open-sourced, as the 2020 note suggested. | R20 Features doc, App_Specs; RS-13 | V1 | Light |
| C15 | Venue stories | Venues post the story of a dish, chef notes, ingredient origins. Limit one post per day; shown only to people who saved the venue or like that cuisine, wider if trending; embedded on the place page. | R20 whiteboard 1747 (CaaS) | V2 | None |
| C16 | Directions and ride | Directions in Google or Apple Maps; ride deep link to Bolt or Uber; parking note. | RS-12 | MVP | None |
| C17 | Booking options | Shows how this place books: instant, request (WhatsApp), call, walk-in with queue, or tickets. | RS section 3 tiers | MVP | None |

## D. Group decision (full spec in `04-group-decision.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| D1 | Create or reuse a group | Start a new plan with a new group or an existing crew. | R20 App_Specs item 10 | MVP | None |
| D2 | Invite | From recents, contacts (with consent), a keycode, or a WhatsApp share link. | R20 App_Specs; RS-26 | MVP | None |
| D3 | No-install web link | Anyone with the link can say if they are in, suggest and vote in the browser. They can join the app later and keep their history. | R20 Features doc | MVP | None |
| D4 | Occasion | Breakfast, Brunch, Lunch, Dinner, Munchies (any time), Drinks, Coffee, Night out, Event, Party, Date, Birthday, Team outing. | R20 App_Specs (first four + Munchies); extended | MVP | None |
| D5 | Time range slider | Each person slides the times that work; the organiser confirms the agreed window; the booking step offers slots inside it. | R20 Changes_to_wireframe | MVP | None |
| D6 | Auto opening message | "Hey, does Dinner on Friday 7:30–10pm work for you?" posted in the plan, with buttons "Works for me", "Suggest a different time", "I can't make it". | R20 App_Specs item 10 | MVP | None |
| D7 | Can't make it, always | Available at every stage. Removes the person's picks and votes from scoring and tells the organiser. | R20 Changes_to_wireframe | MVP | None |
| D8 | Suggestion limit | Each person can add a set number of places; a counter reminds them how many are left. | R20 App_Specs; Final_changes | MVP | None |
| D9 | Suggest from anywhere | From search, feeds, favourites, collections, Right Now, events, or by pasting a Google Maps or Instagram link. | R20 App_Specs item 10; link paste new | MVP | Light |
| D10 | AI group picks | The concierge adds up to 3 picks that fit the merged group taste and hard limits, each with a one-line reason. | RS-1, RS-5 | MVP | Core |
| D11 | Vote | Love (one per person), Yes, Fine by me (the unnamed 2020 third option), No. | R20 App_Specs item 10 | MVP | None |
| D12 | Swipe mode | Swipe through the shortlist: right Yes, left No, up Love, tap Fine. Shows matches as they appear. | RS-2 | MVP | None |
| D13 | Anonymous by default | Who suggested what and who voted how is hidden; totals are shown. The group can switch to open voting. | R20 business record | MVP | None |
| D14 | Deadline and auto-lock | Organiser sets a decide-by time; plan locks at the deadline or when everyone has voted. | RS-3 | MVP | None |
| D15 | Nudges | Reminders to people who have not answered, suggested or voted, timed by the deadline. | R20 App_Specs item 10 | MVP | None |
| D16 | Decision moment | A short "deciding..." animation, then a simple decided screen with no vote buttons, the reason it won, and the booking status. | R20 App_Specs; Final_changes | MVP | Light |
| D17 | Travel-time fairness | Scores each place on the average and the longest trip from members' start areas, with traffic for the chosen time. | RS-11 | MVP (distance), V1 (live traffic) | Light |
| D18 | Fairness memory | A member whose choices lost in recent plans gets a small boost next time. | New | V1 | None |
| D19 | Private budget cap | Each member sets a private max per head; places above the lowest cap are filtered or flagged. Nobody sees whose cap it is. | New | MVP | None |
| D20 | Plan templates | "Birthday dinner for 12", "Date night", "Team outing", "Visiting friends", "After-work drinks" set sensible defaults. | RS-28 | V1 | None |
| D21 | Re-plan when full | If the venue is full: other times at the same place, or similar places with space, and a 10-minute quick re-vote. | RS-32; R20 ("give other options") | MVP | Core |
| D22 | Plan chat | Light chat inside the plan with the auto messages, plus a "share to WhatsApp" summary. | R20 App_Specs | MVP | None |
| D23 | Multi-stop nights | Dinner then drinks then club, planned as one night with timing and walking or ride legs. | New | V1 | Core |
| D24 | Recurring crew | "Friday crew" plans repeat weekly or monthly with one tap. | New | V1 | Light |
| D25 | Shared rides to the venue | Group members going from the same area share a ride (the 2020 car-pool idea). | R20 business record | V2 | None |
| D26 | Date and day finder | For plans with no fixed day, members mark free days; the app picks the best date. | New | V1 | None |

## E. The plan and the night

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| E1 | Plan card | What, where, when, who is in, booking status, deposit, directions. Live, shareable as an image or link. | New | MVP | None |
| E2 | Calendar and reminders | Add to calendar; reminders by push and WhatsApp (day before, 2 hours before, leave now). | RS-25 | MVP | Light |
| E3 | Leave-now and running late | "Leave now to arrive on time" from traffic; "I'm running 15 min late" in one tap, sent to the group and, if asked, to the venue. | New | V1 | Light |
| E4 | Share my plan | Share plan and live location with a trusted contact for the night. | RS-12 | MVP | None |
| E5 | Safe ride home | Ride deep link (Bolt, Uber, Little), "share trip", and a "home safe?" check that tells the group. | RS-12 | MVP (link + check), V1 (partner integration) | None |
| E6 | Split the bill | Enter or scan the bill; split even, by item or custom; each person pays their share by M-Pesa STK Push or card (see payment rules in `12`). | RS-8 | MVP (calculator + pay the organiser), V1 (STK Push to partner venues) | Light (bill scan) |
| E7 | Deposits | Venue asks for a deposit for big groups; each member can pay their share; rules for refunds shown up front. | RS-9 | V1 | None |
| E8 | Chip-in | Collect money for a cake, a gift or a deposit. | New | V1 | None |
| E9 | Review nudge | Morning after: "How was it?" with a one-tap rating and voice-note option. | New | MVP | Light |
| E10 | Group memory | The plan becomes a memory: place, date, who came, photos, the group's ratings. | RS-31 | V1 | Light |
| E11 | Year in review | "Your Friday crew's top 10 of 2027", shareable. | RS-31 | V2 | Light |
| E12 | Offline plan | Plan card, address and booking reference available without data. | RS-27 | MVP | None |

## F. Booking and tickets (agent details in `07`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| F1 | Book via partner system | Instant booking where the venue uses a reservation system we integrate with (Eat App first, if a partnership is possible; OpenTable, SevenRooms, Resy later for other cities). | RS section 3 | V1 | Light |
| F2 | WhatsApp booking request | The booking agent sends a structured request to the venue's WhatsApp Business number, reads the reply and confirms to the group. | RS section 3 | MVP | Core |
| F3 | Call it yourself | One tap to call, with a script on screen ("Table for 6, Friday 8pm, name Wanjiru") and "they said yes / no" buttons. | New | MVP | Light |
| F4 | AI voice call | The agent calls the venue, says it is an AI assistant, makes the request and reports back. | RS section 3 | V1 (pilot with human backup) | Core |
| F5 | Human concierge | A small ops team handles big groups, corporate requests and stuck bookings. | RS section 3 | MVP | None |
| F6 | Waitlist with quoted wait | Join a venue's waitlist for your party size, see "about 25 min", get a message 5–10 minutes before your table is ready, and a link to check your place. | ETA (reused as fallback, as the 2020 spec said) | V1 | Light |
| F7 | Walk-in guidance | "No booking needed. Usually a 10–20 min wait on Fridays." | R20 App_Specs (suggest ETAs) | MVP | Light |
| F8 | Tickets | Link out to the original ticket page (Mookh, Ticketsasa, Quicket, the promoter's own page), with affiliate links where they exist. No ticket selling at first. Later: group purchase, then our own ticketing for small events. | RS sections 1.4, 4; founder decision 29 Nov | MVP (link out), V1 (group purchase), V2 (own ticketing) | None |
| F9 | Booking tracker | Request sent, seen, confirmed, declined, with a timer and an automatic fallback. | New | MVP | Light |
| F10 | Group and corporate bookings | Quotes from several venues, set menus, deposits, invoices. | RS-29 | V2 | Core |

## G. Reviews and trust (full spec in `06-reviews-and-trust.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| G1 | Quick review | Overall slider, tags, optional one line. Prepared questions instead of a blank box. One screen. | R20 Changes_to_wireframe; business record (Quick Review) | MVP | Light |
| G2 | Multi-criteria rating | 4 criteria by venue type (restaurant: Food, Service, Vibe, Value; bar: Drinks, Service, Vibe, Value; event: Performance, Crowd, Venue, Value). Optional "Authenticity". The 2020 "spatial" rating, made concrete. | R20 App_Specs (taste, service, vibe, ambiance, authenticity) | MVP | None |
| G3 | Custom tags | Pick from the vocabulary or type your own; new tags are reviewed before they join the shared list. | R20 Changes_to_wireframe; Tags_feature | MVP | Light |
| G4 | Voice-note review | Talk for up to 60 seconds in English, Swahili or Sheng; the AI writes a clean draft, picks tags and criteria; the user edits and posts. | RS-18 | MVP | Core |
| G5 | Photo review | Photos first; AI suggests dish names and tags. | RS-19 | MVP | Light |
| G6 | Long-review templates | A library of layouts (Date night, Full tasting, Night out, Event recap) plus a custom layout. | R20 Long_review note | V1 | Light |
| G7 | Tag friends and dishes | Tag who you went with (they confirm) and the dishes you had. | R20 Features doc; business record | V1 | None |
| G8 | Verified visit | Marks a review as verified by a Plansy booking, a location check at the time, or a matched M-Pesa or card receipt. | RS-19; New | MVP (booking, location), V1 (receipt) | Light |
| G9 | Reactions | On reviews: Yummy, Helpful, Thanks to you I found this. Mutual follows only: I want to go, Happy you went, Love your writing. | R20 business record; Feature_design | MVP | None |
| G10 | Comment rules | Comments are a public conversation between commenter and reviewer; only the author replies; others view and react up or down. | R20 App_Specs item 7; Wireframe_analysis | MVP | None |
| G11 | Venue replies | One public reply per review from the claimed venue. | New | MVP | Light (draft help) |
| G12 | Fake review defence | Trust score, verified visits, pattern detection, rate limits, no incentives tied to star level. | R20 (credibility); New | MVP | Light |
| G13 | Reporting and moderation | Report a review or comment; queue with reasons; appeal. | New | MVP | Light |
| G14 | Review helper | AI suggestions while writing: "you mentioned the music, add a Vibe score?" Never changes the opinion. | R20 whiteboard 1698 (algorithm to ease reviewing) | MVP | Core |
| G15 | Quick recommendations | Between mutual follows: "If you liked this place, try A, B or C." | R20 business record | V1 | Light |
| G16 | Network view and public view | Reviews from your network first; a switch shows all. | R20 business record | MVP | None |
| G17 | Reviewer pay per review | Dropped. Paying per review or per impression invites fake reviews (Respia business record, weak point 1). Perks and status only. | R20 business record | Dropped | None |

## H. Feeds and social (full spec in `05-feeds-and-ranking.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| H1 | Friends feed | Visits, reviews, saves and plans (where shared) from people you follow. | R20 App_Specs item 7; RS-16 | MVP | Light |
| H2 | For You | Personal picks using taste, preference bubbles and context. | R20 User_Preference_Bubbles | MVP (basic), V1 (bubbles) | Core |
| H3 | Nearby | Places and reviews around you now. | R20 App_Specs item 7 | MVP | None |
| H4 | Trending | Places and events rising this week in your city, with the words people use. | R20 App_Specs; Features doc | MVP (simple), V1 (keywords) | Light |
| H5 | Occasion collections | "Places for Good Dates", "Big group friendly", "Sunday brunch", "Late night eats". | R20 App_Specs section 2 | MVP | Light |
| H6 | Right Now feed | The B7 list as a feed tab. | R20 Wireframe_analysis | MVP | Light |
| H7 | Events tonight | Events tonight and this weekend near you, by taste. | RS section 4 | MVP | Light |
| H8 | Creators' lists | Lists from invited creators and users, followable and shareable. | RS-17 | MVP (10–20 seeded creators), V1 (open to all) | None |
| H9 | Group memory feed | Your crews' past nights and what to try next. | RS-31 | V1 | Light |
| H10 | Story reels | Short vertical video or photo reels of reviews and nights out. | R20 Feature_design | V2 | Light |
| H11 | Follow and mutual follow | Follow anyone; mutual follows unlock friend reactions and sharing. | R20 App_Specs item 11 | MVP | None |
| H12 | Streaks and stamps | Weekly going-out streaks, neighbourhood stamps. | RS-20 | V1 | None |
| H13 | Loyalty across venues | Points earned at partner venues, redeemable at others. | RS-22 | Later | None |
| H14 | Promoted cards | Paid placement in feeds, always labelled "Promoted", never in reviews or group scoring. | R20 App_Specs ("maybe advertised"), changed | V2 | None |
| H15 | Social buzz label | A label on a place or event card showing real-world popularity from lawful sources, for example "120+ mentions this week · Instagram, Plansy" or "Selling fast · Mookh". Separate from Trending (H4); never changes a rating, a feed order (v1) or group scoring; no label when data is thin. Spec in `19`; signal, hourly job, discovery writer, label and sheet built (B46 steps 1 to 3). | Founder walkthrough item 1 (30 Nov 2026) | MVP (ticketing, press, posters, Plansy), V1 (Instagram once Meta approves) | Light |

## I. AI concierge and agents (full spec in `07-ai-concierge-and-agents.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| I1 | Personal concierge chat | Ask anything about going out; it searches, suggests, starts plans, books (with your tap). | RS-1; New | MVP | Core |
| I2 | Group concierge | Joins the plan chat on request; summarises, suggests, answers "what about parking?" | RS-1 | MVP | Core |
| I3 | Suggestion agent | Builds group picks from merged taste and hard limits. | RS-5 | MVP | Core |
| I4 | Booking agent | Partner API, WhatsApp request, call, waitlist; confirms to the group. | RS section 3 | MVP (WhatsApp + call yourself), V1 (API, voice) | Core |
| I5 | Plan manager agent | Reminders, changes, late arrivals, ride home, bill split, review nudge. | New | MVP (basic) | Core |
| I6 | Review helper | Voice to text, tags, criteria (see G4, G14). | RS-18 | MVP | Core |
| I7 | Venue agent | Answers a venue's WhatsApp booking messages and fills the bookings inbox. | RS-23; Yelp Host model | V2 (paid) | Core |
| I8 | Place data agents | Enrichment, freshness checks, de-duplication, menu extraction. | New | MVP | Core |
| I9 | Moderation helper | Flags spam, hate, fake patterns, personal data in reviews for a human. | New | MVP | Light |

## J. Events and parties (full spec in `09-events-and-parties.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| J1 | Public events | Concerts, club nights, comedy, brunch parties, food festivals. Found by the discovery agents (O1) and from partners, venues and promoters; each links to its source. | RS section 4; founder decision 29 Nov | MVP | Core |
| J2 | Submit an event | Form for promoters and venues; AI reads a poster image into fields; human approval. | RS section 4 | MVP | Core |
| J3 | Promoter accounts | Profile, events, followers, stats. | New | V1 | None |
| J4 | Private party page | Host page, invite link, RSVP without the app, location hidden until RSVP, updates. | RS section 4 (Partiful model) | MVP (basic) | None |
| J5 | Guest list controls | Plus-ones, approval, waitlist, hidden guest of honour, co-hosts. | RS section 4; New | V1 | None |
| J6 | Party chip-in | Guests contribute by M-Pesa or card. | New | V1 | None |
| J7 | Group tickets | One person buys for the group, or each pays their own. | New | V1 | None |
| J8 | Own ticketing | Simple paid tickets for small events and private parties. | RS section 1.3 | V2 | None |
| J9 | Party add-ons | Cake, drinks, decor partners. | RS section 7 (Partiful) | Later | None |
| J10 | Age gate | 18+ events and venues need a declared age, and ID at the door is the venue's job. | New | MVP | None |

## K. Venue side (full spec in `10-venue-side.md`)

MVP has no venue app: a light venue page (K0) plus WhatsApp replies. The full dashboard is V1 and is the paid subscription.

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| K0 | Light venue page (MVP) | A simple page inside the web app: claim the listing, fix hours, menu, photos and allergy info, and see bookings that came from Plansy. No separate venue app at MVP. | Founder decision 29 Nov | MVP | Light |
| K1 | Claim listing | Verify by a code to the listed phone or WhatsApp, or by documents. | R20 (verified tick); RS-33 | MVP | None |
| K2 | Edit listing | Hours, closures, photos, description, booking method, price band. | R20 App_Specs section 2 | MVP | None |
| K3 | Menu and allergens | Upload a menu photo or link; AI extracts; venue confirms allergens per dish. | R20 credential mark | MVP | Core |
| K4 | Bookings inbox | All requests in one list, linked to the venue's WhatsApp; accept, decline, offer another time. At MVP the venue just replies yes or no on WhatsApp and sees a read-only list on the light page (K0). | RS-23 | V1 (paid) | Light |
| K5 | Waitlist | Party-size wait quotes, table states (vacant, seated, ordered, bill), message guests when ready. | ETA | V1 | Light |
| K6 | Deals | Happy hours and group deals for quiet nights. | RS-21 | V1 | None |
| K7 | Analytics | Views, saves, group suggestions, wins and losses in group votes, bookings, review trends. | R20 (consultancy, changed to self-serve) | V1 | Light |
| K8 | Review replies | Reply publicly to reviews (see G11). | New | MVP | Light |
| K9 | Venue AI agent | Answers WhatsApp booking questions for the venue. | RS-23 | V2 (paid) | Core |
| K10 | Deposits and no-show protection | Set deposit rules for groups. | RS-9 | V1 | None |
| K11 | Polls and Q&A | Ask regulars about a new menu; answer common questions. | R20 business record | V2 | None |
| K12 | Staff accounts | Several staff logins with roles. | New | V1 | None |
| K13 | Plans and pricing | Free (claim and fix), then the paid subscription for the full dashboard (inbox, waitlist, deals, insights, venue agent). | Founder decision 29 Nov | V1 (MVP free) | None |
| K14 | Promoted placement | Labelled, flat-priced, never affects reviews. | R20 business record (changed) | V2 | None |
| K15 | Demand insights | Aggregated, anonymous demand by area and cuisine, for venues and new openings. | R20 consultancy idea | Later | Light |

## L. Safety, privacy and payments (full spec in `12`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| L1 | Consent screens | Location, contacts, notifications and microphone asked at the moment of use, each refusable. | RS section 5 | MVP | None |
| L2 | Privacy settings | Who sees my visits, reviews, plans; hide from search; private profile. | New | MVP | None |
| L3 | Data rights | Download my data, correct, delete account, withdraw consent. | Kenya DPA | MVP | None |
| L4 | Block and report users | Block, mute, report. | New | MVP | None |
| L5 | Emergency help | One tap to call emergency numbers and share location with the trusted contact. | New | V1 | None |
| L6 | Payment safety | All payments confirmed by the user's own tap or M-Pesa PIN; clear receipts. | New | MVP | None |

## M. Admin and operations

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| M1 | Admin console | Moderation queue, place merges and edits, claims, events approval, user reports. | New | MVP | Light |
| M2 | Agent log and controls | Every agent action logged; ability to pause an agent or a venue's automation. | New | MVP | None |
| M3 | Data quality dashboard | Coverage, freshness, duplicates, reports by area. | New | MVP | Light |
| M4 | Cost dashboard | Daily spend on maps, messaging, calls and AI, with limits. | New | MVP | None |
| M5 | Support inbox | User and venue support, linked to plans and bookings. | New | MVP | Light |

## N. Platforms and channels

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| N1 | iOS and Android apps | One shared code base. | R20 (iOS/Android) | MVP | None |
| N2 | Web app | Full app on the web; the no-install link (D3) is part of it. | R20 Features doc; go-to-market | MVP | None |
| N3 | Fuller WhatsApp flows | Beyond the MVP narrow service (O10): vote with list messages inside WhatsApp, edit a plan, check in on the night. Same narrow-service rules (no open assistant). | RS-26 | V1 | Core |
| N4 | Venue web portal | The venue side runs on the web, works on a phone. | New | MVP | None |
| N5 | Corporate accounts | Company billing, invoices, team plans. | RS-29 | V2 | None |
| N6 | Multi-city and currency | City, currency, language, payment and booking routes are settings, not code. | Founder brief (worldwide) | MVP (built in), Later (more cities) | None |

## O. Always-fresh hub and ask-anything finder (specs in `16` and `17`)

These carry the two core promises (`01`).

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| O1 | Discovery agents | Keep finding new venues and events from bought Google Maps data, Instagram and Facebook public pages and events, venue websites, event pages and ticketing sites, on a schedule. | Founder decision 29 Nov | MVP | Core |
| O2 | Extraction | Turn a post, poster, page or listing into structured fields (name, date, time, venue, price, ticket link, age limit, genre). | Founder decision 29 Nov | MVP | Core |
| O3 | De-duplication | Match the same event or venue found in several places into one listing, keeping every source link. | New | MVP | Light |
| O4 | Confidence score and verification queue | Each candidate gets a score; high scores publish automatically, middle scores go to a human check, low scores are dropped or held. | Founder decision 29 Nov | MVP | Core |
| O5 | Cancelled, moved and sold-out detection | Re-checks sources before the date; marks listings cancelled, moved, sold out or changed. | Founder decision 29 Nov | MVP | Core |
| O6 | Credit and link back | Every listing shows "Found on [source]" and links to the original ticket or venue page. Facts only are stored; images and text only where allowed. | Founder decision 29 Nov | MVP | None |
| O7 | Takedown and opt-out | Any venue, promoter or creator can ask us to remove or correct their content or stop us reading their page; done within 24 hours. | Founder decision 29 Nov | MVP | None |
| O8 | New this week | A feed and badge for venues and events added or reopened in the last 7 days. | Founder decision 29 Nov | MVP | Light |
| O9 | Ask anything (in app) | Type or voice-note any request; the finder searches our database, then the live web and social sources, and returns verified options with links and Book or Get tickets buttons. | Founder decision 29 Nov | MVP | Core |
| O10 | Plansy on WhatsApp | A narrow business service on a Plansy WhatsApp Business number: start a plan, vote, reminders, booking status, forwarded posters, short going-out finds that end in a plan or link. Not an open chatbot (Meta has barred general-purpose AI assistants since 15 Jan 2026). | Founder decision 29 Nov; RS-26; finder research | MVP | Core |
| O11 | Search grows the database | Every new place or event the finder meets goes to the verification queue (O4). | Founder decision 29 Nov | MVP | Light |
| O12 | Freshness stamps | "Checked 2 hours ago from the promoter's Instagram" on every listing. | New | MVP | None |
| O13 | Watch this for me | "Tell me when tickets for X go on sale" or "when a new rooftop opens in Westlands". | New | V1 | Core |
| O14 | Affiliate links | Use partner affiliate or referral links on ticket and booking links where they exist, disclosed to the user. | Founder decision 29 Nov | MVP (where available) | None |
| O15 | Human verification team tools | Queue, side-by-side source view, one-tap approve, edit, merge, reject. | Founder decision 29 Nov | MVP | Light |
| O16 | Poster to event | Upload or forward a poster; AI reads it into an event, labelled Unconfirmed until checked. | Finder research | MVP | Core |
| O17 | New-venue detection | Weekly grid scan, status flips, "opening" posts; two signals plus a human check before "new" or "closed". | Venues research | MVP | Core |
| O18 | Recurring events table | Annual events shown as "expected" before the new date is announced. | Venues research | MVP | Light |
| O19 | Opening soon with notify me | Dated future openings, human-checked, with a "tell me when it opens" button. | Venues research | MVP | None |
| O20 | Partner hotel offers | Brunches, day passes, staycations from 20–30 partner hotels; stay links via an affiliate programme where approved. | Venues research | MVP | Light |
| O21 | Business events feed | Curated conferences, expos, networking and meetups, tagged by sector. | Venues research | MVP | Light |
| O22 | Getaways | Weekend trips near Nairobi with drive time and tour affiliate links. | Venues research | V1 | Light |
| O23 | Venue and organiser self-serve submission | Venues and organisers add their own openings, events and offers. | Venues research | V1 | Light |

## P. Category taxonomy and personalisation by interest

One taxonomy for the whole app: search, feeds, the finder, discovery agents and the warehouse. Each item has one primary category plus tags.

| # | Category | Covers | Launch |
| --- | --- | --- | --- |
| 1 | Food | Restaurants, cafés, street food, openings, pop-ups, new menus | MVP |
| 2 | Drinks | Bars, wine, craft, cocktails, rooftops, happy hours | MVP |
| 3 | Nightlife | Clubs, parties, live music, karaoke, comedy | MVP |
| 4 | Events | Concerts, shows, sports, festivals | MVP |
| 5 | Hospitality | Brunches, day passes, staycations, hotel lounges | MVP (partner hotels) |
| 6 | Business | Expos, trade fairs, conferences, networking, meetups | MVP (curated) |
| 7 | Family | Kids, markets, parks | V1 |
| 8 | Culture | Art, theatre, cinema, cultural festivals | V1 |
| 9 | Wellness | Spas, gyms, yoga, retreats | V1 |
| 10 | Getaways | Naivasha, Nanyuki, Diani, Maasai Mara | V1 |

Cross-cutting tags: new, free, outdoor, budget band, group size, dress code, alcohol, accessibility, time (tonight, weekend, this month).

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| P1 | 3-tap persona start | At onboarding: who you are (student, young professional, founder or executive, family, visitor), budget, neighbourhood. Sets starting category weights; diet and allergies follow (A4, A5). | Venues research | MVP | None |
| P2 | Interests by category | Follow categories and sub-categories (for example "tech meetups", "rooftops", "kids' brunch"); weights then learn from saves, clicks and calendar adds. | Founder decision 29 Nov | MVP | Light |
| P3 | Persona digests | Weekly digest by persona: business users get a Monday "Business this month" digest; others a Thursday weekend digest. | Venues research | V1 | Light |


## Q. Data flywheel and retention (spec in `18-data-flywheel-and-warehouse.md`)

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| Q1 | Data warehouse with history | Places, events, sources, prices, openings and closures, demand signals, plans, bookings, reviews, all with history. | Founder decision 29 Nov | MVP | None |
| Q2 | Tracking plan | One event schema across app, web, WhatsApp and data ops. | New | MVP | None |
| Q3 | Model training loop | Taste profiles, group taste merge, "people like you", quality and freshness scores retrained weekly. | Founder decision 29 Nov | MVP (basic), V1 (weekly A/B) | Core |
| Q4 | Demand signals to discovery | Unanswered searches steer what the agents look for. | Founder decision 29 Nov | MVP | Light |
| Q5 | Favourite place alert | A saved place gets a new event or deal. | Founder decision 29 Nov | MVP | Light |
| Q6 | "New near you" alert | A new opening that fits your taste in your areas. | Founder decision 29 Nov | MVP | Light |
| Q7 | Price drop and deal alert | A saved place or event gets cheaper or has a deal. | Founder decision 29 Nov | V1 | Light |
| Q8 | Thursday weekend plan | Every Thursday, 3 ideas for each active crew with "start a plan". | Founder decision 29 Nov | MVP | Core |
| Q9 | Crew birthday reminder | Reminds the crew 10 days before a member's birthday (if shared) and offers a party plan. | Founder decision 29 Nov | V1 | None |
| Q10 | Notification limits | Max 1 push a day and 5 a week per user, quiet hours, per-type switches. | New | MVP | None |

## R. User tiers (prices and full inclusions in `docs/business/06-tiers-and-pricing.md`)

The core app stays free: hub, finder, plans, voting, booking, bill split and reviews. Paid tiers add convenience, never trust (no tier changes ratings, review order or the group pick).

| ID | Feature | What it does | Origin | Priority | AI |
| --- | --- | --- | --- | --- | --- |
| R1 | Free allowances | Monthly allowances with a visible counter: 40 concierge turns (soft cap) and 10 live finder searches; past them, answers come from our database. | Business plan 06; `17` | MVP | None |
| R2 | Plus | More concierge turns (200 [open]) and live searches (60 [open]) a month, priority booking on busy nights, early access to tickets where partners offer it, fewer promoted cards. | Business plan 06 | Later (2028) | None |
| R3 | Plus Group tier (renamed from "Crew", founder decision #19, 30 Nov 2026) | For the organiser: Plus perks for up to 10 members inside their plans, partner venues' crew offers, shared 400 turns and 120 live searches [open, Plus Group limits]. | Business plan 06 | Later (2028) | None |

## Count

220 features. 154 start in MVP (20 of them only in a basic form, finished later), 47 start in V1, 12 in V2, 6 Later, 1 Dropped. That MVP list is the long list; `14-mvp-scope.md` cuts it to what a small team can ship well in the first Nairobi release.
