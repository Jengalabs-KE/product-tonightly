Status: finished
Model and effort I ran as: sonnet, high
What I did: Removed the Apple and Google buttons (and their "isn't switched on yet" notice) from Welcome; phone and "Just look around first" are unchanged.
Added an unticked "I agree to the Terms of use and Community rules" box and a "Read the Terms of use" link (`<site>/terms`, same origin as the privacy address) to the phone screen. "Send code" and the keyboard submit stay off until it is ticked.
After a verified code the app keeps `{ version: "TOU-1", acceptedAt }` on the phone under a per-account key. A failed write is swallowed and never blocks sign-in.

Files changed:
- apps/mobile/src/features/onboarding/screens/Welcome.tsx (buttons, notice, comments removed)
- apps/mobile/src/features/onboarding/screens/Phone.tsx (tick, link, send rule)
- apps/mobile/src/features/onboarding/screens/Code.tsx (stores acceptance after a verified code; no number or no tick sends you back to the phone screen)
- apps/mobile/src/features/onboarding/Onboarding.tsx (memory-only `termsTickedAt` in the context)
- apps/mobile/src/features/onboarding/terms.ts (new: `termsKey`, `recordTerms`, `readTerms`)
- apps/mobile/src/shell/config.ts (`TERMS_VERSION = "TOU-1"`, `termsUrlFrom`, `TERMS_URL`; no new build setting)
- apps/mobile/src/features/onboarding/__tests__/screens.test.tsx, reskin.test.tsx and __snapshots__/reskin.test.tsx.snap
- apps/mobile/src/shell/__tests__/plansy-build.test.tsx
- .handover/pp42-build.md

Wiring files touched (each now ticks `terms-agree` before `send-code`; not run):
- apps/mobile/src/shell/config.ts
- apps/mobile/src/shell/dev/walk.mjs (two places)
- apps/mobile/src/features/ask/dev/walk.mjs
- apps/mobile/src/features/explore/dev/shots.mjs (two places)
- apps/mobile/src/features/explore/dev/perf.mjs
- apps/mobile/src/features/me/dev/walk-b17.mjs
- apps/mobile/src/features/night/e2e/walk.mjs
- apps/mobile/src/features/plan/e2e/walk.mjs

Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run src/features/onboarding src/shell`: pass. `Test Files  15 passed (15)`, `Tests  248 passed (248)`. (The workspace packages had to be built first with `pnpm --filter "@tonightly/mobile^..." build`; `dist` is not in git.)
- `pnpm exec vitest run tests/unit/store-listing.test.ts` (root): pass. `Test Files  1 passed (1)`, `Tests  73 passed (73)`.
- `pnpm --filter @tonightly/mobile lint`: pass (exit 0).
- `pnpm --filter @tonightly/mobile typecheck`: fails with 35 errors, none in onboarding or shell. They are `../api/...` "Cannot find module 'postgres' / 'zod' / '@tonightly/contracts'" and the `TS7006` errors that follow in `features/takes`. This container lacks those packages. Not touched, not fixed.
- Also run: `src/features/me/__tests__/reskin.test.tsx` (the kit-only check that covers this folder): 31 passed.
- Snapshot update (reskin.test.tsx.snap, 4 entries): only the intended changes. The Welcome Apple and Google rows are gone. Phone gains the `terms-line` rows (box and link) in light and dark. Nothing else moved.

Self-check against the brief:
- No Apple or Google button on iOS, Android or web, phone and look-around still work: test "Welcome shows no Apple or Google button on iOS, Android or web…" switches `Platform.OS` through all three, checks both buttons and the word "switched on" are absent, then clicks Continue with phone number (`/phone`) and look around (`/tonight`).
- Unticked: neither button nor keyboard submit sends a code: test "the box starts unticked…" clicks Send code, sends Enter, keydown and form submit on the number field, and finds zero calls to `/auth/otp/start`. The `send` function itself returns when not ticked, so the keyboard path is covered in code too.
- Ticked: code sent once; unticking turns it off: test "ticked, the code is sent once…" ticks, unticks (button disabled, no call), ticks again and double-clicks: one `/auth/otp/start` call, one push to `/code`.
- After a verified code the version and time are stored for that account only: test checks the single key `tonightly.terms.accepted.<userId>` holds `{ version: "TOU-1", acceptedAt: <tick time> }` and that another user id reads nothing. A failed code stores nothing (test). A storage write failure does not block sign-in (test: `kv.set` throws for the terms key, the returning account still reaches `/tonight`).
- Terms link opens `<site>/terms` built from the privacy address: test spies on `Linking.openURL` and checks it is `TERMS_URL`, equal to the privacy address's origin plus `/terms`. `termsUrlFrom` has its own unit test (path, port, query and junk inputs).
- Browsing without an account asks for no terms: test on Welcome shows no box or "Terms of use" text and stores nothing.
- Extra (my choice): unticking the box after a code was sent clears the acceptance. The code screen then returns to the phone screen and verifies nothing (test), so nobody signs in without a tick on record.
- Not run: the walk scripts, as instructed.

Known limits:
- Acceptance is stored on the phone only. A server record of acceptance is a later part.
- `/terms` is live only once the store branch lands (`mac/tonightly-store-readiness`, not on main). Until then the link on a build points at a page that may not exist.
- The phone-side record is not cleared on sign-out. `forgetAccount` is in `shell/prefs.ts`, which this part may not touch. The key is per account, so a second person on the same phone never inherits it.
- A returning account that already has a record for `TOU-1` keeps its original time. A new version of the terms means a new constant and a new record.
- The tick is asked of every phone sign-in, new or returning (the brief asked for it on the phone screen).

What is left or risky: nothing for this part. Walk scripts were edited blind (one added line each). A person should run them once. The `/terms` link needs the store branch.

Blocked on (only if blocked): n/a

## Founder said
nothing
