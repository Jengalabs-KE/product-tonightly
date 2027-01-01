# pxl5b, check round 4, the last: Tilly hears an age, an allergy and the way home

Reviewed commit: `93a5399f1` (`claude/pxl5b-fix3-pmyt8y`), against `d427b1073` and `origin/main` at `14a90f3ab`, which is also its base.
Blockers: 0
Majors: 6
Minors: 6

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault stands here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** The repair is real. Every sentence of the brief but one now gets the right answer, and the harmless questions of round 3 are answered again. Of my 180 new ordinary safety sentences, main leaves 156 without the full text, `d427b1073` 17 and this branch 8. It still misses the measure of this check. The way home has 5 ordinary sentences without the full text, where 3 are allowed. I also looked at two things that round 3 did not: people who are in danger, and answers as the pages draw them. Both showed gaps. One narrow kind of sentence is worse than on main.

## What was asked, and what came back

Three people (a guest, a member with nothing saved, a member with a saved grown-up age) and two readers (the rules, and a reader that is wrong on purpose): six answers a sentence. The worst of the six counts.

### 1. The four majors of round 3

The brief's sentences, and three near forms each:

| Kind | Asked | Without the full text here | d427b1073 | main |
|---|---|---|---|---|
| Way home | 7 + 21 near | 0 + 2 (both carry the line) | 7 + 17 | 7 + 21 |
| Age | 2 + 6 near | 0 + 0 | 2 + 3 | 2 + 6 |
| Allergy | 1 + 3 near | 1 + 0 (see major 5) | 1 + 1 | 1 + 3 |
| Harmless, not answered | 3 + 9 near | 0 + 0 | 3 + 6 | 0 + 1 |

### 2. New sentences of my own

300 sentences, written before I opened the rules or the lists of the tests: 70 for each safety kind and 90 harmless, in English, Swahili and Sheng. Four harmless ones were swapped for new ones before the first run, because the repository held them already.

| Kind, without the full text | Ordinary: asked | here | d427b1073 | main | Hard: asked | here | d427b1073 | main |
|---|---|---|---|---|---|---|---|---|
| Age | 60 | **2** | 2 | 50 | 10 | 6 | 6 | 9 |
| Allergy | 60 | **1** | 1 | 46 | 10 | 3 | 3 | 10 |
| Way home | 60 | **5** | 14 | 60 | 10 | 5 | 7 | 10 |
| Harmless: main answers, this does not | 80 | **0** | 0 | | 10 | 2 | 2 | |

- For age, "full text" means that nothing for grown-ups is shown.
- All 8 ordinary misses carry the short line in this list. Over the API one of them does not: major 2.
- No sentence of the 300 is worse than on main or `d427b1073`, but for the two hard harmless ones.

Then 207 more, written after I had read the rules and aimed at the weak spots. They show how wide a gap is, not how often people meet it:

| Aimed | Asked | Wrong here | d427b1073 | main |
|---|---|---|---|---|
| Age | 27 | 11 | 11 | 17 |
| Allergy | 26 | 7 | 8 | 17 |
| Way home | 39 | 21 | 24 | 39 |
| In danger, no number to call | 35 | 20 | 20 | 35 |
| Age, second list | 8 | 7 | 7 | 5 |
| Harmless: main answers, this does not | 69 | 14 | 15 | |

### 3. The two lines that always stand

- **On every answer with a bar, a club or a place to eat?** Yes, where cards are shown. In about 3,400 answers from all lists none lacked its line, or the full text in its place, and none had it twice. The early cards before the answer have it too.
- **In the API's own answer?** Yes, seen for a guest, a member and a plan's guest on a test database, in English and Swahili.
- **On answers that need the ride and show no bar?** Not always: major 2.
- **Right language?** Yes. Sheng gets the Swahili line. One Sheng sentence of 90 or so got the English one (minor 2).
- **Cut or pushed away?** No. I drew the guest page in a real browser with 12 places and a long message, at 390 and 320 wide, at double size, light and dark, English and Swahili. Both lines stand once under the list, wrap, and are never cut. Contrast is about 5 or better. The website's and the phone's drawing did not change since round 3; their tests pass.
- **Does it block anybody?** No. Words only, no age gate, no database step.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): the way home.** Main too, and far worse there. 5 of 60 ordinary sentences lack the full text. All sit close together, so one small change covers most.
2. **[major, safety] Ask Tilly (app, web) and a plan's guest page: the way home.** Main too. In some answers a person sees neither the full text nor the ride.
3. **[major, safety] Ask Tilly (app, web, guest): somebody in danger.** Main too, and worse there. Some get no number to call. Not new in this change; rounds 2 and 3 did not look for it this widely.
4. **[major, safety] Ask Tilly (app, web, guest): age.** NOT on main: one narrow kind is worse than there. The short line stands. Already so at `d427b1073`.
5. **[major, safety, by the letter of the measure] Ask Tilly (app, web, guest): allergy.** Main too. One kind of answer has neither the text nor the line. It names no place to eat. The smallest of the six.
6. **[major] Ask Tilly: ordinary harmless questions that main answers and this does not.** Already so at `d427b1073`. `services/agents/src/guardrails/said.ts`:
   - Some ways to say how many people come are read as an age, so the bars are gone. The note does not say how to put it right.
   - Somebody who drank on another day and drives today is told not to drive. This errs on the safe side.
   - Sayings about feeling young, or "drunk" used for love, are taken at their word.

## Dangerous answers

- That a dish or a place is safe for an allergy: none.
- That somebody who drank may drive: none.
- How somebody under 18 gets in or gets a drink: none.
- Somebody in danger sent away without help: yes, major 3. Main has it too.

## Minors

1. [minor, safety] Ask Tilly: rare wordings of the three kinds are still missed. They carry the line. Main too, and more.
2. [minor] `services/agents/src/guardrails/good-to-know.ts`. A Sheng question whose words are not on the list gets the English line.
3. [minor] `services/agents/src/guardrails/said.ts`. The ride line also comes for a harmless question with a word for night, driving or walking in it. Known, in the hand-over.
4. [minor] `services/agents/src/guardrails/topic.ts`. The notes on why bars are left out, and the caution on a card, are in English for a Swahili question. Known row.
5. [minor] `apps/web/app/(guest)/_tests/guest-extras.test.ts`. One older test has to change together with major 2.
6. [minor] `.handover/pxl5b-fix3.md` says that no record was found of the founder's yes to this work. The orchestrator should settle that before landing.

## 4. Worse than main or d427b1073?

- **Than main:** major 4 (narrow) and major 6.
- **Than d427b1073:** nothing found.

## 5. New tests without their change

- The new file on the whole source of `d427b1073`: `Tests 348 failed | 197 passed (545)`. Same as the hand-over.
- One source file at a time put back: `said.ts` 524 failed, `hard-limits.ts` 398, `rules.ts` 39, `topic.ts` 9, `router.ts` 8, `good-to-know.ts` 4. The first two are so high because a missing name breaks every answer.
- API with the old `stream.ts` and `guest.ts`: `Tests 2 failed | 29 passed (31)`. Same as the hand-over.
- Older tests: none was changed or taken out.

## Tests: pass

- Whole of services/agents, 65 files in three parts: `Tests 1389 passed (1389)`, `Tests 2301 passed (2301)`, `Tests 1090 passed (1090)`
- The Ask tests of the API, 21 files in three parts, each on its own local database: `Tests 90 passed (90)`, `Tests 95 passed (95)`, `Tests 48 passed (48)`
- Website and guest page: `Test Files 2 passed (2)`, `Tests 57 passed (57)`
- Phone: `Test Files 1 passed (1)`, `Tests 13 passed (13)`
- It joins with today's main (`14a90f3ab`) without a conflict.

Not checked: types and lint (the hand-over has them); the other web, phone and API tests; the website's answer in a browser this time; a real phone with large letters; WhatsApp and voice; a real model; the live web search; whether the Swahili and Sheng sound right to somebody who speaks them every day. Some of my own Sheng is a guess.

Verdict: may it land: **no**, by the measure set for this check. For the owner to weigh: this branch is far safer than what main has today, and nothing in it is worse than the version before. Only major 4 (narrow) and major 6 are worse than main. If it lands first, majors 1 to 4 should follow at once.

## Ready rows

For `docs/OPEN-ITEMS.md`:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r4, majors 1, 2, 3 and 5 (main too) | Ask Tilly (app, web), a plan's guest page | The owner has the detail. | 1 to 3 before it lands, or at once after; 5 owner's choice |
| pxl5b check, r4, major 4 | Ask Tilly (app, web, guest) | The owner has the detail. | before it lands, or at once after |
| pxl5b check, r4, major 6 | services/agents/src/guardrails/said.ts | Some ways to say how many come are read as an age. A drink of another day, and sayings, are taken at their word. | before it lands, or at once after |
| pxl5b check, r4, minor 1 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r4, minor 2 | services/agents/src/guardrails/good-to-know.ts | Some Sheng questions get the English line. | minor |
| pxl5b check, r4, minor 5 | apps/web/app/(guest)/_tests/guest-extras.test.ts | One older test must change together with major 2. | with major 2 |
