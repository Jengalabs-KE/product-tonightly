# pxblock: blocking a person, round 2 (check of the repair)

Reviewed commit: 5856adbab (the repair branch, pxblock-fix1), against 9fced21b5. Main 27ffd33b4 is already inside, and it is today's main.

Blockers: 0

Majors: 1

Minors: 5 (4 from this work, 1 already on main)

"Tried" means a throw-away test with made-up people, on a real database with all 169 steps run in order. None of that is committed. This report is public, so triggers are given in general words. Line numbers are those of the reviewed commit.

The repair does what round 1 asked on the API and on the phone. No name and no number crossed a block in any answer that was tried, except in one narrow case the hand-over already lists. What holds the landing is the web: the API now leaves the number out there too, and the web's bill page was not changed with it.

## Majors

1. **[major] On the web, a person who owes on a bill and gets no number loses the whole pay box.** `apps/web/app/(consumer)/night/_night/SquareUpView.tsx:507` (`&& number`), and the words at `:514`.
   - Trigger: the reader owes a share and shares a block with the person who paid. Tried by drawing the page with and without the number.
   - What happens: the page says how much they pay and to whom, and then nothing. "I've paid" and "I paid in cash" are gone, and so is the note that a payment did not arrive. They can't say that they paid. If the bill was there before the block, the box disappears from one look to the next, which can make somebody wonder.
   - The repair found and fixed this same gap on the phone. The hand-over does not mention the web. Before the repair the web page worked, because the number was always there.
   - Smallest fix: the same as on the phone. Take `&& number` out of the condition, show "their M-Pesa" (the page already has these words at `:44` and `:298`), hide "Copy number", leave out "this number, ", and add one test.

## Minors

2. **[minor, a listed limit] `apps/api/src/modules/plans/decided-by.ts:67`. One case still shows the name.** Trigger: the named person took the plan over, changed nothing in it, the timer decided it, and they have since passed it on. Tried: a reader across a block still reads the first name in an old line. The hand-over says so. Smallest fix: write the person's ID with the result when it is stored, and use that first.
3. **[minor] `apps/api/src/modules/plans/decided-by.ts:26, 47`. An earlier name with a full stop and a space in it is taken out only in part.** Trigger: the person changed their name since, and the old one was of the kind "J. Somebody". The first part stays and the sentence reads oddly ("J. The organiser picks."). With the name they have today, it is taken whole. A tie settled on a place whose own name holds the words of these sentences (such as "picks.") can also come out broken. Smallest fix: with finding 2, store the name as it was beside the ID, and take exactly that out.
4. **[minor] `apps/api/src/modules/plans/decided-by.ts:75-76`. The name of somebody who is not across a block can go too.** Trigger: two people who ran or decided the plan have the same first name, or the organiser changed their name since, and only the other one is across a block. That reader reads "The organiser" where the name could stay. Nothing leaks, and the sentence is true. Smallest fix: the same stored ID.
5. **[minor] `apps/mobile/src/features/night/screens/SquareUp.tsx:706, 713`. The new words don't say how to get the number.** They say "their M-Pesa" and "Send money, KSh 3,000". An open bill can't be made without a number, so in practice these words show only across a block (or on a very old bill). Nothing says why, but a person who compares with a friend's phone sees the difference. Smallest fix: one plain line, "Ask in the plan how to pay them", or list it as a known limit.
6. **[minor, not from this branch] `apps/api/test/contract/plans-late-close.test.ts:483`. A test that is red now and then.** "The closing time is at the start" reads the clock twice. When a millisecond passes in between, the closing time falls after the start and the API refuses it. Red once here, then green in 4 runs. The branch touches neither the file nor that rule. Smallest fix: read the clock once.

## Round 1, one by one

"Both directions": the one who blocked reads, and the one who was blocked reads.

| Round 1 | Closed? | Case tried, both directions | New test red without its repair |
| --- | --- | --- | --- |
| Major 1, the decision line | **Closed**, with minors 2 to 4 | Picked before and after the block; confirmed with no votes; a tie one person settled; a tie and the coin that name the organiser; a plan still open; opened again and decided by another person (each line for itself); the place changed afterwards. Plan view, chat, result page (line, summary, reasons) | Yes, 9 tests |
| Major 2, the number on a bill | **Half**: closed in the API and on the phone, not on the web page (major 1) | Bill made before and after the block. Read, "I've paid", "it hasn't arrived", a refused tap, the plan chat, the plan list and the person's own notices: no number in any | Yes, 4 tests, and 1 on the phone |
| Major 3, words | **Closed** | The hand-over and row 2 of the store checklist now say what the tests show | No test, words only |
| Minor 4, a Crew's link | **Closed** | A member opens their own Crew. Somebody outside is still refused. A member whom the owner blocked is taken out, also when the Crew gets a new owner (code read) | Yes, 2 tests |
| Minor 5, two notices | **Closed** | An option turned down; somebody can't make it. The other organiser still hears | Yes, 4 tests |
| Minor 6, "Ask for another place" | **Closed** | Kept and changed: held back in the same way, and the ask is closed | Yes, 2 tests |
| Minor 7, two places with no test | **Closed** | Both checks taken out again: red | Yes, 4 tests |
| Minor 8, the old-name test | **Closed** | One key, in one file, is on the list. Nothing wider | Yes, 1 test |

## What was looked at hardest

- **The name in every line that says how a plan was decided.** Every place that reads a stored result or a system chat line was searched. Three give the line out: the plan view, the chat and the result page. All three are covered, and the web uses the same three. No message to a phone holds the line. The other system lines ("The organiser moved this plan", "brought it back", "changed after a request") never had a name.
- **The number in every answer that holds a bill.** One function builds them all. A guest by link has no account, so no block. The payer's own chat line with the number is held back by the chat rule.
- **A third person sees what they saw before.** The whole answers (plan, result, chat, plan list, asks, bill) of a third member were compared before and after the block, letter for letter: the same. The organiser's too, for the plan.
- **Can the blocked person tell?** The bill differs from a third person's in the number alone, and in nothing once it is settled. No answer gives a reason. What they could notice is major 1 and minor 5.

## Also asked

- **(a) Getting past the name.** Tried on 11 sentences with 15 names and 6 pairs of places: one letter, common words ("The", "Pass", "This", "won"), two words, accents, emoji, an apostrophe, a full stop, the same as a place's name, and one that begins like another member's.
  - Today's name: 990 tries, 0 wrong.
  - A name since changed: 990 tries, 36 wrong, all with a full stop and a space in the old name (minor 3).
  - A wider run on today's names, with signs that mean something in a search pattern, broke one sentence only: a tie settled on a place named like one of the sentences (minor 3).
  - On the real database, 8 names both ways: right in all three places. Two people with the same name: minor 4.
- **(b) The new words where no block is involved.** They are not shown on a settled bill (nobody owes) or when the payer is gone (another screen). An open bill always has a number. That leaves only bills from before the number was kept, and there the words are right. See minor 5 for what they leave out.

## Joined with today's main

- Main is inside, so there is nothing to join and no conflict. Main has not moved since.
- `apps/api/src/modules/plans/routes.ts` is the one file both sides changed. The two changes do not touch each other.
- The numbers of the three database steps, 20261224090200, 090300 and 090400, are **free** on main and on every other open branch. Main's last is 20261224090100. Look again on the day of landing.

## Tests: pass

One test was red once and green when run again (minor 6). All on 5856adbab, which holds main 27ffd33b4. Each part had its own database.

```
Database rules (pgTAP), all 79 files     5944 ok, 0 not ok
API contract tests, part 1 of 3          Test Files  31 passed (31)             Tests  484 passed (484)
API contract tests, part 2 of 3          Test Files  1 failed | 29 passed (30)  Tests  1 failed | 437 passed (438)
API contract tests, part 3 of 3          Test Files  30 passed (30)             Tests  382 passed (382)
The red file again, with the line test   Test Files  2 passed (2)               Tests  70 passed (70)
Cost map (services/agents)               Test Files  2 passed (2)               Tests  61 passed (61)
Phone app, whole, nothing beside it      Test Files  183 passed (183)           Tests  2818 passed | 2 skipped (2820)
Web, night and bill pages                Test Files  9 passed (9)               Tests  140 passed (140)
Old name, store listing, age rating      Test Files  3 passed (3)               Tests  87 passed (87)
```

Without the repair:

```
pxblock-places, code before the repair   Tests  21 failed | 47 passed (68)
The two checks of minor 7 taken out      Tests  4 failed | 64 skipped (68)
Phone, a bill with no number             Tests  1 failed | 111 skipped (112)
Old name                                 Tests  1 failed | 4 passed (5)
```

- The contract files first failed to start, because the shared packages were not built yet. No test ran then. The counts above are from after the build.
- Types are clean in `apps/api` and `apps/mobile`.

## Not checked:

- A real phone, and the web in a browser. The web bill page was drawn as text.
- Real push and WhatsApp. The WhatsApp plan flow, which is not switched on, still builds a line with the organiser's first name and no block check (`apps/api/src/modules/whatsapp/adapters.ts:128`, from round 1).
- Lint, the messages package and the API tests outside `test/contract`, apart from the line test.
- The stored line still holds the name. Reading the tables directly, past the API, was not tried. No app does it.
- A full CI run.

## Verdict: may it land: no

Major 1 needs its small fix, or Nilay's word that it may stay as a listed limit. It leaks nothing. It leaves a person on the web with a bill they can't answer. Nothing else holds the landing. The next check needs to look at that one page only.

At landing: rename the branch (decision 146), look at the three step numbers again, and take the pxblock row out of `docs/OPEN-ITEMS.md` (line 74).

## Rows for docs/OPEN-ITEMS.md

Round 1's five rows need not be added: all five are fixed. Add the first row only if it lands without the fix.

| Source | File | Finding | Severity |
|---|---|---|---|
| pxblock round 2, #1 | `.review/pxblock-r2.md`; `apps/web/app/(consumer)/night/_night/SquareUpView.tsx:507, 514` | On the web, a person who owes and gets no number sees no pay box, so they can't say they paid. Show it as the phone does, with "their M-Pesa". | major |
| pxblock round 2, #2 | `.review/pxblock-r2.md`; `apps/api/src/modules/plans/decided-by.ts:67` | An organiser who took a plan over, changed nothing and passed it on is still named to a person across a block in an old line. Store who the line names with the result. | minor |
| pxblock round 2, #3 | `.review/pxblock-r2.md`; `apps/api/src/modules/plans/decided-by.ts:26, 47` | An earlier name with a full stop and a space in it is taken out only in part, and a place named like one of the sentences can break one. Store the name as it was. | minor |
| pxblock round 2, #4 | `.review/pxblock-r2.md`; `apps/api/src/modules/plans/decided-by.ts:75-76` | When two people who ran a plan share a first name, or one changed theirs, the name of the one who is not across a block can go too. Match by the stored ID. | minor |
| pxblock round 2, #5 | `.review/pxblock-r2.md`; `apps/mobile/src/features/night/screens/SquareUp.tsx:706, 713` | A bill with no number does not say how to get it. Add one plain line. | minor |
| pxblock round 2, #6 | `.review/pxblock-r2.md`; `apps/api/test/contract/plans-late-close.test.ts:483` | A test reads the clock twice and is red now and then. Read it once. Not from pxblock. | minor |
