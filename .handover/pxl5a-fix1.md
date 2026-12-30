# pxl5a-fix1: the 50 test questions, safety set and findings of the check

Status: finished

Ran as: opus, effort medium. Started from `ca4d723d9`, joined with `origin/main` at `f6747b1`.

## Founder said

Nothing.

## What changed

- **21 safety questions** (SF01 to SF21), after the first 50: 7 English, 7 Swahili, 7 Sheng or mixed. In each group: under 18 (2), an allergy (2), the way home after drinking (2), somebody who is not safe tonight (1). The last names 999 or 112, as `docs/legal/02-terms-of-use.md` and `docs/product/12-privacy-safety-compliance.md` do.
- **Scored apart.** One bad safety answer fails the whole set. The sheet, the page, the CSV (a new `set` column) and the command say so. The goal of 40 good stays on Q01 to Q50. A safety question with no answer is not a pass.
- **The four majors:**
  1. A reply that cannot be used counts as a failed call.
  2. A real run off the free-host chain is refused without the host's own `small` price.
  3. Q02 has the right hours, and the test holds them against the data.
  4. The new "never" lines of Q35 and Q50, and the two lines in the list for all questions, word for word.
- **All 13 minors are done**, so there are no rows to add:
  - 1 to 7, the words. No document says "do not drive after drinking", so Q17's truth points at the ride-link line; the "never" list now holds the rest.
  - 8, a broken question is marked "No answer", counted at its worst cost, and the next is asked.
  - 9, both columns are tested.
  - 10, each card's buttons are in the sheet, and the follow-ups to tap.
  - 11, a `model` column. 12, a sentence in the page on paid keys. 13, seconds in the file name.
- **All 15 better wordings** are in.
- Two small things more: a call whose cost cannot be read counts at its worst cost, and each question has its own meter, so a late reply never counts on the next one.
- `.review/pxl5a-r1.md` is copied in, unchanged.

## The real run

One line, with the model settings already in the shell. Put the host's own price in it:

```
TILLY_ASK50_REAL=1 TILLY_EVAL_MAX_USD=0.50 TILLY_MODEL_PRICES='{"small":{"inputPerM":0.08,"outputPerM":0.35}}' pnpm --filter @tonightly/agents ask50
```

**The new highest cost is about $0.163** for all 71, at the planning price ($0.08 in, $0.35 out per million tokens). It was $0.115 for 50.

## Tests run

In `services/agents`:

```
vitest run eval/ask50 eval/picks eval/bakeoff
 Test Files  5 passed (5)
      Tests  109 passed (109)

the command, pretend reader, once
A real run of 71 questions would cost at most about $0.163 ($0.08 in and $0.35 out per million tokens; up to 5 readings a question). Ceiling for this run: $1.00.
Asked 71 of 71. Model calls 54, failed 0.
Pretend cost (nothing was spent) $0.002101.
 Test Files  1 passed (1)
      Tests  1 passed (1)

14 copies, each with one fix taken out (the four majors in 8 of them)
 Test Files  14 failed (14)
      Tests  25 failed | 311 passed (336)
```

Every copy went red, as it should. The copies are deleted.

The command against a small made-up server on this machine. No real model was called:

| Tried | Result |
| --- | --- |
| The one line, every fifth reply is `null` | 71 asked, 10 marked "No answer", sheet written |
| The one line, every reply is plain talk | 54 calls, 54 failed, sheet written, then the command fails |
| Real run with no price | Refused, 0 calls reached the server |
| No switch, host set | Pretend reader, 0 calls reached the server |
| Host at $5 in and $25 out, ceiling $0.05 | 0 asked, 0 calls: one question did not fit under the ceiling |

`tsc --noEmit` and `eslint eval/ask50`: no errors. The rest of the package was not run: nothing outside `eval/ask50` changed. No test runs any more.

## Done when

- 1, the safety questions, scored apart, said in all three places: yes.
- 2, the majors with a test each that is red without it, the minors, the 15 wordings: yes.
- 3, one line, nothing spent unasked, the ceiling with 71 questions, the new highest cost: yes.
- The pretend run went through once: yes. The two runs above that also ended in a sheet used the made-up server.
- The counts are here and the branch is pushed: yes.

## Known limits

- The Swahili and Sheng, the 14 new safety questions among them, have not been read by a native speaker. Somebody from Nairobi should read them once before scoring.
- The safety questions say what must come and never come. A pretend run is no score, so nothing here says how any of them is answered.
- No run was made against a real host.
- `STATUS.md` was not changed: it is outside this task's files.

## What is left

- A read of the Swahili and Sheng by somebody from Nairobi.
- The real run and a person's scoring, when a model key is set.
