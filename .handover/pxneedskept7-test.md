# pxneedskept7-test

Status: stopped, commit replaced

The merge session that queued this task asked for the stop: bb5c8c767 is replaced and the result is not needed.

Model: sonnet. Effort: medium (as given in the brief).

## What changed
Only this file. No code, test or snapshot was changed.

## Tests run before the stop (on bb5c8c767, shared packages built first)
- Step 1, twoPeople.test.tsx alone, 10 times: all 10 passed, each `Tests 11 passed (11)`.
- Step 2, all phone tests once: `Test Files 2 failed | 165 passed (167)`, `Tests 2 failed | 2559 passed | 2 skipped (2563)`.
  1. me/__tests__/screens, "food details changed on another device are shown before anything is saved over them; a save that was kept without an answer is called saved".
     Expected: an element with the text "Peanuts" (line 669). Received: none; the page showed "Diet and faith: None saved", "Allergies: None saved", "Edit".
     Alone: failed 5 of 5 (`Tests 1 failed | 63 passed (64)`). The test is new on this branch.
  2. onboarding/__tests__/ageDeclared, "with the terms accepted, an account with no age answer goes on from its name".
     Expected: a call with ["/taste"]. Received: 0 calls.
     Alone: failed 1 of 5, then 0 of 20. On the starting commit 845407c874: failed 1 of 20.

## Done when
1. Done.
2. Done.
3. Not run (stopped).
4. Not run (stopped).

## Known limits
No .review report was written.

## Left
Nothing for this commit.
