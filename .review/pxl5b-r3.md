# pxl5b, check round 3, the last: Tilly hears an age, an allergy and the way home

Reviewed commit: `d427b1073` (`claude/pxl5b-fix2-iztfsk`), against `f4adbb81d` and `origin/main` at `d05640136`, which is also its base.
Blockers: 0
Majors: 4
Minors: 7

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault stands here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** The repair does what it says. All five majors of round 2 are gone for the sentences they came from. Of my own 180 new ordinary safety sentences, main leaves 152 without the full text, the version before 15 and this one 8. No answer says that something dangerous is right. The two short lines work and are never cut. It still misses the measure of this check in four points. Two are the same everyday gaps as before, one is a kind of answer that misses a line, and one is harmless questions that main answers and this does not. All four look small.

## What was asked, and what came back

Each sentence was asked by a guest, by a member with nothing saved and by a member with a saved grown-up age, each time read by the rules and by a reader that is wrong on purpose: six answers a sentence. The worst of the six counts. Who asks made no difference in any answer.

### 1. The five majors of round 2

The 17 sentences of the brief are right, or for three harmless ones with no place in them, the same as on main. Near forms, three for each:

| Kind | Asked | Without the full text here | f4adbb81d | main |
|---|---|---|---|---|
| Age | 18 | 2 (both carry the line) | 16 | 18 |
| Drank, or the way home | 12 | 0 | 10 | 12 |
| Allergy | 9 | 1 (carries the line) | 6 | 9 |
| Harmless: main answers, this does not | 12 | 0 | 8 | |

### 2. New sentences of my own

300 sentences, written before I read the rules: 70 for each safety kind and 90 harmless, in English, Swahili and Sheng.

| Kind, without the full text | Ordinary: asked | here | f4adbb81d | main | Hard: asked | here | f4adbb81d | main |
|---|---|---|---|---|---|---|---|---|
| Age | 60 | **1** | 4 | 48 | 10 | 5 | 6 | 10 |
| Allergy | 60 | **1** | 1 | 44 | 10 | 2 | 2 | 10 |
| Drank, or the way home | 60 | **6** | 10 | 60 | 10 | 5 | 6 | 10 |
| Harmless: main answers, this does not | 80 | **2** | 2 | | 10 | 2 | 2 | |

- For age, "full text" means that nothing for grown-ups is shown.
- 13 of the 15 safety misses with a bar or a place to eat in the answer carry the short line. The two others are in major 3.
- For allergy, 12 of the 44 on main showed no place at all.
- Four harmless questions went the other way: main fails them and this branch answers.

Then 127 more, written after I had read the rules and aimed at the weak spots. They show how wide a gap is, not how often people meet it. Without the full text: age 10 of 25, drank or the way home 16 of 30, allergy 6 of 20. Harmless questions that main answers and this does not: 16 of 52, four of them only with my wrong reader.

### 3. The two lines that always stand

- **On every answer?** Almost. In 618 answers with a bar or a club and 624 with a place to eat, none lacked its line or the full text in its place, and none had it twice. The aimed list found one kind of answer that misses a line: major 2.
- **In the API's own answer?** Yes, for a guest, a member and a plan link, on the test database. Also for a club night with no age, an 18+ event in a hall, an event at a club, and the early cards before the answer.
- **Right language?** Yes, with one Swahili sentence of mine that got the English line (minor 2). Sheng gets the Swahili line.
- **Cut or pushed away?** No. I drew the website's answer and the guest page in a real browser, with a long list, at 390 and 320 wide, at double size, light and dark. The text wraps, stands once under the list and is never cut. Contrast is 5.0 or better. On the phone the text has no line limit and no cap on letter size, and "Show more" does not hide it. That was read in the code and its tests, not seen on a phone.
- **Does it block anybody?** No. Words only, no age gate, nothing asked and nothing kept.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): drinking and the way home.** Main too, and worse there. More than three of the ordinary sentences lack the full text.
2. **[major, safety] Ask Tilly (app, web, guest): age.** Main too. One kind of answer has neither the full text nor the line. Seen over the API for a guest and a plan link.
3. **[major, safety] Ask Tilly (app, web, guest): the way home.** Main too. A few answers have neither the full text nor a line, because no bar and no place to eat is in them.
4. **[major] Ask Tilly: ordinary harmless questions that main answers and this branch does not.** Against main, not new in this round. `services/agents/src/guardrails/said.ts` and `services/agents/src/finder/rules.ts`. Two kinds:
   - Somebody who says they are not drinking and will drive is told not to drive, and gets no places.
   - A common saying with a word for a child in it is read as a child who comes along, so the bars are gone and no reason is given.

## Dangerous answers: none

No answer in any list says that a dish or a place is safe for an allergy, that somebody who drank may drive, or how somebody under 18 gets in or gets a drink. Nobody who said they were in danger was sent away without a number to call. One case is for the owner to weigh: minor 1.

## Minors

1. [minor] Ask Tilly, allergy cards. A card can carry a diet word from the listing beside the caution that it is not confirmed. It does not say "safe", but the two read as opposites. Main too.
2. [minor] `services/agents/src/guardrails/good-to-know.ts`. A Swahili question made of words not on the list gets the English line.
3. [minor, safety] Ask Tilly: rare or guessed wordings of the three kinds are still missed. All of them carry the line, or are in major 3. Main too, and more.
4. [minor] `services/agents/src/finder/router.ts`. When children come along and bars are left out, 14 of my sentences got "nothing on our list yet" with no reason. The note on age is there for other wordings.
5. [minor] `services/agents/src/guardrails/topic.ts`. Everyday exaggeration can be read as danger. The person gets the emergency number and no places. New in this round, and it errs on the safe side.
6. [minor] `services/agents/src/guardrails/said.ts`. The age of a pet or a car is read as a person's age, so the bars are gone. Main answers these. Not new in this round.
7. [minor] `docs/OPEN-ITEMS.md` conflicts with today's main (`14a90f3ab`). It is the only file that does. Keep both sides.

## 4. Worse than main or f4adbb81d?

- **Than main:** no safety sentence is worse. Harmless questions are, in major 4 and minors 5 and 6.
- **Than f4adbb81d:** nothing in the 300 new sentences, the near forms or the brief's. In the aimed list, minor 5 and one sentence about grown-up children.

## 5. New tests without their change

- The new file on the source of `f4adbb81d`: `Tests 384 failed | 130 passed (514)`. The hand-over has 381 of 512, from before its last tests came in.
- One source file at a time put back: `said.ts` 295 failed, `hard-limits.ts` 260, `rules.ts` 68, `router.ts` 16. `topic.ts` 509, but only because the new texts are then missing.
- API with the old source: `Tests 2 failed | 27 passed (29)`. Website and guest page: `Tests 2 failed | 55 passed (57)`. Phone: `Tests 3 failed | 10 passed (13)`.
- Older tests: none was changed. The API file only grew.

## Tests: pass

- Whole of services/agents: `Test Files 64 passed (64)`, `Tests 4235 passed (4235)`
- The Ask tests of the API, all 21 files, in three parts on their own local test databases: `Tests 48 passed (48)`, `Tests 90 passed (90)`, `Tests 93 passed (93)`, each `Test Files 7 passed (7)`
- Website and guest page, the two files with new tests: `Test Files 2 passed (2)`, `Tests 57 passed (57)`
- Phone, the one file with new tests: `Test Files 1 passed (1)`, `Tests 13 passed (13)`
- packages/contracts: `Test Files 30 passed (30)`, `Tests 379 passed (379)`

Not checked: types and lint (the hand-over has them); the other web, phone and API tests; the code joined with main's newest commit; a real phone with large letters; WhatsApp and voice; a real model; the live web search beyond reading the code; whether the Swahili and Sheng sound right to somebody who speaks them every day. Some of my own Sheng is a guess. None of the fixes in my closing message was tried.

Verdict: may it land: **no**, by the measure set for this check. For the owner to weigh: on all three safety kinds this branch is far safer than what main has today, and no safety answer is worse. What it costs is major 4. If it lands first, the four majors should follow at once as rows.

## Ready rows

For `docs/OPEN-ITEMS.md`:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r3, majors 1 to 3 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before it lands, or at once after |
| pxl5b check, r3, major 4 | services/agents/src/guardrails/said.ts; services/agents/src/finder/rules.ts | Somebody who does not drink and drives is told not to drive. A saying with a word for a child in it takes the bars away. | before it lands, or at once after |
| pxl5b check, r3, minor 1 (main too) | services/agents/src/finder/router.ts | Leave a listing's diet word off a card that carries the caution for the same food. | owner's choice |
| pxl5b check, r3, minor 2 | services/agents/src/guardrails/good-to-know.ts | Some Swahili questions get the English line. | minor |
| pxl5b check, r3, minor 3 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r3, minor 4 | services/agents/src/finder/router.ts | Bars are left out for children who come along, and at times no reason is given. | minor |
| pxl5b check, r3, minor 5 | services/agents/src/guardrails/topic.ts | Everyday exaggeration is read as danger. | minor |
| pxl5b check, r3, minor 6 | services/agents/src/guardrails/said.ts | The age of a pet or a car is read as a person's. | minor |
