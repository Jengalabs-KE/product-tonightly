# plwa-chk2 hand-over

Status: finished
Model: opus, effort: high
Kind: targeted check 2 after round 2. It read only the fix2 diff (5dd8053..f795d65) and its tests.

Report: .review/plwa-c2.md (Check: 2, Fixed: 5, Still open: 2, Tests: pass).

What I found:
- Fixed with tests: round 2 findings 2, 3, 4, 5 and 6. The five negated phrases named in major 1 now go to the desk.
- Still open, major: the negation guard in venue/reader.ts:124 checks only the one word before the phrase.
  "not quite all good", "not really still on", "we won't be still on" and similar still read as `yes` and give
  `still_on` on a reminder, with no desk item.
- New major, caused by the fix: a No tap after the venue's yes now sets the booking to `needs_human`, and
  requestBooking refuses any new request on that plan (`already_open`). The group cannot book the next place after
  the venue cancels. Reproduced on the simulator.

Checks run (services/whatsapp at 46c10f8): vitest whole package 26 files / 792 tests passed; tsc --noEmit pass;
eslint pass; pnpm sim all checks passed. Probe tests used to reproduce were deleted, not committed.

Next: Nilay is told: a targeted check left 2 majors open (decision 144).

## Founder said

(nothing)
