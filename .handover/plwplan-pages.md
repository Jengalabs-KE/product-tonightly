Status: finished
Model and effort I ran as: fable, high (the session reports fable-5-2 as both the set and the serving model)

What I did:
- The plan pages (Plans list, New plan, the plan page with every section, pitches, chat, "It's on", Square up) now draw with the v2 kit and one small stand-in file, in light and dark, at 1440 and 390.
- Re-skin only. No route, API call, word, label or rule changed. The four logic files are untouched.
- Added 280 tests for the plan pages, a screenshot script, and 24 screenshots.

Files changed:
- New: `apps/web/app/(consumer)/plans/layout.tsx`, `apps/web/src/consumer/plan/kit.tsx`, `apps/web/src/consumer/plan/plan.css`, `apps/web/src/consumer/plan/vitest.config.ts`, `apps/web/src/consumer/plan/_tests/` (setup, world, views, five test files, snapshots), `apps/web/src/consumer/plan/dev/shots-plwplan.mjs`, `.shots/plwplan/` (24 PNGs), `.handover/plwplan-pages.md`.
- Re-skinned: `PlansList.tsx`, `NewPlan.tsx`, `PlanHeader.tsx`, `PlanHome.tsx`, `PlanSections.tsx`, `Pitches.tsx`, `Chat.tsx`, `Decided.tsx`, `SquareUp.tsx`.
- Imports only: `MyPlansStrip.tsx` (see Known limits).

Wiring files touched: none. (`apps/web/app/(consumer)/plans/layout.tsx` is new and was on my list. The consumer layout, `consumer.css`, the shared components, the four `page.tsx` files and everything in `packages/` are as they were.)

Tests run and result:
- `pnpm install --frozen-lockfile`: fails here with `ERR_PNPM_IGNORED_BUILDS` (esbuild and sharp build scripts are not approved in this container). This is the machine, not the repo. `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass ("Lockfile is up to date").
- `pnpm turbo run lint typecheck test --filter=@tonightly/web`: cannot start here ("Exec format error": turbo cannot run this container's pnpm launcher). The same run through `./node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/web`: pass. `Tasks: 7 successful, 7 total`. Web tests: `Test Files 20 passed (20)`, `Tests 205 passed (205)`.
- `pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`: pass. `Test Files 5 passed (5)`, `Tests 280 passed (280)`.
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"` (it draws Square up maths next door): pass. `Test Files 2 passed (2)`, `Tests 66 passed (66)`.
- `pnpm --filter @tonightly/web run build`: pass ("Compiled successfully"; `/plans`, `/plans/new`, `/plans/[planId]`, `/plans/[planId]/square-up` are in the route list).
- Not run, as told: `e2e`, `e2e:db`, any CI.

Self-check against the brief:
- Kit-only imports: `_tests/kit-only.test.ts`. Every plan view imports only the v2 kit, `./kit` and its own logic. `kit.tsx` is the only file that names the old kit, and the test lists exactly which parts.
- Tokens only: the same test file reads every plan file for hex, `rgb(`, px font sizes and px corners. By hand: `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(|font-size:\s*[0-9.]+px|border-radius:[^;]*[0-9]px" apps/web/src/consumer/plan --include=*.tsx --include=*.ts --include=*.css --exclude-dir=_tests --exclude-dir=dev` prints nothing.
- Each view draws in light and dark: `_tests/views.test.tsx` draws 31 states in each theme (Plans list with plans, empty, loading, failed; New plan; plan page voting, deciding, "It's on", no winner, cancelled, missing, error; pitches list and empty; swipe; the pitch sheet; chat; Square up before and after "Work it out"). One snapshot a state is kept, because the markup is the same in both themes: the test also proves no view carries a colour of its own. The 24 screenshots show both themes for real.
- Theme follows the page: `_tests/theme.test.ts`. I chose the CSS way, no script. The kit's root is drawn as "system". The wrapper carries both themes' colours from the kit's tokens. `plan.css` maps them onto the kit's roles under `html[data-theme="light"]` and `html[data-theme="dark"]`. The screenshots were shot with the device set to the other scheme, so they only look right because the page's choice wins.
- Every e2e selector still present: `_tests/selectors.test.tsx`, one case for each thing `f04-group-plan.spec.ts` looks for, in its order. `c-keycode`, `li.c-pitch` and every `-h` id are kept.
- Behaviour unchanged: web tests before 205 passed, after 205 passed. `git diff --stat` of `usePlan.ts`, `squareup-action.ts`, `deadline.ts`, `words.ts` against the base prints nothing.
- Privacy: `selectors.test.tsx`, "what is private stays private". A friend's budget of 4321 shows in her own field only. Eight organiser states have no "4321", "4,321" or her no-go. Flags and totals name nobody.
- One filled button a view: `views.test.tsx` counts them in all 31 states and names the filled one in 14. An open sheet counts as its own view.
- Names and sizes: `views.test.tsx` checks every button and link without words has `aria-label`, and every field has a label. `kit-only.test.ts` checks every stand-in control is at least 44 by 44 and that nothing removes the focus outline.
- Contrast: no colour pair of my own. Every colour in `plan.css` is a kit variable (a test checks each one).
- Pages outside `/plans` untouched: `git diff --stat oracle/plwplan..HEAD` outside the plan folder, the shots and this file shows one file, the new plans layout. Every rule in `plan.css` sits under the kit's root (a test checks each selector). Three pages outside `/plans` borrow from the plan folder: Me and Privacy take `Card` from `PlanSections.tsx`, and Home takes `MyPlansStrip`. Both still get the old kit's parts, with the same markup as before (`kit-only.test.ts`, "pages outside /plans that borrow from the plan folder").
- Screenshots: `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs` wrote 24 files to `.shots/plwplan/`, named `<view>-<1440|390>-<light|dark>.png`.
- Lint, typecheck, test and plan tests pass: see above.

Screenshots against the prototype (`design/prototype-v2/shots/`):
- `plans-list`: same large title, grouped rows and status tags. No photo card on top and no Plans/Crews switch: the list route sends no photos, and crews are not on this page.
- `plans-empty`: the kit's empty state with its one filled "Start a plan". The top-right button turns grey so there is still one filled button.
- `new-plan`: same chips (grey, chosen one dark) and one filled button at the bottom. It keeps today's form (time slider, name, crew, approval switch, deadline), not the prototype's shorter sheet with "Let Tilly pick".
- `plan-voting`: same steps row and section order. A dark header card stands in for the prototype's photo. Votes are In, Maybe, Pass buttons (decision 17), not the prototype's single tick.
- `plan-itson`: same green tick, big name and Tilly line. Facts are a plain list, not the photo card. Booking stays "message or call the venue yourself", as today.
- `square-up`: same grouped list of shares. It keeps today's calculator; the prototype's "Pay with M-Pesa" screen belongs to the night page, not this one.

Known limits:
- The components kept their own state and effects. To draw each state in tests, each took one optional `initial` prop that seeds its state. The pages never pass it. I chose this over splitting each file into a view and a data hook, because it changes no behaviour.
- `MyPlansStrip.tsx` shows on Home, outside the plans layout, where `v2.css` is not loaded. It still draws with the old kit's `EmptyState` and `PlanCard`, now imported through `kit.tsx`, and keeps Home's `Section`. It moves to v2 with Home.
- `PlanSections.tsx` still exports a `Card` on the old kit, because Me and Privacy import it and have no v2 styles. It is `OldCard` in `kit.tsx`, word for word the old one. Plan files use the v2 `Card` from `kit.tsx`. When Me and Privacy move to v2, delete `OldCard` and that export.
- The screenshots show the page inside the app's real stylesheets, but without the top bar, footer and tab bar, and with this machine's system font. They were not shot from the running app: that needs a signed-in session and the API.
- The end-to-end test was not run (as told). The selectors test stands in for it.
- In dark, the kit's own `--dim` and large shadow use pure black. Mine use the darkest grey token, because plan files may hold no hex. The difference is not visible.

What is left or risky:
- `apps/web/src/consumer/consumer.css` (not mine): the old shell's cream page colour shows as a strip under the plan pages in light mode, from `.c-main { padding-bottom }` and `.c-page`. It goes when the shell moves to v2. Exact change if wanted sooner: in `consumer.css`, add `.c-main:has(> .plw-theme) { padding-bottom: 0; }`.
- `consumer.css` rules nothing uses any more, safe to delete: `.c-plan-head` (2 rules), `.c-steps` (4), `.c-pitch .tn-art` (2), `.c-pitch-vote` (2), `.c-tally`, `.c-chat`, `.c-msg`, `.c-msg-me`, `.c-winner`, `.c-winner .c-plan-head`, `.c-winner-moon`, `.c-moon-rise` with `@keyframes c-rise` and `c-fade`, `.c-swipe-wrap` (2), `.c-share` (2), `.c-planlist`, `.c-planrow` (3), `.c-title-link` (3). `.c-pitch` (2) and `.c-keycode` are still matched but fully overridden by `plan.css`; they can go too.
- Directions on the plan card is now built in `Decided.tsx` with the same address and the same screen-reader name as the shared `DirectionsLink`. If that shared link changes, change this one too.
- Next keeps a stylesheet loaded after you leave a page. `v2.css` and `plan.css` only style things under the kit's root, so other pages do not change; a test holds `plan.css` to that.
- Home now loads the v2 kit's code (not its styles) through `kit.tsx`. Small, but new.

For the kit:
- `ActionButton`: the kit's button that can submit a form and show it is busy. The kit's `Button` has no `type` and no loading state.
- `LinkButton`: a link that looks like the kit's button (new tab, `aria-label`). The kit has none.
- `Chip`, `ChipRow`: choice chips that say if they are pressed. The kit has no chip.
- `TextField`: label, hidden label, error text, icon. The kit has no field. `plan.css` also styles a plain `select` and a date field.
- `Toggle`: a switch. The kit has none.
- `SegmentedControl`: two or three tabs with arrow keys. The kit has none.
- `Notice`: an inline note in five tones. The kit has none.
- `Disc`: a round icon badge (the "It's on" tick, the error mark). Replaces the old moon mark.
- `Empty`: the kit's `EmptyState` with the old kit's words (`EMPTY_COPY`). The words should move to the kit.
- `ErrorState`: title, text and retry, announced as an alert. The kit has none. Words from the old kit's `ERROR_COPY`.
- `Sheet`: the kit's sheet plus a Tab trap, and a centred column on a desktop. The kit's sheet lets Tab leave the dialog and is full width at 1440.
- `PitchCounter`, `TillyBubble`, `Thumb`: plan parts the kit lacks. `Thumb` shows an icon because pitches carry no photo.
- `Heading`: a heading with an `id`. The kit's `Text` takes no `id`, so it cannot name a section.
- `PlanTheme`: makes the kit follow `html[data-theme]`. The kit's "system" theme follows only the device. Also, the kit's `.p2.p2-dark X` rules do not apply in system-dark.
- Re-exported from the old kit and restyled in `plan.css`: `Countdown`, `HuddleVote`, `RoundVoteButtons`, `SwipeCard`, `TimeRangeSlider` (drag, arrow keys and a ticking clock live inside them). `SwipeCard` still draws the old kit's picture.
- Re-exported from the old kit, unchanged, for Home only: `EmptyState` as `HomeEmptyState`, `PlanCard` as `HomePlanCard`.
- `OldCard`: the old titled card on the old kit's `Text`, for Me and Privacy only (see Known limits). `Card` is its v2 twin for the plan pages; the kit has no titled card.
- Missing icons: WhatsApp, link, a plain filled tick (the kit's filled `check` draws a box), clock, calendar-x. Missing variable: black.
- Old `Badge` became the kit's `Tag`. `Tag` takes only a string and no `aria-label`.

## Founder said
- 2026-12-03 14:31 UTC, typed in this session: "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: pushed the work so far at once, and from then on committed and pushed after every file group instead of at the end. At that moment the status stayed "started", because the part was neither finished nor blocked and saying either would have been untrue. The brief has no Next list.
