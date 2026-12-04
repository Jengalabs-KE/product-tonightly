Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high

What I did: In the phone's Tilly sheet a pasted link now gets its own card (web: "Reading this page…" then an answer that names the page as its source with a check time; social: account name only, "I can't open Instagram links. Send a screenshot instead." and a "Send a screenshot" button, nothing fetched; refused: "I can't open that page."), and the photo button reads a poster inside the sheet ("Reading the poster…", "Check what we read", "Send to Plansy", or "I can't read images yet. A person on our team will look at it.").
The read of a web page goes through a `LinkReader` port with a fixture behind it; the app uses the fixture only in fixture mode and a closed reader (every page refused) otherwise. Nothing in this part fetches.
Cards are drawn only with v2 kit parts (Notice, Button, Field, Chip, ChipRow, Switch, Text) and sit among Tilly's turns where they were made. Screenshots of the states, light and dark, are in `.shots/pui11/`.

Files changed:
- apps/mobile/src/features/ask/anywhere/shared/links.ts (new: classifyLink, accountName, networkName, linkIn, wordsWithoutLinks, LinkReader port, fixtureLinkReader, closedLinkReader, checkedLabel)
- apps/mobile/src/features/ask/anywhere/shared/posters.ts (new: reading a picked image through the poster port, day chips, price and field helpers)
- apps/mobile/src/features/ask/anywhere/shared/LinkCard.tsx (new)
- apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx (new)
- apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx (new: what the sheet does with `onPasteLink` and `onPhoto`; app defaults for the reader and the poster port)
- apps/mobile/src/features/ask/anywhere/shared/index.ts (new)
- apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx (wiring)
- apps/mobile/src/features/ask/anywhere/index.tsx (one export line)
- apps/mobile/src/features/ask/anywhere/__tests__/links.test.ts, links-cards.test.tsx, links-sheet.test.tsx (new)
- apps/mobile/src/features/ask/anywhere/dev/shots-pui11.mjs (new)
- .shots/pui11/*.png (new, 16 files)
- .handover/pui11b-build.md

Wiring files touched:
- apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx: only (1) the `Fragment` import and the hook import, (2) one `useLinksAndPosters(...)` call, (3) `onSend` now sends `shared.askText(t)` (the typed words with a handled link taken out; plain words go unchanged), (4) `onPhoto={shared.onPhoto}` instead of leaving to `/ask?poster=1`, (5) `onPasteLink` handing the link to the hook and emptying the field when the link was all that was in it, (6) the answers area shows when a card exists, and draws `shared.before(i)` and `shared.tail` among the turns.
- apps/mobile/src/features/ask/anywhere/index.tsx: one export line.

Tests run and result:
- `pnpm install --frozen-lockfile`: pass.
- `pnpm turbo run lint typecheck test --filter=@tonightly/mobile`: could not run as written. Turbo cannot start any child process in this container ("unable to spawn child process: Exec format error (os error 8)", it fails on the first dependency `build` task, before any lint, typecheck or test starts, so my code is not involved). I built the dependency packages by hand (`pnpm run build` in packages/fixtures, geo, huddle-engine; analytics built too) and ran the same three package scripts of `@tonightly/mobile` directly:
  - `pnpm run lint` (eslint .): pass, no output after `$ eslint .`.
  - `pnpm run typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no output after the command line.
  - `pnpm run test` (vitest run, whole package): `Test Files  54 passed (54)` and `Tests  1019 passed (1019)`.
  - `npx vitest run src/features/ask/anywhere`: `Test Files  6 passed (6)`, `Tests  230 passed (230)` (the 3 pui10 files plus my 3).
- `git diff --stat 56b566e -- apps/mobile/src/features/ask/anywhere/__tests__` shows only additions: links-cards.test.tsx, links.test.ts, links-sheet.test.tsx (and the lines are only "+"). No pui10 test changed.
- No GitHub Actions, no `gh workflow`, no `test:api`.

Self-check against the brief:
- Web link shows the link card with "Reading this page…", then an answer that names the page as its source with a check time: `links-cards.test.tsx` "web link" (deferred reader: the reading line has role status, then the answer holds the title, "Source: lantern-house.example" and "Checked today at 14:05"); also through the real sheet in `links-sheet.test.tsx`; shots `web-reading-*` and `web-read-*`.
- Social link makes no call at all: `links-cards.test.tsx` "social link is shown, not fetched", one case per network and per form (12 cases: Instagram profile, `m.` post, upper case, instagr.am; TikTok video, vm.tiktok.com; Facebook page, fb.watch, fb.me; X post, twitter.com, t.co). Each: the `fetch` spy and the `LinkReader` spy are never called, the card text is exactly the account name, the sentence names the network, "Send a screenshot" calls the picker once. The shot script also fails if the page asks any host but its own preview server (it passed for all 14 runs).
- `classifyLink` table: `links.test.ts` has 16 web, 20 social and 29 refused cases (look-alikes `instagram.com.example.org`, `notinstagram.com`, `fakex.com`, `max.com`, `abt.co` are web; a user name, `http://localhost`, `http://192.168.1.4`, `http://[::1]`, `ftp://`, `javascript:` and others are refused; non-URL text is refused by the classifier and gives no card in `links-cards.test.tsx` "text that is not a link"). A fetch spy shows `classifyLink` calls nothing.
- Refused page, both paths, exactly "I can't open that page." and no detail: `links-cards.test.tsx` "refused" (classifier: 5 addresses and the reader is not asked; reader: a login page, a reader that throws, a page with no title, and the closed reader; each card's text equals the sentence, no host, no code).
- Poster: "Reading the poster…", then "Check what we read" with name, day, time, place and price each editable and "Send to Plansy"; nothing sent before the tap: `links-cards.test.tsx` "poster" (the poster port's `confirm` is spied and has 0 calls after reading, editing, a disabled-button tap and ticking the rights switch; then one call with the edited fields). Also: the button stays off while a field is missing or wrong, the organiser consent choice, a failed send, signed out, and unusable photos.
- No reader: `links-cards.test.tsx` "poster, no reader": no port, a reader that returns "nothing" (even with a made-up title in its fields), and the fixture's default-only answer all give exactly "I can't read images yet. A person on our team will look at it." and no field, no "Send to Plansy". A read that throws gets its own line ("I couldn't read that photo. Try again.") because it must not promise a person will look at something that was never sent.
- No copied post: `links-cards.test.tsx` "no copied post": for five links carrying caption text in the path or query, the answers area's text is exactly the account name plus our own two sentences, and it holds no img, a, video, iframe, picture or canvas.
- Kit only: grep run in `anywhere/shared/` for hex colours, `fontSize`, `borderRadius`, `fontFamily`, `fontWeight`, `px`, palette words, `accent`, `Pressable`, `TouchableOpacity`, `Modal`, `TextInput`, `backgroundColor`, `borderColor` (comment lines left out): no match (exit 1). The same checks run as a test in `links-cards.test.tsx` "kit only", plus a check that the card files import from `@tonightly/ui-native/v2` and use Notice, Button, Field, ChipRow and Switch. The wiring diff in TillyAnywhere.tsx holds none of these words either; pui10's own "kit only" test over `anywhere/*.tsx` still passes.
- Contrast and touch: `links-cards.test.tsx` "contrast and targets": about 20 text and control pairs per theme through `passesAA`, both themes pass. Every `role=button` and `role=switch` in all states at once (a web answer, a social card, a poster check with the organiser block) has an `aria-label` and a computed height of at least 44 (and width of at least 44 where one is set); every field has a name and a height of at least 44. The shot script also measures every visible button in the answers area and fails under 44 by 44 (it passed).
- Screenshots: `ls .shots/pui11` (16 files: 8 states by light and dark): poster-cant-read, poster-check, poster-check-send, refused-login, refused-private, social, web-read, web-reading; each `-dark.png` and `-light.png`, 390 by 844 at scale 2. Taken with `CHROMIUM_PATH=/opt/pw-browsers/chromium PREVIEW_PORT=5183 node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/ask/anywhere/dev/shots-pui11.mjs` from apps/mobile, after a web export with `EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api EXPO_PUBLIC_LINK_DELAY_MS=4000`. The script started its own server on 5183 and closed it itself. I looked at three of them (web-read light, social dark, poster-check light); I did not put them side by side with the prototype v2 `submit-event` shot.
- pui10 tests unchanged and green: see the diff stat above and the 54 files, 1019 tests.
- Hand-over `Status: finished` and pushed: yes (last commit).

Known limits:
- `PosterSheet.tsx` itself is not mounted. It is built on the old kit, has its own words ("Check the details", "Send to our team"), no price field, and picks the photo itself, so it could not give the words this brief asks for, and `poster/` is off limits. `PosterCard` reuses what is there instead: `PosterPort` (read and confirm), `pickPoster`, `NEEDED`, `splitStart`, the `C_POS` consent words, and the same rules (rights switch before sending, organiser choice about showing the poster, a sign-in line when signed out).
- The fixture link reader knows three made-up pages (a venue page, a ticket page, a login page that is refused). Any other web page is refused in fixture mode, so pasting a real address into a fixture-mode build says "I can't open that page." In every other build the closed reader refuses every web page the same way until the live reader lands (rows pex47, pex82). Nothing is fetched anywhere in this part.
- A pasted link that was all that was typed now moves out of the field into its card. The kit only reports a paste when it arrives whole, so leaving the old link in the field meant the next, shorter link was not noticed. A link with words around it stays in the field until Send, and only the words go to Tilly. A social or refused address typed after the first link is also taken out of what is sent to Tilly.
- Signed out, the photo button (and "Send a screenshot") shows one sign-in line and a "Sign in" button (to `/welcome`) and opens no picker, as the full-screen poster flow does today. Before this part the photo button sent the person to `/ask?poster=1`.
- "A person on our team will look at it" is the brief's sentence. Today nothing forwards an image the reader could not read to the team; a draft only reaches the team once someone taps "Send to Plansy" on a read poster. See below.
- The shot script's `page errors` line shows one unrelated web-build warning ("Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL"); it comes from the export, not from this part.
- I added one fixture-only knob, `EXPO_PUBLIC_LINK_DELAY_MS`, so "Reading this page…" can be shot; the fixture reader waits 600 ms by default and 0 under `EXPO_PUBLIC_TILLY_FAST=1`.

What is left or risky:
- The sentence "A person on our team will look at it" promises something no backend does yet for an unreadable image (needs the later row that adds a team queue for unread posters; the live reader/poster reading rows). Review may call this a major; the words are the brief's and the UI plan's, so I kept them, but the promise should be made true before the live port is switched on.
- The live link reader (pex47, pex82) and the live poster reading model do not exist. When they do, `closedLinkReader` in `useAppReader` is the one line to swap.
- The old Ask screen's poster sheet (`PosterSheet`) is still used by `/ask?poster=1`; nothing here removes it.
- I did not compare the shots with the prototype v2 `submit-event` shot side by side.
- Turbo cannot spawn children in this cloud container, so the exact turbo command was not run (see Tests run). The three scripts it runs were.

## Founder said
nothing
