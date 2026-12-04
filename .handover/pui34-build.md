Status: finished

# pui34-build, attempt 1: thing-to-do page on the phone

## Model and effort I ran as
Sonnet 5.5, effort high.

## What I did
Built the thing-to-do page (E19) for the phone, on kit v2 and the pdes03 shell.

- Photo (or the "No photo yet" tile), title, meta line (kind, area, price), the "Why this?" reasons.
- Grouped rows: when it is good (day parts and best at), how long it takes, price, good with kids, indoors or outdoors, group size and age (only when known), the place it belongs to (opens the place page), how to book ("Just turn up", a Book button for a web link, a pointer to the place page for a phone booking).
- "Where this came from": each source with its page link and check time ("Checked 3 Dec"), and the last check.
- Bottom bar: Directions, Save, and Plan this (the one filled button). Directions opens the phone's map at the thing's point.
- States: loading (skeleton), not found, offline (offline words and Try again; if the phone had a good copy earlier in the app session, it shows that copy with the offline bar and its time), and a plain error.
- Every fact row names its source. A value with no source in the reply says "Source not recorded". A fact we do not have is said plainly ("Price not stated", "Not known", "Not stated") and has no source line. Not stated is never "Free": Free shows only for a 0 and 0 price.
- Personal reasons are left out unless the page is told personalisation is on (fail closed).
- Links only open when they are http or https.
- Route `app/thing/[activityId].tsx`. `thingHref(id)` gives `/thing/<id>` for cards.

## Files changed
New only:
- `apps/mobile/app/thing/[activityId].tsx`
- `apps/mobile/src/features/thing/` : `ThingScreen.tsx`, `words.ts`, `types.ts`, `data.ts`, `index.tsx`
- `apps/mobile/src/features/thing/__tests__/` : `ThingScreen.test.tsx`, `words.test.ts`, `data.test.ts`, `fixtures.ts`
- `.shots/pui34/` : 12 PNGs and a README
- `.handover/pui34-build.md`

## Wiring files touched
None. Nothing outside the allowed paths was edited.

## Tests run and result
- `npx vitest run src/features/thing` : 3 files, 53 passed (12 shot tests skipped unless `THING_SHOTS` is set).
- Full mobile suite, `pnpm test` in `apps/mobile`, run after the last code change: 54 files passed, 903 tests passed, 12 skipped (the shot tests, off unless `THING_SHOTS` is set).
- `npx tsc --noEmit` and `tsc -p tsconfig.node.json` in `apps/mobile`: no errors.
- `npx eslint src/features/thing app/thing`: no errors.
- Workspace packages the app imports were built first (`pnpm --filter "@tonightly/mobile^..." build`). Turbo was not used.
- A quick mutation check (removing the source line from the price row) made the "every fact row names its source" test fail, so that test can fail.

## Self-check against the brief
- "0.5": this is the row's size, not a test. Nothing to check.
- Every older test in the touched package passes; lint and typecheck pass: yes, see above.
- The hand-over says `Status: finished` and is pushed: yes.
- Plan row's own tests: "fixture tests per state" is `ThingScreen.test.tsx` (loaded, thin, loading, not found, offline with and without a kept copy, error, plus actions). "A thing-to-do card opens this page": the route and `thingHref` exist and a test proves the route file is the page; the card itself is not wired (see below). "Every fact row names its source": tested. "Shots of 4 states": 6 states, light and dark, in `.shots/pui34/`.

## Decisions taken by default
- None from the plan. My own, for Nilay to override:
  - The reply shape for `GET /activities/:activityId` is written in `types.ts` from the pex20 columns and spec 20, because the route and its contract do not exist on main.
  - Save, Directions and Plan this are buttons in the bottom bar with words only, no icons: three icon buttons did not fit a 390-wide phone (Plan this wrapped in my first shot).
  - Plan this opens `/plans?placeId=<id>` when the thing has a place, else `/plans?activityId=<id>`.

## Known limits
- Shots are the app's react-native-web output in Chromium at 390 wide, not a phone or simulator. System font; the scroll area is shown fully open. Fixture data only.
- Offline copy is kept in memory for the app session only, not on disk.
- Not tested on a real device; the Directions link and Book links were tested with a stand-in that records what is opened.

## What is left or risky
Things I could not do because the file is off limits. Each is a small change:
1. **No API route.** `GET /activities/:activityId` is not on main (pex20 is the schema only), and `packages/contracts` has no entry. `data.ts` makes the call itself. When the route lands: add the entry to contracts and replace `request` in `data.ts` with `api.call(...)`. The reply must carry the fields in `types.ts`, including per-fact source ids (`factSources`) and `sources[]` with `href` and `checkedAt`, or `types.ts` must change.
2. **Save is not served yet.** `PUT /me/saves` does not take `activityId`, and `listSaves` does not return it. Until it does, tapping Save puts the heart back and says "Saving things to do isn't switched on yet. Plan this still works." Needed: `packages/contracts` `SaveTarget` accepts `activityId`, `SaveList` rows carry `activityId`; and `explore/hub/saves.ts` should learn the same so the heart is shared.
3. **A card must open it.** `explore/hub/nav.ts` `hrefFor` has no `activity` kind; add `case "activity": return thingHref(item.id)` (import from `features/thing`), and `HubItem` needs an activity card (pui03). Also `shell/links.ts` `pathFromLink` has no `thing/<id>` pattern, so deep links and notifications cannot open it yet.
4. **Tilly button.** `ask/anywhere/context.ts` has no "thing" screen type, so there is no Tilly button on this page. Add a type and pass `tilly={contextFor("thing", ...)}` to `Screen`.
5. **Personalisation flag.** `ThingPage` takes `personalised` (default false, so personal reasons never show). The screen does not read the consent yet; wire it when the shared reasons rule is wired for cards.
6. **Plan this.** `/plans` reads `placeId` and `eventId`; it does not read `activityId` yet (the Ask flow uses `startWith=place:<id>,event:<id>`). Add `activity:<id>` there. Until then a thing with no place opens the plans list.
7. **Report a problem.** `ReportSheet` supports places and events only; no report on a thing to do yet.
8. **Web** is pui35.

## Founder said
(Nothing typed by Nilay in this session.)
