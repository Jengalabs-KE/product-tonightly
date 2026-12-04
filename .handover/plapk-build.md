Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `pnpm build:android:test-apk` (apps/mobile/scripts/test-apk, no new dependency): checks the three https settings, then Java 17 and ANDROID_HOME, then runs install, package build, prebuild and Gradle (arm64, release, debug key) and copies the APK to `dist-apk/plansy-TEST-<version>-<yyyymmdd>.apk` with path, size and SHA-256.
`--dry-run` prints settings names (host only) and the exact commands, and runs nothing. 49 tests use an injected environment, file system and runner. README "Android test build" has the new one-command section and phone install steps.
Files changed: apps/mobile/package.json (one script line), apps/mobile/README.md (Android test build section only), apps/mobile/scripts/test-apk/{cli,main,plan,preflight,settings}.mjs (new), apps/mobile/test/test-apk.test.ts (new), .handover/plapk-build.md
Wiring files touched: none (app.json, eas.json, src/ and the ignore files only read or untouched)
Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run test/test-apk.test.ts`: pass. Lines: `Test Files  1 passed (1)` and `Tests  49 passed (49)`.
- `pnpm --filter @tonightly/mobile lint`: pass (no output, exit 0).
- `pnpm --filter @tonightly/mobile typecheck`: fails, but none of the errors are in my files. After I fixed four type errors in my own test, what is left is a list of `implicit any` and "Cannot find module" errors in apps/api and src/features (`postgres`, `zod`, `@tonightly/contracts`), which this machine does not have installed (`pnpm install` here stopped on "ignored build scripts: esbuild"). `grep` for `test-apk` in the typecheck output is empty. This needs a re-check on the Mac or server where install is complete.
Self-check against the brief:
- A missing, `http` or loopback address stops the script before any build step: tests "address cases" (17 cases: missing, blank, not an address, http, ftp, localhost, *.localhost, 127.x in four spellings, 0.0.0.0, ::1, ::, ::ffff:127.0.0.1, password in address) plus "a bad <setting>: no command runs and nothing is written" for each of the three settings (the runner records `[]`, even the `java -version` check does not run).
- Missing Java or SDK named in plain words and nothing built: tests in "preflight" (no Java, bad JAVA_HOME, Java 21, ANDROID_HOME unset, ANDROID_HOME not a folder, both missing). In those tests the only command the runner sees is `java -version`. I also ran the real script here: it printed "Java 21 was found, but this build needs JDK 17" and "ANDROID_HOME is not set" and built nothing.
- `--dry-run` runs no command: tests "--dry-run runs no command" (runner calls `[]`, nothing written, good and bad settings).
- Output name contains TEST: test "the output file name says TEST" and the full-run test (`plansy-TEST-0.0.1-20261204.apk` in `dist-apk`).
- No secret, key or address in committed files: searched my files for `https?://`, `password`, `secret`, `keystore`, key markers and vendor names. The only addresses are the reserved `.invalid` names, `<placeholder>`s in the README, and loopback addresses used as refused examples in tests. A test also checks the script's output never prints more than the host of a setting, and that no signing or key option is passed to Gradle.
- The hand-over says `Status: finished` and is pushed: this file.
Known limits:
- No real build was tried. This machine has Java 21 and no Android SDK or ANDROID_HOME, and I did not install one. The real run (Gradle, APK copy) is only covered by tests with a fake runner; the first real build on the Mac is the true check.
- Java must be exactly 17 (the version the Mac build used, per the brief). The README used to say "17 or 21"; I changed Path A to say 17.
- `dist-apk/` is outside the files I may touch to ignore, so the script writes a `.gitignore` containing `*` inside `dist-apk/` when it makes the folder. I did not use the `android/` fallback. Note `android/` itself is not in any ignore file; this is the same as before my change.
- Two choices beyond the brief: `pnpm install --frozen-lockfile` (so a test build cannot change the lockfile) and `expo prebuild ... --no-install` (no second install). The script uses `expo prebuild` directly, not the existing `build:android:apk` script, because that script has no arm64 or worker flags.
- Windows is not supported (`./gradlew`).
What is left or risky: Run it once on the Mac with real staging addresses and look at the printed SHA-256. If the lockfile is out of date there, `--frozen-lockfile` will stop at step 1; run `pnpm install` first. The `package.json` script sits between `build:android:apk` and `build:android:aab`.

## Founder said
nothing
