Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the two open majors in .review/plwa-c2.md (Nilay approved this fix after the review escalated, 2 Dec).
Negation now blocks the "all good / still on" yes rewrite anywhere in the reply; a venue cancel no longer blocks the plan from booking the next place.
Files changed: services/whatsapp/src/venue/reader.ts, src/venue/apply.ts, src/venue/handler.ts, test/venue/replies.test.ts, .handover/plwa-fix3.md

| Finding | Change | Test |
|---|---|---|
| c2 major 1: negation one word away read as yes | reader.ts: the positive-phrase rewrite moved out of a one-word lookbehind into `friendlyPhrases()`. If any negation word (not, never, nothing, n't, no longer, si/sio/siyo, hatu-/hamu-, hapana ...) is in the rest of the reply, the phrase is not rewritten and the reply stays unclear. | "round 2 check fixes": the 10 listed phrases, request context (never yes, never confirms) and reminder context (desk item, never yes, never still_on); plus "all good", "still on, see you", "we're good", "No problem, all good" still read as still_on |
| c2 major 2: venue No tap left booking `needs_human`, so `requestBooking` said `already_open` | apply.ts: the No tap keeps the booking `confirmed` and sets `venueCancelled = true` (`isVenueCancelled()`). Every later tap or word on a flagged booking goes to `withDeskAlready()` (no second notice). handler.ts: the typed-word lookup treats a flagged booking like one the desk is handling. | "after a venue cancel (No tap), the plan can book another place at once" (route `whatsapp`); "a later tap or typed word from the cancelled venue still goes to the desk"; the two older cancel tests now expect `confirmed` plus the flag |

Tests run and result (raw, services/whatsapp):
```
--- vitest run
 Test Files  26 passed (26)
      Tests  818 passed (818)
   Start at  19:05:21
   Duration  2.67s (tests 80%, import 13%, transform 5%, worker 1%)

    Isolate  26 workers spawned · ~79ms startup each (spawn + environment, per file)
             at least ~605ms faster with isolate: false — reuses workers across files instead of one per file

--- tsc --noEmit
exit 0
--- eslint .
exit 0
```
`pnpm sim`: PASS nothingSentToVenue, All checks passed.

Self-check against the brief:
- Each blocker and major has a fix and a test: the table above (the review lists no blockers; two majors).
- No file outside the list changed: only files under services/whatsapp/src/venue, test/venue and this hand-over (see git diff --stat).
- Hand-over says finished and is pushed.

Known limits: `venueCancelled` is a field not declared on `BookingRequest` (store/state.ts is outside my files); it is typed locally in apply.ts as `VenueCancelMarker`. A booking cancelled by the venue stays `confirmed` in state, as the review's fix option allowed. Replies with a negation plus a friendly phrase now read unclear and go to the desk, which is the safe side. If the same venue has a cancelled booking and a newer confirmed one, an untagged typed reply may go to the desk for the cancelled one; that is safe, never a confirmation.
What is left or risky: For the integrator (flows/ is not mine): add `venueCancelled?: boolean` to `BookingRequest` in store/state.ts, or a `cancelled_by_venue` state (plan 03 8.6), and make the reminder/cancel code in flows/venue.ts skip bookings with that marker (it still sees them as `confirmed`). Also check that any reminder sending in flows/ skips a flagged booking.

## Founder said
nothing
