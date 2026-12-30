# pxpriv1-run

Status: running
Commit tested: b8ba3f4b87116093e91dae8365e4537c6e66c01f (detached checkout). Node 22.24.0, pnpm 12.23.0, 4 cores.

## Set-up
- pnpm install --frozen-lockfile: done.
- First shared build failed (container fault: "Exec format error", pnpm's own binary was not installed). A web test run made after it is void and not counted (167 files failed, "Failed to resolve entry for package"). Fixed in the container only, then the shared packages built: "Tasks: 5 successful, 5 total".

## Part 1: web (apps/web)
- vitest run, alone: "Test Files  243 passed (243)" / "Tests  3257 passed (3257)"
- Build with size check (first-screen-check): "First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB."
