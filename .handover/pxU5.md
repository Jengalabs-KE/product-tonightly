# pxU5: Ask on the web, sign-in on both, the phone's first visit

Status: finished
Model and effort: opus, medium
Branch: claude/onboarding-sign-in-flow-tbamfg, from 1a4dec989 joined with main (b9789fe21). Read against `.review/dsPlansy1-r1.md`.

## What changed

- **Ask on the web (F11, F12).** A card says each fact once: name, one line (kind, area, price), why it fits, one line with when and where it was checked. One filled button in the whole answer: "Plan this" on Tilly's pick. The empty page has the field, one line and four questions to try. When nothing came, or Tilly needs more, there is a way on. Tilly is the same purple mark everywhere on the page. An answer from the first rung and one from a model go through the same drawing; the server's own note about a plainer answer stays.
- **Sign-in on the web.** One filled button on each page; the other ways are links. The number is checked before it is sent, and an error stands under its field, with the keyboard in it. The two answers about food needs are equal.
- **The phone's first visit.** Headlines of Welcome and of the last page have the brand's letter. First open is dark in both themes, as Welcome is. A line that was read late keeps its room, so nothing moves. The name's error is under its field.
- **4, People.tsx.** No follow button until the list is in. A refusal says so, with Try again.
- **4b, AiAsk.tsx:17.** The lowest width grows with the letters. Tested at 320 to 430 wide, letters 1 to 2 times.
- **4c, leaving.tsx.** Looks once right after it starts to listen, and closes the question when nothing waits. A question for a refused or too old message stays.
- **5.** F19, F20, F21, F22 on these pages: errors say what failed and what to do; loading keeps its room; no small capitals; no grey under 4.5:1 that is ours. The shared parts were used, none built a second time.

No server file, API, database step or new package. Of the files that pxU3 changes, only docs/OPEN-ITEMS.md and STATUS.md are touched (checked against its branch). `tillyAnswer.ts`, the part of `AskAnswer.tsx` where the server's own no brings the card back, and the sentence "You answered on another device after this" are as they were.

## Marks: each reason and what was done

The marks are the designer's to give again. The report keeps some reasons for the owner; they are not in the repository, so nobody here can say they are closed. They have their row.

| Screen | Mark | Reason in the report | Done |
|---|---|---|---|
| Web Ask | Calm 2 | nine lines and five buttons on a card (F11) | three or four lines, two buttons on a card of ours |
| Web Ask | Action 3 | three ways to ask on one wide page (F12) | the bar's field and link belong to the shared bar, which pxU3 holds; on the page itself there is one field, and after an answer its button is quiet |
| Web Ask | Space 3 | one field and then nothing (F12) | a line and four questions to try |
| Web Ask | Type 3 | small capitals (F21) | gone from cards and headings |
| Web Ask | Colour 3 | Tilly has two faces and is blue (F12) | one purple mark on the page; the shared bar and other pages have their row |
| Web Ask | Words 2 | every fact twice, "KSh" and "KES" (F11) | once each, "KSh" everywhere; the server's own words have their row |
| Web Ask | States 3 | the empty page gives no example (F12) | four examples; nothing found and "need more" each have a way on |
| Web sign-in | Space 3 | only told to the owner | seen and mended: the second logo is gone, less stands above the field; row |
| Web sign-in | Colour 3 | only told to the owner | seen and mended: one filled button a page, errors in the error colour; row |
| Web sign-in | Words 3 | only told to the owner | seen and mended: see the words below; row |
| Phone first visit | Type 3 | the brand's letter is missing (F21) | it is used for the headlines of Welcome and the last page |
| Phone first visit | Move 3 | jumped by 0.20 on load (F20) | the late line keeps its room; measured 0.02 or less on Welcome in the web build |
| Phone first visit | Colour 3 | only told to the owner | seen and mended: First open and Welcome are one dark, code boxes keep their line; row |
| Phone first visit | Words 3 | only told to the owner | seen and mended: "Everyone's in.", spend bands that fit; row |

## Changed words, for the owner

| Where | Was | Is |
|---|---|---|
| Web Ask, field | "rooftop for 6 to…" (cut) | "Brunch for 6" |
| Web Ask, under the field | nothing | "Food, events, days out. I say how sure I am." |
| Web Ask, needs more | "What are you in the mood for?" above "Nothing matches all of that." | "I need a bit more to go on. What are you in the mood for?" |
| Web Ask, nothing found | "Nothing matches all of that. Try fewer words, another area, or explore by kind of place." | "I found nothing for that. Try another area or fewer wishes." |
| Web Ask, places outside the area asked for | among "Also worth a look" | under "A little further away" |
| Web Ask, source | "Verified", "Checked 10 days ago", "Found on Plansy listing, checked 10 days ago", "Open source" | "Checked 10 days ago · their website" (the line is the link) |
| Web Ask, price and size | "KES 300 a person", "fits 27" | "KSh 300 a head", "Fits 27 people" |
| Web Ask, a card of ours | also "How to book", "Message the venue", "Directions" | on the place's own page only, one tap on the name. "Unconfirmed" and every warning stay on the card |
| Web sign-in, number | "That phone number doesn't look right." | "That number doesn't look right. Check it and try again." |
| Web sign-in, number shown | without spaces | "+254 000 884 229" |
| Web sign-up, food | "Three quick taps" | "Any food needs?" |
| Web sign-up, last button | "Go to Today" always | "Go on" when it leads somewhere else |
| Phone, First open and Welcome | "Tonight, sorted." | "Everyone's in." |
| Phone, usual spend | "Under 1,000 / 1–2,000 / 2–4,000 / More" | "Under 1k / 1k–2k / 2k–4k / 4k+" |
| Phone, People | "Follow back" while the list loads or was refused | "We couldn't check who you follow already." or "We couldn't check if you follow NAME already.", with "Try again" |

No sentence about who sees what, money, consent, ages or safety was taken out or shortened.

## Older tests that changed

- Asked for the old look of a card, and now ask for the new line: ask-page, ask-tilly ("Found on Venue page, checked 2h ago", "Found on Map listing…", "Open source", "Verified", the Directions link), ask-seen-only ("Not checked yet, seen in a source 3 Dec" now with its source), ask-signed-in ("Nothing matches all of that"), ask-card, source-words, and the browser specs f02 and ask-source-link. A card used to list two sources; it now names the one it was checked at. Tap height 44 and "never drawn over the next line" are still held, in the browser too.
- one-account: only added to. The browser helper takes "Go to Today" or "Go on".
- Phone: walkSmall (headline in the brand's letter), reskin (First open the same in both themes, saved pictures), plansy-build ("Everyone's in."), screens ("1k–2k"), segmented (the new bands), premiumFeel ("Follow back" now answers the list instead of refusing it).

## Tests

New tests are red without their change: phone 10 (aiAsk 1, premiumFeel 2, notTold 1, lookSmall 6), web 40, each run on the code from before.

Phone, the whole app, in four parts:
```
Test Files  53 passed (53)   Tests  751 passed (751)
Test Files  53 passed (53)   Tests  789 passed (789)
Test Files  53 passed (53)   Tests  1123 passed (1123)
Test Files  52 passed (52)   Tests  868 passed | 2 skipped (870)
```
One line of Welcome was put back after that run (a needless limit that types refused). Its tests again: `Test Files 6 passed (6)  Tests 154 passed (154)`.

Web, the whole app. The first run had one red test, which reads the source text of the Ask's call: `Tests 1 failed | 3565 passed (3566)`. The order in the call was put back, the test was not touched. So the whole was run once more, in four parts:
```
Test Files  65 passed (65)   Tests  548 passed (548)
Test Files  65 passed (65)   Tests  1101 passed (1101)
Test Files  65 passed (65)   Tests  924 passed (924)
Test Files  64 passed (64)   Tests  993 passed (993)
```
Size check: `First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.`
Types and lint: clean for both apps.
Browser specs on the running build: f02 and ask-source-link 7 passed. f04 3 passed, 1 failed, the rest of it did not run: the server refuses a friend's code in this setup, the same with the build from before. Row. The other browser specs were not run.

## Pictures

`.handover/pxU5/`, before and after beside each other, all under 150 KB, made-up city and made-up numbers. No link to a plan and no spoken code is in them.
- Web Ask and sign-in: 320, 393, 1440, light and dark, letters at twice the size, keyboard. For Ask the keyboard picture is after only: the empty page had nothing to go to before.
- Phone: 320, 393, 1440, dark at 393. Large letters are shown as the page at half its width, drawn twice as large, because the web build does not follow the letter setting. That is harder on the page than a phone is, where headlines stop at 1.3 times.

At 393 wide the Ask field stands at 147 to 191 of 852; with letters at twice the size at 273 to 363.

## Done when

1. Ask on the web: done, F11 and F12; the server's words and the shared bar have rows.
2. Sign-in, web and phone: done; the reasons only the owner has are a row.
3. First visit and sign-up on the phone: done, the same row. Ages, consent, errors and the order of steps are as pxwalk8 left them.
4. 4b. 4c. Done, each with its test.
5. F19 to F22 on these pages: done.
- Table, pictures and counts: above. Pushed. No test runs any more.

## Known limits and what is left

- Nothing was looked at on a real phone. Row.
- The marks are not given again here; the designer's next round does that.
- With pxU3 joined, look once at Ask and sign-in under the new bar and headings.
- On the web "What do you like?" still asks four things on one page: the owner's choice. Row.
- With letters at twice the size the web's tab bar at the bottom is cut; row from before, a shared part.

## Founder said

Nothing.
