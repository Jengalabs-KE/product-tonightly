Status: finished
Model and effort I ran as: sonnet, high

What I did: Built `pnpm --filter @tonightly/mobile store:shots`: one process serves the web build, answers /api from the app's own test fakes (made-up Nairobi), signs in on the fake and drives Chromium through 7 screens for 3 store sizes.
It saves plain-RGB PNGs to `apps/mobile/store-shots-out/<ios-69|ios-ipad13|android-phone>/NN-name.png` (git ignores the folder), and exits 1 on any missing file, wrong size, alpha channel, page error, error screen, spinner, blocked outside request, or "coming soon / loading / empty-state / fixture" text on screen.
Two runs on the same build are byte-identical (fixed clock Fri 11 Dec 2026 18:30 Nairobi, reduced motion, animation off). Nothing is uploaded; every request except the local server is blocked.

Files changed:
- apps/mobile/scripts/store-shots/config.mjs (devices, screens, clock, forbidden words, store rules)
- apps/mobile/scripts/store-shots/run.mjs (runner), server.mjs, world.mjs (made-up world), net.mjs (request filter), png.mjs, check.mjs (output check), cli.mjs
- apps/mobile/package.json (script `store:shots` only)
- apps/mobile/.gitignore (new: `store-shots-out/`)
- apps/mobile/README.md (new section "Store screenshots")
- apps/mobile/test/store-shots.test.ts (26 tests, no browser)

Wiring files touched: apps/mobile/package.json (one new script line). No workflow, no lockfile, no new dependency.

Tests run and result:
- pnpm install --frozen-lockfile: packages installed, lockfile unchanged; pnpm exits 1 only with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts skipped by policy). Nothing needed them.
- pnpm --filter "@tonightly/mobile^..." build: pass (geo, huddle-engine, analytics, fixtures built).
- pnpm --filter @tonightly/mobile build:web: pass ("Exported: dist").
- pnpm --filter @tonightly/mobile lint: pass (no output after `eslint .`).
- pnpm --filter @tonightly/mobile typecheck: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors).
- vitest test/store-shots.test.ts: pass, "Tests 26 passed (26)".
- pnpm --filter @tonightly/mobile test (whole app): `Test Files 1 failed | 41 passed (42), Tests 3 failed | 647 passed (650)`. All 3 failures are in src/features/party/__tests__/screens.test.tsx ("Host a party (createParty)": creates a party..., stops a party with no name..., shows the API's refusal...). I did not touch src: `git diff base..HEAD -- src` is empty, so this fails on the base too. The test hard-codes dates around 2–3 Dec 2026 (NOW 2026-12-02, planDate 2026-12-03), which the sandbox date (3 Dec 2026) probably trips. Not fixed here (outside my files). One earlier whole-suite run showed a 4th failure in a second file that did not repeat on rerun (slow-machine flake).
- pnpm --filter @tonightly/mobile store:shots (needs CHROMIUM_PATH=/opt/pw-browsers/chromium here, playwright-core's own revision is not installed): exit 0.
  Output: "store shots: 20 files, all the declared size with no alpha channel, in .../apps/mobile/store-shots-out". Run again with --out to another folder: `diff -rq` printed IDENTICAL.
  Files (bytes): android-phone 01-today 238158, 02-explore 188030, 03-place 142917, 04-event 172301, 05-plan-vote 186492, 06-ask-tilly 170980, 07-me 123479 (all 1080x1920);
  ios-69 01-today 363575, 02-explore 312152, 03-place 229113, 04-event 254783, 05-plan-vote 222243, 06-ask-tilly 283663, 07-me 165712 (all 1320x2868);
  ios-ipad13 01-today 448325, 02-explore 435979, 04-event 187391, 05-plan-vote 168561, 06-ask-tilly 260322, 07-me 126286 (all 2064x2752).
  `file` on all 20: "PNG image data, ..., 8-bit/color RGB, non-interlaced" (no alpha).
  Also ran `--dark`: 40 files, all passed (not committed; dark files end in -dark).
- `git status` after a run: only my own change shown, store-shots-out is ignored (`git check-ignore -v` names apps/mobile/.gitignore:2).
- Preview server stopped after the run (curl to 5188 gives 000).

Self-check against the brief:
- One command saves every configured screen for all three sizes: store:shots run above, 20 files, exit 0.
- Exact pixel size and no alpha: the run's check (check.mjs/png.mjs reads each file's header) and test cases "rejects a wrong size", "rejects a file with an alpha channel", plus `file(1)` output above.
- Missing screen, wrong size, page error or error screen fails the command: runner deletes old files first, then verifies every expected file, and exits 1 on page/console errors and on the error-boundary/turn-failed testIDs and spinners. Proven for real: before I set the place scroll, the run printed "store shots FAILED (2): ... place: the picture shows text that marks an empty, loading or unfinished screen (photos coming) / ... 03-place.png: missing" and exited 1. test: output check test (missing/size/alpha), cli test.
- Only made-up data, no request leaves the machine, nothing uploaded: net.mjs allows only the local server origin (plus data:/blob:/about:), refuses everything else including web sockets; a blocked request fails the run; Chromium is the only client; no upload code exists. test: "refuses an outside address" (15 cases).
- No captured screen shows coming soon, opens soon, empty state, stub: the runner reads the text actually on screen (inside the viewport) and fails on config.mjs FORBIDDEN_TEXT (coming/comes/opens/opening soon, "photos coming", loading, searching, offline, error and empty-state titles, fixture, made-up). test: "catches the words", "catches every empty-state and error title the app's UI kit can show" (reads EMPTY_COPY/ERROR_COPY).
- Output folder not in git: `git status` after a run, above.
- Hand-over says Status: finished and is pushed: this file.

What I saw in the pictures (looked at ios-69 today, ask, event, place; android place; ipad today, plan, event, me; earlier phone-size explore, plan, me):
- Today: "Good evening, Amani", the Ask Tilly bar, a "Saturday brunch" plan card (3 in the plan, closes in 5h, Vote), "Events tonight" with Rooftop house sessions tonight 10pm, Right now list. Looks like a real evening.
- Explore: search, category chips, Events tonight, New this week. A "Search with filters" button floats over the second row (the app's own layout).
- Place (Ndizi Grill): scrolled so the name is at the top; shows address, open now, ratings 4.6 friends / 4.4 Plansy, Directions/Save/Write a Take, tabs, hours, Pitch and Book buttons. The title sits close to the top edge since there is no status bar on the web.
- Event (Rooftop house sessions): illustration, Fri 11 Dec date tile, tickets box, Verified, About, Pitch and Get tickets.
- Plan vote: "3 of 3 voted", three pitched places with In/Maybe/Pass, my vote on Ndizi Grill filled in, per-place counts, Done for now and Lock it now.
- Ask Tilly: question chip, Tilly answer, "My pick" card with Verified, Halal and room for 6 and under KSh 2,000, Plan this / Details / Save, two more result rows, follow-up chips.
- Me: Amani, @amani.ke, stats, Seen/Crews, Takes list with four visited places and stars.
- Content is made-up Nairobi venues; no real people, numbers or logos. No picture is centred on drinking. Event/Ask pictures are the app's drawn illustrations, not photos.
- iPad pictures are the phone layout stretched: plan vote, event and Me are half empty at the bottom. This is the app, not the pipeline.

Known limits:
- Renders of the web build in Chromium, not device captures: no native status bar, no native map, web fonts/scroll. A simulator pass on the Mac may still be needed for the final upload.
- The app has no tablet layout (iPad pictures are stretched phone layouts). Place page is left out on iPad: nothing scrolls, so the grey "Illustration: photos coming" badge would show (config `skipDevices`, so the iPad set has 6 screens, the others 7).
- Place and event hero pictures are the app's illustrations, "photos coming" is its own wording for that.
- Chromium path: playwright-core 1.65.1 finds no browser of its own here; set CHROMIUM_PATH (the run also tries /opt/pw-browsers/chromium, /usr/bin/chromium...). Not installed by me.
- Store rule sources: Apple sizes and Google's 320–3,840 px / 8 MB / 2–8 phone screenshots read from the stores' pages on 3 Dec 2026. The "long side at most twice the short side" Play rule is from the brief; the page did not state it.
- Google Play takes 2 to 8 phone screenshots: use 7 light OR 7 dark, not both.
- The web build is made without release settings, so the app logs one "Release build is missing EXPO_PUBLIC_..." console error; it is the only console error allowed (config ALLOWED_CONSOLE_ERRORS).
- Made-up names inside the fakes that would show ("Made-up Events (fixture)", "Made-up Friend A"...) are replaced in the pipeline's world layer with plain wording; test-warning flags on place cards (unconfirmed allergy, hours unknown) are dropped, only the 18+ rule stays. I also added four made-up Takes for the signed-in person and a "Saturday brunch" plan. All inside apps/mobile/scripts/store-shots/world.mjs; the app's fakes are unchanged.

What is left or risky:
- APP BUG FOUND (not fixed, outside my files): on the web build, Ask Tilly with the live route always shows "offline". `expo/fetch` on web is `globalThis.fetch` taken off `window`, and `liveTilly` calls it as `d.fetch(...)` (a method of another object), which Chromium rejects with "Illegal invocation". The runner works around it with an init script that rebinds window.fetch to window. Native apps are not affected. Whoever owns apps/mobile/src/features/ask/model/useTilly.ts should wrap it (`(...a) => fetch(...a)`).
- Party screen tests (3) fail on the base; probably date-dependent (see above).
- Place page text and "Plansy 4.4 / 12 Takes" etc. are test numbers; fine for pictures, not product claims.
- Seven screens use the current screens as they are; if screens change, rerun and look at the pictures again (the pipeline checks words and sizes, not looks).
- Screens left out of the set on purpose: Plans, Activity (not asked), booking, directions, home-safe, square-up, result (not checked; "coming soon" risk not assessed). iPad place page, above.

## Founder said
nothing
