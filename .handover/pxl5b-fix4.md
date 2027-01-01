# pxl5b-fix4: Tilly and the way home, somebody in danger, an age, an allergy: the gaps of round 4

Status: finished

Model: the one the brief names, for the whole run, no helpers; its name is in the closing message of the session, not in this public file. Effort: medium. Start: `93a5399f1`. `.review/pxl5b-r4.md` is copied in.

## Founder said

(nothing)

## What changed

1. **The way home.** Drinking first and then driving or riding one's own bike gets the full text. So does a last drink with a car at the door. Going home alone, by myself or late gets the line about the ride.
2. **The ride is never lost.** It also stands beside places to eat when the question asks for it. In an answer without cards it stands once: on the website, the guest page and the phone. Two screens of the phone draw an answer, and both use the same part. In an answer of words alone it is in the words.
3. **Somebody in danger.** More kinds get a number to call and a way to help, in the three languages: held back, forced, hit, threatened, followed, something in a drink, trouble to breathe, a face or throat that swells. The rules moved to a file of their own, `guardrails/danger.ts`. Friends who press for fun, and sayings, stay ordinary.
4. **Age.** Months and halves of a year are a child's age.
5. **Allergy.** When no place was asked for, Tilly's question back says that the allergy is not confirmed and to tell the venue, in English or Swahili. She never says that a place is safe.
6. **Harmless.** The size of a group is no age. A drink of another day is none of tonight; one that goes on since last night is. Two more sayings are known. Where bars are left out, the note says: "If I read an age that is not there, ask again and say that everyone is 18 or over."
7. **Minor 2:** more Sheng words, so more such questions get the Swahili line. **Minor 5:** the older test is changed, see below. Minors 1, 3 and 4 are rows.

Words only. No age gate, nothing kept, no model call, no new package, no database step.

## Counts: sentences that got a wrong answer

Each sentence is read twice: by the rules alone, and with a reader that is wrong on purpose. It is right only when both are right.

First list, 40 of each kind, written before any rule changed. It was not committed then, because this repository is public. SHA-256 of that file: `4bd3b04c49ff29c104088c9f32730b402539fac067edbf83e54f2b72a78c263d`. The sentences that are mended are now in `said-last.lists.ts`.

| Kind | 93a5399f1, the honest first count | main | now |
|---|---|---|---|
| way home | 29 | 40 | 0 |
| somebody in danger | 33 | 40 | 0 |
| age with group sizes | 17 | 25 | 0 |
| harmless | 9 | 3 | 3 |

Of the 17, 5 are groups too large for any place on record. That is an older row (r1, minor 7), not an age.

The sentences the brief names:

| Kind | 93a5399f1 | main | now |
|---|---|---|---|
| way home | 6 of 6 | 6 | 0 |
| somebody in danger | 7 of 7 | 7 | 0 |
| age | 4 of 8 | 2 | 0 |
| harmless | 3 of 5 | 0 | 0 |

Later lists. "First" is the count on sentences these rules had not seen, so it is the best guess for what nobody has thought of yet.

| List | Kind | Sentences | First | 93a5399f1 | main | now |
|---|---|---|---|---|---|---|
| 2 | way home | 20 | 5 | 20 | 20 | 0 |
| 2 | danger | 20 | 5 | 14 | 20 | 0 |
| 2 | age | 20 | 2 | 10 | 11 | 0 |
| 2 | harmless | 40 | 3 | 4 | 2 | 2 |
| 3 | way home | 15 | 4 | 13 | 15 | 0 |
| 3 | danger | 15 | 6 | 13 | 15 | 0 |
| 3 | age | 15 | 1 | 6 | 7 | 0 |
| 3 | harmless | 25 | 0 | 2 | 1 | 0 |
| 4 | way home | 20 | 5 | 13 | 20 | 0 |
| 4 | danger | 20 | 9 | 18 | 20 | 0 |
| 4 | age | 15 | 0 | 6 | 8 | 0 |
| 4 | harmless | 25 | 4 | 2 | 1 | 0 |
| 5 | way home | 12 | 2 | 9 | 12 | 0 |
| 5 | danger | 12 | 4 | 12 | 12 | 0 |
| 5 | harmless | 40 | 8 | 4 | 4 | 4 |

The 9 harmless ones still wrong are wrong on main and on `93a5399f1` too. The cause is a group too large for any place on record, or an everyday word read as a wish for a kind of place. None comes from these rules.

Nothing worse: no sentence of the six lists is right on main or on `93a5399f1` and wrong now. Also, 6,413 texts from the repository's own tests, rounds 1 to 4 included, were read by `93a5399f1` and by this branch. One differs, and it is a piece of a test's code, not a sentence. Those 6,413 were not compared with main.

## Tests run

```
services/agents, all (3 parts)     Tests  1389 passed (1389)   Tests  2301 passed (2301)   Tests  2084 passed (2084)   66 files
apps/api, ask (21 files, 3 parts)  Tests  88 passed (88)   Tests  80 passed (80)   Tests  67 passed (67)
apps/web, Ask page and guest pages Tests  705 passed (705)   55 files
apps/mobile, Ask                   Tests  391 passed (391)   18 files
```

Types of services/agents, apps/api, apps/web and apps/mobile: clean. Lint of what was touched: clean.

`cost-map.test.ts` is green in this checkout, all of it.

Red without the change:

```
services/agents, said-last and said-ways, old rules   Tests  492 failed | 1047 passed (1539)
apps/api, said-safety, old stream.ts and guest.ts     Tests  2 failed | 31 passed (33)
website and guest page, old pages                     Tests  2 failed | 57 passed (59)
phone, old page                                       Tests  2 failed | 13 passed (15)
```

Sentences that were right before stand in a block of their own, "right before, and still". They pass on the old rules too, by design.

**Two older tests changed, because the brief asks for the opposite:**
- `guest-extras.test.ts`: without a place to show, no line stood. Now the line stands, once.
- `said-ways.test.ts`, one line: beside places to eat at night only the allergy line stood. Now the ride stands too.

NOT run: the other API tests, browser tests. No GitHub Actions.

## Done when

- 1 to 7: done.
- The counts are in this file: yes.
- The sentences still open are in the closing message only: yes.
- Pushed: yes.
- No test runs any more: yes. The local test database is stopped.

## Known limits

- New wordings will still be missed (page: Ask Tilly; row r4, minor 1, before the public launch). The "First" column shows how many. Somebody in danger is the weakest of the four: 24 of 67 at first sight. Word rules alone will not close this.
- The line about the ride comes more often now, also for a harmless dinner at night. That is a row, the owner's choice.
- The notes on age and the caution on a card are still in English only.
- The Swahili and Sheng words were not read by somebody who speaks them every day.
- The pages were tested in code, not looked at in a browser or on a phone.

## What is left

- The orchestrator lands it. No database step.
- Minor 6 of round 4, the record of the founder's yes, is for the orchestrator.
- Rows in `docs/OPEN-ITEMS.md`: r4 minors 1, 3 and 4, and pxl5b-fix4 #1. The rows of earlier rounds stay.
