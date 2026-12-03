Status: finished
Model and effort I ran as: fable, high

What I did:
- One set of shared time windows for the web (`apps/web/src/consumer/lib/windows.ts`). The events, Ask and home pages read it. `time.ts` no longer has `tonightRange`, `weekendRange` or `tomorrowRange`.
- The new Explore on a fixture reply, behind a setting that is off by default: time switch, kind chips, list or map, cards with a why line, a why sheet and sources, an empty state that offers Ask, and "Today's daytime is over".
- With the setting unset, `/explore` gives the same markup as before. A test holds it to markup saved from the untouched page.

Files changed:
- `apps/web/src/consumer/lib/windows.ts` (new): the settings object `WINDOW_SETTINGS`, `windowRange()`, `cityDay()`, `dayHalves()`, `windowLabel()`.
- `apps/web/src/consumer/lib/time.ts`: the three ranges removed; `weekRange` and the helpers kept.
- `apps/web/app/(consumer)/events/page.tsx`: Tonight and This weekend read the shared windows; Next 7 days is still `weekRange`.
- `apps/web/app/(consumer)/events/events.test.tsx`, `events/vitest.config.ts` (new).
- `apps/web/app/(consumer)/explore/page.tsx`: checks the setting, then draws one of the two pages.
- `apps/web/app/(consumer)/explore/places-explore.tsx` (new): today's page body, moved unchanged.
- `apps/web/app/(consumer)/explore/types.ts` (new): the request and reply types. `packages/contracts/src/explore.ts` does not exist, so the types live here until pex35.
- `apps/web/app/(consumer)/explore/fixture.ts` (new): 17 made-up cards (8 things to do, 5 events, 4 places), plus one card with no source.
- `apps/web/app/(consumer)/explore/load.ts` (new): `loadExplore(request, now, read)`.
- `apps/web/app/(consumer)/explore/model.ts` (new): address to state and back, the request, which reasons are personal, cards and pins.
- `apps/web/app/(consumer)/explore/ExploreView.tsx`, `ExploreControls.tsx`, `ExploreCard.tsx`, `ExploreLoading.tsx` (new).
- `apps/web/app/(consumer)/explore/explore.test.tsx`, `controls.test.tsx`, `places-explore.test.tsx`, `vitest.config.ts`, `__snapshots__/explore-before-*.html` (new).
- `apps/web/src/consumer/test/windows.test.ts` (new), `apps/web/src/consumer/test/lib.test.ts` (two range tests updated).
- `packages/ui-web/src/explore/ExploreParts.tsx`, `exploreStories.tsx`, `model.ts` (copied).

Wiring files touched:
- `packages/ui-web/src/explore/**`: copied unchanged from `origin/oracle/pex40-build-mac`, tip f31c33a5. `origin/oracle/pex40` (tip 57dcb4b8) had no `packages/ui-web/src/explore/model.ts` when I looked, so the fixed parts were not there yet.
- `packages/ui-web/src/index.ts`: the Explore export lines only (a blank line, one comment line, three export lines), as on the source branch.
- `apps/web/src/consumer/lib/config.ts`: one setting, `exploreSource()`.
- `apps/web/app/(consumer)/ask/page.tsx`: the import (now two lines: `weekRange` from `time`, `cityDay` and `windowRange` from `windows`) and the one `range` line.
- `apps/web/app/(consumer)/page.tsx`: the import (now two lines) and the one call, `windowRange("tonight", now)`.

Tests run and result (all from the repo root, each in `timeout 900`):
- `pnpm --filter @tonightly/web test`: pass. `Test Files  21 passed (21)`, `Tests  222 passed (222)`.
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: pass. `Test Files  3 passed (3)`, `Tests  114 passed (114)`.
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/events/vitest.config.ts"`: pass. `Test Files  1 passed (1)`, `Tests  7 passed (7)`.
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/search/vitest.config.ts"`: pass. `Test Files  1 passed (1)`, `Tests  20 passed (20)`.
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/ui-web typecheck`: pass. `pnpm --filter @tonightly/ui-web lint`: pass.
- `git diff origin/oracle/pex40-build-mac -- packages/ui-web/src/explore`: prints nothing.
- Before the web tests can run on a fresh clone, four packages must be built once: `pnpm --filter @tonightly/ui-web --filter @tonightly/geo --filter @tonightly/fixtures --filter @tonightly/payments build`. I ran that. (`pnpm turbo run build` failed in this container with "Exec format error", so I built them with pnpm.) No lockfile change, no new dependency.
- Not run: the repo-wide check, the database tests, any GitHub Action.
- A real-browser check, outside the repo's tests: I started the preview on port 5180 with the setting on, drove it with the pre-installed browser at 390 and 1280 wide, and stopped the server by its PID. 24 of 24 checks passed on the second run. The first run found one real fault (a paragraph nested in a paragraph in the loading line, which breaks the page as it loads in the browser). I fixed it and added a test over every page state.

Expected values that changed in `lib.test.ts`, and why:
- Tonight at Friday 12:00 Nairobi: `from` was 15:00 (`2026-12-04T12:00:00.000Z`), now 17:00 (`2026-12-04T14:00:00.000Z`). The shared Tonight is 17:00 to 05:00. `to` is the same.
- Tonight at Friday 22:00: `from` was three hours ago (`2026-12-04T16:00:00.000Z`), now is now (`2026-12-04T19:00:00.000Z`). The shared Tonight in progress runs from now to 05:00.
- The weekend from Tuesday: same values (Friday 17:00 to Monday 05:00). Only the function changed.

Self-check against the brief:
- Setting unset, `/explore` renders what it rendered before: `places-explore.test.tsx`. I wrote this test and its saved markup FIRST, against the untouched `page.tsx` (commit dceaae1), then moved the body. Six states (list, kind and area, map, search by name, nothing found, listings down) still match byte for byte. The test also proves the new address fields change nothing, that any value but `fixtures` keeps this page, and that the title and canonical are as before.
- Setting on, each window loads through `loadExplore`: `explore.test.tsx`, "each window loads its cards through loadExplore", one test each for Now, Today, Tonight, Tomorrow as a picked day, This weekend and a picked day, at Saturday 5 Dec 12:00. Each checks the request sent, the card ids, the window label and the chosen option on the switch.
- Kinds narrow, several at once, All kinds clears, address and state go both ways: model tests ("the address and the state") and page tests ("kinds narrow the cards"). `controls.test.tsx` calls the kit's callbacks and checks the address each tap moves to.
- List and map show the same cards: "list and map". The ids under the map equal the list's ids. The pins plus the cards with no spot equal the list.
- An empty window says so in the reply's words and offers Ask: "an empty window" (a day ten days ahead; the fixture knows a week), and a kind with nothing in the window.
- Today after 17:00 and before 05:00: "Today's daytime is over", two tests (Saturday 18:00 and Sunday 02:00), each with Tonight and "Pick a day" on tomorrow. A third proves nothing is read then.
- At most 2 reasons on a card; the sheet shows every shown reason, each source with link and check time, and "Not for me": "the why line and the why sheet".
- No personal reason is ever drawn: "no personal reason is ever drawn". The fixture holds `friends.going`, `taste.matches`, `distance.minutes`, `friends.saved`, `taste.been_before`, a reason with no code and one with an unknown code, none with a flag. They appear nowhere: every window, list and map, and every card with its sheet open. The page also drops them on the server, so they are not in what is sent to the browser parts either. A table test covers all 19 not-personal codes: each can appear on a card and in the sheet, and each is drawn from the fixture.
- A card with no source is not shown; a link that is not http or https gives no link: "sources". The fixture's no-source card is in every reply and never on the page. Nine bad links are tested, with `javascript:` and `data:` among them, and the fixture's own two.
- The shared windows give the right `from` and `to`: `windows.test.ts`, at Tuesday 10:00, Friday 16:30, Saturday 23:30, Sunday 02:00, a day at 05:30 and a day at 18:00, plus the edges. "every value comes from the one settings object" changes each setting and sees the range move.
- The web's own ranges are gone: `windows.test.ts`, "the web's own ranges are gone". It reads `time.ts`'s exports and searches every source file under `apps/web`.
- Events, Ask and home read Tonight from the shared windows: `events.test.tsx` checks the `from` and `to` sent to the route at fixed clocks, against the route's own strict query contract. Ask and home: the typecheck passes, and no other range exists for them to call.
- The kit copy is unchanged: the `git diff` above prints nothing.
- The fixture holds no real person, phone, venue contact or copied caption: I wrote every card and read it again. Every name says "Test" or "Made-up", every source says "(fixture)" or "Plansy checks", every link is `example.com`. Area names (Karen, Westlands and so on) are public place names. A test checks the names, the links, and that there is no phone number, email or handle.
- All test, typecheck and lint commands pass: the count lines above.
- No file outside the list changed: `git diff --stat origin/oracle/pex42...HEAD` lists 35 files, all under the allowed paths.
- The hand-over says finished and is pushed: this file.

Known limits:
- Render tests do not prove sizes at phone and wide widths. I did take screenshots in a real browser at 390 and 1280 wide (the weekend list, the why sheet, a picked day, the map, an empty day, Today). They are not in the repo. Measured tap heights: time switch 44, "Why this?" 44, kind chips 36, the List and Map links 40 (the `.c-view` class the web has today).
- The kind chips are 36 high until the pex40 fix (it is in `kit.css`, which pex40-fix1 owns).
- The why sheet draws the kit's personalisation switch, off. A tap on it does nothing, because the web Explore is not personal in this part and the kit has no way to leave the switch out. A dead switch may confuse people. It is the kit's to fix (let the sheet hide the switch).
- The kit's words for This weekend say "Friday 17:00 to Sunday midnight" (a screen reader hears this). The shared window ends Monday 05:00. The kit should say so.
- The kit's switch has "Tomorrow"; the spec's does not. I kept the kit as it is. A tap asks for a picked day with tomorrow's city date.
- "Not for me" hides the card for this page view only, with Undo. Nothing is stored: there is no account on the web Explore and no real ids.
- The tap on "Not for me" is not covered by a repo test (apps/web has no browser test environment and I added no dependency). The browser check above did cover it.
- Cards do not link to a detail page, and there is no Save, Plan this or Directions: fixture ids are not real rows. A card shows "Get tickets" or "Book" only when the reply gives a plain web link.
- The fixture's sentences do not follow the clock ("Starts in 40 minutes" at any time). Only the window label, the dates and the check times are worked out.
- Loading shows as a line under the chips while the next state loads. There is no route-level `loading.tsx`, because it would also change `/explore` with the setting off. Add one that draws `ExploreLoading` when the setting goes.
- The page opens on Now, the request's own default. Say if it should open on Tonight.
- A picked day in progress starts from now, not from 05:00. A day that is over keeps its own hours. The spec does not say; this is my reading.

What is left or risky:
- The setting is `TONIGHTLY_EXPLORE` (a server setting, read on each request). The new Explore is off until it is set to exactly `fixtures`. While on, the page is marked not to be indexed, because the cards are made up.
- `loadExplore` in `explore/load.ts` is the one place to point at the real route (pex35). Its third argument is where the reply comes from; today that is `fixtureReply`.
- What the fixture's shape assumes that the spec does not say, each a question for pex35: (1) the card `location` (lat, lng) for map pins; (2) the shape of `empty`: a sentence, and a list of other windows or days to try, each with its words; (3) `booking` as `{ how, link }`; (4) `window.start` and `window.end` are UTC instants, not written with the city's offset.
- The page marks reasons as personal itself, by code. The 19 not-personal codes are a list in `explore/model.ts`. A new not-personal code will not be drawn until it is added there. That is the safe side.
- `packages/ui-web/src/explore/**` is a copy from `oracle/pex40-build-mac` f31c33a5. The merge seat should take those files and the `index.ts` lines from `oracle/pex40` once its fix is merged. If the fix makes `shared` and `personalised` required, this page already passes both.
- The Trending row (pltrend) is not in this part. The v2 look is not in this part: the page uses the kit and the page classes the web has today.
- The two wiring lines: `ask/page.tsx` line 61 (`range`) and `page.tsx` line 42 (`windowRange("tonight", now)`), with their imports.
- RISK, events already on. `GET /events` filters on start time. The old Tonight looked back three hours so an event that had started still showed. The shared Tonight in progress runs from now, so at 21:00 an event that started at 20:00 is no longer on the events page, the home page or Ask. The same holds for This weekend once it has started. The fix belongs in the route (events that overlap the window, not only those that start in it). I did not add a look-back, because that would be the web's own range again. Nilay should decide whether this ships before the route changes.
- Smaller changes of meaning from the shared windows: the home page's "Events tonight" now starts at 17:00, not 15:00. Ask's "tomorrow" is now tomorrow's whole city day (05:00 to 05:00), where it was 06:00 to 05:00; at 02:00 "tomorrow" means the day that starts at 05:00 that morning, as the spec says.
- Holidays and a city's own weekend days are not built (pex25). Their place is `WINDOW_SETTINGS` (`weekendStartDow`, `weekendEndDow`, `holidays`) and the marked lines in `windowRange`.
- `WINDOW_SETTINGS` is a fixed object in the web. The spec puts these values in `app_config` (`explore.time`). Filling the object from there is a later step.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
