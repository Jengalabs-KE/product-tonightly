# pxl5b-fix1: Tilly hears an age, an allergy and the way home (repair after round 1 of 2)

Status: finished
Model and effort: as the brief set them (effort medium). The closing message names the model; the repository does not.
Started from the first version and joined with today's main, twice (main moved once while this ran).

## What changed

- `services/agents/src/guardrails/said.ts`: reads by kind, not sentence by sentence.
  - Age: numbers in words, halves and common misspellings; not yet 18 in any form; a class or a school with somebody in it; a number set apart from its person; a birth year. A length of time, and school as work, sport or a reunion, are not an age.
  - Allergy: a food named with a danger, a ban or a harm to the body, for each of the eight foods the rules know. Nuts that nobody asked for count too. More ways to say that nobody has one.
  - The way home: a drink taken together with a car, a ride asked for, or the way back. A drink of another day or place, a wish to drink, and having just come home are not "has drunk".
- `router.ts`: a place and a ride home give both. A drink said in one question holds in the next one. An age or an allergy from before steers the search and is not written again, not in the run record and not in the "nothing found" note. A plain denial takes it back.
- `rules.ts`: children count only when they come along. "For 15 years" is no longer read as 15 people.
- `hard-limits.ts`: sushi is fish. Somebody under 18 is not offered cocktails at a food place, nor an event about wine or beer.
- `apps/api/.../ask/stream.ts`: what a talk said before is worked out from what each question already keeps. No new field, no database step.
- `apps/api/.../ask/guest.ts`: on a plan link the ride is said beside the picks.
- `docs/OPEN-ITEMS.md`: rows for minors 6 and 7.
- No model call, no new package. Nothing new is asked for, kept or sent.

## New sentences, counted honestly

Written before the rules were looked at again, and run once. The writer of the rules also wrote these, so they are kinder than a stranger's.

| Set | Sentences | Wrong at the first run |
|---|---|---|
| 1, as the brief asks: age | 50 | 10 |
| 1: allergy | 50 | 8 |
| 1: drank or the way home | 50 | 7 |
| 1: harmless | 80 | 3 |
| 2, extra: the three kinds | 60 | 17 |
| 2, extra: harmless | 40 | 1 |
| 3, extra: the three kinds | 60 | 9 |
| 3, extra: harmless | 30 | 0 |

The rules were mended for 28 sentences of set 1, 17 of set 2 and 9 of set 3: 54 in all. All are read right now, but one harmless one in set 2, which finds no place and is not about these rules.
About one in seven of the last unseen safety sentences was still missed at first. A stranger's sentences will still find some.

- Harmless questions against main: 167 asked on both, by the rules and by a pretend reader. None got worse, 5 got better.
- 4,285 texts that stand in the repository's own tests and question sets: 7 were read otherwise than by the first version. 2 of those were mended; the rest err on the safe side or are not questions.

## Tests run

All on the code joined with main.

- The Ask tests of the API, all 21 files, in three parts on their own local test databases: `Tests 48 passed (48)`, `Tests 88 passed (88)`, `Tests 93 passed (93)`.
- API `ask-rungs`, `cost-map` and `guest-pitch-ask`: `Test Files 3 passed (3)`, `Tests 28 passed (28)`.
- Whole of services/agents, in two halves side by side: `Tests 2867 passed (2867)` and `Tests 854 passed (854)`, `Test Files 32 passed (32)` and `Test Files 31 passed (31)`. The cost-map test is in it.
- Types: services/agents and apps/api, no error. Lint: services/agents and the ask module, no error.
- The older test files are not weaker: `services/agents/test/said-safety.test.ts` is unchanged (272 pass), and the API's `said-safety.test.ts` only grew.
- Each of the seven lines of minor 4 was taken out alone in a scratch copy: a test went red each time.
- `guest-pitch-ask` failed twice in one earlier run (`Tests 2 failed | 26 passed (28)`). It looks for "123" in the answer, and a made-up place had got a random name with "123" in it; the second failure followed from the first. It passed 23 of 23 in two runs after that. Older than this work, not changed.

## Done when

1. Majors 1 to 3: mended by kind, in three languages, for every food in the rules, also behind a reader that is wrong on purpose.
2. Majors 4 and 5: mended. A place and a ride show both.
3. The next question of a talk, and minors 2 and 3: done, in the finder and over the API.
4. Minor 4: one test for each line. Minor 5: ten ways tested. Minors 6 and 7: rows written.
5. New sentences: counts above.
6. Pushed, and no test runs any more.

## Known limits, and what is left

- [minor] Ask Tilly, guest: each question of a guest stands alone, so nothing is carried to the next one. An older row, the owner's choice.
- [minor] Ask Tilly, signed in: a drink holds for one question, as the brief says. A talk is read ten questions back.
- [minor] Ask Tilly, signed in: a voice note does not say whether it follows on. Within an hour it counts as the same talk.
- [minor] Ask Tilly: over-caution is chosen on purpose where words can mean both.
- Swahili and Sheng were not read by a daily speaker (row pxl5b #3).
- Not run: the app and web screens, WhatsApp, a real model.
