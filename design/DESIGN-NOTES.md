# Tonightly design notes

Version 1, 29 Nov 2026. Prototype: open `design/prototype/index.html` in a browser (needs internet for Google Fonts and Phosphor icons). Screenshots of each board: `design/prototype/shots/`.

## How to use the prototype

- The page is a design board: every screen, grouped into 8 flows. App screens are iPhone 16 Pro frames (393 × 852). Web screens are 1440 wide.
- Click any screen to open it large. Tap buttons to move through the flow. Arrow keys step; H shows tap targets; T flips light and dark; Esc closes.
- **Play main flow** (top right) walks the group decision from Tonight to the Take in 15 steps. Each flow also has its own **Play this flow** button.
- URL options: `?flow=decide` shows one flow, `?zoom=0.6` sets the board zoom, `?screen=huddle&theme=dark` shows one screen alone, `?play=main` opens the player.
- Files: `styles.css` (tokens and components), `kit.js` (logo, Tilly, illustrations, shared parts), `screens-app.js`, `screens-web.js`, `gallery.js` (board and player).
- All venues, people, events and numbers are made up. Neighbourhood names are real.

## Design principles

1. **The crew is the hero.** Home leads with your live plan and who has voted, before any venue. Every place card says why it fits the group.
2. **Recommend one thing.** Tilly gives "my pick" first, then at most two more. Never a wall of equal choices.
3. **Show the proof.** Every listing carries a freshness badge ("Hours checked 2 days ago"), its source, and a credential mark when the venue verified it. Live finds say "Unconfirmed" until checked. Ratings are shown by source, never blended.
4. **Calm for money and bookings.** Booking and Square up screens list exact people, time, price, deposit and what can be undone, before the tap. No jokes, no fake urgency, standard easing only.
5. **Exits are always visible.** "Can't make it" sits on every plan screen. Cancel and leave are one tap.
6. **Privacy in plain words.** Allergies and budgets are private; the crew sees only "fits budget" or a filtered list. Consent is asked at the moment of use with the Kenya Data Protection Act rights spelled out.
7. **One light touch per screen.** A moon rising on "It's on", a bouncy vote, a playful line. Colour and illustration, but one gradient per surface and lots of paper white.
8. **Thumb first.** Primary actions sit in a sticky bottom bar at 52px height; tap targets are 40px or more; the tab bar has 5 tabs.

## Components

| Component | Where | Notes |
| --- | --- | --- |
| Bottom tab bar | All main tabs | 5 tabs: Tonight, Explore, Plan, Activity, Me (founder decision #32, 30 Nov 2026; the build plan's tabs). Seen opens from Me. Outline icons, filled + Dusk when active. Flare dot for unread plan activity. |
| Ask bar | Tonight, Explore, web nav | 58px, sparkle icon, example query as placeholder, voice button in Dusk. Tilly chip suggestions underneath. |
| Tilly chip | Under the Ask bar | Outlined pill with a sparkle; one tap runs the query. |
| Tilly bubble | Ask, booking, chat, It's on | The moon-bubble mark with two dot eyes as Tilly's avatar. Bubble tail top-left. Tinted variant for "Before I book" confirmations. |
| Plan card | Tonight, Plans | Night gradient, deadline badge (Glow), voter avatars, one action. |
| Place card / event card | Feeds, results | Illustration or photo, overlay badges top-left, name, one meta line, price + freshness. Event cards lead with an overline time in Flare 600. |
| Badges | Everywhere | New (Flare), Live (Flare with pulse), Deal / Tilly's pick (Glow 300), Verified visit (success), Unconfirmed / Almost full (warning), Partner offer (white). Ink text on Flare and Glow, never white. |
| Freshness badge | Every listing | Green dot + "Checked 2h ago"; turns warning amber when older than its check interval. Pill form on detail pages. |
| Credential mark | Place, offer, venue page | Filled seal-check in Dusk + "Verified by venue". Separate "Info verified" mark once all allergens are filled. |
| Ratings by source | Place page | Three tiles: Friends, Tonightly, Google (live, attributed). |
| Allergy notice | Place page | Warning tone, counts of safe and unsafe dishes, data date, link to safe dishes. |
| Huddle buttons | Huddle, web guest | In (Flare, heart), Maybe (Glow 300, palm), Pass (ink). Selected state scales 1.03 with bounce. |
| Swipe card + round buttons | Huddle swipe | Card stack with "why it fits" reasons; Pass / Maybe / In round buttons, In largest. |
| Pitch counter | Pitch | Filled moon dots for used pitches; "1 pitch left". |
| Time-range slider | New plan | Two handles, plus a crew availability histogram in Flare. |
| Booking tracker | Waiting | Vertical timeline: done (success), now (Dusk with spinner), next (outline). |
| Stamps | Profile, Seen | Circles with an inner ring; Glow for firsts, Flare for social, Dusk for streaks, success for verified, grey when locked. |
| Segmented control, toggles, fields, notices | Various | Tokens from `brand/tokens.json`. |
| Desktop sidebar, tables, confidence meter | Venue page, admin | Confidence bar is green at 0.90+, amber 0.60–0.90, red below. Low-confidence fields are outlined amber. |

## Navigation map

```
Splash → Welcome → Persona → Diet/allergies → Budget/areas → Consent → Tonight

Tonight ─┬─ Ask results ─┬─ Place ─┬─ Pitch (into a live plan)
         │               │         └─ Book → Before I book
         │               └─ Plan this → New plan
         ├─ Plan card → Huddle
         ├─ Events tonight → Event (ticket link-out)
         ├─ Right now → Place / Waitlist
         ├─ New this week → Place / Deal
         ├─ Seen strip → Seen
         └─ Bell → Notifications

Explore (map + list, category chips) → Place / Event
Plans → New plan → Invite (WhatsApp link) → Pitch → Huddle ⇄ Swipe → It's on
It's on → Before I book → Waiting ─┬─ Booked → Plan day view
                                    └─ Full → 3 alternatives / quick re-vote / Waitlist
Plan day view → Square up (M-Pesa) → Take → Seen
Me → Profile (Stamps, year in review) → Settings and privacy
Tilly chat: from Ask, plans and the Tonight tab

Web: Home/explore → Place page; WhatsApp link → Guest plan page (vote, no app)
Venue: Claim listing → Edit hours, allergens, bookings inbox
Admin: Verification queue (source beside extracted fields; approve, edit, merge, ask, reject)
```

## Motion notes

- Standard UI: 160–240ms, standard easing. Sheets slide up from the tapped button.
- **It's on and You're booked:** the moon rises from below (900ms, bounce easing) and the headline pops (pop spring). Once per plan.
- **Votes:** the selected Huddle button scales to 1.03 with bounce; the vote flies to the voter avatars at the top; the "3 of 5 voted" count ticks.
- **Swipe:** card follows the finger with slight rotation; an "IN" or "PASS" stamp fades in past 30% travel.
- **Live badge:** a slow 1.6s pulse on the dot only.
- **Waiting:** a spinner beside the "now" step; nothing else moves.
- **Stamps:** drop in with bounce and a short Glow halo, once.
- **Money and booking screens:** no bounce, no confetti.
- Reduce Motion: all of the above become fades (already wired in `styles.css`).

## Accessibility

- Text colours follow the contrast table in `brand/BRAND.md` (all AA). White text is never used on Glow; text on Flare is Ink.
- Dark theme uses dark grey (`#1C1A21`), never black, with the Dusk 300, Glow 300 and Flare 300 variants.
- Status is never colour only: badges carry words and icons.
- Minimum tap target 40px; primary buttons 52px.

## Dark versions in the prototype

Tonight, Place page, Huddle vote, It's on, Booked, Plan day view and Tilly chat. Any screen can be flipped with T in the player.

## What is left

- Real photography direction and a photo treatment (the prototype uses brand illustrations as stand-ins).
- Empty, loading, offline and error states for each screen (copy exists in `brand/BRAND.md`).
- Sign-in with phone number and one-time code screens; guest-to-member upgrade.
- Group chat inside a plan, and the plan organiser's settings (lock early, hand over, merge two plans).
- Private party pages (RSVP, hidden location until RSVP), group tickets, chip-in.
- Swahili copy and layout check; low-data mode visuals.
- Venue side: menu upload and AI extraction review, takes replies, insights, waitlist board.
- Admin: reports, claims, agent log, data quality and cost dashboards.
- Tablet layouts and Android-specific patterns (back gesture, Material bottom sheets).
- A usability test of the Plan → Huddle → It's on flow with 5–8 Nairobi users per persona.
- Motion prototypes for It's on, swipe and stamp award.
