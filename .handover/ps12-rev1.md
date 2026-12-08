# Hand-over: ps12 review, round 1

Status: finished
Model and effort: opus, high
Branch: claude/ps12-rev1-a1-a5peci (from origin/oracle/ps12 at c744ff59)
Report: `.review/ps12-r1.md`. Round 1, 7 findings: 0 blockers, 0 majors, 5 minor, 2 low. Tests: pass. Verdict: minors only.

## Round 1 earned (decision 144 (6))
Judged the build hand-over (`origin/oracle/ps12-build-a1:.handover/ps12-build.md`) and `.handover/ps12-fix1.md` together.
- "Done when" with a test per case: yes. No visible name: `tests/unit/visible-name.test.ts`. Art light and dark, icon,
  splash, favicon, display name with slug, scheme and bundle ids: `apps/web/src/consumer/test/brand-assets.test.ts`.
  Stored names: `tests/unit/plansy-names-migration.test.ts` (reads the SQL; the database run gates later on the server).
  "No code name changed" has no automated test; both hand-overs say they checked it by reading the diff, and I re-did that
  check (below).
- Pasted test, typecheck and lint output of what the diff touches: yes. The build pasted every changed package's suite,
  the API suites on a private database, and lint plus typecheck of the changed packages (one known red, root `tests`
  typecheck). fix1 pasted its own targeted runs (payments, the two unit tests, brand assets, the phone sheet test) but no
  lint or typecheck for its three test files; I ran the payments and phone typechecks myself (below). The scorecard title
  change (Python) and the SQL were not run by anyone here: the SQL gates on the server.
- Self-check and known limits: yes, in both.
Result: earned.

## Each build "Done when"
- No visible "tonightly" in web, phone, admin, API messages, notifications, WhatsApp copy, scorecard: holds where people
  read today. The name test skips folders that people do read (finding 1); latent old copies in `packages/geo` and the
  search docs (findings 2 and 3).
- Web and phone show the Plansy wordmark and mark, light and dark: holds; the dark-mode web footer mark uses the light
  colour (finding 5).
- Favicon, app icon and splash are Plansy art: holds (the committed PNGs pass the pixel checks; no PNG changed here).
- Mobile display name Plansy, slug, scheme and bundle ids unchanged: holds.
- No storage key, cookie, session setting, variable or package name changed: holds (below).
- Stored names people see say Plansy after the migration: holds for all six rows (texts and keys match the seeds);
  search copy left (finding 3). Migration version `20261208180000` is unique across all 540 `oracle/*` branches; later
  migrations on those branches add no visible "Tonightly" row (only `tonightly.*` settings and role names).

## Required check: code names unchanged
How: read every removed and added line of `git diff origin/main...origin/oracle/ps12` (snapshots too), then listed every
token with the old name on removed lines (`grep '^-' | grep -o '[A-Za-z0-9_.@/:-]*tonightly[...]*'`) and on the branch.
Removed tokens: `@tonightly/ui-web` and `@tonightly/ui-native` (import and comment lines; packages kept), `tonightly://sign-in`
(line re-added unchanged), `tonightly-plan.ics` and `tonightly-party.ics` (download names people see), `tonightly.example`
links (placeholders), `app.tonightly.dev` (store docs). Result: no storage key, cookie, session setting, environment or
config variable, package name, setting key, database object, queue or job name, notification or template name,
deep-link scheme, slug or bundle id changed. Text compared by code also holds: the plan-link parser matches `/p/<code>`
on any host; template names unchanged; STOP, START and CLAIM unchanged.

## WhatsApp
Five registered template bodies changed (`venue_booking_request`, `venue_booking_followup`, `venue_booking_closed`,
`square_up_request`, `take_prompt`) and three venue templates (`venue_booking_reminder`, `venue_booking_change`,
`venue_booking_cancel`). Names and meaning are unchanged. Until Meta approves the new wording and the founder marks each
approved, staging and production hold those five (the API stores a changed body as a new draft version and sends only
approved latest versions). Finding 4.

## Left on purpose (for the orchestrator)
Visible to people: booking codes `TNL-` (venues in WhatsApp, guests), "Tonight, sorted" (push title, phone first screen),
Tilly's moon avatar, the `.env.example` sender names if copied as is (not opened). `app.tonightly.dev` is no longer in
`apps/mobile/app.json`; the fix1 hand-over is stale there (finding 6). Finding 7 lists these.

## Tests run (targeted, all from this branch)
- `pnpm install --frozen-lockfile`: linked; exit 1 on ignored build scripts (esbuild, sharp), as expected.
- Built analytics, fixtures, huddle-engine, geo: ok.
- `pnpm --filter ./services/payments test`: `Test Files  7 passed (7)`, `Tests  191 passed (191)`
- root `npx vitest run tests/unit/visible-name.test.ts tests/unit/plansy-names-migration.test.ts`: `Test Files  2 passed (2)`, `Tests  9 passed (9)`
- `apps/web` `npx vitest run src/consumer/test/brand-assets.test.ts`: `Test Files  1 passed (1)`, `Tests  33 passed (33)`
- `apps/mobile` `npx vitest run src/features/plan/__tests__/sheet.test.tsx`: `Test Files  1 passed (1)`, `Tests  35 passed | 2 skipped (37)`
- `packages/ui-web` snapshots: `Test Files  1 passed (1)`, `Tests  64 passed (64)`
- `packages/ui-native` snapshots: `Test Files  1 passed (1)`, `Tests  64 passed (64)`
- `pnpm --filter ./services/whatsapp test`: `Test Files  27 passed (27)`, `Tests  843 passed (843)`
- `pnpm --filter ./services/payments typecheck`: exit 0
- `pnpm --filter ./apps/mobile typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): exit 0
Not run here: database tests and the API suites (no database; they gate on the server), the warehouse (Python, needs the
stack), lint. Known red on the base, not findings: root `tests` typecheck (TS6142) and two tests in
`apps/api/test/contract/plans-cancel.test.ts`.

## Notes
- The orchestrator's merge commit c744ff59 names the fix branch, which carries the vendor prefix (CLAUDE.md rule 8);
  outside this part's diff, so not counted.

## Founder said

Nothing.
