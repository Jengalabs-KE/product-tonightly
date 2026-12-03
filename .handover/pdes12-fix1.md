Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), high
What I did: The admin console is now "Plansy admin" and wears brand v2 (Paper background, Cobalt selection and primary, light and dark, from the kit's tokens). The queue "Mine" control is one whole control clear of Filter, sub-heads are sentence case, Today is in three labelled groups with calm copy, and every empty table or list has a line with the next step.
Before and after screenshots at 1440 (light and dark, 9 screens each) are in `docs/design/admin-polish-2026-12-04/`. 40 unit tests added, browser e2e passes 13/13.

Files changed:
- apps/admin/app/layout.tsx (name, v2 css import, `p2 p2-system` on body, themeColor from tokens), app/globals.css (rewritten onto v2 tokens)
- apps/admin/app/(console)/layout.tsx, app/sign-in/page.tsx, app/refused/page.tsx (name; "Tonightly team" became "Plansy team")
- apps/admin/app/(console)/page.tsx (Today uses the groups), queue/page.tsx, queue/DiscoveryPanel.tsx, places/page.tsx, places/[id]/page.tsx, events/page.tsx, events/[id]/page.tsx, events/series/page.tsx, claims, moderation, takedowns, bookings, agents, cost, sources, quality, activity, collections/page.tsx, collections/[id]/page.tsx (empty lines; "Mine" and "Past" checkbox fields)
- New: apps/admin/src/components/Empty.tsx (all empty lines in one list), TodayGroups.tsx, today-groups.ts
- New tests: apps/admin/test/unit/polish.test.tsx
- New e2e: apps/admin/e2e/shots/shots.spec.ts (screenshots + queue filter box check)
- New: docs/design/admin-polish-2026-12-04/before/ and after/ (36 images)
Wiring files touched: apps/admin/package.json (added `@tonightly/ui-web: workspace:*`, description), pnpm-lock.yaml (3 lines for that), apps/admin/vitest.config.ts (`esbuild: { jsx: "automatic" }` so unit tests can render screens), apps/admin/e2e/shots.config.ts and e2e/playwright.config.ts (optional `CHROMIUM_PATH` env for an already-installed browser; default unchanged). next.config.ts not touched.

Tests run and result:
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: COULD NOT RUN here. Turbo fails to start any child process in this container ("unable to spawn child process: Exec format error", also on `@tonightly/ui-web#build`, which I did not touch), so it is environmental, not a code failure. I ran the same checks for the one changed package with pnpm instead:
  - `pnpm --filter @tonightly/admin lint`: pass (no output)
  - `pnpm --filter @tonightly/admin typecheck`: pass (no output)
  - `pnpm --filter @tonightly/admin test`: pass, "Test Files 3 passed (3) / Tests 40 passed (40)"
  - collections unit tests (`vitest run -c test/collections/vitest.config.ts --project unit`): pass, "Tests 33 passed (33)"
  - `pnpm --filter @tonightly/ui-web build` (a new dependency): pass
- `pnpm --filter @tonightly/admin build`: pass
- `pnpm --filter @tonightly/admin e2e` (local Supabase stack and Docker did run; dev server on 5186): pass, "13 passed (1.5m)" (60-item check: 20.1 s in all)
- `pnpm shots` (both themes): "8 passed", including the filter-row box check. On the before state that check fails as expected (the "Mine" label has no width).

Self-check against the brief:
- No "Tonightly admin" left: `grep -rn "Tonightly admin" apps/admin --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=test` prints nothing; unit test "the name" also checks title, nav brand, sign-in heading and package description.
- v2 background and selection, light and dark: layout imports `@tonightly/ui-web/v2.css`, body has `p2 p2-system`; globals.css has no v1 `--color-brand-dusk`, no `@tonightly/tokens/tokens.css`, no hex colour, no own dark block (unit tests). After screenshots show Paper background and the Cobalt nav pill in light, and the lighter Cobalt pill on dark. themeColor now comes from `themes.light.bg` and `themes.dark.bg` of `@tonightly/tokens/v2`.
- Filter row at 1440: Playwright check of the label, checkbox and Filter boxes (no overlap, label not cut, checkbox beside label, inside the form) passes in both themes; after screenshot `02-queue-light.jpg` shows "[ ] Mine [Filter]". The same fix is on the Events "Past" checkbox.
- No forced capitals: unit test finds no `text-transform: uppercase` in globals.css or any screen file; screenshot `02b-queue-bottom` shows "Open alerts" and "Last nights" in sentence case.
- Today: unit tests on `todayGroups` for founder (3 groups, 9 tiles, alert tiles unchanged), moderator (1 group, no other heading), curator (2 groups), role with nothing (no groups) and all zeros (calm line in each group, no tiles).
- Empty lines: unit tests for every line in the list (at least two sentences, no "you can/click"), Today, queue (plain and filtered) and places (before search, no match, listing only) rendered with made-up data, and a scan that no screen keeps a bare grey "No …" line. Every screen and its line:
  - Today (all zero): checking "All clear. Nothing is waiting to be checked."; requests "All clear. No takedowns, reports or appeals are open."; running "All quiet. No booking needs the desk, no breaker has tripped and no pause switch is on."
  - Queue: "Nothing is waiting. New items appear here when a finder or a user report queues them." / filtered: "No items match these filters. Clear a filter to see the rest of the queue."
  - Spot checks: "No spot checks waiting. A random 5% of what is published automatically is sampled each day, and new ones appear here."
  - Discovery alerts: "No open alerts. One appears here when the nightly finder hits a problem, and closes itself when the cause is gone." Last nights: "No night reports yet. The first appears after the nightly finder has run."
  - Places before search: "Search by name to see places. Pick a listing status to browse hidden or removed ones." No match: "No place matches. Try fewer letters, or set the listing to Any."
  - Place page: history "No changes yet. Each change to this place is recorded here."; merges "No merges. A merge or a split of this record is listed here."
  - Events: "No events match. Clear a filter to see more." Event page: sightings "No source sightings yet. One appears here when a source lists this event."; history "No changes yet. Each change to this event is recorded here."
  - Recurring events: "No series yet. A repeating event is listed here once its recurring rule is saved."
  - Claims: "No venue claims waiting. A new claim appears here when an owner asks for a venue in the app."
  - Bookings desk: "No bookings need the desk. One appears here when a booking is stuck or needs a person."
  - Moderation: reports "No reports waiting. New reports from the app appear here."; appeals "No appeals. An appeal appears here when someone asks for a decision to be looked at again."
  - Takedowns: "No open takedown requests. A new request appears here with its 24-hour clock."
  - Agents: runs "No agent runs in the last 24 hours. Runs appear here as soon as an agent works."; pauses "Nothing is paused. A pause switch that is on is listed here until it is lifted."; audit "No agent actions yet. Each action an agent takes is listed here."
  - Cost: budget "No budget rows for today yet. The worker writes them with the first paid call of the day."; spend "No paid calls recorded. Paid calls are listed here as they happen."
  - Sources: list "No sources yet. Each source appears here once it is added to the hub."; opt-outs "No opt-outs yet. A source or handle that asks not to be read appears here."
  - Data quality: "No areas to show yet. Areas appear here as places are added." Activity log: "No activity matches. Clear a filter to see more, or wait for the next staff action."
  - Collections: list "No collections yet. They appear here once the collection rules are loaded."; members "No venues yet. Add checked venues below."; candidates "No live venues found for “…”. Try a different name or fewer letters."; preview "No venues yet. Added venues show here in the order they are listed."
  None of these names a button or action a role might lack.
- Before and after screenshots at 1440: both folders listed above hold 18 images each.
- Hand-over `Status: finished` and pushed.

What importing v2.css did to admin elements (and what I did):
- The kit sets `.p2 button {background:none;border:0;padding:0}` and `.p2 h1,h2,h3,p {margin:0}`, which would strip the console's buttons and spacing. I restated the console's own rules under `.p2` in globals.css (same weight, loaded later) so the console wins.
- The kit sets a 17px phone body and tight letter-spacing on `.p2`; globals.css resets to 14px and normal spacing on body.
- The kit's `.p2 :focus-visible` outline (Cobalt, 2.5px) wins over the console's own focus rule; I left it, so focus rings are the kit's.
- The kit already styles `.p2 .empty` (centred, 40px padding); my first empty-line class collided with it. Renamed to `empty-line`, and a unit test now fails if the console uses any class the kit styles at top level.
- The kit's `--accent` is the purple Jacaranda. The console's own `--accent` (v1 Dusk) is gone; its uses now read `--primary` / `--on-primary` (Cobalt), links use `--primary-text`. Status backgrounds (ok/warn/bad) and the highlighter are `color-mix` of the kit's status tokens, no hand-copied hex.

Known limits:
- Secondary buttons are now a neutral grey fill with a hairline border (primary stays the only Cobalt fill). `ActionForm` and `CollectionForm` default every form button to `primary`, so a screen with several forms (for example Claims, Moderation, Bookings desk) can still show more than one Cobalt button. I did not change which action is primary on each screen (none of those screens are in the screenshot set); a follow-up could set `variant="plain"` on the secondary forms.
- Only "Tonightly admin" was renamed, plus the sign-in and refused-page "Tonightly team" text. Other copy that says "Tonightly" (e.g. claims page "owner on Tonightly", the "Tonightly users" and "Tonightly checks" source names in the demo rows) was left: it is product copy or seeded data, not this brief.
- The queue screenshot is the first screen and the bottom of the page (the queue has 70 rows), not the full page. Screenshots were taken from `next dev` (the production server refuses requests without the gateway token); the dev badge is hidden in the spec.
- The screenshot spec lives in `apps/admin/e2e/shots/`, which `apps/admin/.gitignore` ignores (`shots/`); I added the spec with `git add -f`. A later change to that folder needs `-f` again, or that ignore line adjusted (file not in my list).
- Full-page screenshots of pages with a sticky sidebar show the sidebar ending early; that is how a full-page capture draws a 100vh sticky element.
- turbo could not run in this container (see above). The Mac or Oracle server should run the turbo line once.

What is left or risky:
- Please run `pnpm turbo run lint typecheck test --filter='...[origin/main]'` where turbo can start processes.
- `pnpm-lock.yaml` change is three lines (the new workspace dependency); `pnpm install --frozen-lockfile` passes the lockfile check.
- A designer should look at the nav's "warn" count badges (a tinted Amber on the Paper nav) and the neutral secondary buttons.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
