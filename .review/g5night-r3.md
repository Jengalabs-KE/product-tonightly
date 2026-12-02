Round: 3
Findings: 8
Blockers: 0
Majors: 0
1. [minor] design/prototype-v2/screens-night.js:412,418 (report-safety) Every reason row goes to `report-safety-picked`, which always ticks "Someone made me feel unsafe". Tap "Drink spiking" and a different reason shows as ticked; the end screen then records "What you reported: Someone made me feel unsafe". Round 2 finding 13 asked that the reporter's own choice is recorded. Checked in the browser: all four rows have data-go="report-safety-picked". Fix: give only the first row a `go` (the other rows stay plain), or make one picked screen per reason and pass the reason on to `reportEnd`.
2. [minor] tests/unit/g5night-fix2.test.ts:27 The "disabled send" test checks that `{ disabled: true }` appears anywhere in screens-night.js. It already appears on lines 62 and 377 (night-loading, submit-event-loading), so the test passes even if the safety button is never disabled. It does not test the change. Fix: run the assertion on the `safetyForm` block only (for example, slice from `const safetyForm` to `screen('report-safety'`).
3. [minor] design/prototype-v2/screens-night.js:89 (night-empty) The Kanzi Rooftop card shows the Saffron Yard photo (`img: 'saffron'`). photos.js has a `kanzi` photo, and Saffron Yard is the photo of tonight's other plan. Fix: `img: 'kanzi'`.
4. [minor] .handover/g5night-fix2.md The hand-over quotes the vitest summary line but shows no lint or typecheck run for the new test file (CLAUDE.md rule 11: lint, typecheck and test for what the change touches). I ran both on the branch and they pass, so nothing is broken. The evidence is thin, not wrong. Fix: paste the lean run's output (`eslint` and `tsc --noEmit` for `tests/`) in future hand-overs.
5. [low] design/prototype-v2/styles-night.css:89 `.n-name` sizes its text with `var(--fs-title-3,1.25em)`. That token does not exist (the kit's is `--t-title-3`), so it only works through the fallback. It is also a new local input with no KIT REQUEST. Fix: `font: var(--t-title-3)`, and add a KIT REQUEST for an inline text row in `li()`.
6. [low] design/prototype-v2/screens-night.js:416 (report-safety) The disabled-state dock note wraps with one word on the second line: "…within 2 / hours." Fix: "Pick what happened to send it."
7. [low] design/prototype-v2/screens-night.js:436 (report-safety-sent) Saffron Yard is named twice: in the place card and again as the row sub "At Saffron Yard". Fix: make the sub "Sent to our safety team", or drop it.
8. [low] design/prototype-v2/screens-night.js:86 (night-empty) "It is 7:48pm. There is still time for a good one." The time is already in the status bar, so the line is filler. Fix: a fact, for example "3 friends are free tonight."
Tests: pass   (on origin/oracle/g5night at acb272e: vitest 3 files, 27 tests passed; eslint on the new test file clean; tsc --noEmit in tests/ clean; check-kit.sh 0 hits in G5 files; board 210 frames, no script error; 6 changed screens shot in light and dark, plus scrolled views)
Verdict: minors only

## Round 2 majors: fixed or not

| Round 2 major | Change in fix2 | Test | Status |
| --- | --- | --- | --- |
| 1 Safety report ended on the listing-fix screen | New `report-safety-sent` through a shared `reportEnd`: "A person on our safety team reads it within 2 hours, day or night", "What you reported: Someone made me feel unsafe", "We never tell the venue who reported", and "In danger now? Call 999" in the dock. "Send to our safety team" now goes there | `g5night-fix2.test.ts` "safety report has its own end" checks the target and the block's text, and that "48 hours" and "Wrong hours" are gone | **Fixed.** Shots checked in light and dark; the listing `report-sent` still ends the listing path with its own text |
| 2 night-empty: muddy glow, centred template, buried fact | Ambient removed. Left-aligned title, a "Tilly found one" row for Kanzi Rooftop (free table for 4, 8:30pm, 3 friends free) that starts a plan, the button, then "Coming up" | "night-empty leads with the Kanzi Rooftop card" (no `n-amb-soft`, no `emptyState(`) | **Fixed.** Light mode is now clean, with no wash or glow. The wrong photo is finding 3 |
| 3 party-new: Name block looked disabled | Name is now the first white row of Details: a 20 px semibold inline input with the placeholder "Name your party". The Chip-in sub reads "Cake and drinks · goal 25,000" and fits on one line | "party-new name is a white row" | **Fixed.** The light and dark shots and the scrolled shot are checked. The token slip is finding 5 |

Two round 2 minors were also fixed: 13 (no reason ticked by default, and the send button disabled until a reason is picked; the wiring gap is finding 1) and 14 (the tick is sized with the title). The other round 2 minors (4–12) and lows (15–19) are still open. They were filed in round 2 and go to OPEN-ITEMS; they are not counted again here.

## What the fix could have broken

- New go targets (`report-safety-picked`, `report-safety-sent`, `new-plan`, `plans`, `place`, `activity`): every `go:` and `back:` target in screens-night.js resolves to a real screen id.
- The board renders 210 frames (206 before, plus 2 new screens in light and dark) with no page error.
- `report-sent` (the listing end) is unchanged in meaning: it still says 48 hours and shows Wrong hours.
- Scope since round 2: only screens-night.js, styles-night.css, the new `tests/unit/g5night-fix2.test.ts` and the fix2 hand-over changed. No kit, gallery or other group file was touched. The test file sits outside GROUPS.md's two owned files. It is new and additive, and the fix brief asked for a test per fix, so it is not counted as a finding.
- `.n-tick` is a local class added next to the kit's `.t1`. It adds a size; it does not restyle `.t1` anywhere else.

## Scores (screens changed in fix2; the other 19 stay at round 2's 9)

| Screen | Score | Why |
| --- | --- | --- |
| night-empty | 9 | Calm, left-aligned and useful: one real suggestion you can act on, one button, the next plan. No glow. It loses polish only on the borrowed photo |
| party-new | 9 | The cover leads, the name reads as the party's title in a white cell, and every block has a group head. The form now has one rhythm |
| report-safety | 9 | 999 first, then a choice with nothing picked, and a send button that waits for an answer. The note says why |
| report-safety-picked | 9 | iOS checkmark, the live send button and the 2-hour promise said once |
| report-safety-sent | 9 | The right promise (2 hours, day or night), what was reported, anonymity said and 999 once more. It names the place twice |
| report-sent | 9 | Unchanged in meaning; the larger tick now matches the title |

Every screen in the group is now at 9 or above.

## Earned check (decision 144 (6))

- Done when: the build brief has a Done-when list with a test for each item. Yes.
- Tests pasted: fix2 quotes the vitest summary ("Test Files 3 passed (3), Tests 27 passed (27)"), the shoot run, check-kit (0 before, 0 after) and the board count. It shows no lint or typecheck run (finding 4). I ran both and they pass, so I count this as thin evidence, a minor, not a missing round.
- Self-check and known limits: present. Each major has a fix and a test, the open minors are listed, and three KIT REQUESTs are carried.
