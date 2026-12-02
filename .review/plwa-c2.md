Check: 2
Fixed: 5
Still open: 2
Tests: pass

Scope: one targeted check of the round 2 fix only (.handover/plwa-fix2.md, commit f795d65, diff 5dd8053..f795d65 in
services/whatsapp: reader.ts, apply.ts, README.md, test/venue/replies.test.ts). Checked on oracle/plwa at 46c10f8.

"Fixed" counts the round 2 findings now fixed with a test (2, 3, 4, 5, 6). "Still open" counts majors left after
this check: round 2's major 1 (only partly fixed) and one new major that the fix for finding 2 caused.

## Still open

1. [major] services/whatsapp/src/venue/reader.ts:124 Round 2 major 1 is fixed only when the negation sits right
   before the phrase. One word in between and the "not" is lost again. On a reminder each of these reads `yes` at
   0.95, gives `still_on`, makes no desk item and leaves the booking confirmed: "not quite all good", "not really
   still on", "it's not really all good", "not exactly still on", "we won't be still on", "doesn't look all good",
   "nothing is all good", "hatuko still on" (Swahili "we are not"), and "not, all good" / "not.. all good". These are
   normal ways to say it, so the group can still turn up at a venue that said it can't host them. The lookbehind
   only sees the one word before. Fix: take the other route round 2 gave. After the rewrite, if the reply still
   holds a negation word anywhere (not, never, n't, no longer, nothing, si/sio/siyo, hatu-/hatuko, ...) outside the
   rewritten phrase, read it as `unclear`. Or rewrite only when the phrase is the whole reply or starts it. Add
   tests for the phrases above, in request and reminder context, expecting desk on a reminder and never `yes`.

2. [major] services/whatsapp/src/venue/apply.ts:359 (with flows/venue.ts:190) New, caused by the fix for round 2
   finding 2. A No tap after the venue's yes now sets the booking to `needs_human`. `requestBooking` refuses any new
   request for a plan that has a `needs_human` booking (`already_open`). Nothing sets the booking back:
   `DeskQueue.resolve` only marks the desk item. So after "the venue cancelled" goes to the group, booking the next
   place fails. Plan 03 8.6 says the plan goes back to `locked` and the organiser gets the next place at once.
   Checked on the simulator: confirm by Yes tap, then a No tap, then `requestBooking` for another venue on the same
   plan gives `{"route":"refused","reason":"already_open"}`. The same request while the booking is still confirmed
   (the control) goes out on WhatsApp. Before this fix the booking stayed `confirmed` and the rebook worked. The
   builder flagged this as a risk for the integrator but added no test. Fix: mark the venue cancel without blocking
   the plan. Either use a state or flag the plan guard does not count (for example a `venueCancelPending` field on
   BookingRequest, or a `cancelled_by_venue` state as plan 03 8.6 names it). The later-tap routing in apply.ts
   should check that marker. Add a test: after a No tap, a request for another venue on the same plan goes out.

## Fixed (with the test that shows it)

- R2 finding 2 (repeat No taps): fixed. Repeat taps on either button set give `sent_to_desk` with no notice, no
  Tilly event and no venue message. Test: "a repeat No tap goes to the desk with no new notice...". The way it was
  fixed is the cause of still-open major 2 above.
- R2 finding 3 (Yes tap after a cancel got "closed"): fixed. Test: "a later Yes tap after the cancel reaches the
  desk". A typed reply after the cancel also reaches the desk (state `needs_human` gives request context, which
  goes to the needs_human branch). That path's desk item is `normal`, while tap repeats are `urgent`, which is a
  small mismatch.
- R2 finding 4 (README rule line): fixed. README.md:27 matches apply.ts.
- R2 finding 5 ("no, it is fine"): fixed. Tests: "no, it is fine", "No, that is ok", "no everything is good".
- R2 finding 6 ("no changes possible tonight", "no, it's ok we will close early"): fixed. Both go to the desk on a
  reminder. Test: round 2 fixes, "goes to the desk, not still_on".
- R2 major 1: the five listed phrases ("not still on", "not all good", the two longer ones, "we're not good
  tonight") never read `yes` and go to the desk on a reminder (test "round 2 fixes: a negation..."). The pattern is
  still open for nearby wording (still-open 1).

## Checks run (cloud session, services/whatsapp at 46c10f8)

- `pnpm install --frozen-lockfile`: ok (ignored-build-scripts warning only).
- `vitest run`, whole package: Test Files 26 passed (26), Tests 792 passed (792).
- `tsc --noEmit`: pass. `eslint .`: pass. `pnpm sim`: All checks passed (`nothingSentToVenue` PASS).
- The two still-open majors were reproduced with a throwaway probe test on the simulator. It was deleted and not
  committed.
- Turbo was not run (round 1 found it cannot spawn in this container). The apps/api suite was not run because the
  fix did not touch it.
- Rules: the fix diff has no AI-vendor names, personal data, secrets or hard-coded paths. Only the four listed files
  and the hand-over changed. No change to main.
- Attempt 2 (this commit) took this report over from attempt 1 and checked it again at 46c10f8: vitest 26 files /
  792 tests passed, tsc --noEmit pass, eslint pass. Both still-open majors were confirmed by reading the code
  (reader.ts:124 lookbehind sees one word only; apply.ts:359 sets `needs_human`, which flows/venue.ts:190 counts as
  `already_open`).
