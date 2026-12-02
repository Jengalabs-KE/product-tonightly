# Hand-over: p2stage chk3 (targeted check 1 after review round 2)

Status: finished

Model: opus. Effort: high.
Branch: claude/p2stage-chk3-a1-8pxb80 (from oracle/p2stage at 6328618).
Files changed: `.review/p2stage-c1.md`, `.handover/p2stage-chk3.md`. Report only, nothing fixed.

## Result
Check 1 of the round 2 fix (`git diff c3a894e 21701f4`). Fixed: 2. Still open: 0. Tests: pass. No new problem caused by the fix.
- Blocker 1 (web image did not build): fixed. I reproduced both causes on copies pruned by the .dockerignore files, then saw both pass with the fix. Cause (a), the missing `brand/tokens.json`: ENOENT before, kept after. Cause (b), the API packages not installed: 11 TypeScript errors with the old filter, a clean `next build` (17/17 pages) with the new one. The API build still passes.
- Major 2 (no real build, no shellcheck): fixed. The builder's Docker and shellcheck output matches the files and my runs. `test-staging.sh --build` exits 1 when any image build fails. I proved this with a stand-in `docker` on PATH.

## What ran
- Pruned-copy install and build for both images. There is no Docker daemon here, so no real `docker build` ran.
- `timeout 900 bash infra/staging/test-staging.sh`: 15 ok, exit 0.
- shellcheck 0.11.0 at `--severity=warning`: no output, exit 0. I used the free PyPI wheel, unpacked in scratch.
- `deploy.sh deploy` as a dry run only: exit 0.
- Not run: `docker build`, `docker compose build`, the turbo run (no workspace package changed). No GitHub Actions, no deploy, no spending.

## Left for others
- The first real `compose build` happens on the server, at the first `deploy --apply`. The proof so far uses `docker build` with the same Dockerfiles and build args.
- Minors 3 to 5 and low 6 from round 2 are still open on purpose. Sign-in waits for p2seed.

## Founder said

(nothing)
