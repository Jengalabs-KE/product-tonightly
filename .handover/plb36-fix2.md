Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major (microphone was blocked on Android) and minors 2, 3, 4 from .review/plb36-r2.md. Minor 5 (.gitignore) is outside my file list, so I left it for the Mac.
Files changed: apps/mobile/app.json, apps/mobile/src/features/plan/logic/invite.ts, apps/mobile/src/shell/__tests__/plansy-build.test.tsx, .handover/plb36-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 major: RECORD_AUDIO stripped | image-picker `microphonePermission` is no longer `false`. It is now the same purpose text as expo-audio, so the picker's iOS default text cannot override it and Android keeps RECORD_AUDIO | "the resolved manifest keeps the microphone…" runs `expo config --type introspect --json` and checks RECORD_AUDIO is in `permissions` and not in `blockedPermissions`, and iOS NSMicrophoneUsageDescription is the Plansy text. The old "asks for no permission" test no longer asserts `false`. Both fail on the old app.json (checked by stash). |
| 2 minor: background audio | `"enableBackgroundPlayback": false` on expo-audio | same test: no FOREGROUND_SERVICE* permission, no UIBackgroundModes |
| 3 minor: iOS always-location text | `locationAlwaysPermission: false`, `locationAlwaysAndWhenInUsePermission: false` | same test: both iOS keys absent |
| 4 minor: blank WEB_URL | `webUrlFrom()` trims and falls back to the local site, as `privacyUrlFrom()` does | new test "invite web link" |
| 5 minor: .gitignore | not changed (outside my files) | Mac: add `apps/mobile/android/` and `apps/mobile/ios/` to .gitignore |

Tests run and result:
- `npx vitest run` (apps/mobile): pass. Test Files 23 passed (23); Tests 410 passed (410)
- `npx tsc --noEmit` (apps/mobile): pass, no output
- `npx eslint src/shell src/features/plan/logic`: pass, no output
(Setup note: I built the dist of the packages that have none, with tsc, so the tests could resolve `@tonightly/fixtures`. These are untracked build output.)

Self-check against the brief:
- Each blocker and major has a fix and a test: there are no blockers; the one major is in the table with its test.
- No file outside the list changed: `git diff --stat` shows only the three files above plus the hand-over.
- Hand-over says Status: finished and is pushed.
Known limits: The new test runs the expo CLI offline (about 1 s) and needs `pnpm install` first. Plain-text web links in PlaceScreen and EventScreen read the env directly. They already skip a blank value, so I left them alone. Bundle id and scheme are unchanged.
What is left or risky: Minor 5 (.gitignore) on the Mac.

## Founder said
nothing
