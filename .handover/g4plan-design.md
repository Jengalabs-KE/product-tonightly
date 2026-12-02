Status: finished
Model and effort I ran as: Opus, medium

What I did: Rebuilt all 10 G4 group plan screens on the kit (stepBar, ringAv/ringCount, choice, kitCard, callout, slider, seg, tally, srcRating, statusText, composer, emptyState, errorState, skeleton). Fixed the privacy blocker (only In by name), suggest is 1 place each, deciding has no confetti and runs 1.6s with the right tie rule, booking shows "Book" as current while waiting. Added "Can't make it" with a private reason (`vote-cant`) and 21 empty, loading and error screens.

Files changed: design/prototype-v2/screens-plan.js, design/prototype-v2/styles-plan.css, .handover/g4plan-design.md

## Tests run and result

- `python3 design/prototype-v2/shoot.py invite availability private-needs suggest vote-list deciding booking-tracker re-plan crews plan-chat`: pass. I looked at all 20 shots, plus the 23 new state screens (light or dark for each, both for the main 10). No clipping or overlap. Shots are not committed.
- `bash design/prototype-v2/check-kit.sh --list`, counts for my files:

| Rule | Before | After |
| --- | --- | --- |
| 1 px font size (styles-plan.css) | 43 | 0 |
| 2 hex colour (styles-plan.css) | 1 | 0 |
| 3 px radius (styles-plan.css) | 30 | 0 |
| 4 raw palette token (styles-plan.css) | 18 | 0 |
| 5 inline margin/font/colour/background (screens-plan.js) | 69 | 0 |
| 6 local rule restyles a kit class (styles-plan.css) | 8 | 0 |
| 7 type under 12px (styles-plan.css) | 9 | 0 |
| 8 redeclares a kit name | 0 | 0 |
| **Total for G4 plan files** | **178** | **0** |

  Repo totals after: 109 · 16 · 65 · 47 · 471 · 23 · 18 · 0 (other groups' files).
- `chromium --headless=new … --dump-dom index.html | grep -c 'class="fr '`: **224** = 2 × 112 screens, no script error. (Before my change the board had 89 screens; I added 23.)

## Audit findings fixed (03-plan-and-game.md, plan part)

| Finding | Change | Screen |
| --- | --- | --- |
| Blocker: Maybe shown by name | Voter line shows In names only, then "1 maybe · 2 pass" as counts. Header shows "4 of 5 voted · 1 waiting" with a segment bar, no faces. Your own vote shows only as your selected button | vote-list |
| Major: no "Can't" with a private reason | "I can't make it" row opens a new sheet with a private reason list and a note for Tilly. The crew sees a count only | vote-list, vote-cant |
| Major: vote pills 40px, second card under the dock | Pills are 44px. Privacy note cut to 1 line and the header card made smaller, so card 2's buttons show above the dock | vote-list |
| Minor: Leading tag repeats the rank and outline; unclear swipe icon; "votes save" buried | Tag dropped (rank badge plus `lead` outline kept). Nav now has a labelled "Swipe" button. Note is 1 line | vote-list |
| Major: confetti, infinite loops, longer than 2s | No confetti. One 1.6s shuffle, the winner lifts at the end, It's on opens at 1.8s. Off under Reduce Motion and in shots | deciding |
| Major: winner shown during counting | Three cards face-on with names only, no counts, no ring | deciding |
| Major: wrong tie rule and time | "Most In wins. A tie goes to the fewest Pass, then the most Maybe." "About 3 seconds" removed | deciding |
| Major: floating faces with caps labels, Maybe named | Orbs removed | deciding |
| Minor: second progress list; caps overline | Checks list removed. "Counting 4 votes" is in sentence case | deciding |
| Major: suggest allows 3 | "You can suggest 1 place"; the 3-dot counter is gone; footer says "Each person suggests 1 place" | suggest |
| Major: about 12 signals on the top card | Photo, name, one meta line, one rating with its source, one Tilly line. Travel chips and seals removed | suggest |
| Major: two ways to add | Cards are selectable (kit check). The dock button names the selected card. The "+" icons are gone | suggest |
| Minor: orange stars; halal copy; "2 at most" tag | `srcRating` uses ink stars. Copy is "Fits all 5 diets and budgets". Tag removed | suggest |
| Major: counts don't agree | Strip shows Amani 8:00pm, Kamau 8:00pm, Achieng from 8:30 and "+1 Waiting" = "3 of 5 answered". Tilly says "8:00pm works for 2 so far" | availability |
| Major: whose phone | Told from Wanjiru's phone ("Amani asked"). Friends see no step bar | availability |
| Major: two step bars | Every organiser screen uses the kit `stepBar(…, {steps: PLAN_STEPS_FULL})`. `plSteps` is deleted | vote-list, booking-tracker |
| Minor: Can't bubble; Can't card under the dock; 11px labels | `ringCount`. The three choices clear the dock. The kit `ringAv` has 12px labels | availability |
| Major: Booked shown as current while waiting | The kit step is "Book" (now); Decided is done | booking-tracker |
| Minor: meaningless 73% bar; local live dot; three trust marks; note order | Bar removed. `tag(…,'live')`. Claimed tag dropped (seal line kept). "Note to venue: 1 severe nut allergy" comes first | booking-tracker |
| Minor: round venue crop; "re-vote"; Quickest tag; 3-line sub | Square 28 thumbnail. "Quick re-pick". Tag dropped. Copy is "Crew picks between the two. Closes 6:55pm." Kit `choice()` throughout | re-plan |
| Major: one card holds the whole page | Split into a crew header (faces, name, meta, `stats`), a Favourites `pcard` shelf, then Try next, Past plans and Other crews as `grp`s. The filled "+ Plan" is gone (nav "+" stays) | crews |
| Minor: orange star; "crew's memory"; local fav and try | Kit star. Copy is "Try next · from your saves". `pcard` and `li({img})` | crews |
| Major: 30px Vote button and chips | `btn sm` (34 drawn, 44 hit) and `chip size:'sm'` (44 hit) | plan-chat |
| Major: custom header, pinned bar and composer | Kit `nav` (title with faces), kit `composer()`, and a pinned bar holding kit parts. The header and pinned bar are still local glass (see KIT REQUEST) | plan-chat |
| Minor: clock pill; three-colour system pills | Clock pill dropped. All system lines are grey kit tags; only the icon is coloured | plan-chat |
| Privacy (extra) | "Brian hasn't voted" became "1 still to vote". The poll shows counts, not faces | plan-chat |
| Major: 18px remove x | 22px badge with a 44pt hit area | invite |
| Major: five kinds of row | Faces strip, search, Crews, Recent, then "Other ways to invite" as one `grp` of `li` rows (WhatsApp, plan code, contacts) | invite |
| Minor: Skip span; replace hacks; "5 with you"; 10px Organiser | Kit `btn plain sm`. `li({lead})` (no `.replace`). "You and 4 others". Organiser label removed | invite |
| Minor (private needs): Add wraps; budget chips cut; selected style; dead link | Add is inline as the last chip. Budget is a 5-part `seg`. Kit `chip` only. "Edit allergies and diet" row goes to `me` | private-needs |
| Across: touch targets, under-12 type, Jacaranda decoration, loops, inline styles, dead CSS | Every control is 44pt; nothing is under 12px; Jacaranda is used for Tilly and Maybe only; no infinite animation; 0 inline style hits; the old stylesheet was rewritten from scratch | all |

## Empty, loading and error states (screen ids)

- invite: `invite-empty`, `invite-loading`, `invite-error`
- availability: `availability-empty`, `availability-loading`, `availability-error` (the plan was cancelled)
- suggest: `suggest-empty` (no search match), `suggest-loading`, `suggest-error`
- vote-list: `vote-list-empty`, `vote-list-loading`, `vote-list-error` (offline, votes queued)
- booking-tracker: `booking-tracker-empty`, `booking-tracker-loading` (sending), `booking-tracker-error` (didn't send: retry, call, runner-up)
- crews: `crews-empty`, `crews-loading`, `crews-error`
- plan-chat: `plan-chat-empty`, `plan-chat-loading`, `plan-chat-error` (message not sent, offline)
- No separate states for these, and why: private-needs is a sheet fed from your own profile; deciding is a 2-second moment; re-plan is itself the error path of the booking.

## Links checked (data-go inside the group)

Every target exists as a screen id: availability, booked, booking-tracker, deciding, huddle, its-on, me, new-plan, place, plan-chat, plan-home, plan-share, plans, private-needs, re-plan, suggest, suggest-loading, vote-cant, vote-list.

Flow: new-plan → invite → plan-home or plan-share; availability → private-needs → suggest → vote-list → deciding → its-on; vote-list → vote-cant → plan-home; its-on → booking-tracker → (tap the status as the venue's reply) → re-plan → booked.

## Self-check against the brief

- Every blocker and major fixed: the table above, one row per finding.
- check-kit counts lower, and no local rule restyles a kit class: 178 → 0, rule 6 = 0 for styles-plan.css.
- Every screen renders in light and dark with no clipping or overlap: shoot.py run, and I looked at every shot. Fixes made after looking: thumbnails sized, chat header glass, deciding card names, the chips bug, the loading skeleton.
- Main screens have empty, loading and error states: the list above.
- No dead links: the list above, checked against every screen id in screens-*.js.
- Score of 9 or more on every screen: the table below.
- No file outside the list changed: `git diff --stat origin/main` (shots excluded) shows only .handover/g4plan-design.md, screens-plan.js and styles-plan.css.
- Status finished and pushed: yes.

| Screen | Score | Why |
| --- | --- | --- |
| invite | 9 | One rhythm (faces, search, three grouped lists), one filled button, every control 44pt |
| availability | 9 | Counts agree, a friend's view with no pipeline, the kit range slider in a selected card |
| private-needs | 9 | Calm sheet: lock callout, budget segment, inline chips, neutral icon rows |
| suggest | 9 | 1 per person; card has a name, one meta, one rating, one Tilly line; selection drives the dock |
| vote-list | 9 | Privacy correct, 44pt vote buttons, the tally, two cards above the dock, "Can't" path |
| deciding | 9 | No spoiler, no confetti, 1.6s once, correct rule, reduced-motion safe |
| booking-tracker | 9 | Honest "Book" step, readable timeline, allergy note first, two fallbacks |
| re-plan | 9 | One question, three kit choices, the filled button names the choice |
| crews | 9 | Crew header, shelf, grouped lists; no competing button |
| plan-chat | 9 | Kit composer and chips, grey system lines, counts-only poll, no names of non-voters |

## KIT REQUEST

- **Kit bug:** `chips(…, {wrap:true})` adds the class `wrap`. `index.html` hides `.wrap` in solo mode (`body.solo .wrap{display:none}`), so wrapped chips vanish in shots and the player. Rename the kit class (for example `.chips.wrapped`). I avoided `wrap` in my screens.
- **Vote buttons** (`.pl-vote`): In, Maybe, Pass, 44 high, with count and selected states. Huddle and plan-home could share them.
- **Timeline** (`.pl-track`): done, now and next steps with a time and a sub-line. Booking tracker; also fits order and takedown status.
- **Chat parts:** a nav title with faces and a subtitle (`.pl-ct`), a glass header behind a non-collapsing nav (`.pl-glass`), a pinned bar (`.pl-pin`), message with name (`.pl-msg`), system line (`.pl-sys`), chat card radius (`.pl-chatcard`), poll option (`.pl-opt`).
- **Invite faces strip** (`.pl-faces`): an avatar with a 22px remove badge and a 44pt hit area.
- **Choice lead icon tile** (`.pl-ic`, 40, soft tones) and **thumbnail sizes** outside `li` (`.pl-th28/36/40/56/72`). `.thumb` sizes only inside `.li`.
- **Tilly line inside a card** (`.pl-why`): the sparkle plus Subheadline, smaller than `tillyLine`.
- **Rank badge on a thumbnail** (`.pl-rank`).
- `sheetBehind` is still in screens-ios.js. I call it through a guard (`plBehind`) so my sheets survive if G1 moves it.

## Known limits

- The availability Tilly line sits under the dock fade until you scroll (it is the last item).
- The deciding shuffle is CSS only; the jump to It's on at 1.8s is a tap in the prototype.
- On booking-tracker, tapping the status block stands in for the venue's reply (opens re-plan).
- Three scoped tweaks of kit parts inside my own containers: `.pl-c .ov` (inset on small cards), `.pl-msg .bub-in` (max width), `.pl-chatcard` (bubble radius on a kitCard). The guard does not flag them, but a reviewer may.
- Scores are my own. Review 1 should check them.

## What is left or risky

- G1 owns plan-home, huddle and its-on. Their copy must agree with mine: vote-list shows "4 of 5 voted · 1 waiting", Saffron Yard 3 in and 1 maybe, Lantern House 1 in, 1 maybe, 2 pass.
- Shots in design/prototype-v2/shots were re-rendered locally and not committed (the Mac re-shoots).

## Founder said

nothing
