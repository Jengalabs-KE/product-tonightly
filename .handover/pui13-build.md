Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built the "Tilly's picks for tonight" shelf on Today: 3 kit `ExploreCard`s with reasons, a title that follows city time (For tonight / Tonight near you / Still open near you), "See more" to Explore Tonight, the personalisation-off version, loading, nothing-to-suggest and error (shelf hidden) states.
The picks come through a port with a fixture; personal reasons show only with a recorded personalisation yes AND a reply that says `personalised`.
Added a small "Why Tilly showed this" sheet, Not for me with Undo, 12 shots and 51 tests.

Files changed:
- apps/mobile/src/features/tonight/TillyPicks.tsx (new: the container; re-exports the view)
- apps/mobile/src/features/tonight/TonightScreen.tsx (mount `<TillyPicks />` under `<LivePlan />`, plus its import)
- apps/mobile/src/features/tonight/picks/port.ts (the port, the request and reply shapes, `PicksPortProvider`)
- apps/mobile/src/features/tonight/picks/fixture.ts (the fixture port, made-up venues, no real person)
- apps/mobile/src/features/tonight/picks/titles.ts (city-time phases, titles, Tilly line, the plan's words)
- apps/mobile/src/features/tonight/picks/model.ts (card to kit props, meta line, tap target)
- apps/mobile/src/features/tonight/picks/usePersonalised.ts (reads the personalisation consent; off unless a recorded yes)
- apps/mobile/src/features/tonight/picks/TillyPicksView.tsx (the shelf drawn from props)
- apps/mobile/src/features/tonight/picks/PicksWhy.tsx (Why sheet)
- apps/mobile/src/features/tonight/picks/dev/shots-pui13.mjs (shots script)
- apps/mobile/src/features/tonight/__tests__/tillyPicks.test.tsx (51 tests)
- .shots/pui13/*.png (12 shots)
- .handover/pui13-build.md

Wiring files touched: none beyond the allowed `TonightScreen.tsx`. No new dependency.

## The port (for pex35)
`picks/port.ts`. `PicksPort { load(request, signal?): Promise<PicksReply>; notForMe?(card: {kind, id}): void | Promise<void> }`.
- `PicksRequest`: `{ city: "nairobi", window: "tonight", where: "near_me" | "city" | { area: string }, for: "me", limit: 3, source: "today" }`. It is the spec's request (docs/product/20 part 3). The device position never travels except as `near_me`.
- `PicksReply`: `{ personalised: boolean, where: { label: string, near: boolean }, cards: PicksCard[] }`. An empty `cards` means "nothing to suggest".
- `PicksCard` is the spec's card: `kind` ("place" | "event" | "activity"), `id`, `title`, `subtitle?`, `area?`, `timeLine?`, `price?`, `photo`, `trust` ("Verified" | "Found" | "Unconfirmed"), `flags` (ids "sold-out" | "cancelled" | "not-rechecked" | "hours-stale"; the adapter maps the spec's sentences to these), `buzz` ({pill, spoken} | null), `isNew?`, `reasons` ([{code, text, personal?, sensitive?}], all of them), `social?` (rating or friends line), `sources` ([{name, href?, checked?}]).
- To fill it: write one adapter over `GET /explore` (source "today") and give it to `<PicksPortProvider port={...}>` at the app root, or pass `port` to `<TillyPicks />`. With none given the screen uses `fixturePicksPort()`.

Words and rules I chose where the plan was open (please check):
- Title between 17:00 and 23:00 is "Tonight near you" (the prototype's name). Plan gives only "For tonight" before 17:00 and "Still open near you" after 23:00 (I run "late" until 05:00, the end of the Tonight window).
- When picks are not measured from the person, "near you" becomes "in Nairobi" / "in Westlands" (honest wording; the plan's words show only for the near-me case).
- The Tilly line is "Three for tonight, near you" (count in words). With personalisation off the line is exactly "Not personalised. Turn on in Why this?".
- Empty state: "Nothing new near you tonight." / "Try another area." / button "Pick an area" (opens the existing area sheet).
- Taps: place and event open their pages; a thing to do does not open (no page yet, pui34). "See more" pushes `/explore?window=tonight`; Explore ignores `window` until pex41 reads it.
- The Why sheet does not hold the personalisation switch: turning it on records a consent, so the sheet links to Settings > Permissions where the consent words are shown.

Tests run and result (all in apps/mobile):
- `pnpm lint`: pass (no output after `eslint .`).
- `pnpm typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors). First I built `analytics`, `fixtures`, `geo`, `huddle-engine` with `pnpm build` because their types were missing.
- `timeout 900 pnpm test`: pass. `Test Files  46 passed (46)` / `Tests  741 passed (741)`.
- `tillyPicks.test.tsx` alone: `Tests  51 passed (51)`.
- Note: one earlier full run had `src/shell/__tests__/shell-walk.test.tsx` fail once ("expected Set{} to deeply equal Set{ 'light' }"). It passed twice alone and in the next full run. It looks like a timing flake under load; I did not change it.
- Shots: `node src/features/tonight/picks/dev/shots-pui13.mjs`: 12 of 12 ok (3 cards, 0 "No photo yet" tiles, no page errors).

Self-check against the brief:
- Titles change at 17:00 and 23:00 city time: tests at 16:59, 17:00, 22:59, 23:00, 04:59, 05:00; `shelfPhase` uses `cityParts` (fixed UTC+3), not the device zone; a test checks the same instants written with other offsets and that titles.ts never calls getHours/Intl; container tests pin 13:59Z and 20:00Z.
- Personalisation off: no personal reason shows and the line says so: tests with consent unanswered, withdrawn, signed out and a reply with `personalised: false`; the shelf text and every aria-label are checked for "friends" and "you saved"; a sensitive reason never shows.
- 3 cards with reasons, See more, loading, nothing-to-suggest, error-hidden: each has a test.
- Shots of 4 states: ready, off, loading, empty, light and dark, plus before-17:00 and after-23:00 titles, in `.shots/pui13/`.
- Older tests in the packages I touched still pass (full app run above). `feedsScreens.test.tsx` broke once when the fixture showed a "New this week" tag (duplicate text); I removed `isNew` from the fixture instead of touching that test.
- Lint and typecheck pass. This hand-over is pushed.
- "0.4" in Done when is the row's size estimate, not a check.

Known limits:
- Shots are of `TillyPicksView` on the phone kit's web preview (390 wide, scale 2), not a device or the whole Today screen. Photos are the kit's hotlinked samples.
- The fixture is the only port until pex35. The app shows the same 3 made-up venues to everyone, so on a real phone today the shelf shows fixture cards. Mark for the founder: it ships made-up places on Today unless held back until pex35, or the mount is switched off.
- A thing to do (activity) card cannot be opened yet.
- "Not for me" tells the port; there is no hidden list yet (pui37). A pick hidden in the fixture is only remembered while the app runs.
- The Not for me flow from the Why sheet repeats the card's 5-second Undo in `TillyPicks.tsx`, because the kit card does not expose it to a sheet. pex40/pui30's shared Why sheet should replace `PicksWhy.tsx`.
- G2 (first run, `tonight-new`) is not built; the row text does not list it. 
- No app launch on a device or simulator.

What is left or risky:
- pex35: write the `GET /explore` adapter and mount `PicksPortProvider`.
- pex41: read `?window=tonight` on Explore.
- pui34: a page for things to do, then give `cardHref` a route.
- pui37: the hidden list.
- pex40/pui30: swap `PicksWhy.tsx` for the shared Why sheet, with the switch if the consent words are shown there.
- `UNDO_MS` (5000) in `TillyPicks.tsx` must stay equal to the kit card's `UNDO_MS`.
- `TonightScreen.tsx` still uses the old kit elsewhere; the shelf uses v2 parts (as `AskBar` does), under the root's v2 theme.

Blocked on (only if blocked): n/a

## Founder said
nothing
