# pf21-fix1: fix round after the pf21 review

Status: finished

Model: sonnet. Effort: medium (as the brief set).

Branch: `claude/pf21-fix1-liqwn5`. It holds `origin/claude/product-tonightly-build-bc2qbx` merged with `origin/main` at `71d9a0ed`. The branch had already been created from main and pushed, so the build branch was merged into it (the same content, the other way round). The one conflict, `packages/contracts/package.json`, keeps both `"sideEffects": false` and the `./u1-fixture` export (review finding 9). The review is copied to `.review/pf21-r1.md`.

## How each finding was closed

1. **Store build ignores `EXPO_PUBLIC_U1`** (major). `isU1On` is false in the store build. `docs/store/eas-release.md` lists the switch. Test: `u1.test.tsx`, "the store build ignores it".
2. **Today names public mentions only when a shown card has them** (major). The `social` row having cards decides it; otherwise "from activity on Plansy". Tests for both wordings in contracts, web and phone.
3. **Fixture left out of normal phone builds.** New `features/u1/fixture.ts` loads it with `require` behind `EXPO_PUBLIC_U1` and the store marker. The u1 test replaces that one module, because the test runner cannot `require` a TypeScript package. Checked by export, below.
4. **"Try again" after a failed refresh keeps the rows.** It now loads again the way a pull does. Test: `todayRetry.test.tsx`.
5. **Every trend row with old cards is marked.** The first has the full line and the tag, the others the tag. Tests in contracts, web and phone.
6. **No quiet-area claim on partly read data.** No quiet card while trends are paused. An empty "Reliable" row says failed when `nearby` failed. Tests: `pf21-states.test.ts`, `apps/api/test/today.test.ts`.
7. **Old counts no longer say "Not trending this week".** Title: "No fresh trend counts for this place". Test in `pf21-states.test.ts`.
8. **A saved time from another day says the day** ("Saved 9 Dec at 9:10am", "Saved yesterday at 9pm"). Also applied to the two older headings the review named (trending list, events list). Test in `pf21-states.test.ts`.

## Tests run

- contracts: `Test Files  20 passed (20)` / `Tests  300 passed (300)`
- web: `Test Files  98 passed (98)` / `Tests  1722 passed (1722)`
- phone, first half: `Test Files  54 passed (54)` / `Tests  716 passed (716)`
- phone, second half: `Test Files  53 passed (53)` / `Tests  1044 passed | 2 skipped (1046)`
- API, `today.test.ts` only, with `TEST_DB_REUSE=1` (the file mocks the database): `Test Files  1 passed (1)` / `Tests  16 passed (16)`
- First-screen check: `First screens: 58 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000/booking at 299.3 KB.`
- Typecheck and lint: clean for contracts, web, phone and API.
- Phone web export, search for "Mlima Rooftop": 0 with the store marker, 0 with the marker and the U1 switch, 3 with the switch alone. "Stage Nine Bar" and "Gengetone night" also 0 with the store marker.
- Export with the switch on, opened in a browser: `/u1/trending`, `/u1/events` and a place page drew, with no page errors.

The task runner (`pnpm turbo`) would not start scripts in this container ("Exec format error"), so each package was run directly.

## Done when

- Start from the build branch and merge current main, keeping both lines: done (see Branch).
- Review read and copied in: done.
- Findings 1 to 8 fixed, each with the smallest fix and a test: done (above).
- `docs/store/eas-release.md` updated: done.
- Contracts, web and phone tests and typecheck: done.
- apps/web first-screen check: done, budget kept.
- This hand-over: done.

## Known limits

- Fresh counts (under 2 hours old) still show their hour on the first trend row only. The review's fix is the old-counts tag.
- The U1 check used the web export. No Android or iPhone build and no real device.
- Database-backed API tests were not run: they need the local Supabase containers, which were not running. No migration or database code changed.
- The review noted another fixture (`lantern-house`) in phone builds. It was there before pf21 and is not changed.
- The session's assigned branch name holds a vendor name, which CLAUDE.md does not allow. Rename it when landing.

## Left to do

Nothing for this task. The orchestrator lands the branch.
