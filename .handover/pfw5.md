# pfw5: premium feel, group W5 (guest links and parties)

Status: finished

22 Dec 2026. Row PF33, group W5. Ran as: the model set in the brief, effort high. (The model name is left out of committed files; it is given in the session's reply.) No helpers were started.

All four items are done: M4-10, M8-12, M8-13 and M9-13. None was shown to be wrong. No real phone was used.

## What changed for a guest

- **Every tap answers.** Buttons, chips, votes, links and tick boxes dim and shrink a little under the finger. Switch rows dim and highlight. Under Reduce Motion they dim only.
- **A vote or answer shows at once.** Nothing greys out. If the server says no, the old answer comes back with a message.
- **The tick pops once** in about 320 ms (it was 700 ms). The moon on the earlier page lands once, with no bounce.
- **Waiting shows the shape of the page**, not a line of text or a ring. The skeletons are still, and a screen reader hears "Loading".

## Commits

| Commit | What |
| --- | --- |
| `d7ae72fd` | Start: the motion tokens branch merged with `main`. |
| `ca1ec626` | M4-10. |
| `94160701` | M8-12. |
| `c96105e0` | M8-13. |
| `dbcd1733` | M8-12 follow-up: the tick's fade was not seen under Reduce Motion. |
| `7dc85e30` | M8-13 follow-up: the marked "I can't make it" button overlapped the line below. |
| `09b5357c` | M9-13. |
| `ac648163` | `main` merged again. It now carries the motion tokens. Its `design/MOTION.md` is kept. |

Only `apps/web/app/(guest)/` and `.handover/` differ from `main`.

Notes on the work:

- The tick uses the `pop` spring. `design/MOTION.md` gives that spring to the "It's on." tick.
- The earlier page's vote card already marked a pick at once and put it back on failure. Nothing changed there.
- `party/_components/PartyGone.tsx` also got a skeleton. The item does not name it, but it is the same kind of wait.
- `_components/party/PartyApp.tsx` is named in M9-13 and got the skeleton. Nothing imports it, so no guest sees it.
- `brand/pack.json` is not on `main` or on the start branch. It was read from `claude/brand-social-assets-bzgnxw`. No new colours were added.

## Scores, before and after

The ten points of `plan/23-premium-feel-and-motion.md`: 1 frames, 2 touch answers, 3 follows the finger, 4 interruptible, 5 springs not timers, 6 things keep their place, 7 no layout jumps, 8 restraint, 9 Reduce Motion, 10 same feel on web. "Before" is the score in `PREMIUM-FEEL-SCORES-2026-12-22.md`. "After" is this session's own score, not checked by a second reader. "phone" needs a real phone. "–" does not apply. A changed score is in bold.

| Screen | | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Guest plan, gathering and voting | before | phone | pass | – | – | – | pass | weak | pass | pass | weak |
| | after | phone | pass | – | – | – | pass | **pass** | pass | pass | weak |
| Guest plan, booked | before | phone | pass | – | – | weak | pass | weak | weak | pass | weak |
| | after | phone | pass | – | – | **pass** | pass | weak | **pass** | pass | weak |
| Guest link ended | before | phone | pass | – | – | – | pass | pass | pass | pass | weak |
| | after | phone | pass | – | – | – | pass | **weak** | pass | pass | weak |
| Guest plan, earlier version | before | phone | weak | weak | – | weak | pass | fail | pass | pass | weak |
| | after | phone | **pass** | weak | – | **pass** | pass | **weak** | pass | pass | weak |
| Party invite | before | phone | weak | – | – | – | pass | fail | pass | pass | weak |
| | after | phone | **pass** | – | – | – | pass | **pass** | pass | pass | weak |
| Host a party | before | phone | weak | – | – | – | pass | fail | pass | pass | weak |
| | after | phone | **pass** | – | – | – | pass | **weak** | pass | pass | weak |

Why some scores are still short, and one went down:

- **7, booked and link ended:** the skeleton at `/p/[code]` is shaped like the voting page. It cannot know yet that a plan is locked or a link has ended, so a different page replaces it. For the ended link that is worse than the line of text it had.
- **7, earlier version:** the ring is gone, but the money and album blocks still load late.
- **7, host a party:** a signed-in host sees the form land in its skeleton. A signed-out visitor sees a form skeleton and then the sign-in ask.
- **3, earlier version:** the swipe card belongs to group W1 (M7-07).
- **10, all:** pages swap with no transition. That is W1's M4-04.

Point 7 "pass" is judged from screenshots and the shift number below. The swap from skeleton to page was not measured as a shift.

### Measured in headless Chromium, 390 px wide, made-up data

Controls that visibly change on press, before → after. Taken before the second merge of `main`, which changed no style or token file.

| Screen | Answer a press |
| --- | --- |
| Plan, one-tap picks | 4 of 4 → 4 of 4 |
| Plan, voting | 3 of 12 → 12 of 12 |
| Plan, locked | 3 of 3 → 3 of 3 |
| Link ended | 1 of 1 → 1 of 1 |
| Earlier version | 1 of 3 → 3 of 3 |
| Party invite | 1 of 3 → 3 of 3 |
| Party RSVP form | 2 of 9 → 9 of 9 |
| Host a party | 1 of 13 → 13 of 13 |

- Under Reduce Motion, buttons still shrank before this work. Now nothing shrinks, and all still dim.
- This count is stricter than the scores file, which gave the voting page a pass on point 2.
- For the host form, 10 controls dim and scale. The 3 switches dim and highlight their row instead.
- Layout shift on load: 0.000 before and after, except the earlier version at 0.002 both times.
- Tick: `pg-pop` 0.7 s, and nothing under Reduce Motion → 0.32 s spring, and a 0.15 s fade under Reduce Motion.

## Screens looked at

Phone and laptop width, light and dark, before and after, with a made-up fake API: plan (one-tap picks, voting, vote saving, vote failed, locked, invited, "You're in.", link ended, loading), earlier version (opening, joining, form), party (invite, loading, RSVP), host a party (signed in, signed out).

## Tests run

Run last, on the tree with `main` merged in (`ac648163`). No database tests. No GitHub Actions.

```
apps/web vitest        Test Files  97 passed (97)    Tests  1717 passed (1717)
apps/web typecheck     tsc 0
apps/web lint          eslint 0
apps/web build         build 0
guest browser tests    48 passed (26.6s)
```

- The guest tests alone went from 22 files and 243 tests to 25 files and 261, before the second merge.
- New: `_tests/guest-motion.test.ts`, `_tests/guest-choices.test.ts`, `_tests/guest-loading.test.ts`, and two browser tests in `_e2e/guest-v2.spec.ts` (a vote being saved, a vote that fails).
- One browser check was narrowed. It counted the "I'm in" button under Ask Tilly as a vote button on a locked plan. That button was there before this work.

## Done when, line by line

- **M4-10, shared press and curve, press on chips and switches:** done. Point 2 goes from weak to pass on the earlier version, party invite and host a party.
- **M8-12, one spring of about 300 ms, little or no bounce:** done. Booked points 5 and 8 go from weak to pass. Earlier version point 5 goes from weak to pass.
- **M8-13, mark the pick at once, put it back if it fails:** done. No score moves, because the doc counted the grey-out under no single point that was failing. Before, all buttons greyed until the server answered. Now only the tapped choice is marked and nothing is disabled.
- **M9-13, a plan-card skeleton for all of them:** done. Point 7 goes from weak or fail to pass on gathering and voting and on the party invite, from fail to weak on the earlier version and host a party, and from pass to weak on the ended link.
- **Every item done or shown wrong, with its score before and after:** yes, above.
- **Start from `idecide` if it is finished:** it still said "Status: started", so it was not used.

## Known limits

- No real phone. Frames and feel are not verified.
- A marked vote is a promise that is still being kept, and the page says "Saving your answer…" meanwhile. Waiting taps go one at a time, so on a stalled line they are put back one after another: up to about 30 seconds each, and 45 for a first tap (join, save, read back). Only the change already sent survives leaving the page. (Corrected by pfw5-fix1.)
- Under Reduce Motion the press dim is instant, because the older web kit switches all transitions off (`design/MOTION.md` says so).
- The older kit's button still scales under Reduce Motion outside the guest pages. Guest pages override it. Group W1 should fix it in `packages/ui-web`.
- The switch thumb still animates `left`. It belongs to the web kit (W1).
- `/p/[code]` has no fade from skeleton to page. `design/MOTION.md` asks for one.
- This branch is named as assigned, not `cloud/tonightly-<task>` as the repository rules ask.

## What is left

- **Landing with `idecide`:** a trial merge conflicts in `_styles/guest-v2.css`. Keep its new "I decide" styles. Drop its `@media (prefers-reduced-motion: reduce)` block for `.pg-tick` and `.pg-btn`, which this branch replaces. `Parts.tsx` merges by itself, but should be tested after. `idecide` was still moving when this was written.
- A real phone pass for point 1.
- A second reader for the "after" scores.
- `STATUS.md` was not touched, because group W5 does not own it. Suggested line: "pfw5 (guest links and parties: M4-10, M8-12, M8-13, M9-13): finished on its branch, waiting to land."
