# B41 readiness matrix, web half (checklist)

Source: `plan/06-testing-and-quality.md` section 6, read on 2 Dec 2026 (commit 12413b1). Screen names: `docs/product/11-screens-and-flows.md`. Admin access by role: `apps/admin/README.md` ("Who can do what").

Status of this file: the checklist is ready. No cell has been run: the sweep is held until Sun 13 Dec and until staging serves the merged sprint build (see `plan/readiness/B41-sweep.md`, section 1).

## How to read this file

- One **pair** is one screen seen by one role.
- Every pair is checked in **4 cells**: desktop browser light, desktop browser dark, phone browser light, phone browser dark. Each cell gets `pass`, `fail` (with a finding number) or `n/a by design` (the role is not meant to see the screen; say what it saw instead), and a screenshot name.
- Screenshot name: `<pair-id>-<d|p>-<l|d>.png`, for example `M06-23-org-d-l.png`. Screenshots are kept out of git; only the report and scripts are committed.
- **Refusal pairs** (a role opening a URL it must not open) are checked in the same 4 cells. Pass means: no data of the page shows, the message is plain, and the page is clean in light and dark.
- **Privacy pairs** (marked `P`): another role must not see a private answer. Pass means the private answer is absent from the page, the page source and the network responses the page loads.
- Roles use fixture accounts only. The Mac gives the account names. Roles: guest = signed-out guest; wguest = web guest in a Plan; member; org = organiser; host = host of a party; venue = venue staff; curator; mod = moderator; ops; founder.
- iOS and Android test builds, and screen 28 (swipe, app only), are **Mac owed** (section D).

## A. The 18 rows of plan/06 section 6

| Row | Area | Screens | Roles (as in plan/06) | Web pairs | Refusal pairs |
| --- | --- | --- | --- | --- | --- |
| M01 | First open, sign-in, onboarding | 1–7 | guest, member | 14 | 0 |
| M02 | Tonight home and Ask | 8, 9, 20 | guest, member | 6 | 0 |
| M03 | Explore, search, map, feeds, Right Now | 10–15 | guest, member | 12 | 0 |
| M04 | Place, menu, Takes list, event page | 16–19 | guest, member, venue (own place) | 12 | 0 |
| M05 | New Plan and invite | 21, 22 | org | 2 | 0 |
| M06 | Plan home, availability, private needs, pitch, vote, swipe | 23–28 | org, member, wguest | 15 | 0 |
| M07 | Deciding, It's on, booking, re-plan | 29–32 (with 31a–c, 32a–b) | org, member, wguest | 27 | 0 |
| M08 | The night: plan card, Square up, home safe | 33–35 | org, member, wguest (plan card) | 7 | 2 |
| M09 | Take composer | 36 | member | 1 | 0 |
| M10 | Party: host, page, invite | 37–39 | host, wguest | 4 | 2 |
| M11 | Profile, saves, Crews, Activity | 40–43 | member; another member viewing (privacy on and off) | 12 | 0 |
| M12 | Settings, privacy, data rights | 44, 45 | member | 2 | 0 |
| M13 | Submit, report | 46, 47 | member, guest | 4 | 0 |
| M14 | Web guest pages | W1–W4 | wguest on a throttled low-end phone | 4 | 0 |
| M15 | Venue page | V1–V8 | venue; a member trying the venue URLs (must be refused) | 8 | 8 |
| M16 | Admin console | X1–X11 | curator, mod, ops, founder; a member trying the admin URL (must be refused) | 44 | 11 |
| M17 | WhatsApp flows | F-12 | a team phone as a user; a team phone as a venue | 0 | 0 |
| M18 | Landing site | `apps/site` | signed-out visitor | 8 | 0 |
| | **Total** | | | **182** | **23** |

182 web pairs + 23 refusal pairs = 205 pairs, 820 cells. M17 is a phone test on a team phone: **Mac owed** (nothing in a browser except the "Get updates on WhatsApp" link on W2, which is listed under M14 and flow F-4).

## B. Screen by screen

`P` = privacy pair. `R` = refusal pair. Expected result is what the product docs say; where a doc is silent the checker records what shows and raises a finding only if it leaks or breaks.

### M01 First open, sign-in, onboarding (roles: guest, member)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M01-1 | 1 First open | guest, member | Member who is signed in should skip to Today |
| M01-2 | 2 Sign in | guest, member | Phone code and Google work on fixtures; "Skip for now" works; a member already signed in is not asked again |
| M01-3 | 3 Persona start | guest, member | 3 taps |
| M01-4 | 4 Allergies | guest, member | "None" option present |
| M01-5 | 5 Diet and faith | guest, member | Skippable |
| M01-6 | 6 Taste picks | guest, member | At least 3 tiles or skip |
| M01-7 | 7 Permissions (in context) | guest, member | Web: location and notifications only; contacts is Mac owed |

### M02 Tonight home and Ask (roles: guest, member)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M02-8 | 8 Today | guest, member | Ask bar, Tonight strip, For You and Friends tabs; a guest sees no friends' data |
| M02-9 | 9 Ask results | guest, member | Verified/Found/Unconfirmed labels; "still searching" row |
| M02-20 | 20 Concierge chat | guest, member | Cards with buttons; never tap a button that sends, books or pays on a live link (plan/06 section 1) |

### M03 Explore, search, map, feeds, Right Now (roles: guest, member)

| Pair prefix | Screen | Roles |
| --- | --- | --- |
| M03-10 | 10 Explore | guest, member |
| M03-11 | 11 Search results | guest, member |
| M03-12 | 12 Filters sheet | guest, member |
| M03-13 | 13 Map | guest, member |
| M03-14 | 14 Feed screens | guest, member |
| M03-15 | 15 Right Now | guest, member |

### M04 Place, menu, Takes list, event page (roles: guest, member, venue on own place)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M04-16 | 16 Place page | guest, member, venue | Every card shows source and "checked" time; ratings by source; venue on own place sees the claimed badge |
| M04-17 | 17 Menu | guest, member, venue | "My allergies" filter only for a signed-in member |
| M04-18 | 18 Reviews list | guest, member, venue | Network view needs sign-in; public view for a guest |
| M04-19 | 19 Event page | guest, member, venue | Source and checked time; Get tickets is a link-out |

Extra check (not counted): venue staff opening a place they do not own sees no edit actions.

### M05 New Plan and invite (role: org)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M05-21 | 21 New plan (Simple mode) | org | "More options" is one tap away, never shown first |
| M05-22 | 22 Share and invite | org | Share text has no friends' names beyond the organiser |

### M06 Plan home, availability, private needs, pitch, vote, swipe (roles: org, member, wguest) — all `P`

| Pair prefix | Screen | Roles | Private-answer check |
| --- | --- | --- | --- |
| M06-23 | 23 Plan home | org, member, wguest | No member's Can't reason, budget cap or start area shows to another role |
| M06-24 | 24 Time slots | org, member, wguest | Same |
| M06-25 | 25 Private needs | org, member, wguest | Budget cap, not tonight and start area are visible only to the person who set them |
| M06-26 | 26 Suggest | org, member, wguest | "1 suggestion left" counts per person |
| M06-27 | 27 Vote list | org, member, wguest | Totals show only after your own vote; Can't reason private; small plans carry the "not anonymous" line |
| M06-28 | 28 Swipe | org, member, wguest | **App only: Mac owed** (3 pairs, not counted in 15) |

### M07 Deciding, It's on, booking, re-plan (roles: org, member, wguest)

Screens: 29, 30, 31, 31a, 31b, 31c, 32, 32a, 32b. 9 screens × 3 roles = 27 pairs.

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M07-29 | 29 Deciding | org, member, wguest | Short animation; check reduced-motion |
| M07-30 | 30 Decided ("It's on") | org, member, wguest | "Why this won" line; the card as an image and a line to post |
| M07-31 | 31 Booking sheet | org, member, wguest | Only the organiser (or co-organiser) books; the exact message shows before the tap; "Nothing is sent without you". **Do not tap Send on staging** unless the fake-venue environment is shown on screen |
| M07-31a | 31a Hold sheet | org, member, wguest | Same |
| M07-31b | 31b "Did they say yes?" | org, member, wguest | Yes / No / Another time / Still waiting / Wrong number |
| M07-31c | 31c Still on | org, member, wguest | "Still on for 8pm, 6 people?" |
| M07-32 | 32 Re-pick | org, member, wguest | Asker and organiser see different options |
| M07-32a | 32a Helper | org, member, wguest | "Can you help book?" |
| M07-32b | 32b Changes | org, member, wguest | Cancel sheet shows the exact venue message |

Where a role is not meant to see a screen (for example wguest on 31), the result is `n/a by design` with what was shown.

### M08 The night: plan card, Square up, home safe (roles: org, member, wguest on the plan card)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M08-33 | 33 Plan card (the night) | org, member, wguest | Directions, running late, share plan |
| M08-34 | 34 Bill split | org, member | Shares sum to the bill; **do not tap pay or request** on a live link; payments go to the sandbox |
| M08-35 | 35 Home safe | org, member | |
| M08-34-R | 34 Bill split | wguest | R: must be refused or not offered |
| M08-35-R | 35 Home safe | wguest | R: same |

### M09 Take composer (role: member)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M09-36 | 36 Review composer | member | Slider, tags, criteria, photo, voice, text; do not press Post on a real place: use the fixture environment |

### M10 Party: host, page, invite (roles: host, wguest)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M10-37 | 37 Host a party | host | |
| M10-38 | 38 Party page (host) | host | Guest list and answers visible to the host only |
| M10-39 | 39 Party invite (guest, web) | host (preview), wguest | Guest sees details and RSVP, not the guest list |
| M10-37-R | 37 Host a party | wguest | R |
| M10-38-R | 38 Party page (host) | wguest | R, and `P`: no guest list or answers |

### M11 Profile, saves, Crews, Activity (roles: member; another member viewing with privacy on and off)

Three role columns: `own` (the member), `other-on` (another member, owner's privacy settings on), `other-off` (privacy settings off).

| Pair prefix | Screen | Roles | Private-answer check |
| --- | --- | --- | --- |
| M11-40 | 40 Profile | own, other-on, other-off | Settings on: other member sees only what the settings allow |
| M11-41 | 41 Saves and collections | own, other-on, other-off | Private collections never show to another member |
| M11-42 | 42 Crews | own, other-on, other-off | Group memory and past plans are the member's own |
| M11-43 | 43 Activity | own, other-on, other-off | Notifications are the member's own: another member must be refused |

### M12 Settings, privacy, data rights (role: member)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M12-44 | 44 Settings | member | Language, low-data mode, notifications per type |
| M12-45 | 45 Privacy | member | Export and delete only on a fixture account created for the sweep; the delete result is recorded, then the account is not reused |

### M13 Submit, report (roles: member, guest)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M13-46 | 46 Submit an event / Add a missing place / Forward a poster | member, guest | A guest may be asked to sign in: record which |
| M13-47 | 47 Report | member, guest | Report goes to the fixture queue |

### M14 Web guest pages (role: wguest on a throttled low-end phone)

Run with the throttled profile named in plan/06 section 2 (low-end phone, slow network). First load of W1 must be under 300 KB (plan/06 section 3).

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M14-W1 | W1 Plan landing | wguest | Options as buttons; "I'm in, B works"; "Can't make it"; no friends' names; under 300 KB |
| M14-W2 | W2 Get updates on WhatsApp | wguest | Opens wa.me with "JOIN <code>"; link only, nothing sent |
| M14-W3 | W3 Plan home (light) | wguest | Who is in by first name after joining |
| M14-W4 | W4 Crew link | wguest | "Join … crew"; chooser with more than one live plan |

Extra (not counted, not in the plan/06 row): W5 "Get the app" prompt, shown once after the plan locks. Raise as a minor doc mismatch if W5 is built and the row stops at W4.

### M15 Venue page (roles: venue; member refused)

| Pair prefix | Screen | Roles | Notes |
| --- | --- | --- | --- |
| M15-V1 | V1 Claim landing | venue; member (R) | If V1 is public by design, record `n/a by design` for the member and raise a minor doc mismatch against plan/06 |
| M15-V2 | V2 Verify | venue; member (R) | |
| M15-V3 | V3 Venue terms | venue; member (R) | |
| M15-V4 | V4 Listing editor | venue; member (R) | |
| M15-V5 | V5 Menu and allergens | venue; member (R) | |
| M15-V6 | V6 Bookings from Plansy | venue; member (R) | Read-only list |
| M15-V7 | V7 Reviews | venue; member (R) | |
| M15-V8 | V8 Remove or correct | venue; member (R) | |

Also try the V-page URLs with a venue's `placeId` for a place the staff account does not own (extra check, not counted).

### M16 Admin console (roles: curator, mod, ops, founder; member refused)

Expected access, from `apps/admin/README.md`. The 44 pairs include the roles that must be refused; those are marked `R`.

| Screen | curator | mod | ops | founder | member |
| --- | --- | --- | --- | --- | --- |
| X1 Verification queue | allow | R | allow | allow | R |
| X2 Place editor and merges | allow | R | allow | allow | R |
| X3 Events editor | allow | R | allow | allow | R |
| X4 Claims | allow | R | allow | allow | R |
| X5 Moderation | R | allow | R | allow | R |
| X6 Takedowns | allow | R | allow | allow | R |
| X7 Agent log and controls | not stated | not stated | allow (pause switches) | allow | R |
| X8 Bookings desk | R | R | allow | allow | R |
| X9 Data quality | not stated | not stated | not stated | not stated | R |
| X10 Cost dashboard | not stated | not stated | not stated | allow (cost caps) | R |
| X11 Sources | allow (pause a source) | R | allow | allow (all switches) | R |

Where the README is silent, the checker records what each role sees and raises a finding only if the page leaks data, breaks, or the README and the product disagree. The README says the database enforces the table: a refused role must get no data, not just a hidden button. The checker also tries the screen's data route directly with the refused role's session. Read-only on the product: never approve, reject, merge, pause or switch anything on staging.

### M17 WhatsApp flows (F-12)

Mac owed: a team phone as a user and a team phone as a venue. No browser pair.

### M18 Landing site (role: signed-out visitor)

| Pair prefix | Page |
| --- | --- |
| M18-home | `/` |
| M18-organisers | `/organisers` |
| M18-venues | `/venues` |
| M18-privacy | `/privacy` |
| M18-takedown | `/takedown` (form: look only, do not submit) |
| M18-thanks | `/thanks` |
| M18-thanks-not-sent | `/thanks/not-sent` |
| M18-404 | the not-found page |

Also: `/robots.txt` and `/sitemap.xml` answer (look only).

## C. Flows by hand, in a browser (once each, end to end)

Result column in the report. Mac owed items are listed in section D.

| Flow | Source | Browser run | Notes |
| --- | --- | --- | --- |
| F-1 Onboarding | doc 11 | yes | Under 60 seconds |
| F-2 Home and Ask | doc 11 | yes | Cards under 3 seconds from our data; "Wrong or missing?" at the bottom |
| F-3 Place page | doc 11 | yes | |
| F-4 Group plan, Simple mode | doc 11 | yes | Two browser contexts: organiser and web guest; one-tap "I'm in" |
| F-4a Open vote | doc 11 | yes | Picks become Ins, nobody counted twice |
| F-5 Booking | doc 11 | yes, fake venue only | Stop before any real send; tracker states Sent, Seen, Confirmed, Held, No reply |
| F-6 Concierge chat | doc 11 | yes | Booking or payment step opens the normal sheet for the user's tap |
| F-7 Review | doc 11 | yes, fixture place | |
| F-8 Host a party | doc 11 | yes | RSVP as a web guest in a second context |
| F-9 Profile | doc 11 | yes | |
| F-10 Venue claim | doc 11 | yes | Fixture venue |
| F-11 Admin verification | doc 11 | yes, look only | Fixture queue; no decision is made on staging |
| F-12 WhatsApp | doc 11 | no | **Mac owed**: team phone. Browser part (W2 link) is under M14 |

Extra hand flows from plan/06 section 6:

| Flow | Browser run | Notes |
| --- | --- | --- |
| A booking with a silent venue | yes, fake venue with time travel | Needs the fake-venue environment on staging |
| A booking with a counter-offer | yes, fake venue | Same |
| A guest joining after the lock | yes | Two contexts |
| "Can't make it" at each stage | yes | Stages: before vote, during vote, decided, booked, the night |
| Going offline mid-vote | yes | Browser offline mode on the vote page, then back online |
| Takedown inside the clock | no | **Mac owed** (drill) |
| Vendor purge | no | **Mac owed** (drill) |
| The budget breaker tripping | no | **Mac owed** (drill) |

## D. Mac owed (not done in this sweep)

- iOS and Android test builds: every screen above, by the same cells.
- Screen 28 Swipe (app only), 3 pairs.
- Screen 7 contacts permission (native).
- M17 / F-12 WhatsApp on a team phone, as a user and as a venue.
- Maestro runs F-1 to F-9.
- The founder walks the core loop himself on his own phone and says yes.
- Drills: takedown inside the clock, vendor purge, budget breaker; restore, WhatsApp number off, model provider off (plan/06 section 2 "Drills").
- Accessibility manual pass, performance measures, launch checklist (plan/06 section 7).

## E. Checks that run on every page

1. Light and dark both render with no clipped text, no unreadable contrast, no placeholder text ("lorem", "TODO", "undefined", "null", "NaN").
2. No dead buttons (every visible button or link does something or is shown as disabled).
3. Sentence case and brand voice (`brand/BRAND.md`).
4. No mention of the AI vendor, the model or a model name on any screen.
5. Data is made up (fixtures or open place data); a screen that shows what looks like a real person's phone, email or location is a blocker.
6. Listing cards show source and "checked" time.
7. Phone width 390 px, no horizontal scroll; desktop 1280 px.
