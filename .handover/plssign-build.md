Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `EXPO_PUBLIC_SIGNIN_PROVIDERS` (comma list of `apple`, `google`; unset in every profile) with a parser, `signInProvidersFrom`, in `config.ts`.
The welcome screen now shows the Apple and Google buttons only for a listed provider, and the whole row is gone when none is listed (no gap, no divider, no wording).
A listed provider behaves as today (it still says "isn't switched on yet"); no sign-in flow was built. Apple stays hidden on Android.

Files changed:
- apps/mobile/src/shell/config.ts
- apps/mobile/src/features/onboarding/screens/Welcome.tsx (new optional `providers` prop, defaults to the build setting; for tests)
- apps/mobile/src/features/onboarding/__tests__/screens.test.tsx
- apps/mobile/src/shell/__tests__/config-signin.test.ts (new)
- .handover/plssign-build.md

Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run src/features/onboarding src/shell/__tests__/config-signin.test.ts`: pass. " Test Files  4 passed (4)" and "      Tests  46 passed (46)". (First needed `pnpm --filter '@tonightly/mobile^...' run build` for the workspace packages; `turbo` fails here with "Exec format error".)
- `pnpm --filter @tonightly/mobile lint`: pass (eslint printed nothing).
- `pnpm --filter @tonightly/mobile typecheck`: FAIL, 36 errors, none in files I touched. They are in `../api/src/...` and `src/features/takes/*` ("Cannot find module '@tonightly/contracts'", 'zod', 'postgres', and implicit-any follow-ons). This container lacks those packages' build or install. I did not check whether the base shows the same errors, and I did not fix them. A typecheck on the Mac or server is still needed. `grep` of the typecheck output for `onboarding|shell/config|config-signin` found nothing.

Self-check against the brief:
- Setting unset, no Apple or Google button or wording: the test "with the setting unset..." checks no "Continue with Apple/Google" label, no text matching apple|google|switched on, no "or" divider, and that the phone button and "Just look around" are the only two children of their column (so no empty gap).
- Each listed provider shows only its own button: test "a provider listed in the setting shows only its own button" (both directions), plus `config-signin.test.ts` for the parsing (case, spaces, repeats, unknown values ignored).
- Phone sign-in as before: the existing phone and code tests pass unchanged, and the unset-case test taps "Continue with phone number" and expects `/phone`, then "Just look around" and expects `/tonight`.
- Hand-over `Status: finished` and pushed: this file.
- Step 4 (layout with the buttons gone): checked in the rendered DOM in the test (siblings and count), not on a device or in a screenshot. The row is not rendered at all, so the column's `gap: 10` leaves one gap between the two remaining items.

Known limits:
- The `providers` prop is a test seam. The app route re-exports `WelcomeScreen` and passes no props, so it uses the build setting.
- No screenshot was taken.
- I did not run the other mobile test files.

What is left or risky:
- Out-of-date doc lines (I did not touch them): `docs/store/listing.md` line 381 ("Switch on or hide Google and Apple sign-in buttons", and checklist 7) is now done by hiding; `apps/mobile/README.md` line 204 says "the buttons say 'not switched on yet'" and should say they are hidden unless `EXPO_PUBLIC_SIGNIN_PROVIDERS` lists them. `docs/legal/README.md` A9 ("Google and Apple sign-in beside it") still describes the plan, not the first release.
- Whoever turns a provider on must also build its sign-in flow; setting the variable today only shows a button that says "isn't switched on yet".

## Founder said
nothing
