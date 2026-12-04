Round: 1
Findings: 7
Blockers: 0
Majors: 2

Reviewed: `git diff 453b523c...b3e0db95` (oracle/pui10b against main), the build hand-over `.handover/pui10b-build.md`,
decision 29 in `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (nav-bar button, hide the mic), and the 6 shots in `.shots/pui10/`.

Earned (decision 144 (6)): yes. The hand-over has a self-check with a named test for each Done-when line and edge case,
the lint, typecheck and test count lines, and its known limits. Not a finding.

Brief checks:
- `Screen` without `tilly`: unchanged. Body padding is still `insets.top + 6` / `insets.bottom + 24`, no header row
  (`apps/mobile/src/shell/Screen.tsx:24`, tested in `screen-tilly.test.tsx`). No import cycle: nothing the new
  folder imports pulls `shell/Screen` back in.
- No place name or personal data in the Ask: holds. `askFor` sends the words, `mode`, `channel` and `{ kind, id }`
  only; the chip label (which holds the name) is never sent. But see finding 1: the live port drops `subject` too.
- Offline sends no Ask: holds (`ask` returns early, tray hidden, words kept). Save and feedback still go out (finding 6).
- The "×" clears the subject from the request: holds, but the next typed message is still a follow-up of the earlier
  subject-bound answer (finding 3).
- Light and dark: all 6 shots read well in both themes; chip, prompts, composer and the glass button are legible.
- The talked-about page is not on main: known limit, not a finding.

1. [major] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:138 (with `model/liveTilly.ts:160`, `model/contract.ts:97`) The screen's context never reaches Tilly. `AskRequest` has no `subject`, and the live port builds its body from named fields, so `subject` is dropped before `POST /ask`; the fixture ignores it too. The sheet still shows "About Saffron Yard" and offers "Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00", "Pick for us", "Somewhere cheaper". Each goes out as a bare sentence, so Tilly answers about nowhere in particular (or a different place) while the chip says it knows the place. That is a wrong answer on the feature's main path. The hand-over names it as a known limit, but the chip and the "it" prompts promise context the request does not carry. Fix: add `subject?: { kind, id }` to `AskRequest`, send it in `liveTilly` and accept it in the Ask route (a contract row if it is out of this row's files); until then, do not show the chip and the context-only prompts as if Tilly knew the subject (use the general set). Add a test on the live port's wire body, not only on the port call.
2. [major] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:203 `voice="available"` is hard-coded, so the mic shows on every phone and browser (visible in all 6 shots). Decision 29 says hide the mic unless the device can do it. The app already knows: `useRecorder().available` (`features/ask/voice/recorder.ts`, `recorder.web.ts:10`). On a browser without `MediaRecorder` or a phone without the audio module, the mic is a dead end that throws the person out of the sheet to `/ask?voice=1`. Fix: `const recorder = useRecorder()` and `voice={recorder.available ? "available" : "unavailable"}`; test both.
3. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:201 (and :113) After an Ask about the place, tapping "×" and then typing sends the message with `followUpOf` set to the place-bound run and the same `conversationId`, because `onSend` marks it a follow-up whenever there are earlier turns. So "×" takes `subject` off the request, but Tilly is told to refine the answer about the place. The "clear context" test only presses "×" before any Ask, so it misses this. Fix: on "×", start a fresh conversation (new `conversationId`, no `followUpOf` for the next Ask); add a test that asks, taps "×", sends, and checks there is no `subject` and no `followUpOf`.
4. [minor] apps/mobile/src/shell/Screen.tsx:29 On the 4 `Screen` pages (plan home, crew, tracker, Activity) the button gets its own row above the page's real nav bar (`PlanHeader`, the Activity title row), not a place in it as decision 29 says. It costs about 50 points at the top of every plan screen (see `plan-home-sheet-light.png`: the button floats alone above the back arrow and title). The hand-over names this. Fix: put the button in the page's own header (`PlanHeader` already takes `right`, used for the countdown on plan home) and drop the extra row, or let `Screen` draw the page title row.
5. [minor] apps/mobile/src/features/ask/anywhere/context.ts:34 The plan prompt "Closer to Kilimani" names one Nairobi area on every plan, everywhere ("built to work worldwide"), and wherever the plan or the person actually is. The test says the prompts are "word for word as the plan's table" (UI plan 2.4), but that table is not in the repo, so the words cannot be checked here. Fix: "Somewhere closer", or the area from the plan; and point to where the UI plan's table lives.
6. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:168 Only the Ask is guarded offline. Inside the sheet, Save on an answer card (`saveOption(api, …)`, :170) and the feedback sheet (`tilly.feedback`, :219) still make calls while the phone is offline, against "offline sends nothing". Fix: check `offlineRef.current` in `onSave` and the feedback `send` and say "You're offline"; add a test.
7. [low] apps/mobile/src/features/ask/anywhere/context.ts:60 The Activity chip says "About your Activity", but nothing about Activity is sent (no subject) and the prompts are the general set. It suggests Tilly reads your notifications when it does not. Fix: no chip on Activity (start as "ask about anything"), or plainer words.

Tests run (this container, on b3e0db95 plus this report only):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- Turbo not used; built the packages the app imports first, as the build hand-over did: `pnpm build` in
  `packages/analytics`, `geo`, `huddle-engine`, `fixtures` (each `tsc -p tsconfig.build.json`, no errors).
- `apps/mobile` `pnpm lint` (`eslint .`): pass, no output.
- `apps/mobile` `pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no output.
- `apps/mobile` `timeout 900 pnpm test`, run 1: `Test Files  1 failed | 43 passed (44)` / `Tests  1 failed | 672 passed (673)`.
  The one failure was `src/shell/__tests__/shell-walk.test.tsx` "the shell in light > opens on Today and walks
  every tab" (`expected Set{} to deeply equal Set{ 'light' }` at line 208, the theme probe). That file alone:
  `Test Files  1 passed (1)` / `Tests  5 passed (5)`.
- `apps/mobile` `timeout 900 pnpm test`, run 2: `Test Files  44 passed (44)` / `Tests  673 passed (673)`.
- New tests alone (`vitest run src/features/ask/anywhere`): `Test Files  3 passed (3)` / `Tests  49 passed (49)`.
- The shell-walk failure looks like a timing flake under full-suite load (it is not in this diff and passed twice
  after). Not counted as a finding. If it comes back, check whether `Screen` now pulling in the Ask feature makes
  the first render slower.
- Not run: the turbo line, any database or API tests (this part changes no server code), any device check.

Tests: pass
Verdict: fix needed
