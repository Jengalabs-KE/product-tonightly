Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built "Tilly anywhere": `apps/mobile/src/features/ask/anywhere/` (the rules in `context.ts`, `TillyHeaderButton` which owns the kit's `TillySheet` and runs the Ask through `useTilly` + `TurnView`), and one new `tilly?` prop on `Screen` (a header row, top right, inside the safe area).
Mounted it on Activity, plan home, crew, the booking tracker, place, event and the collection page; the talked-about page is not on this branch (see "What is left or risky").
49 new tests (rules, `Screen` prop, sheet on the real screens), 6 shots (3 screens, light and dark), a shots script and a README in the new folder.
Files changed:
- apps/mobile/src/features/ask/anywhere/context.ts (new)
- apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx (new)
- apps/mobile/src/features/ask/anywhere/index.tsx (new)
- apps/mobile/src/features/ask/anywhere/README.md (new)
- apps/mobile/src/features/ask/anywhere/dev/shots-pui10.mjs (new)
- apps/mobile/src/features/ask/anywhere/__tests__/context.test.ts (new)
- apps/mobile/src/features/ask/anywhere/__tests__/screen-tilly.test.tsx (new)
- apps/mobile/src/features/ask/anywhere/__tests__/anywhere.test.tsx (new)
- apps/mobile/src/shell/Screen.tsx
- .shots/pui10/{place,plan-home,activity}-sheet-{light,dark}.png (new, 6 files)
- .handover/pui10b-build.md
Wiring files touched (each only the lines that pass the context; one import line each):
- apps/mobile/src/shell/Screen.tsx: new optional prop `tilly`, a header row when it is set; unchanged when it is not.
- apps/mobile/src/features/activity/index.tsx: `tilly={contextFor("activity")}` on both `Screen`s (signed out and signed in).
- apps/mobile/src/features/plan/screens/PlanHome.tsx: `tilly={contextFor("plan", { name: planTitle(plan), id: plan.id })}`.
- apps/mobile/src/features/plan/screens/Members.tsx (the crew screen): `tilly={contextFor("crew", { id: plan.id })}`.
- apps/mobile/src/features/plan/screens/Booking.tsx: one `const tilly = contextFor("tracker", ...)` in `Tracker` and `tilly={tilly}` on its 4 `Screen`s (booked, waiting, counter offer, re-plan). The "before I book" screens get none.
- apps/mobile/src/features/place/PlaceScreen.tsx, apps/mobile/src/features/event/EventScreen.tsx: `<TillyHeaderButton .../>` first in their own nav bar's right group.
- apps/mobile/src/features/explore/FeedScreen.tsx: `<TillyHeaderButton .../>` in the page header, only when `feed === "collections"`.
- Not touched: `apps/mobile/src/features/talk/**` (does not exist on this branch).
Tests run and result:
- `pnpm install --frozen-lockfile`: installed all 1192 packages, then exited non-zero only with "Ignored build scripts: esbuild, sharp" (a pnpm approval notice, not a missing package; the earlier hand-over pbp09 saw the same). Nothing added.
- `pnpm turbo run lint typecheck test --filter=@tonightly/mobile`: could NOT run in this container. Turbo fails to start any task here with `unable to spawn child process: Exec format error (os error 8)` (it fails the same way on `@tonightly/analytics#build`, `geo`, `huddle-engine`, `fixtures`, which I did not touch). I built those four with `pnpm build` in each package, and ran the three scripts turbo would run, in `apps/mobile`:
- `pnpm lint` (eslint .): pass, no output after `$ eslint .`
- `pnpm typecheck` (tsc --noEmit && tsc -p tsconfig.node.json): pass, no output after the command line.
- `pnpm test` (vitest run), final run after the last code change: `Test Files  44 passed (44)` / `Tests  673 passed (673)`.
- New tests alone (`npx vitest run src/features/ask/anywhere`): `Test Files  3 passed (3)` / `Tests  49 passed (49)`.
- No CI, no `gh workflow`, no `test:api`.
Self-check against the brief:
- From each of the 8 screens the button opens the sheet with the right chip and 3 prompts: `anywhere.test.tsx` "opens from each screen", 8 cases. Place, event, collection (Explore with feed=collections), plan home, crew, Activity and the tracker render the REAL screens on the repo's fakes; the talked-about case uses a `Screen` host with the `talk` context (page not on the branch). Each also asserts the port's `ask` was not called.
- `promptsFor` gives exactly 3, word for word, general set where no row, never empty: `context.test.ts` (every screen kind; unknown kind; null/undefined context all give the Explore set).
- A prompt tap sends the right Ask: `anywhere.test.tsx` "prompt sends the Ask": port spied; `{ text, mode: "text", channel: "app", subject: { kind, id } }`, no place name in the request; plan prompt; typed message; Activity sends no subject.
- The answer shows inside the sheet; loading, nothing found, error and offline show their words; offline sends nothing: "states" (7 cases). Loading says "Tilly is looking"; nothing found shows the Ask feature's `state-nothing-found`; error says "Tilly couldn't answer. Try again." with Try again that asks again; offline says "You're offline", hides the suggestions, the words stay in the field and the port is never called. PARTIAL: the kit's composer has no `disabled` prop, so the field itself is not greyed out (see Known limits).
- "×" clears the context and the next Ask carries no subject: "clear context" (the key is absent from the request, for a prompt and for typed text); closing and reopening brings the chip back.
- `Screen` without the prop renders as before and with it draws one "Ask Tilly" at least 44 by 44, inside the safe area: `screen-tilly.test.tsx` (5 cases, safe-area insets mocked to a notch because jsdom reports zero): no header row without the prop and the body padding is unchanged (`insets.top + 6`, `insets.bottom + 24`); with it the button style is 44 by 44, the header's top padding is at least the top inset. The existing shell, plan and Ask tests pass unchanged (full suite green).
- No floating button: "placement": the button is inside the header row, the header holds neither the body nor the docked bar, no ancestor is absolutely positioned (on `Screen` pages); on Place the button is in the same nav-bar group as Share. Today (`TonightScreen`) and Explore (`ExploreScreen`) have no button, nor do other feeds such as trending.
- Nothing is sent without a tap: "opening the sheet makes no Ask and no network call": `fetch` spy never called, fake API call count unchanged, port `ask` never called, no turns drawn. Pasting a link is only passed on (nothing fetched, nothing asked). The shots script also fails if opening the sheet touches `/api/ask`.
- Kit only: the new files draw with v2 kit parts (`TillyButton`, `TillySheet`, `Notice`, `Button`, `Text`) and the Ask feature's `TurnView`/`FeedbackSheet`. A test scans the new files for hex colours, `fontSize`, `borderRadius`, `fontFamily`, "px", palette names and `accent`: none. I also ran a grep over the new files; hits are only in `anywhere.test.tsx` (the scanning test itself and the contrast test reading the kit's `accent` token): none in product code. The wiring diff grep (`#hex`, `fontSize`, `borderRadius`, `px`, `accent`, `jacaranda` on added or removed lines in Screen and the 7 screens) found nothing (exit 1). Jacaranda appears only on Tilly's mark, inside the kit's `TillyButton`.
- Contrast: "contrast" runs in light and dark with the kit's `passesAA`: text 4.5:1 for `text`/`text-2` on the sheet and on the chip fill, Notice text on the warning and error tints, `on-primary` on `primary`; controls 3:1 for the chip's "×", Tilly's mark on the glass button over the page and over a surface, the send arrow.
- Screenshots of the sheet on 3 screens, light and dark, 390 by 844, are in `.shots/pui10/`:
  `ls .shots/pui10` = activity-sheet-dark.png, activity-sheet-light.png, place-sheet-dark.png, place-sheet-light.png, plan-home-sheet-dark.png, plan-home-sheet-light.png.
  Made with `CHROMIUM_PATH=/opt/pw-browsers/chromium PREVIEW_PORT=5188 node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/ask/anywhere/dev/shots-pui10.mjs` from `apps/mobile`, against `expo export --platform web` built with `EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api` (no database; in-memory fakes). The script measured each button (44x44 on all 6) and the chip and 3 prompts; it started and stopped only its own server (pid it printed).
  Compared with the prototype: `design/prototype-v2/shots/tilly-light.png` is the full-screen Tilly chat (bubbles, cards, chips), not the sheet, so there is no sheet shot to match; ours follows the plan text (grabber, "Tilly", context chip, tray, composer with photo and mic) at the medium height, with the chat answers drawn by the Ask feature's cards once a prompt is tapped.
- `lint`, `typecheck` and `test` for `@tonightly/mobile` pass: see the count lines above (run through pnpm, not turbo, for the reason given).
- This hand-over says `Status: finished` and is pushed.
Known limits:
- Turbo cannot start here (Exec format error), so the "turbo run ... --filter" line was not run as written; the three package scripts were (see Tests).
- Collection, crew, Activity and the tracker use the Explore set as the general set, because the plan gives them none. The review may ask for better ones. After the chip's "×" every screen also falls back to that set.
- Offline: the kit's `TillySheet` composer has no `disabled` prop (kit file `packages/ui-native/src/v2/tilly.tsx`, off limits), so the field cannot be greyed out. The sheet says "You're offline", hides the suggestions, blocks sending and keeps the typed words. A kit change (`disabled`) would finish this.
- "Pull the sheet up for the full chat": the kit's sheet has the medium height only (`detent="medium"` fixed inside `TillySheet`). Not built; needs a kit change.
- The Ask contract (`model/contract.ts`) has no `subject` field. `askFor` builds it and the request carries it, but the fixture and live ports ignore it today, so an answer is not yet narrowed to the place or plan. The live port picks its body fields by name, so nothing extra reaches the route.
- On `Screen` pages (Activity, plan home, crew, tracker) the button has its own header row above the page's own header (back arrow, title), because those pages draw their header inside the scroll body (`PlanHeader` in `plan/ui/parts.tsx`, not on my list). It costs about 50 points of height; merging the two rows needs a change to `PlanHeader`.
- Place and event show the button once the page has loaded, not on their loading and error screens. The collections list (no single collection) also gets the button, with the context "About Collections" and no subject.
- Mic and photo: the sheet's mic and photo buttons close the sheet and go to the Ask screen (`/ask?voice=1`, `/ask?poster=1`), which keeps the microphone consent and the poster flow. The mic shows on every phone; the Ask screen says when the phone cannot record. No speech service was added.
- Focus return on close: tested on the web (focus lands on the button); on a phone it uses `AccessibilityInfo.setAccessibilityFocus` and was not run on a device (Mac check).
- Safe-area insets are zero in jsdom, so `screen-tilly.test.tsx` mocks `useSafeAreaInsets` to a notch; the real inset values are not checked on a device.
- Each time the sheet opens it starts a fresh conversation (the panel unmounts on close).
- `STATUS.md` was not updated (not on the list of files this part may touch).
- The shots run reports one page console message in the existing app: "Release build is missing EXPO_PUBLIC_WEB_URL; it will use localhost." It is not from this change.
What is left or risky:
- Mount the Tilly button on the talked-about page: when `apps/mobile/src/features/talk/` (row pui08) lands, give its `Screen` `tilly={contextFor("talk", { name, id })}`. The talk rule (chip, 3 prompts, subject kind "topic") is built and tested here.
- Kit follow-ups for a later row: a `disabled` prop and a tall height on `TillySheet`.
- Contract follow-up: a `subject` field on the Ask (`AskRequest`) and in the Ask route, so the answer uses it.
- Take the pui10 shots again on the Mac if a real-device check is wanted (these are web shots on fakes).
- Review 1: places worth a look are `TillyAnywhere.tsx` (the Ask loop is a trimmed copy of `AskScreen.ask`), the `Screen.tsx` header row, and the Booking tracker mounts.

## Founder said
nothing
