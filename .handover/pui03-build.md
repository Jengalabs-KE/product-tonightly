Status: finished

Model and effort I ran as: fable, high

What I did:
- Built `ExploreCard` in both v2 kits. It draws a place, an event or a thing to do the same way, with the one-tag rule (`cardTag`), fail-closed reasons (`cardReasons`), the per-kind actions and the More menu with Not for me and a 5 second Undo.
- Added 20 stories per kit, a test file per kit with one named test group per "Done when" line (158 web tests, 157 phone tests), and 18 screenshots in `.shots/pui03/`.
- Copied `explore/model.ts` unchanged into both kits. No app screen uses the card yet.

Files changed:
- packages/ui-native/src/v2/exploreCard.tsx (new)
- packages/ui-native/src/v2/exploreCardStories.tsx (new)
- packages/ui-native/src/explore/model.ts (new, copied with `git checkout f31c33a5 -- <path>` from `oracle/pex40-build-mac`)
- packages/ui-native/scripts/shots-pui03.mjs (new)
- packages/ui-native/test/exploreCard.test.tsx and test/__snapshots__/exploreCard.test.tsx.snap (new)
- packages/ui-web/src/v2/exploreCard.tsx (new)
- packages/ui-web/src/v2/exploreCardStories.tsx (new)
- packages/ui-web/src/explore/model.ts (new, copied the same way)
- packages/ui-web/scripts/shots-pui03.mjs (new)
- packages/ui-web/test/exploreCard.test.tsx and test/__snapshots__/exploreCard.test.tsx.snap (new)
- .shots/pui03/ (18 screenshots)
- .handover/pui03-build.md

Both `explore/model.ts` files have blob id `6217e3821747e4c5e9b04cd070d031b03ab910fd` (`git hash-object`, run on both).

Wiring files touched:
- packages/ui-native/src/v2/index.ts and packages/ui-web/src/v2/index.ts: six export lines for the new parts, the same text in both. Nothing else.
- packages/ui-native/src/v2/base.tsx and packages/ui-web/src/v2/base.tsx: two new `ICONS` entries (`dots-three` for More, `ticket` for Get tickets) and the two names in the icon import. No component changed.
- packages/ui-web/src/v2/v2.css: one new block at the end. Every class starts `.xc-`. No existing rule changed.

Tests run and result:
- `pnpm install --frozen-lockfile`: exit 1 in this cloud container. Every package installs, then pnpm stops with `ERR_PNPM_IGNORED_BUILDS` ("Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5"). The base branch does the same here. The tools all run.
- `pnpm turbo run lint typecheck test --filter=@tonightly/ui-native --filter=@tonightly/ui-web`: fails to start here, on the base branch too: "@tonightly/ui-web#typecheck: ERROR unable to spawn child process: Exec format error (os error 8)", "Tasks: 0 successful, 6 total". Turbo cannot start this container's pnpm wrapper. No task ran, so this says nothing about the code.
- The same run with the repo's own turbo, `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/ui-native --filter=@tonightly/ui-web`: pass.
  - `Tasks:    6 successful, 6 total`
  - ui-web: `Test Files  8 passed (8)`, `Tests  773 passed (773)`
  - ui-native: `Test Files  9 passed (9)`, `Tests  825 passed (825)`
  - The card's own files: ui-web `Tests  158 passed (158)`, ui-native `Tests  157 passed (157)`, 40 snapshots each in their own snapshot file.
- `pnpm --filter @tonightly/ui-web build`: pass. "Tokens are up to date." "Wrote dist/tokens.css, dist/styles.css and dist/v2.css".
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/mobile` (the same task as `pnpm turbo run typecheck --filter=@tonightly/mobile`, started the way that works here): pass. `Tasks:    5 successful, 5 total`.
- No existing snapshot changed. `git diff --stat` against the base lists only new files, the five wiring files and this hand-over.
- No CI was run and no workflow was touched.

Self-check against the brief:
- Stories: test group "stories" in both kits. It checks the 20 ids in order (18 of kind and state, plus `ExploreCard-place-loading` and `ExploreCard-place-menu`) and snapshots each in light and dark into the card's own snapshot file.
- One tag: test group "one tag". All 16 on/off mixes and each of the four warnings (40 cases), on `cardTag` and on the drawn card. Order: warning, then Unconfirmed, then buzz, then New this week.
- Warning hides buzz: test group "warning hides buzz". For each warning in each theme, the buzz words are not in the card or its label.
- Two reasons: test group "two reasons". 0, 1, 2 and 5 reasons draw 0, 1, 2 and 2.
- Reasons fail closed: test group "reasons fail closed". Five audiences (shared, shared left out, personalisation off, personalisation left out, both left out) see no personal reason, flagged or not. A sensitive reason is never drawn.
- Social line: test group "social line". The friends line and faces are dropped for the same five audiences. A rating reads star, "4.6 Plansy (58)", with tabular numbers.
- Actions: test group "actions". Place has Book, event has Get tickets, thing has Directions, then Plan this and Save. A missing callback draws no button. No other kind's action shows.
- Menu: test group "menu". More opens a sheet with Why this?, Not for me, Share, Report a problem. Each row calls its own callback once and closes the menu.
- Menu keyboard (web kit only): test group "menu keyboard". More is a real `button`, so Enter and Space open it (the test checks the element, not the key press, because jsdom does not turn keys into clicks). Esc closes it and focus goes back to More. After Not for me focus is on Undo, and after Undo it is back on More.
- Not for me: test group "not for me", with fake timers. Undo inside 5 seconds restores the card, calls `onUndo` and never calls `onNotForMe`. With no Undo, `onNotForMe` is called once at 5 seconds.
- Photo and loading: test group "photo and loading". No photo and a photo that fails both draw "No photo yet". Loading draws a skeleton with no text and no buttons.
- Verified: test group "verified". The seal sits after the title and is not a tag: with a warning set there is the seal and exactly one tag.
- A11y: test group "a11y". The label holds title, meta, each shown reason, the social line and the tag in words. Every button, image and dialog has a name. Every button of the card is at least 44 by 44 (rendered size styles in the phone kit, the `.xc-` rules in the web kit).
- No accent: test group "no accent". No rendered colour or class uses an accent role in light or dark. A second test proves the scan does see Jacaranda when it is there.
- Contrast: test group "contrast", with the kit's `contrast` and `composite` from `src/a11y/contrast.ts`. Every text pair is at least 4.5:1 and every control edge at least 3:1, in both themes. The tag is checked on a white photo and on the no-photo tile.
- Same part in both kits: test group "parity". Same export lines, same 28 prop names but for `onPress` / `onClick`, the rules block is the same text in both files, and the two `explore/model.ts` files are byte-identical.
- Kit tokens only: test group "kit tokens only", and this grep, which counts hex colours, raw palette tokens, px font sizes and px radii:
  `grep -cE '#[0-9a-fA-F]{3,8}\b|tokens\.color\.|--color-(neutral|status|brand|vote|gradient)|font-size\s*:\s*[0-9.]+px|fontSize\s*:\s*[0-9.]+|font\s*:[^;]*[0-9]+px|border-radius\s*:\s*[0-9.]+|border\w*Radius\s*:\s*[0-9.]+|radius=\{[0-9]' packages/ui-native/src/v2/exploreCard.tsx packages/ui-web/src/v2/exploreCard.tsx`
  Output:
  `packages/ui-native/src/v2/exploreCard.tsx:0`
  `packages/ui-web/src/v2/exploreCard.tsx:0`
  The same pattern on the `.xc-` block alone (`awk '/Explore card \(row pui03\)/{on=1} on' packages/ui-web/src/v2/v2.css | grep -cE '...'`) prints `0`.
- Screenshots: taken, and I looked at them. `ls .shots/pui03`:
  ```
  native-event-dark.png
  native-event-light.png
  native-place-dark.png
  native-place-light.png
  native-thing-dark.png
  native-thing-light.png
  web-event-dark-1440.png
  web-event-dark-390.png
  web-event-light-1440.png
  web-event-light-390.png
  web-place-dark-1440.png
  web-place-dark-390.png
  web-place-light-1440.png
  web-place-light-390.png
  web-thing-dark-1440.png
  web-thing-dark-390.png
  web-thing-light-1440.png
  web-thing-light-390.png
  ```
  Each board shows one kind's six states. Phone boards are 390 wide (viewport 390 by 844, full page). Web boards are 390 and 1440 wide. Commands: `node packages/ui-native/scripts/shots-pui03.mjs` and `node packages/ui-web/scripts/shots-pui03.mjs`. Both print `ok` per board and fail loudly if a sample photo does not load.
- The four test commands: two pass as worded. The other two fail in this container for causes outside this change (see "Tests run" and "Known limits"). The same checks pass when started with the repo's own turbo.
- Hand-over: this file, pushed.

The card next to the prototype's `explore-up` rows, one line per kind:
- Place: the prototype row is compact (44 px thumbnail, rank number, no actions, a cobalt buzz pill with a source and age line, open status in colour). The card has a full-width 4:3 photo, no rank, the opening time as a plain reason, buzz as one neutral glass tag on the photo, and an action row. The buzz source and age are in the spoken label only.
- Event: the prototype row shows "Kamau and Nia going" as plain text and a cobalt "Selling fast" pill with "Mookh · 3h ago". The card adds the friends' initials before the line, draws "Selling fast" as the glass tag, shows no source line, and has Get tickets.
- Thing to do: the prototype's `explore-up` has no thing-to-do row to compare. The card draws it like the other two, with Directions as its own action.

Known limits:
- `pnpm install --frozen-lockfile` exits 1 here (`ERR_PNPM_IGNORED_BUILDS`). The tracker already lists "pnpm approve-builds allowlist" as open. I did not change workspace settings; they are outside this part.
- `pnpm turbo run ...` cannot start tasks in this container ("Exec format error (os error 8)"). `node_modules/.bin/turbo run ...` runs the same tasks.
- The Undo time is fixed at 5 seconds. There is no prop for it.
- If the card leaves the screen during the 5 seconds, the choice stands: `onNotForMe` is called once then.
- A friends line with faces counts as personal unless it carries `personal: false`. A shared screen does not show it.
- A warning value this build has no words for draws no warning tag, but it still hides the buzz.
- The rating uses the kit's star icon, not a "★" character. The spoken label says "Rated 4.6 out of 5 on Plansy, 58 ratings".
- More sits at the far right of the action row, not on the photo. It is a sibling of the card's main button, so no button sits inside another button.
- The tag is the kit's glass `Tag` on one more glass plate of the card's own. That keeps white text at 4.5:1 even on a white photo.
- One extra prop, `menuInline`, draws the menu open and in place. Only the open-menu story and tests use it.
- The stories declare a local `Story` type (the same shape as in `stories.tsx`), so the web build does not pull `stories.tsx` into `dist`.
- The web kit's meta and reasons lines use `as="div"`, because the kit's `Text lines={2}` does not clamp on a span.
- The `.xc-` block has a few typed sizes that are not colours, fonts or radii: a 2 px line gap, the -11 px pull that lines the first icon up with the text edge, skeleton line heights, and the 2.5 px focus ring the kit uses elsewhere.
- Photos in stories and shots are the kit's hotlinked sample photos. They are stand-ins and not of these places. The shots were taken on Linux Chromium, so the system font differs from a phone's.
- The phone kit's shots come from its web preview (react-native-web), not from a phone.
- The phone kit detects a broken photo with `Image.prefetch`. I tested that in jsdom only, not on a device.

What is left or risky:
- `cardReasons` adds a fail-closed check of its own on top of `shownReasons` (it marks reasons with a `taste.`, `friends.` or `distance.` code, or no code, as personal). Move that check into `explore/model.ts` when the pex40 fix lands, then delete it from both `exploreCard.tsx` files.
- Run the two commands that fail here (`pnpm install --frozen-lockfile` and the `pnpm turbo run ...` lines as worded) on the Mac or the server.
- The buzz source and age ("Instagram, Plansy · 1h" in the prototype) are not visible on the card. Sighted users get them from Why this?. Say so if the Explore screen needs them on the card.
- Check the card once on a real phone: the long press that opens the menu, the broken-photo fallback and the sheet.

Blocked on: nothing.

## Founder said
- 3 Dec 2026, 14:31 UTC, typed in this session (it reads like the orchestrator's kit check, I cannot tell who typed it): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."

What I changed because of it: I committed and pushed the work at once, with an interim hand-over. I did not write `finished` or `blocked` then because neither was true yet. From then on I pushed after every step (tests, then each set of screenshots). The brief has no `Next:` list. Nothing else was said in this session.
