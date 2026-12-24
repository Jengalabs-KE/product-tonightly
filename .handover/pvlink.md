# pvlink hand-over

Status: finished

Model and effort: as the brief set them (effort medium). The model name is not written into the repository; it is in the session chat.
Branch: `claude/pvlink-landing-routing-qcnubk`, the one this session was given. CLAUDE.md asks for `cloud/tonightly-<task>` and no vendor name in branch names, so rename it on landing.

## What was on main

Both findings held. A throwaway test against main's code failed twice: a plan link that started the app went straight to the plan (`nativeIntent` returned `/plan/<id>`, not the start screen), and after sign-in the app never pushed the plan. Nothing in `bootShell` cleared the keychain on a new install.

## What changed

1. Links and notification taps (`a10c7605f`, more tests in `efedb595a`).
   - One rule, `land()` in `apps/mobile/src/shell/arrival.ts`.
   - A link that starts the app now goes by the start screen (`Gate`). A link or tap on a running app is decided before the router moves.
   - A link that cannot open yet is kept for 24 hours under `plansy.return-to` (path and time only). It opens over Today after sign-in or sign-up.
   - Someone already on a sign-in or sign-up screen is not moved; the link waits.
   - The plan screens' own "Sign in" button also keeps the page, for a session that ended on its own.
2. iPhone new install (`939263ee5`). `apps/mobile/src/shell/freshInstall.ts`: if the app's own files carry no mark, the kept account is ended on the API, the keychain is cleared, and the mark is written.

## Done when: where each link lands

| Link | Signed in | Signed out | First open | Half-finished start |
|---|---|---|---|---|
| plan, and each of its sections | the plan | the plan page, "Sign in"; returns after | first-open moment, then the plan after sign-up | name or taste step, then the plan |
| crew new-plan | new plan | new plan; returns after sign-in | first-open, then it | step, then it |
| party, new party, parties | the party page | Welcome; returns after sign-in | first-open, then it | step, then it |
| save-link | save page | save page; returns after sign-in | first-open, then it | step, then it |
| place, event, thing, explore | the page | the page | first-open, then it | step, then it |
| tonight, or an unknown link | Today | Today | first-open | step |
| sign-in | Today (the sign-in screen sends them on) | sign-in | first-open | step |

- Every row and column: `arrival.test.tsx`, "the table", "a link that starts the app" and "a link while the app is running".
- A tapped notification uses the same function; `arrivalTap.test.tsx` checks the wiring in the root layout. Only the first-open case is tested through a real tap.
- "Look around first" opens a place, event, thing or explore link at once. For a plan it opens the plan page and keeps the plan for sign-in.
- An invite ends at its plan: after sign-in, after sign-up, after the app is closed part-way, after "Look around", after "Use another number", and from the plan page's "Sign in". Tests: "an invite ends at its plan" and "the plan is not forgotten".

## Tests run

Neighbouring tests only, not the full suite. `vitest run src/shell src/features/onboarding src/features/plan/__tests__/screens.test.tsx src/features/plan/__tests__/flow.test.tsx src/features/night/__tests__/screens.test.tsx src/features/explore/saveLink`:

```
Test Files  41 passed (41)
     Tests  670 passed (670)
```

`pnpm --filter @tonightly/mobile typecheck` passed. ESLint passed on `src/shell`, `src/features/onboarding`, `src/features/plan/ui` and `src/features/night/ui`. The API integration tests were not run.

The new install test ("starts signed out and as new") failed before the fix. The link tests were written first, but the new file could not load before `arrival.ts` existed; the throwaway test above is the proof on behaviour.

## Shared files touched

`src/shell/`: `Gate.tsx`, `RootLayout.tsx`, `Shell.tsx`, `nativeIntent.ts`, `prefs.ts` (one key), `phoneKeys.ts` (one key), `__tests__/phoneKeys.test.ts` (one writer line). `src/features/plan/ui/parts.tsx` and `src/features/night/ui/parts.tsx` (the "Sign in" button). Main had not moved at the last fetch.

## Known limits

- Not run on a real phone or simulator. Check on an iPhone: a link that starts the app, a link to the running app, a tapped notification, delete and reinstall.
- **The first update to this build signs an existing iPhone tester out once.** An update and a reinstall look the same: neither has the mark yet.
- The WhatsApp invite is a web link (`/p/<code>`). The app does not claim web links, so it opens in the browser, as before. This work covers `tonightly://` links.
- A plan link for someone who is not in the plan still shows "This plan isn't open to you", as before.
- The kept link goes after 24 hours, and if a session ends by itself part-way through sign-up.
- An account waiting to be deleted goes to "Keep my account" when the app starts, as before.

## Line for STATUS.md

pvlink (mobile): links and notification taps now respect the first-open moment and unfinished sign-up, an invite returns to its plan after sign-in or sign-up, and a new install on an iPhone starts signed out. Phone check still to do. `.handover/pvlink.md`.

## What is left

The phone check above, and the merge.
