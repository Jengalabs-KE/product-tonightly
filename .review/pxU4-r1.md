# pxU4, check, round 1 of 2

Reviewed commit: 6acc68816 (`oracle/pxU4-line`), against `origin/main` c4c1100f9, which is also where it parts from main. Read with `.handover/pxU4.md` and `.review/dsPlansy1-r1.md`. Report only: nothing was repaired.

How it was looked at: both trees built and run side by side with made-up data. Phone app (its web build): about 40 pages and states at 393 light, 320 dark, 320 with letters at twice the size and 393 dark. Web app: My account, its privacy page and sign-in, 12 states at 393 light, 320 dark, 320 with large letters and 1200 light.

## Blockers:

None.

## Majors:

**1. App, Ask, the permission before the first question. Major. New.**
`apps/mobile/src/features/ask/components/AiAsk.tsx:10-13` and `:31`. A privacy fault, so page and severity only here. The owner has the detail.
Smallest fix: show the agreed text open, in place of the two lines and "Read more", and keep the new card and its two equal buttons. Seen with the text open at 393 by 852: both buttons are still on the first screen. Tried in a running build, not repaired. Main shows the whole text at once; there the buttons are below the first screen.

**2. App, Ask, the answers: a find on the web reads like a checked record of ours. Major. New.**
`apps/mobile/src/features/ask/components/OptionCard.tsx:64-77` (`Proof`) and `:80-82` (`Doubt`).
Trigger: an answer with one of our own checked records and one find from the web with the mark "found". Both cards now end with the same line, "Checked just now · the ticket page". Nothing says that the second one came from the web and that Plansy has not checked it. The server adds no caution to such a find (`services/agents/src/finder/router.ts`, `liveTrust` and the caution for answers where nothing is confirmed). Main: "Verified" on the first, "Found" and "Found on the ticket page · checked just now" on the second. What is left is a grey sign in place of a green one, and no "Save". Tilly's own first words still promise to "tell you how sure I am".
By reading only: a record of ours with the mark "found" also lost that mark. Main said "Found" and "From" its source. It is milder: the server does say it was checked.
Smallest fix: in `Proof`, when `origin` is "live", say "Found on the ticket page · just now". Keep the one line and its link. The new test that wants no word "Found" (`aiAsk.test.tsx:64`) uses a record of ours and can stay; add one for a find on the web. No test holds this today.
Tried in a running build, both trees.

**3. App, Delete my account: the page says what is not so when it can not load. Major. New.**
`apps/mobile/src/features/settings/Data.tsx:190`, through `apps/mobile/src/features/me/ui.tsx:121-128` (`LoadError`).
Trigger: an account that waits to be deleted, and the date can not be read. The page says "Your votes and plans are safe." The same page says elsewhere that they go with the account. Main says only that it did not load.
Smallest fix: let `LoadError` leave that line out, and leave it out on this page. Tried in a running build, both trees.

## Minors:

1. **App, every error page, to a person not signed in.** `apps/mobile/src/features/explore/components/Parts.tsx:71`. "Your votes and plans are safe." is also said to somebody who has none. It is empty, not false: a page that only reads changes nothing. Fix: say it only when somebody is signed in. New here; main says it on its crash page. Tried.
2. **App, Explore, when nothing loads (F19 is not closed there).** `ExploreScreen.tsx:258`, `TrendingNow.tsx:56`. Five full errors under each other, each with a title, a reason, the safe line and "Try again". Main has five too, and smaller. Fix: one error for the page when all rows fail, as Today now does. Tried.
3. **Web, My account, privacy, when the answers do not load (F19).** `PrivacyScreen.tsx:155`, `PrivacyConsents.tsx:171`. The same error and "Try again" stand there twice. Main too. Tried.
4. **App, map at 320 with letters at twice the size.** `AreaMap.tsx`. The credit line lies over dots and area names, and the names lie over each other. Main too, and worse there. The hand-over says so. Tried.
5. **App, Explore at 320 with letters at twice the size.** The hint in the search field is cut to "Places, ever", with no dots. Main cuts it too. Tried.
6. **Web, privacy page, Contacts.** `PrivacyConsents.tsx:79`. For a person who said yes: "On now. Finding friends from contacts opens soon." The two sentences do not fit together. Fix: for a part that is not open yet, say "You said yes." Tried with a made-up answer.
7. **Web, privacy page, "What else you allow".** `PrivacyScreen.tsx:159`. "On now." or "Off now." is said at the tap, before the server has kept the answer. It is put right when the server says no. Main moved the switch in the same way, without words. Fix: words from the kept answer only. By reading.
8. **App, Today, "At the weekend".** `today/model.ts:26`. On a Friday the Friday after also counts. Fix: at most six days ahead. By reading.
9. **Agreed text and record.** The version kept with an answer stays the same while other words are in view. This goes away with the fix for major 1.

## The five questions

1. **Faults it calls closed.** So in the running builds: F3 (dots join, a tap goes in, "Show all" goes back), F5, F6, F7, F9, F18, F20 (two places are held). F21, F22 and F25: by their tests, which are red on main. F11 closed in form, with major 2. F8 closed for places and events; not for Ask answers (major 2). F19 closed on Today, not on Explore (minor 2).
2. **Changed sentences.** All read against what the server can give. Not so in one state each: majors 2 and 3, and minor 6. "Not answered yet." is so: without a yes the server sends nothing. "You are still signed in here, and nothing was signed out." is so. "may not be saved" and "couldn't save" follow what the server said. A plan that is not open to a person, or is gone, does not get the safe line.
3. **Sign-in and consent against main.** No file of sign-in, first visit, server or shared contract changed. The sign-in pages have the same words on both trees, phone and web. No page says whether an account exists. No code can be asked for or tried more often. A yes is given by the same tap as on main, and nothing is sent before it. "Allow and ask" and "Not now" are the same button: 160 by 44 each on one row at 393, 254 wide under each other at 320. The full text is there word for word behind "Read more", and in view at once on the web. What is in view before a tap on the phone: major 1.
4. **Shared parts.** Plan, vote, plans, home safe, square up, place, event, activity, settings, My account, first visit and phone number: same controls and same words as main in the working state. No page runs over its edge that did not on main. The web's privacy page did at 320 with large letters (180 over) and no longer does.
5. **Who sees more.** Nobody. No new data is asked for. One new key is kept on the phone (that Today had a plan card); it holds "1", is per person, and is cleared at sign-out.

**Look here first.** (a) Major 1; the buttons are equal. (b) Major 3 and minor 1. (c) "Source not recorded": no place or event looks surer, "Not checked yet · seen in a source" stays on each. "Found": major 2. (d) Safety: 18+ and "bring ID", "Not re-checked" and "postponed" stay on Today; "Sold out" is now on the picture. The help card with its two call buttons is in the same place when the home safe page can not load. The plan card has the same place and words.

## Tests: pass

- Phone app, whole: `Test Files  208 passed (208)`, `Tests  3432 passed | 2 skipped (3434)`.
- Phone kit, whole: `Test Files  35 passed (35)`, `Tests  1442 passed (1442)`.
- Web app, whole, in two halves: `Test Files  128 passed (128)`, `Tests  1586 passed (1586)`; `Test Files  128 passed (128)`, `Tests  1772 passed (1772)`.
- Size of the web's first screens: `First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 293.7 KB.`
- New tests on main's code: red, as they should be. Phone: `Test Files  5 failed | 1 passed (6)`, `Tests  9 failed | 10 passed (19)`. The one that passes is `optionProof`, an older test with one field more in its made-up data. Kit `letters`: `Tests  4 failed | 2 passed (6)`. Web: `Test Files  2 failed (2)`. `aiAsk` and `me-look` are red because the part they load is not on main, so they prove less than the others.
- Older tests: none is weaker for a thing that is still there. Three cases about the floating search button and one about counting the server's rows went with those things.

## Not checked:

- A real iPhone or Android phone. All pictures are of web builds.
- A screen reader.
- The database tests: nothing on the server or in the database changed, and no database runs here.
- Tilly's sheet over other pages, in a running build. It uses the same permission card, so major 1 holds there by reading.

## Verdict:

May it land: **no**, until majors 1 to 3 are repaired. Each is a few lines in one file. Round 2 needs only those three and their tests.

## Rows for docs/OPEN-ITEMS.md

| Source | Where | What | Weight |
| --- | --- | --- | --- |
| pxU4 round 1, major 1 | App, Ask, the permission before the first question; `ask/components/AiAsk.tsx` | The owner has the detail. Repair before this lands. | major |
| pxU4 round 1, major 2 | `apps/mobile/src/features/ask/components/OptionCard.tsx` (`Proof`, `Doubt`) | A find on the web reads like a checked record of ours. Say "Found on …" for it. Repair before this lands. | major |
| pxU4 round 1, major 3 | App, Delete my account; `settings/Data.tsx:190`, `me/ui.tsx` (`LoadError`) | The line on what is safe does not belong on this page. Repair before this lands. | major |
| pxU4 round 1, minor 1 | `explore/components/Parts.tsx` (`SAFE`) | Say what is safe only to a person who is signed in. | minor |
| pxU4 round 1, minors 2 and 3 (main too) | App, Explore; web, `/me/privacy` | When everything fails, one error, not five or two. | minor |
| pxU4 round 1, minors 4 and 5 (main too) | App, Explore and its map at 320 with letters at twice the size | The credit line and the area names lie over each other and over dots; the search hint is cut. | minor |
| pxU4 round 1, minors 6 and 7 | web, `/me/privacy` (`PrivacyConsents.tsx`, `PrivacyScreen.tsx`) | "On now." beside "opens soon"; and "On now." before the answer is kept. | minor |
| pxU4 round 1, minor 8 | `apps/mobile/src/features/tonight/today/model.ts:26` | On a Friday, the weekend also takes in the Friday after. | low |
