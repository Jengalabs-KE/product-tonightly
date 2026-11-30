# Plansy brand, version 2

30 Nov 2026. Replaces the Tonightly identity (moon bubble, "Tonight, sorted.", Dusk violet), which stays in `brand/` (v1) for history.

- Logo: `brand/v2/logo/LOGO.md` (files built by `brand/v2/logo/build.py`)
- Tokens: `brand/v2/tokens.json` (same format and token names as v1, so a UI kit switches by changing one import)
- Visual overview: open `brand/v2/brand-sheet.html` in a browser (rebuild with `python3 brand/v2/logo/build.py && python3 brand/v2/build-sheet.py`)

## Why v2

1. **The name changed.** Plansy is not about one time of day: lunches, weekends, gigs, expos, parties. A moon and "tonight" no longer fit.
2. **It has to look premium and feel native.** The founder's read: the UI looks cheap next to top-10 apps and feels complicated; it should feel like an Apple app. v2 sets a calm base: fewer colours, the phone's own type, system patterns (large titles, inset lists, sheets, the native tab bar), one bright action per screen, and photos that carry the colour.

## Positioning

**Plansy is where friends turn "we should do something" into a plan everyone's in on: found, agreed and booked, any day, any hour.**

For groups of friends (and teams) in Nairobi first, then everywhere. The hero of every screen is the group and the decision, then the place.

## Tagline

| Option | Why it works | Why not |
| --- | --- | --- |
| **Everyone's in.** (recommended) | Four syllables. Says the outcome every group wants. Echoes the vote ("In") without explaining it. Works at noon and at midnight, for friends and for teams. Celebratory but calm. | Doesn't say "book"; the product shows that. |
| From maybe to it's on. | Tells the whole story using our own words (Maybe, It's on). Great as the second line. | Too long for an app-store subtitle or a splash. |
| Make plans, not group chats. | Names the pain everyone knows. | Defines us against chat; WhatsApp is also our booking channel. Better as an ad line. |
| Plans, sorted. | Continuity with v1 ("Tonight, sorted."). | "Sorted" is a crowded word (several apps use it). |
| Say yes together. | Warm, simple. | Soft; could be a dating or wedding app. |

Use: **Everyone's in.** as the signature (splash, store subtitle, site hero). **From maybe to it's on.** as the supporting line where there is room (store description, deck, site sub-head).

## Personality

Same five traits as v1, with one change in emphasis: **restraint**. The personality lives in the words, the logo's p, the It's on moment and the photos, not in extra colours, badges or effects.

| Trait | What it means | Do | Don't |
| --- | --- | --- | --- |
| **Warm** | The friend who always knows a place. | Names and "we". Small wins ("Everyone's in"). | Booking-engine voice ("Your reservation request has been received"). |
| **Decisive** | We end the group-chat loop. | One recommendation first. Clear verbs: Vote, Book, Go. | Twelve equal choices. Hedging. |
| **Calm** (new) | Feels like part of the phone. | System patterns, one Ember action per screen, white space, quiet motion. | Gradients on buttons, stacks of badges, confetti, glows. |
| **Trustworthy** | We touch bookings and money. | Exact time, people, price and who pays before anyone taps. Say what can be undone. | Hidden fees, auto-booking, fake urgency. |
| **Local, worldwide** | Born in Nairobi, at home anywhere. | Local places, KSh, local time words. | Nairobi as a costume; a US template voice. |

Playful stays, but as a wink: one light touch per screen at most (a headline, the bounce on a vote).

## Voice and tone

Keep v1's rules; they work.

- Voice stays the same; tone changes with the moment: planning upbeat and quick; booking and money calm, exact, numbers first, no jokes; on the day brief and timely; errors own it, say what happens next, one action.
- Sentence case everywhere, including buttons and section headers (v2 drops the all-caps overline).
- Contractions fine. Digits for numbers ("6 people", "8:00pm"). Currency the user set (KSh 2,400).
- One exclamation mark per screen at most. Emoji only in user content and push, max one.
- Words that drop: "tonight" as a default. Say the real time: "Tonight", "This afternoon", "Saturday", "This weekend".

### Sample copy (v2)

- Splash: **Everyone's in.**
- Onboarding 1: "Make plans with your people." / "Pitch a spot, vote together, and Tilly books it."
- Empty plans: "Nothing planned. Yet." / **Start a plan**
- Push: "Wanjiru pitched Mezze & Co. for Saturday lunch. You in?"
- Push: "It's on: Friday 8:00pm at The Alchemist Yard. Table for 6."
- Tilly: "Before I book: 6 people, Friday 8pm, The Alchemist Yard, no deposit. Book it?"
- Booking done: **It's on.** "Tilly booked it by WhatsApp. The venue confirmed at 4:12pm."

(Names and venues are made up.)

## What we call things

All v1 names stay. They describe the group and the decision, not the time of day, so they fit "Plansy". One rename.

| Thing | Name | Verdict |
| --- | --- | --- |
| A group of friends | **Crew** | Keep. Short, social. "Amani's crew". |
| A group plan for one occasion | **Plan** | Keep. Now it is literally the brand: "Plansy" is where Plans happen. |
| Suggesting a place into a plan | **Pitch** | Keep. "Pitch a spot". |
| The vote | **Huddle** | Keep. Votes **In**, **Maybe**, **Pass**. "In" now also echoes the tagline. |
| The winning choice | **It's on** | Keep. Our signature moment and the end of every plan. |
| The concierge | **Tilly** | Keep. Friendly, short, not tied to night. Tilly's colour is Jacaranda. |
| Reviews | **Takes** | Keep. "Write a take". |
| Friends' visits feed | **Seen** | Keep. "Seen by 3 friends". |
| Badges | **Stamps** | Keep. One round shape (see below). |
| Splitting the bill (M-Pesa) | **Square up** | Keep. |
| Home tab | **Today** (was **Tonight**) | **Rename.** "Tonight" is wrong at lunchtime. "Today" is the native word (as in the App Store) and the hub's sections change with the clock: "Lunch near you", "Tonight near you", "This weekend". |

Tab bar: **Today · Explore · Plans · Crews · You**.

## Day and night: how the brand flexes

There is no moon and no sun in the logo; Ember is the same colour at noon and at midnight. What flexes:

1. **Theme follows the phone.** Light (Paper and white) and dark (Grey 950, dark grey, never black) both ship from day one. In dark, actions use Ember 300 and Tilly uses Jacaranda 300.
2. **Words follow the clock.** Section headers and push copy use the real moment: "Lunch near you" at 11am, "Tonight near you" at 5pm, "This weekend" on Thursday.
3. **Photos follow the hour.** The hub shows daytime photos (natural light, terraces, brunch) in the day and evening photos (warm lamps, live music) at night. Same grade rules either way.
4. **The It's on moment is the same** day or night: the green tick, Figtree "It's on.", a gentle pop.

## Colour (summary; full values and checks in `tokens.json` and the sheet)

| Role | Name | Hex | Use |
| --- | --- | --- | --- |
| Primary | **Ember** | `#D4401C` | Main button, active tab, links (Ember 700 `#C23A17` as text). Dark: Ember 300 `#FF7A57`. Logo and icon: Ember 500 `#F0532B`. |
| Accent | **Jacaranda** | `#6B4FD8` | Tilly and Maybe votes only. Named after the purple jacaranda bloom that fills Nairobi each October and November. Dark: `#A797FF`. |
| Neutrals | Ink, Ink 2, Muted, Line, Cloud, Paper, White | `#1C1B1E` `#4A484D` `#6B6966` `#E3E1DD` `#ECEAE6` `#F6F5F3` `#FFFFFF` | Everything else. Warm, Apple-like greys. |
| Dark neutrals | Grey 950, 900, 800, 700, 300, 200, 50 | `#1C1B1E` `#242326` `#2E2D31` `#3A393E` `#A3A1A6` `#D6D3D9` `#F5F4F2` | Dark theme. |
| Success / Warning / Error | | `#1A7F46` / `#A85700` / `#D42A36` (dark `#4CD483` / `#FFB547` / `#FF6B70`) | Status only. Error always has an icon so it never relies on hue next to Ember. |

Rules: one Ember action per screen. Secondary buttons are a neutral Cloud fill, as on iOS. Votes: In green, Maybe Jacaranda, Pass neutral grey (never red: passing is fine). No gradients in the UI except the app icon and the scrim under photo text.

Every text pair used passes WCAG 2.1 AA (4.5:1). Key ratios: white on Ember 4.62, Ember 700 on white 5.37, Ink on Paper 15.74, Muted on Paper 5.02, white on Jacaranda 5.62, Grey 950 on Ember 300 6.67, Grey 300 on Grey 900 6.11. Ember 500 is not a text colour (white on it 3.51).

## Type

- **Interface: the phone's own face.** SF Pro on iPhone and Mac, Roboto Flex on Android, the system face on web. Sizes follow Apple's Dynamic Type defaults (large title 34, title 1 28, title 2 22, title 3 20, headline 17 semibold, body 17, subheadline 15, footnote 13, caption 12) and scale with the user's text size. This is the biggest single step towards "feels native".
- **Brand display: Figtree** (Google Fonts, OFL), weights 700 and 800 with tight tracking. A geometric face whose round bowls match the logo. Used for the splash, onboarding, the It's on moment, Stamps, marketing and the website. Never for body text or small UI.
- **Codes and receipts:** the system mono (SF Mono / Roboto Mono).
- The wordmark is drawn, not typeset.

## Shape, space, elevation, motion

- **Radius:** 6, 10, 12 (buttons, inputs, inset lists), 16 (cards, photos), 24 (sheets), pill. Continuous corners on iOS.
- **Space:** 4-point grid. 16 screen gutter (20 on large phones), 44 minimum tap (48 on Android), 32 between list sections.
- **Elevation:** three soft shadows (sm, md, lg) on light; in dark, depth comes from lighter surfaces, not shadows. No coloured glows.
- **Motion:** native springs. `gentle` (no overshoot) for sheets and navigation; `pop` (small overshoot) for a vote, a Stamp and It's on. 200 to 300 ms. Money and booking screens never bounce. Reduce Motion swaps movement for fades. The v1 "moon rises" signature is retired; the new signature is the It's on sheet rising with a gentle pop on the tick.

## Imagery

- **Photography leads.** Real venues and real people, warm Nairobi afternoons and evenings, shot as you would see them on the day: groups mid-moment, hands and tables, the room, food in context. Natural warm white balance, deep but not crushed shadows.
- **Don't:** stock smiles, empty rooms, cold blue grading, heavy filters, text baked into photos. Faces only with consent. Keep attribution where a licence asks.
- **Text on photos:** only over the `scrim` gradient, in white, 4.5:1 or better.
- **Sources:** venue-claimed photos, licensed partners and our users, per the data plan. The sheet uses Unsplash-licensed placeholders.
- **Illustration is an accent only:** empty states and onboarding. Flat shapes built from the logo's circle and stem, an ink line plus one Ember or Jacaranda fill. No 3D, no stock packs, no mascots.

## Badges: Stamps and tags (two styles only)

- **Stamps** (achievements): one shape, a round stamp with a dotted inner ring, a small label on top and one or two words in Figtree 800. Three finishes: **Ember** for firsts ("First take"), **Ink** for milestones ("Crew captain", 10 plans), **outline** for city stamps ("Nairobi", "Lagos"). The award moment: the stamp drops in with the `pop` spring, once.
- **Tags** (status): one small tinted label, sentence case, no icon, never more than one per card: Booked (green), Closes 6pm (amber), New (Ember tint), Tilly's pick (Jacaranda tint), Free entry (neutral).
- Nothing else: no ribbons, counters on every card, or coloured pills stacked together.

## Icons

- **iOS:** SF Symbols, regular weight, scale to text. **Android:** Material Symbols Rounded, weight 400. **Web:** Phosphor Regular (MIT).
- Custom icons (Huddle, Pitch, Stamp, Tilly) are drawn to the same 24 grid with a 1.75 stroke, round caps and joins.
- Colour: the text colour by default; Ember only for the active tab or the selected state.
