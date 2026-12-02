# plb36 rev2 hand-over

Status: finished
Model and effort I ran as: opus, high (fresh review session, did not write this code)

## What I did
Reviewed round 2 of plb36: the fix diff since round 1 (a2ae258, merged in 2afb61e) against `.review/plb36-r1.md`.
Report: `.review/plb36-r2.md`. Verdict: fix needed (0 blockers, 1 major, 4 minors).

## Earlier findings
| r1 finding | Status now |
| --- | --- |
| 1 major: invites carry a 127.0.0.1 link | Fixed. README row and Mac/EAS commands set `EXPO_PUBLIC_WEB_URL`. `missingReleaseSettings()` lists it. Tests: "a release build names the settings it is missing", "the README tells testers to set the web address". Left over: blank value still gives a relative link (r2 #4, minor). |
| 2 minor: extra Android permissions | WRITE_CONTACTS, CAMERA and SYSTEM_ALERT_WINDOW are now blocked and the purpose texts are set. But the fix also blocks RECORD_AUDIO, which breaks voice notes on Android (r2 #1, major). It also adds background-audio permissions (r2 #2). |
| 3 minor: android/ios not in .gitignore | Not fixed (file outside the fix part's list). Carried as r2 #5. |
| 4 low: blank privacy URL | Fixed with `privacyUrlFrom()` and test "a blank privacy address falls back". |

## Checks I ran (worktree of origin/oracle/plb36 at 2afb61e)
- `pnpm install` (exit 1 only on ignored esbuild/sharp build scripts; modules present), then `pnpm --filter "@tonightly/mobile^..." build`: ok.
- `apps/mobile`: `pnpm test`: Test Files 23 passed (23), Tests 408 passed (408). `pnpm typecheck`: pass. `pnpm lint`: pass.
- `npx expo config --type introspect --json`: the resolved Android manifest has `RECORD_AUDIO [remove]`, `CAMERA [remove]`, `WRITE_CONTACTS [remove]`, `SYSTEM_ALERT_WINDOW [remove]`, plus `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`. On iOS it has `UIBackgroundModes ["audio"]` and the stock "Always" location texts.
- I did not run Gradle or EAS (no Android SDK here; EAS needs an account).

## Known limits
- I checked the resolved config, not a built APK. The RECORD_AUDIO removal comes from the expo-image-picker plugin source, which I read in node_modules. I did not test it on a device.
- Round 2 read only the fix diff, as the brief says. The rest of the branch was reviewed in round 1.

## Founder said
(nothing)
