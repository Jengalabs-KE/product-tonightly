# Review: pui11b, round 1

Branch reviewed: `oracle/pui11b` at 4dece94 (diff against `origin/main`).
Reviewer: fresh session, opus, effort high. Report only; nothing fixed.

Round 1 was earned: the build hand-over has a test for each "Done when" line, pasted lint, typecheck and test output
(turbo could not start in the builder's container, so the three package scripts were run directly), a self-check and
known limits.

Round: 1
Findings: 11
Blockers: 1
Majors: 1
1. [blocker] apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx:75 (with useLinksAndPosters.tsx:74 and posters.ts:220) In every build that is not in fixture mode the card uses the live poster port. The live server has no image reader (`NoReader`; `setSubmissionReader` is called nowhere in `apps/api/src`), so every photo is uploaded, comes back `readFrom: "nothing"`, and the card says "I can't read images yet. A person on our team will look at it." No one ever looks: the draft stays a draft, is never sent to the team, and is deleted after 7 days with its poster (`submissions.expire_draft`). Before this part the same photo button opened the old poster flow, where the person could type the details and send them. So in a live build the person is told something false, their poster is lost, and sending an event from the Tilly sheet no longer works at all. The words are the brief's, but by the severity meanings this is a wrong result and data loss on a main path. Fix: when the reading is "unavailable", show the empty "Check what we read" form so the person can type the details and "Send to Plansy" (as `PosterSheet` does), with a true line such as "I can't read images yet. Add the details and a person on our team will check them."; or keep the photo button on `/ask?poster=1` until the reader exists. Test: live-shaped port returning `readFrom: "nothing"` still leads to a send.
2. [major] apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:156 (and TillyAnywhere.tsx, the turns map) A card is drawn in `tail` while it is the newest thing, then moves into `before(i)` inside a turn's Fragment once the next turn arrives. That is a different place in the tree, so React unmounts and remounts it. Checked with a throwaway test (not committed): pick a poster, change the Name to "Edited by me", tick the rights switch, ask Tilly anything, and the Name is back to the read value and the switch is off. Each remount also reads again: the link reader is asked a second time, and with the live poster port the image is uploaded again as a second draft. A person who asks Tilly a question while checking a poster loses their edits. Fix: draw turns and cards in one keyed list (merge both by position into a single array) so a card never changes parent; add a test that edits survive an Ask and that `read`/`readPoster` are called once.
3. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:31 `hostOf` takes off one trailing dot only. Checked: `https://instagram.com../p/x` and `http://localhost../` both classify as `web`. Fix: strip `/\.+$/` (or refuse a host with an empty label) and add both to the table.
4. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:13 Other hosts of the same networks are `web`: `threads.net`, `ig.me`, `m.me`, and X mirrors `fxtwitter.com`, `vxtwitter.com`. Short links such as `bit.ly` that lead to a social post are `web` too. Harmless today (the app's reader is closed), but once the live reader lands these would read and show post text. Fix: add the Meta and X hosts; write into the live reader's brief (pex47, pex82) that it must classify again after every redirect.
5. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:35 Names that point inside a private network are `web`: checked `localhost.localdomain`, `router.home`, `127.0.0.1.nip.io`. A text check cannot catch every such name. Fix: add `localdomain`, `home`, `corp`; and record for the live reader that it must refuse after DNS when the address is private, loopback or link-local.
6. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:217 Offline, a pasted link that was alone in the field is wiped: `onPasteLink` in the hook does nothing offline, but `setText(fieldAfterPaste(...))` still empties the field, so the link vanishes and no card is made. Fix: empty the field only when a card was made (let `onPasteLink` return whether it added one).
7. [minor] apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:155 The kit reports a link as "pasted" whenever a change adds more than one character, which also happens with keyboard suggestions and swipe typing. A person typing `https://lantern` who taps a suggestion gets a card for a partial address ("I can't open that page.") and the field emptied mid-typing. Fix: empty the field only when the field held no link before the change and the link arrived in one change of its full length.
8. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:128 Only the first link gets a card. Checked: "compare https://a.example/x and https://b.example/y" asks Tilly "compare and https://b.example/y": the second web link goes to Tilly as raw text with no card and no reading, and the sentence loses its meaning. Fix: a card for each web link in the message, or a plain line that only the first link is read.
9. [minor] apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx:46 Signing out turns a poster card into the sign-in card; signing back in (or as another account) remounts `PosterRead`, which reads the same image again, and with the live port uploads it under the new account without a new tap. Fix: drop poster cards when the session changes, or ask for a fresh pick.
10. [low] apps/mobile/src/features/ask/anywhere/shared/links.ts:132 `wordsWithoutLinks` turns line breaks into spaces whenever a link was in the message, so a multi-line question reaches Tilly as one line. Fix: collapse runs of spaces only, keep line breaks.
11. [low] .handover/pui11b-build.md:2 The build ran as Sonnet; the repo's `CLAUDE.md` rule 4 puts feature builds on Opus. Process note for the orchestrator; no code change.

## Build "Done when", one line each

- Web link card, "Reading this page…", then an answer naming the page as source with a check time: met (`links-cards.test.tsx` "web link", `links-sheet.test.tsx`, shots `web-reading-*`, `web-read-*`). Second read on remount, see 2.
- Social link (Instagram, TikTok, Facebook, X; `www.`, `m.`, short, upper case): met for the listed forms (12 cases, `fetch` and reader spies never called, account name only, network named, "Send a screenshot" opens the picker). Other hosts of the same networks, see 4.
- `classifyLink` table of at least 20 URLs with the named look-alikes and refused cases, and non-URL text gives no card or call: met (65 rows). Gaps, see 3 and 5.
- A refused page (classifier or reader) shows exactly "I can't open that page." and no detail: met.
- Poster: "Reading the poster…", then "Check what we read" with name, date, time, place, price, each editable, and "Send to Plansy"; nothing sent before that tap: met in tests (`confirm` spied, 0 calls before the tap). Edits lost on an Ask, see 2. The image is uploaded on pick, as in the old flow.
- Reading not available: the line and no made-up fields: met as written, but the promise in the line is not true, see 1.
- No caption text or image from a social post is rendered: met.
- Kit only (no hex, raw palette token, px font size or radius; no local button, chip, tag or card): met (my grep over `anywhere/shared/` found nothing; the "kit only" tests pass).
- New text and control pairs pass `passesAA` in both themes; buttons at least 44 by 44 and named: met per the "contrast and targets" tests; not measured again by hand.
- Shots of the 5 states, light and dark, 390 by 844, in `.shots/pui11/`: met (16 files; I looked at `web-read-light` and `poster-check-dark`).
- Lint, typecheck and test of `@tonightly/mobile` pass; no pui10 test changed: see Tests below; the diff adds only new test files under `anywhere/__tests__`.
- Hand-over `Status: finished` and pushed: met.

## Look-for list, short answers

1. Classifier: decimal, hex and octal IPv4, IPv4-mapped IPv6, `.local`, single labels, `localhost.`, ports, full-width letters and upper case are handled. Gaps: 3, 4, 5. Links without a scheme get no card and go to Tilly as typed text, as before this part.
2. A social or refused link that got a card does not reach Tilly; a social or refused second link is removed too. Text loss: 6, 7, 8, 10.
3. Nothing is read before a paste or tap; `confirm` only after "Send to Plansy" with the rights switch on; late results after unmount are dropped (`live` flag). Problems: 2, 9. A double tap on "Send to Plansy" can call `confirm` twice before the button turns off, as in the old flow (not counted).
4. Rated plainly in 1. The fixture link reader and fixture poster port are used only when `EXPO_PUBLIC_TILLY=fixture`, the same gate the Ask screen and `useTilly` use; `EXPO_PUBLIC_LINK_DELAY_MS` is read only inside that branch. A build without the flag shows no made-up pages or fields.
5. The card keeps the old flow's rules: signed out shows a sign-in line and no picker, rights switch before send, organiser choice before send, the four needed fields checked. It adds a price check. It drops the old flow's manual path when nothing is read, see 1.
6. `TillyAnywhere.tsx` changes are the wiring the hand-over lists; plain typed messages without a link go to Tilly unchanged (trimmed, as before). `poster/`, `voice/` and the pui10 tests are unchanged.
7. Kit only and no machine paths, secrets, personal data or real venues found (fixture hosts are `.example`).

## Tests run (diff only, each under `timeout 900`)

- `pnpm install --frozen-lockfile`: packages installed; pnpm ended with `ERR_PNPM_IGNORED_BUILDS` (build scripts of esbuild and sharp not approved). Nothing below needed them.
- `pnpm run build` in packages/analytics, fixtures, geo, huddle-engine: pass.
- `apps/mobile`: `pnpm exec vitest run src/features/ask/anywhere`: `Test Files  6 passed (6)`, `Tests  230 passed (230)`.
- `apps/mobile`: `pnpm run typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `apps/mobile`: `pnpm exec eslint src/features/ask/anywhere`: pass, no output.
- Two throwaway checks, removed and not committed: a sheet test for finding 2 (it failed as described), and a classifier probe for findings 3, 4, 5, 8 and 10.
- Not run: anything on a device, the live API or a database. No GitHub Actions.

Tests: pass
Verdict: fix needed
