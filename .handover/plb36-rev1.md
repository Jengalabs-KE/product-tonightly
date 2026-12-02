# Hand-over: plb36 rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (opus), high
Branch: claude/plb36-rev1-a1-r6pli5
Reviewed: `oracle/plb36` (a53994d) against `main` at 3b27c1240, part hand-over `.handover/plb36-android.md`

## Result

Report: `.review/plb36-r1.md`. Four findings: 0 blockers, 1 major, 2 minors, 1 low. Verdict: fix needed.

- **Major:** the README says leaving `EXPO_PUBLIC_WEB_URL` unset turns the feature off, and the documented build commands leave it unset. But plan invites then send a `http://127.0.0.1:5180/p/<code>` link that friends cannot open. The release check does not flag it either.
- **Minor:** the Android build's permissions are not set. It declares WRITE_CONTACTS, CAMERA and SYSTEM_ALERT_WINDOW and has no purpose texts. STATUS.md assigned this setup to B36 before any native build.
- **Minor:** `apps/mobile/android/` and `ios/` are not in `.gitignore`, though the new scripts generate them.
- **Low:** a blank `EXPO_PUBLIC_PRIVACY_URL` gives an empty privacy link.

## Round 1 earned? (decision 144 (6))

- Definition of done: yes. The review brief quotes the build brief's "Done when", and it names a test for each line. I could not open the build brief itself; it is not in this repo.
- Full tests and lint pasted: yes. The builder pasted mobile `pnpm test` (405 passed), typecheck and lint. The change touches only `apps/mobile`, so this is the lean set CLAUDE.md asks for.
- Self-check and known limits: yes, both are in `.handover/plb36-android.md`.

## Checks against "Done when"

- No user-visible old name (test): holds. `plansy-build.test.tsx` scans src/ and app/ for "Tonightly", and the rendered first-open, offline and Members tests pass. I grepped the code myself. The only "Tonightly" left in the app's code is in comments and in the `.replace(...,"Plansy")` guards. The prebuilt `strings.xml` has `app_name` Plansy. The UI kit defaults that still say Tonightly (Mark, Wordmark, AppIcon) are either not used or have their labels overridden.
- API base URL from env (test): holds. `apiUrlFrom` is tested, and re-importing config with a stubbed env shows the value is read at build time. The gap is a different setting, `EXPO_PUBLIC_WEB_URL` (finding 1).
- Android build command documented, with a config check: holds. I ran `CI=1 npx expo prebuild --platform android --no-install` myself and it finished. Then I deleted the generated `android/` folder. Gradle did not run (no Android SDK here).
- Deep links: holds. The scheme `tonightly` is the same in app.json and links.ts, and is tested.
- Rule lines: no secrets or URLs in eas.json (tested). No `main` changes. Only `apps/mobile` and the hand-over changed. No AI vendor named in code or commit text.

## Tests I ran (on the branch as it is, in apps/mobile)

- `pnpm install` (finished; pnpm reported ignored build scripts, and all modules installed), then `pnpm --filter "@tonightly/mobile^..." build`
- `pnpm test`: 405 passed (405)
- `pnpm typecheck`: exit 0
- `pnpm lint`: exit 0
- `expo prebuild --platform android`: finished. The manifest permissions were ACCESS_COARSE/FINE_LOCATION, INTERNET, READ_CONTACTS, READ/WRITE_EXTERNAL_STORAGE, RECORD_AUDIO, SYSTEM_ALERT_WINDOW, VIBRATE and WRITE_CONTACTS. The generated folder was deleted.

## Notes for the orchestrator

- The scheme `tonightly://`, the package id `app.tonightly.dev` and the storage keys were kept on purpose. The builder lists them as Nilay's decision, and that is right: renaming them would break links and sign-in.
- The assigned branch names (`claude/plb36-*`) and the merge commit text clash with CLAUDE.md rule 8 / decision 146 (no AI vendor in branch names). They come from the orchestrator, not the builder, so they are not a finding.

## Founder said

(nothing)
