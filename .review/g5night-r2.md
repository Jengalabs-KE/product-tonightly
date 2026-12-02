Round: 2
Findings: 19
Blockers: 0
Majors: 3
1. [major] design/prototype-v2/screens-night.js:402-425 (report-safety → report-sent) A safety report ends on the listing-fix confirmation. "Send to our safety team" goes to `report-sent`, which says "Most listing fixes take up to 48 hours" and shows "What you reported: Wrong hours · 12pm – 1am". Someone who reports drink spiking is told the wrong thing, with the wrong time (the sheet before promised "a person reads it within 2 hours"). Fix: a safety end of its own (`report-safety-sent`, or a parameter on `reportSheet`): "A person on our safety team reads it within 2 hours, day or night", "What you reported: Someone made me feel unsafe", "We never tell the venue who reported", and the 999 line once more.
2. [major] night-empty (screens-night.js:80-89) Scores 8. In light mode, `.n-amb-soft` (a dark photo at 12% opacity) turns the page into a muddy grey wash with a pale blob in the lower half: the "generic glow" the push wants gone. It is still the centred grey-disc template. The one useful fact (Kanzi Rooftop has a free table for 4 at 8:30pm, 3 friends free) is buried in body text, with no photo and nothing to tap. The bottom half is empty. Fix: drop the ambient in light mode, or use a real warm tint. Lead with a left-aligned heading (as `home-safe-done` does), then a photo card for Kanzi Rooftop ("Free table for 4 · 8:30pm · 3 friends free") whose action starts a plan there, then "Your next plan".
3. [major] party-new (screens-night.js:197) Scores 8.5. The Name block breaks the form. Its label is bold ink at the page edge, while every other block has a muted, indented group head. The kit field's grey fill sits on the grey grouped page, so the form's only text field looks disabled next to the white cells below. The Chip-in sub also still wraps as "target KSh / 25,000" next to its value (round 1, finding 16). Fix: make Name the first row of the Details group, as an inline text row on a white cell with the placeholder "Name your party". Or give it a group head and a field on the surface colour; if the kit cannot do that, list it under KIT REQUEST. Shorten the Chip-in sub to "Cake and drinks · goal 25,000".
4. [minor] screens-night.js:51 (night), :510 (whatsapp) The times still disagree (round 1, finding 7). At 7:48 the dock says "Tilly reminds you at 7:35pm if you haven't left", which is already past. The You row says "Leave by 7:51pm", and the WhatsApp reminder says "Leave by 7:35pm". Fix: one leave-by time everywhere; the dock note becomes "Tilly nudges you at 7:51pm if you haven't left."
5. [minor] night, party-host, party-guest (light, scrolled) The status bar and glass buttons stay white on photo when the page scrolls under the glass nav, so the time is white on white (round 1, finding 6; kit gap). Fix: KIT REQUEST already filed by fix1; keep it in the hand-over until the kit flips `.sbar.on-photo` and `.gb.on-photo` under `.scrolled`.
6. [minor] screens-night.js:386-400 (report) When the sheet scrolls, the content slides under the "Report a problem" title with no background, so "Is someone at risk?" collides with the title. Fix: give the sheet head a surface background on scroll, as `nNav` does for page navs (or a KIT REQUEST for sheetHead).
7. [minor] screens-night.js:339-361 (submit-event, scrolled) The "Source: your forward…" footer sits about 8 px above the "I'm the organiser" group, with no group gap. Fix: give the organiser switch its own group head ("You"), or the standard group spacing.
8. [minor] screens-night.js (party-host, party-host-empty, party-guest-error, party-guest-done, night, submit-event-error, home-safe) Many taps still go nowhere (round 1, finding 9). These include the filled button on three screens: "Message guests" (party-host), "Share the invite" (party-host-empty) and "Message Amani on WhatsApp" (party-guest-error). Also dead: Review, See all 18 going, 5 maybe, 3 can't go, Food needs, Song requests, Copy invite link, Nudge, Chip in KSh 1,000, Get Plansy, Directions, Book a ride home, Call Saffron Yard, "Type it in" and "Not yet, ask me in 30 min". Fix: wire Review to a requests sheet and See all going to a guest list; send the rest to the nearest real screen, or drop the chevron.
9. [minor] screens-night.js:152 (home-safe-done) "Tilly asks tomorrow at 11am" disagrees with decision 15 (review nudge at 10:00). Fix: "tomorrow at 10am".
10. [minor] screens-night.js:488 (notif-settings) Quiet hours still end at 8am; docs/product/18 says 11pm to 9am (round 1, finding 11). Fix: 9am, or change the doc with Nilay's say.
11. [minor] screens-night.js:163 (take-voice) "Tap a star, or slide for halves" promises half stars that the control cannot show (round 1, finding 10). Fix: "Tap a star" until the kit's `starInput` draws halves.
12. [minor] screens-night.js:245 (party-host) Wanjiru's Going row says "Plus Nia" while Nia is still "asking to come" under Needs you (round 1, finding 8, host side). Fix: "Plus-one asked: Nia".
13. [minor] screens-night.js:406 (report-safety) "Someone made me feel unsafe" is ticked before the user chooses. A safety report should start with no reason picked, so the reporter's own choice is recorded. Fix: no default tick; keep "Send to our safety team" disabled until a reason is picked, or show the state after the tap and say so in the screen name.
14. [minor] screens-night.js:413-417 (report-sent) The success mark is a 24 px tick alone at the top left, above a 34 px title. It reads unfinished for a confirmation. Fix: the kit's hero icon disc, or a tick sized and aligned with the title, as `home-safe-done` does with its faces.
15. [low] screens-night.js:106 (running-late) The "Your crew" title still starts about 6 px right of "Saffron Yard" above it (round 1, finding 14). Fix: one lead slot width for both rows.
16. [low] screens-night.js:162 (take-voice) The place card starts 8 px under the nav (round 1, finding 16). Fix: 16 px more top space.
17. [low] screens-night.js:141 (home-safe-done) The hero stack shows Wanjiru, Kamau and Brian with a green tick, but Brian is still 8 min from home. It reads as "these three are home". Fix: show only Wanjiru and Kamau with the tick, or drop the badge.
18. [low] screens-night.js:321 (party-guest-done) `grp(…, { style: 'margin-top:16px' })` is an inline margin where a spacing utility exists. check-kit.sh does not catch it because it is a JS option. Fix: a `mt-4` wrapper, or no extra margin.
19. [low] screens-night.js:457 (privacy) "Delete my account" has a red title but a blue trash icon. Fix: a red icon on danger rows (kit `li({ danger })`; a KIT REQUEST if the kit cannot do it).
Tests: pass   (shoot.py rendered all 25 G5 screens, 50 shots, light and dark; the board rendered 206 frames with no script error)
Verdict: fix needed

## Scores

Main screens (the 12 in the brief):

| Screen | Score | Why |
| --- | --- | --- |
| night | 9 | Scrolls now. Strong photo hero, a clean three-fact pass, live crew with badges, and each action said once. The past-time dock note (finding 4) is the wobble |
| running-late | 9 | One question, kit tiles, the outcome line now true, the venue message says only what is true of Amani, one button |
| home-safe | 9 | 999 and Share my trip in the first view, a calm crew list, one big tap, warmth in both themes |
| take-voice | 9 | One kit star input, an honest "Booked with Plansy" label, a real play state, Tilly's draft; only the halves hint is off |
| party-new | 8.5 | Opens well on a cover with suggestions, but the Name block looks disabled and out of step with the rest of the form (finding 3) |
| party-host | 9 | One count line and tally, the action queue first, a clean chip-in card, only Going by name |
| party-guest | 9 | Strong people hero, kit fields, the +254 field, one coloured RSVP tile, address privacy said once |
| submit-event | 9 | "Please check · 2" first, the kit step bar, no model jargon; one tight gap at the end (finding 7) |
| report | 9 | The entry point sets the subject, safety comes first with its own path, iOS checkmarks; the head needs a background on scroll |
| privacy | 9 | Plain words, icons in every group, short consent groups, no internal codes, DPA rights and the ODPC |
| notif-settings | 9 | Plans first, a clear cap card, the friends' summary inside the cap rule (in the app only), Focus-style quiet hours |
| whatsapp | 9 | A believable WhatsApp mock in both themes; the AI disclosure is in Tilly's first message |

State and flow-end screens:

| Screen | Score | Why |
| --- | --- | --- |
| night-loading | 9 | A real skeleton of the hero, pass and rows; actions disabled, not faded |
| night-error | 9 | The saved pass stays usable offline; SMS fallback said once |
| night-empty | 8 | Muddy light-mode glow, the centred template, the suggestion buried in text (finding 2) |
| home-safe-done | 9 | Warmth, the crew's faces and status, and the Take waits until morning |
| take-voice-error | 9 | The context row, a clear cause, and two ways on |
| party-host-empty | 9 | Hero kept, the link and chip-in shown, one action |
| party-guest-code | 9 | Matches the onboarding code screen; number in full; change number |
| party-guest-done | 9 | The party's own cover and title, "Request sent", "Amani approves guests", and the answer echoed back |
| party-guest-error | 9 | The hero for context, an honest reason, WhatsApp as the way on |
| submit-event-loading | 9 | The step bar on "Read · Now", row skeletons, the send button disabled |
| submit-event-error | 9 | The poster context row, a clear cause, two ways on |
| report-safety | 9 | 999 first in a danger card, then the reasons and a private note; the default tick is finding 13 |
| report-sent | 9 | Shows the place and what was reported, with one service time, as the end of a listing fix. It is the wrong end for a safety report (finding 1) |

## Round 1 findings: fixed or not

| Round 1 | Status now |
| --- | --- |
| 1 blocker: night cannot scroll | Fixed. `.main` is 1782 px tall in an 852 px frame and scrolls; the scrolled shots show Getting there, Later and After |
| 2 major: friends' summary gets round the push cap | Fixed: "in the app only, never a push" |
| 3 major: "the others are on time" | Fixed in the sheet and in the venue message |
| 4 major: flow ends share one grey template | Fixed for party-guest-done, home-safe-done, report-sent and submit-event-error. Not fixed for night-empty (finding 2). take-voice-error and party-guest-error keep the plain template with a context row, as round 1 allowed for error states |
| 5 minor: home-safe `.main.layer` | Fixed (`layer` dropped) |
| 6 minor: on-photo status bar on scroll | Open, kit (finding 5) |
| 7 minor: leave-by times | Open (finding 4) |
| 8 minor: approval story | Guest side fixed; host side open (finding 12) |
| 9 minor: dead taps | Open (finding 8) |
| 10 minor: halves hint | Open (finding 11) |
| 11 minor: quiet hours 8am | Open (finding 10) |
| 12 minor: hand-over claim on the scrolled shot | Fixed: fix1 checked a scrolled night shot, and this round confirms it differs from the first view |
| 13 low: report-sent service times and time | Fixed |
| 14 low: crew row alignment | Open (finding 15) |
| 15 low: Name label | Open, now part of finding 3 |
| 16 low: take-voice top space, Chip-in sub wrap | Open (findings 16 and 3) |

## Audit 04 blockers and majors

All 17 audit majors stay fixed. The three night-card fixes (actions said once, the booking strip, "9 min by car" in the hero) can now be reached, because the card scrolls.

## Other checks

- Scope: against main (3b27c12, which has G0 95f26ff), only `screens-night.js`, `styles-night.css`, the G5 hand-overs and `.review/g5night-r1.md` changed. No kit, gallery or other group file was touched.
- Kit guard (`check-kit.sh --list`): 0 hits in `screens-night.js` and `styles-night.css`. One inline margin passed as a JS option slips past the guard (finding 18). `styles-night.css` holds only `n-` one-offs and the exempt WhatsApp mock, and it restyles no kit class.
- 44pt targets: every small control (sm buttons 34 px, chips 32 px, switches 31 px) has the kit's `::after` hit area. The sheet's close button (36 px) is the kit's `sheetHead`. No text is under 12 px outside the WhatsApp mock (which copies WhatsApp's own 11 px timestamps on purpose).
- Product rules: on shared screens only Going is named ("18 going, including Wanjiru and Kamau"); Maybe, Can't and No reply are counts. Jacaranda appears only on Tilly's draft label, Tilly's line icon and the Maybe tally segment. There is one filled button per screen. Buzz counts add up (18 + 5 + 3 + 6 = 32 invited; 14 of 25 paid = KSh 14,000). Push caps match decision 11 (ideas and alerts 1 a day and 5 a week; plan updates up to 3 a day, no limit on the night of the plan). The safety copy is right except the end of the safety flow (finding 1).
- Anti AI slop: no emoji icons, no glows on the main screens. The night-empty light-mode wash is the one generic glow left (finding 2).
- Earned check (decision 144 (6)): the fix1 hand-over has a table of finding, change and test for each blocker and major, test results, a self-check and known limits. It summarises its test output rather than pasting it, which is thin but enough. Its claims check out: the night scrolls, the push-cap line and the running-late lines are as quoted, and the four rebuilt flow ends are in place.
