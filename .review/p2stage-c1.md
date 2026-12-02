Check: 1
Fixed: 2
Still open: 0
Tests: pass

Scope: only the round 2 fix (`git diff c3a894e 21701f4`, merged at 2d47a96; tested at oracle/p2stage 6328618, which differs from 21701f4 only in `.claude/settings.json`) and its test. Findings from `.review/p2stage-r2.md`. Minors 3 to 5, low 6 and staging sign-in are out of scope and not counted.

No Docker daemon in this container (`docker info`: "failed to connect to the docker API"). So no real `docker build` ran here. Instead I copied the commit into scratch folders, pruned each copy by its own .dockerignore (a small script that applies moby's rules: the last matching pattern wins, and a pattern that matches a parent folder counts), and ran the exact install and build commands from each Dockerfile with the Dockerfile's env values. Node v22.23.5 and pnpm 12.23.0 here; the image uses node:22.23-slim and corepack with the same pinned pnpm.

## 1. [blocker] Web image did not build: fixed

Both causes fail before the fix and pass after it.

Cause (a), brand tokens. The pre-fix .dockerignore (c3a894e) left no file under `brand/`. Running the pre-fix Dockerfile's commands on that copy:
```
packages/ui-web build: Error: ENOENT: no such file or directory, open '.../ctx-web-before/brand/tokens.json'
ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL ... packages/ui-web        (exit 1)
```
With the fix, the prune keeps exactly one file there: `brand/ kept: brand/tokens.json`. Nothing else under `brand/` is read by a build script of the web image's packages (searched apps/web, ui-web, fixtures, geo, payments: only `brand/tokens.json` is read by code; the other mentions are comments).

Cause (b), the API contract files. The fix hand-over did not reproduce this, so I did. Fixed .dockerignore, but the old install filter `--filter "@tonightly/web..."` (Scope: 8 of 24): `next build` stops at type check with the 11 errors the review named:
```
../api/src/modules/takes/contract.ts(7,87): error TS2307: Cannot find module '@tonightly/contracts' ...
../api/src/modules/takes/contract.ts(8,19): error TS2307: Cannot find module 'zod' ...
  (4 x TS7006 in takes/contract.ts, 2 x TS2307 and 3 x TS7006 in whatsapp/contract.ts)
Failed to type check.                                          (exit 1)
```
Fixed Dockerfile commands on the fixed copy:
```
pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter "@tonightly/web..." --filter "@tonightly/api..."
  Scope: 10 of 24 workspace projects ... Done (exit 0; esbuild "awaiting approval", as before)
pnpm --filter "@tonightly/web..." build
  packages/ui-web build: Wrote dist/tokens.css and dist/styles.css
  apps/web build: ✓ Compiled successfully in 11.7s
  apps/web build:   Finished TypeScript in 11.2s ...
  apps/web build: ✓ Generating static pages using 3 workers (17/17) in 745ms
  apps/web build: Done                                         (exit 0)
```
API image, unchanged by the fix, still passes on its own pruned copy: install `Scope: 4 of 24`, exit 0; build writes `dist/server.js 346.9kb` and `dist/worker.js 140.8kb`, exit 0.

The builder's pasted Docker output agrees with these files and with my runs: the same scopes (4 and 10 of 24), the same dist sizes, the same ui-web line and 17/17 pages. Docker honours a re-include (`!brand/tokens.json`) under an excluded folder, and its "Wrote dist/tokens.css" line shows the file reached the image. I judge it a real build.

## 2. [major] Earlier fix ran no shellcheck and no real build: fixed

The fix part ran a real `docker build` of both images and shellcheck, and pasted the output (`.handover/p2stage-fix2.md`). It also added `test-staging.sh --build`, so the proof can be re-run. I checked that `--build` cannot pass a broken build, with a stand-in `docker` on PATH (every other docker call goes to the real CLI):
- every `docker build` fails: `FAIL [r2-1] api image does not build`, `FAIL [r2-1] web image does not build`, exit=1
- only the web build fails: `ok [r2-1] api image builds`, `FAIL [r2-1] web image does not build`, exit=1
- both builds pass: both `ok`, exit=0
- unknown argument `--bogus`: "Unknown argument: --bogus", exit=2

With no docker at all, `docker build` returns 127 and the same FAIL path runs.

shellcheck 0.11.0 (free, the PyPI `shellcheck-py` wheel, unpacked in scratch; not installed into the repo):
```
shellcheck --severity=warning infra/staging/deploy.sh infra/staging/test-staging.sh   -> no output, exit=0
shellcheck (all levels): info notes only, the same six the builder pasted:
  deploy.sh:107 SC2012, deploy.sh:186 SC2012, test-staging.sh:27/28/29 SC2016, test-staging.sh:36 SC2015
```

## New problems caused by the fix

None that count.

Notes, not counted:
- The web image now also holds the API's dependencies. The builder measured 1.82 GB, and STAGING.md already says 1 to 2 GB. `.env*` files stay out (only `.env.example` files are kept), so nothing secret is added.
- `--build` builds with `docker build`. `deploy.sh` builds with `compose build api web`. Both use the same Dockerfiles, the same build-arg names (compose.yaml:70-71) and BuildKit's per-Dockerfile ignore file. No `compose build` has run anywhere yet. The first real `deploy --apply` on the server is the first time it will.

## Checks this run did (cloud container, no Docker daemon)
- Read the fix diff and the fix hand-over in full.
- Pruned-copy install and build: API (pass), web with the fix (pass), web with the old filter (fail, cause b), web before the fix (fail, cause a). Each run under `timeout 900`.
- `timeout 900 bash infra/staging/test-staging.sh`: 15 ok, 0 FAIL, exit=0.
- `test-staging.sh --build` with stand-in docker: exits 1 when a build fails, 0 when both pass, 2 on a bad argument.
- shellcheck 0.11.0, as above.
- `bash infra/staging/deploy.sh deploy` (dry run): "Dry run finished: 8 steps listed, nothing changed.", exit=0.
- Not run: a real `docker build` or `docker compose build` (no daemon here); the lean turbo run (the fix touches only `infra/` and a hand-over, and no workspace package; the type check inside `next build` passed). No GitHub Actions, no deploy, nothing paid.
