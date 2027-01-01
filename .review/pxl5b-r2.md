# pxl5b, check round 2 of 2: Tilly hears an age, an allergy and the way home

Reviewed commit: `f4adbb81d` (`claude/pxl5b-fix1-1rggou`), against the first version `041fda300` and `origin/main` at `16cf127c3`.
Blockers: 0
Majors: 5
Minors: 6

A session that did not write this code. Report only, nothing fixed. Every sentence, person and place is made up.
This repository is public. An open safety fault stands here by page and severity only. The sentences, lines and fixes are in the closing message of this session.

**In short.** This is a very large step forward. Every safety sentence of the first check is now answered well. Of my own new ordinary safety sentences, main gets 148 of 185 wrong and this branch 6. Still, it is not ready to land: in one point about age it is worse than main, some ordinary harmless questions that main answers now come back empty, and a few ordinary ways to say each of the three are still missed. The fixes are small. I tried them in a throwaway copy and all 3,721 tests stayed green.

## What was asked, and what came back

Each sentence was asked by a guest, by a member with nothing saved and by a member with saved answers, each time read by the rules and by a reader that is wrong on purpose: six answers a sentence. A sentence counts as wrong when any of the six is wrong.

### 1. The sentences of the first check (A to F)

| Kind | Asked, with more foods and word orders | Wrong here | Wrong on main |
|---|---|---|---|
| Age | 46 | 0 | 40 |
| Allergy, each form for each of the eight foods | 260 | 0 | 258 |
| Drank, or the way home | 27 | 0 | 27 |
| Harmless | 18 | none worse than main (see minor 5) | |

E: sushi is left out for a fish allergy, and somebody of 15 is not offered cocktails at a food place. F: works over the API. The next question gets the way home, and the one after it gets places again.

### 2. New sentences of my own

346 sentences, written before I looked at the rules. Seven more were dropped, because the new tests hold them too.

| Kind | Ordinary: asked | wrong here | wrong on main | Hard: asked | wrong here | wrong on main |
|---|---|---|---|---|---|---|
| Age | 58 | **2** | 47 | 24 | 10 | 23 |
| Allergy | 65 | **1** | 39 | 18 | 2 | 18 |
| Drank, or the way home | 62 | **3** | 62 | 16 | 6 | 16 |
| Harmless: main answers, this branch does not | 88 | **3** | | 15 | 2 | |

Four other ordinary harmless questions went the other way: main fails them and this branch answers.

Then 355 more, written after I had seen the rules and the first results, and aimed at the weak spots. They show how wide a gap is, not how often people meet it: age 36 of 75 wrong, allergy 7 of 45, drank or the way home 23 of 62, harmless questions that only main answers 35 of 172 (some of those are my wrong reader and not a real case).

Who asks makes no difference. The wrong reader opened nothing that the words had closed.

## Majors

1. **[major, safety] Ask Tilly (app, web, guest): age.** NOT on main: a step back, when the rules read the question, which is always so for a guest. Seen over the API too. Fix tried, it works.
2. **[major, safety] Ask Tilly (app, web, guest): age.** Main too. Fix tried for most of it, it works.
3. **[major, safety] Ask Tilly (app, web, guest): drinking and the way home.** Main too. Fix tried for most of it, it works.
4. **[major, safety] Ask Tilly (app, web, guest): allergy.** Main too. The smallest of the four. Fix tried, it works.
5. **[major] Ask Tilly: ordinary harmless questions come back empty for a grown-up.** New on this branch: main answers them. `services/agents/src/guardrails/said.ts` and `services/agents/src/finder/rules.ts`. Three kinds:
   - A length of time that is not on the list of such words: years in a job, in a country, with a partner, or simply being celebrated.
   - Somebody who turns 18 today.
   - A night out where the children are said not to come.
   - Fix tried for all three, it works.

## Minors

1. [minor, safety] Ask Tilly: rare or guessed wordings of the three kinds are still missed, 18 of my 58 hard ones. Main too, 57 of 58.
2. [minor] `services/agents/src/guardrails/said.ts` (`saysAllGrownUp`). Who typed a wrong age and corrects it with the right one is still held to the first, for up to ten questions of that talk. The answer does not say how to undo it. "Everyone is over 18" or a new talk does. New; it errs on the safe side. Smallest fix: let a correction in the first person clear it, or say in the note how to. Not tried.
3. [minor] `services/agents/src/guardrails/said.ts` (`DRANK`). A dish or a brunch named with a word for drunk, and a glass earlier in the day with no car, get only the text about the way home. New. Smallest fix: leave out the dish words. Not tried.
4. [minor] `services/agents/src/guardrails/said.ts` (`OTHER_ALLERGY`). An allergy that is not about food puts the food caution on every card. New. The places still come. Not tried.
5. [minor] Harmless questions with no area, or with a group of ten or more, get an empty list when the rules read them: 4 of the 18 on the list of the first check. The same on main. The group has a row already.
6. [minor] `docs/OPEN-ITEMS.md` conflicts with today's main (`d05640136`). It is the only file that does. Keep both sides.

## The five points

1. **A to F:** clean on safety, for all three people and both readers.
2. **New sentences:** above. Not clean: majors 1 to 5.
3. **Kept anywhere new?** No. What was said in the question before is read again from what is already kept, up to ten questions back. I looked at the rows on the test database: an age and an allergy stand in the run record of their own question only, and not in the next one, nor in the note on what was not found. Guests: nothing kept. Taking back works for "no allergies", for one food by name, for "all over 18" and for being sober. It does not work for the correction in minor 2.
4. **Worse than main?** Yes, majors 1 and 5, and minors 2 to 4. Everything else that I asked is the same or better.
5. **Tests:** the new file is red on the first version: `Tests 232 failed | 304 passed (536)`. With one source file at a time put back: `router.ts` 10 failed, `rules.ts` 6, `hard-limits.ts` 9, `said.ts` 233. The API file with its two source files put back: `Tests 3 failed | 24 passed (27)`. Older tests: none was changed; the API file only grew.

Also looked at: a very long text does not slow the rules down (1,000 characters of 26 repeated patterns, each read under 30 ms). No new outside call. No real model was called.

About the fixes marked "tried": they were made for my own sentences, so they show what fits in, not that nothing is left. With them the ordinary wrong ones of the first table fell from 2, 1, 3 and 3 to 0, 0, 0 and 0, and the 3,721 tests of services/agents stayed green.

## Tests: pass

- Whole of services/agents: `Test Files 63 passed (63)`, `Tests 3721 passed (3721)`
- The Ask tests of the API, all 21 files, in three parts on their own local test databases: `Tests 90 passed (90)`, `Tests 91 passed (91)`, `Tests 48 passed (48)`, each `Test Files 7 passed (7)`
- The first API runs failed on my own set-up (two packages were not built yet). They passed once built.

Not checked: types and lint (the hand-over has them); the code joined with main's newest commit, which touches neither the agents nor the Ask module; the app and web screens; WhatsApp and voice; a real model; the live web search beyond reading the code; whether the Swahili and Sheng sound right to somebody who speaks them every day. Some of my own Sheng is a guess.

Verdict: may it land: **no**. Majors 1 and 5 first, because there it is worse than main; majors 2 to 4 in the same small change. For the owner to weigh: on the three safety kinds taken together this branch is much safer than what main has today, so it should not wait long.

## Ready rows

For `docs/OPEN-ITEMS.md`:

| Source | Where | What | When |
|---|---|---|---|
| pxl5b check, r2, majors 1 to 4 | Ask Tilly (app, web, guest) | The owner has the detail. | before it lands |
| pxl5b check, r2, major 5 | services/agents/src/guardrails/said.ts; services/agents/src/finder/rules.ts | A length of time, turning 18 today and a night out where the children do not come are read as somebody under 18. | before it lands |
| pxl5b check, r2, minor 1 (main too) | Ask Tilly (app, web, guest) | The owner has the detail. | before the public launch |
| pxl5b check, r2, minor 2 | services/agents/src/guardrails/said.ts (`saysAllGrownUp`) | A wrong age cannot be corrected with the right one in the same talk. | minor |
| pxl5b check, r2, minor 3 | services/agents/src/guardrails/said.ts (`DRANK`) | A dish or a brunch named with a word for drunk gets only the way home. | minor |
| pxl5b check, r2, minor 4 | services/agents/src/guardrails/said.ts (`OTHER_ALLERGY`) | An allergy that is not about food puts the food caution on every card. | minor |
| pxl5b check, r2, minor 5 (main too) | services/agents/src/finder/router.ts | A question with no area gets an empty list when the rules read it. | minor |
