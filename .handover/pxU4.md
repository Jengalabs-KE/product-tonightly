# pxU4

Status: finished

**Changed after round 1 of the check** (see `pxU4-fix1.md`). These lines below are no longer so: Ask shows the whole agreed text open, with no two short lines and no "Read more" (`AI_FACTS` is gone, so the owner has nothing to read there); an answer found on the web says "Found on the ticket page, just now"; "Your votes and plans are safe." is said only to somebody signed in whose account stays.

Kind build, effort medium, model model (one session, no helpers). Start: `oracle/pxwalk1-land` at 58fc73450 joined with `origin/main`. Review: `.review/dsPlansy1-r1.md` (copied in).

## What changed

| Point | What was done |
| --- | --- |
| 1 | Not in this piece. The first visit and sign-in were left as they are. They do share the kit, so their letters, hints and fields changed with it. |
| 2, Ask | The question field is always in view. The permission shows two short lines, "Read more" opens the full text, word for word as before, and "Allow and ask" and "Not now" are two equal buttons. Same version of the text, same stored answer, and nothing is sent before a yes. |
| 3, My account | One left edge, 16 inside, 32 between groups, one kind of switch. The privacy page has the same switch everywhere, and each says "On now.", "Off now." or "Not answered yet.". At letters twice the size nothing leaves the screen any more ("Only me" did). |
| 4, F5 F6 F7 F9 F11, map, F22 | See the table below. |
| 5, F19 F20 F21 F22 | One error at a time: what did not load, why, and "Your votes and plans are safe.". Loading keeps the room of the plan card and of two cards. System letters everywhere, the brand's letter for the display styles. No letter spacing, no small capitals, nothing under 12. Hints reach 4.5 to 1. |

A field on the web build had two focus rings; it has one. The names in the tab bar stop growing at 1.2 times, so they do not run into each other. The plan card grows with large letters, so its name is not cut.

## The goal: every mark under 4, its reason and what was done

The marks are the designer's to give again. This lists the reasons.

| Screen | Mark | Reason in the report | What was done |
| --- | --- | --- | --- |
| Web, My account | Calm 3, Space 3 | two left edges (F18) | One edge at 16, on both pages |
| | Type 3 | two letter styles (F21) | One style on both pages. The bar and the foot of the page: row |
| | States 3 | the general error text (F19) | The error stands beside what was tapped, says what was not done, and that the rest is as it was |
| App, Today | Calm 3, States 2 | empty rows (F6); two errors at once (F19) | An empty row is not drawn. All empty: "Quiet around here right now." with "Ask Tilly". One error |
| | Words 3 | "18:30" beside "6:30pm" (F7) | One clock. A reason only when it says something new. An event once. Rows from the server that follow the day: row |
| | Move 3 | jumped by 0.20 (F20) | Room is kept for the plan card and two cards. The very first load: row |
| App, Explore | Calm 2, Space 2 | five rows of controls, an empty block, a floating button (F5, F9) | Title with area, one search field with the filters in it, one row of kinds. No empty block, no floating button |
| | Action 3 | two ways to search (F5) | One field. The search page opens from the filters |
| | Colour 3 | the date on a card 3.32 to 1 (F22) | Already closed for the date: it stands on its own line, not on the picture. What is still on a picture is white on a solid dark tag |
| | Words 3 | "Source not recorded" (F8) | Left out, as is "Found". "Unconfirmed" stays |
| | States 3 | the empty block (F9) | Not drawn |
| App, Map | Calm 3, Action 3, Space 3 | controls take the top half, pins overlap (F3, F9) | The map starts at 152. Dots nearer than 44 join in one circle with a number; a tap goes in, "Show all" goes back. Each dot has 44 to tap |
| App, Ask | Calm 3, Words 3 | told to the owner | Point 2 above, and four-line answers (F11) |
| | Colour 3 | hint 4.36 to 1 (F22) | The darker grey, measured by a test |
| App, My account | none | all 4 or more | Kept |
| App, First visit and sign-in | | | Another piece |
| Kit, seen on Plan | Type 3, Colour 2 | small capitals (F21); "In" is purple (F25) | Both closed in the kit |

## Changed words, for the owner

| Where | Before | After |
| --- | --- | --- |
| Ask, permission (new lines) | the full text only | Line 1: the question and its details go to an outside AI service, search words to a search service, and they may keep them. It names the same services as the full text; the exact words are `AI_FACTS` in `ask/components/AiAsk.tsx`. |
| | | "We don't send your name, phone number or contacts. Please leave personal details out." |
| | | "Read more" / "Show less" (the full text is unchanged) |
| Error, all app pages | Something went wrong / That didn't work on our side. | We couldn't load Today (this plan, your plans, this) / the reason / Your votes and plans are safe. |
| Today, both parts failed | two errors | one error, and "For you didn't load either." |
| Today, nothing to show | a heading and "Nothing yet" for each row | Quiet around here right now. / Try another area or ask Tilly. / Ask Tilly |
| Plans, empty (kit) | Nothing on tonight. Yet. | Nothing planned. Yet. / Start one and send the link to your crew. |
| Explore, search hint | Search places, events, areas | Places, events, areas (a screen reader still hears the longer one) |
| Explore, map button | List / Map | Show the map / Show the list (spoken) |
| Map | Tap a pin | Tap a dot to see it here. |
| Map | – | Show all |
| Cards | Source not recorded; Found | left out |
| Ask, answers | Details; Source | left out; the check line is the link: "Checked 10 days ago · their website" |
| Ask, answers | – | A little further away |
| My account, web | See your plan (link) | the row "Plansy plan" with "Free" |
| My account and privacy, web | no word for the state of a switch | On now. / Off now. / Not answered yet. |

## Older tests changed

All asked for the old look or words. None checks less than before, except where the thing itself is gone.

- **Explore:** `searchEntry` (rewritten: the button is gone, its way in is in the filters), `screens` (no empty Trending; "Map" is "Show the map"; the quick filters are in the sheet), `loadError` ("We couldn't load this", "Your votes and plans are safe."), `feedsScreens` ("Quiet around here right now."), `feeds` ("Source not recorded" is now nothing).
- **Today:** `askbar` (hint colour), `todayRows`, `todayStates` (one "Try again"), `todayRetry`, `todayList`, `todaySkeleton` (2 held cards, not 8; the test that counted the server's rows is gone with that rule).
- **Search:** `route`, `walkMinors`, `walkRepair`: the cases about the floating button are gone with it.
- **Ask:** `optionProof`, `bookRow`, `screen`. **My account on the phone:** `tillyLate` (types the second question).
- **Web:** `plan/_tests/kit-only` (My account and privacy borrow no card from the plan pages).
- **Shell:** `appTheme`, `phoneKeys` (one new key, cleared at sign-out). **Kit:** `controls` (error title).
- **Pictures in text form (snapshots):** the kit and `me/reskin`, `ui/screens`. Nearly all differ by letter spacing only; the rest by the changes above.

## New tests, each red without its change

Run against the start commit:

- `explore/pins` (2 red), `explore/saidOnce` (2 red), `tonight/todayRows` (4 red), `shell/appTheme` (1 red).
- Kit `letters`: 3 of 5 red (spacing and capitals, brand letter, "In" is green). The large-letters check on the plan card: red.
- Web `privacy-unknown`: 1 red (one kind of switch).
- `ask/aiAsk` and web `me-look` test parts that did not exist, so on the old code the whole file fails to load. That is red, but it does not show each check red by itself.

## Files outside the list

Point 3 names the privacy page, and point 5 the brand's letter, so these had to change: `apps/web/app/(consumer)/me/privacy/_parts` (two files), `apps/mobile/src/ui/index.tsx`, `apps/mobile/src/shell` (`AppTheme`, `RootLayout`, `phoneKeys`, `ttf.d.ts`, one comment in `TabsLayout`), `apps/mobile/assets/fonts` (Figtree 800 and its licence, copied from the repository), `apps/mobile/scripts/store-shots/config.mjs` (two more phrases that may not be in a store picture).

## Tests

Each run whole, one after the other. Nothing was started on GitHub.

Phone app:

```
 Test Files  1 failed | 207 passed (208)
      Tests  1 failed | 3454 passed | 2 skipped (3457)
```

The one that failed is `onboarding/ageDeclared` ("goes on from its name"). It waits one second for the next page, and ran out of time in the full run. Run alone three times:

```
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Phone kit:

```
 Test Files  35 passed (35)
      Tests  1442 passed (1442)
```

Web app, with the size check. A first run had 1 red of 3348: `plan/_tests/kit-only` asked for the card that My account used to borrow from the plan pages. It now asks that both pages borrow none. After that:

```
 Test Files  253 passed (253)
      Tests  3348 passed (3348)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 297.8 KB.
```

Types: clean in the phone app, the kit and the web app. Lint: clean in the phone app and the kit; in the web app only the folders this piece touched were linted.

## Pictures

In `.handover/pxU4/`, `before-` and `after-`, each under 150 KB: Today, Explore, map, search results, Ask, the permission and My account on the phone; My account and privacy on the web. At 320, 393 and 1440, light and dark. `keys` is with the keyboard, `big` with letters at twice the size. Place, event, plans, plan, result and directions are there once each, to show what moved: only the letters, the section names and the tab names.

- The made-up city and made-up people. The two sides are not always the same made-up person. No page in them shows a plan link or a spoken code.
- `big` on the phone pages was made by doubling the letters in the browser, with the caps the app sets. It is not the phone's own setting.
- The phone app was not seen on a real phone.

## Done when

- Points 1 to 5 closed or with a row: yes. Point 1 is another piece. 12 rows in `docs/OPEN-ITEMS.md`.
- The table: above. The pictures: `.handover/pxU4/`. The counts: above.
- Pushed, and no test runs any more: yes.

## Known limits, and what is left

- **For the owner:** read the two short lines of the Ask permission. They are a summary of the agreed text; the agreed text is one tap away and unchanged.
- The server's part of F6, F7 and F11 is not done: no server file in this piece.
- At twice the letter size the last two names in the web's bottom bar are off the screen, as before.
- On a small map with large letters the credit line still lies partly under a dot.
- The designer has not marked the screens again.
