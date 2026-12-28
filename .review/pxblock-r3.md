# pxblock: blocking a person, round 3 (short check of the small repair)

Reviewed commit: 944551a24 (pxblock-fix2), against 5856adbab. Main 27ffd33b4 is inside. Main moved to c894e238b (WhatsApp join) while this report was being finished, so the join with that was made and tested too.

Blockers: 0

Majors: 0

Minors: 1

"Tried" means a throw-away test with made-up people. None of it is committed. This report is public, so triggers are given in general words. Line numbers are those of the reviewed commit.

The web's bill page now does what the phone does. A person who owes and gets no number keeps the whole pay box and can say they paid.

## Findings

1. **[minor] `apps/web/app/(consumer)/night/_night/SquareUpView.tsx:512`. The new line can send a person to a chat they can't write in.**
   - Trigger: somebody is in the split of a bill made before the night is over, then says they can't make it, still owes, and gets no number. On the web, the plan's chat has no message box for a person who is out (`apps/web/src/consumer/plan/Chat.tsx:67`). They read "Ask in the plan how to pay them." and can't. Found by reading the code.
   - It is a rare case. The pay box, "I've paid" and "I paid in cash" all work there. On the phone the message box is always there, so the line is true.
   - Smallest fix: leave the line out when the reader's own answer is "out", as the phone does for a plan that was called off. Or show the message box to a person who still owes. It can wait: a row in `docs/OPEN-ITEMS.md` is enough.

## Round 2, one by one

| Round 2 | Closed? | What was tried |
| --- | --- | --- |
| Major 1, the web's pay box | **Closed** | See the next part |
| Minor 5, how to get the number | **Closed**, but for finding 1 | The line shows only when there is no number and the person owes. The server takes a message in every state in which the web shows the bill. On the phone, a called-off plan leaves the line out |
| Minor 6, the clock read twice | **Closed** | Both times now come from one reading (code read). The file is green, 37 of 37 |
| Minors 2, 3 and 4 | Open, listed | Three rows in `docs/OPEN-ITEMS.md`, true to the report. The old pxblock row is out |

## Major 1, how it was tried

A real database with all 169 steps, and one bill with ten people. The API's own answers for each person were kept, then the web page was drawn from them with the code before and after the repair. Four runs: the bill made before the block and after it, each with the block made by the payer and by the other person.

- **Owes.** "Send KSh 1,000 to …", "their M-Pesa", the new line, the amount with "Copy amount", "I've paid" and "I paid in cash". No number, no "Copy number", no "this number".
- **Has said they paid, and has paid.** The page is the same as before the repair, letter for letter. No pay box and no new line.
- **Their payment did not arrive.** The box is back, with the note that it did not arrive. Tried with a payment refused before the block and one refused after it.
- **Taps on the page.** "I've paid" and "I paid in cash" each send one call, with the right bill and amount. The page then says it is waiting. When the browser won't copy, the page says "Select the amount above".
- **The payer.** Same page as before the repair, letter for letter, with the number.
- **Everybody else** (the organiser and four others in the bill). Same page with the old and the new code, letter for letter, with the number. A bill that was there before the block also reads the same to them before and after it.
- **After everything is settled.** Nobody sees a number, a pay box or the new line.
- **Does it give the block away?** Beside a person in the same place without a block, the pay box differs in two things: the number's own words, and the payer's name, which reads "Friend". The name is not from this repair. Main already hides it in the plan's list of people, and `.handover/pxblock.md` lists it. No words on the page say why. A person who compares two screens can still see that they differ, as round 2 said.

## New tests, red without their repair

```
Web, page as it was before               Tests  2 failed | 40 skipped (42)
Web, only the new line taken out         Tests  1 failed | 1 passed | 40 skipped (42)
Web, the line always there               Tests  1 failed | 1 passed | 40 skipped (42)
Phone, without the new line              Tests  1 failed | 1 passed | 111 skipped (113)
Phone, line also on a called-off plan    Tests  1 failed | 1 passed | 111 skipped (113)
```

With the repair in place, both files are green in the same runs. The clock repair has no such proof: that test was red only when a millisecond passed between two readings.

## Joined with today's main

- Main moved from 27ffd33b4 to c894e238b: joining a plan by WhatsApp message. It touches `apps/api`, so all API contract tests were run on the join.
- **One conflict, in `docs/OPEN-ITEMS.md`:** both sides added rows at the end. Keep both sets. No code file was changed by both sides.
- That commit adds no database step. It changes nothing the phone app or its tests read, so the phone's whole run was not repeated.
- The numbers of the three database steps, 20261224090200, 090300 and 090400, are **free**. Main's last is 20261224090100. Of the 828 branches with a commit since 21 December, only the three pxblock branches hold them. Look again on the day of landing.

## Tests: pass

On the join with today's main, c894e238b. The parts of the API ran at the same time, each on its own database. The contract parts hold plans-late-close and pxblock-places.

```
Web, whole run                           Test Files  228 passed (228)    Tests  2999 passed (2999)
Cost map (services/agents)               Test Files  2 passed (2)        Tests  61 passed (61)
API contract tests, part 1 of 3          Test Files  31 passed (31)      Tests  484 passed (484)
API contract tests, part 2 of 3          Test Files  30 passed (30)      Tests  438 passed (438)
API contract tests, part 3 of 3          Test Files  30 passed (30)      Tests  382 passed (382)
API, WhatsApp module                     Test Files  12 passed (12)      Tests  121 passed (121)
```

On 944551a24, which holds main 27ffd33b4, before main moved:

```
Phone app, whole, nothing beside it      Test Files  183 passed (183)    Tests  2819 passed | 2 skipped (2821)
Web, whole run                           Test Files  228 passed (228)    Tests  2999 passed (2999)
Web, first screens (part of its run)     67 measured, 0 over 300.0 KB
Cost map (services/agents)               Test Files  2 passed (2)        Tests  61 passed (61)
API, plans-late-close.test.ts            Test Files  1 passed (1)        Tests  37 passed (37)
API, pxblock-places.test.ts              Test Files  1 passed (1)        Tests  68 passed (68)
```

- The two API files first failed to start, because this session gave them the wrong database address. The counts here are from the run with the right one, each file on its own database.
- The biggest first screen, a plan's page, is at 299.3 KB of 300. This repair does not touch that page. The next change to it may go over.

## Not checked:

- A real phone, and the web in a real browser. The web page was drawn and tapped in a stand-in for one.
- A guest by link: read only. The guest page and its answer are not in this repair.
- Finding 1 was read in the code, not tried.
- Branches with no commit since 21 December, for the step numbers.
- Database rules, the API tests outside `test/contract` and the WhatsApp module, types, lint, and a full CI run. None was asked for here.
- What round 2 already checked and this repair did not touch.

## Verdict: may it land: yes

Major 1 is closed on the web, in both directions. Finding 1 is minor and can wait as a row.

At landing: rename the branch (decision 146), keep both sets of rows in `docs/OPEN-ITEMS.md`, and look at the three step numbers again.

## Row for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
|---|---|---|---|
| pxblock round 3, #1 | `.review/pxblock-r3.md`; `apps/web/app/(consumer)/night/_night/SquareUpView.tsx:512`; `apps/web/src/consumer/plan/Chat.tsx:67` | On the web, a person who owes on a bill with no number and has since said they can't make it reads "Ask in the plan how to pay them.", but has no message box there. Leave the line out for them, or show the box. | minor |
