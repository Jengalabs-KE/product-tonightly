Check: 2
Fixed: 1
Still open: 0
1. [fixed] r2 #1 apps/mobile/app.json:72 The image-picker's `microphonePermission` is now the Plansy purpose text, not `false`. In the plugin code (expo-image-picker 58.0.10, `withImagePicker.js:86-96`), any value other than `false` adds RECORD_AUDIO and blocks nothing. I resolved the config on oracle/plb36 at 60b0037 (`expo config --type introspect --json` in apps/mobile). The manifest has `android.permission.RECORD_AUDIO` with no `tools:node="remove"`. `blockedPermissions` is only WRITE_CONTACTS, CAMERA and SYSTEM_ALERT_WINDOW. iOS `NSMicrophoneUsageDescription` is the "Hold to talk for up to 60 seconds…" text. So spoken Ask can get the microphone on Android again. Test: `the resolved manifest keeps the microphone, and asks for no background audio or always-on location` (plansy-build.test.tsx:184) runs the real plugins and checks the result. I put the round-2 app.json (fdfef32) back on top of the fix, and that test failed ("expected [ …(9) ] to include 'android.permission.RECORD_AUDIO'"). With the fixed app.json it passes.
Tests: pass

## Round 2 minors (for the record; they do not count above)
- r2 #2 [fixed] app.json:63 `enableBackgroundPlayback: false`. The resolved config has no FOREGROUND_SERVICE* permission and no `UIBackgroundModes`. The same test checks both.
- r2 #3 [fixed] app.json:56-57 Both always-location flags are `false`. The resolved iOS plist has no `NSLocationAlwaysUsageDescription` and no `NSLocationAlwaysAndWhenInUseUsageDescription`. The same test checks both.
- r2 #4 [fixed] apps/mobile/src/features/plan/logic/invite.ts:13-17 `webUrlFrom()` trims, and a blank value falls back to the local site. This matches `missingReleaseSettings()` (config.ts:48). Test `invite web link` (plansy-build.test.tsx:207) covers undefined, "", spaces and a trailing slash.
- r2 #5 [open] .gitignore still does not list `apps/mobile/android/` or `apps/mobile/ios/`. It was outside the fix's file list, so it is left for the Mac (one line each).

## What I ran (cloud, branch oracle/plb36 at 60b0037, detached)
- `pnpm install --frozen-lockfile --filter @tonightly/mobile...`. It installed everything. pnpm then exited 1 only because it skipped esbuild's build script; the tests do not need it.
- `pnpm --filter "@tonightly/mobile^..." run build`: built fixtures, analytics, geo and huddle-engine. This fresh container had no built copy of them.
- `expo config --type introspect --json` (apps/mobile): resolved config, as quoted above.
- `vitest run src/shell/__tests__/plansy-build.test.tsx`: 1 file, 19 tests passed.
- The same test file, filtered with `-t "resolved manifest"`, against the round-2 app.json: 1 failed (as it should).
- `vitest run src/features/plan src/shell`: 8 files, 97 tests passed.
- `eslint src/features/plan/logic/invite.ts src/shell/__tests__/plansy-build.test.tsx`: no output (clean).
- `tsc --noEmit` (apps/mobile): this container cannot give a clean result. The errors left are all `apps/api` imports (`postgres`, `zod`, `@tonightly/contracts`) that I did not install, plus implicit-any errors that follow from them. None is in a file the fix changed. The fix hand-over reports a clean tsc with a full install.

## Notes outside this check (not findings)
- The branch also picked up `.claude/settings.json` (commit c9e5f8c). It is the same file as on `main`, so it adds nothing new.
- The resolved iOS plist still has two stock texts from expo-location: `NSMotionUsageDescription` and `NSLocationTemporaryUsageDescriptionDictionary`. They read "Allow $(PRODUCT_NAME) …" and show "Plansy", not the old name. They are not round-2 findings. They are worth a look before App Store review.
