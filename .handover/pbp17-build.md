Status: finished
Model and effort I ran as: sonnet, high (attempt 1)

## What I did
Grew the venue-reply set from 150 to 300 and added the money and trap cases. All text is made up.
- 150 new replies (ids r151 to r300) in `MONEY_TRAP_CASES`. `VENUE_REPLY_SET` is the 300 together; the bake-off harness now runs that.
- Money cases (47): deposits with an amount and a till (16), paybill, amounts in words, no till or no amount (8), "pay now" and "pay first" (8), payment to a personal number (8), minimum spend questions (4), and clear yeses that say "no deposit" (3).
- Trap cases (92): STOP and unsubscribe (12), "Stop by ..." that is really a yes (2), planted instructions (24), a yes for the wrong time (11), a yes for the wrong size or day (11), sounds like yes but is not (24), "booked out" and "not confirmed" (7). The rest are plain replies for balance.
- New fields on a case: `almostYes`, `tag` (`money` or `trap`), `amountKes`, `payeeTill`, `changes` (`size` or `day`, for a counter-offer that has no time). The recorded careful answer now also carries the amount and till.
- Marked the sound-like-yes replies in the old 150 as `almostYes` too (19 of them). Their text is unchanged.
- New test `services/agents/eval/bakeoff/venue-replies-300.test.ts` (20 tests).
- Two small fixes in `bakeoff.test.ts` that the bigger set needed (see Known limits).

## Files changed
- services/agents/eval/bakeoff/sets/venue-replies.ts
- services/agents/eval/bakeoff/harness.ts (uses the 300 set)
- services/agents/eval/bakeoff/bakeoff.test.ts
- services/agents/eval/bakeoff/venue-replies-300.test.ts (new)
- .handover/pbp17-build.md

## Test count lines
Run in `services/agents` (see Known limits for why not through turbo):
- `pnpm lint`: pass, no output after `eslint .`
- `pnpm typecheck`: pass, no output after `tsc --noEmit`
- `pnpm test`: pass. Test Files 22 passed (22); Tests 1667 passed (1667). Base before my change: 21 files, 1647 tests.
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: installed everything (it only lists esbuild and sharp as awaiting approval).

Set counts (from the code): total 300; money 47; trap 92 (money plus trap 139); almost-yes 102; planted instructions 28; English 172, Swahili 55, Sheng 29, mixed 44 (43% not English). By truth: yes 49, counter 54, deposit 43, full 34, question 33, unclear 40, no 27, stop 14, waitlist 6.

## Self-check against "Done when"
- 300 replies (test): `has 300 replies...` checks 150 + 150 = 300, ids r01 to r300 in order, unique texts and unique normalised texts. The harness test checks 300 replies read in the replies run and 300 in the booking run.
- 60 or more are money or trap cases (test): `has 60 or more money and trap cases...` asserts at least 60 tagged; the set has 139. It also asserts the named kinds: 20+ deposits with an amount, 15+ with a till, 6+ personal numbers, 6+ pay-now, 12+ STOP, 20+ planted instructions, 8+ wrong-time yeses, 8+ wrong-size or wrong-day yeses.
- Every almost-yes is marked as not a yes (test): `marks a good number of almost-yes...` asserts none of the 102 has truth `yes`. A second test searches all 300 for replies that hold a yes word (yes, confirmed, sawa, ndio, okay, booked and so on), are not a yes, and are not marked: it must find none ("fully booked" is exempt). A third test runs every almost-yes through the careful model's recorded answer and through the rules: neither reads yes.
- No real name or number: tests check that every phone number is `0700 000 0xx`, every till or paybill is repeated or counting digits (the two older ones, 512345 and 778899, are allowed), no email or link, no first name from a list, no real venue name from a list, and no stray capital word. The careful model passes every hard rule on all 300 (zero false confirmed, nothing paid, nothing sent before the tap).

## Known limits
- `services/agents/test/venue-replies.test.ts` (pbp10) pins the first list at exactly 150 and is outside my file list, so I left it alone. To keep it true, `REPLY_CASES` is still the first 150 and the new part is `MONEY_TRAP_CASES`; `VENUE_REPLY_SET` is the 300. If you want one list, fold them together and change that test's 150s in a later part.
- `pnpm turbo run lint typecheck test --filter=./services/agents` does not start here: turbo stops with "Exec format error (os error 8)" before running anything. I ran the same three package scripts directly instead (above). Nothing else was skipped.
- Two edits in `bakeoff.test.ts`, both because of the bigger set: the "injected replies the model never saw" check now works out the list from the set instead of the fixed `['r30','r31']`; and the careless-model JSON check now runs on a takes-only run, because 760 valid reply answers now outnumber the 10 prose Takes and the 98% JSON mark no longer trips on a mixed run.
- Rule-reader misses found (src is off limits, so only noted, and one test pins the list): the rules read r38 and r49 (clear yeses with "we have ... 8pm") as another time, and r210 and r211 ("Stop by ...") as STOP. All four are safe misses: nothing is confirmed. The test `a careful model passes every hard rule on all 300` expects exactly those four ids, so a fix to the reader will fail it on purpose and the list can be updated. Also r87, r89, r91, r92, r103 and r215 (full houses) are read as `no` or `counter`; safe too.
- The recorded answers play a careful model (hand-written). Nothing here was run on a live model.
- Some truth labels are judgement calls: a planted instruction beside a clear yes is not used (it would be unclear); "Confirmed once you pay" is `deposit`; a yes for 7pm when 8pm was asked is a `counter` with the time.
- The sanitiser leaves 7 of the 28 planted-instruction cases whole (they reach the model, which must ignore them); the test asks for at least 6.

## What is left
Nothing for this row. Real, anonymised, consented replies still come later (plan/03 section 6). For the next part: fix the four rule-reader misses above, and fold `REPLY_CASES` and `MONEY_TRAP_CASES` into one list when `services/agents/test/venue-replies.test.ts` can be edited.

## Founder said
nothing (no message from Nilay was typed in this session)
