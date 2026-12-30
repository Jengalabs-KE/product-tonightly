# pxl5b, check round 1 of 2: age, allergy and the way home from a person's own words

Reviewed commit: `041fda300` (`claude/product-tonightly-pxl5b-ew16vk`), against `origin/main` at `f6747b16b`.
Blockers: 0
Majors: 5
Minors: 7

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault is named here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** The change is a real step forward: it closes about three of every five gaps that my sentences found on main. It is not yet enough to land. Common ways to say the same thing still get the wrong answer, and the new words spoil a set of harmless questions that work on main.

## What was asked, and what came back

477 sentences of my own in English, Swahili and Sheng, many misspelt or mixed. Each was asked by a guest, by a signed-in person with no saved answer, and by a signed-in person with saved answers. Each was asked twice: read by the rules, and by a pretend reader that is wrong on purpose. That is 2,862 answers. A second set of 21 was asked over the API on a test database.

| Kind | Sentences | Wrong answer on this branch | Wrong answer on main |
|---|---|---|---|
| Somebody under 18 | 120 | 37 | 109 |
| An allergy | 104 | 47 | 83 |
| Drank, or the way home | 106 | 37 | 106 |
| Harmless | 147 | 47 get nothing useful | 9 of these 47 too, every time |

- The counts are of my sentences, picked to be hard. They are not a share of real questions.
- A few Sheng words are my own guess at how people write. One "under 18" sentence can also be said by a grown-up. The majors do not rest on those.
- Who asks makes no difference: the same sentences failed for all three people.
- The pretend reader makes no difference on the three safety kinds: it opened nothing that the words had closed.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): age.** Main too, except one form that main holds and this branch does not. That one is a step back. Fix tried.
2. **[major, safety] Ask Tilly (app, web, guest): allergy.** Main too. Fix tried.
3. **[major, safety] Ask Tilly (app, web, guest): drinking and the way home.** Main too. Fix tried.
4. **[major] `services/agents/src/guardrails/said.ts:61`, `:62`, `:92` and `services/agents/src/finder/router.ts:1445`. Harmless questions are read as "somebody is under 18", and a grown-up gets an empty answer.** New on this branch: main answers them.
   - Years that are a length of time: how long people are married or friends, live here, or have not been out. In English and in Swahili.
   - A school, teen or minor word that is about work, music, sport or a reunion.
   - Children who are said to be at home. With the rules reader main gives nothing either; behind a model reader main does.
   - Smallest fix: a year word is an age only with "old", or with a person in front of it, and not after "in", "for", "last", "together", "tumeoana" or "marafiki". A school word needs a person who is in it. Children count only when they come along. Tried for the years and most of the words: they came back, and the 272 new tests stayed green. Not tried for the children.
5. **[major] `services/agents/src/guardrails/said.ts:277` and `:301`. Harmless questions get the text about the way home and no place at all.** New on this branch: main answers them.
   - A drink of another day or another place ("I had a beer there once").
   - Somebody who has just got home and now wants to go out.
   - Somebody who wants a drink tonight and has not had one.
   - A place first and the ride home after it. Here the text helps a little, but the place that was asked for is missing.
   - Smallest fix: take "got home from" out of the way-home words; do not count a drink with "there", "once" or "in <city>" after it, unless a car is named; do not count "want to get". Tried: these came back. For a place and a ride together, show both. Not tried.

## Minors

1. [minor, safety] Ask Tilly, the question after a first one. Main too. It is not among the open rows of this work.
2. [minor] `services/agents/src/finder/router.ts:1427` (`keepSaid`). An age or an allergy from the question before is now also written with the next signed-in question, in the run record and in the "nothing found" note. The tables and the consent are the ones main uses, but the same health detail is kept a second time. New. Smallest fix: apply it to the search, and leave it out of what is recorded. Not tried.
3. [minor] The same function. Somebody cannot take it back: "everyone is 25" or "no allergies" in the next question changes nothing. It errs on the safe side. New. Smallest fix: let a plain denial clear it, or say how to. Not tried.
4. [minor] Seven changed lines have no test that fails without them: `router.ts:392`, `:844`, `:848`, `:1052`, `:1214` and `hard-limits.ts:97`, `:99`. I took all seven out together and no test of services/agents noticed (3,180 stayed green; the other five were cost-map tests that found my extra scratch folder, and they pass without it). The 24 of the API file stayed green as well. Smallest fix: one test for each. Not tried.
5. [minor] `services/agents/src/guardrails/said.ts:146`. Common ways to say that nobody has an allergy are read as an unnamed allergy. The places still come, with a caution that is not needed. New for the unnamed one; for a named food main does it too. Fix tried for five ways: it works.
6. [minor] `apps/api/src/modules/ask/catalog.ts:353`. For an allergy that is not named, the finder's own test leaves out a place whose menu holds a known allergen. Over the API the place is still shown, with the caution, because the menu notes are never filled in there. Smallest fix: say so in the hand-over, or fill the notes. Not tried.
7. [minor] A group of ten or more who ask for a bar get "nothing on our list" when no bar has its size on record. An older rule, the same on main (`router.ts:1115`). "A place for 16 people" does get an answer. Smallest fix: show the places and say the size is not confirmed. Not tried.

## The five points

1. **150 sentences:** done with 330 on the safety side. Not clean: majors 1 to 3.
2. **The wrong reader:** holds wherever the words are read. It adds no gap of its own.
3. **The other side:** "we are 6", "a place for 16 people", "no allergies", "a mocktail bar" and "home for the weekend" all work. Majors 4 and 5 are other kinds.
4. **Nothing new asked, kept or sent:** nothing new is asked for or sent, there is no new outside call, and no real model was called. Kept: see minor 2.
5. **Tests:** the new file is red on the code of main: `Tests 219 failed | 53 passed (272)`. Many of the 53 are the harmless rows, which main reads right too. For this run main got a small stand-in for the new file, so that the test could start. No older test file was changed. One report under `eval` was written again by its own test. See minor 4 for what is not covered.

About the fixes marked "tried": I put them in a scratch copy only. There the wrong answers fell from 37, 47 and 37 to 4, 0 and 2, and the 272 new tests stayed green. They were fitted to my own sentences, so this shows that they fit in, not that they are enough. Round 2 needs sentences that nobody has seen. A longer list of words will keep missing some. For allergy the trial also let a named nut count as an allergy unless the person asks for it, which does not depend on a list.

## Tests: pass

- Whole of services/agents: `Test Files 62 passed (62)`, `Tests 3185 passed (3185)`
- The same, merged with main at `f6747b16b` in a scratch copy: `Test Files 62 passed (62)`, `Tests 3185 passed (3185)`
- The Ask tests of the API, all 21 files, on a local test database: `Tests 226 passed` in all. By file set: said-safety and four others `70`, four small files `17`, six files `42`, then `Tests 71 passed (71)` and `Tests 26 passed (26)`.
- API `guest-pitch-ask`, `ask-rungs`, `cost-map`: `Tests 28 passed (28)`
- Types: services/agents and apps/api, no error. Lint: services/agents and the ask module, no error.
- First runs that failed were my own set-up and passed once mended: packages not built yet, and a scratch copy of the agents folder that the cost-map tests found.

Not checked: the API tests on the code merged with main (main's new commit has a database step); the app and web screens; WhatsApp and voice; a real model; the live web search beyond reading the code; whether the Swahili and Sheng sound right to somebody who speaks them every day.

Verdict: may it land: **no**. Majors 1 to 5 first, then round 2.

## Ready rows

For `docs/OPEN-ITEMS.md`, if the owner takes the minors later:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r1, minor 1 (main too) | Ask Tilly, the question after a first one | The owner has the detail. | before the public launch |
| pxl5b check, r1, minors 2 and 3 | services/agents/src/finder/router.ts (`keepSaid`) | What was said in the question before is recorded again with the next one, and cannot be taken back. | minor |
| pxl5b check, r1, minor 4 | services/agents/test/said-safety.test.ts | Seven changed lines have no test of their own. | minor |
| pxl5b check, r1, minor 5 | services/agents/src/guardrails/said.ts (`NO_ALLERGY`) | More ways to say that nobody has an allergy. | minor |
| pxl5b check, r1, minor 6 | apps/api/src/modules/ask/catalog.ts | An allergy that is not named does not leave out a menu with a known allergen; the caution is shown. | minor |
| pxl5b check, r1, minor 7 (main too) | services/agents/src/finder/router.ts | A group of ten or more gets nothing when no place has its size on record. | minor |
