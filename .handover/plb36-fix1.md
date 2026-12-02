Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the major (web address for invites) and minors 2 and 4 from .review/plb36-r1.md, each with a test in plansy-build.test.tsx.
Minor 3 (.gitignore) NOT done: root `.gitignore` is outside my allowed files. Needs one Mac step: add `apps/mobile/android/` and `apps/mobile/ios/` to `.gitignore`.
Files changed: apps/mobile/README.md, apps/mobile/app.json, apps/mobile/src/shell/config.ts, apps/mobile/src/shell/__tests__/plansy-build.test.tsx, .handover/plb36-fix1.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major: invites get a 127.0.0.1 link | `EXPO_PUBLIC_WEB_URL` added to `missingReleaseSettings()` and `MISSING_RELEASE_SETTINGS`; README row corrected (invites need it; place/event sharing off); added to Mac command and EAS `env:create` | "a release build names the settings it is missing" (web unset/blank is listed); "README tells testers to set the web address" |
| 2 minor: extra permissions | app.json: plugins expo-contacts, expo-location (while-in-use, no background), expo-audio, expo-image-picker (camera false) with purpose texts from docs/legal/07 (C-CON, C-LOC, C-MIC); `android.blockedPermissions` WRITE_CONTACTS, CAMERA, SYSTEM_ALERT_WINDOW | "asks for no permission the app does not use" reads app.json |
| 3 minor: generated android/ios not ignored | not done (file not allowed) | none |
| 4 low: blank privacy URL | `privacyUrlFrom()` trims, blank falls back | "a blank privacy address falls back" |

Tests run and result:
- pnpm test (apps/mobile): pass. Test Files 23 passed (23); Tests 408 passed (408)
- pnpm typecheck: pass (no errors)
- pnpm lint: pass (no output)
(Needed `pnpm --filter "@tonightly/mobile^..." build` first for workspace packages.)
Self-check against the brief:
- Each blocker/major has a fix and test: the only major is row 1; tests listed above and passing.
- No file outside the list: git diff --stat shows only the files above.
- Hand-over says finished and is pushed.
Known limits: I did not run `expo prebuild` to read the generated manifest; the permission test checks app.json only. The photo purpose text is my own wording (docs/legal/07 has no photo text). Bundle id and scheme unchanged.
What is left or risky: minor 3 (.gitignore, Mac step). Purpose texts are drafts like the consent wording they copy.

## Founder said
nothing
