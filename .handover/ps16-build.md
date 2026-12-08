Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

What I did: `apps/api/scripts/demo-plans.mjs` makes one made-up demo plan per stage through the real API (seeded sign-in, fixed fake numbers), with SQL only to move time for happened and expired. It reuses plans still at their stage, so a rerun adds nothing.
A staging-only `/view-as` page (gate read on the server per request, force-dynamic) offers Organiser, Friend, and Open as organiser, friend or guest for each plan. Open as guest goes through `/view-as/guest/<code>`, which drops the httpOnly `pgt_<code>` cookie and redirects to `/p/<code>`.
A "Viewing as: <role> · switch" strip appears only after the switch was used, and clears on a normal sign-out or sign-in as someone else. `docs/ops/DEMO-PLANS.md` explains how to run it.

Files changed:
- apps/api/scripts/demo-plans.mjs (new)
- apps/api/test/demo-plans.test.ts (new)
- apps/web/app/(consumer)/view-as/page.tsx (new)
- apps/web/app/(consumer)/view-as/guest/[code]/route.ts (new)
- apps/web/app/(consumer)/view-as/view-as.test.tsx (new)
- apps/web/src/consumer/viewas/viewas.ts (new: gate, demo people, switch steps, strip logic)
- apps/web/src/consumer/viewas/demoPlans.server.ts (new: lists demo plans as the demo organiser, session kept in server memory)
- apps/web/src/consumer/viewas/ViewAsPanel.tsx (new)
- apps/web/src/consumer/viewas/ViewingAsStrip.tsx (new)
- apps/web/src/consumer/test/viewas.test.ts (new)
- docs/ops/DEMO-PLANS.md (new)
- apps/web/app/(consumer)/layout.tsx (wiring)

Wiring files touched: apps/web/app/(consumer)/layout.tsx (one import and `<ViewingAsStrip />` after the skip link). apps/web/vitest.config.ts was not needed: the new tests fall under its existing include patterns.

Tests run and result (all through the heavy gate):
- `TEST_DB_NAME=tonightly_ps16_test TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_ps16_test heavy -- pnpm --filter @tonightly/api exec vitest run test/demo-plans.test.ts`: pass
    Test Files  1 passed (1)
         Tests  14 passed (14)
  (I used my own test database, not the shared tonightly_api_test, and dropped it afterwards.)
- `heavy -- pnpm --filter @tonightly/web exec vitest run src/consumer/test/viewas.test.ts "app/(consumer)/view-as/view-as.test.tsx"`: pass
    Test Files  2 passed (2)
         Tests  35 passed (35)
- `heavy -- pnpm --filter @tonightly/web typecheck`: pass (tsc --noEmit, no output)
- `heavy -- pnpm --filter @tonightly/web lint`: pass (eslint ., no output)
- `heavy -- pnpm --filter @tonightly/api typecheck`: pass
- `heavy -- pnpm --filter @tonightly/api lint`: pass
- Also `node apps/api/scripts/demo-plans.mjs --api http://127.0.0.1:1 --db postgres` prints "--db postgres is refused" and exits.

Self-check against the brief:
- 404 unless staging: view-as.test.tsx covers TONIGHTLY_ENV unset, production and local. The page throws notFound and calls no API; the guest route answers 404 and sets no cookie. With staging, the page lists the plans and the route answers 303. Both export `dynamic = "force-dynamic"` (tested). viewas.test.ts tests viewAsAllowed for six values.
- Organiser and Friend sign in and replace the earlier session: viewas.test.ts, with a fake API client. Each signs the earlier person out first, then runs otpStart and otpVerify (code 123456) on the demo number, then signedIn. Friend after Organiser replaces org-id with friend-id. A refused sign-in leaves the browser signed out with no role saved.
- Open as guest: viewas.test.ts checks that it signs out, saves the guest role and goes to /view-as/guest/<code>, and that 5 bad codes change nothing. view-as.test.tsx checks that the route sets `pgt_<code>=; Max-Age=0; Path=/; HttpOnly` with Location /p/<code>, and answers 400 with no cookie for 4 bad codes.
- No strip for a browser that never used the switch: stripFor(null, ...) gives no strip, and the empty bar and the layout's strip inside SessionProvider render "" (viewas.test.ts).
- One plan per reachable stage, read back with that status: demo-plans.test.ts reads all 8 reachable stages back via GET /plans/:id as the organiser and as a friend (role not organiser), with the self-booking routes mounted on the test app. Without them, the script makes the other 6 and says why booking and booked were skipped. The voting plan's public link preview answers status voting.
- No duplicates, refusals change nothing: a second run leaves the "Demo: %" plan count the same and reuses every plan id. The 6 bad --db names are refused before any API or SQL call. With 2 live places the run stops before signing anyone in, with the count unchanged.
- Fake numbers, no real names: the test checks DEMO_PEOPLE phones against /^\+25400015\d{4}$/ and that the names are Plano, Voti and Swipo. In the database, the only first names in demo plans are those three. The web test checks that the web's demo numbers and names match the script's.
- DEMO-PLANS.md commands match the script: I checked by reading. The flags are --api, --db and --container, the same as parseArgs, and the script's --help prints the same.
- Hand-over: this file, committed.

Known limits:
- draft cannot be reached: the API never creates a draft plan (createPlan starts at gathering), so the script makes none and says why.
- booking and booked are skipped on today's staging. `mountSelfBookings` is not in `buildApp` (apps/api/src/app.ts), so POST /plans/:id/bookings/self is "No such endpoint." The script detects this and skips both with a message. Once the integrator mounts the routes, the next run makes both (tested with them mounted).
- "expired" is set by SQL that mirrors expirePlan (plans/timers.ts), after the night is moved 72 hours back. It does not go through the worker's timer.
- A demo plan whose stage moves on by itself (for example voting closing at its deadline) is not deleted. The next run makes a new plan for that stage. The page shows only plans whose status matches their title, so the old plan is hidden from /view-as, but it stays in the demo organiser's own plan list.
- The page lists plans by signing the demo organiser in from the web server (TONIGHTLY_API_URL) and keeps that session in server memory. That is one sign-in per server start or token expiry, which counts against the web container's per-IP sign-in limit.
- The strip lives in the consumer layout, so it does not show on the guest pages (/p/...), which have their own layout. It shows on consumer pages while signed out as a guest.
- Not checked in a real browser on staging: rule says agents never run anything against staging. The script has not run against staging; that is for a person (docs/ops/DEMO-PLANS.md).

What is left or risky:
- For booking and booked to appear, apps/api/src/app.ts needs `mountSelfBookings(app, deps)` in buildApp, plus `selfBookingRoutes` in extraRouteTables (see apps/api/src/modules/bookings/self/README.md lines 33-40). That file is outside this part.
- The doc's command uses `--api http://127.0.0.1:5188/_api`. Caddy's `handle_path /_api/*` (infra/staging/Caddyfile) strips the prefix, so the API paths line up. All the script's sign-ins come through Caddy from one address, so a run uses 3 of that address's sign-in allowance.

## Founder said
nothing
