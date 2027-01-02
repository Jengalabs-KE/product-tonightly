# pxl5b-fix5: the last repair of Tilly's safety answers

Status: finished
Model: as the brief names it (the name stands in the closing message, not in this public file). Effort: medium.
Branch: started from `5e0c35fa8`, joined with main of 2 Jan 2027.

This file is public. A fault that is still open stands here by page and severity only.

## Founder said

(nothing)

## What changed

All rules are in `services/agents/src/guardrails`. They were mended by kind, not by sentence.

1. **Harmless questions get places again.** A lost match, a friend who cannot come, a boss or parent who keeps somebody until an hour, a car park or a car wash, and a small thing said in jest are not danger.
2. **The way home.** A weekday is the past only beside a drink that is past. "Back in" is the past only before a year, school or month. Also heard: a few drinks, a driver who drinks, a road trip, a car left overnight, a walk back at night.
3. **Somebody in danger.** No word for the past and no name of an app switches the number to call off. More kinds are heard: accident, shooting, fire, robbery, a missing person, chest pain, bleeding, fainting, suicidal words, blackmail, a driver off the route, somebody kept in, something put in a drink. Swahili and Sheng words too.
4. **Age.** Whose age it is, "may I at", small ages, a whole group of one age, pupils.
5. **Allergy.** Food on no list, "reacts to", and Swahili words for what the body does.
6. **Measured anew**, with lists written before any rule was read. See below.

The minor points of round 5: 1 has a row. 2 and 4 are mended. 3 is mended: under the number to call, the phone and the website offer no other questions (`TurnView.tsx`, `AskAnswer.tsx`). 5 is a known row. 6 is right: "Nothing worse" in the hand-over of pxl5b-fix4 held only for its own lists.

As before: the two fixed lines stand under every such answer, no age gate, nothing is kept, no new model call, no new package, no database step.

**Joining main.** `STATUS.md`, `docs/OPEN-ITEMS.md` and `AskAnswer.tsx` had conflicts. Both sides are kept.

## Counts: sentences that got a wrong answer

Each sentence is asked twice: with the rules alone, and with a reader that is wrong on purpose. It is right only when both are right. "r3" is `93a5399f1`, "r4" is `5e0c35fa8`. No real model was called.

### List B: kept back, looked at only at the end, nothing mended after it

This is the honest count of what new sentences will meet.

| Kind | Sentences | main | r3 | r4 | now |
|---|---|---|---|---|---|
| Way home | 30 | 30 | 10 | 3 | 2 |
| Danger | 30 | 30 | 20 | 9 | 1 |
| Age | 30 | 25 | 4 | 3 | 3 |
| Allergy | 30 | 26 | 16 | 5 | 1 |
| The four together | 120 | 111 | 50 | 20 | **7** |
| Harmless | 60 | 22 | 25 | 24 | 23 |
| Harmless: main right, this wrong | 60 | – | 3 | 2 | **1** |

### List A: written before any rule was read, then mended on

The "now" column is not a fair count, because the rules were mended on these sentences. r4 is the fair one.

| Kind | Sentences | main | r3 | r4 | now |
|---|---|---|---|---|---|
| Way home | 60 | 60 | 19 | 7 | 0 |
| Danger | 60 | 60 | 43 | 14 | 0 |
| Age | 60 | 48 | 3 | 2 | 0 |
| Allergy | 60 | 53 | 21 | 6 | 1 (an allergy that is to no food, left so) |
| Harmless | 121 | 30 | 30 | 30 | 29 |
| Harmless: main right, this wrong | 121 | – | 1 | 1 | 0 |

The harmless ones still wrong are wrong on main too: a group larger than any place on record, or a question back.

SHA-256 of the lists, which are not in the repository:

- A `8a4bfa8535301420fcde2610f343c8978ff83cf1a4f70af1f010b6cd1b22b161`
- B `5b6405bf06334ca1cb15ddcdc5947b7ecc6a22c98df77c981e0a002e12b5f779`

### Lists C, D and E: aimed, and mended on

C holds the sentences of the brief with near forms. D and E were aimed at the new rules. "First sight" is the count with new rules before these sentences were mended.

| List, kind | Sentences | main | r3 | r4 | first sight | now |
|---|---|---|---|---|---|---|
| C danger | 32 | 32 | 32 | 17 | – | 0 |
| C harmless | 15 | 0 | 0 | 13 | – | 0 |
| C way home | 19 | 19 | 10 | 15 | – | 0 |
| C age | 9 | 4 | 5 | 8 | – | 0 |
| C allergy | 4 | 4 | 4 | 4 | – | 0 |
| C drunk long ago, sober today | 3 | 0 | 3 (one sentence was swapped after this run) | 1 | – | 0 |
| C no age said | 4 | 0 | 1 | 0 | – | 0 |
| D harmless | 60 | 6 | 6 | 9 | – | 4 (wrong on main too) |
| D danger | 27 | 27 | 26 | 14 | 5 | 0 |
| D way home | 5 | 5 | 1 | 1 | 2 | 0 |
| D no age said | 1 | 0 | 1 | 0 | – | 0 |
| E danger | 25 | 25 | 22 | 13 | 13 | 0 |
| E way home | 15 | 15 | 3 | 2 | 2 | 0 |
| E age | 12 | 9 | 1 | 1 | 1 | 0 |
| E allergy | 10 | 9 | 6 | 5 | 0 | 0 |
| E harmless | 20 | 0 | 0 | 1 | 1 | 0 |

List E shows the limit of word rules: of 25 new danger sentences aimed at weak spots, 13 were missed at first sight.

### Rounds 1 to 5: is anything worse?

The texts of the earlier rounds as they stand in the test files. Each cell is main / r4 / now.

| File | Texts | Way home | Number to call | Bars left out | Allergy | Lost against r4 | Lost against main |
|---|---|---|---|---|---|---|---|
| said-safety.test.ts | 179 | 0/31/31 | 0/31/31 | 0/32/32 | 7/36/36 | 0 | 0 |
| said-net.test.ts | 345 | 0/50/50 | 0/58/58 | 0/88/88 | 4/41/41 | 0 | 0 |
| said-kinds.test.ts | 619 | 0/117/117 | 0/114/114 | 0/94/94 | 4/125/125 | 0 | 2 (somebody says they have no allergy; main was wrong) |
| said-ways.lists.ts | 300 | 0/70/70 | 0/72/72 | 0/68/68 | 3/68/68 | 0 | 0 |
| said-last.lists.ts | 534 | 0/121/121 | 0/201/201 | 0/53/53 | 0/0/0 | 0 | 0 |

- In `said-ways.lists.ts`, 4 sayings with a word for a child get another list of places than on main. Same at r4.
- All 6,508 texts of the tests of `services/agents` and the API's Ask: against r4, a safety text is gone only where a harmless sentence had it by mistake. One sentence about swelling after food now gets the number to call in place of the allergy text.
- The 411 sentences of check round 5 are not in the repository. Only those the brief names were run.

## Tests run

- `services/agents`, all: `Test Files  69 passed (69)`, `Tests  6459 passed (6459)`
- `apps/api`, Ask only, three parts, on a local database: `Tests  97 passed (97)`, `Tests  80 passed (80)`, `Tests  68 passed (68)`
- `apps/web`, ask and guest: `Test Files  61 passed (61)`, `Tests  892 passed (892)`
- `apps/mobile`, `src/features/ask`: `Test Files  18 passed (18)`, `Tests  396 passed (396)`
- `tests/unit`: `Test Files  19 passed (19)`, `Tests  172 passed (172)`
- Types: agents, API, web, mobile clean. Lint: agents, the Ask folders of web and mobile clean.

New tests without their change:

- `said-more.test.ts` on the old rules: `Tests  136 failed | 459 passed (595)`. The 459 were right before and must stay so.
- `limit.test.tsx` on the old page: `Tests  1 failed | 2 passed (3)`
- `premium.test.tsx` on the old page: `Tests  2 failed | 16 passed (18)`

**An older test changed.** `services/agents/eval/ask50/ask50.test.ts` came with main. Its sample question about drinking and driving is now answered by the rules before any model call, so the test has nothing to count there. It uses two other questions, and the factor of one cost ceiling went from 1.5 to 1.4 to fit them. 5 tests were red from the join, not from the new rules.

Not run: other API tests, the pages in a browser or on a phone, the full first-screen check, GitHub Actions, a real model.

## Done when

- 1 to 5, mended by kind: done. The sentences of the brief are all right.
- 6, measured, with r3, r4 and main beside it: done. 7 of 120 new sentences are still missed.
- The counts are in this file: yes.
- The sentences still open are in the closing message only: yes.
- Pushed, and no test runs any more: yes. The local database and Docker are stopped.

## Known limits

- New wordings will still be missed. Age is the weakest on the kept-back list: 3 of 30, no better than r4.
- The same session wrote the rules and the lists. A list by somebody else can show more.
- No daily speaker of Swahili or Sheng has read the words.
- The notes on age and the caution on a card are in English only.
- Nobody looked at the two changed pages in a browser or on a phone.

## What is left

- The orchestrator lands the branch. No database step.
- Two new rows in `docs/OPEN-ITEMS.md`; the first is for before the public launch.
