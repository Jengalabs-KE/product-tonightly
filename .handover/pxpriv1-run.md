# pxpriv1-run

Status: finished
Ran as: the model set in the brief (not named here, per the no-naming rule), effort low. No sub-sessions.
Commit tested: b8ba3f4b87116093e91dae8365e4537c6e66c01f (detached checkout). Node 22.24.0, pnpm 12.23.0, 4 cores.

## Set-up
- pnpm install --frozen-lockfile: done.
- First shared build failed (container fault: "Exec format error", pnpm's own binary was not installed). A web test run made after it is void and not counted (167 files failed, "Failed to resolve entry for package"). Fixed in the container only, then the shared packages built: "Tasks: 5 successful, 5 total".

## Part 1: web (apps/web)
- vitest run, alone: "Test Files  243 passed (243)" / "Tests  3257 passed (3257)"
- Build with size check (first-screen-check): "First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB."

## Part 2: website (apps/site)
- pnpm test: "# tests 63" / "# pass 63" / "# fail 0" / "# skipped 0"
- pnpm build, Netlify forms (default): "0 errors" / "0 warnings" / "0 hints" / "15 page(s) built"
- pnpm build, Supabase forms (made-up address and key): "0 errors" / "0 warnings" / "0 hints" / "15 page(s) built"
- Browser checks against the dev server (port 5184): forms 12 of 12 "ok", exit 0; accessibility "No WCAG A/AA problems found.", exit 0.
  Their first try did not start (the pinned browser build is not in this container); they ran with the installed Chromium, linked from outside the repo.

## Part 3: Ask module and cost map
- apps/api Ask tests (module's own config, local database stack, "Built tonightly_b28 from 171 migrations."): "Test Files  20 passed (20)" / "Tests  202 passed (202)"
- services/agents cost-map.test.ts and cost-map-check-script.test.ts: "Test Files  2 passed (2)" / "Tests  61 passed (61)"
- Container-only set-up for the database: the Docker network was made by hand (localhost only) because scripts/db-start.sh failed on this Docker version with "Error response from daemon: network supabase_network_tonightly not found". The image registry printed "Data limit exceeded" lines, and the stack still came up healthy.

## Part 4: types and lint
- apps/web typecheck (tsc --noEmit): exit 0, no errors. lint (eslint .): exit 0, no findings.
- apps/site typecheck (astro check): exit 0, "0 errors" / "0 warnings" / "0 hints". lint: exit 0, no findings.
- apps/api typecheck: exit 0, no errors. lint: exit 0, no findings.

## Red tests
None in any counted run. The only red run was the void web run under Set-up (container set-up fault, not counted).

## What changed
Only this file. No code changed, nothing repaired.

## Done when
- Every count line is in this file: yes.
- Pushed: yes.
- No test runs any more: yes. The database stack and Docker service started here are stopped.

## Known limits
- The commit before this one (c2b64ecd5) was not run here.
- The first screen closest to the 300.0 KB limit measured 299.7 KB.
- Browser checks used the installed Chromium build, not the one the site pins.
- apps/api and services/agents tests outside the ones named were not run.

## Left
Nothing for this run.
