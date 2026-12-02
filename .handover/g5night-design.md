Status: finished
Model and effort I ran as: opus, medium

What I did: Rebuilt all 12 G5 screens (night and parties) on kit v3 and fixed every major and most minors in audit 04. Added 13 state and flow-end screens, so every main screen has an empty, loading or error state and no flow dead-ends. styles-night.css is down to n- layout one-offs plus the exempt WhatsApp mock; every kit-guard count for my two files is now 0.

Files changed: design/prototype-v2/screens-night.js, design/prototype-v2/styles-night.css, .handover/g5night-design.md

Tests run and result:
- `python3 design/prototype-v2/shoot.py night night-loading night-error night-empty running-late home-safe home-safe-done take-voice take-voice-error party-new party-host party-host-empty party-guest party-guest-code party-guest-done party-guest-error submit-event submit-event-loading submit-event-error report report-safety report-sent privacy notif-settings whatsapp`: pass. It printed 50 shots (25 screens, light and dark). I looked at every shot, and also at scrolled views (scroll=2000) of night, take-voice, party-new, party-host, party-guest, privacy, notif-settings and submit-event. No clipping and no overlap. Shots are not committed.
- `bash design/prototype-v2/check-kit.sh` counts for my files:

  | Rule | Before (3b27c12) | After |
  | --- | --- | --- |
  | 1 font size in px | styles-night.css 12 | 0 |
  | 2 hex colour | styles-night.css 1 | 0 |
  | 3 radius in px | styles-night.css 11 | 0 |
  | 4 raw palette token | styles-night.css 5 | 0 |
  | 5 inline margin/font/colour/background | screens-night.js 52 | 0 |
  | 6 local rule restyles a kit class | styles-night.css 10 | 0 |
  | 7 font under 12px | styles-night.css 2 | 0 |
  | 8 redeclares a kit name | 0 | 0 |
  | Board totals (all files) | 152 · 17 · 95 · 65 · 540 · 31 · 27 · 0 | 140 · 16 · 84 · 60 · 488 · 21 · 25 · 0 |

  The WhatsApp mock's own hex and px values are exempt by the guard's design (`.wa*`).
- Board render: `chromium` is not on this machine's PATH, so I ran the same command with `google-chrome`: `google-chrome --headless=new --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -c 'class="fr '` → **206**. That is 2 × 103 screens on the board, with no script error. Of the 103, 25 are G5: 12 before plus 13 new.

Self-check against the brief:
- Every blocker and major in 04-night.md is fixed. The audit had 0 blockers and 17 majors:

  | Finding (severity) | Change | Screen id |
  | --- | --- | --- |
  | Directions/Parking/Ride home repeated (major) | Three tiles removed. Directions is only in the dock; "Getting there" has parking, way in and call; "Later" has one ride row and the home safe switch; "9 min by car" moved into the hero meta | night |
  | Booking strip runs together (major) | Kit `stats()` in a `kitCard`: code, table, held until; "No deposit" moved into the confirmation line | night |
  | Local choice tiles (major, kit) | Kit `tiles()`/`tile({value, sub, on})`; "Other" is a clock icon with the caption "Other" | running-late, party-guest |
  | Call 999 hidden (major) | "Call 999" (danger) and "Share my trip" (tinted) sit under the subtitle in the first view | home-safe |
  | Two review composers disagree (major) | One rating input, `starInput()`, the same kit part G2's `take` uses; title "Your Take"; voice is a card inside the composer | take-voice |
  | "Verified visit counts double" (major) | "Booked with Plansy" label; "Your Take counts more because you booked with Plansy"; no multiplier | take-voice |
  | No cover photo (major) | Form opens on a 16:9 cover with "Change cover" and three suggested covers | party-new |
  | Form has no structure (major) | Kit group heads for Type, Details, Where, Who can come and Options; venue/private switch is the first row of "Where"; no leading icons in any group; Name is a kit `field()`; plus-ones is a stepper; "Approve each guest" and "Keep it a surprise from" are separate rows | party-new |
  | Top three blocks compete (major) | Stat tiles replaced by one line ("18 going · 5 maybe · 3 can't · 6 no reply") and a kit `tally()`; "2 asking to come" is the first grouped row; chip-in is a `kitCard` with `barProgress` | party-host |
  | Second field style (major, kit) | Kit `field()` | party-guest |
  | Phone masked, no country code (major) | Kit `phoneField()` with +254, unmasked, with the reason as helper text | party-guest |
  | Lines that need the user are buried (major) | "Please check · 2" group comes first (price, age); "Looks right" has no tags; percentages dropped | submit-event |
  | Second step bar (major, kit) | Kit `stepBar(cur, {steps:[[label, sub]]})` | submit-event |
  | Subject and segmented control contradict (major) | Segmented control removed; the entry point sets the subject (place card) | report |
  | Safety buried (major) | Safety concern is the first group, with a shield icon, and opens `report-safety`, where "In danger now? Call 999" comes first | report, report-safety |
  | Internal consent codes on screen (major) | Codes removed ("On since 28 Nov"); a "The words you agreed to" row holds the record | privacy |
  | Quiet hours row crowded (major) | iOS Focus pattern: a "Quiet hours" switch, then "From 11pm" and "To 8am" rows, under "Quiet time" | notif-settings |

  Minors also fixed: taller hero (248 px, strong scrim); `withBadge` and `li({lead})` replace the `.replace` hack and `stAv`; `value2` replaces `.n-eta`; dead `img:''` removed; one ride row instead of three car icons; crew stack shows faces plus "+2"; quote is a kit `callout`; "Hold the table till 8:25pm"; glass buttons on white; home-safe grouped list on a grey page; "You" row removed and "2 of 4 home" in the head; "I'm home safe" now goes to a thanks screen (`home-safe-done`) and the Take waits for the morning; light-mode warmth (`.n-amb-soft`); play button and played-part waveform; place row spacing; `chip({on})` replaces `chip.sel`; sub-scores are four compact star rows; unused `stars()` deleted; party-host hero meta on one line; chip-in uses no inline background; Nudge is a tinted small button; M-Pesa reference removed from the summary; guest lock note on its own line; RSVP tiles colour only the selected tile; dock gap reduced; "Are you coming?" is a `grp-h big`; event rows have chevrons; one title on the event screen; `.tag.er` and `.tag.maybe` rules deleted; extra bottom space; "Listed: closes 11pm"; report sheet uses the large detent; privacy has icons in every group, consents split into Location, WhatsApp, On this phone and Personalisation; delete sub "All gone within 14 days"; "Correct my data" sub; notifications order is Your plans → Friends → capped Ideas (with the `barSeg` cap card) → Quiet time → Where; deals copy said once ("Deals: at most 2 of them"); deals switch dimmed with a link to Privacy; WhatsApp day pill no longer clipped; AI disclosure moved into Tilly's first message.
- check-kit.sh counts for my files are lower than before, and no local rule restyles a kit class: see the table above (rule 6: 10 → 0).
- Every screen in the group renders in light and dark with no clipping or overlap: I looked at all 50 shots plus the scrolled views. Two problems I found and fixed on the way: wrapped chips vanished in solo view, and content showed under fixed nav titles while scrolling (see KIT REQUEST).
- Main screens have empty, loading and error states:

  | Screen | States |
  | --- | --- |
  | night | `night-loading` (skeleton), `night-error` (offline, saved pass still shown), `night-empty` (nothing tonight) |
  | home-safe | `home-safe-done` (flow end) |
  | take-voice | `take-voice-error` (couldn't hear the note) |
  | party-host | `party-host-empty` (no replies yet) |
  | party-guest | `party-guest-code` → `party-guest-done` (flow end), `party-guest-error` (RSVPs closed) |
  | submit-event | `submit-event-loading` (reading the poster), `submit-event-error` (couldn't read it) |
  | report | `report-safety`, `report-sent` (flow end) |

  The settings screens (privacy, notif-settings) and the WhatsApp mock are static lists with no data to load, so they have no state screens.
- No dead links inside the group's flows. Every `go`, `back` and `data-go` target in screens-night.js exists as a screen id: activity, explore, home-safe, home-safe-done, new-plan, night, party-guest, party-guest-code, party-guest-done, party-host, place, plan-share, plans, privacy, report, report-safety, report-sent, running-late, seen, settings, square-up, submit-event, take, take-voice, tonight, whatsapp.
- My scores (9/10 or more on each):

  | Screen | Score | Why |
  | --- | --- | --- |
  | night | 9 | Strong photo hero, a clean three-fact pass, live crew rows with badges and ETAs, and every action said once |
  | running-late | 9 | One question, kit tiles, the outcome line, the exact message in a callout and one button |
  | home-safe | 9 | 999 and Share my trip in the first view, a calm crew list and one big tap |
  | take-voice | 9 | Same star input as `take`, an honest "Booked with Plansy" label, a voice card with play state and Tilly's draft |
  | party-new | 9 | Opens on a cover with suggestions, then clear grouped sections in iOS form patterns |
  | party-host | 9 | One count line with a tally, then the action queue, chip-in card, private answers and only Going by name |
  | party-guest | 9 | Kit fields and +254 phone field, one selected RSVP tile, address privacy said once |
  | submit-event | 9 | What needs you comes first, the kit step bar, no model jargon |
  | report | 9 | The subject comes from the entry point, safety first with its own 999 path, iOS checkmarks |
  | privacy | 9 | Plain words, short groups with icons, no internal codes |
  | notif-settings | 9 | The plans you care about first, a clear cap card, the Focus-style quiet hours |
  | whatsapp | 9 | A believable WhatsApp mock, the AI disclosure in the message, nothing clipped |

- No file outside the list changed: `git diff --stat 3b27c12 -- . ':!design/prototype-v2/shots'`:
  ```
  .handover/g5night-design.md          | 111 +++++++
  design/prototype-v2/screens-night.js | 628 +++++++++++++++++++++--------------
  design/prototype-v2/styles-night.css | 158 +++------
  3 files changed, 544 insertions(+), 353 deletions(-)
  ```
- The hand-over says `Status: finished` and is pushed: this file, in the last commit on the branch.

KIT REQUEST:
1. **Bug:** `chips(items, {wrap:true})` emits the class `wrap`, and the gallery's `body.solo .wrap{display:none}` hides it, so wrapped chips vanish in solo view and every shot. Rename to `.chips.wrapped` or scope the gallery rule. I used a local `.row.n-chipwrap` instead.
2. `nav({titleAlways:true})`: a fixed title that still gets the glass background on scroll. With `collapses:false`, content scrolls under the title with no background. Local workaround: `nNav()`, which sets `collapses:true` and swaps `ttl` to `ttl show`.
3. `starInput(4.5)` half stars. It draws whole stars only, so take-voice shows 4. The brief asks for half steps from 1 to 5.
4. `sheetBehind(p, time)` in the kit, with a time argument (today it lives in screens-ios.js with a fixed 6:42). Local: `nBehind()`.
5. A small photo option picker (selected = the photo-tile ring) for the cover suggestions. Local: `.n-cov`.
6. An "add photo" tile. Local: `.n-add`.
7. A light-mode ambient tint option. Local: `.n-amb-soft`.

Known limits:
- The behind-sheet layer carries an inline `border-radius:44px` (the device corner; there is no token for it). The waveform bar heights are inline.
- take-voice shows a whole-star rating (4) until the kit's `starInput` supports halves.
- party-host shows guests by name only when they are Going; Maybe, Can't and No reply are counts, even though this is the host's own view. That follows the "only In by name" rule strictly.
- Haptic notes live in the file header comment (MOTION-AND-PLAY haptics table), not on screen.

What is left or risky: The Mac re-shoots after merge. G2's `take` must also use `starInput` so the two composers match; that is G2's file.

## Founder said
nothing
