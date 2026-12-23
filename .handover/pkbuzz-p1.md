# pkbuzz-p1: buzz line and Good for, web and phone

Status: finished

Model: Sonnet 5.6, effort medium. Branch: oracle/pkbuzz-p1-a1.

## Founder said

(nothing)

## Start point and main

The branch starts at 76cfb9e5c. `origin/main` is 47 commits ahead (11a3e8cd5). I did not merge it, as the brief says.
`buzz.tsx`, `goodFor.tsx` and their tests are the same on both, so none of these rows was already fixed on main.
Main did change `ui-web/src/v2/structure.tsx` (the web sheet now moves on a spring). Its `detent` prop is the same.
My tests did not run against main's sheet: run them once after the merge.

## What changed (both kits unless said)

| Row | Change | Test |
| --- | --- | --- |
| #2 words on a photo | The `onPhoto` pill draws a second layer of the kit's own glass behind the tag. | "the pill's words read on the lightest photo, pure white" (light, dark) |
| #3 half height | The buzz sheet opens `large` when it has source rows, `medium` with none. | "with source rows it opens tall" |
| #4 group size | Only a whole number from 2 to 20 is shown. Anything else reads "Groups" and the stepper starts at 4. It used to show a clamped or rounded number the screen did not hold. | "a size that is not a whole number from 2 to 20 is not shown" |
| #5 hidden character | A link with a control, soft hyphen, zero-width or text-direction character inside is not drawn. This is a little wider than the review asked. | "a hidden character anywhere inside makes it no link" (also upper-case HTTPS) |
| #6 phone stepper | Phone only. The buttons sit in a 44 high row, with the 36 pill drawn behind them. No negative margin. The pill is now 108 wide (was 96). | "no part of a stepper button's 44 by 44 hangs outside the row" |
| #7 missing tests | Added: group size not a whole number or not a number; `value` and `groupSize` changing while the sheet is open; hidden characters and upper-case HTTPS. | in the tests above and "value and groupSize changing while the sheet is open" |
| #8 second tap | A tap on Groups while its sheet is open keeps the number. | "a second tap on Groups while the sheet is open keeps the number" |
| #9 same name | A link is called "Open source: City guide, 3 hours ago". If source and time are both the same, ", link 1" and ", link 2" are added. | "two links from one source are told apart" |

Snapshots were updated for the on-photo pill, the tall sheet, the link names and the phone stepper.

## Contrast, measured

| What | Light | Dark |
| --- | --- | --- |
| Pill on a pure white photo, before | 2.92:1 | 2.92:1 |
| Pill on a pure white photo, after | 6.48:1 | 6.48:1 |

The glass and the white text are the same in both themes. The other buzz and Good for text pairs are still checked at 4.5:1 or more in both themes by the existing contrast tests.

## Row #1, for the session that has v2.css

In `packages/ui-web/src/v2/v2.css`, add to the `.p2 .gf-stp` rule:

    box-shadow: inset 0 0 0 1px var(--control-edge);

So that the two kits match, in `packages/ui-native/src/v2/goodFor.tsx` add to the pill drawn behind the stepper buttons:

    borderWidth: 1, borderColor: c["control-edge"]

I did not make the phone change alone. The ring against the sheet is 3.07:1 in light and 3.86:1 in dark (today the pill's edge is 1.15:1 and 1.30:1).

## Not checked

- Nothing was looked at in a browser or on a phone.
- #6: taps on the stepper are not proven on a device.
- #3: on the phone a `large` sheet has a fixed height (94%), so a short one (Saved, one row) will have empty space under Done. On the web it is only as tall as its content.

## For STATUS.md

- pkbuzz: fixed pui04 review rows #2 to #9 in both kits (pill on photos, tall buzz sheet, group size, hidden characters in links, link names, second tap on Groups, phone stepper). Row #1 is waiting for the v2.css change.

## For docs/OPEN-ITEMS.md

- Delete the rows "pui04 round 1" #2, #3, #4, #5, #6, #7, #8 and #9.
- Keep #1 until the change above is in. #10 was not part of this task.

## Tests

Only the files for this part, plus `systemRules.test.tsx`, all through the heavy gate. No full suite, no CI.

`pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native --no-bail exec vitest run test/buzzV2.test.tsx test/goodFor.test.tsx test/systemRules.test.tsx`

- web: `Test Files  3 passed (3)`, `Tests  133 passed (133)`
- phone: `Test Files  3 passed (3)`, `Tests  138 passed (138)`

`pnpm turbo run typecheck lint --filter=@tonightly/ui-web --filter=@tonightly/ui-native`

- `Tasks:    4 successful, 4 total`

Failing first: #2 was run red before its fix. The others were not each run red as I went (the gate queue was long).
Instead I put the four source files back to 76cfb9e5c and ran the finished tests against them:

- web: `Tests  16 failed | 99 passed (115)`
- phone: `Tests  27 failed | 90 passed (117)`

The new tests for #2 to #6, #8 and #9 were among the failures (snapshots too). The #7 test for changes while the sheet is open passes on the old code: the code was already right and only the test was missing.

## Done when

| Line | Answer |
| --- | --- |
| Each row fixed, or already right with its test named, in both kits | #2 to #9 fixed (table above); #6 is phone only. None was already fixed. #7's "changes while open" behaviour was already right, test named above. |
| Contrast measured in light and dark | Yes, table above. |
| Type check clean | Yes: 4 of 4 tasks, lint too. |

## What is left

- Row #1: the two lines above.
- Run these tests once after merging with main.
- A look on a real phone at the stepper and the tall sheet.
