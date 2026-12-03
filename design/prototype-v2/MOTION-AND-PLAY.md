# Motion and play

2 Dec 2026. Decision 43. Nilay asked for a feed that gets people hooked: "gamified, smooth animation, dopamine hits everywhere". This spec says how Plansy rewards people, where each reward shows, how it moves, and what we never do.

- Screens: `screens-game.js` (gallery group "Play and rewards"), styles in `styles-game.css`. Shots: `shots/<id>-light.png` and `-dark.png`.
- Live motion board: open `motion.html` in a browser. Every motion runs on a loop; tap a stage to replay it; "Reduce Motion" shows the calm version.

## The one rule

Every reward pulls people toward the two things that make Plansy worth it: **going out with friends** and **writing Takes**. We reward the night out and the Take, never time spent scrolling, never a star rating, never money.

## The reward loop

| Step | What it is in Plansy | Where |
| --- | --- | --- |
| **Trigger** | Outside: the crew's WhatsApp link, one push a day at most (the 5pm drop if you turned it on, or a plan update). Inside: the Today feed is different every visit ("3 new from friends", "12 friends out tonight", the wrapped drop, a friend's streak). | Today, Activity, push |
| **Action** | One tap: react to a Take, open the drop, say In, start a plan, post a Take. Each is 1 or 2 taps (Simple mode, decision 36). | Today, plans, Take |
| **Variable reward** | Social: who reacted and how many ("Wanjiru and 11 others found this yummy"), who's out, who joined. Hunt: what the drop is today, what's new from friends. Self: a Stamp you didn't expect, XP, a challenge ticking over, passing someone on the crew board. | Reactions, drop, Stamps, board |
| **Investment** | A Take (it helps friends and earns "Found it"), a saved place, a streak the crew shares, a level in your area, Stamps on your profile. Each makes the next visit better: Tilly knows you better, friends see more of you. | Profile, crew, level |

## The mechanics

| Mechanic | What the person sees | What earns it | Where it shows | Screen id |
| --- | --- | --- | --- | --- |
| **Crew streak** | Flame and "3 Fridays in a row", week dots, best streak, next crew milestone | A week counts when 3 or more of the crew go out together through Plansy (booked, or "we went"). Any day of the week. 1 free pause a month. | Streak screen, crew card on Plans, a friend's streak inline on Today | `streak`, `feed-live` |
| **Stamps** | A full-screen moment: the Stamp drops in, shine, "+120 XP", the 3 places that earned it, progress to the next Stamp, who else has it | Places you went (Visited or Booked with Plansy) and Takes. Rules in `docs/product/06` (Local, First to review, Trusted Taster stay as they are). | Shown the next time the app opens, then on the profile | `stamp-earned`, `profile` |
| **Monthly city challenges** | "3 new rooftops", "First brunch in Karen", "3 cuisines you've never had", progress rings and bars, who joined | Confirmed visits and Takes. A Take counts whatever its rating. | Challenges screen; one card inline on Today | `challenges`, `feed-live` |
| **Crew board** | This month in your crew: a podium of the top 3 on one card, everyone else under "Also out this month" (A to Z, no rank, no XP), the crew's total nights out, "50 XP to 1st place". An up arrow shows only on your own place, and only when you moved up. | XP (below) | Crew board, from the streak screen | `crew-board` |
| **Tonight's drop** | Before 5pm a wrapped card on Today with one line: "Opens at 5pm · in 1h 12m" (`drop-wrapped`). At 5pm, tap to unwrap: one surprise pick for you, why Tilly picked it, which challenge it counts for. Drop streak ("6 days in a row"). On a day nothing passes the hours check there is no drop, and the streak is safe (`drop-empty`). | Opening it. Going counts toward challenges like any visit. | Today card, drop screen | `drop`, `drop-wrapped`, `feed-live` |
| **Reactions** | Yummy (heart), Helpful, "Found it" (Thanks to you, I found this), as the kit's reaction chips, with a burst on tap and a count tick; "You, Wanjiru and 11 others found this yummy"; "This Take helped 2 people pick Kanzi". At rest there are no particles. | Other people's taps | Take page, Take cards on Today | `reactions`, `feed-live` |
| **Live feed** | "3 new from friends" pill, "12 friends out tonight" with a Live tag (by area, never an exact spot), the wrapped drop, a friend's streak with cheers, a challenge card, "New" on fresh Takes. One card style; colour only in small marks. The flame count sits in the nav; the level lives on Me. | Real activity | Today | `feed-live` |
| **Level in your area** | "Westlands Regular", level 7 in an XP ring (1,240 of 1,500 XP to level 8), the ladder by band name only (Newcomer to Local legend), last 7 days with no bar on zero days, how you earn, what Insider gives | XP | Me | `level` |
| **Celebrations** | "Everyone's in." with confetti, "It's on.", "You're booked." | The plan coming together | Plan, It's on, Booked | `its-on`, `booked` |

### XP

| Action | XP | Limit |
| --- | --- | --- |
| Go out with friends (booked through Plansy, or "we went") | +100 | Once per night |
| Start a plan that ends in a night out | +80 | Counts when booked |
| Write a Take | +60, +40 with a photo, double when Visited or Booked | 5 Takes a day (the review rate limit in `06`); 1 per place per 30 days |
| First Take on a place | +50 | |
| A place new to you | +30 | |
| Helpful from others | +5 each | 50 a week |

No XP for a star rating, for buying anything, for opening the app, or for time spent scrolling. Levels are per area; a new city starts fresh.

Levels: Newcomer (1–2), Explorer (3–5), Regular (6–8), Insider (9–11), Local legend (12+). Rewards are a ring on your photo, an "Insider" label on your Takes in that area (a label, not a ranking boost), and an early look at new places. Never a discount, never paid.

## Motion specs

Tokens from `tokens.css`: `--dur-instant` 100, `--dur-fast` 200, `--dur-base` 300, `--dur-slow` 450, `--dur-celebrate` 700 ms; `--ease-standard`, `--ease-enter` (gentle, no overshoot), `--ease-exit`, `--ease-bounce` (small overshoot, the "pop").

| # | Motion | Fires when | Duration | Easing | Reduce Motion |
| --- | --- | --- | --- | --- | --- |
| 1 | Reaction burst | Tap a reaction | 450 ms icon pop, 520 ms particles, 300 ms count roll | bounce; enter | Icon fills, count fades. No particles. |
| 2 | "Everyone's in." | The last person says In | 700 ms title, avatars 60 ms stagger, confetti 1.6–2.3 s | bounce | Fade in. No confetti. |
| 3 | Vote swipe and stamp | In, Maybe or Pass in the full Huddle | 300 ms to threshold, 250 ms fly-off, 300 ms next card | bounce (stamp); exit (fly-off) | Stamp fades in; cards cross-fade. |
| 4 | Stamp earned | A Stamp unlocks (shown on next open) | 700 ms drop, 900 ms shine once, 450 ms ring | bounce; standard | Fade in at full size. |
| 5 | Streak flame grows | The week counts | 500 ms grow, 300 ms number roll, 200 ms dot fill | bounce | Number fades. Flame still. |
| 6 | Live count tick | A count changes while you look | 300 ms roll, 300 ms avatar slide | bounce; enter | Fade. |
| 7 | Tonight's drop reveal | You tap the wrapped card (5pm or later) | 300 ms wiggle, 600 ms flip, 450 ms content rise | standard; bounce | Cross-fade 250 ms. |
| 8 | Pull to refresh | Pull down on Today, Activity, a plan | Tracks the finger; 200 ms tick at threshold; 300 ms settle | enter | List still; mark fades. |
| 9 | Skeleton to content | A load passes 300 ms | Shimmer 1.3 s loop; content 300 ms, 40 ms stagger | linear; enter | No shimmer; fade in. |
| 10 | Tab icon bounce | Tap a tab | 300 ms icon, 300 ms indicator | bounce; enter | Colour change only. |
| 11 | Booking pass slides up | The venue confirms | 450 ms slide, 300 ms tick | enter (never bounce) | Fade. |
| 12 | XP ring fill | A Take posts or a night counts | 900 ms fill, 600 ms "+XP" chip | standard; enter | Jumps to the new value with a fade. |
| 13 | "3 new from friends" pill | New friend activity while scrolled down | 450 ms in, 200 ms out | bounce; exit | Fade in place. |
| 14 | Rank up on the crew board | You open the board after passing someone (top 3 only) | 450 ms podium swap, 200 ms your up arrow | enter | Faces cross-fade. |

Rules for motion:

- **Pop for joy, gentle for everything else.** Bounce only on votes, reactions, Stamps, streaks, the drop and "Everyone's in." Sheets and navigation use the native gentle spring.
- **Money and booking never bounce** (Brand v2). The booking pass slides in gently; Square up has no celebration.
- **Run once, on the trigger.** No decoration loops forever: the flame flickers twice when the streak screen opens, the Stamp shines once, confetti falls once and clears, the drop wiggles twice. Shots and Reduce Motion show the rest state.
- **No glows.** No coloured halos or shadows on rings, pills, Stamps or the flame (KIT.md, Elevation).
- **Colours.** Confetti and bursts use Cobalt, green and amber. Jacaranda stays for Tilly and Maybe.
- **Confetti twice only:** "Everyone's in." and a new Stamp. Brand v2 calls for calm; confetti everywhere would cheapen both moments.
- **One celebration at a time.** If a booking also earns a Stamp, the Stamp waits for the next app open.
- **The feed never moves under your thumb.** New items wait behind the pill.
- **Reduce Motion** (iOS, Android "Remove animations", the browser setting) swaps every movement for a fade of 100 to 250 ms. Nothing is lost: counts, Stamps and states are the same.

## Haptics

| Moment | iOS | Android |
| --- | --- | --- |
| Reaction tap | `UIImpactFeedbackGenerator(.light)` | `CLOCK_TICK` |
| "Everyone's in.", "It's on.", booked | `UINotificationFeedbackGenerator .success` | `CONFIRM` |
| Vote passes the swipe threshold | `impact(.medium)`, then `selectionChanged` on the stamp | `GESTURE_THRESHOLD_ACTIVATE` |
| Stamp earned | `.success`, then `impact(.soft)` as it lands | `CONFIRM` |
| Streak grows | `impact(.rigid)` | `CONFIRM` |
| Drop flip | `impact(.medium)` at the half-turn, `impact(.light)` on landing | `CONTEXT_CLICK` |
| Pull-to-refresh threshold | `impact(.light)` | `GESTURE_THRESHOLD_ACTIVATE` |
| Tab change | `selectionChanged` | `CLOCK_TICK` |
| XP fill ends | `impact(.soft)`; level-up `.success` | `CLOCK_TICK` |
| Rank up | `impact(.light)` | `CLOCK_TICK` |
| Live counts, new-from-friends pill, skeletons | None | None |

Passive updates never buzz. Haptics follow the system setting (iOS System Haptics off, Android touch feedback off) and an in-app switch in Settings.

## Guardrails (these stay)

| Guardrail | How the play features keep it |
| --- | --- |
| **Push limits (#11):** alerts and ideas 1 a day, 5 a week; plan updates up to 3 a day | The 5pm drop alert is off by default and uses the day's 1 alert when on. The streak reminder is 1 at most (Thursday 12pm), only if nothing is planned, and uses the same allowance. Stamps, challenges, ranks and reactions never push; they wait in the app and in Activity. |
| **Quiet hours (#13)** | Nothing in this spec pushes in quiet hours. A Stamp earned at 1am shows when the app next opens. |
| **Real counts only (#42, `19`)** | Every number is a real count: reactions, "12 friends out", "4,812 joined", "held by 4%", "top 8% in Westlands". No fake scarcity, no "only 2 left", no countdowns to nothing. The drop countdown is to a real daily drop; the drop is a real place with hours checked that day. |
| **Nothing paid (#40) and no money mechanics** | No loot boxes, no paid streak repairs, no buying XP, Stamps or levels, no paying to win the board. Rewards are Stamps, flair, labels and early looks, never discounts or cash. Venues can't sponsor a challenge, a drop or a Take. |
| **Honest reviews (`06`)** | XP and challenges count a Take whatever its rating. 5 Takes a day and 1 per place per 30 days still apply. Reactions feed the author's trust score, never the place's rating. |
| **Kenya Data Protection Act 2019 and privacy settings** | "Friends out tonight" shows only friends who share their nights out with you, by area, never an exact spot. The crew board shows only what each person already shares with that crew; anyone can leave the board and stay in the crew. Location is never needed for a Stamp: "Booked with Plansy" also counts. |
| **No shame** | No "You broke your streak", no red, no "Brian is last". A missed week starts a new streak; the pause is free; nobody is told they dropped a rank. |
| **Healthy use** | We reward going out, not screen time. No infinite rewards for scrolling, no XP for opening the app, one drop a day. North star stays "nights out confirmed" (`13`). |

## What to measure

Against `docs/product/13-metrics.md`: week 1 retention (35%), month 1 (25%), Takes per active user, Helpful reactions per review (1.5), nights out confirmed per month. Add: share of crews with an active streak, drop open rate and drop-to-visit rate, challenge joins and completions, push turn-off rate per type (keep under 2%). If push turn-offs or "Not for me" on drops rise, we pull back, not push harder.

## States on the board

Each main play screen has an empty, a loading and an error state (the kit's `emptyState`, `skeleton` and `errorState`), so no flow ends on a blank screen:

| Screen | Empty | Loading | Error |
| --- | --- | --- | --- |
| Crew streak | `streak-empty`: no streak yet, plan something this week | `streak-loading` | `streak-error`: your flame is safe |
| Challenges | `challenges-empty`: new ones on the 1st | `challenges-loading` | `challenges-error`: progress is saved |
| Crew board | `crew-board-empty`: a fresh month, nobody has XP yet | `crew-board-loading` | `crew-board-error` |
| Tonight's drop | `drop-empty`: no drop tonight (nothing passed the hours check), streak safe | `drop-loading` | `drop-error`: stays wrapped till midnight |
| Today feed | `feed-live-empty`: quiet tonight, invite your crew | `feed-live-loading` | `feed-live-error`: showing what was saved |
| Level | `level-empty`: new to Kilimani, levels are per area | `level-loading` | `level-error`: your XP is saved |

Stamp earned is a moment, not a page, so it has no states. Before 5pm the drop shows `drop-wrapped`.

## Not built yet

- Motion is prototyped in the browser only (Web Animations API). The app build uses native springs (SwiftUI `.spring`, Compose `spring()`) matched to these durations.
- Sound is out of scope.
- Crew board and challenges need data rules in `docs/product/05` and `18` before the build (what counts, when it resets, how a removed Take takes its XP back).
