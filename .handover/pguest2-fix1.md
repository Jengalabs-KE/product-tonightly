Status: started
Model and effort I ran as: fable (Fable 5.2), medium (attempt a4; the text below is from the earlier attempts until a4 rewrites it)
What I did: Fixed major 1 (guest address sent to the API, trusted only with a shared secret, guest routes only) and major 2 (no in/can't buttons on a decided plan; mock and stand-in API follow the real API rule).
Files changed: apps/api/src/lib/http.ts, apps/api/test/guest-site-ip.test.ts (new), apps/web/app/(guest)/{_components/guest/GuestApp.tsx, _lib/guest/backend.ts, _lib/guest/mock.ts, _e2e/fake-api.mjs, _e2e/guest-real.spec.ts, _e2e/guest-v2.spec.ts, _tests/guest-mock.test.ts, _tests/guest-routes.test.ts, _tests/guest-site-ip.test.ts (new)}

| Finding | Change | Test |
|---|---|---|
| Major 1: every guest counted as one IP | web `siteHeaders()` sends `x-guest-client-ip` (last x-forwarded-for entry) and `x-guest-site-secret` when GUEST_SITE_SECRET is set; API `guestSiteIp()` in `callerIp` trusts them only for `/guest/plans/*` with the matching secret | api/test/guest-site-ip.test.ts (two browsers get two keys; wrong/no secret, no env, other path: ignored); web _tests/guest-site-ip.test.ts |
| Major 2: locked plan shows answer buttons the API refuses | GuestApp `ItsOn` shows ComingPanel only when status is gathering/voting, else "Answers are closed"; mock `takesPeople` = open only; RSVPNIGHT mock is `gathering`; fake-api refuses answer on a closed plan | _tests/guest-mock.test.ts (locked refuses join; RSVP takes in/out), guest-routes.test.ts (join on locked = 409), e2e guest-real.spec.ts and guest-v2.spec.ts (locked plan: `answers-closed` shown, no I'm coming / I can't make it buttons) |

Tests run and result:
- `pnpm install --frozen-lockfile`: ok (ERR_PNPM_IGNORED_BUILDS only, the known message).
- First web test run (before building ui-web and before fixing one test): `Test Files 5 failed | 14 passed`, `Tests 1 failed | 161 passed`. 4 files failed to load only because `@tonightly/ui-web` was not built ("Failed to resolve entry"); the 1 failed test was guest-routes "votes on a locked plan", since rewritten.
- NOT RUN to completion: the full web test, typecheck, API test/typecheck and Playwright. The chain (`/tmp/f1run.sh`: build, web test, typecheck, api test, api typecheck) has waited in the heavy gate for over 90 minutes: both slots held by pid 3299599 (t5-fix-a1, running 1h37m) and pid 3404944 (tosaudm-fix-a1). I did not touch other sessions' processes. Playwright not run (needs the build).
Self-check against the brief:
- Each blocker and major has a fix and a test: yes, in the table; the tests are written but their final green run is not seen.
- No file outside the list changed: `git diff --stat main...` shows only the files above (all inside the allowed paths).
- Hand-over `Status: finished`: not yet, see below.
Known limits: guests behind one real address still share a key; the API change needs GUEST_SITE_SECRET set on both the API and the web site (off by default, so nothing changes until Nilay sets it; no secret is in the repo). The page was not run against the real API. Minors 3 to 7 left alone (not in scope).
What is left or risky: run `pnpm --filter "@tonightly/web^..." build`, web test, typecheck, `pnpm --filter @tonightly/api exec vitest run test/guest-site-ip.test.ts`, and `npx playwright test -c "app/(guest)/_e2e/playwright.config.ts"` in this folder once the gate has a slot. The e2e changes (two specs) have not been run.
Blocked on (only if blocked): heavy-test gate slots held for over 90 minutes by other sessions' vitest runs; checked with `ps` for pids 3299599 and 3404944.

## Founder said
nothing
