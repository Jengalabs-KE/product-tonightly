# Plansy prototype v3

8 Dec 2026. Plan 19, P3: one design session. A clickable phone prototype, light and dark, of Today, Explore, the plan page, sign-up and Takes, in a new Nairobi art direction. It is for the design and UX review rounds, then for Nilay by Friday night, 11 Dec.

It builds on prototype v2 (approved, DECISIONS #41) and its kit rules (`../prototype-v2/KIT.md`). Every change from v2 is named under "Choices made".

**Private page for Nilay:** artifact page `FPqi2PTecBQspLU2EtfPMb` (the whole prototype in one page; open it, tap a screen, tap through). The full link is in the session's closing report; the vendor's domain is kept out of repo files (decision 146). Only Nilay can open it until he shares it.

## How to open it

- Open `design/prototype-v3/index.html` in any browser. It works offline: no web fonts, icon fonts, photos or maps load from the internet.
- The board shows every screen in light and dark, grouped by row. Tap a screen to open it at phone size, then tap through it.
- One screen: `index.html#plan-join--dark` (screen id, two dashes, theme). `index.html?screen=plan-join&theme=dark` also works.
- Shots: `shots/<id>-light.png` and `shots/<id>-dark.png`, 390 by 844. Re-shoot with `python3 design/prototype-v3/shoot.py` (add ids to shoot only some).
- Check: `python3 design/prototype-v3/check.py`. It fails if a screen lacks a light or dark shot, a link or a journey step points to an unknown screen, a screen has no way out, a journey cannot be tapped step by step, an art file is unused or over 40 KB, or a file contains the banned names.
- One-file copy for sharing: `python3 design/prototype-v3/bundle.py <out.html>` (not committed).

| File | What it holds |
| --- | --- |
| `build-tokens.py` → `tokens.css` | Every colour, size, radius and shadow, from `brand/v2/tokens.json`, plus the v3 kit roles (glass, hairline, fills, map colours, the art palette). |
| `styles.css` | The kit: phone frame, glass tab bar, large titles, three buttons, chips, one-tag cards, the match score, inset grouped lists, sheets, map pins, swipe cards, the big time picker, slots. |
| `kit.js` | Shared parts, the icon set (drawn here), and the made-up places, events and people. |
| `screens-*.js` | One file per row: kit (3.7), today (3.1), explore (3.2), plan (3.3), account (3.6), takes (3.8). |
| `app.js` | The board, the phone-size view, taps, and the journeys. |
| `art/` | The Nairobi art set: 13 original SVG files. |

## Screens

207 screens, each in light and dark (414 shots). The first table is the original 85; the 28 screens of earlier fix rounds are in `app.js` and on the board; the second table is the 48 added in pr3a fix round 1; the third is the 46 added in pr3a fix round 2 (`screens-fix2.js` and the screens listed there). Row, id, what it shows, and the F and T points it answers.

| Row | Screen id | What it shows | F and T |
| --- | --- | --- | --- |
| 3.7 | `kit` | Kit | F5 |
| 3.7 | `art` | Art set | F6 |
| 3.7 | `me` | Me | F5, F4 |
| 3.7 | `me-theme` | Appearance | F5, T50 |
| 3.1 | `today` | Today, 6pm Thursday | F7, T23, T24, T25 |
| 3.1 | `today-2` | Today, scrolled | F7, T22 |
| 3.1 | `today-3` | Today, further down | F7, T27 |
| 3.1 | `today-4` | Today, the end | F7, F22 |
| 3.1 | `today-new` | Today: New and rising | T22 |
| 3.1 | `today-reliable` | Today: Reliable | T22 |
| 3.1 | `today-late` | Today, 11pm: Right now | T24, T30 |
| 3.1 | `today-weekend` | Today, Saturday 11am | T24 |
| 3.1 | `today-guest` | Today without an account | F4, F7 |
| 3.1 | `today-empty` | Today, thin data | F7, T22, T29 |
| 3.1 | `today-loading` | Today, loading and a failed row | F7 |
| 3.1 | `today-offline` | Today offline, low data | T50 |
| 3.1 | `area-switch` | Area switcher | T25 |
| 3.1 | `social-sources` | Where the numbers come from | F7, T22 |
| 3.1 | `paste-link` | Paste a link | T27 |
| 3.1 | `tilly-entry` | Ask Tilly (entry) | F9 entry only |
| 3.2 | `explore` | Explore | F10, T23, T26 |
| 3.2 | `explore-filtered` | Explore, filtered | T26 |
| 3.2 | `explore-map` | Map | F10 |
| 3.2 | `explore-map-pin` | Map, pin tapped | F10, T23, T44 |
| 3.2 | `explore-offline` | Map offline | T50 |
| 3.2 | `search` | Search as you type | F10, F2, T26 |
| 3.2 | `search-empty` | Search, nothing found | F2 |
| 3.2 | `place-guest` | Place page, no account | F4, F10 |
| 3.2 | `place` | Place page | F10, T23, T25, T26, T31, T44 |
| 3.2 | `place-2` | Place page, scrolled | T26, T28, T31, F22 |
| 3.2 | `place-3` | Place page, facts | T25 |
| 3.2 | `why-this` | Why this | T23 |
| 3.2 | `place-alert` | Tell me if a table frees up | T28 |
| 3.2 | `add-to-plan` | Add to plan | F10, F12 |
| 3.2 | `book-tilly` | Book with Tilly (entry) | F9 entry only |
| 3.2 | `event` | Event page | F10, T25, T44 |
| 3.3 | `plans` | Plans | F12, F16 |
| 3.3 | `plans-empty` | Plans, empty | F12 |
| 3.3 | `groups` | Groups | F16 |
| 3.3 | `new-plan` | New plan: Simply decide | F12, F13 |
| 3.3 | `new-plan-vote` | New plan: Join and pitch | F12, F13, F20, T36, T37 |
| 3.3 | `time-picker` | Big time picker | F12 |
| 3.3 | `add-people` | Add people | F16, T36 |
| 3.3 | `contacts-consent` | Contacts consent | F16, Kenya DPA |
| 3.3 | `simply-decide` | Simply decide: strong options | F13, T23, T38 |
| 3.3 | `simply-sent` | Simply decide: one said no | F13, T34, T35 |
| 3.3 | `second-best` | Second best | F13 |
| 3.3 | `second-best-asked` | Second best: the group answers | F13, T34 |
| 3.3 | `second-best-no` | Second best rejected too | F13 |
| 3.3 | `why-won` | Why these (entry to 3.4), counts and no names | F21 entry only |
| 3.3 | `plan-join` | Plan: Join and pitch | F20, F13, T34, T37 |
| 3.3 | `plan-join-2` | Plan: a spot pitched | F13, F20 |
| 3.3 | `plan-nobody` | Nobody has joined yet | F20 |
| 3.3 | `plan-calloff-ask` | Call off the plan? | F17 |
| 3.3 | `plan-called-off` | Plan called off, undo | F17 |
| 3.3 | `vote-none` | Time up with no votes | F20 |
| 3.3 | `decided-pick` | It’s on: Simply decide pick | F13 |
| 3.3 | `decided-second` | It’s on: the second best | F13 |
| 3.3 | `decided-solo` | It’s on: a plan for one | F12, F13 |
| 3.3 | `decided-tie` | It’s on: after a tie | F20 |
| 3.1 | `today-back` | Today after sign-in | F4 |
| 3.1 | `location-consent` | Location consent: Near me | T25, Kenya DPA |
| 3.1 | `location-consent-now` | Location consent: Right now | T24, Kenya DPA |
| 3.6 | `signin-code` | Sign in: code | F4 |
| 3.6 | `signin-code-error` | Sign in code: wrong | F4 |
| 3.6 | `health-consent` | Health facts consent (sign-up) | T38, Kenya DPA |
| 3.6 | `taste-needs-ticked` | Three quick taps: food need saved | T38, Kenya DPA |
| 3.6 | `taste-needs-declined` | Three quick taps: food needs not saved | T38, Kenya DPA |
| 3.3 | `health-consent-join` | Health facts consent (joining a plan) | T38, Kenya DPA |
| 3.3 | `join-needs` | Join: three quick taps | T38 |
| 3.3 | `join-needs-ticked` | Join: food need saved | T38, Kenya DPA |
| 3.3 | `join-needs-declined` | Join: food needs not saved | T38, Kenya DPA |
| 3.3 | `join-ticked` | Invite: a food need set | F20, T38, Kenya DPA |
| 3.3 | `pitch-search-friend` | Pitch a spot: a friend | F13, F20 |
| 3.3 | `plan-join-friend` | Plan: a friend has pitched | F13, F20 |
| 3.3 | `pitch-search-12` | Pitch a spot: group of 12 | F13, F18 |
| 3.3 | `plan-12-after` | Group of 12: after pitching | F13, F18 |
| 3.3 | `join` | Invite: join and answer | F20, T35, T38 |
| 3.3 | `join-cant` | Can’t go: Not tonight | F12, T35 |
| 3.3 | `pitch-search` | Pitch a spot | F12, F13, T23 |
| 3.3 | `vote-swipe` | Vote: swipe | F18, T23 |
| 3.3 | `match` | A match forms | F18 |
| 3.3 | `vote-list` | Vote: list | F18, F20 |
| 3.3 | `vote-ended` | Time up with a tie | F20, F21 entry |
| 3.3 | `decided` | It’s on: full vote | F13, F20, F9 entry |
| 3.3 | `still-coming` | On the night: still coming? | T35 |
| 3.3 | `resize` | Resize the booking? | T35 |
| 3.3 | `waitlist` | Most people and the line | T36 |
| 3.3 | `plan-solo` | Group of 1 | F12, F13 |
| 3.3 | `plan-12` | Group of 12 | F13, F18, F20, T34 |
| 3.3 | `vote-offline` | Vote while offline | F18 |
| 3.3 | `guest-join` | Guest: open the link | F20, F4 |
| 3.3 | `guest-pitch` | Guest: pitch a spot | F13, F20 |
| 3.3 | `guest-vote` | Guest: vote | F18, F20 |
| 3.3 | `guest-done` | Guest: done | F4, F20 |
| 3.6 | `welcome` | Welcome | F4, F6 |
| 3.6 | `signup-phone` | Create account: number | F4, T49 |
| 3.6 | `signup-code` | Code | F4, decision 44 |
| 3.6 | `code-error` | Code: wrong, expired, too many | F4 |
| 3.6 | `signup-name` | Your name | F4 |
| 3.6 | `signin` | Sign in | F4 |
| 3.6 | `taste` | Taste pick | T7 |
| 3.6 | `taste-needs` | Three quick taps | T38 |
| 3.6 | `move-done` | Moved to your account | F4 |
| 3.6 | `account-ask` | Asked for an account | F4 |
| 3.6 | `no-account-me` | Me without an account | F4, F5 |
| 3.8 | `activity` | Activity | F22, T34 |
| 3.8 | `takes` | Takes | F22, T26, T31 |
| 3.8 | `take-new` | Leave a Take | F22, T26, T31 |
| 3.8 | `take-dish` | Tag a dish | T31 |
| 3.8 | `take-posted` | Take posted | F22, T31 |
| 3.8 | `takes-empty` | Takes, empty | F22 |
| 3.8 | `profile-takes` | Your Takes | F22 |

### Added in pr3a fix round 1 (the 12 majors of `.review/pr3a-r1.md`)

Changed screens: `simply-decide` (any of three options can be chosen), `new-plan` and `new-plan-vote` (open with the tapped group), `vote-list` (names its plan), `still-coming` and `resize` (see below), `tilly-entry`, `book-tilly`, `guest-join` to `guest-done` (a Tilly row), and the guest tab bar.

| Row | Screen id | What it shows | Major |
| --- | --- | --- | --- |
| 3.3 | `vote-preview`, `vote-preview-friend`, `vote-preview-3`, `vote-preview-12` | The read-only preview during Join and pitch: "Voting opens at …", no vote buttons | 1 |
| 3.3 | `vote-open`, `vote-open-3`, `vote-open-12` | "Voting is open", its own screen, reached from Activity | 1, 2 |
| 3.3 | `guest-pitched` | After a guest pitches: "We’ll send you the vote at 6pm" | 1 |
| 3.3 | `coming-yes`, `coming-late`, `coming-no` | A friend's answer ends on "Amani is told" | 8 |
| 3.3 | `plan-tonight` | The organiser's night: answers, resize (if the table is confirmed), getting home, square up | 8 |
| 3.7 | `privacy`, `privacy-ask`, `privacy-health-off` | Me > Privacy: contacts, location, health facts, each with its switch and delete note | 11 |
| 3.3 | `pick-myself`, `decided-own-sauti`, `decided-own-stage`, `decided-own-kona` | Pick myself: a place list; the choice locks the plan in, no vote | 3 |
| 3.3 | `simply-decide-mlima`, `simply-decide-stage`, `simply-sent-mlima`, `simply-sent-stage`, `decided-pick-mlima`, `decided-pick-stage` | The second and third options can be sent and kept | 3 |
| 3.6 | `no-account-plan`, `guest-plans`, `guest-activity` | A no-account organiser's plan (keeps the place added); guest Plans and Activity tabs | 4 |
| 3.3 | `guest-late-voting`, `guest-late-closed`, `guest-late-decided`, `guest-late-off` | The link opened late: voting open, vote closed, decided (read-only), called off | 12 |
| 3.3 | `new-plan-3`, `new-plan-3-vote`, `plan-3`, `pitch-search-3`, `plan-3-after`, `vote-3`, `decided-3` | Group of 3: Join and pitch (3 each) to "It’s on" | 2 |
| 3.3 | `vote-12`, `decided-12` | Group of 12: the vote to "It’s on" | 2 |
| 3.3 | `guest-tilly`, `guest-tilly-not-drawn` | A guest can ask Tilly (entry only) | 7 |
| 3.1 | `tilly-not-drawn` | "Ask" on `tilly-entry` lands here: Tilly's answers are not drawn | 6 |
| 3.3 | `square-up-note` | "Square up later": an honest "not drawn yet" note (T40: Plansy never holds money) | 10 |
| 3.5 | `getting-home`, `home-safe` | T42: Bolt, Uber, Little (stand-ins), share my trip, "home safe?" to the group. Row 3.5 may replace them | 9 |
| 3.5 | `book-entry-note` | "Book with Tilly" from any "It’s on": entry only, no place named, so it never shows a place that did not win | 5 |

**Two stages, never mixed (F20).** From any pitching screen (organiser, friend, guest, 12) no tap reaches a live vote. The vote opens only from Activity (`vote-open*`) or, for a guest, from the link opened late (`guest-late-voting`). `check.py` walks every link from the pitching screens to prove it, treating tab-bar screens as time, not taps.

**The night.** A friend's Yes, Late and No end on `coming-*` and never reach `resize` or a booking. `resize` is linked only from `plan-tonight` (Plans → "Tonight"). Every table line says "if the table is confirmed", because no screen draws a confirmed booking (row 3.5).

### Added in pr3a fix round 2 (majors 1 to 6 of `.review/pr3a-r2.md`)

**Who is using the phone now travels with every tap.** The hash is `#<id>--<theme>--<mode>`; the mode is Amani (empty), `guest` (no account) or `friend` (invited). A screen can start a mode (`mode:`) or go back to Amani (`exit:`). `go()` in `kit.js` sends a link meant for Amani's screen to the friend's or the guest's own screen (`ROUTE`), so tab bars, back buttons and cards stay with the person. Changed screens: `planHead` (no "…" for a friend or for a plan of 3, 12 or one), `vote-list` (friend version), `decided` (friend version), `add-to-plan`, `me`, `today-guest`, `no-account-plan`, `privacy`.

| Major | Screen ids | What they show |
| --- | --- | --- |
| 1 | `friend-plans`, `friend-activity`, `today-friend`, `vote-open-friend`, `vote-list-friend`, `decided-friend` | The friend's own Plans, Activity, Today, vote and "It's on": no "…", no Nudge, no time-up links, no Book with Tilly |
| 2 | `no-account-share`, `no-account-pitch`, `no-account-plan-2` | A no-account organiser shares their own link, pitches to their own plan and returns to it |
| 3 | `time-picker-vote`, `time-picker-3`, `time-picker-3-vote`, `add-people-vote`, `add-people-3`, `add-people-3-vote`, `add-people-solo`, `contacts-consent-vote`, `contacts-consent-3`, `contacts-consent-3-vote`, `contacts-consent-solo`, `simply-decide-3`, `simply-sent-3`, `decided-pick-3` | Slots, Time, Who and Done keep the group of 3 (or the plan for one); Simply decide drawn for 3 |
| 4 | `pick-another`, `pick-another-3`, `decided-own-3` | "Search for another place": a place list, the choice locks the plan in, no pitch, no vote |
| 5 | `health-consent-me`, `privacy-needs`, `privacy-needs-ticked`, `privacy-health-on`, `privacy-ask-contacts`, `privacy-contacts-off`, `contacts-consent-me`, `privacy-ask-location`, `privacy-location-off`, `location-consent-me` | Health facts back on only through the consent, starting with no need chosen; Contacts and Location each have a turn-off sheet and a yes to turn back on |
| 6 | `join-late`, `guest-voted-plan`, `guest-tilly-vote`, `guest-tilly-done`, `guest-tilly-late-voting`, `guest-tilly-late-closed`, `guest-tilly-not-drawn-*` | Late app invite with no "Join and pitch"; "See the plan" after voting is a read-only "You voted"; Tilly goes back to where it came from |

**How `check.py` proves it.** `walk()` follows taps over (screen, mode) pairs, re-rendering each screen in the mode it is reached in, and goes THROUGH the friend's and the guest's own tab screens (the account screens welcome, sign-up and sign-in are reached, not walked). Sweeps: friend → Amani's controls; no-account → Amani's screens; group of 3 and plan for one → the group of 6's screens; Simply decide's search → pitching and votes; late guest and late app → Join and pitch. Each sweep names the path it found.

### Nilay's points, mapped

| Point | Answered on |
| --- | --- |
| F4 sign-up, sign-in, no account | `welcome`, `signup-phone` to `move-done`, `signin`, `code-error`, `today-guest`, `place-guest`, `account-ask`, `no-account-me`, guest screens |
| F5 light and dark, Apple-like | every screen in both themes; `me-theme` (System, Light, Dark; follows the phone); `kit` |
| F6 Nairobi art | `art`, and the art on every card, hero, collection and empty state |
| F7 immersive Today | `today` to `today-4`, `today-new`, `today-reliable`, `today-late`, `today-weekend`, `social-sources` |
| F10 Explore | `explore`, `explore-filtered`, `explore-map`, `explore-map-pin`, `search`, `place`, `event`, `add-to-plan`, `book-tilly` |
| F12 make a plan | `new-plan` (slots by kind of night, day chips), `time-picker`, `add-people`, `join-cant` (Not tonight), `pitch-search`, `add-to-plan`; no dropdowns, all rows use a chevron |
| F13 pitch limit, Simply decide | `new-plan-vote` (3 up to 4 people, 2 for 5 to 8, 1 for 9 or more), `plan-join`, `plan-join-2`, `plan-12` (1 each), `simply-decide`, `simply-sent`, `second-best`, `second-best-asked`, `second-best-no`, `decided-pick`, `decided-second` |
| F16 groups | `groups`, `add-people`, `contacts-consent`, `plans` |
| F18 list or swipe | `vote-list`, `vote-swipe`, `match` |
| F20 Join and pitch | `new-plan-vote`, `plan-join`, `join`, `vote-list`, `vote-ended`, `guest-join` to `guest-done` |
| F22 the same ideas in Takes | `activity`, `takes`, `take-new`, `take-dish`, `take-posted`, `profile-takes` |

## The journeys, with their taps

`check.py` checks each one: every step has a tap to the next, and a fixed list of required journeys must end on the right screen with the right words (for example the winner's name on each "It's on", "Welcome back" after sign-in, Moto Choma Garden after a Take). It reads the rendered screen text, so a journey that taps through to the wrong place fails.

1. **First open, no account:** `welcome` → "Look around first, no account" → `today-guest` → a card → `place-guest` → "Add to plan" → `account-ask` → "Keep the plan on this phone" → `no-account-me` → "Want to go" → `today-guest`.
2. **Sign-up:** `welcome` → "Create account" → `signup-phone` → "Send code" → `signup-code` (sixth digit) → `signup-name` → "Next" → `taste` → "Next" → `taste-needs` → "Done" → `move-done` (lists what moved) → "Go to Today" → `today`. 8 taps plus typing.
3. **Explore to Add to plan:** `explore` → map card → `explore-map` → a pin → `explore-map-pin` → the card → `place` → "Add to plan" → `add-to-plan` → "Friday choma night" → `plan-join`. 5 taps.
4. **Sign-in:** `welcome` → "Sign in" → `signin` → "Send code" → `signin-code` (sixth digit) → `today-back` ("Welcome back": 2 saves and 1 plan from this phone were added). It never goes through sign-up. A wrong code goes to `signin-code-error` and back to `signin-code`.
5. **Simply decide, keep the first pick:** `plans` → "+" → `new-plan` → "Who" → `add-people` → "Done" → "Show me strong options" → `simply-decide` → "Send Moto Choma Garden" → `simply-sent` (one says no) → "Keep Moto Choma Garden" → `decided-pick` ("The organiser picked… 4 said yes, 1 said no, 1 hasn't answered").
6. **Simply decide, a no, the second best:** `simply-sent` → "See the second best" → `second-best` → "Offer Mlima Rooftop" → `second-best-asked` (the group answers: "The 4 who said yes are asked again") → "Lock in Mlima Rooftop" → `decided-second`. If someone says no again: "If someone says no again" → `second-best-no` (Plansy stops; the organiser picks or calls it off).
7. **Group of 1:** `plans` → "What a new person sees" → `plans-empty` → "Pick a place for yourself" → `plan-solo` → "Go to Sauti Lounge" → `decided-solo` ("Just you, so there was no vote").
8. **Full vote, organiser:** `plans` → "+" → `new-plan` → "Time" → `time-picker` → "Done" → "Join and pitch, then vote" → `new-plan-vote` → "Send invites" → `plan-join` (1 of 2 pitches left) → "Pitch a spot" → `pitch-search` → "Pitch" → `plan-join-2` (Stage Nine Bar listed, 0 of 2 left) → "Preview the vote" → `vote-preview` (read-only: "Voting opens at 6pm", no vote buttons).
9. **Full vote, a friend:** `activity` → the invite → `join` (Going; food needs not set) → "Join and pitch a spot" → `pitch-search-friend` (2 of 2 left) → "Pitch" → `plan-join-friend` (Stage Nine Bar listed, 1 of 2 left) → "Preview the vote" → `vote-preview-friend` (read-only). Later, `activity` → "Voting closes at 7pm" → `vote-open` → "Vote now" → `vote-list` (names its plan) → swipe → `vote-swipe` → heart → `match` → "Keep voting" → `vote-list` → "It’s on" when the last vote is in → `decided` ("All 6 voted. Moto Choma Garden won with 5 yes.").
10. **Time up with a tie:** `vote-open` → "Vote now" → `vote-list` → "a tie at 7pm" → `vote-ended` → "Pick Moto Choma Garden" → `decided-tie`.
11. **Time up with no votes:** `vote-list` → "no votes at all" → `vote-none` (add an hour, pick, or call off).
12. **Nobody has joined yet:** `plan-join` → "If nobody joins" → `plan-nobody`.
13. **Call off and undo (F17):** `plan-join` → "…" → `plan-calloff-ask` (the message shows first) → "Call off the plan" → `plan-called-off` → "Undo" → `plan-join`.
14. **Guest join:** `guest-join` (no app, no account) → "Join and pitch" → `guest-pitch` (2 left) → "Pitch Kona Late" → `guest-pitched` ("We’ll send you the vote at 6pm"). The vote opens only from the link opened later: `guest-activity` → `guest-late-voting` → "Vote now" → `guest-vote` → "Send my votes" → `guest-done`.
15. **Leave a Take:** `activity` → "How was Moto Choma Garden?" → `take-new` → "Tag a dish" → `take-dish` → "Done" → "Post Take" → `take-posted` (Moto Choma Garden's page, your Take first, Mbuzi choma 22 Takes) → "All 25" → `takes`. 5 taps.
16. **Location asked first:** `today` → area → `area-switch` → "Near me" → `location-consent` (Allow, or Not now back to `area-switch`); "Right now" → `location-consent-now` → "Allow" → `today-late` (distances show only here).
17. **Health facts have their own yes:** `taste-needs` → "How we keep it" → `health-consent` → back to `taste-needs`.
18. **Sign-up with a food need:** `taste-needs` (nothing ticked) → tap "Halal" → `health-consent` → "Allow health facts" → `taste-needs-ticked` (Halal kept) → "Done" → `move-done`. "Not now" → `taste-needs-declined` (cleared, off, "not saved") → "Done" → `move-done`: sign-up goes on.
19. **A friend joins with a food need:** `join` (Food needs: Not set) → "Food needs" → `join-needs` → tap "Halal" → `health-consent-join` → "Allow" → `join-needs-ticked` → "Done" → `join-ticked` (Halal set) → "Join and pitch a spot" → `pitch-search-friend`. "Not now" → `join-needs-declined` → "Done" → `join` (Not set) → "Join and pitch a spot": joining goes on.
20. **Group of 12:** `plans` → "Choma Sundays" → `plan-12` (1 of 1 pitch left) → "Pitch your one spot" → `pitch-search-12` (1 each, 1 left) → "Pitch" on Leaf Garden → `plan-12-after` (Leaf Garden merged: pitched by 3; 0 of 1 left).

**Health facts:** nothing food-related is ticked or set on a first screen (Halal included). The first food need ticked opens the health-facts consent, at sign-up and when joining a plan; no drawn path saves one without it. After "Not now" the food needs show cleared and off, and nothing is saved.

**Location:** no Today screen links to a screen with distances except the consent sheet's "Allow". "Right now" and "Late night" both open `location-consent-now` first (from `today-late`, already allowed, they stay put).

**Pitch limit, one rule on every screen:** 3 each up to 4 people, 2 for 5 to 8, 1 for 9 or more. The group of 6 gets 2: `new-plan-vote`, `plan-join` (organiser: 1 of 2 left), `pitch-search`, `plan-join-2` (0 of 2), `add-to-plan`, `guest-pitch`, `guest-vote`. A friend in the group of 6: `pitch-search-friend` (2 of 2 left) → `plan-join-friend` (1 of 2 left). `plan-12` gets 1: `pitch-search-12` (1 left) → `plan-12-after` (0 of 1 left).

Groups of 1, 3 and 12: `plan-solo` (just the organiser), the 6-person journeys, and `plan-12` (12 people, 1 pitch each, same places merged, Nudge 4) with `waitlist` (most 8, two in line). The group of 3 is now drawn (journey 22 and 23), and the group of 12 has its vote and result (journey 24).

21. **Simply decide, the other options:** `simply-decide` → tap "Mlima Rooftop" → `simply-decide-mlima` ("Send Mlima Rooftop") → `simply-sent-mlima` → "Keep Mlima Rooftop" → `decided-pick-mlima`. The third option is the same through `simply-decide-stage`. **Pick myself:** `second-best` → "Pick myself" → `pick-myself` (a place list, "no vote, choosing locks the plan in") → "Pick Sauti Lounge" → `decided-own-sauti` ("No vote ran").
22. **Group of 3, pitching:** `plans` → "Work Fridays" → `new-plan-3` → "Join and pitch" → `new-plan-3-vote` (3 pitches each) → "Send invites" → `plan-3` (2 of 3 left) → "Pitch a spot" → `pitch-search-3` → "Pitch" → `plan-3-after` (1 of 3 left) → "Preview the vote" → `vote-preview-3` (read-only).
23. **Group of 3, voting:** `activity` → "Voting closes at noon" → `vote-open-3` → "Vote now" → `vote-3` (names the plan) → "It’s on" → `decided-3` ("All 3 voted").
24. **Group of 12, voting:** `activity` → "Voting closes Sat 9pm" → `vote-open-12` → "Vote now" → `vote-12` → "It’s on" → `decided-12` ("All 12 voted"). Pitching: `plan-12-after` → "Preview the vote" → `vote-preview-12` (read-only).
25. **The night, a friend:** `activity` → "Still coming tonight?" → `still-coming` → Yes, Late or No → `coming-yes`, `coming-late`, `coming-no` ("Amani is told"). **The night, the organiser:** `plans` → "Tonight" → `plan-tonight` → "Change the table from 6 to 5?" → `resize` → "Ask to change to 5" → `book-entry-note`; or → `getting-home` (five T42 items) → `home-safe`.
26. **Square up later:** any "It’s on" → "Square up later" → `square-up-note` ("not drawn yet", "Plansy never holds money").
27. **Me → Privacy:** `me` → "Privacy and consents" → `privacy` (contacts, location, health facts) → "Health facts" → `privacy-ask` → "Turn off and delete" → `privacy-health-off`.
28. **No account, running a plan:** `place-guest` → "Add to plan" → `account-ask` → "Keep the plan on this phone" → `no-account-me` → "Plan with Mlima Rooftop" → `no-account-plan` (the place added, the link, who joined, pitches). The tab bar opens `guest-plans` and `guest-activity`. **The link opened late:** `guest-activity` → `guest-late-voting`, `guest-late-closed`, `guest-late-decided` or `guest-late-off`.
29. **Tilly, entry only:** `tilly-entry` → "Ask (entry point only)" → `tilly-not-drawn`; a guest: any guest screen → "Ask Tilly" → `guest-tilly` → `guest-tilly-not-drawn`.

## The art set

Original flat SVG, drawn for this prototype: no copied artwork, no brands, no faces. Each file is under 4 KB.

| File | Used on |
| --- | --- |
| `rooftop.svg` | `welcome`, `place`, Mlima Rooftop cards and pins, `account-ask` |
| `nyama-choma.svg` | Your plan on `today`, `plans`, `join`, `vote-swipe`, `decided`, `guest-join`, `take-new` |
| `live-music.svg` | `event`, Sauti Lounge cards, `takes` |
| `matatu-art.svg` | Stage Nine Bar cards, the night market event (lettering and stripes as pattern, made-up words) |
| `brunch.svg` | `today-weekend`, `plans`, `taste` |
| `garden.svg` | `paste-link`, Leaf Garden cards, `taste`, `plan-12` |
| `dj-night.svg` | `today-late`, Kona Late cards, `taste` |
| `cover-jacaranda.svg`, `cover-late-night.svg` | Collection covers on `today-4` |
| `empty-plans.svg`, `empty-search.svg`, `empty-takes.svg`, `offline.svg` | `plans-empty`, `search-empty`, `takes-empty`, `today-offline` and `explore-offline` |

## Choices made (changes from v2, named)

1. **Art stands in for photos, labelled.** v2 used hotlinked stand-in photos. v3 uses the Nairobi art set on every card and hero, labelled "Stand-in art" where it stands in for a venue photo. Real venue photos replace it when the free photo work (P2 2.4) lands. This widens Brand v2's "illustration is an accent only" (open question 1).
2. **Art palette.** Flat shapes, the logo's circle and stem, Brand v2 colours plus lamp amber (`#FFB547`, already in the tokens as warning 300) used only inside art for light: bulbs, coals, sun. Never in the interface.
3. **Offline and light.** No web fonts, icon fonts or remote photos. The phone's own font (Inter stands in on machines without SF), icons drawn in `kit.js`, art files of 2 to 4 KB. This serves T50.
4. **People are initials on grey.** No portraits at all (v2 had stand-in portraits), so no identifiable people.
5. **The match score is a kit part.** A small white pill (`.match`) on every card's photo, plus a one-line reason under the title (T23). It is not counted as the card's one tag.
6. **Simple mode becomes Simply decide.** Decision #36's one-tap Simple mode is kept in spirit, but the organiser now picks from three strong options and the second best comes up after a no (F13). The full vote is now Join and pitch, then vote (F20), chosen on the first screen, not hidden under More options.
7. **Time slots on the main path.** Kinds of night with their hours (Brunch, After work, Dinner, Late night, Day out, Party) are the first choice on `new-plan` (F12). `docs/product/04` had them under More options.
8. **Explore is list-first with a map card on top.** The full map is one tap away and is a main way in (F10). Approved v2 Explore was map first (UI Explore plan Q10).
9. **Place page's main button is "Add to plan".** "Book with Tilly" sits beside it, tinted, as the entry point to row 3.5.
10. **Talked-about numbers sit under the title, neutral**, with "Example numbers" on the row (UI Explore plan Q12 safe default).
11. **Takes live in Me and Activity**, as in v2, and appear on Today (Friends lately) and the place page.
12. **Tabs stay Today, Explore, Plans, Activity, Me** (DECISIONS #41), though the P3 inputs file lists Brand v2's older set.
13. **The map is drawn.** The prototype draws its own map from theme colours. The app would use free OpenFreeMap tiles styled the same way.

## Research pass (about 15 minutes)

Patterns were taken from products I know; no pages were fetched in this session.

| Source | What it gave |
| --- | --- |
| Respia 2020 (`knowledge/respia-2020/A-product-record.md`) | Suggestion limit per person; "Works for me", "Suggest a different time", "I can't make it", with Can't always available; time as a range the organiser confirms; a web link for voters without the app; Right Now mode; review tags (time of day, vibe, service); a decided screen with no vote buttons. The record has yes and no voting, **not a swipe flow**, so the swipe follows v2's Huddle card. |
| Netflix (netflix.com) | Rows that each answer one question, ordered by time; ranked rows. |
| Apple Maps (apple.com/maps), Airbnb (airbnb.com) | A tapped pin grows and a place card rises; map and list one tap apart. |
| Google Maps (maps.google.com) | Popular dishes from reviews, which became Popular here (T31). |
| Tinder (tinder.com) | Swipe cards, the match moment. |
| Partiful (partiful.com), Luma (lu.ma) | Going, Maybe, Can't go; the host's pinned note; a capped list with a waiting line. |
| Doodle (doodle.com) | Time options chosen before the vote. |
| Beli (beliapp.com), Letterboxd (letterboxd.com) | Want to go and Visited as lists; short reviews with tags and quick reactions. |

## Open questions for Nilay (each with a safe default)

| # | Question | Safe default until you answer |
| --- | --- | --- |
| 1 | Widen Brand v2's art rule: Nairobi art for collections and as labelled photo stand-ins, with lamp amber inside art only? (P3 inputs gap 7) | Yes, as drawn; real photos replace art when they exist. |
| 2 | Social numbers: rounded down ("120+") or exact? (gap 4) | Rounded down; a row shows only when it has items. |
| 3 | Which way to decide is the default on a new plan? | Simply decide; Join and pitch is one tap. |
| 4 | Pitches each by group size. | As built: 3 up to 4 people, 2 for 5 to 8, 1 for 9 or more. |
| 5 | Explore: list first with a map card (as drawn), or map first (as approved in v2)? | List first with the map card; the map stays one tap away. |
| 6 | Do people see who voted for what before the vote closes? (T39, row 3.4) | Counts only, no names, until row 3.4 decides. |
| 7 | Can a guest save places without an account? | Yes, on the phone, moved at sign-up. |
| 8 | Weekly streaks (gap 8). | Not drawn; none. |
| 9 | Instagram and TikTok numbers. | Shown as "No data yet" or "Not connected yet", never as a number, until the free route runs. |

## Known limits

- **Not drawn here (other sessions):** decision rules and their simulation (3.4) and Tilly as booking assistant with the booking status screen (3.5). Their entry points are drawn: `why-won`, `vote-ended`, `decided`, `tilly-entry`, `book-tilly`.
- **P0's own review (0.5) is not in the repo** or the inputs file, so Takes were designed from F22, T26 and T31, and no review finding is drawn.
- **The P3 inputs file** (`plan/20-p3-design-inputs.md`) is on `oracle/pdin3`, not yet on `main`; it was read from there.
- **Not designed (next sprint, by the brief):** collections progress, follows (only the alert of T28 is drawn), menu tab, group chat, occasion columns. T39 vote hiding, T40 bill split and T33 WhatsApp card are not drawn ("Square up later" is a row only).
- **Fix round 1 (review pv3-r1, findings 1 to 7) is done; findings 8 to 27 are not fixed**, except where a changed line sat on them: 9 (vote counts now add up: 5 of 6 voted, 5 votes in each place; the match card shows Moto Choma Garden) and 13 (the live-slot line names its source). Then still open: 14 to 27 (8, 10, 11 and 12 were fixed in fix round pr3a-fix1).
- **Plan states drawn after the review (finding 7):** time up with no votes (`vote-none`), second best rejected too (`second-best-no`), nobody has joined yet (`plan-nobody`), call off and undo (`plan-calloff-ask`, `plan-called-off`). Still not drawn: half voted as its own screen (`vote-list` is that state), organiser alone (`plan-solo`). Safe default for anything else: the plan stays open and asks the organiser; nothing is decided or sent without a tap.
- **Shared screens show counts and no names** (`why-won` and the five "It’s on" screens). Friends’ travel limits and food needs never show as a reason. No setting that lets a friend be named is drawn, so no friend is named in a reason. The shared plan page (`plan-join`, `plan-join-2`, `plan-join-friend`) names only who is going; Maybe, Can’t go and not joined are counts, and only the organiser has Nudge. The same holds for the no-account plan page (`no-account-plan`, `no-account-plan-2`), and `home-safe` names only who is home.
- **Fix round 2 (review pv3-r2, majors 1 to 3) is done.** Minors 4 to 9 and low 11 stay open; 10 is tightened only for these three: the new journeys must end on their end screen, `has()` reads the top layer only, and a link sweep covers distances and health facts. The older required journeys still accept their end screen anywhere in the list (tightening them turns three unrelated journeys red).
- **Distances show only after location is allowed** (`today-late`). Everywhere else cards show the area.
- **Food-need states are drawn, not live.** Chips do not toggle; one ticked state (Halal) and one declined state are linked. In the join screens the spend and travel rows open the same three taps.
- **The friend’s journey still uses Amani as the user**, so `plan-join` shows Amani’s own pitch as the friend’s first (finding 11, not fixed).
- **Square up later** opens `square-up-note`, a plain "not drawn yet" note. Where bill split and "who has paid" are designed is still an open question for Nilay. Nothing of T40 is drawn.
- **Fix round pr3a-fix1 (majors 1 to 12 of `.review/pr3a-r1.md`) is done**; minors and lows 13 to 30 are not part of it (the first fix-round bullets above still list their old state). What it leaves for other owners: **row 3.4** (organiser confirm or override after a vote, "runner-up" as a choice, what a late person may do: the late screens give state facts only), **row 3.5** (Tilly's answers, booking status, change, cancel, declined, waitlist: `tilly-not-drawn`, `book-tilly` and `book-entry-note` say "not drawn yet"). **`getting-home` and `home-safe` (T42) sit under row 3.5 in plan/17; row 3.5 may replace them.** The ride links and "share my trip" are stand-ins that open nothing.
- **Plans shows one plan at several times.** "Friday choma night" appears as Tonight (`plan-tonight`) and as Pitching (`plan-join`); they are two moments of the same plan, not two plans.
- **Fix round pr3a-fix2 (majors 1 to 6 of `.review/pr3a-r2.md`) is done.** Still open for other owners: major 7 (organiser confirm or override, row 3.4), major 8 (booking status and Tilly's answers, row 3.5), major 9 (square up, the orchestrator with Nilay's answer). Minors and lows 10 to 15 are not part of it, except the `check.py` gaps the tests needed.
- **Simply decide for a group of 3 is drawn** (`simply-decide-3`, `simply-sent-3`, `decided-pick-3`) with one place (Moto Choma Garden), not the three-option set the group of 6 has.
- **The prototype holds no state across screens.** Me → Privacy always shows the default state (all on), even after a switch was turned off on an earlier screen. The turn-off and turn-on screens show the result of each choice.
- **The sweeps stop at the account boundary** (welcome, sign-up, sign-in): moving between roles is a choice the person makes, not a link inside a plan. The late sweep stops at the tab screens' own time hubs.
- **The "…" menu is drawn only for the organiser of a plan for 6.** Plans of 3, 12 and one, and every friend or guest screen, have none; call off is drawn for the plan of 6 only.
- **Voting rows are facts.** On the open vote the place rows do not open the place page (its "Add to plan" would lead back to pitching).
- **The late states:** `guest-late-*` in the browser and `join-late` in the app give facts only; no "Join and pitch".
- **Guest tabs:** Today, Plans, Activity, Explore and Me all open guest screens, and Appearance returns to the guest's Me. No-account Today shows only the rows that need no account (no "Your plan", no Visited, no Friends lately).
- **"Yes" on the vote screens** is drawn on the first card only; the last vote reaches "It’s on" by the link under the list, as on `vote-list`.
- **Phone only.** No web or Android screens; the guest screens show the phone's browser.
- **Taps are shallow.** Chips, segments and switches show one state; some taps open the nearest screen, not a new state. Text fields do not type.
- **Some back buttons go to a fixed screen**, not to wherever you came from (for example the guest place page goes back to Explore).
- **The logo on `welcome` is a stand-in "p" tile**, not the files in `brand/v2/logo/`, so the prototype stays self-contained.
- **Shots are taken with Inter** (the machine has no SF). On a Mac the phone's own font shows.
- All people, venues, events, prices, numbers and counts are made up. Social numbers are examples.
