# Hand-over: pui16-build, attempt 1

Status: finished

## Model and effort I ran as

Sonnet (claude-sonnet-5-5), effort high.

## What I did

Built UI plan row pui16 (133.16), Crew ideas, on the phone:

- **The crew page** (`app/crew/[crewId]/index.tsx` mounts `CrewScreen`). It shows the crew's name, its people, "Plan with this crew", and then the ideas. It had no page before. The **Tilly button** is in the nav bar through `Screen`'s `tilly` prop (row pui10), one button, 44 by 44, no floating button.
- **"Ideas for <crew name>"** (falls back to "Ideas for this crew" when the name is not known): 3 cards on the kit's Explore card (`pui03`) from a request made `for: plan`, with the line "Picked to fit everyone in the crew." States: loading (3 skeleton cards), normal, nothing fits, couldn't load (with Try again), and nothing at all while there is no route behind the port.
- **Shared reasons only** (`shared.ts`, plain code): only public reason codes; a personal, sensitive or unknown code is dropped; a reason, title or meta line that names a crew member, a diet, an allergy, an age limit or "you" is dropped; no face line; at most 2 reasons a card and 3 cards a shelf; the reply's `leftOut` and `personalised` are never read.
- **Tilly's picks for a plan on the same rule**: `TillyPicksForPlan` uses the same shelf, so the rule is in one place. Ready to mount; I could not mount it (see "What is left").
- **The "left out for the group's settings" line**: built and tested, but **switched off** (see Decisions).
- A port (`port.tsx`) for where the ideas come from, because the Explore route (`find_things`, pex35) is not built.

## Files changed

All new, under `apps/mobile/src/features/suggest/crew/`: `index.ts`, `CrewScreen.tsx`, `CrewIdeas.tsx`, `IdeasShelf.tsx`, `useIdeas.ts`, `shared.ts`, `port.tsx`, `fixture.ts`, `README.md`, `dev/shots-pui16.mjs`, and `__tests__/` (`shared.test.ts`, `screen.test.tsx`, `leftOutOn.test.tsx`, `kit.test.ts`).
Also new: `apps/mobile/app/crew/[crewId]/index.tsx`, `.shots/pui16/` (8 shots), this hand-over.

## Wiring files touched

None. No shared file changed.

## Tests run and result

- `pnpm exec vitest run src/features/suggest` (apps/mobile): 4 files, **38 passed**, 0 failed.
- Neighbours, `vitest run src/shell src/features/ask/anywhere src/features/plan`: 17 files, **289 passed**, 0 failed.
- `tsc --noEmit` (apps/mobile, the whole package): no errors.
- `eslint src/features/suggest app/crew`: no problems.
- Mutation check: with `GROUP_LEFT_OUT_LINE` set to true the 4 tests that guard it fail, then I set it back.
- Lean run, not the full suite (brief). I did not run package-wide `eslint .`, only my folders. Turbo was not used; I ran each tool in `apps/mobile` after `pnpm build` of `analytics`, `contracts`, `fixtures` and `geo`.
- Shots: built the web app (`expo export`, fixtures, no network) and ran `dev/shots-pui16.mjs` on port 5187: 4 states (normal, loading, empty, error) in light and dark at 390 wide, `.shots/pui16/crew-<state>-<light|dark>.png`. The script checks the Tilly button is at least 44 by 44 and inside the screen, and that the ideas show no limit word, crew name or "left out". It ended with "shots in .shots/pui16" and stopped its own server.

## Self-check against the brief

- "0.4": this is the row's share of a week's usage, not a test. Not a testable line.
- Row's test, "no personal reason code and no member name for a hard limit ever reaches the screen": `screen.test.tsx` "no personal reason, no member name and no limit word reaches the screen, whatever the reply holds" feeds a reply with 7 personal and unknown codes, the crew's real first names, a face line, `leftOut` and `personalised`, and checks the shelf's text and HTML for every code, sentence and name. `shared.test.ts` does the same on the cleaning code. The same is done for Tilly's picks.
- "Shots of normal, loading, empty": taken, plus error, light and dark.
- "Tilly button on the crew page": tested (one "Ask Tilly" button inside the header row; it opens the sheet with the general prompts).
- Older tests in the touched packages: the 289 above pass; lint and typecheck pass.

## Decisions taken by default

1. **The left-out line is OFF** (`GROUP_LEFT_OUT_LINE = false` in `shared.ts`). The UI plan (line 330 and row 133.16) asks for "N left out for the group's settings", but the Explore spec says the opposite twice (part 3, `leftOut`: "Never sent for a Plan"; part 4: "A Plan screen shows no left-out line and its reply carries no `leftOut`: in a small group a count would hint at one member's diet or age"). The brief said to follow the plan's words, but a number on a shared screen is a privacy risk, so I built the line and its words, kept it off, and tested both ways. **Nilay decides.** To turn it on: set the switch to true and make the server send `leftOutForGroup` (one whole number for the group, never by reason or person). Nothing else changes.
2. **Heading**: "Ideas for <crew name>" as in the plan's text ("Ideas for Friday dinner crew"); the row's words "Ideas for this crew" when the name is missing.
3. **No ideas without a route**: with no route behind the port, the shelf draws nothing instead of showing made-up places. The made-up Nairobi shows only with `EXPO_PUBLIC_CREW_IDEAS=fixture`.
4. No action buttons on the cards (the action row is off until Q11 is answered); a place or event card opens its page; a thing to do has no page yet (pui34).

## Known limits

- Shots are phone width (390) only, on the web build; no 1440 web shot (the row is phone only, Q13).
- The shot run prints a page warning from the build ("Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL"). It is the build's own, not from this row.
- Tilly's context chip is off app-wide (`SUBJECT_REACHES_TILLY` false), so the Tilly sheet on the crew page shows the general prompts, as on every other screen.
- The cards are the kit's full-width 4:3 photo card, so three cards make a long page. That is the kit's card.
- A crew's ideas ask the port with the crew id. The spec's request is `for: { plan }` only; a crew with no plan has no plan id (see below).

## What is left or risky

- **Server**: the real route (`find_things` / pex35) must accept the crew (resolve to its plan, or make a plan-less group from the crew's members) and return no `leftOut`, with public reason codes only. Until then a release build shows no ideas. The live port replaces `unavailablePort` in `port.tsx` `defaultPort()` and nowhere else.
- **Mount Tilly's picks**: add `<TillyPicksForPlan planId memberNames />` to `apps/mobile/src/features/plan/screens/Pitch.tsx` (where Tilly's picks show) or `PlanHome.tsx`. Those are another row's files, so I did not touch them. `memberNames` is the plan's members' first names.
- **Link to the crew page**: nothing links to `/crew/<id>` yet (checked: only `/crew/<id>/new-plan` links exist, in `Plans.tsx:147`, `me/nav.ts:52` and `shell/links.ts:16`). Add a way in from a crew row in `apps/mobile/src/features/plan/screens/Plans.tsx` (another row's file), and a deep link in `apps/mobile/src/shell/links.ts` if wanted.
- **Screen tracking**: `apps/mobile/src/shell/analytics.ts` `SCREEN_PATHS` has no entry for `/crew/<id>`, so the crew page is not tracked as a screen (an unmapped path is skipped, nothing breaks). Adding one needs a screen name in the tracking plan.
- The text guard (names, limit words, "you") in `shared.ts` is a safety net on top of the public-code list. A wrong public code from the server with innocent words would still show; the server must keep the codes right.

## Founder said

(Nothing typed in this session.)
