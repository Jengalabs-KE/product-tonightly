Round: 2
Findings: 5
Blockers: 0
Majors: 0

Reviewed: fix1's diff only, `git diff ce396428 3927c2f3` on `oracle/pui10b` (8 files: 7 under
`apps/mobile/src/features/ask/anywhere/` plus `.handover/pui10b-fix1.md`). Nothing outside fix1's scope changed
(`git diff --stat ce396428 3927c2f3 -- . ':!apps/mobile/src/features/ask/anywhere' ':!.handover'` is empty).
Round 1: `.review/pui10b-r1.md`. Reviewer: a fresh session that did not write this code.

## Round-1 majors

- **Major 1 (context claimed but never sent): fixed, tested.** Fixed by the second remedy round 1 offered ("until
  then, do not show the chip and the context-only prompts"), not by sending `subject`. `SUBJECT_REACHES_TILLY = false`
  (`context.ts:82`); `visibleContext` returns `null` while it is off (`context.ts:85`), and it is the panel's only
  starting chip (`TillyAnywhere.tsx:81`). `setCtx` is only ever called with `null` (`:196`), so the chip cannot come
  back. Checks:
  - No chip and no context prompt on any of the 8 screens: "opens from each screen" asserts `noChip()` and the
    general set on place, event, collection, talk (via a `Screen` host), plan home, crew, Activity and the tracker.
    The general set ("What's on now near me", "Something outdoors on Saturday", "Date idea under 3,000") names no
    subject. The kit adds no context words of its own: sheet title "Tilly", placeholder "Ask Tilly…", button
    "Ask Tilly" (`packages/ui-native/src/v2/tilly.tsx:34,104,201`). No screen puts a hint like "Ask Tilly about
    this place" next to the button (grep of `apps/mobile`).
  - The wire-body test really goes through `liveTilly`: `useTilly` is mocked to return `hold.port`, and the test sets
    `hold.port = liveTilly({ …, fetch: stub })`; `liveTilly` builds its body from named fields
    (`model/liveTilly.ts:160`) and posts it through `d.fetch` (`:118`). The test reads the posted JSON and checks the
    keys are exactly `channel, conversationId, mode, text`, for 6 contexts. `beforeEach` puts the fixture port back.
  - The follow-up is stated honestly: README "The switch" section and the fix1 hand-over both say the contract has no
    `subject`, list the three steps (contract, `liveTilly`, API `AskBody`), and say the wire test must change then.
    The feature now offers the same three general questions on every screen; per-screen help waits for that
    follow-up (see finding 5).
- **Major 2 (mic always shown): fixed, tested.** `voice={recorder.available ? "available" : "unavailable"}`
  (`TillyAnywhere.tsx:206`) from `useRecorder()` (`:73`). The kit draws no mic for `"unavailable"`
  (`tilly.tsx:212`). Web: `recorder.web.ts` sets `available` from `navigator.mediaDevices.getUserMedia` and
  `MediaRecorder`, so a browser without them (or a plain-http page) gets no mic. Native: `recorder.ts` is
  available when `expo-audio` loads; it is in `apps/mobile/package.json:29`, so phones show the mic, as the Ask
  screen already does. Tests: "the mic" shows `tilly-mic` when available, and neither `tilly-mic` nor "Ask by voice"
  when not. Both cases passing proves the mock applies (in jsdom the real web recorder would say unavailable, so
  the "shows" case would fail without it). The native file is not exercised by the tests (they run on web), a
  known limit of the harness, not a finding.

## Attacks re-run

- Can the chip come back while the switch is off (×, close and reopen, retry, follow-up)? No: state starts from
  `visibleContext`, only ever set to `null`; "closing and opening the sheet again still shows no chip" covers reopen.
- Can a subject or a name reach the wire? No: `askFor(null, …)` adds no `subject`, and the wire test rejects
  `subject`, Lantern, Rooftop, Sunset, Friday dinner, Best brunch.
- Flip the switch on by mistake: the "opens from each screen" cases, the wire test (prompts with "it", extra key)
  and the `SUBJECT_REACHES_TILLY` asserts would all fail, so it cannot go on silently.
- Offline: still no Ask (test kept; it now waits for the text box because the tray is hidden offline).
- Personal data or secrets in the diff: none. Only made-up place names and fixture ids.

## Findings

1. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:171 Round-1 minor 6 is still open: Save on an answer card (`saveOption`, :173) and the feedback sheet's `send` (`tilly.feedback`, :222) still make calls while offline, against "offline sends nothing". fix1 did not touch it. Fix: check `offlineRef.current` in `onSave` and the feedback `send`, show "You're offline"; add a test.
2. [minor] apps/mobile/src/shell/Screen.tsx:29 Round-1 minor 4 is still open: on plan home, crew, tracker and Activity the button sits in its own row above the page's real header, not in the nav bar (decision 29). Not in fix1's diff; carried so it is not lost. Fix: pass the button to `PlanHeader`'s `right` slot (and the Activity title row) and drop the extra row.
3. [low] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:3 The file header still says "The sheet knows the screen (context chip)", and :80 still describes the chip and its "×"; README.md:23 still says the Explore set shows "after the chip's ×". With the switch off there is no chip and no ×. Fix: say the chip shows only when `SUBJECT_REACHES_TILLY` is on.
4. [low] apps/mobile/src/features/ask/anywhere/dev/shots-pui10.mjs:76 The `chip` regexes in the screen list (:76-78) are now unused, and the prompt check at :176 looks only for "it|this" while the unit test checks "it|this|that|here". The script parses (`node --check`) but was not run, and the 6 shots in `.shots/pui10/` still show the chip and per-screen prompts (known limit in the fix1 hand-over). Fix: drop the `chip` fields, use the same word list as the test, then run the script and retake the shots.
5. [low] apps/mobile/src/features/ask/anywhere/README.md:45 The contract follow-up that turns the switch on is written only in this README and the fix1 hand-over; nothing in `STATUS.md` or the build plan tracks it, so pui10's per-screen help can be forgotten. When it is turned on, round-1 minors 3 ("×" still sends `followUpOf` of the place-bound answer, `TillyAnywhere.tsx:204`), 5 ("Closer to Kilimani", `context.ts:34`) and 7 (the Activity chip, `context.ts:60`) come back live; they are dormant now, not fixed. Fix: add the follow-up to `STATUS.md` "next" (or a build-plan row) and list those three minors with it.

## Tests (this container, on 3927c2f3 plus this report only)

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm build` in `packages/analytics`, `packages/geo`, `packages/huddle-engine`, `packages/fixtures`
  (`pnpm -C <dir> build`, each `tsc -p tsconfig.build.json`): exit 0, no errors.
- `apps/mobile`: `timeout 900 pnpm exec vitest run src/features/ask/anywhere`: `Test Files  3 passed (3)` /
  `Tests  60 passed (60)` (25.97 s).
- `apps/mobile`: `timeout 900 pnpm lint` (`eslint .`): exit 0, no output.
- `apps/mobile`: `timeout 900 pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): exit 0, no errors.
- `node --check apps/mobile/src/features/ask/anywhere/dev/shots-pui10.mjs`: exit 0.
- Not run: the full mobile suite, turbo, any API or database test (fix1 changes no server code), the shots
  script (needs a web export), any device.

Tests: pass
Verdict: minors only
