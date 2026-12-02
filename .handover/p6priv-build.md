Status: finished
Model and effort I ran as: Opus 5.5 (opus), medium

What I did: built the privacy routes (delete my account with a 7-day grace period, undo and cancel; download my data as a zip of the caller's own data) on B08's database functions, with contract tests; moved the consumer web's last fixed placeholders to real routes (privacy page download and delete, place page Takes and ratings); added a test that no consumer page imports fixtures or mocks.

Files changed:
- apps/api/src/modules/privacy/contract.ts, binder.ts, routes.ts, zip.ts, index.ts, README.md
- apps/api/test/contract/privacy.test.ts
- apps/web/app/(consumer)/me/privacy/page.tsx, me/privacy/_parts/PrivacyScreen.tsx, DataRights.tsx, rights-api.ts
- apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx
- apps/web/app/(consumer)/_lib/takes.ts, TakesPanel.tsx, test/consumer.test.ts, test/vitest.config.ts
- .handover/p6priv-build.md

Pages moved (B45): every consumer page outside plans/ and night/ was already on the typed API client (home, explore, events, event page, ask, sitemap, share cards, sign-in, me). What still showed fixed text moved to real routes here:
- /me/privacy: "Download and delete arrive before launch" replaced by working Download my data and Delete my account (with Keep my account), loading, error with Try again, and success states.
- /places/[id]: the Takes tab reads GET /places/:id/takes (list, empty, "can't load" states); the ratings rows read GET /places/:id/ratings (Tonightly row, removed-for-rules line; Friends row says "See friends' ratings in the app" because the page is public and signed out).

Tests run and result (own database tonightly_p6priv, built from main's 42 migrations, dropped afterwards; every heavy command through the gate):
- pnpm install --frozen-lockfile: done (the ignored-build-scripts notice is expected)
- pnpm --filter @tonightly/api typecheck: pass; lint: pass
- pnpm --filter @tonightly/web typecheck: pass; lint: pass
- pnpm --filter @tonightly/api test: pass
   Test Files  15 passed (15)
        Tests  157 passed (157)
- pnpm --filter @tonightly/web test: pass
   Test Files  13 passed (13)
        Tests  139 passed (139)
- pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/_lib/test/vitest.config.ts": pass
   Test Files  1 passed (1)
        Tests  29 passed (29)
- Wiring check against oracle/p1wire (throwaway worktree, removed): privacy module plus the two app.ts lines from the README; test/route-table.test.ts and test/contract/privacy.test.ts: 2 files, 16 tests passed.

Self-check against the brief:
- Delete removes personal data after the grace period and keeps no raw identifiers: test "delete my account > after the grace period removes the personal data and keeps no raw identifier; kept Takes are anonymous" runs the real nightly job (system.retention_sweep) after the date passes, then checks the account, auth user and sessions are gone, every column in private.user_columns() that is not a kept proof record holds the ID nowhere, and the name, handle, bio and chat words are in no public table at all; a kept Take has no author and shows as "Former user". Also "without keepTakes, the Takes are deleted too", and "schedules after a grace period ..." shows the sweep leaves the account alone before the date (grace 7 days, due date within the 14 days of reg. 12, asking twice keeps the first date, cancel restores the account).
- Download contains only the caller's data: test "download my data > is a zip of the caller's own data only, never a plan-mate's": two people in one plan, both chatting, one following the other; A's zip holds A's name, bio and message and none of B's, not B's ID (other people's IDs in rows about you show as "[another person]"), not either phone number in clear; and B's zip the other way round. Plus "needs a sign-in", "works for a web guest, and is rate-limited", "zip writer round-trips".
- Every consumer page except plans and night calls real routes: web test "consumer pages use real routes": each file under app/(consumer) outside plans/ and night/ (24 files) imports no fixtures or mock, followed through its imports into src/consumer; each data page calls serverApi; the place page calls placeTakes and placeRatings; the privacy screen renders DataRights.
- My own tests cover each line above: names as listed in the three lines above (api: test/contract/privacy.test.ts, 9 tests; web: app/(consumer)/_lib/test/consumer.test.ts, 29 tests).
- The hand-over says Status: finished and is committed (server session: commit, no push).

Known limits:
- Not mounted in the API yet: this part may not edit src/app.ts. The integrator adds two lines (README "Hand-over to the integrator"): privacy: privacyRoutes in extraRouteTables, mountPrivacy(app, deps) in buildApp. Checked on oracle/p1wire: the route-table test passes with them. Until then the test mounts the module itself (and only if buildApp has not).
- Signing in again while deletion is pending answers "No such account" (auth's loadMeTx filters deleted_at; sign-in calls it). Outside my files. The asking session can undo for 30 minutes, so an immediate change of mind works; cancelling later needs the one-line auth change in the README ("Needs the auth owner"). The test opens that later session directly.
- The web's own vitest.config.ts does not include app/(consumer)/ (outside my files): the consumer test runs with its own config, command above. Integrator: add "app/[(]consumer[)]/**/*.test.ts" to apps/web/vitest.config.ts include.
- The privacy page is a copy of src/consumer/me/Privacy.tsx (which this part may not edit) with the rights card made live; the old file is now unused and can be deleted by its owner.
- rights-api.ts reads the access token from SessionProvider's storage key (tn.session.v1) because the provider does not expose getToken; follow-up for its owner.
- Photos and voice notes are listed by path in the export, not copied into the zip. Booking holds on deletion (plan/12 case 37) are G2/G4.
- No browser walk of the two changed pages (types, lint and tests only).

What is left or risky: the two integrator lines and the auth one-liner above; the Takes routes on the place page answer only once B42 (oracle/p1wire) is merged, until then the Takes tab and ratings show their "can't load right now" state.

## Founder said
nothing
