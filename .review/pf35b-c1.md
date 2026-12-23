Round: 2 (check of fix 1)
Blockers: 0
Majors: 0
Minors: 3
Tests: fail (1 test, in the tests package; it fails the same way on `main` without this branch. Everything else passes.)
Verdict: ready to land. The major is closed and nothing broke.

# pf35b: check of the first fix

Checked: `organizer-booking-flow-merge-pb6ni5` at `1d868742e`, merged locally with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. The branch already holds that `main`, so the merge was clean and changed no file. It was not pushed. Both were still the newest at the end of this check.
Reviewer: a fresh session that did not write the code. Report only, nothing fixed. Made-up data only.
"Shown" means I made it happen on the merge. "Read" means code only.

## The major: closed

When a tap saves nothing, the reason now shows in the "Asked them? Tell us" card, beside the buttons. Shown in a real browser, on a production build with the real API and database:

| What happened | Result |
| --- | --- |
| Someone joined just before the tap | The reason is on the screen and holds the new number: "It is now Journey Acacia, Fri 25 Dec, 7:00 pm, for 4 people. If that is right, tap again." Nothing was saved. The second tap saved the new number. |
| The time moved just before the tap | On the screen, with the new time. Nothing was saved. |
| The organiser really holds two tables | On the screen after the tap. It also shows above the message, before they ask anyone. |
| "How many" or "Table time" is empty | On the screen. |

- Seen whole at 390 x 844, 430 x 932 and 1440 x 900, also with the page scrolled to its very bottom at 390 x 844. Small screens: see minor 1.
- The reason shows once, not also at the top. The later steps ("Did they say yes?") still show it under the title, where the page is short.
- Looked at in light and dark at 390 x 844. It reads well.

## The six minors of round 1: all closed

| Round 1 | Result |
| --- | --- |
| 2, the time moved after the message was opened | **Closed.** Shown: "Your message said Fri 25 Dec, 7:00 pm, and the table is for Fri 25 Dec, 9:00 pm now. Tell them that too." |
| 3, "You told us you asked them" | **Closed.** It says "The organiser asked them." |
| 4, "They already said yes" kept for a new place | **Closed.** For a new time, see minor 2 below. |
| 5, "Copied" after the words changed | **Closed.** |
| 6, the two-table limit said too late | **Closed.** Shown with two real bookings. If the limit cannot be read, the page works as before (read). |
| 7, a message offered for a shut place | **Closed.** No message, WhatsApp or Call. A table already booked can still be saved. |

**The new tests are real.** I took out eight parts of the fix, one at a time, and a test failed each time.

## Minors

1. [left over from the major] `apps/web/src/consumer/plan/SelfBooking.tsx`, the reason in the "asked" card. **On a small phone, with the page scrolled to its very bottom, the reason can still be hidden.** It opens above the buttons, and there it lands behind the fixed header or above the screen. Shown, as the part of the reason that can be seen after a tap on "We walked in":

   | Visible page | At the very bottom | 60 px up | 120 px up | `main`, at all three |
   | --- | --- | --- | --- | --- |
   | 360 x 560 | none | none | half | none |
   | 375 x 628 | none | 65% | all | none |
   | 390 x 664 | 25% | all | all | none |
   | 360 x 672 | 40% | all | all | none |
   | 360 x 728, 390 x 745, 412 x 800, 390 x 844 | all | all | all | none |

   - Why minor: usual phone heights are fine, a small scroll shows it, nothing wrong is saved, and `main` hides it in every one of these cases.
   - Smallest fix, not tried: bring the reason into view when it appears, with room for the header. Or show it under the three buttons.
   - The new browser case checks three large sizes and does not count the header. Add one small size.
2. [new] `SelfBooking.tsx`, `yesFrom`. **"They already said yes" stays on when the time moves.** Shown in a page test: switched on for 7:00 pm, the plan moved to 9:30 pm while the page was open, and one tap on "I called them" sent "said yes" for 9:30 pm. The API then marks the table confirmed (read). No words say the time moved, because no message was opened. The same goes for the number (read). Rare, and the build's hand-over names the time part. Smallest fix: keep the time and number with the place, and switch it off when any of them changes.
3. [test only] `_tests/self-booking-taps.test.tsx`. **No test covers a place or a time that moves just before the tap.** I took out each of those two checks in `record`, and all 37 tests still passed. Only the number is covered. The checks work: shown for both. Smallest fix: one case for each.

## Tests

On the merge with `f58ce8595`.

| What | Result |
| --- | --- |
| Web, whole package | `Test Files  160 passed (160)`, `Tests  2540 passed (2540)` |
| Web first-screen check | `Budget kept.` 63 pages measured, 0 over; biggest `/me` at 299.8 KB. Plan page 296.6 KB, booking page 243.4 KB, of 300 KB |
| Agents, whole package | `Test Files  51 passed (51)`, `Tests  2377 passed (2377)` |
| Tests package, whole | `Test Files  1 failed \| 25 passed (26)`, `Tests  1 failed \| 393 passed \| 4 expected fail \| 48 todo (446)` |
| Browser journey, all cases | `18 passed (1.7m)` |
| API, the 12 test files that use these booking calls (extra: no API file changed) | `Test Files  12 passed (12)`, `Tests  203 passed (203)` |
| Type checks: web, agents, tests | clean |
| Lint: the web plan folder, `services/agents/src/plan` and its test, `tests/journey` | clean |

- **The one failure is not from this branch.** `tests/unit/visible-name.test.ts`: six lines that hold the old name. The same six on `main`.
- My first run of the tests package had two more failures, both 5-second time-outs in `unit/plmin1-fix1.test.ts`. The local database was starting on the same machine. Run again without that, they pass.
- Not run: the rest of the API's tests, the phone app's tests, a real phone, Safari, GitHub Actions.

## For landing

- Land this branch in place of `organizer-booking-flow-behz71`. No migration, no new setting, no API change.
- The commits have the right author, no credit lines and no vendor names.
- Still open, and not from this fix: the "I decide" page (`IDecideHome.tsx`) has its own WhatsApp link that records nothing. It needs its own task.
