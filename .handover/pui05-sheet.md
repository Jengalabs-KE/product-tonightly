Status: finished
Model and effort I ran as: fable, high (as the launch line of this session says)

What I did: Added the two Tilly parts to the phone's v2 kit: `TillyButton` (44 point glass circle, Tilly's mark in Jacaranda, named "Ask Tilly") and `TillySheet` (the kit's `Sheet` at the medium detent, titled "Tilly", with a context chip, a tray of up to 3 prompts and a composer with photo, mic, link reporting and a send button that shows only with text).
Seven stories, 41 new tests, 14 new story snapshots and 14 screenshots (light and dark, 390 by 844). No app screen uses the parts yet (that is row `pui10`).
All data comes in as props and every tap goes out as an event. Nothing fetches, records, calls a model or knows about routes.

Files changed:
- packages/ui-native/src/v2/tilly.tsx (new)
- packages/ui-native/src/v2/stories.tsx (7 stories and their sample data)
- packages/ui-native/src/v2/index.ts (one export line)
- packages/ui-native/test/tilly.test.tsx (new, 41 tests)
- packages/ui-native/test/__snapshots__/v2.test.tsx.snap (14 new snapshots, additions only)
- packages/ui-native/scripts/shots-pui05.mjs (new)
- .shots/pui05/ (14 PNG files, new)
- .handover/pui05-sheet.md (new)

Wiring files touched:
- packages/ui-native/src/v2/index.ts: one line that exports `TillyButton`, `TillySheet` and the types `TillyButtonProps`, `TillySheetProps`, `TillyContext`, `TillyVoice`.
- packages/ui-native/src/v2/base.tsx: not touched. Every icon I needed (`sparkle`, `microphone`, `camera`, `x`, `arrow-up`) was already in `ICONS`.

Tests run and result:
- `pnpm install --frozen-lockfile`: exit code 1, a base problem, not from this change. All 1192 packages install, then pnpm stops on its build-script rule:
  ```
  Progress: resolved 1192, reused 0, downloaded 1192, added 1192, done
  Error: ERR_PNPM_IGNORED_BUILDS
    × installing dependencies
    ╰─▶ Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5
    help: Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.
  ```
  The repo has no allow-list for these build scripts (TRACKER.md, 30 Nov, lists "pnpm approve-builds allowlist" as open). The fix is in `pnpm-workspace.yaml`, which is not in my list, so I did not touch it. Lint, typecheck, tests, esbuild and the screenshots all run without those build scripts.
- `pnpm turbo run lint typecheck test --filter=@tonightly/ui-native`: pass.
  ```
  @tonightly/ui-native:test:  ✓ test/tilly.test.tsx (41 tests) 2453ms
  @tonightly/ui-native:test:  Test Files  9 passed (9)
  @tonightly/ui-native:test:       Tests  723 passed (723)
   Tasks:    3 successful, 3 total
  Cached:    0 cached, 3 total
    Time:    24.073s
  ```
  Before my change the same command gave `Test Files 8 passed (8)`, `Tests 668 passed (668)`. 668 + 41 new tests + 14 new snapshot tests = 723.
- `pnpm turbo run typecheck --filter=@tonightly/mobile`: pass.
  ```
   Tasks:    5 successful, 5 total
  Cached:    0 cached, 5 total
    Time:    23.627s
  ```
- No GitHub Actions, no `gh workflow` command, no CI run.

Self-check against the brief:
- `TillyButton` is a button named "Ask Tilly", at least 44 by 44, and a press calls `onPress`: test "button" reads the role, the name, the rendered width and height (44 from the kit token `space.cell-min`) and the click.
- Jacaranda only on Tilly's mark: test "accent only on the mark", in light and dark. It reads the rendered colours. The button's sparkle has the theme's `accent`, on plain glass. For the five open sheet stories and one sheet with everything on at once (chip, tray, text, listening) it collects every text, background, border and icon colour and finds none of `accent`, `accent-soft`, `accent-text`. It also checks that send is `primary` and the listening mic is `primary-soft`.
- Closed draws nothing: test "sheet / closed draws nothing" (`open={false}` gives empty HTML; story `TillySheet-closed` has no dialog), plus the story's two snapshots.
- Context chip: test "context chip", both cases. The label shows; "×" (named "Ask about anything instead") calls `onClearContext`; with no context, `null` or a blank label there is no chip and no "×".
- Tray: test "tray", with 0, 3 and 5 prompts. 0 (also none and blank strings): no tray. 3: all three, and a tap calls `onPrompt` with that text. 5: only the first 3.
- Composer: test "composer". Typing shows send; send calls `onSend` with the trimmed text; empty or blank text shows no send button and sends nothing, also from the keyboard's send key. The field also works with no `value` prop (it keeps its own text).
- Link: test "link", with a `fetch` spy and an `XMLHttpRequest.open` spy that are never called. A pasted address calls `onPasteLink` once with it. A typed address calls it once when it is finished (a space after it, or send). Plain text, `https://` alone, `www.` and `ftp://` never call it.
- Listening: test "listening", light and dark. "Listening… tap to stop" shows (in an `aria-live` line), the mic has the Cobalt selected look (`primary-soft` circle, `primary-text` icon, `primary` waveform) and a tap on it calls `onMic`. With `available` the mic is named "Ask by voice" and a tap calls `onMic`.
- No voice: test "no-voice". With `voice="unavailable"` (and with no `voice` prop: it is the default) there is no mic button, no mic icon, no disabled control and nothing with "voice" in its name, in the tree or for screen readers.
- Photo: test "photo". The button is named "Send a photo or screenshot" and calls `onPhoto`.
- Sheet: test "sheet". A dialog named "Tilly" at the medium detent; its close button calls `onClose`. Every button in the sheet has a name.
- Stories: `TillyButton-default`, `TillySheet-closed`, `-context`, `-tray`, `-typing`, `-listening`, `-no-voice`. The snapshot loop in `test/v2.test.tsx` renders each in light and dark (14 new snapshots). Test "stories" asserts the six sheet states are in `stories` and that each shows its own state in both themes.
- Contrast: test "contrast", light and dark, with the kit's `contrast` and `AA` from `src/a11y/contrast` (the helper `test/contrast.test.ts` uses). It reads every text and icon the seven stories draw and checks it against the colours really behind it: text at least 4.5:1, icons at least 3:1. It also checks the placeholder, the focus ring, the send circle, the waveform, and Tilly's mark on glass over the page, a surface and a sheet.
- Kit tokens only: the grep below prints nothing (0 matching lines), and the test "kit tokens only" does the same check.
  ```
  $ grep -cE "#[0-9A-Fa-f]{3,8}\b|tokens\.color|rgba?\(|fontSize|lineHeight|[0-9]px|[rR]adius[A-Za-z]*: *[0-9]" packages/ui-native/src/v2/tilly.tsx
  0
  ```
- No existing snapshot changed:
  ```
  $ git diff --stat 2de7710a..HEAD -- packages/ui-native/test/__snapshots__
   .../ui-native/test/__snapshots__/v2.test.tsx.snap  | 28 ++++++++++++++++++++++
   1 file changed, 28 insertions(+)
  $ git diff --numstat (same range and path)
  28	0	packages/ui-native/test/__snapshots__/v2.test.tsx.snap
  ```
- Screenshots: taken with `node packages/ui-native/scripts/shots-pui05.mjs` (Chromium ran in this session). Each file is 390 x 844.
  ```
  $ ls .shots/pui05
  TillyButton-default-dark.png
  TillyButton-default-light.png
  TillySheet-closed-dark.png
  TillySheet-closed-light.png
  TillySheet-context-dark.png
  TillySheet-context-light.png
  TillySheet-listening-dark.png
  TillySheet-listening-light.png
  TillySheet-no-voice-dark.png
  TillySheet-no-voice-light.png
  TillySheet-tray-dark.png
  TillySheet-tray-light.png
  TillySheet-typing-dark.png
  TillySheet-typing-light.png
  ```
  Against the prototype's `tilly` shot, in one line: the prototype shows the full-screen chat (Tilly's avatar in the nav bar, bubbles, place cards, one scrolling row of chips, a plus button and a white "Message Tilly" field on a glass bar); ours is the medium sheet before any answer, with the title centred and close on the right, the context chip, the prompts wrapped on up to three lines, a camera button in place of the plus, a grey "Ask Tilly…" field with the mic inside it, and a Cobalt send arrow only when there is text.
- Lint, typecheck, tests and the mobile typecheck pass: the count lines are above.
- The hand-over says `Status: finished` and is pushed.

Known limits:
- The composer is the last thing in the sheet's scroll area. It is not pinned to the sheet's bottom edge, because the kit's `Sheet` puts all children in one scroll view and has no footer slot. With little content there is empty sheet under the composer (see `TillySheet-context-*.png`); with long answers it would scroll with them. The fix is named below.
- A typed web address is reported when it is finished (a space after it, or send), not on every letter, so the app does not get half an address. A pasted address is reported at once. One address is reported once; after a send, or once the address has left the field, the same address is reported again if it comes back. Only the first address in the text is reported.
- Controls inside the sheet are 34 to 40 points with `hitSlop` up to 44, as the kit's `GlassButton` does in sheets. `hitSlop` works on phones; the web preview ignores it.
- The context chip and the prompt chips are drawn in `tilly.tsx`: the native v2 kit has no shared chip part yet (only `Tag`, which cannot be tapped). The photo button is the kit's `GlassButton`.
- `TillyButton` is drawn in `tilly.tsx` with the same glass look as `GlassButton` (`glass` fill, `glass-edge` hairline), because `GlassButton` cannot take an icon colour without a change to `base.tsx`. It has no on-photo look: on a nav bar over a photo the mark's contrast is not checked.
- The listening waveform is five still bars, not a moving one. Nothing records or sends audio; the kit only draws the state.
- The "accent only on the mark" test looks for `accent`, `accent-soft` and `accent-text`. It cannot look for `on-accent`, which is plain white in light and plain ink in dark.
- The screenshots are the react-native-web preview in Chromium on Linux, so the font is not the iPhone's (the "…" shows as three dots). A phone check is still worth doing when `pui10` puts the sheet on a screen.
- `packages/ui-native/README.md` does not list the new parts; it is not in my file list.
- This cloud container, not the repo: `pnpm turbo …` first failed with `Exec format error (os error 8)`, because turbo could not start the pnpm 12.23.0 that pnpm had fetched for itself (its launcher is a shell file until pnpm's own install step runs). I ran `node /root/.local/share/pnpm/.tools/pnpm/12.23.0/node_modules/pnpm/install.js` (a folder outside the repo); after that the brief's commands ran as written. `node_modules/.bin/turbo run …` also works without that step.

What is left or risky:
- `packages/ui-native/src/v2/structure.tsx` (not in my list, not touched), change 1: give `Sheet` a `footer?: ReactNode` prop and render it inside the dialog, right after the `ScrollView` (before the bottom padding). Then `TillySheet` passes its composer as `footer` and the composer stays at the bottom while answers scroll. In `tilly.tsx` that is a two-line change.
- `structure.tsx`, change 2: `Sheet` does not move for the keyboard. On a phone the keyboard will cover most of a medium sheet, the composer included. `Sheet` needs a `KeyboardAvoidingView` round its body inside the `Modal`, or `pui10` must handle it in the app. Check this on a phone before `pui10` ships.
- Close button side: the UI plan puts close on the left of the Tilly sheet; the kit's `Sheet` puts it on the right. I kept `Sheet` as it is, as the brief says.
- `pui10` still has to: pick the prompts by screen (rules), put `TillyButton` in the nav bars, decide what a nav bar over a photo shows, and wire `onMic`, `onPhoto`, `onPasteLink` and `onSend`. `pui11` reads the link.
- Answers: `children` are drawn between the context chip and the tray. The later row that draws answers should confirm that order.
- `pnpm install --frozen-lockfile` exits 1 until the repo allows (or refuses) the esbuild and sharp build scripts in `pnpm-workspace.yaml`. Nilay's call; it is already an open item in TRACKER.md.
- Take a look at the pui05 shots on the Mac or a phone if you want the real font; nothing blocks on it.

Blocked on (only if blocked): not blocked.

## Founder said
- 3 Dec 2026, 14:10 UTC (typed in this session; I cannot tell whether Nilay or the orchestrator sent it): "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: nothing in the work. The part was already finished and pushed (commit 31c49f0) when this arrived. I checked that the branch on GitHub matches my local branch, added this note and pushed again.
- 3 Dec 2026, 14:14 UTC (typed in this session; again I cannot tell whether Nilay or the orchestrator sent it): "Fable is back after the reset: carry on with your brief from where you stopped, push to your branch, and write your hand-over when done."
  What I changed because of it: nothing in the work. No step of the brief is open: the part is finished, the hand-over above is complete and the branch on GitHub matched my local branch (commit fca6abd) when this arrived. I added this note and pushed again.
