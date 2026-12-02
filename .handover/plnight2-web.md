Status: blocked
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Guard added: We're here and I'm home safe send once on a double click, and the button works again after a failed call (new `tapGuard.ts`, used by `tap()` in NightPage.tsx).
Ride links: web `rideLinks` now has the phone's `home` option (going home = plain open of each app, no drop-off). I could NOT do the "Bolt and Little with the venue" half, see Blocked on.
Brought in the night page from `origin/oracle/plnight` first (commit 5a3ea86, unchanged), then changed only files in the list.

Files changed:
- apps/web/app/(consumer)/night/_night/tapGuard.ts (new)
- apps/web/app/(consumer)/night/_night/NightPage.tsx
- apps/web/app/(consumer)/night/_night/links.ts
- apps/web/app/(consumer)/night/_tests/night.test.tsx
- .handover/plnight2-web.md
(Everything else under night/ is only the bring-in commit, unchanged.)

Tests run and result:
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"` (night + Square up tests): pass. "Test Files 2 passed (2) / Tests 71 passed (71)"
- `pnpm test` in apps/web (full): pass. "Test Files 13 passed (13) / Tests 139 passed (139)"
- `pnpm typecheck` in apps/web: pass, no output after `tsc --noEmit`.
- `pnpm lint` in apps/web: pass, `eslint .` printed nothing.
- Setup note: in this cloud box `turbo` does not run (exec format error), so I built the workspace packages by hand (ui-web, geo, fixtures, services/payments) with their own `pnpm run build`. Their `dist/` folders are not committed. The night tests are not in the app's own vitest include list (their `vitest.config.ts` says so); `pnpm test` runs 139 other tests, the night ones run with the -c line above.

Self-check against the brief:
- Double click on We're here sends one call: test "a double click on We're here sends one call" fires two clicks in the same moment through the guard and checks `nightHere` was called once and the second returned null. Limit: the test drives the guard plus the real `sendHere`, not a browser click (no jsdom in this package and I could not add one).
- Double click on I'm home safe sends one call: test "a double click on I'm home safe sends one call", same way, `nightHomeSafe` called once.
- After a failed call the button can be tapped again: test "after a failed call the button can be tapped again" (failed call, then the button is free and a second call goes; a send that throws also frees it). Also "the two buttons do not block each other".
- Ride links match the phone's: PARTLY. Test "ride links match the phone's: ..." checks the exact links the phone's `rideLinks` gives on `oracle/plnight` (Uber with drop-off, Bolt and Little open the app, and the `home` case). It does not cover the phone part's new Bolt/Little handling, because that is not on `oracle/plnight`.
- Tests cover each line: names above.
- Hand-over says Status and is pushed: see below (blocked, pushed).

Known limits:
- tap() itself (the React wrapper) is not run in a browser by a test. Its guard is a ref set (`useRef(createTapGuard())`) checked before any state update, so a second click in the same tick is dropped. A real click-through belongs in the Mac device/browser check.
- The `busy` flags that disable the buttons still use React state as before; the guard is what stops the second send.

What is left or risky:
- links.ts line 43 (Bolt and Little without the venue): needs the phone part's version of `rideLinks`. When the phone part is on `oracle/plnight` (or the orchestrator tells me what it does), copy it into `apps/web/app/(consumer)/night/_night/links.ts` and update the parity test. If it adds a field to `RideLink` or changes URLs, `NightView.tsx` (line 92-94, uses `fillsDropOff`) may need a change too; it is in my folder so it is allowed.
- Going-home ride links are not wired into NightView yet (the web page only shows "going" ride links); `rideLinks(v, { home: true })` is ready for it.

Blocked on:
- The phone part of this task (the new Bolt and Little links) is not on `origin/oracle/plnight`, and the brief says "the same way as the phone part" without saying what that is. Looked at: `origin/oracle/plnight` `apps/mobile/src/features/night/logic/links.ts` (has Bolt https://bolt.eu/ and Little https://little.africa/ with no venue, the same as web), `origin/oracle/plnight2` (no night work beyond main), apps/mobile/src/features/night/README.md and STATUS.md (both say Bolt and Little open the app without a drop-off). I did not guess a Bolt or Little deep link, because I cannot check one works.

## Founder said
nothing
