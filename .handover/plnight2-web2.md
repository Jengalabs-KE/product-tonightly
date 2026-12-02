Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Brought in the earlier attempt's night page work (cherry-picked its two commits, which hold the `oracle/plnight` night page and the tap guard), so We're here and I'm home safe send once on a double click and the button works again after a failed or thrown call.
Ride links now match the phone's `rideLinks` exactly (same URLs, same `home` option, same `fillsDropOff`). The phone part (plnight2-mobile) found that Bolt and Little publish no link that takes a destination, so web keeps their home pages, with a comment saying why, and tests pin it.
`tap()` in NightPage now also frees the busy flag if a send throws (try/finally; shows the plain "didn't work" message).

Files changed:
- apps/web/app/(consumer)/night/_night/tapGuard.ts (new)
- apps/web/app/(consumer)/night/_night/NightPage.tsx
- apps/web/app/(consumer)/night/_night/links.ts (comment only; no URL changed, they already equal the phone's)
- apps/web/app/(consumer)/night/_tests/night.test.tsx
- .handover/plnight2-web2.md
(First commit also brought in the rest of night/ from oracle/plnight, unchanged.)

Tests run and result (all through the heavy gate):
- pnpm install --frozen-lockfile: ok (only the "ignored build scripts" notice)
- night tests: `pnpm exec vitest run -c "app/(consumer)/night/vitest.config.ts"` in apps/web: pass. "Test Files 2 passed (2) / Tests 72 passed (72)"
- `pnpm test` in apps/web: pass. "Test Files 13 passed (13) / Tests 139 passed (139)"
- `pnpm typecheck` in apps/web: pass (exit 0, `tsc --noEmit`)
- `pnpm lint` in apps/web: pass (exit 0, `eslint .` printed nothing)
- Setup: fresh clone needs the workspace packages built first: `pnpm --filter ./packages/geo run build`, same for fixtures and ui-web (dist is git-ignored, nothing committed). The night tests are not in the app's own vitest include list, so they run with the -c line above.

Self-check against the brief:
- Double click on We're here sends one call: test "a double click on We're here sends one call" (two sends in the same moment through the guard, `nightHere` called once, second returns null). The page's `tap()` checks `guard.current.busy(key)` first and runs the send through `guard.current.run`.
- Double click on I'm home safe sends one call: test "a double click on I'm home safe sends one call" (`nightHomeSafe` called once).
- After a failed call the button can be tapped again: test "after a failed call the button can be tapped again" (failed call, then a second goes through; a send that throws also frees the key). Also "the two buttons do not block each other".
- Ride links match the phone's: tests "ride links match the phone's: same links going, a plain open of each app going home" (exact URLs) and "ride links match the phone's: Bolt and Little carry no unpublished parameters, and say so" (same checks as the phone's ride-links.test.ts). I compared with `rideLinks` in origin/claude/plnight2-mobile-a1-kl504k: the function body is the same.
- Tests cover each line: names above, in `_tests/night.test.tsx`.
- Hand-over says finished: yes (commit only; the server does not push).

Known limits:
- The tests drive the guard plus the real `sendHere` / `sendHomeSafe`, not a click in a browser (no jsdom in this package). `tap()` itself is a thin wrapper; a real double click belongs in the Mac browser check.
- Bolt and Little still do not carry the venue (review 1's links.ts:43 point). That cannot be done without a published link format; the phone part found none (2 Dec). The page tells the person to type the address (existing note in NightView). If either company publishes one, change web and phone together.
- Going-home ride links are ready (`rideLinks(v, { home: true })`) but not shown on the web page yet (it only shows "going" links).

What is left or risky: nothing blocking. The phone's own HomeSafe.tsx screen change is the phone part's, not this one.

## Founder said
nothing
