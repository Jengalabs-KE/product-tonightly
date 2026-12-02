# plwa-chk2 hand-over

Status: finished
Model: opus, effort: high
Kind: targeted check 2 after round 2. It read only the fix2 diff (5dd8053..f795d65) and its tests.
Attempt: 2. Attempt 1 did the check, but the kit refused its report file name. This attempt took its
`.review/plwa-c2.md` over (file copy only, no merge of its commits), checked it again and committed it fresh.

Report: .review/plwa-c2.md (Check: 2, Fixed: 5, Still open: 2, Tests: pass).

What was found:
- Fixed with tests: round 2 findings 2, 3, 4, 5 and 6. The five negated phrases named in major 1 now go to the desk.
- Still open, major: the negation guard in services/whatsapp/src/venue/reader.ts:124 checks only the one word
  before the phrase. "not quite all good", "not really still on", "we won't be still on" and similar still read
  as `yes` and give `still_on` on a reminder, with no desk item.
- New major, caused by the fix: a No tap after the venue's yes sets the booking to `needs_human`
  (services/whatsapp/src/venue/apply.ts:359). requestBooking counts that state as `already_open`
  (src/flows/venue.ts:190), so the group cannot book the next place after the venue cancels.

Checks run by this attempt (services/whatsapp at 46c10f8): vitest whole package 26 files / 792 tests passed;
tsc --noEmit pass; eslint pass. `pnpm install` stopped on the ignored-build-scripts notice after all packages were
added, as it did for attempt 1. The simulator run and probe tests are attempt 1's; this attempt confirmed the two
majors by reading the code.

Next: tell Nilay that a targeted check left 2 majors open (decision 144).

## Founder said

(nothing)
