Round: 1
Findings: 16
Blockers: 1
Majors: 3
1. [blocker] design/prototype-v2/screens-night.js:26 (night) The night card cannot scroll. Its `.main` carries the kit class `layer`, and `.layer{position:relative}` (styles.css:517) beats `.main{position:absolute;inset:0}` (styles.css:99), so `.main` grows to 1,780 px inside an 852 px frame with `overflow:hidden`. Everything under the "You" row is cut off and cannot be reached in the board, in solo view or by mouse wheel: the Achieng row, Getting there (parking, way in, call), Later (ride home, the Home safe check switch) and After (Square up, Share plan). This is the only way into home-safe and square-up from the night. Every audit fix on this card's lower half is invisible. Fix: drop `layer` from this `.main` (keep the ambient behind it with a local `.n-layer{z-index:1}` that does not change position), or ask the kit to make `.main.layer` keep `position:absolute`. Then shoot a scrolled view and look at it.
2. [major] design/prototype-v2/screens-night.js:455 (notif-settings) The push cap can be got round in normal use. "Friends' Takes and visits · One summary a day, 7pm" is on by default and sits outside the "5 a week" card, so a user gets up to 7 more pushes a week, and 2 a day with "Ideas for tonight". Decision 11 caps alerts and ideas at 1 a day and 5 a week; docs/product/18 says "all types". Fix: put the friends summary under the shared cap ("Counts toward your 5 a week"), or make it in-app only (no push), and say so in the footer.
3. [major] design/prototype-v2/screens-night.js:102,108 (running-late) Tilly tells the venue something false. The sheet and the WhatsApp message to Saffron Yard say "The others are on time", but the night card one tap before shows Brian 20 min late (Tilly already told the venue) and Kamau 12 min out in slow traffic. The screen's key line is wrong, so it scores 8.5. Fix: "Brian is about 20 min late too; the others are on their way", or say only what is true of the user ("Amani is running 20 min late").
4. [major] design/prototype-v2/screens-night.js:306,403,138,84,174,320,367 (party-guest-done, report-sent, home-safe-done, night-empty, take-voice-error, party-guest-error, submit-event-error) The state and flow-end screens score 7.5 to 8.5. Seven of them are the same template: a grey icon disc, centred title, centred body, then empty space. That is the "same card everywhere, everything centred" pattern the push wants gone. The worst is party-guest-done (7.5): the guest's big moment is a grey tick on white, with no cover, no date and no host, and it says "You're going" while Amani still has to approve. Fix: give the success ends their own identity. party-guest-done shows the party cover, title, date and "Request sent · Amani approves guests" (as Apple Invites and Partiful do). home-safe-done keeps the ambient warmth and the crew faces. report-sent shows what was reported (the place card and "Wrong hours: 12pm–1am") and one SLA, not both. Keep the plain template only for the error states, and lift those with the context row the take-voice-error screen already has.
5. [minor] design/prototype-v2/screens-night.js:116 (home-safe) Same `.main.layer` problem as finding 1. It fits today (788 of 852 px), but with larger text or one more crew member the 999 footnote and the last row are cut off with no way to scroll. Fix: same as finding 1.
6. [minor] party-host, party-guest (light, scrolled) When the page scrolls under the glass nav, the status bar and glass buttons stay white "on photo", so the time is white on white (see party-host and party-guest scrolled in light mode). This is a kit gap: `.sbar.on-photo` and `.gb.on-photo` do not flip under `.scrolled`. Fix: KIT REQUEST (flip on-photo status bar and glass buttons to ink when `.scrolled`); note it in the hand-over.
7. [minor] design/prototype-v2/screens-night.js:51,490 (night, whatsapp) The times disagree. The night card is at 7:48, but the dock says "Tilly reminds you at 7:35pm if you haven't left" (already past) and the "You" row says "Leave by 7:51pm". The WhatsApp reminder says "Leave by 7:35pm". Fix: one leave-by time (7:51pm) everywhere; the dock note becomes "Tilly nudges you at 7:51pm if you haven't left."
8. [minor] design/prototype-v2/screens-night.js:234,306 (party-host, party-guest-done) The approval story contradicts itself. Nia is "asking to come" under Needs you, yet Wanjiru's Going row says "Plus Nia". The guest's end screen says "You're going" and offers "Add to calendar" while approval is on. Fix: Wanjiru's sub "Plus-one asked: Nia"; guest title "Request sent".
9. [minor] screens-night.js (party-host, night, party-guest-done, party-host-empty) Many taps go nowhere, against "completed fully in the prototype": Review (2 asking to come), See all 18 going, 5 maybe, 3 can't go, Food needs, Song requests, Book a ride home, Call Saffron Yard, Directions, Message guests, Share the invite, Add to calendar, Chip in. The hand-over's "no dead links" check covers only `go` targets that exist, not chevrons and buttons with no target. Fix: at least wire Review to a requests sheet and See all going to a guest list; give the rest a `go` to the nearest real screen or drop the chevron.
10. [minor] design/prototype-v2/screens-night.js:152 (take-voice) "Tap a star, or slide for halves" promises half stars that the control cannot show (the kit's `starInput` draws whole stars). Fix: drop "or slide for halves" until the kit adds halves (already a KIT REQUEST).
11. [minor] design/prototype-v2/screens-night.js:468 (notif-settings) Quiet hours end at 8am; docs/product/18 says 11pm to 9am. Fix: 9am, or update the doc with Nilay's say.
12. [minor] .handover/g5night-design.md The hand-over says the scrolled views of night (scroll=2000) were checked with "no clipping and no overlap". The night screen cannot scroll (finding 1), so that shot equals the first view and the claim is wrong. The round was otherwise earned: tests are pasted, the self-check follows the brief item by item, known limits are listed. Fix: in the next round, check that a scrolled shot differs from the first view.
13. [low] design/prototype-v2/screens-night.js:403 (report-sent) The text mixes both service times ("safety reports within 2 hours; listing fixes take up to 48 hours") for a "Wrong hours" report, and "sent 6:43pm" sits under a 6:42 status bar. Fix: say the 48-hour line only; match the time.
14. [low] design/prototype-v2/screens-night.js:105 (running-late) The "Your crew" title starts about 6 px right of the "Saffron Yard" title above it, because the avatar stack is wider than the 44 px image. Fix: fix the lead slot width so both titles share one column.
15. [low] design/prototype-v2/screens-night.js:186 (party-new) The "Name" field label is bold ink, while every other block in the form has a muted group head (Type, Details, Where). Fix: use a group head "Name" above the field, or put Name inside the Details group.
16. [low] take-voice, party-new The place card on take-voice starts 8 px under the nav (the audit asked for 16 px more room), and party-new's Chip-in sub wraps as "target KSh / 25,000" next to its value. Fix: add top space; shorten the sub to "Cake and drinks · goal 25,000".
Tests: pass   (shoot.py rendered all 25 G5 screens, 50 shots, light and dark; the board rendered 206 frames with no script error)
Verdict: fix needed

## Scores

Main screens (the 12 in the brief):

| Screen | Score | Why |
| --- | --- | --- |
| night | 7 | The first view is strong (photo hero, three-fact pass, live crew with badges), but 60% of the card cannot be reached (finding 1) and the leave-by times disagree |
| running-late | 8.5 | Clean single question, kit tiles and one button, but its key line and the message to the venue are false (finding 3) |
| home-safe | 9 | Call 999 and Share my trip in the first view, a calm grouped crew list, one big tap; light warmth now shows |
| take-voice | 9 | One kit star input, an honest "Booked with Plansy" label, a real play state and Tilly's draft; only the halves hint is off |
| party-new | 9 | Opens on a cover with three suggestions; clear grouped iOS form; stepper and approval split. Name label style is the one wobble |
| party-host | 9 | One count line and tally, the action queue first, a clean chip-in card, only Going by name |
| party-guest | 9 | Strong people hero, kit fields and +254 field, one coloured RSVP tile, address privacy said once |
| submit-event | 9 | "Please check · 2" first, the kit step bar, no model jargon, clear organiser switch |
| report | 9 | Subject set by the entry point, safety first with its own 999 path, iOS checkmarks |
| privacy | 9 | Plain words, icons in every group, no internal codes, DPA rights and the ODPC |
| notif-settings | 8 | Good order and a fine cap card with Focus-style quiet hours, but the friends' daily summary gets round the cap (finding 2) |
| whatsapp | 9 | A believable WhatsApp mock in both themes; AI disclosure in Tilly's first message; nothing clipped |

State and flow-end screens added in this round:

| Screen | Score | Why |
| --- | --- | --- |
| night-loading | 9 | Real skeleton of the hero, pass and rows; actions disabled, not faded |
| night-error | 9 | The saved pass stays usable offline; SMS fallback said once |
| night-empty | 8.5 | Useful real suggestion and next plan, but the generic centred template |
| home-safe-done | 8.5 | Right flow (the Take waits until morning), but a grey tick on a blank page for an emotional moment |
| take-voice-error | 8.5 | Clear way on (record again or type), but mostly empty space |
| party-host-empty | 9 | Hero kept, the link and chip-in shown, one action |
| party-guest-code | 9 | Matches the onboarding code screen, number shown in full, change number |
| party-guest-done | 7.5 | Grey tick on white, no party identity, and "You're going" before approval (findings 4, 8) |
| party-guest-error | 8.5 | Honest and clear, with WhatsApp as the way on; generic body |
| submit-event-loading | 9 | Step bar on "Read · Now", row skeletons, the send button disabled |
| submit-event-error | 8.5 | Clear cause and two ways on; generic template |
| report-safety | 9 | 999 first in a danger card, then the reasons and a private note |
| report-sent | 8 | Generic tick; does not show what was reported; mixed service times |

## Audit 04 blockers and majors (0 blockers, 17 majors)

All 17 are fixed in the code and visible in the shots, with one catch: the night card's three fixes (actions said once, booking strip, "9 min by car" in the hero) are in place, but the lower half they tidied cannot be reached (finding 1).

| Audit major | Status |
| --- | --- |
| night: actions repeated | Fixed in code; lower half unreachable (finding 1) |
| night: booking strip runs together | Fixed (kit `stats()` in a card) |
| running-late: local choice tiles | Fixed (kit `tiles()`) |
| home-safe: Call 999 hidden | Fixed (first view) |
| take-voice: two composers disagree | Fixed on this side (kit `starInput`, "Your Take"); G2's `take` still to match |
| take-voice: "counts double" | Fixed ("Booked with Plansy") |
| party-new: no cover | Fixed |
| party-new: no structure | Fixed |
| party-host: top blocks compete | Fixed |
| party-guest: second field style | Fixed (kit `field()`) |
| party-guest: masked phone | Fixed (kit `phoneField()`, +254) |
| submit-event: lines that need the user buried | Fixed |
| submit-event: second step bar | Fixed (kit `stepBar`) |
| report: subject and segmented control | Fixed |
| report: safety buried | Fixed (first group, own 999 path) |
| privacy: internal codes | Fixed |
| notif-settings: quiet hours crowded | Fixed |

## Other checks

- Scope: only `screens-night.js`, `styles-night.css` and the hand-over changed against main. No kit, gallery or other group file touched.
- Kit guard (`check-kit.sh --list`): 0 hits in either G5 file on all 8 rules. No local copies of kit parts found by reading; local n- classes are layout one-offs and the KIT REQUEST items.
- 44pt targets: small chips (30 to 32) and sm buttons (34) are kit sizes with a 44pt hit area per KIT.md; nothing below 12 px outside the WhatsApp mock.
- Product rules: only Going is named on shared screens ("18 going, including Wanjiru and Kamau"); Maybe, Can't and No reply are counts. Jacaranda appears only on Tilly's draft label and the Maybe tally segment. One filled button per screen. Buzz uses real counts. Push caps: see finding 2.
- Anti AI slop: no emoji icons, no glows or generic gradients on the main screens. The repeat of one centred empty-state template is finding 4.
- Earned check (decision 144 (6)): the design brief is not in the repo, so "Done when" could not be read directly. The hand-over pastes the shoot and guard output and has a self-check with known limits. One pasted claim is wrong (finding 12).
- KIT notes for the Mac (not counted against G5): `.layer` breaks every `.main.layer` screen on the board (night and home-safe here; other groups use `.main.layer` too, and board frames at 927, 1019 and 1780 px do not scroll); on-photo status bar and glass buttons do not flip on scroll (finding 6).
