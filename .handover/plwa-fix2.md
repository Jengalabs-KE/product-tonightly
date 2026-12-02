Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major and the five other findings of .review/plwa-r2.md in venue/reader.ts, apply.ts and README.md.
A venue cancel by No tap now moves the booking to `needs_human`, so repeats and later taps go to the desk with no new notice.
Files changed: services/whatsapp/src/venue/reader.ts, src/venue/apply.ts, src/venue/README.md, test/venue/replies.test.ts, .handover/plwa-fix2.md

| Finding | Change | Test (replies.test.ts) |
|---|---|---|
| 1 major | The "all good / still on / we're good / can't wait" rewrite skips a phrase with not / never / no longer / isn't / si just before it | "round 2 fixes: a negation..." 5 phrases, request and reminder: never `yes`; reminder goes to the desk with no notice |
| 2 minor | A No tap after a yes sets state `needs_human`; repeat taps (either button set) hit `withDeskAlready()`: desk item, no notice, no Tilly event, no venue message | "a repeat No tap goes to the desk..." |
| 3 minor | Same state: a later Yes tap on the request buttons reaches the existing `needs_human` branch, a desk item, not `late_reply` | "a later Yes tap after the cancel reaches the desk" |
| 4 minor | README rule line now matches apply.ts | quoted line: "urgent desk item; the organiser is told only once a person or a tap confirms it" |
| 5 low | "no, it is / that is / everything is fine" added | "no, it is fine" cases |
| 6 low | "no change(s)" is friendly only as the whole reply or before a positive word; "no, it's ok" needs to end the reply or be followed by thanks | "no changes possible tonight", "no, it's ok we will close early" go to the desk |

17 of the new or changed tests fail on the old src and pass on the new.
Two older tests asserted the booking stays `confirmed` after a No tap (lines 88 and 325); they now expect `needs_human`.

Tests run and result (in services/whatsapp):
- vitest run: Test Files 26 passed (26), Tests 792 passed (792)
- tsc --noEmit: pass (no output)
- eslint .: pass (no output)

Self-check against the brief:
- Each blocker and major has a fix and a test: the table above (one major, no blockers).
- No file outside the list changed: git diff --stat shows only the four files under services/whatsapp/src/venue and test/venue, plus this hand-over.
- Hand-over says Status: finished and is pushed.

Known limits: pnpm turbo and `pnpm sim` not run (turbo cannot spawn here, per round 1). The `needs_human` marker is my choice because I may not edit store/state.ts for a dedicated flag.

What is left or risky: Integrator: a venue-cancelled booking now has local state `needs_human`, not `confirmed`. Check that reminders in flows/ skip `needs_human` bookings, and that the desk's resolve step sets the final state. Alternatively add a `venueCancelPending` field to BookingRequest in store/state.ts.

## Founder said
nothing
