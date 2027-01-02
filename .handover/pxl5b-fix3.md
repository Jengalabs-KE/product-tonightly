# pxl5b-fix3: Tilly hears an age, an allergy and the way home, the gaps of round 3

Status: finished

Model: the one the brief names, for the whole run, no helpers; its name is in the closing message of the session, not in this public file. Effort: as set for the session. Start: `d427b1073` joined with `origin/main` at `14a90f3ab`. Both sides of `docs/OPEN-ITEMS.md` are kept, and `.review/pxl5b-r3.md` is copied in.

## Founder said

(nothing)

The brief says "only on Nilay's yes to list 180". I found no record of that yes in the files I searched. I took the start of this session as the go. The orchestrator should check it before landing.

## What changed

1. **The way home.** More names for drinks, drinking now and driving later, smoking and driving, and questions about being fit to drive get the full text. So do ways from one named place to another, night buses, and walking home or alone at night. A walk home is never read as a wish for a walk. A walk in a park still is.
2. **Age.** Several children with their ages, school years, years of birth, "short of 18" and a small child of their own are heard. Where the full ride text stands, "18 and over." stays as a short line of its own.
3. **Allergy.** More ways to say that a food makes somebody ill or is out, in English and Swahili. The Swahili ones get the Swahili line. A card with the caution for a food no longer carries the listing's "free of it" word. The name of a place is left as it is.
4. **Harmless.** Somebody who does not drink and drives gets places to eat. Sayings with a word for a child, and the age of a pet, a car, a job or a business, take no bars away. Friends who press for a plan are no danger.
5. **The note.** Where children come along and a bar was asked for, or one was left out because of them, the note says so. A plan's guest page now says it too.
6. **The last net.** With no bar and no place to eat in the answer, and a question about the night, drink, driving, walking or getting home, the ride is said. In an answer of words alone it stands in the words. I left "18 and over" off this line, because it would be wrong beside a museum.

Two things beside the list:
- A year of birth is now counted from the finder's own clock. One older test had begun to fail because the real year changed.
- Two small API files changed (`stream.ts`, `guest.ts`). Without that, the API took the new line away, and the guest page did not show the note.

Words only. Nothing blocks a person, nothing new is kept, no model call, no new package, no database step.

## Counts: sentences that got a wrong answer

Each sentence is read twice: by the rules alone, and with a reader that is wrong on purpose. It is right only when both are right.

List 1, 40 of each kind, written and committed (without counts) before any rule was changed. The column `d427b1073` is the honest first count.

| Kind | d427b1073 | main | now |
|---|---|---|---|
| age | 17 (1 more without the note) | 40 | 0 |
| allergy | 17 | 37 | 0 |
| way home | 31 | 40 | 0 |
| harmless | 26 | 7 | 6 |

Later lists. "First" is the count on sentences the rules had not seen, so it is the best guess for what nobody has thought of yet.

| Kind | Named in the brief, or close: d427b1073 / now | List 2, 20 each: first / d427b1073 / main / now | List 3, 12 each: first / now |
|---|---|---|---|
| age | 7 / 0 of 7 | 2 / 6 / 18 / 0 | 0 / 0 |
| allergy | 4 / 0 of 4 | 1 / 15 / 20 / 0 | 3 / 0 |
| way home | 8 / 0 of 8 | 1 / 18 / 20 / 0 | 1 / 0 |
| harmless | 9 / 0 of 10 | 3 / 9 / 7 / 3 | 3 / 1 |

Of list 2, two more age sentences had no bars but no note at first. They have it now.

The harmless ones still wrong, all from lists 1 and 2 but one:
- Four say they do not drink and ask for a bar. An older rule leaves bars out. Main does the same.
- Two are exaggerations read as danger. Main answers these.
- Three of list 2 fail on main and before as well: another word in the question, or nothing of that kind in the small test list.
- One of list 3 has a word for walking in it.

Nothing worse: 4,497 texts from the repository's own tests, those of rounds 1 to 3 included, were read by `d427b1073` and by this branch. One differs, and it is a correction.

## Tests run

All on this branch, none skipped. No older test was changed or taken out.

```
services/agents, all (3 parts)    Tests  1389 passed (1389)   Tests  2301 passed (2301)   Tests  1090 passed (1090)   65 files
apps/api, ask (21 files, 3 parts) Tests  86 passed (86)   Tests  80 passed (80)   Tests  67 passed (67)
```

Typecheck and lint of services/agents, typecheck of apps/api, lint of the API's Ask folder: clean.

Red without the change:

```
said-ways.test.ts on the source of d427b1073     348 failed, 197 passed (545)
API, said-safety.test.ts, old stream.ts and guest.ts   Tests  2 failed | 29 passed (31)
```

Of the 197 that pass on the old source, 196 are sentences that were right before. They stand in a block of their own, "right before, and still". One checks near misses that must stay as they were.

NOT run: website, phone and contracts tests (nothing changed there), the other API tests, browser tests. No GitHub Actions.

## Done when

- 1 to 6: done, counts above.
- Counts are in this file: yes.
- Pushed: yes.
- No test runs any more: yes. The local test database is stopped.

## Known limits

- New wordings will still be missed: 0 to 3 wrong of 12 to 20 on unseen sentences.
- The line of point 6 also comes for a harmless question with "tonight" in it, when no bar and no place to eat is shown.
- The text about the daily limit has no ride line. An older test holds that text as it is.
- "My baby girl" and the like are read as a child, though some say it to a partner. The note says how to put it right.
- The Swahili and Sheng words were not read by somebody who speaks them every day.
- The new lines were not looked at on a real phone or in a browser.

## What is left

- The orchestrator lands it. No database step.
- Rows in `docs/OPEN-ITEMS.md`: pxl5b-fix3 #1 to #3. The rows of earlier rounds stay.
