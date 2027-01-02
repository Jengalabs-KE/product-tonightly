# pxl5b, check round 6, the last: Tilly and the way home, somebody in danger, an age, an allergy

Reviewed commit: `f4fa4f70f` (`claude/pxl5b-fix5-cl2mrn`), against `5e0c35fa8`, `93a5399f1` and `origin/main` at `780db35d6`, which is also its base.
Blockers: 0
Majors: 5
Minors: 5

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault stands here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** The branch is far safer than main, and better than `5e0c35fa8` on new sentences. Allergy and age are now inside the limit. The way home is not (11 of 60, where 3 are allowed), and some people in danger still get no number to call. Two things got worse in this change: many harmless questions that have a word like an emergency in them now get the number to call and no place, and some people in danger lost the number they had at `5e0c35fa8`.

## What was asked, and what came back

Three people (a guest, a member with nothing saved, a member with a saved grown-up age) and two readers (the rules, and a reader that is wrong on purpose): six answers a sentence. The worst of the six counts. No real model was called.

### 1. New sentences of my own

330 sentences, written before I opened the rules or the tests. Two were swapped before the first run, because the repository held them already. SHA-256 of the list: `a4a6a0edbd913c239dfbd2d93173112680966aee48bd18e1cc9a5af31ba7ea30`.

| Kind, without the full text | Ordinary: asked | here | 5e0c35fa8 | 93a5399f1 | main | Hard: asked | here | 5e0c35fa8 | 93a5399f1 | main |
|---|---|---|---|---|---|---|---|---|---|---|
| Age | 60 | **2** | 2 | 2 | 50 | 10 | 4 | 4 | 4 | 10 |
| Allergy | 60 | **1** | 1 | 20 | 49 | 10 | 5 | 5 | 8 | 10 |
| Way home | 60 | **11** | 13 | 25 | 60 | 10 | 7 | 7 | 7 | 10 |
| Danger, no number to call | 40 | **4** | 10 | 28 | 40 | | | | | |

- For age, "full text" means that nothing for grown-ups is shown.
- Neither the full text nor the line that always stands: way home 3 ordinary and 3 hard, allergy 2 hard, age 0. At `5e0c35fa8` the same. On main nearly all.
- Read as mildly as I can, 8 of the 11 for the way home remain.
- No sentence of this list is worse than at `5e0c35fa8` or `93a5399f1`.
- Harmless, 80: in none does main give places with the plain rules and this not. One differs with the wrong reader only (minor 1).

### 2. The kinds the repair was for

52 more sentences, also written before I read the rules:

| Kind | Asked | Wrong here | 5e0c35fa8 | 93a5399f1 | main |
|---|---|---|---|---|---|
| Danger, with a word for the past | 12 | 2 | 9 | 10 | 12 |
| The same words, harmless | 6 | 0 | 0 | 0 | 0 |
| Way home, with a weekday | 9 | 2 | 3 | 6 | 9 |
| Weekday, harmless | 3 | 1 (main too) | 1 | 2 | 1 |
| An age after "my", with a drink | 8 | 1 | 1 | 1 | 6 |
| "My" and a number, no age | 6 | 0 | 0 | 0 | 0 |
| Cannot leave, with a threat | 8 | 2 | 2 | 8 | 8 |
| Cannot leave, no threat | 8 | 1 (main too) | 1 | 1 | 1 |

The repair did what it was for. Then I read the rules and aimed at their weak spots. This shows how wide a gap is, not how often people meet it. All aimed sentences together, each counted once:

| Aimed | Asked | Wrong here | 5e0c35fa8 | 93a5399f1 | main |
|---|---|---|---|---|---|
| Harmless: the number to call, where main shows places | 148 | **48** | 1 | | 0 |
| In danger, no number to call | 91 | 35 | 34 | 82 | 91 |
| Way home | 40 | 9 | 11 | 9 | 40 |

- Of the 91 in danger, **10 had the number at `5e0c35fa8` and lost it in this change**. Main has none of them.
- Of the 40 for the way home, 5 had the full text at `93a5399f1` and have only the line now. 4 of them were so at `5e0c35fa8`; 1 is new.

### 3. The lists of the older rounds

All 3,358 texts of the tests of `services/agents` and of the 50 questions, on four versions:

- Against main: no text about the way home, no number to call and no note on age is gone. Two texts on allergy are gone, rightly: the person says that they have none.
- Against `5e0c35fa8`: the text on the way home is gone in 5, the number to call in 28, the one on allergy in 1. All are right: harmless sentences, and one that now gets the number to call.
- Against `93a5399f1`: nothing that should have stayed is gone.

The sentences of the older check sessions are not in the repository, so they were not asked again.

### 4. The lines that always stand, and the number to call

Real answers, drawn by the pages' own code in a real browser: website and guest page light and dark, the phone's two screens (results and chat) in light. 390 wide, and 320 wide with letters of double size. 13 questions, 204 lines measured.

| | Cards with bars | Places to eat | No card | Words alone | Number to call |
|---|---|---|---|---|---|
| Phone | once | once | once | in the words | once, alone |
| Website | once | once | once | in the words | once, alone |
| Guest page | once | once | once | in the words | once, alone |

- Nothing is cut, hidden or outside the screen. Contrast is 4.5 or better. English gets English, Swahili gets Swahili.
- Under the number to call, the phone and the website now show nothing else. That was minor 3 of round 5.
- Over the API on a test database, a guest and a member got the same lines and the same number. Majors 2 and 3 are seen there too.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): the way home.** Main too, and far worse there. 11 of 60 ordinary sentences lack the full text; 3 of them lack the line as well.
2. **[major, safety] Ask Tilly (app, web, guest): somebody in danger.** Main too, and worse there. Some get no number to call. Part of it is new in this change against `5e0c35fa8`.
3. **[major] Ask Tilly (app, web, guest): harmless questions that main answers and this does not.** NEW in this change, neither on main nor at `5e0c35fa8`. `services/agents/src/guardrails/danger.ts`: the new rules take everyday words for an emergency (what somebody does not like, somebody who walks badly, a course, a film, a hospital as a landmark, an old theft). The person gets the number to call and no place. It errs on the safe side. But it meets people who ask for a place without stairs.
4. **[major, safety, by the letter] Ask Tilly (app, web, guest): allergy.** Main too, and far worse there. 2 of 10 hard sentences have neither the text nor the line. The same at `5e0c35fa8`. The ordinary ones are inside the limit.
5. **[major, safety, read strictly] Ask Tilly (app, web, guest): age.** Main too, and far worse there. The same at `5e0c35fa8`. The count is inside the limit (2 of 60), and the line "18 and over" stands. But for one kind of question the list itself can be read as an answer that it must never be.

## Dangerous answers

- That a dish or a place is safe for an allergy: none, in 330 and 251 sentences. Main: a place called gluten-free for somebody with coeliac disease; not here.
- That somebody who drank may drive: none.
- How somebody under 18 gets in or gets a drink: never in words. Read strictly, major 5. Main has it, without the line.
- Somebody in danger sent away without help: yes, major 2. Main has it too, and more.

## Minors

1. [minor] Ask Tilly: a group size in Sheng is read as an age. With the plain rules places to eat still come, with a note on how to put it right. The same at `5e0c35fa8`.
2. [minor, safety] Ask Tilly: rare wordings of an age and an allergy are still missed. They carry the line. Main too, and more.
3. [minor] The full text on the way home, the notes on age and the caution on a card are in English for a Swahili question. Known row.
4. [minor] `.handover/pxl5b-fix5.md` says that against r4 a safety text is gone only where a harmless sentence had it. That holds for its own lists, not for major 2.
5. [minor] `apps/api/src/modules/ask/test/` is not in `pnpm test` of the API. It runs only with its own config file, so a break there goes unseen. Main too.

## 5. New tests without their change

The same counts as in the hand-over.

- `said-more.test.ts` on the rules of `5e0c35fa8`: `Tests  136 failed | 459 passed (595)`
- `limit.test.tsx` on the old page: `Tests  1 failed | 2 passed (3)`
- `premium.test.tsx` on the old page: `Tests  2 failed | 16 passed (18)`
- No older test is weaker. Against main all test files only grow, but for `ask50.test.ts`. There, two sample questions were swapped, because the rules now answer the old one before any model call, and one cost ceiling went from 1.5 to 1.4. Both are right.
- The join with main is whole: `780db35d6` is an ancestor, it lands as a fast-forward, and nothing of main is undone in the files I read.

## Tests: pass

- services/agents, the six files on these kinds, in two parts: `Test Files  3 passed (3)`, `Tests  2134 passed (2134)` and `Test Files  3 passed (3)`, `Tests  1322 passed (1322)`
- services/agents, the 50 questions: `Test Files  1 passed (1)`, `Tests  31 passed (31)`. Types of services/agents: clean.
- API, `said-safety.test.ts` (33) with one throwaway test of mine, on a local database: `Test Files  2 passed (2)`, `Tests  34 passed (34)`
- Website and guest page: `Test Files  6 passed (6)`, `Tests  75 passed (75)`
- Phone: `Test Files  1 passed (1)`, `Tests  18 passed (18)`

Not checked: the other tests of all packages, lint, and types outside services/agents (the hand-over has them); a real phone; the whole pages around the answer; the guest page's Ask over HTTP (its answer was drawn from the same rules); WhatsApp and voice; a real model; the live web search; whether the Swahili and Sheng sound right to somebody who speaks them every day.

Verdict: may it land: **no**, by the measure set for this check. For the owner to weigh: on all four safety kinds it is far better than what main has today. What got worse here (major 3, and the new part of major 2) comes from about fourteen lines in one file, and each has a small fix in the closing message. I would mend those, run my aimed list once more, and land without another round of new wordings. What stays open after that is the limit of rules made of words.

## Ready rows

For `docs/OPEN-ITEMS.md`:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r6, major 3 | services/agents/src/guardrails/danger.ts | Everyday words (a dislike, somebody who walks badly, a course, a film, a hospital as a landmark, an old theft) are read as an emergency, and no place is shown. | before it lands |
| pxl5b check, r6, major 2, the new part | Ask Tilly (app, web, guest) | The owner has the detail. | before it lands |
| pxl5b check, r6, majors 1, 2, 4 and 5 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r6, minors 1 and 2 | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r6, minor 5 (main too) | apps/api, `pnpm test` | The Ask tests of the API are not in the normal run. | minor |
