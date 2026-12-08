# pp42 review, round 1: hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pp42-rev1-a1-4iw765 (from origin/oracle/pp42 at c91d9fe1)
Report: .review/pp42-r1.md. 6 findings: 0 blockers, 0 majors, 5 minors, 1 low. Tests: pass. Verdict: minors only.

## Was round 1 earned? (decision 144 (6))

- Build brief "Done when" with a test per case: yes. `screens.test.tsx` has one test per line (Welcome on three platforms, unticked button and keyboard, tick once and untick, verified/failed/storage-failure store, terms link, browsing asks no terms). `plansy-build.test.tsx` covers `termsUrlFrom`.
- `.handover/pp42-build.md` has the pasted count lines of the touched tests: yes (248 passed; store-listing 73 passed).
- Self-check and known limits: yes, both sections are there.
- Round 1 was earned.
- Mobile typecheck: the builder reported 35 errors from missing packages. On a full install here it **passes** (`tsc --noEmit && tsc -p tsconfig.node.json`, exit 0, no errors).

## Each build "Done when" line

- Welcome shows no Apple or Google button on iOS, Android or web; phone and "look around" still work: **holds** (code and test; snapshot only lost the two button rows). Docs still describe the buttons: finding 4.
- With the box unticked, neither the button nor keyboard submit sends a code: **holds**. I removed the `!agreed` guard in `send()` and the test failed (1 call to /auth/otp/start), so the keyboard path is really tested. File restored.
- Ticked, the code is sent once; unticking turns sending off again: **holds**.
- After a verified code the accepted version and time are stored for that account only; a failed code stores nothing; a storage write failure does not block sign-in: **holds**. The key is per user id from the verify reply. A second person on the phone gets their own key. A returning account on the same version keeps its first time. A new version overwrites the old one. The record is not removed by `forgetAccount`: finding 5.
- The terms link opens `<site>/terms` built from the privacy address: **holds** in code (no new build setting). The page exists only on mac/tonightly-store-readiness: finding 3. Its version label does not match TOU-1: finding 2.
- Browsing without an account asks for no terms: **holds**.

## Other checks from the brief

- Ways round the tick: there is no other caller of `startPhone` or `verifyPhone` besides Phone.tsx and Code.tsx. A deep link to /code or /phone with no number in memory goes back to /phone. The resend on the code screen has no tick check of its own, but the redirect covers it (finding 6, low). Removing the tick check in `verify` makes the "code screen without the tick" test fail, so that guard is tested too.
- Can a person get stuck or lose a code? No new case. The number was already kept in memory only, so a web reload or a killed app already sent a person back to the phone screen. The tick has the same lifetime as the number, so nothing new is lost. The person ticks again and asks for a new code after the 30-second wait.
- Screen readers: the box is `role=checkbox`, with `aria-checked` and a label. The link is `role=link` with visible text. The box also names the Community rules, which have no link or page anywhere: finding 1.
- Walk scripts (not run, as the brief says): every added line clicks `terms-agree` after the number is typed and before `send-code`. The test id matches the screen. The scripts that use `.first()` use it the same way for the other ids. I found no ordering mistake.
- Snapshots: only the intended changes. Two Welcome button rows are gone in light and dark, and the terms-line rows are added on Phone.
- Does the change do anything extra? Clearing the acceptance when the box is unticked after a code is sent is a builder's extra. It is safe and tested. `SessionStore.signInWithIdToken` stays (not dead UI, out of scope).
- CLAUDE.md: no secrets or personal data (fixtures use example.invalid and test numbers). No `main` changes, no workflow changes, no tool or AI names in the diff. The builder's hand-over says it ran as Sonnet, but rule 4 asks for Opus on feature builds. That is a launch choice for the orchestrator to note, not a code finding.

## Tests run (on a full install: `pnpm install --frozen-lockfile`, then `pnpm --filter "@tonightly/mobile^..." build`, exit 0)

- `pnpm --filter @tonightly/mobile exec vitest run src/features/onboarding src/shell`:
  `Test Files  15 passed (15)` / `Tests  248 passed (248)`
- `pnpm exec vitest run tests/unit/store-listing.test.ts`:
  `Test Files  1 passed (1)` / `Tests  73 passed (73)`
- `pnpm --filter @tonightly/mobile typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json`, exit 0, no errors.
- `pnpm --filter @tonightly/mobile lint`: `eslint .`, exit 0, no output.
- Note: `pnpm install` stopped with exit 1 at the end (`ERR_PNPM_IGNORED_BUILDS` for esbuild and sharp build scripts) after it had installed every package. The build, tests, typecheck and lint all ran normally after it.
- Mutation checks (temporary edits in my tree, reverted with `git checkout`, never committed): removing the tick check in `Phone.send` failed "the box starts unticked…"; removing it in `Code.verify` failed "the code screen without the tick…".

## Founder said

Nothing.
