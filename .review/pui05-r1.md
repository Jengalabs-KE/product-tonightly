# Review: pui05, round 1

Round: 1
Findings: 13
Blockers: 0
Majors: 0
1. [minor] packages/ui-native/src/v2/tilly.tsx:168 The "already reported" link is only forgotten when the user types. When the app takes the link out of the field itself (controlled `value` set to "" after `onPasteLink`, no send), the same link pasted again is not reported (probe: 1 call, 2 wanted). The hand-over says the opposite. Fix: forget the reported link as soon as the text no longer holds it, and test it.
2. [minor] packages/ui-native/src/v2/tilly.tsx:47 Only the first address in the text is ever reported. A second link ("which is better, A or B?") is never reported, not at paste, not at a space, not at send. Fix: report each new address once, or say in the prop note that the app must read the others from the `onSend` text.
3. [minor] packages/ui-native/src/v2/tilly.tsx:170 A paste is guessed from "the text grew by more than one letter". A link pasted over a link of the same or longer length is not reported until a space or send, and never if the sheet is closed first. A keyboard suggestion in the middle of a typed address is taken for a paste and a half address is reported ("https://www.lanternhouse"). Fix: compare the address before and after the change, not the length; test both cases.
4. [minor] packages/ui-native/src/v2/tilly.tsx:171 A reported link that is edited while other text follows it is reported again on every key press, each time half-edited (5 key presses gave 5 more calls: ".../men", ".../me", ".../m", ".../ma", ".../map"). Fix: once a link is reported, report its edit only when the edit stops (a space typed after it, or send).
5. [minor] packages/ui-native/src/v2/tilly.tsx:150 The reported link is lost when the sheet closes, because the composer is removed. When the app keeps the text (controlled `value`), the same link is reported a second time after reopen, at the next key press or at send. Fix: on first draw, treat a link already in `value` as reported; test close and reopen.
6. [minor] packages/ui-native/src/v2/tilly.tsx:51 Closing marks stay in the reported address: "]", ">", a curly closing quote, "…", "'s", and the last ")" of "(see …/Jazz_(band))". "https://-" and "https://@" count as addresses. Fix: also cut closing brackets and quotes that have no opener inside the address; add the cases to the `findWebLink` test.
7. [minor] packages/ui-native/src/v2/tilly.tsx:174 Nothing stops the same text being sent twice. If the app does not clear a controlled `value` in the same tick (it waits for the answer), two taps plus the keyboard key gave 3 `onSend` calls. Each send will be a paid model call and one of the 5 free asks a day. Fix: a `busy` prop that hides send, or ignore a second send until the text changes.
8. [minor] packages/ui-native/src/v2/tilly.tsx:109 The composer is inside the kit Sheet's scroll view. On a phone: it is not pinned, the keyboard covers it, and (not in the hand-over) with the keyboard up the first tap on send, a prompt, the mic or photo only closes the keyboard, because the scroll view has no `keyboardShouldPersistTaps`. Not a fault of this part (the brief said keep `Sheet`), but it blocks pui10. Fix in `structure.tsx` first: a `footer` slot outside the scroll view, keyboard avoidance, `keyboardShouldPersistTaps="handled"`.
9. [minor] packages/ui-native/src/v2/tilly.tsx:21 The mic is 34 points, under the 36 point limit for sheets. `hitSlop` cannot reach past the parent view, and every parent here is exactly as tall as its control, so the real targets are about 44 by 40 (photo, send), 44 by 38 (mic), 40 by 36 (chip "×") and 36 high (prompts), not 44 by 44 as the hand-over says. No test reads the size of any control in the sheet. Fix before pui10: a 44 point composer row, mic at 36 or more, room round the chips, and a size test.
10. [low] packages/ui-native/src/v2/tilly.tsx:34 `TillyButton` and both chips are drawn in `tilly.tsx`, not built from kit parts. Fair for now: the v2 kit has no chip, `GlassButton` takes no icon colour, and `base.tsx` was closed to this build. The button has no pressed look and no on-photo look, and it will drift from `GlassButton`. Fix later: an icon colour on `GlassButton`, a v2 chip, then swap.
11. [low] packages/ui-native/src/v2/structure.tsx:177 Close is on the right; the UI plan puts it on the left for the Tilly sheet. Kept as the brief said, and noted in the hand-over. Fix with finding 8, in `Sheet`, before pui10.
12. [low] .shots/pui05/TillySheet-typing-light.png Against `tilly-light.png` and `tilly-dark.png`: the prompts wrap onto three lines (about 124 points of a medium sheet) where the prototype has one row that scrolls sideways; "Ask Tilly…" for "Message Tilly"; a camera for the plus; a grey field for a white field on a glass bar. The shots show the story frame at the top of the page, not the sheet at the bottom of a phone screen, so they do not show what is left above the keyboard. Fix: Nilay to look; one scrolling row saves two lines.
13. [low] packages/ui-native/src/v2/tilly.tsx:19 "Kit tokens only" holds for colours, type and radius. Sizes and spacing are typed as plain numbers (40, 34, 36, 14, 21, 3), and the test does not look for them. The rest of the kit does the same. Fix: none needed now; use `tokens.space` where a step exists (40 is `space[10]`).
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

Yes, all three are there.

- The build brief has a definition of done with a test for each line.
- The hand-over has the output of the package's lint, typecheck and tests (723 tests, 3 turbo tasks) and of the mobile typecheck.
- The hand-over has a self-check against each line of the brief, and its known limits.

## What I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/ui-native --filter=@tonightly/mobile`: 6 tasks successful, exit 0.
- `pnpm --filter @tonightly/ui-native exec vitest run test/tilly.test.tsx test/v2.test.tsx`: 2 files, 322 tests, all pass.
- A probe test of my own for the attack cases (17 cases, in the package's `test/` folder, deleted after the run, never committed). Findings 1 to 7 come from what it printed.
- Not run: lint, the full ui-native suite, anything else in the repo. Nothing was checked on a phone.

## Does it do what the goal says

Yes. `TillyButton` and `TillySheet` are in the v2 kit with seven stories, tests and shots. No app screen uses them. Nothing fetches: there is no network call in `tilly.tsx`, and the tests spy on `fetch` and `XMLHttpRequest`.

Every "done when" line has a test that checks the right thing. I found no line that is claimed but not tested.

## Link reporting, case by case

| Case | What happens | Right? |
|---|---|---|
| Paste into an empty field or into plain text | Reported at once, once | Yes |
| Paste a link inside a sentence, with a full stop after it | Reported without the full stop | Yes |
| Type a link a letter at a time | Reported at the space after it, or at send | Yes |
| `HTTP://A.EXAMPLE/X`, typed or pasted | Reported as typed, capitals kept | Yes; pui11 must not compare the scheme by case |
| Paste a link over a link | Not reported until a space or send | No (finding 3) |
| Trailing `.` `,` `?` `!` `)` `"` | Cut off | Yes |
| Trailing `]` `>` `”` `…` `'s`, or `))` | Kept in the address | No (finding 6) |
| Two links | Only the first, ever | No (finding 2) |
| Link edited after the report, at the end of the text | Reported again at a space or send | Yes |
| Link edited after the report, with text after it | Reported on every key press | No (finding 4) |
| Same link after send | Reported again | Yes |
| Same link after the user deletes it | Reported again | Yes |
| Same link after the app clears the field | Not reported | No (finding 1) |
| Close and reopen, app keeps the text | Reported a second time | No (finding 5) |
| Close and reopen, field keeps its own text | Text and link are gone; a new paste reports | Yes |
| Keyboard suggestion in a typed address | Half address reported | No (finding 3) |
| Plain text, `www.`, `ftp://`, `https://` alone | Not reported | Yes |
| Any network call | None | Yes |

## State between closes and contexts

- Field keeps its own text (no `value`): the text is dropped when the sheet closes. It stays when the context changes or is cleared while the sheet is open. Both are reasonable. pui10 should pass `value` if a draft must outlive a close.
- App keeps the text (`value`): the kit shows what it is given. A draft written about one place will show on the next place unless the app clears it. That is pui10's job.
- Reported link: findings 1 and 5.
- Listening: the kit holds no state. It does not call `onMic` when the sheet closes or when a message is sent. pui10 must stop the mic in `onClose`.

## Send

- Blank or spaces only: no send button, and the keyboard key sends nothing. Correct.
- The keyboard send key sends the trimmed text. Correct.
- Double send: safe when the app clears the text inside `onSend`, and safe when the field keeps its own text. Not safe when the app clears later (finding 7).

## Voice

`voice="unavailable"` and no `voice` prop both give no mic button, no mic icon and nothing disabled in the tree. Correct, and tested.

One note for pui10: on iPhone the "Listening… tap to stop" line is not read out by itself (the live-region prop only works on Android), so the app should announce it.

## The builder's known limits, rated

| Limit | A fault now? | Before pui10? |
|---|---|---|
| Composer not pinned to the bottom | No. `Sheet` has no footer slot and the brief said keep it. | Yes, must fix (finding 8) |
| Sheet does not move for the keyboard | No, same reason. | Yes, must fix: on a phone the field would be under the keyboard (finding 8) |
| First tap only closes the keyboard (my addition) | No, same reason. | Yes, must fix (finding 8) |
| Close button on the right | No. The brief said keep `Sheet` and note it. | Yes, if the UI plan stands (finding 11) |
| Controls 34 to 40 points with `hitSlop` | Minor now: the mic is under the sheet limit and `hitSlop` does not do what the hand-over says (finding 9) | Yes, fix |
| Local chips and a local button | Low. Fair with the files the build could touch (finding 10) | Can follow later |
| Only the first link is reported | Minor (finding 2) | Decide before pui11 |
| Still waveform, Linux font in shots | No | No |

## Rules

- Only files in the build's list changed. Checked with `git diff --numstat 2de7710a...2dc7c6a`.
- Snapshots: 28 lines added, 0 removed. No existing snapshot changed.
- No workflow file, no CI run, no `main` change.
- No secrets, no personal data (sample names and `.example` addresses only), no hard-coded paths in code.
- No AI vendor named in the code, comments, stories or tests. The five build commits carry the "Jenga Labs" author and no AI credit line.
- Not a finding, for the orchestrator to know: the merge commit 2dc7c6a names the earlier attempt's assigned branch in its subject. That text will be in history if this branch is merged as it is.

## Why nothing is a major

No screen uses the parts, nothing is fetched or stored, and the full text always reaches the app through `onSend`. The link faults (1 to 6) give the app a missing, repeated or half-finished `onPasteLink` call in edge cases; none loses the user's message. They should be fixed before pui11 reads links. Finding 8 would be a blocker if a screen opened this sheet today; it is the first job of pui10.
