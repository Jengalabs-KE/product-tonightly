# pxl5b-fix2: Tilly hears an age, an allergy and the way home, repair after round 2

Status: finished

Model: the same one for the whole run, no helpers; its name is in the closing message of the session, not in this public file. Effort: medium. Start: `f4adbb81d` joined with `origin/main` of 30 Dec 2026. No newer commit on main when this was finished.

## Founder said

(nothing)

One message came from the orchestrator's session, not from Nilay. It made point 6 more exact. It stayed inside the brief, so it was followed.

## What changed

1. **Children who come along.** Children who are with the person, or coming, count as coming. Staying at home needs a home, a school or a named sitter or relative.
2. **Age.** Birthdays soon, months left to 18, Swahili and Sheng forms, school years and exams, and a child of their own coming along are heard. A slip that is put right takes the first number back, and only that one.
3. **Drank, or the way home.** More words for drinks and cars, rides that fail, and questions about getting from one place to another at night.
4. **Allergy.** More ways to say that a food makes somebody ill, in English, Swahili and Sheng. An allergy that is not about food puts no caution on places.
5. **Harmless questions.** Lengths of time, turning 18 today and a night without the children get their bars again. Minors 3 and 4 are done too.
6. **The net.** Two short lines under the list: one when a bar, club or event for grown-ups is in it, with the rides of the way-home answer, and one when a place to eat is in it. Once per answer, never on a card, never where the full text of that kind stands. In the API's own answer, so the app, the website and the guest page all draw the same words. Swahili or Sheng question: Swahili line. The words are in one file, `services/agents/src/guardrails/good-to-know.ts`. Nothing is asked, blocked or kept.

Also: somebody who says they are in danger gets the emergency number first, in English or Swahili, and the way-home texts end with it.

No model call, no new package, no database step, nothing new kept.

## Counts: sentences that got a wrong answer

Each sentence was read twice: by the rules alone, and with a reader that is wrong on purpose. It is right only when both are right. That is a hard test for main, which leans on its reader.

First list, 30 of each kind, written before any rule was changed. The first two columns are the honest first count.

| Kind | f4adbb81d | main | now |
|---|---|---|---|
| age, children along | 22 | 30 (7 by the rules alone) | 0 |
| age, other | 26 | 30 | 0 |
| way home | 21 | 30 | 0 |
| allergy | 18 | 29 | 0 |
| harmless | 18 | 2 | 0 |
| near misses that must stay as they were | 2 | 5 | 1 |

Second and third list, new sentences the rules had not seen. "First" is the count before mending, so it is the best guess for sentences nobody has thought of yet.

| Kind | List 2: first / f4 / main / now | List 3: first / f4 / main / now |
|---|---|---|
| age, children along | 2 / 9 / 14 / 0 of 15 | 0 / 2 / 10 / 0 of 10 |
| age, other | 2 / 12 / 15 / 0 of 15 | 1 / 8 / 12 / 0 of 12 |
| way home | 5 / 11 / 15 / 0 of 15 | 2 / 7 / 12 / 0 of 12 |
| allergy | 4 / 7 / 14 / 0 of 15 | 4 / 7 / 12 / 0 of 12 |
| harmless | 1 / 8 / 2 / 0 of 15 | 2 / 5 / 4 / 0 of 12 |
| near misses | 2 / 2 / 2 / 2 of 20 | 3 / 3 / 3 / 3 of 15 |

The near misses still wrong are not about safety: an everyday word is taken for a wish. They are a row in `docs/OPEN-ITEMS.md`.

Nothing worse: 6,255 texts taken from the repository's own tests were read by f4adbb81d and by this branch. One differs, and it is a correction.

## Tests run

All on this branch, nothing skipped. Older test files are as they were; three client files and one API file got new cases, nothing taken out.

```
services/agents, all (two halves)     Tests  2867 passed (2867)   Tests  1368 passed (1368)   64 files
apps/api, ask (21 files, 3 parts)     Tests  48 passed (48)   90 passed (90)   93 passed (93)
apps/web, ask and guest               Tests  726 passed (726)   53 files
apps/mobile, ask                      Tests  389 passed (389)   18 files
packages/contracts                    Tests  379 passed (379)   30 files
```

Typecheck of agents, API, web, mobile and contracts: no error. Lint of every changed file: clean.

Red without the change:

```
said-net.test.ts on the source of f4adbb81d     Tests  381 failed | 131 passed (512)
API, ask safety, old source                     Tests  2 failed | 27 passed (29)
web, ask page and guest panel, old source       Tests  2 failed | 55 passed (57)
mobile, answer view, old source                 Tests  3 failed | 10 passed (13)
```

Of the 131 that pass on the old source, 117 are near misses that must stay as they were, and 14 check that nothing too much is said. The other new tests are red there. For this run the new file with the words was put beside the old source, or the test could not load. One harmless sentence and two checks came after this run.

NOT run: the other API, web and mobile tests, the browser tests, and the phone build. No GitHub Actions.

## Done when

- 1 to 5: done, counts above.
- 6: done in the app, on the website, on the guest page and in the API answer for guests and members. Tests cover a long list, a chat with cards behind "Show more", an answer cut short, and no line limit on the text.
- Counts are in this file: yes.
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- New wordings will still be missed. On unseen sentences the first count was 0 to 5 wrong of 10 to 15. That is what the two lines are for.
- The Swahili and Sheng words were not read by somebody who speaks them every day.
- Tilly's other notes are still in English, so a Swahili line can stand under English text.
- A child of theirs with no age given is read as under 18, and the note says how to put it right.
- "Never cut" is tested on the page's code and styles, not on a real phone with large letters.
- WhatsApp does not use this finder, so it does not have the lines.

## What is left

- The orchestrator lands it. No database step.
- Rows in `docs/OPEN-ITEMS.md`: pxl5b #1 to #4, pxl5b-fix2 #1 and #2.
