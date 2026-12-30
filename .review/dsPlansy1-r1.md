# dsPlansy1: designer's review, round 1

Reviewed commit: d9959bbac8215c57807aea80e63934936789c3b8

Read only. No program file was changed. One fault that touches sign-in, safety or privacy is not described here; such lines read "one more, told to the owner".

## How it was looked at

- The web app, its server and its database ran on one machine with the repository's own made-up Nairobi: 315 places and 150 events. The people and plans were made up too.
- Sizes: phone 393 wide, Mac 1440 wide, light and dark.
- The phone app was seen as its own web build at 393 wide. It was not run on an iPhone or an Android phone.
- Held against `brand/v2/BRAND-V2.md` and `docs/design/FIX-SPEC-2026-12-04.md` ("the spec" below; "rule 7" means its system rule 7). Where they are silent, a fault says "good practice".
- Pictures are in `.review/dsPlansy1/`. Links to a plan and its spoken code are covered.
- All sizes and places down the page below are in points, on the 393 wide phone.

## Marks

5 is very good, 4 is good, 3 is usable with clear faults, 2 is weak, 1 is broken. "–" means it could not be judged here.

Columns: **Calm** (calm and clean), **Action** (one clear main action), **Space** (spacing and line), **Type**, **Colour** (colour and contrast), **Move** (movement), **Words** (plain words), **States** (empty, loading, error), **Fast** (how fast it feels).

### Web app

| Screen | Calm | Action | Space | Type | Colour | Move | Words | States | Fast |
|---|---|---|---|---|---|---|---|---|---|
| Today (first visit) | 2 | 3 | 2 | 3 | 4 | 4 | 3 | 2 | 5 |
| Sign-in | 4 | 4 | 3 | 4 | 3 | 4 | 3 | 4 | 5 |
| Explore and search | 2 | 3 | 3 | 3 | 4 | 3 | 3 | 3 | 5 |
| Map | 2 | 2 | 2 | 4 | 4 | 4 | 3 | – | 4 |
| Place | 3 | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 5 |
| Event | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 5 |
| Ask | 2 | 3 | 3 | 3 | 3 | 4 | 2 | 3 | 5 |
| Plan and its votes | 2 | 1 | 3 | 3 | 3 | 5 | 4 | 3 | 4 |
| Plans list | 3 | 5 | 2 | 4 | 3 | 4 | 4 | 3 | 4 |
| Invited guest | 4 | 5 | 3 | 4 | 4 | 5 | 5 | 5 | 5 |
| The night, with Home safe | 2 | 2 | 2 | 3 | 3 | 4 | 3 | 3 | 4 |
| Square up | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 3 | 4 |
| My account | 3 | 4 | 3 | 3 | 4 | 4 | 4 | 3 | 5 |

### Phone app (its web build)

| Screen | Calm | Action | Space | Type | Colour | Move | Words | States | Fast |
|---|---|---|---|---|---|---|---|---|---|
| Today | 3 | 4 | 4 | 4 | 4 | 3 | 3 | 2 | – |
| First visit and sign-in | 4 | 4 | 4 | 3 | 3 | 3 | 3 | 4 | – |
| Explore and search | 2 | 3 | 2 | 4 | 3 | 4 | 3 | 3 | – |
| Map | 3 | 3 | 3 | 4 | 4 | 4 | 4 | – | – |
| Place | 3 | 2 | 4 | 4 | 4 | 4 | 2 | 3 | – |
| Event | 4 | 2 | 4 | 4 | 4 | 4 | 3 | 4 | – |
| Ask | 3 | 4 | 4 | 4 | 3 | 4 | 3 | 4 | – |
| Plan and its votes | 4 | 4 | 4 | 3 | 2 | 4 | 3 | 4 | – |
| Plans list | 3 | 3 | 4 | 3 | 4 | 4 | 3 | 3 | – |
| Home safe | 3 | 3 | 4 | 3 | 3 | 4 | 4 | 4 | – |
| Square up | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | – |
| My account | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | – |

How movement and speed were marked. No screen on either app has anything that loops. Web buttons change in 180 ms or less, inside the rule's scale. Movement marks rest on that and on how far the page jumps while it loads; the feel of slides and buzzes on a real phone was not judged. On the web the largest item showed within 0.9 seconds on this machine. On a slowed phone (4 times slower, weak network) Today took 0.7 s, Explore 1.1 s, a place 0.8 s and the guest page 0.9 s. The phone app can not be timed fairly from a web build, so it has "–".

### Why, for each mark under 4

**Web: Today.** Calm 2: 17 chips in 8 rows before the first card (F1). Action 3: Ask, Sign in and chips all come before what is on. Space 2: the first card starts at 845 of 852 (F1). Type 3: small capitals and letter-spaced lines (F21). Words 3: "18:30" and "6:30pm" on one card (F7). States 2: five or six empty rows with a heading each (F6).

**Web: Sign-in.** Space 3, Colour 3, Words 3: one more, told to the owner.

**Web: Explore and search.** Calm 2: three chip rows, a note, a switch and an empty block before the first place (F9). Action 3: the blue Search button and two blue chips compete. Space 3: the first place starts below the first screen (F9). Type 3: 11 point text and small capitals (F21, F22). Move 3: the page jumped by 0.15 on one of two loads (F9). Words 3: "Source not recorded", "Found" (F8). States 3: the empty Trending block is as large as real content (F9).

**Web: Map.** Calm 2: 48 dots on top of each other (F3). Action 2: a dot can hardly be chosen (F3). Space 2: the map starts at 480 (F3). Words 3: the note about hours is hard to follow (F3).

**Web: Place.** Calm 3: four tags and three near-equal drawings (F8, F10). Words 3: "Not claimed" beside "Verified" (F8).

**Web: Event.** Type 3: the date is in purple small capitals (F21).

**Web: Ask.** Calm 2: each answer card has nine lines and five buttons (F11). Action 3: three ways to ask on one Mac page (F12). Space 3: the empty page is one field and then nothing (F12). Type 3: small capitals such as "PLACE · STREET-FOOD" (F21). Colour 3: Tilly has two faces and is blue here (F12). Words 2: every fact twice, "KSh" and "KES" mixed (F11). States 3: the empty page gives no example (F12).

**Web: Plan and its votes.** Calm 2: ten boxes, about 3,600 long for the organiser (F2). Action 1: the vote is 1.4 to 2 screens down, with no filled button in view (F2). Space 3: boxes of equal weight, nothing leads (F2). Type 3: wide letter spacing on headings (F21). Colour 3: grey on grey buttons at 4.22:1 (F22). States 3: "Something went wrong" does not say what (F19), and the loading shape is not the plan's (F20).

**Web: Plans list.** Space 2: a row folds to five lines next to two tags (F14). Colour 3: every state has the same blue tag (F14). Calm 3: same reason (F14). States 3: the error does not say what is safe (F19).

**Web: Invited guest.** Space 3: 300 of dark band before the question, and no price or area to choose by (F16).

**Web: The night.** Calm 2: 11 link buttons and four filled ones (F15). Action 2: Uber, message, send and Square up all look like the main thing (F15). Space 2: button text runs over its edge (F15). Type 3: small capitals (F21). Colour 3: "Coming" is 4.31:1 (F22). Words 3: "Bookings are on the plan's page." with no link (F15). States 3: "Photos are not switched on here yet." (F15). For Home safe: one more, told to the owner.

**Web: Square up.** Action 3: "Share the split" is grey and does not say why (F17). States 3: the example "11,680" looks like a filled-in bill (F17).

**Web: My account.** Calm 3 and Space 3: two different left edges on one page (F18). Type 3: two letter styles on one page (F21). States 3: the general error text (F19).

**App: Today.** Calm 3 and States 2: four or more empty rows (F6). When loading fails, two errors with two causes show at once (F19). Words 3: "18:30" beside "6:30pm" (F7). Move 3: the page jumped by 0.20 on load (F20).

**App: First visit and sign-in.** Type 3: the brand letter is not in the app, so the Welcome headline falls back to another one (F21). Move 3: jumped by 0.20 on load, partly the letters arriving (F20). Colour 3 and Words 3: one more, told to the owner.

**App: Explore and search.** Calm 2 and Space 2: five rows of controls, then an empty block, with a button floating over the content (F5, F9). Action 3: two ways to search (F5). Colour 3: the date on a card is 3.32:1 (F22). Words 3: "Source not recorded" (F8). States 3: as on the web (F9).

**App: Map.** Calm 3, Action 3, Space 3: controls take the top half and close pins overlap (F3, F9).

**App: Place.** Action 2: the main button is wrong for a walk-in place (F4). Calm 3: Save twice (F10). Words 2: "Not claimed by the venue", "Source not recorded" and "—" (F8). States 3: the error page is a grey box with no place name (F19).

**App: Event.** Action 2: the only actions are plain text (F13). Words 3: "Unconfirmed" and then the same again in a sentence (F13).

**App: Ask.** Calm 3: one more, told to the owner. Colour 3: the hint in the field is 4.36:1 (F22). Words 3: one more, told to the owner.

**App: Plan and its votes.** Type 3: small capitals (F21). Colour 2: a chosen "In" is purple, the colour of Maybe (F25). Words 3: "Closes Tomorrow, 12pm", "or at Tomorrow, 12pm" (F23).

**App: Plans list.** Calm 3: two tags on each card (F14). Action 3: "Start a plan" twice on the empty page (F24). Type 3: small capitals (F21). Words 3: "Nothing on tonight. Yet." is not the brand's line (F24). States 3: a red box with no title (F19).

**App: Home safe.** Calm 3, Action 3, Type 3, Colour 3: one more, told to the owner.

## Faults

**Serious: 4**

**Small: 21**

The two counts leave out "one more, told to the owner".

### Serious

**F1. Web Today: the first screen shows nothing that is on tonight.** Pictures: `web-01-today.jpg`, `web-04-today-mac-dark.jpg`.
- Now: the page asks "What's on tonight?". Then come 5 example chips, 10 area chips and 4 day chips. "Our picks" starts at 801 and its first card at 845, on a screen 852 high.
- Instead: the first event card is at least half visible on the first screen. The dark band is at most 260 high: headline, then the Ask field. Drop the second line on the phone. Example chips: one row that scrolls sideways. Below the band: one row with the days (Tonight, Tomorrow, This weekend, Late night) and, at its start, one "All Nairobi" button that opens the list of areas. Then "Our picks" at about 400.
- Rule: the spec's Today target ("one row", chips that scroll) and rule 7. A person can not find the main thing.
- Files: `apps/web/app/(consumer)/page.tsx` (lines 51 to 66), `apps/web/src/consumer/components/TodayRows.tsx` (92), `apps/web/src/consumer/consumer.css` (86 to 99).
- Work: middle.

**F2. Web plan: the vote is hidden far down the page.** Pictures: `web-13-plan-vote-first-screen.jpg`, `web-14-plan-vote-whole-page.jpg` (one long page, cut in four, read left to right).
- Now: the header says "Votes close in 1d" and the step says "Vote". A friend finds the first place to vote on at 1,189 (simple vote) or 1,418 (full vote). For the organiser "Pitch and vote" is at 1,786 and "Lock it now" at 2,530. Before that come a note, invite, most people, time and private needs. No button in view is filled.
- Instead, while people vote, in this order:
  1. Header and step bar.
  2. The vote box, starting at 480 or higher. Title "Which works for you?".
  3. Organiser only: "Ready to decide?" with "Lock it now".
  4. "Does the time work?" as one box. Once answered, one line: "You said it works · Change".
  5. One row, "Your private needs · Only you see these", that opens when tapped.
  6. Invite: "Share on WhatsApp" and "Copy link".
  7. Plan chat.
  8. One row, "Plan settings", that opens to the note, most people, when voting closes and hide votes.
- One filled button on the page. Friend, before voting: none is needed, the vote buttons are in view. Organiser with no one else in the plan: "Share on WhatsApp". Organiser with votes in: "Lock it now".
- Rule: rule 7 (one main action) and the spec's plan target (private needs as one row; one action that follows the stage). A person can not find the main thing.
- Files: `apps/web/src/consumer/plan/PlanHome.tsx` (198 to 208), with `PlanSections.tsx`, `Pitches.tsx`, `plan.css`.
- Work: middle.

**F3. Web map: places can not be told apart or picked.** Picture: `web-06-map.jpg`.
- Now: 48 equal dots of 22 wide. 44 of them lie on top of another. None has a name. A tap opens a place page at once, so a wrong tap throws the person off the map. The map starts at 480, under a search field, three chip rows, Filters and a note.
- Instead: dots that touch join into one circle, 36 wide, with a number; a tap zooms in. A single place is a 28 wide dot with a tap area of 44. The first tap selects it: it grows to 36 and a card rises at the bottom, 12 from each edge, with picture 56, name, "Food · Kilimani · KSh 1,700 a head" and the button "Open". A second place swaps the card. On the phone the map starts at 200 or higher: search field, one chip row, map. Filters goes inside the search field.
- Replace the note by "Open now, near the city centre. Call ahead for big groups."
- Rule: rule 3 (44 by 44) and the spec's Explore target (at most two rows of controls). A person can not do the main thing.
- Files: `apps/web/src/consumer/components/ExploreMap.tsx`, pin styles in `apps/web/src/consumer/consumer.css`, `apps/web/app/(consumer)/explore/places-explore.tsx`.
- Work: middle.

**F4. Phone app: a walk-in place offers "Book" as its main button.** Pictures: `app-04-place-walk-in.jpg`, `app-05-book-walk-in.jpg`.
- Now: this place takes walk-ins only, and the web page says so. The phone app shows a filled "Book" and opens a full booking form with people, day, time and name. In the made-up data 80 of 315 places are walk-in only.
- Instead: the filled button is "Plan this" on every place, or "Pitch" when the person has an open plan. "Book" stands beside it, light blue, only when the place takes bookings. For a walk-in place there is no "Book"; the line under the address says "Walk-ins only: just turn up."
- Rule: the spec's place target ("filled 'Plan this' (the core action). 'Book' appears as tinted beside it only when the place takes bookings"). A person is misled.
- File: `apps/mobile/src/features/place/PlaceScreen.tsx` (365 to 373; how a place takes bookings is known at 420).
- Work: small.

### Small

**F5. Phone app: "Search with filters" floats over the page.** Picture: `app-03-explore.jpg`. It covers "See all" and cards as the page moves. Instead: remove it. The field at the top is the way in, and the filter button beside it is already there. Rule: rule 5 and the spec's Explore target, which says to remove this button. Files: `apps/mobile/src/features/search/SearchEntry.tsx`, `apps/mobile/app/(tabs)/explore.tsx` (10). Work: small.

**F6. Today: rows with nothing in them.** Pictures: `web-03-today-empty-rows.jpg`, `app-13-today-empty-rows.jpg`. "Trending near you", "Trending on social media", "Want to go", "New and rising" and more each show a heading and "Nothing yet". Instead: do not draw an empty row at all. If every row is empty: "Quiet around here right now." / "Try another area or ask Tilly." / "Ask Tilly". Rule: rule 5. Files: `apps/api/src/modules/places/today.ts` (82 to 90, 267), `apps/web/src/consumer/components/TodayRows.tsx`, `apps/mobile/src/features/tonight/today/`. Work: small.

**F7. Today: the day chips and the cards do not agree.** Picture: `web-02-today-tomorrow.jpg`. With "Tomorrow" chosen, the first row changes, but "Our picks" still shows tonight's and today's events. On Tonight, "Our picks" and "What's on nearby" show mostly the same events. Each picture also has a blue tag, "CBD · starts 18:30 · from KSh 1,300", which is cut off and repeats the text below in another clock style. "Sold out" is in small grey under the card, while the card says "Free entry". Instead: every row with events follows the chosen day. One event shows once on the page. Remove the blue tag. Times are always "6:30pm". A sold-out event has one tag, "Sold out", on the picture. Rule: rule 9 (time words), rule 6 (one tag). Files: `apps/api/src/modules/places/today.ts` (41, 103, 157), `packages/ranking/src/engine/suggest.ts` (319), `apps/web/src/consumer/components/cards.tsx`. Work: middle.

**F8. Trust words that say nothing or disagree.** Pictures: `web-07-search.jpg`, `web-08-place.jpg`, `web-09-place-mac-dark.jpg`, `app-04-place-walk-in.jpg`. "Not claimed" stands beside a green "Verified". "Source not recorded", "Not claimed by the venue", "Found" and "—" are shown. Instead: one grey line at the end of the overview, "Checked 2 Nov 2026 · Source: the venue's website"; leave out what is not known. Near the header at most one tag, the opening hours. "Run this place? Claim it" as a plain link at the very end. A rating nobody gave is not drawn. Rule: rule 6, which names these words. Files: `packages/ui-web/src/components/Badge.tsx` (25, 28), `apps/web/app/(consumer)/search/model.ts` (322, 332), `apps/mobile/src/features/place/PlaceScreen.tsx` (276 to 279), `apps/mobile/src/features/explore/hub/words.ts` (159). Work: small.

**F9. Explore: too much before the first place.** Pictures: `web-05-explore.jpg`, `app-03-explore.jpg`. Web: search, three chip rows, "Bars and nightlife have their own filters.", a List and Map switch, then an empty "Trending now" as tall as half a screen. The phone app has five rows. The web page is about 12,000 long with 48 cards. Instead: row 1 the search field with a filter button in it; row 2 kinds of place, with "Open now" as the last chip. The area is a button beside the title: "Nairobi ›". List and Map is one button at the top right. No empty Trending block. Show 12 places, then "Show more". Keep the space for a late row free, so nothing jumps. Rule: rule 5 and the spec's Explore target. Files: `apps/web/app/(consumer)/explore/places-explore.tsx` (108), `ExploreControls.tsx`, `TrendingSection.tsx`, `apps/mobile/src/features/explore/ExploreScreen.tsx`. Work: middle.

**F10. Place page: doubles.** Pictures: `web-08-place.jpg`, `web-09-place-mac-dark.jpg`, `app-04-place-walk-in.jpg`. Without photos the web shows three to five near-equal drawings and "Illustrations stand in until the venue adds photos.". The phone page has Save twice. Instead: with no photo, one quiet picture area 160 high on the phone, no gallery on the Mac and no line about it. Save only in the top bar. "Write a take" moves to the Takes tab. Rule: the spec's place target ("without photos, no gallery"), rule 7 (no action twice). Files: the web place page under `apps/web/app/(consumer)/places/`, `apps/mobile/src/features/place/PlaceScreen.tsx`. Work: small.

**F11. Ask: answers say everything twice.** Picture: `web-12-ask-answer.jpg`. One card says "Westlands · about KSh 300 a head" and "Westlands · about KES 300 a person · fits 27", then "Checked 10 days ago" and "Found on Plansy listing, checked 10 days ago", then "Found on Their website". It has five buttons. "Near Westlands" also lists other areas without a word. Instead, four lines: name; "Street food · Westlands · about KSh 300 a head"; one reason, such as "Under your KSh 2,000 and takes 6 people"; "Checked 10 days ago · their website" as a small link. Buttons: "Plan this" and "Save", the rest on the place page. Always "KSh" and "a head". For other areas a heading: "A little further away". Rule: rule 6, rule 9 (no filler). Files: `apps/web/app/(consumer)/ask/AskCard.tsx`, `model.ts` (48), `services/agents/src/finder/router.ts` (1544). Work: middle.

**F12. Ask: the empty page is empty, and Tilly has two faces.** Pictures: `web-11-ask-empty-mac.jpg`, `web-12-ask-answer.jpg`, `web-26-ask-nothing-found.jpg`. The Mac page shows "Ask Tilly" in the menu, a field in the bar and a third on the page. Tilly is a dark face here and a purple star in plans and in the phone app. When nothing is found Tilly asks "What are you in the mood for?" as if no question came. Instead: hide the field in the bar on the Ask page. Under the field one line, "Food, events, days out. I say how sure I am.", and four example chips, as the phone app has. Tilly is the purple mark at 28 everywhere. Nothing found: "I found nothing for that." with "Try another area or fewer wishes." Rule: rule 8, rule 7, the spec's Ask target. Files: `apps/web/app/(consumer)/ask/page.tsx`, `AskAnswer.tsx`, `apps/web/src/consumer/components/Nav.tsx`, `packages/ui-web/src/components/Tilly.tsx`. Work: small.

**F13. Phone app event: no filled button.** Picture: `app-06-event.jpg`. "Plan this" and "Pitch" are plain blue words in the bottom bar. Instead: filled "Plan this", full width; with an open plan, filled "Pitch". "Get tickets" light blue beside it when there is a link. "Unconfirmed" is said once: tag "Unconfirmed", then "Check the organiser's page before you go." Rule: rule 7, the spec's event target. File: `apps/mobile/src/features/event/EventScreen.tsx` (228, 293 to 295). Work: small.

**F14. Plans list: squeezed rows, every state the same blue.** Pictures: `web-16-plans.jpg`, `web-17-plans-mac-dark.jpg`, `app-09-plans-dark.jpg`. Two tags push the name and date into five lines on the phone. "Booked", "It's on", "Voting" and "Done" look alike on the web. Instead: each row two lines. Line 1: name, one tag at the right. Line 2: "Thu 31 Dec · 3 people". Leave out "You're organising". While voting the tag is "Closes in 1d"; otherwise the state. "It's on" and "Booked" green, "Done" and "Called off" grey, the rest blue. Rule: rule 6 (one tag per card), the spec's Plans target. Files: `apps/web/src/consumer/plan/PlansList.tsx` (75, 76), `apps/mobile/src/features/plan/screens/Plans.tsx`. Work: small.

**F15. The night page: everything shouts.** Picture: `web-21-night-rides.jpg`. Four filled buttons (blue Uber, green message, green send, blue Square up). "Message the venue" and "Send on WhatsApp" run over the edge of their buttons. "◂ The plan" is as wide as a main button. "Photos are not switched on here yet." and "Bookings are on the plan's page." lead nowhere. When the night is over, the way there is still first. Instead: back is a plain "‹ The plan" at the left. Before the night: one filled "Directions", then one row "Get a ride" that opens Uber, Bolt and Little. "Message the venue" is grey, and buttons whose words do not fit take the full width. After the night: "Square up" is first and the only filled one; the way there is folded. Leave out the photo box while it is off. "See the booking" is a link to the plan. Rule: rule 7, rule 8 (nothing that is not on). Files: `apps/web/app/(consumer)/night/_night/NightView.tsx` (46, 131, 153), `Album.tsx` (51), `night.css`. Work: middle.

**F16. Invited guest: too little to choose by.** Pictures: `web-18-guest.jpg`, `web-19-guest-dark.jpg`. The choices show only "Food" and a grey box; price and area, which members see, are missing. The dark band takes 300. Instead: line 2 "Kilimani · about KSh 1,700 a head"; without a photo, no box. The band is at most 200. In dark the main button is Cobalt `#2457F5` with white words, as on other pages; now it is light blue here and dark blue there. Rule: good practice (a choice needs its facts), rule 1 (filled buttons Cobalt in light and dark). Files: `apps/web/app/(guest)/_components/guest/Parts.tsx`, `GuestApp.tsx`, `apps/web/app/(guest)/_styles/guest-v2.css` (46, 57). Work: small.

**F17. Square up: the example looks like a real bill.** Picture: `web-22-square-up.jpg`. "11,680" stands in the field, and "Share the split" is grey with no reason. Instead: field empty with "0"; under the grey button "Add the bill total first." Rule: rule 8, good practice (a disabled button says why). File: `apps/web/app/(consumer)/night/_night/SquareUpView.tsx` (151, 244). Work: small.

**F18. My account: two edges.** Picture: `web-23-me.jpg`. The first cards start 32 from the edge, the lower ones 16. Switches come in two looks. Instead: all cards start at 16, 16 inside, 32 between groups; one switch style. Rule: rule 1. File: `apps/web/src/consumer/me/Me.tsx` and its styles. Work: small.

**F19. Errors do not say what happened.** Pictures: `web-24-plan-error.jpg`, `app-14-today-error.jpg`. "Something went wrong" / "That didn't work on our side." The phone app shows a grey box, a red box or a title, depending on the page. Its Today page shows two errors at once, one blaming the connection and one "our side". Instead: one look on every page. Titles: "We couldn't load this plan", "We couldn't load your plans", "We couldn't load Today". Body: "Your votes and plans are safe." Button: "Try again". One error per page. Keep "You're offline" as it is. Rule: rule 8. Files: `packages/ui-web/src/lib/copy.ts`, `packages/ui-native/src/lib/copy.ts`, `apps/mobile/src/shell/api.ts`, and the pages that use them. Work: middle.

**F20. Loading shapes do not match the page.** Picture: `web-25-plan-loading.jpg`. The plan page loads as a title, a picture and a list, then becomes a dark header, steps and boxes. The phone app's Today and Welcome jump by 0.20 as they load. Instead: plan = dark box 212 high, step bar, three chips, one box. Today in the app: keep the height of the plan card and of two rows of cards. Rule: rule 5. Files: the plan loading part in `apps/web/src/consumer/plan/`, `apps/mobile/src/features/tonight/TonightScreen.tsx`. Work: small.

**F21. Letters: three styles and small capitals.** Pictures: `web-01-today.jpg` against `web-16-plans.jpg`; `app-07-plan.jpg`; `web-10-event.jpg`. Today, Explore, places and the night use one pair of letter styles, plans use another, and My account mixes both. Plan headings have wide letter spacing. All capitals: "TONIGHT · 6PM – 9PM", "TILLY'S PICK", "IT'S ON", "WHO'S COMING", "GOT A CODE?". The phone app does not carry Figtree, so its big brand lines fall back. Instead: the system letters everywhere on the web, with Figtree 800 only for the moments rule 1 names. Letter spacing 0 on headings. Section names in sentence case, 13, half bold, grey: "Who's coming". Add Figtree 800 to the app. Rule: rule 1, rule 9. Files: `apps/web/app/globals.css`, `apps/web/src/consumer/consumer.css` (96), `apps/web/src/consumer/plan/plan.css`, `apps/mobile/src/shell/RootLayout.tsx` (56), `AppTheme.tsx` (12). Work: large.

**F22. Too small or too pale.** Pictures: `web-05-explore.jpg`, `web-14-plan-vote-whole-page.jpg`, `app-03-explore.jpg`. Measured: chips 30 high, footer links 16 high, words of 11 on many web pages. Contrast under 4.5: grey "Join", "Set" and "Send" 4.22; "Coming" on the night page 4.31; the hint in the app's Ask field 4.36; the date on the app's cards 3.32. On those cards the heart also covers the end time. Instead: tap area 44 for chips and links (the drawn chip may stay 32), smallest words 12, hint text at 4.5 or more, the date on a solid dark tag `#17181C` with white words, ending 8 before the heart. Rule: rule 1 (12 is the smallest), rule 3. Files: `packages/ui-web/src/components/Chip.tsx`, footer styles in `consumer.css`, `apps/mobile/src/features/explore/components/ItemCard.tsx` (184, 245, 261). Work: small.

**F23. Plan pages: small words that jar.** Pictures: `app-08-vote.jpg`, `app-07-plan.jpg`, `web-15-plan-booked.jpg`, `web-13-plan-vote-first-screen.jpg`. "Closes Tomorrow, 12pm"; "decides when everyone has voted or at Tomorrow, 12pm"; "opening hours not confirmed" with a small first letter; two blue steps at once in the app; "Booked" still blue when it is booked; the Time step is ticked while "0 of 3 answered the time". Instead: "Closes tomorrow at 12pm"; "It decides when everyone has voted, or tomorrow at 12pm."; "Opening hours not confirmed"; one current step; a finished step is green with a tick, the last one too; Time gets its tick when the time is agreed. The app's button "Huddle" becomes "Vote" while people vote. Rule: rule 9, the spec's plan target. Files: `apps/mobile/src/features/plan/screens/Vote.tsx` (183), `apps/web/src/consumer/plan/PlanHeader.tsx`, `Pitches.tsx`, the step bar in both apps. Work: small.

**F24. Empty Plans in the app.** Picture: `app-10-plans-empty.jpg`. "Nothing on tonight. Yet." is about events; "Start a plan" is there twice; the moon says nothing. Instead: "Nothing planned. Yet." / "Start one and send the link to your crew." / "Start a plan" once, in the middle; the one at the top right only when there are plans. Sign: a calendar. Rule: the brand's own line, rule 7. File: `packages/ui-native/src/lib/copy.ts`, `apps/mobile/src/features/plan/screens/Plans.tsx`. Work: small.

**F25. Phone app: a chosen "In" is purple.** Picture: `app-08-vote.jpg`. Purple is the colour of Maybe and Tilly. The guest page shows In in green. Instead: In chosen = filled green `#1A7F46` with white text and a tick. Maybe chosen = light purple with purple text. Pass chosen = neutral grey. On the web plan page a chosen In is blue; make it the same green. Also the round button for In. Rule: brand, "Votes: In green, Maybe Jacaranda, Pass neutral grey". Files: `packages/ui-native/src/components/Huddle.tsx`, `apps/web/src/consumer/plan/Pitches.tsx`, `plan.css`. Work: small.

One more, told to the owner.

## The ten to mend first

1. F2: the vote at the top of the web plan page.
2. F4: no "Book" for a walk-in place in the phone app.
3. F1: tonight's events on the first screen of Today.
4. F3: map dots that join, can be tapped and show a name first.
5. F25: In is green, in both apps.
6. F6: no empty rows on Today.
7. F13: one filled button on the phone app's event page.
8. F7: every row follows the chosen day, one event once, one clock style.
9. F15: one main button on the night page, and words that fit.
10. F19: errors that say what happened and what is safe.

What was told to the owner comes before all ten. F8, F16 and F24 are small and can go along with any of these.

## What is good and must stay

1. The guest page: one tap votes, the answer shows within a tenth of a second, no app or account is asked for, and a called-off plan says so kindly (`web-20-guest-called-off.jpg`).
2. Speed and calm loading on the web: large items within about a second even on a slow phone, nothing that loops, hardly any jumps.
3. Honest, plain words: who sees what, "Plansy never charges you", prices with their date, "Usually open till 10:30pm"; and a dark look that reads well. In the phone app the plan card on Today (`app-01-today.jpg`), the examples in Ask (`app-11-ask.jpg`) and My account (`app-12-me.jpg`) are calm and clear.

## Not looked at

- The apps on a real iPhone or Android phone: the feel of slides, buzzes, the keyboard, and speed.
- The real letters of a Mac or an iPhone. This machine used stand-in letters where the pages ask for the system's own.
- The street map under the dots: it comes from outside and was not loaded.
- Real photos: the made-up data has none.
- Sign-up after the code on the web: the name page was seen, the pages about taste and food were not.
- Parties, crews, lists, writing a take, venue pages, the staff console and the pages that sell Plansy.
- A booking that is refused or changed by the venue, and a payment.
- Loading and error states of every page. Seen: Today, Explore, Ask, plan, plans, night, Square up and account on the web; Today, plans and place in the phone app.
- Phones 320 wide, large text settings and screen readers.
