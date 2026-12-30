# pxwalk9: the small findings of an earlier walk (phone, finding places and events)

Status: finished

Ran as: model sonnet, effort high (the session's own record).
Base: 467162255 (main had not moved when the work was pushed). The walk's report is `.review/pwalk9-r1.md`.

## Counts

29 minor findings:

| Result | How many | Which | Row in `docs/OPEN-ITEMS.md` |
| --- | --- | --- | --- |
| Closed before this piece | 2 | m17, m18 | no |
| Mended whole | 12 | m3, m4, m5, m6, m9, m10, m11, m14, m15, m16, m22, m26 | no |
| Mended in part | 4 | m7, m8, m23, m24 | yes, for what is left |
| Left | 11 | m1, m2, m12, m13, m19, m20, m21, m25, m27, m28, m29 | yes |
| No longer true | 0 | | |

The one row of this walk is gone. 15 rows came back, one for each finding with something left.

## Table: every minor on today's code

This table was written and pushed before any change (commit "the table of the walk's minors"); only the last column has been brought up to date since.

| # | In short | On today's code, before the change | What happened |
| --- | --- | --- | --- |
| m1 | Tapping the open tab does not go to the top | Still open | Left: the tab bar is in the shell, not my folder |
| m2 | Activity shows one error twice | Still open | Left: activity is not my folder |
| m3 | An emoji alone shows results as if they matched | Still open | Mended |
| m4 | Search has no Back button | Still open | Mended |
| m5 | No button to clear the search words | Still open | Mended |
| m6 | Price and rating groups have no title | Still open | Mended, and the three other groups that start "Any" or "Either" |
| m7 | Result cards sit further in; a second outline in a browser | Still open | Edge mended. Outline left: the field is in the shared kit |
| m8 | A bare site address is taken as a link | Still open | Mended on the phone. Website and server left: shared rule |
| m9 | The saved line does not name the place | Still open | Mended |
| m10 | Places to pick show a raw kind and no area | Still open | Mended |
| m11 | Save from a link has no Back button | Still open | Mended |
| m12 | Plan page signed out has no sign-in button | Still open | Left: Plus is not my folder |
| m13 | KES beside KSh; nothing says who Group is for | Still open | Left: Plus and the shared contracts are not mine; the Group line needs the owner's words |
| m14 | Times written two ways on Today | Still open | Mended |
| m15 | The search button floats over the page | Still open | Mended |
| m16 | An event date runs under the heart | Still open | Mended |
| m17 | "something cheaper" forgets the search | **Closed** by ff90cbe02; held by `services/agents/test/ask-words.test.ts` ("something cheaper") | Nothing built |
| m18 | An offer to tell you later, with no way to say yes | **Closed** by ff90cbe02; held by `services/agents/test/ask-words.test.ts` ("no offer to tell you later") | Nothing built |
| m19 | A line about web searches when web search is off | Still open, by reading | Left: the ask box was not to be changed |
| m20 | No answer to an ask in the browser build | Still open by reading; not run in a browser | Left: the ask box was not to be changed |
| m21 | A pick says "Verified" with no old-hours warning | Still open, by reading | Left: the ask box was not to be changed |
| m22 | A closed place still shows hours, "Call ahead", "Walk-in only" | Still open | Mended |
| m23 | A page not listed any more offers only Back | Still open | Mended for the place page. Event and thing pages left |
| m24 | A broken address shows the server's words | Still open | Mended for the place page. Event and thing pages left |
| m25 | Booking offers times outside the opening hours | Still open | Left: bookings were not to be changed |
| m26 | "Write a Take" only says it comes soon | Still open: the button only showed a line | Mended in the repair: the button opens the composer for the place (`.handover/pxwalk9-fix1.md`). The first round removed it on a wrong reading that no screen could open from a place |
| m27 | A postponed event shows the old date, tickets on | Still open | Left: event pages were not to be changed |
| m28 | A moved event does not say which date is shown | Still open | Left: event pages were not to be changed |
| m29 | A thing never checked says nothing | Still open | Left: the thing page is not my folder |

## Every changed word, for the owner

| Page | Before | Now |
| --- | --- | --- |
| Search | no Back button | "Back" (an arrow, spoken as this) |
| Search | no way to clear the box | a cross, spoken as "Clear search" (the words Explore already uses) |
| Search filters | group names only spoken | shown: "Price up to", "Plansy rating", "The most a head", "How many are going", "Indoor or outdoor" |
| Search, an emoji or punctuation alone | unrelated results | the existing "Nothing matches yet" words; with a chip on, the existing "Your words didn't match any place or event, so these fit your chips and filters." |
| Save from a link | (a bare site address was accepted) | "Paste the link of a post." (new) |
| Save from a link, after saving | "Saved to Want to go." | "Saved {place name} to Want to go." |
| Save from a link, places to pick | the raw kind, such as "wine-bar" | plain kind and area, such as "Wine bar · Karen"; a screen reader says name, kind and area |
| Save from a link | no Back button | "Back" |
| Today and cards, the reason line | "starts 18:30", "open at 20:00", "open from 10:00" | "starts 6:30pm", "open at 8pm", "open from 10am" |
| Today, an event's start | "8:00pm" | "8pm" |
| Place page | "Write a Take" button and "Write a Take after you go: Plansy asks you the morning after a plan. Writing one from here comes soon." | the button stays and opens the composer; the "comes soon" line is gone |
| Place page, closed for good or for now | opening or usual hours, "Call ahead", "Walk-in only" and other ways to book, "Groups up to N" | none of these |
| Place page that leads nowhere | "Back" only | a button "Search Plansy" (new) |
| Place page, broken address | the server's "Check the params." | "We can't find that page." (new) |

## What changed otherwise (looks)

- An event card in a row shows its date as a line above the name, no longer as a tag on the photo.
- The "Search with filters" button has a row of its own under Explore and no longer floats.
- Search result cards line up with the controls above them.
- The title of "Save from a link" no longer shrinks into a top bar on scroll; it sits beside Back.

## Files

- Own folders: `explore` (card, time, save from a link), `place` (page), `search` (page, button), `tonight` (Today's words), and their tests.
- `docs/OPEN-ITEMS.md`: this walk only.
- One file outside the four folders: `apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap`, the saved picture of the Place page. Six lines gone, all of them the removed button, in light and dark.
- Nothing changed in the plan and night features, the ask box, bookings, WhatsApp, consents, parties, the website, discovery, the shared packages or the event pages.

## Tests run

1. The four folders. The first try could not import 28 files because the shared packages were not built in the fresh copy; built them, then:
   `Test Files  47 passed (47)` / `Tests  531 passed (531)`
2. The new and changed tests against the old source (the change taken out, then put back and compared):
   `Test Files  5 failed (5)` / `Tests  29 failed | 17 passed (46)`
   Every finding's own test was red. Three checks of mine that were green either way (an open place keeps its hours, ordinary words get no extra line, other numbers are untouched) were then moved inside the red tests they guard:
   `Test Files  3 passed (3)` / `Tests  23 passed (23)`
   Four of the 29 are older save-link tests, red only because a place's spoken name and the saved line changed; their expected words were updated, their checks are the same.
3. Types (`pnpm run typecheck`) and lint (`pnpm run lint`) in `apps/mobile`: both ended with exit 0.
4. The whole phone app, once, nothing beside it:
   `Test Files  1 failed | 195 passed (196)` / `Tests  1 failed | 3109 passed | 2 skipped (3112)`
   Cause: the saved picture of the Place page still held the removed button. Updated (see Files). The whole app was not run a second time; that one test file was:
   - first run: `Tests  1 failed | 19 passed (20)`, the Event page's saved picture, not the Place one;
   - second run: `Tests  20 passed (20)`;
   - the Event test alone, repeated, was red again on the 7th try and showed why: the picture was taken before the venue's name had arrived from a second request (a grey box, and "About the venue" without the name). The test waits only for "Get tickets". Neither the Event page nor anything it draws was changed here, and the whole-app run had it green.
5. `services/agents/test/ask-words.test.ts`, for m17 and m18: `Test Files  1 passed (1)` / `Tests  12 passed (12)`

No test is still running.

## Done when

| Point | State |
| --- | --- |
| The table and the counts are in this file | Done |
| Every finding is closed or has its row | Done: 14 closed, 15 with a row (4 of them mended in part) |
| Pushed | Done |
| No test runs any more | Done |

## Known limits

- Nothing was looked at in a browser or on a phone. The layout changes (m7, m15, m16) are held by tests of the styles only.
- The Event page's picture test can go red by timing (see Tests, 4). It is older than this piece and was not mended: it belongs to the event page.
- Search: words written only in letters outside the Latin alphabet seem, by reading, to be dropped by the server without a line saying so. Not one of the walk's findings, and the file is not mine.
- Hours are hidden on a place "closed for now" as well as "closed for good". If the owner wants usual hours kept for "closed for now", it is one line.
- Two places with the same name, kind and area still look alike in Save from a link: a search result carries no address.
- A note in the shell still says the search button sits at the bottom corner; the shell is not my folder.
- The branch this session was given does not follow the repository's naming rule. Rename it when landing.

## What is left

- Land the branch.
- The 15 rows in `docs/OPEN-ITEMS.md`.
- For the owner: the changed words above, and a line saying who the Group plan is for (m13).
