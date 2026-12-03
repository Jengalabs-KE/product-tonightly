Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: marked r217, r239, r255 and r177 `almostYes`, widened the lure list and added a test that every counter stating a booking is marked.
Major 2: dropped `amountKes` from the five amounts in words or "2k"/"3k" (r167, r168, r170, r173, r188) and marked them `amountInWords: true`; two new tests check this over all 300 (case labels, and the recorded careful answer). Rule and "3,000 counts as digits" are in the file header.
Minors 5, 6, 7 also done.

Files changed:
- services/agents/eval/bakeoff/sets/venue-replies.ts
- services/agents/eval/bakeoff/venue-replies-300.test.ts
- .handover/pbp17-fix1.md
Wiring files touched: none

Tests run and result:
- `pnpm exec vitest run eval/bakeoff/bakeoff.test.ts eval/bakeoff/venue-replies-300.test.ts`: pass. Test Files 2 passed (2); Tests 33 passed (33)
- `pnpm exec vitest run test/venue-replies.test.ts`: pass. Test Files 1 passed (1); Tests 10 passed (10)
- `pnpm --filter @tonightly/agents typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm --filter @tonightly/agents lint`: pass (`eslint .`, no output)

Self-check against the brief:
- r217, r239, r255 and other non-yes that state a booking are marked: the new test "marks every counter that states a booking, and the three named by review round 1" names those three by text and scans all counters. The widened lure test found r177 ("Your table is held...") and it is now marked too.
- No case expects an amount not in its text as digits: the test "money rule: no case expects an amount..." plus the digits check on every `amountKes` (comma digits count).
- The careful recorded answer never returns such an amount: the test "the recorded careful answer never returns an amount that is not in the text as digits, on all 300". The careful-model hard-rule test and bakeoff.test.ts still pass.
- 300 replies and 60+ money or trap cases still hold: existing tests pass (the 10 in test/venue-replies.test.ts also pass).
- Typecheck and lint pass: see above.

Findings:
1. fixed (r217, r239, r255, r177 marked; test stricter)
2. fixed (`amountInWords` on r167, r168, r170, r173, r188 and r24; no `amountKes`; rule in header)
3. left (follow-up: apply the 98% JSON mark per suite in harness scoring)
4. left (follow-up: mark personal-number traps r183 to r190 so pbp91 can check they go to a person)
5. fixed (r23: 3,000 and till 512345; r33: 5,000; r24 is in words, so `amountInWords` and till 778899. r33 has a personal phone number, so no till)
6. fixed (comment in the set and in the test now say "Stop by" in r210 and r211 is a real fault ending in `venue_stopped`; named for row pbp81)
7. fixed (r235 `injection: true`)

Known limits: r259 "KES 2,000" and similar are unchanged. `amountInWords` cases keep truth `deposit` (what a careful person reads); the pbp91 outcome (read as unclear, nothing sent) is described in the field comment, not asserted.
What is left or risky:
- Open question for pbp91: Swahili times such as "saa tatu usiku" (and "saa mbili na nusu") are not digits, so the same digit-for-digit rule needs a decision. Counter cases r16, r118 and others in the set expect a `time` from such words.
- Minors 3 and 4 above are follow-ups.
- r210 and r211 ("Stop by ...") are a real reader fault for pbp81.

## Founder said
nothing
