# Plansy prototype v2

30 Nov 2026. Steps 0 to 4 of the redesign plan in `design/audit/UI-AUDIT-2026-11-30.md`, built on Brand v2 (now Cobalt blue, decision of 30 Nov) and on Simple mode for the group flow (decision #36). For the founder to look at before any app or kit code changes. Prototype v1 (`design/prototype/`) is untouched.

## How to open it

- Open `design/prototype-v2/index.html` in a browser (needs internet: photos, Figtree, icons load from CDNs). The board is centred in wide windows.
- Click any screen to open it large, then tap through. Arrow keys step, T flips light and dark, Esc closes. **Play the main flow** walks a plan from the Plan tab to the Take.
- One screen alone: `index.html?screen=plan-home&theme=dark`. Another tab set: add `&tabs=brandv2` or `&tabs=recommended`.
- Tabs comparison board: `tabs-compare.html`.
- Photo rules: `PHOTO-DIRECTION.md`.
- Screenshots: `shots/<screen>-light.png` and `shots/<screen>-dark.png`, plus `shots/tonight-scrolled-*.png` (large title collapsed) and `shots/tabs-compare.png`. Re-shoot with `python3 design/prototype-v2/shoot.py` (headless Chrome; add screen ids to shoot only some).

## How it is built

| File | What it holds |
| --- | --- |
| `build-tokens.py` → `tokens.css` | Every colour, type size, radius, shadow and motion value, generated from `brand/v2/tokens.json`. Nothing else in the prototype writes a brand colour. Brand changes: run the script, reload. |
| `config.js` | The tab labels. **One line** (`TAB_SET`) switches the whole prototype (tab bars, the home title, the web nav). |
| `styles.css` | Components: glass tab bar, nav bar, large titles, sheets, inset grouped lists, 3 buttons, tags, photo card, Android (M3) parts, web. |
| `kit.js` | Shared parts. Logos load from `brand/v2/logo/` (so they follow the brand). |
| `KIT.md`, `kit.html`, `check-kit.sh` | Kit v3 (2 Dec): the one reference for tokens and components, a page showing every component, and the drift guard. Read `KIT.md` before changing a screen. |
| `photos.js` | Stand-in photos (Unsplash, hotlinked, labelled) and stand-in portraits. |
| `screens-ios.js` | The core screens (iOS 26). |
| `screens-rest.js` | Onboarding, first-run home, Ask, Tilly, Take, Seen, profile, settings. |
| `screens-android.js` | Android (Material 3) Tonight, Place, Huddle. |
| `screens-web.js` | Web at 1440 and 390. |
| `gallery.js` | The board, the player, the solo view. |

System rules used everywhere: the phone's own font at Apple text sizes (Figtree only for "Everyone's in.", "It's on.", "You're booked." and big money numbers); one filled primary button per screen; 3 button styles (filled, tinted, plain); at most one tag per card; radii 12 (lists, inputs, thumbnails), 16 (cards, photos), 24 (sheets, hero), capsule; photo avatars, initials only as a fallback on grey; Jacaranda only for Tilly and Maybe. Dark mode is designed night-first: the home's live plan becomes a full-bleed poster under the status bar, and the Huddle, It's on and booked screens get a soft glow from the place's photo behind the content; everywhere else depth comes from lighter surfaces, not shadows.

## The group flow: Simple mode (decision #36)

The default plan is Simple mode. The full Huddle (Maybe and Pass, swipe, private needs, suggestions) is one tap away under **More options**, never on the main path.

**Organiser:** what and when (filled from last time), then **Let Tilly pick the place** or pick 2 or 3, then share one WhatsApp message, then one Book tap when picks close.
**Friend:** one tap is both "I'm in" and their pick. "I can't make it" is the only other button.

### Taps per person (counted on the prototype)

| Person and path | Taps | The taps |
| --- | --- | --- |
| **Organiser, Let Tilly pick** (target: 6 or fewer) | **6** | 1 Plan tab "+", 2 "Let Tilly pick the place" (what and when are filled from the last plan), 3 "Share to WhatsApp", 4 pick the group in WhatsApp, 5 send, 6 "Book a table for 5" on It's on when picks close. Changing the day or occasion adds 1 tap each. Opening It's on from the 6pm notification adds 1 (7) unless the notification's Book action is used. |
| Organiser, picks 2 or 3 places | 9 | "+", "Pick 2 or 3 places myself", 2 place taps, "Next: share", group, send, (own pick on the plan, 1), Book. |
| Organiser, locks early | +1 | "Lock Saffron Yard now" on the plan, then Book. |
| **Friend with the app** (target: 1 to 2) | **2** | Tap the push (or "Pick your spot" on Tonight), tap a place. |
| **Friend without the app (guest link)** | **2** | Tap the link in WhatsApp, tap "I'm in" on a place. Adding a name is optional (type it, then Done). No phone, no code, no account. |
| Friend who can't come | 2 | Open the link or plan, "I can't make it". |
| Silent friend | 0 | The organiser counts them in. |
| Full Huddle (More options) | 1 per option | Swipe or tap In, Maybe or Pass on each option; votes save on tap; no "Lock my votes" button. |

Down from about 30 taps for the organiser and 18 for a friend in `docs/product/04` as written (audit B48, section 2.2).

## Screens

Every screen exists in light and dark: `shots/<id>-light.png`, `shots/<id>-dark.png`.

### Core (iOS 26)

| Screen (id) | What changed from v1 | Audit issues |
| --- | --- | --- |
| Tonight (`tonight`) | Calm home from the audit's wireframe: large title with the area under it, "Ask Plansy" search field, one hero (the live plan on the leading place's photo, photo avatars, "4 in · picks close 6pm", one button), two shelves (Tonight near you, Friends went). Greeting, chips, Events, Right now, New this week and Deals moved to Explore. Dark: the hero becomes a full-bleed poster. Large title collapses on scroll (`tonight-scrolled-*`). | 1, 4, 5, 10, 12, 14, L6 |
| Explore (`explore`) | Full-screen map, glass search and filter chips, photo pins all above the sheet, a list sheet at the medium detent with a grabber (no cut carousel). | 3, 5, L4 |
| Place (`place`) | Full-bleed photo gallery (about 45%), name with a small verified seal, one meta line, friends as faces with one quote, one ratings line, allergy as one row, share and save in the nav bar. One filled button: "Pitch to Friday dinner"; "Book a table for me" is plain. | 2, 5, 8, L7 |
| Plan tab (`plans`) | Plans and Crews in one tab (segmented), the live plan as a photo card, crews as photo-avatar rows, "+" in the nav bar. | 10 |
| New plan (`new-plan`) | Sheet with grabber: crew, what and when as chips filled from the last plan, then "Let Tilly pick the place" or "Pick 2 or 3 places myself". | 11, Simple mode |
| Pick 2 or 3 (`plan-options`) | Tilly's shortlist with one reason each, search or paste a link, one button. | 9, Simple mode |
| Share (`plan-share`) | Shows exactly what the WhatsApp group will read, when picks close, and "More options" for the full Huddle. | 19, Simple mode |
| Plan home (`plan-home`) | Poster hero, who's in (faces, "Brian hasn't replied", Nudge), the options with live counts and your pick ticked (one tap to change), "More options". One button: "Lock Saffron Yard now". Says plainly that names show in small plans (decision #4). Replaces v1's 6-step page. | 10, 20 |
| Full Huddle (`huddle`) | The More options path: one big photo card, In, Maybe, Pass (decision #17), "2 of 4", votes save on tap. | 7, 15 (design only) |
| It's on (`its-on`) | Green tick and "It's on." (the signature pop), the winner as a pass with table, time and deposit, Tilly's one line. **The one Book tap**: "Book a table for 5". "Change details, or book myself" opens the booking sheet. | 10, 12, 14 |
| Today feed (`tonight`, shots `tonight-feed1` to `tonight-feed4`) | Decision #42. Under the live plan: Tonight near you; Trending in Nairobi (tall cards, buzz label on the photo, source line under it); This weekend (date tag); From your friends (one Take as a full card, then visits, saves and "is going"); New this week; Collections (2 x 2 tiles). | 5, 10 |
| Explore pulled up (`explore-up`) | Nearby / Trending / Collections; trending as a ranked list with buzz labels. | 5 |
| Why it's buzzing (`buzz`) | Sheet: the count, then each source with its own number and a link; the rule that buzz never changes a rating or the vote. | 5 |
| Booking details (`booking`) | Form sheet with grabber over the dimmed screen: inset grouped rows (party, time, deposit, name), "How the ask is sent" (GD-18: Tilly sends it when our team has confirmed the venue's number by phone, or "Send it from my WhatsApp" where Tilly writes and you tap send), "What the venue reads" preview, "Send request". Honest copy unchanged: nothing charged, cancel before they confirm. | 3, 18 |
| Booked (`booked`) | Full-screen moment, then a Wallet-style pass (date, time, table, deposit, code, free cancellation). "Cancel booking" stays visible. | 12, 18 |
| Square up (`square-up`) | Payment-sheet calm: one big number, even / by item / custom, who paid what as a grouped list, the bill, one M-Pesa button with the PIN line. | 12, 18 |
| Activity (`activity`) | "Needs you" first (pick, picks closing, money), then earlier. Grouped list, unread dots. | 24 |
| Me (`me`) | Profile row, then Seen, saved places, your takes, Stamps, then settings and privacy, as Settings-style grouped lists. | 17, 24 |
| Guest link (`guest`) | Phone browser, no app: poster hero, "Which works for you?", two places with one "I'm in" each, "I can't make it". | 19 |
| Guest done (`guest-done`) | "You're in." and an optional name. No phone or code. | 19 |

### Android (Material 3)

| Screen | Notes | Audit issues |
| --- | --- | --- |
| `tonight-android` | Large top app bar, M3 search bar, the same hero and shelf, navigation bar with a pill indicator (labels from the same config). | 1, 3 |
| `place-android` | Full-bleed gallery, Material Symbols, list rows at 72dp, filled button plus a text button. | 8 |
| `huddle-android` | Full Huddle with M3 buttons (In filled green, Maybe tonal Jacaranda, Pass neutral). | 7 |

### The rest

| Screen | Notes | Audit issues |
| --- | --- | --- |
| `welcome` | Full-bleed group photo, wordmark, "Everyone's in." One button, one plain "Just look around first". | 11, 23 |
| `phone`, `code` | Onboarding is now three screens; the code continues on the sixth digit. Persona, diet, budget and consent screens are gone from onboarding. | 11 |
| `tonight-new` | First run with no plan: "Nothing planned. Yet." with "Start a plan", the diet question as one dismissible in-context row, one shelf. Shows the "No photo yet" card (Nyama Corner). | 1, 11, 2 |
| `ask` | Tilly's answer as one bold sentence (no bubble), "How I searched" behind a link, one big photo card and two rows, one tag at most. No sticky button. | 5, 9 |
| `tilly` | iMessage-like: grey incoming, Cobalt outgoing, no borders, place cards inside, one row of suggestions above the field. | 16 |
| `take` | Sheet: stars, four criteria rows, the voice note with Tilly's tidy-up, "Post take". | 18 |
| `seen` | Under Me: segmented feed, one photo post, reactions as plain text actions. | 5, 10 |
| `profile` | Photo, name, three numbers, Stamps as one row of round stamps; year in review removed. | 17 |
| `settings` | Inset grouped lists, switches, permissions with "asked the first time you need it" (decision #31), Kenya DPA rights. | 18 |

### Web

| Screen | Notes | Audit issues |
| --- | --- | --- |
| `web-home` (1440) | Same structure as the app: title, the live plan hero, Friends went beside it, one shelf. Nav labels come from the same tab config (#32, web now matches the app). | 1, 20, L1 |
| `web-place` (1440) | Gallery, then facts on the left and one action card on the right (one filled button). | 2, 8, 20 |
| `web-guest` (1440) | Centred 680 column (Luma-style), the one-tap guest flow. | 19, 20 |
| `web-home-390`, `web-place-390` | Phone browser versions. The guest link at 390 is the core `guest` screen. | 20 |

## Audit issues: closed and open

Closed means closed **in the prototype design**. The kits and apps (plan steps 5 to 10) still have to follow.

| # | Issue | Status |
| --- | --- | --- |
| 1 | Tonight home too busy | Closed |
| 2 | No real photography | Closed in the prototype with labelled stand-ins and `PHOTO-DIRECTION.md`. **Open:** a licensed or own photo set (the audit's 40-image set and `brand/photo/` were not made). |
| 3 | Navigation not native | Closed in design (glass tab bar, collapsing large titles, sheets with grabber and detents). Open in code (steps 5 and 6). |
| 4 | Too many colours | Closed: one Cobalt action per screen, Jacaranda only for Tilly and Maybe, status as small text and icons. |
| 5 | Badge overload | Closed: at most one tag per card, verified as a small seal. |
| 6 | Typography | Closed for faces (system font, Figtree only for big moments). Partly: sizes follow the 9 Apple text styles in `tokens.json`, not the audit's 6. |
| 7 | Huddle is a form | Closed: one tap in Simple mode; the full Huddle is a swipe card; no "Lock my votes". |
| 8 | Place page crowded | Closed |
| 9 | Ask results noisy | Closed |
| 10 | Plan card cheap | Closed: photo avatars, photo or plain surfaces, no gradient band. |
| 11 | Onboarding too long | Closed: welcome, phone, code; diet asked in context. Persona is not asked at all yet (open for the founder: drop it, or ask it the first time a plan starts). |
| 12 | Buttons | Closed: 3 styles, no glow, one filled per screen. |
| 13 | Radii and spacing | Closed: 4 radii from the tokens plus Settings-style icon tiles; 16 gutter (the tokens' phone value; the audit suggested 20), 28 to 32 between sections. |
| 14 | Dark mode is a swap | Closed in design (night-first hero, photo glow, lighter surfaces). |
| 15 | Motion and haptics | **Open:** only the It's on and booked pop is shown; haptics and springs need the app (step 5). |
| 16 | Tilly chat | Closed |
| 17 | Profile and Stamps | Closed |
| 18 | Booking boxes | Closed: grouped list sheet, booked moment and pass. |
| 19 | Guest page too long | Closed: one tap (Simple mode replaces the audit's 3-step idea). |
| 20 | Consumer web | Closed in the prototype; the code in `apps/web` is open (step 8). |
| 21 | Venue pages and admin | **Open:** not part of steps 0 to 4. |
| 22 | Landing site | **Open:** not part of steps 0 to 4. |
| 23 | Two names | Closed in the prototype: no "Tonightly" anywhere; logos load from `brand/v2/logo/`. |
| 24 | Stub tabs | Closed in the prototype (every tab has a real screen); the app is open (step 6). |

Prototype bugs: **L1** fixed (one tab config, #32, web uses it too), **L2** fixed, **L3** fixed (bottom docks fade over 30pt and content is padded; checked on every shot), **L4** fixed, **L6** fixed, **L7** fixed, **L8** fixed (solo view fits the frame; shots are 457 x 916). **L5** (admin) is open: the admin console is not in v2.

## Tabs (open founder decision)

Built with decision #32 (Tonight, Explore, Plan, Activity, Me). `tabs-compare.html` shows the home with #32, Brand v2's Today, Explore, Plans, Crews, You, and a recommended mix. **Recommendation:** keep #32's five places (Activity is where "needs you" lives; Crews repeats Plans) but take two words from Brand v2: **Today · Explore · Plans · Activity · Me**. **Decided 2 Dec (DECISIONS #41): Today · Explore · Plans · Activity · Me**, now the prototype's set.

## Still open, or for the founder

1. Tabs: decide between #32 and the recommended labels (above).
2. Persona: no longer asked in onboarding. Drop it, or ask once in context.
3. Photos: stand-ins only. A licensed or own set is needed before anything public.
4. The domain `plansy.app` appears in the guest link and URLs as a placeholder; it is not registered (decision #25).
5. Icons are Phosphor as a stand-in for SF Symbols; the apps use SF Symbols and Material Symbols.
6. Haptics, springs and Live Activities are described, not shown.
7. Venue pages, admin and the landing site were not redesigned here (audit steps 9 and 10).
