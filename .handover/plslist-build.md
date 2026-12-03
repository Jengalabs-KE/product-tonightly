Status: finished
Model and effort I ran as: sonnet, high
What I did: Wrote docs/store/listing.md (App Store and Google Play copy, age rating answers, reviewer notes, 23-row rejection checklist, Before submission list), copy limited to the 10 features that work end to end.
Added tests/unit/store-listing.test.ts (51 tests): field markers, limits (keywords in bytes), no "coming soon", no old names, no emoji, claims only on working features, cited paths exist, age rating and checklist cases.
Nothing was submitted, uploaded or signed up for.
Files changed: docs/store/listing.md (new), tests/unit/store-listing.test.ts (new), .handover/plslist-build.md
Wiring files touched: none
Tests run and result:
- pnpm install --frozen-lockfile: ran; ends with a warning "Ignored build scripts: esbuild, sharp" (approve-builds notice), not a failure for the tests.
- pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts: pass. "Test Files 1 passed (1) / Tests 51 passed (51)".
- pnpm --filter @tonightly/tests test: pass. "Test Files 13 passed (13) / Tests 310 passed | 4 expected fail | 48 todo (362)".
- pnpm --filter @tonightly/tests lint: pass (eslint ., no output).
- pnpm --filter @tonightly/tests typecheck: pass (tsc --noEmit, no output).
Self-check against the brief:
- Every App Store and Google Play field in step 3 filled or TO CONFIRM: sections 3 and 4 of the doc; test "present and not empty" per field, 20 fields.
- Limits: tests per field; keywords counted with Buffer.byteLength (about 90 bytes).
- No "coming soon", no Tonightly or Respia, no emoji in names/titles/subtitle: three tests.
- Features claimed have a works row with a path: feature table (section 1) plus tests "claims only when works", "cited path exists", and a word check of the copy against rows.
- Age rating covers both stores and ends at 18+: section 5; test checks both subsections, "Final rating ... 18+", at least 8 rows each, and the topics named in the brief.
- Every checklist row has a status and evidence: test checks status is ok / not ready / check and evidence is not empty; also checks cited paths exist.
- Status finished and pushed: this file.
Known limits:
- Store questionnaire wording is unverified. On 3 Dec 2026 the Apple definitions page was read as a summary (topic names only, no answer choices, nothing on choosing a higher rating). Google's help page lists rating bodies but no questions. The doc says so.
- Evidence comes from reading code and the API route tables; I did not run the app or the API. Where the app calls a route the API does not serve, I rely on the route lists (apps/mobile/src/features/me/data/routes.ts versus apps/api/src/modules/privacy/contract.ts and packages/contracts).
- The test checks claims by phrase list, so a new feature sentence needs a new line in the test's claims list.
- The app ID in app.json is still app.tonightly.dev (not my part; named in the doc).
What is left or risky (found, not fixed):
- Account deletion and data download in the app call /me/delete and /me/data-requests/*; the API serves /me/account-deletion and /me/data-export. Both stores would reject.
- <site>/delete-account does not exist (Google needs a web page).
- Block a person is not served. Report a place or event says "open soon" (Apple 1.2).
- Privacy notice names no AI provider; no consent card before the first Ask text is sent (Apple 5.1.2(i)).
- Google and Apple sign-in buttons are visible and say "not switched on yet"; several screens still say "coming soon" or "opens soon" (Settings Kiswahili row, Voice, Seen, feeds, contacts).
- Microphone and contacts permissions are declared in app.json but those features are not live.
- Privacy notice says we ask for date of birth at sign-up; no screen does.
- No reviewer login, SMS provider is the mock, no live API address.
- Ask runs on a fixture model until production keys are set; how many real places the build shows depends on the data loaded.
- Booking has no API routes in the release build, so the copy promises no booking.
Blocked on (only if blocked): n/a

## Founder said
nothing
