# Team review of checklist areas 6 to 9, 11 and 12 (8 Dec 2026)

Plansy's staging app was walked on a phone-size screen (393 x 852), in light and dark, by the team, judged against
Nilay's feedback F1 to F21 (plan/19 item 0.5, point F22). This is a report only: nothing was fixed.

## How this was done

- **Build on staging:** commit `81a3c740` (7 Dec 2026, 13:13), images built 7 Dec. That commit is on `main`. `main`
  has five later app commits (`f59a7722`, `0e42fca0`, `86edd5ca`, `d9c50c18`, `405c6e9c`: Today picks, the Ask
  page, the night window rule for guests, good-for levels, fix-ups). None of them touches the faults below unless a
  finding says so.
- **Checked again on 10 Dec:** elsewhere in this report, `main` means `main` on 8 Dec (`cee1baed`). The six blockers
  (6.1, 7.1, 8.1, 9.1, 9.2, 12.1) were read again in code at `b2069c09` and still hold. The other findings were not
  checked again, and some have changed since (for example, parts of the old name).
- **Front door:** staging answers at `http://127.0.0.1:5180` (health `/_api/health`: ok, database ok, worker seen).
  The brief named port 5188; on this server 5188 belongs to another sign-in container, so 5180 was used.
- **Browser:** headless Chromium at 393 x 852, touch, scale 2. Light and dark set through the phone's colour
  setting (the app follows it).
- **People and data:** two made-up people (+254 000 805 101, "Amani Test"; +254 000 805 102, "Baraka Test"), any 6
  digits as the code. One test plan, "Team review drinks", tonight 9:30pm to 11pm, with three pitched bars. A made-up
  M-Pesa number (0700 000 000) in the split. No venue was called, messaged or booked.
- **Walked on screen** means tapped through on staging. **Read in code** means only read in `apps/web`, `apps/api`
  or `apps/admin`, and says so.
- **Checklist:** the short findings are in the Feedback column of areas 6, 7, 8, 9, 11 and 12 of the
  "Plansy review checklist" (kept outside this repository), each starting "Team review". The new
  points are tracker rows TR1 to TR10 there, status "Not started". The Verdict column is left to Nilay. Row TR1 there
  has not been corrected yet: it treats the self-booking routes as working. Finding 6.1 below is the right account.
- **Severity:** blocker = the main path does not work; major = works but badly misses Nilay's standard or confuses;
  minor = rough edge; low = polish.
- **Not repeated** (already known): the old logo name, drawn stand-in pictures, no events, everyday places in
  Explore and search, missing hours and phones, no Android app, lagging map pins and vote totals, WhatsApp, paid
  data, social sources and real bookings switched off, the test link changing. Where "tonightly" shows outside the
  logo, it is listed.

## Area 6: Decide and book

**Walked on screen, light and dark.** Organiser and friend voted; the plan decided itself the moment both had
voted (F20 already covers that). The decided screen ("It's on") then offers Directions, Square up and "Book the
table".

No demo venue exists on staging (build 81a3c740), so booking was judged from the "Book the table" card only. It was
looked at, not tried. 6.2's "demo venues first" stays as the follow-up.

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 6.1 | Blocker | Plan page, after the decision | "Book the table" only says "Message or call the venue yourself", with a small "Call them" link. There is no way to tell Plansy the table is booked, so the plan's step bar sits on "Decided" with "Booked" never reachable. The self-booking routes (`POST /plans/:planId/bookings/self`, `/plans/:planId/bookings/:bookingId/answer`, `/plans/:planId/bookings/:bookingId/check-in`) are written but not mounted (read in code): `buildApp` in `apps/api/src/app.ts` never calls `mountSelfBookings`, and they are in neither `allHandlers` nor `extraRouteTables`. On staging they answer "No such endpoint." Neither the web nor the phone app calls them (read in code; same on `main`). | Two steps, in this order. (a) Mount the routes as `apps/api/src/modules/bookings/self/README.md` says (`mountSelfBookings` and `extraRouteTables.selfBookings`). (b) Then add "I booked it" (call, WhatsApp or walk-in) and "Did they say yes?" on the plan, on web and phone. Show the booking state to the crew. | New (TR1); F14 for the agent |
| 6.2 | Major | Plan page, after the decision | The step from vote to booking does not feel natural: the filled, blue button is "Square up" (a job for after the night) while booking, the job for now, is a plain text link at the bottom of the card. Tilly announces the winner but offers no help to book. | Make "Book it" the main button right after the decision, with Tilly's offer to book (demo venues first), and move Square up out of the way until the night. | F9, F14 |
| 6.3 | Major | Plan page, after the decision | The winner card is text only: no photo, no map, no Take, no "why the crew liked it" beyond "Most liked" and "Nobody said no". It does not feel like a celebration of the pick. | A full-width winner card with the place's photo, a small map, a top Take and who voted for it; a short "It's on" moment. | F7, F18 spirit |
| 6.4 | Minor | Plan page, Runners-up | "In case the first choice is full", then a plain name ("Makuti Bar") that cannot be tapped or switched to. A dead end when the first choice is full. | Make each runner-up a card with "Switch to this" for the organiser (it tells the crew). | F21 (runner-up), F13 |
| 6.5 | Minor | Plan page, Directions | Directions opens OpenStreetMap's website. The night screen, by contrast, offers Google Maps and Apple Maps. | Use the same choice as the night screen (Google Maps, Apple Maps, Uber, Bolt, Little). | T42 |
| 6.6 | Minor | Plan chat | Every system message in the chat is signed "Tonightly" ("Tonightly · 8:13pm The Gin Union won…"). (Read in code: `apps/web/src/consumer/plan/chatMine.ts:17`, also on `main`.) | Sign them "Plansy" (or Tilly). | F1 |
| 6.7 | Low | Plan page, dark | The plan's header card is dark grey on a near-black page, and the "It's on" pill is dark on dark; the card edge disappears. "It's on" also shows twice (pill and kicker). | Lift the card in dark mode (lighter surface or border) and show "It's on" once. | F5 |

## Area 7: The night

**Walked on screen, light and dark**, on the plan's own night (the plan was for tonight, opened at about 8:15pm).

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 7.1 | Blocker | Plan page, Plans list, Today | The night screen (`/night/<plan>`) cannot be reached by tapping. Nothing in the web app links to it: not the plan page, not the Plans list, not Today's "Your plans" card. It opened only by typing the address. (Read in code, also on `main`: the only links to it are from its own Square up page.) | On the night (and from a few hours before), the plan card on Today and Plans, and the plan page itself, open the night screen. Put "Tonight" in the tab bar's Plans badge. | New (TR2) |
| 7.2 | Major | Night screen | Not everything is on one screen in the right order. The first card says "Planned for Tue 8 Dec" (on the night itself, not "Tonight"), then a long "Booking" note: "Bookings made in the Plansy app show their code there. To book from here, message or call the venue yourself." On the web this reads as if the web is not Plansy. "We're here" is four cards down. | Lead with "Tonight", the place, the time to leave and the booking state (or "Not booked yet: book now"). Replace the booking note with the real state from 6.1. | New (TR3), 6.1 |
| 7.3 | Major | Night screen | A plain stack of cards and buttons: no venue photo, no map, no countdown, no live "who is here" from the crew. It does not feel like the night has started. | A night mode: a full-bleed photo or map of the venue, a countdown to "leave now", the crew's arrivals as they tap "We're here". | F7 spirit, F6 |
| 7.4 | Major | Night screen and its Square up | These screens use a different look from the rest of the app: other fonts (Bricolage Grotesque and Plus Jakarta Sans, against the system font on the plan pages), other buttons and other cards. Moving from the plan to the night feels like a second app. In our headless browser the text also showed uneven letter gaps ("Bo okings", "Ho tel"); check this on a real phone. | Move the night screens and the footer onto the same v2 kit as the plan pages. | F5 |
| 7.5 | Minor | Night screen, Getting there | "Open Bolt" and "Open Little" open the companies' websites, and the text says "type the address". | Deep links where they exist; otherwise copy the address with one tap. | T42 |
| 7.6 | Minor | Night screen, Afterwards | "Square up" shows before the night has started. | Show it from the end time, or after "We're here". | — |
| 7.7 | Low | Night screen | "Leave in about 30 min, at 8:45pm" is based on a 45-minute travel time until you choose one. Choosing sits two cards lower. | Ask "How far are you?" in the same card as the leave time. | — |

## Area 8: Square up

**Walked on screen, light and dark**, as the organiser (who paid) and the friend (who owes). The full flow works:
the organiser enters the bill and tip, posts the split and their M-Pesa number to the plan chat, the friend sees "You
pay Amani Test KSh 3,520" with copy buttons, taps "I've paid", and the organiser confirms "Got KSh 3,520"; the page
ends on "All squared up". It is clear who owes what. But there are two Square up screens, and the plan page links to
the wrong one.

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 8.1 | Blocker | Plan page → Square up | The "Square up" button on the plan page opens `/plans/<plan>/square-up`, an older calculator: it works out shares on the screen but saves nothing, shares nothing and has no "I've paid". After the organiser shared a split, the friend tapping "Square up" on the plan page saw an empty calculator, not what they owe. The working Square up is `/night/<plan>/square-up`, reached only from the night screen (which itself is unreachable, 7.1). | One Square up. The plan page's button opens the working one; retire the old calculator. | New (TR4) |
| 8.2 | Major | Plan chat, WhatsApp share | The split message in the chat and on WhatsApp says "Then tap 'I've paid' in Plansy" but carries no link to the split. A friend, or a guest without the app, has to find it. | Add the split's link to the chat message and the WhatsApp text (guests too). | T40, T33 |
| 8.3 | Minor | Old calculator | Text reads "Tonightly never touches the money" (`/plans/<plan>/square-up`). | Goes with 8.1; until then "Plansy". | F1 |
| 8.4 | Minor | Square up, organiser | "Share the split" is a live button, then says "Turn on 'Post this number in the plan chat' so the crew can pay you" only after the tap. | Turn the switch on by default when a number is typed, or keep the button off with the reason shown. | — |
| 8.5 | Minor | Square up, organiser | The organiser's own share shows as "You (paid the bill) KSh 3,520", which reads as money owed. The friend's page also opens with an empty form before the organiser shares. | Show "Your share" for the payer and "You're owed KSh 3,520" as the headline; friends see "Waiting for Amani to share the bill" until then. | — |
| 8.6 | Low | Square up | Would friends use it? Likely, for M-Pesa: copy number, copy amount, "I've paid" is the right shape. Missing: a photo of the bill, and splitting by item from a photo. "By item" exists but needs typing every item. | Bill photo and item pick, as planned. | T40 |

## Area 9: Takes (reviews)

**Walked on screen on the web, light and dark: the place page, its Takes tab, "Write a take", "Did you go?" and the
friends' feed (Seen).** Writing a Take is not possible on the web, and the phone app is not on staging, so the
composer was **only read in code** (`apps/mobile/src/features/takes/Composer.tsx`). No Takes exist on staging, so
reading a Take was not possible either.

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 9.1 | Blocker | Place page, "Write a take" | Signed in, tapping "Write a take" opens "Get the app": "Takes (short reviews) are written in the app". The app is not available to anyone, so no one can post a Take. "Did you go?" after a plan also ends in "Write a Take in the app". | A Take composer on the web (stars, tags, a few words, photos), at least for people who went on a Plansy plan. | New (TR5); F22 |
| 9.2 | Blocker | Seen (friends' feed), `/seen` | The page shows the raw error "No such endpoint." with "Try again". The feed's API (`GET /me/seen`) is written but never added to the server's route table (read in code: `mountSeen` is not called in `apps/api/src/app.ts`; same on `main`). Friends' Takes and visits cannot be read anywhere. | Wire the Seen routes into the API; never show a raw error text. | New (TR6) |
| 9.3 | Major | Place page, Ratings by source | "Friends: See friends' ratings in the app", and a "Tonightly" row with "No takes yet". On the web, friends' Takes are never shown (seen on screen: the row only says "See friends' ratings in the app"). | Show friends' Takes on the place page on the web, and label our own row "Plansy". | F1; TR6 |
| 9.4 | Major | Takes overall | Judged against the Takes redesign in F22 (quick to post, photos, trending Takes, social feel): nothing social or trending shows on the web today. No Takes row on Today or Explore, no reactions, no "trending Takes". | Part of the Takes redesign: a Takes row on Today, trending Takes, photo-first cards, reactions. | F22, T31 |
| 9.5 | Minor | Phone composer (read in code) | The phone composer has half-step stars, tags, four details, a few words, photos and a voice note tidied by Tilly. It says "Reviewing takes 20 seconds; the rest is optional". On paper that is quick enough to do while leaving a bar, but the four details and the tags sheet add taps. Not checked on a screen. | When the redesign lands, time it on a phone: stars plus one tag plus "Post" in under 10 seconds. | F22 |
| 9.6 | Low | Place page | "Book with the venue directly; Tonightly never charges you." | "Plansy". | F1 |

## Area 11: Me and settings

**Walked on screen, light and dark**, signed in and signed out: Me (`/me`) and Privacy and your data
(`/me/privacy`). A consent switch (Location) was turned on and stayed on after a reload.

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 11.1 | Major | Me | Me is only a settings form: first name, handle, an 18+ switch, the Look switch and devices. Nothing about the person's going out: no plans history, no saved places ("Want to go"), no Takes they wrote, no places they have been, no friends. It feels like an account page, not a profile. "Member" under the name says nothing. | A profile first: photo, counts (plans, places, Takes), saved places, past nights, friends; settings below or behind a gear. | New (TR7); F7 spirit |
| 11.2 | Major | Me, signed out | Without an account Me is only "Sign in to see your profile". Even the light or dark switch needs an account. | Without an account: Look, low data and saves on the phone, plus "Make an account to keep these". | F4 |
| 11.3 | Major | Me and Privacy | No low-data switch anywhere on the web. The phone app has one (`useLowData`), the web has none (read in code, also on `main`). The checklist asks for it. | Add "Low data" to Me on the web: no big images, fewer map tiles. | T15, T50 |
| 11.4 | Minor | Privacy and your data | "Tonightly" shows four times: "Saying no never stops you using Tonightly", "Only while you use Tonightly", "News from Tonightly" (also the switch's name). | "Plansy". | F1 |
| 11.5 | Minor | Privacy and your data | "Who sees what" offers Friends for places, Takes and plans, but the web has no way to add friends (Seen is broken, 9.2), so "Friends" means nothing yet. "Find friends" lives only on the broken Seen page. | Put friends in Me (find, invite, list) once Seen works. | TR6, F16 |
| 11.6 | Minor | Me and Privacy | Both pages use the older fonts and cards (as in 7.4), unlike the plan pages. Light mode is clean; dark mode is readable. The off switches are dark grey in light mode and read as heavy. | Same kit as the plan pages. | F5 |
| 11.7 | Low | Me | A light and dark switch (Device, Light, Dark) already exists and works; F5's tracker row says "Not started". | Mark that part of F5 as begun; the clean-up pass remains. | F5 |

## Area 12: Venues and admin

**Walked on screen, light and dark:** `/venues` signed out and signed in (a made-up owner, +254 000 805 103), venue
search, and the claim steps for a listed bar up to "Send my claim". The claim used a made-up proof link
(example.com) and could not be sent, so nothing reached any venue. **Admin was not reviewed on screen:** the admin
console (`apps/admin`) is not part of staging (the staging set-up runs only the API, worker, web app and front
door), and it needs a staff work-email sign-in. With no claim sent, there was nothing to check there either. Its
claims queue (screen X4, `apps/admin/app/(console)/claims/`) was only seen in code.

| # | Severity | Screen | What a user sees | What to change | Related |
| --- | --- | --- | --- | --- | --- |
| 12.1 | Blocker | `/venues` and the claim page | Straight after sign-in the page shows "No such endpoint." in red. "Send my claim" fails with the same text. The claim routes (`GET /me/venue-claims`, `POST /venue-claims`) live in the WhatsApp module, which the API server does not mount (read in code: `apps/api/src/app.ts` says it is "mounted elsewhere on purpose"). So switching WhatsApp off also switched off venue claims, even the link and documents routes that need no WhatsApp. | Mount the claim routes on their own, without WhatsApp, so a claim by link works; never show the raw error. | New (TR8) |
| 12.2 | Major | `/venues`, signed out | Would a bar owner understand what they get? Only partly. They get one sentence ("Fix hours, menu, photos and allergy info, reply to Takes, and see the bookings Tonightly sends you") and then a sign-in box. No picture of their page, no numbers (people who saved or viewed the bar, plans that picked it), no example of a booking request, no price ("free" is said once). | A short venue landing before sign-in: a preview of the owner's page, what they can change, sample numbers, how bookings reach them, and "Free". Then find your venue, then sign in. | New (TR9); T19 |
| 12.3 | Major | `/venues` and the claim page | "Tonightly" shows six times: the header logo, "TONIGHTLY FOR VENUES", "the bookings Tonightly sends you", "your Tonightly account", "links to your Tonightly page", "every venue on Tonightly". The venue side has not been renamed at all. | Rename to Plansy for venues. | F1 |
| 12.4 | Major | Claim page | Two of the three proofs are switched off: "A code by WhatsApp" (no number on this listing) and "Documents" ("opens soon"). Only "a link from your website or Instagram" is left, which asks the owner to edit their own website first. Many Nairobi bars have neither. | Turn on document upload (a photo of the business permit) and a call-back option. | New (TR10) |
| 12.5 | Minor | `/venues`, claim page | "Privacy notice" points to `http://127.0.0.1:5184/privacy` and "Ask us" (takedown) to `http://127.0.0.1:5184/takedown/`: an address that does not exist on staging, so both are dead links. | Point them at the web app's own `/privacy` and a takedown page on staging. | — |
| 12.6 | Minor | Venue search | Known (F2, T21), not a new finding. Searching "Gin Union" lists Western Union, Union Towers, a sports league and a school, each "other · Not claimed". | Venue search shows going-out places first. | F2, T21 |
| 12.7 | Low | Venue pages, dark | The claim page has the Nairobi skyline art and reads well in dark. It uses the older fonts and buttons, like the night screens (7.4). | Same kit as the plan pages. | F5 |

## Across every area: the look

- **Two looks in one app.** The plan pages use the new kit and the phone's own font. The night screens, Square up,
  Me, Privacy, the venue pages and the footer use an older kit with two web fonts. Going from the plan to the night
  feels like a different app (7.4).
- **Plain cards, few pictures.** Every screen reviewed is a stack of white (or dark grey) cards with text and
  buttons. None shows a venue photo, a map or a friend's face. Against F7 and F10 ("immersive, interactive, not
  plain lists"), areas 6 to 9 and 11 feel like forms.
- **Dark mode** follows the phone and is readable everywhere. Weak spots: the plan header card and its pill
  blend into the page (6.7).
- **Raw errors.** "No such endpoint." shows to users on Seen, `/venues` and the claim page (9.2, 12.1).
- **Speed.** Every page walked loaded in under about 2 seconds on the server's own network; not tested on Kenyan
  mobile data (T15).

## Where "tonightly" still shows (beyond the logo)

| Where | Text | File (also on `main`) |
| --- | --- | --- |
| Plan chat, every system message | "Tonightly · 8:13pm" | `apps/web/src/consumer/plan/chatMine.ts:17` |
| Place page, Ratings by source | "Tonightly" row | `apps/web/app/(consumer)/_lib/TakesPanel.tsx:49` |
| Place page, Go with friends | "Tonightly never charges you" | place page |
| Old Square up calculator | "Tonightly never touches the money" | `/plans/<plan>/square-up` |
| Get the app | "Tonightly for your phone" | `/get-the-app` |
| Privacy and your data | "using Tonightly", "while you use Tonightly", "News from Tonightly" | `/me/privacy` |
| Venue pages | "Tonightly for venues", "your Tonightly account", "every venue on Tonightly" and more | `apps/web/app/(venue)/` |
| Screen readers | Logo link read as "Tonightly home" | `apps/web/src/consumer/components/Logo.tsx:7` |
| SMS sign-in code sender | "Tonightly" by default | `apps/api/src/config.ts:87` |

## What `main` already changes

Main is five app commits ahead of staging. From the code, none of them fixes a finding here. One touches area 7:
"the night window rule" (`86edd5ca`) refuses guest taps on the night screen before the night opens; that does not
make the night screen reachable (7.1).
