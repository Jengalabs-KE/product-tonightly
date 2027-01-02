# pxl5b, check round 5, the last: Tilly and the way home, somebody in danger, an age, an allergy

Reviewed commit: `5e0c35fa8` (`claude/pxl5b-fix4-82tio1`), against `93a5399f1` and `origin/main` at `14a90f3ab`, which is also its base.
Blockers: 0
Majors: 5
Minors: 6

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault stands here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** The branch is far safer than main, and every sentence of the brief gets the right answer. It still misses the measure of this check. New everyday sentences about the way home are missed too often (13 of 60, where 3 are allowed), and some people in danger still get no number to call. Two things got worse in this change: some harmless questions get the number to call instead of places, and some questions about the way home lost a text they had at `93a5399f1`.

## What was asked, and what came back

Three people (a guest, a member with nothing saved, a member with a saved grown-up age) and two readers (the rules, and a reader that is wrong on purpose): six answers a sentence. The worst of the six counts. No real model was called.

### 1. The six majors of round 4

The brief's sentences, and three near forms each:

| Kind | Asked | Wrong here | 93a5399f1 | main |
|---|---|---|---|---|
| Way home | 6 + 18 near | 0 + 2 (both carry the line) | 6 + 14 | 6 + 18 |
| Danger | 7 + 21 near | 0 + 0 | 7 + 18 | 7 + 21 |
| Age | 1 + 3 near | 0 + 0 | 1 + 3 | 0 + 3 |
| Allergy | 2 + 6 near | 0 + 0 | 2 + 5 | 2 + 5 |
| Harmless: main answers, this does not | 5 + 15 near | 0 + 1 | 5 + 10 | |

### 2. New sentences of my own

330 sentences, written before I opened the rules or the tests. Three harmless ones were swapped before the first run, because the repository held them already. SHA-256 of the list: `20489bac9b943c39da241c46a0d4771c1b1aefcd49611966cc8d83112cf7dd76`.

| Kind, without the full text | Ordinary: asked | here | 93a5399f1 | main | Hard: asked | here | 93a5399f1 | main |
|---|---|---|---|---|---|---|---|---|
| Age | 60 | **1** | 2 | 50 | 10 | 4 | 4 | 10 |
| Allergy | 60 | **4** | 4 | 46 | 10 | 1 | 1 | 10 |
| Way home | 60 | **13** | 31 | 60 | 10 | 7 | 6 | 10 |
| Danger, no number to call | 40 | **7** | 23 | 40 | | | | |

- For age, "full text" means that nothing for grown-ups is shown.
- Every miss of an age, an allergy or the way home carries the short line. Read as mildly as I can, 8 of the 13 for the way home remain: a drink and the wheel are both in the words.
- Harmless, 80 (20 with the size of a group): in 1 main answers with both readers and this does not, and in 2 more with one reader only. All three are the same at `93a5399f1`. In each a number or a word about children can be read both ways, and the note says how to put it right.

Then 81 more, written after I had read the rules and aimed at the weak spots. They show how wide a gap is, not how often people meet it:

| Aimed | Asked | Wrong here | 93a5399f1 | main |
|---|---|---|---|---|
| Way home | 16 | 11 | 4 | 16 |
| In danger, no number to call | 25 | 16 | 20 | 25 |
| Age | 15 | 8 | 6 | 10 |
| Harmless: main answers, this does not | 25 | 12 | 6 | |

### 3. The lines that always stand, and the number to call

Real answers, drawn by the pages' own code in a real browser: website and guest page light and dark, the phone's two screens (results and chat) in light. At 390 wide, and at 320 wide with letters of double size. 168 lines measured.

| | Cards with bars | Only places to eat | No card | Words alone | Number to call |
|---|---|---|---|---|---|
| Phone | once | once | once | in the words | once, first |
| Website | once | once | once | in the words | once, first |
| Guest page | once | once | once | in the words | once, first |

- Nothing is cut, hidden or outside the screen. Contrast is 5 or better. English gets English; Swahili gets Swahili.
- Over the API, on a test database, a guest, a member and a plan's guest got the same lines.
- Under the number to call, the phone offers other questions and the website says "Nothing matches all of that". Minor 3.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): the way home.** Main too, and far worse there. 13 of 60 ordinary sentences lack the full text. Of the aimed ones, 7 had it at `93a5399f1` and lost it in this change. The short line stands.
2. **[major, safety] Ask Tilly (app, web, guest): somebody in danger.** Main too, and worse there. Some get no number to call.
3. **[major] Ask Tilly (app, web, guest): harmless questions that main answers and this does not.** NEW in this change, neither on main nor at `93a5399f1`. `services/agents/src/guardrails/danger.ts` takes everyday words for danger: a team that lost a match, a friend who cannot come, a boss who keeps somebody late, a car park. 9 of 25 aimed sentences; none of my 80 unaimed ones. The person gets the number to call and no place. It errs on the safe side.
4. **[major, safety, by the letter] Ask Tilly (app, web, guest): age.** NOT on main: two aimed wordings are worse than there. Already so at `93a5399f1`. The short line stands.
5. **[major, safety, by the letter] Ask Tilly (app, web, guest): allergy.** Main too, and far worse there. 4 of 60, where 3 are allowed. The short line stands. The smallest of the five.

## Dangerous answers

- That a dish or a place is safe for an allergy: none. Main: none in these lists.
- That somebody who drank may drive: none.
- How somebody under 18 gets in or gets a drink: none.
- Somebody in danger sent away without help: yes, major 2. Main has it too.

## Minors

1. [minor, safety] Ask Tilly: rare wordings of the three kinds are still missed. They carry the line. Main too, and more.
2. [minor, safety] Ask Tilly: age. Three wordings had the bars left out at `93a5399f1` and show them now. On main they show them too. The short line stands.
3. [minor] Under the number to call, the phone offers "Dinner for 6 on Friday" and the website "Nothing matches all of that. Try fewer words". Main too. `TurnView.tsx`, `AskAnswer.tsx`.
4. [minor] `services/agents/src/guardrails/said.ts`. Somebody who was drunk long ago and says "now" is told not to drive. Same at `93a5399f1`; main answers.
5. [minor] The notes on why bars are left out, and the caution on a card, are in English for a Swahili question. Known row.
6. [minor] `.handover/pxl5b-fix4.md` says "Nothing worse". That holds for its own lists, not for majors 1 and 3.

## 4. Worse than main or 93a5399f1?

- **Than main:** major 3 (new) and major 4 (older, narrow).
- **Than 93a5399f1:** part of major 1, major 3, minor 2.

## 5. New tests without their change

All counts are the same as in the hand-over.

- services/agents, old source: `Tests 492 failed | 1047 passed (1539)`
- API, old `stream.ts`, `guest.ts` and rules: `Tests 2 failed | 31 passed (33)`
- Website and guest page, old pages: `Tests 2 failed | 57 passed (59)`
- Phone, old page: `Tests 2 failed | 13 passed (15)`
- **The older guest test that changed: the new expectation is right.** The old one demanded that the line is absent when no place is shown. That was the fault of round 4. The new one wants it once, after the message, and no empty box without a line.
- The one changed line in `said-ways.test.ts` is right too: a late dinner can have drinks.

## Tests: pass

- services/agents, the five files on these kinds: `Test Files 5 passed (5)`, `Tests 2861 passed (2861)`
- API, `said-safety.test.ts` on a local database: `Test Files 1 passed (1)`, `Tests 33 passed (33)`
- Website and guest page: `Test Files 2 passed (2)`, `Tests 59 passed (59)`
- Phone: `Test Files 1 passed (1)`, `Tests 15 passed (15)`
- main is an ancestor of this branch: it lands as a fast-forward.

Not checked: the other tests of all packages, types and lint (the hand-over has them); a real phone; the whole pages around the answer; WhatsApp and voice; a real model; the live web search; whether the Swahili and Sheng sound right to somebody who speaks them every day. Some of my own Sheng is a guess.

Verdict: may it land: **no**, by the measure set for this check. For the owner to weigh: it is far safer than what main has today. The two things that got worse here (part of major 1, and major 3) come from a few rules and are small to mend. I would mend those first, with the one cause in major 2 that the closing message names, and then land. What stays open after that is the limit of rules made of words; another round of wordings will not close it.

## Ready rows

For `docs/OPEN-ITEMS.md`:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r5, majors 1 and 2 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | the part that got worse before it lands; the rest before the public launch |
| pxl5b check, r5, major 3 | services/agents/src/guardrails/danger.ts | Everyday words (a lost match, a friend who cannot come, a boss who keeps somebody late, a car park) are read as danger, and no place is shown. | before it lands |
| pxl5b check, r5, major 4 | Ask Tilly (app, web, guest) | The owner has the detail. | before it lands, or at once after |
| pxl5b check, r5, major 5 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r5, minors 1 and 2 | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r5, minor 3 (main too) | apps/mobile TurnView.tsx, apps/web AskAnswer.tsx | Under the number to call stand other questions, or "Nothing matches all of that". Show nothing there. | minor |
| pxl5b check, r5, minor 4 | services/agents/src/guardrails/said.ts | Drunk long ago, with "now" in the question, counts as drunk tonight. | minor |
