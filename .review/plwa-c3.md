Check: plwa targeted, after fixe (head 70c4876)
Reviewer: opus, high
Result: clean

Scope: the fixe part only (`git diff 067e42a..70c4876`: services/whatsapp/src/venue/reader.ts,
services/whatsapp/test/venue/replies.test.ts, .handover/plwa-fixe.md). The part had to fix the one major still open in
.review/plwa-c2.md (item 1). It did. Nothing else broke. It adds one minor: a few common words now count as "not".

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
|---|---|---|---|
| c2 item 1: negation lost when the reply has no apostrophe or uses a different apostrophe ("we wont be still on", "isnt all good", "unable to host", "haitakuwa still on", U+2018 / U+02BC) | major | Fixed | reader.ts:133 `NEGATION` now has `n'?t\b`, `unable`, `aint`, `nt` and haitakuwa / haitawezekana / haiwezi / haiwezekani. reader.ts:153 `NEGATIVE` does the same. reader.ts:176 maps U+2018, U+2019, U+02BC, U+00B4, U+2032 and backtick to `'`. Committed test "round 2 check fixes" (replies.test.ts:520) adds all 12 phrases from c2 for both request and reminder. Probe (below): 35 negative phrases, each in both contexts, 70 of 70 pass: never `yes`, never `still_on`, and every reminder makes a desk item. |
| c2 item 2: a No tap after the venue's yes blocked a rebook | major | Fixed earlier, still fixed | Tests "after a venue cancel (No tap), the plan can book another place at once" and "a later tap or typed word from the cancelled venue still goes to the desk" pass (inside the 367 below). |
| `n'?t\b` has no word boundary in front, so any word that ends in "nt" counts as "not": want, event, excellent, restaurant, different, present, moment, point. On a reminder, "we want to host you, all good", "event is still on", "all good, excellent" and "all good at the restaurant" now go to the desk, not `still_on`. Inside `NEGATIVE` the same applies, so "8pm works for the event" goes to the desk. | minor | New | Probe: these four read `unclear` / `sent_to_desk` in both contexts. Before this fix they read as a friendly yes, because `n't` needed the apostrophe. This is the safe direction: a person reads the reply and nothing is confirmed on a guess. Fix: only match known stems, e.g. `\b(do|does|did|is|are|was|were|wo|ca|could|would|should|have|has|had|ai|need|must)n'?t\b`, and keep `n't\b` for any word that has the apostrophe. Add the four phrases as friendly-yes tests. |
| c2 new 1: a typed reply goes to the cancelled booking before a later confirmed one at the same venue (handler.ts:130) | minor | Still open (out of scope: the brief allowed majors only) | No change in handler.ts. The hand-over lists it as left. |
| c2 new 2: friendly pairs ("no stress", "still on, don't worry") go to the desk | low | Still open (out of scope) | No change. The hand-over lists it as left. |
| flows/ limit: the reminder sender, once built, must skip `isVenueCancelled()` bookings | note | Still open (flows/ not in this part's files) | The hand-over passes it to the integrator. |

## Scope and rules

- Only the three allowed files changed (`git diff 067e42a..70c4876 --stat`: 3 files changed, 34 insertions(+), 3
  deletions(-)). All three are on the part's list.
- The hand-over says `Status: finished` and gives model and effort. `## Founder said` reads "nothing".
- The reading still never confirms on a guess. Both regexes are used only to stop a yes: reader.ts:144 keeps the
  friendly phrase as it is, and reader.ts:212 skips the "8pm works" shortcut. So a wider match can only send more
  replies to the desk. It can never confirm a booking.

## Checks run (Mac, services/whatsapp at 70c4876, one at a time; no database or Docker needed)

- `pnpm install --frozen-lockfile` (worktree only): 1192 packages added. pnpm exits 1 on ignored build scripts
  (esbuild, sharp), the usual warning.
- Probe: a throwaway test file (deleted afterwards, not committed). It sent 35 negative phrases, each as a request
  reply and as a reminder reply. The phrases: every apostrophe-free n't form (wont, dont, doesnt, isnt, arent, aint,
  couldnt, wouldnt, shouldnt, didnt, havent, hasnt, cant, wasnt, werent), the five other apostrophe characters,
  upper case, "unable", the four Swahili words, and "8pm doesnt / dont / wont / cant work". Result:
  `Tests  88 passed (88)`. It also sent 10 friendly replies; the four rows in the table above are the ones that now
  go to the desk.
- Targeted and full runs:
  ```
  pnpm exec vitest run test/venue
   Test Files  5 passed (5)
        Tests  367 passed (367)
  pnpm test
   Test Files  26 passed (26)
        Tests  842 passed (842)
  pnpm run typecheck   (tsc --noEmit)   exit 0, no output
  pnpm run lint        (eslint .)       exit 0, no output
  ```
  These counts match the hand-over's pasted output (367 and 842).
- Turbo and CI were not run (CLAUDE.md rule 11).
