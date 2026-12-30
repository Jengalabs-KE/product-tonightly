# pxl5b: age, allergy and the way home from a person's own words

Status: finished
Model and effort: as the brief set them (effort medium). The closing message names the model; the repository does not.

## What guarded already

The saved answers of an account go into the finder before it searches, and every card is checked against them again.

| | Signed in, answers saved | Signed in, nothing saved | Guest (also on a plan link) |
|---|---|---|---|
| Age | covered by the saved age; typed words were partly open, now closed | only the typed words: partly open, now closed | the same |
| Allergy | covered by the saved list; typed words were partly open, now closed | only the typed words: partly open, now closed | the same |
| The way home | nothing stood here; now closed | the same | the same |

## What changed

- `services/agents/src/guardrails/said.ts` (new): reads age, allergy and the way home in English, Swahili and Sheng.
- `router.ts`: the way home is answered before any reader and before the day's count. Age and allergy are put in after whoever read the question, and the stricter one wins.
- `hard-limits.ts`: under 18 there is no bar, no nightlife, and no event in an 18+ venue. A place known to hold the allergen is never named as fit. Events carry the caution too.
- `rules.ts`: "we're 6", "tuko 6" and "watu 6" are people. More money words are read. A budget in the new words limits the picks, but does not make the rules skip the model.
- `apps/api/.../ask/catalog.ts`: "nuts" now covers both kinds of nut that a menu can be marked with.
- A number that can be an age or a number of people is held as an age, and the answer says how to put it.
- `eval/reports/rules-share-2026-12-04.md`: written again by its own test, because one more budget is now read.
- No model call, no new package, no database step. Nothing more is asked for or kept.

## Tests run

- Whole of services/agents: `Test Files 62 passed (62)`, `Tests 3185 passed (3185)`
- Ask tests of the API, in three parts: `Tests 90 passed (90)`, `Tests 88 passed (88)`, `Tests 48 passed (48)` (21 files)
- API `ask-rungs`, `cost-map` and `guest-pitch-ask`: `Test Files 3 passed (3)`, `Tests 28 passed (28)`. The cost-map tests of services/agents are in its count above.
- Types: services/agents and apps/api, no error. Lint: services/agents and the ask module of apps/api, no error.
- Red without the change: the first form of the table test on the code of main gave `Tests 143 failed | 90 passed (233)`. Some of the age rows were red only because the new note was missing, not because a bar was offered. The rows added after that were not run on main.
- No older test was changed.

## Done when

1. Age: closed, with tests in all three languages.
2. Allergy: closed, with tests in all three languages. The dish and the area are still read.
3. The way home: closed, with tests in all three languages.
4. Money words: closed, in a few lines.
5. Order 279: each of the three has at least three ways per language, and holds behind a pretend reader that is wrong on purpose, in the finder and over the API.
6. Counts are above, it is pushed, and no test runs any more.

## Rounds

Two. The second used 127 sentences the code had not seen: 20 of the 90 it should have caught were missed, and all 20 are mended. A list of words is never whole, so other ways to say it will still be missed.

## Known limits, and what is left

Four rows in `docs/OPEN-ITEMS.md` (pxl5b #1 to #4): the texts are in English only; a guest's words count for one question; the words need a daily speaker of Swahili and Sheng; an all-ages event is not always offered in place of a club.
"Under 18 bob" is read as an age: the safe side. On a plan link the note about age or people is not shown, but the limit holds.
Main moved by one commit while this ran. A trial merge of the first code commit showed no conflict; the tests were not run on the merged code.
